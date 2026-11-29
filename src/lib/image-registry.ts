import { createHash } from 'node:crypto'

// An anonymous, read-only view of a container registry, narrow on purpose: the
// hosts it may contact are fixed here and never taken from a server response,
// and everything fetched by digest is checked against that digest.

export class RegistryError extends Error {}

export interface RegistryLimits {
  // One manifest, config or token request.
  requestTimeoutMs: number
  // A manifest or an image config.
  maxDocumentBytes: number
  maxLayerBytes: number
  // Everything one reader downloads, and how long it may take overall.
  maxTotalBytes: number
  deadlineMs: number
  maxRequests: number
}

export interface RegistryManifest {
  digest: string
  mediaType: string
  body: Record<string, unknown>
}

export interface ImageRegistry {
  // The digest a tag points at right now, as the registry reports it.
  resolveTag (repository: string, tag: string): Promise<string>
  getManifest (repository: string, digest: string): Promise<RegistryManifest>
  getJson (repository: string, digest: string, maxBytes?: number): Promise<unknown>
  // Throws after the last chunk when the content does not match the digest, so
  // a consumer must read to the end before trusting what it saw.
  streamBlob (repository: string, digest: string): AsyncIterable<Uint8Array>
}

interface RegistryHost {
  api: string
  tokenUrl: string
  service: string
  // Blobs are served from a CDN; a redirect may only lead to a host that ends
  // in one of these suffixes or is one of these hosts.
  redirectSuffixes: string[]
  redirectHosts: string[]
}

// Repositories are named the way normalizeImageName writes them, with the
// registry as the first component. A registry is added here only after its
// token endpoint and blob hosts have been checked.
const REGISTRIES: Record<string, RegistryHost> = {
  'docker.io': {
    api: 'registry-1.docker.io',
    tokenUrl: 'https://auth.docker.io/token',
    service: 'registry.docker.io',
    redirectSuffixes: ['.docker.com'],
    // Docker Hub's own blob bucket: some clients are sent there and not to the
    // CDN. Named in full, since a suffix would cover every bucket on S3.
    redirectHosts: ['docker-images-prod.s3.dualstack.us-east-1.amazonaws.com']
  }
}

export const DEFAULT_REGISTRY_LIMITS: RegistryLimits = {
  requestTimeoutMs: 30_000,
  maxDocumentBytes: 4 * 1024 * 1024,
  maxLayerBytes: 1024 * 1024 * 1024,
  maxTotalBytes: 2 * 1024 * 1024 * 1024,
  deadlineMs: 5 * 60_000,
  maxRequests: 400
}

const MANIFEST_TYPES = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json'
].join(', ')
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 3
const DIGEST = /^sha256:[0-9a-f]{64}$/
const TAG = /^\w[\w.-]{0,127}$/
// One component of a repository path, such as `library` or `node`.
const PATH_COMPONENT = /^[a-z0-9]+(?:[._-]+[a-z0-9]+)*$/

function describeFailure (error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'TimeoutError' || error.name === 'AbortError' ? 'timed out' : error.message
  }

  return String(error)
}

// Where a redirect leads, or an error when that is anywhere but the
// registry's own hosts over plain HTTPS.
function redirectTarget (host: RegistryHost, from: URL, location: string): URL {
  const next = new URL(location, from)
  const allowedHost = next.hostname === host.api
    || host.redirectHosts.includes(next.hostname)
    || host.redirectSuffixes.some(suffix => next.hostname.endsWith(suffix))

  if (next.protocol !== 'https:' || next.port !== '' || next.username !== '' || next.password !== '' || !allowedHost) {
    throw new RegistryError(`redirect outside the registry refused: ${next.protocol}//${next.host}`)
  }

  return next
}

export class RegistryReader implements ImageRegistry {
  private readonly limits: RegistryLimits
  private readonly deadline: AbortSignal
  private readonly tokens = new Map<string, string>()
  private totalBytes = 0
  private requests = 0

  constructor (limits: Partial<RegistryLimits> = {}) {
    this.limits = { ...DEFAULT_REGISTRY_LIMITS, ...limits }
    this.deadline = AbortSignal.timeout(this.limits.deadlineMs)
  }

  private locate (repository: string): { host: RegistryHost, path: string } {
    const [domain, ...rest] = repository.split('/')
    const path = rest.join('/')

    if (!Object.hasOwn(REGISTRIES, domain)) {
      throw new RegistryError(`registry not supported: ${domain}`)
    }

    if (!path.split('/').every(component => PATH_COMPONENT.test(component))) {
      throw new RegistryError(`invalid repository name: ${repository}`)
    }

    return { host: REGISTRIES[domain], path }
  }

  private documentSignal (): AbortSignal {
    return AbortSignal.any([this.deadline, AbortSignal.timeout(this.limits.requestTimeoutMs)])
  }

  private async send (url: URL, init: RequestInit): Promise<Response> {
    this.requests += 1

    if (this.requests > this.limits.maxRequests) {
      throw new RegistryError('request limit reached')
    }

    try {
      return await fetch(url, init)
    } catch (error) {
      throw new RegistryError(`request to ${url.hostname} failed: ${describeFailure(error)}`)
    }
  }

  private async token (host: RegistryHost, path: string): Promise<string> {
    const cached = this.tokens.get(path)

    if (cached !== undefined) {
      return cached
    }

    const url = new URL(host.tokenUrl)
    url.searchParams.set('service', host.service)
    url.searchParams.set('scope', `repository:${path}:pull`)

    const response = await this.send(url, { redirect: 'error', signal: this.documentSignal() })

    if (!response.ok) {
      throw new RegistryError(`token request failed with status ${response.status}`)
    }

    const body = JSON.parse((await this.readBody(response, this.limits.maxDocumentBytes)).toString('utf8')) as { token?: unknown, access_token?: unknown }
    const token = body.token ?? body.access_token

    if (typeof token !== 'string' || token === '') {
      throw new RegistryError('token response carried no token')
    }

    this.tokens.set(path, token)

    return token
  }

  // One request. The bearer token goes to the API host and nowhere else.
  private async attempt (host: RegistryHost, path: string, url: URL, init: { method?: string, accept?: string, signal: AbortSignal }): Promise<Response> {
    const headers: Record<string, string> = init.accept ? { accept: init.accept } : {}

    if (url.hostname === host.api) {
      headers.authorization = `Bearer ${await this.token(host, path)}`
    }

    return this.send(url, { method: init.method ?? 'GET', headers, redirect: 'manual', signal: init.signal })
  }

  // Follows redirects by hand: each hop is checked against the registry's own
  // hosts.
  private async request (repository: string, resource: string, init: { method?: string, accept?: string, signal: AbortSignal }): Promise<Response> {
    const { host, path } = this.locate(repository)
    let url = new URL(`https://${host.api}/v2/${path}/${resource}`)
    let response = await this.attempt(host, path, url, init)

    // A token lives for a few minutes; one that ran out is replaced once.
    if (response.status === 401) {
      await response.body?.cancel()
      this.tokens.delete(path)
      response = await this.attempt(host, path, url, init)
    }

    let hops = 0

    while (REDIRECT_STATUSES.has(response.status)) {
      await response.body?.cancel()

      const location = response.headers.get('location')

      if (hops >= MAX_REDIRECTS || !location) {
        throw new RegistryError(`too many redirects for ${repository}`)
      }

      hops += 1
      url = redirectTarget(host, url, location)
      response = await this.attempt(host, path, url, init)
    }

    if (response.ok) {
      return response
    }

    await response.body?.cancel()

    // Registries limit anonymous requests per address and per hour.
    throw new RegistryError(response.status === 429
      ? `rate limited by the registry while reading ${repository}; a later re-run can succeed`
      : `${resource.split('/')[0]} request for ${repository} failed with status ${response.status}`)
  }

  private count (bytes: number, limit: number, seen: number): void {
    this.totalBytes += bytes

    if (seen > limit) {
      throw new RegistryError('response exceeds the size limit')
    }

    if (this.totalBytes > this.limits.maxTotalBytes) {
      throw new RegistryError('download budget exhausted')
    }
  }

  private async* chunks (response: Response, limit: number): AsyncGenerator<Uint8Array> {
    if (!response.body) {
      return
    }

    let seen = 0

    try {
      for await (const chunk of response.body) {
        seen += chunk.length
        this.count(chunk.length, limit, seen)
        yield chunk
      }
    } catch (error) {
      throw error instanceof RegistryError ? error : new RegistryError(`download failed: ${describeFailure(error)}`)
    }
  }

  private async readBody (response: Response, limit: number): Promise<Buffer> {
    const pieces: Uint8Array[] = []

    for await (const chunk of this.chunks(response, limit)) {
      pieces.push(chunk)
    }

    return Buffer.concat(pieces)
  }

  private async readVerified (response: Response, digest: string, limit: number): Promise<Buffer> {
    const body = await this.readBody(response, limit)

    if (`sha256:${createHash('sha256').update(body).digest('hex')}` !== digest) {
      throw new RegistryError(`content does not match ${digest}`)
    }

    return body
  }

  async resolveTag (repository: string, tag: string): Promise<string> {
    if (!TAG.test(tag)) {
      throw new RegistryError(`invalid tag: ${tag}`)
    }

    const response = await this.request(repository, `manifests/${tag}`, { method: 'HEAD', accept: MANIFEST_TYPES, signal: this.documentSignal() })
    const digest = response.headers.get('docker-content-digest') ?? ''

    if (!DIGEST.test(digest)) {
      throw new RegistryError(`registry reported no digest for ${repository}:${tag}`)
    }

    return digest
  }

  async getManifest (repository: string, digest: string): Promise<RegistryManifest> {
    const body = await this.getDocument(repository, 'manifests', digest, MANIFEST_TYPES, this.limits.maxDocumentBytes)
    const mediaType = typeof body.value.mediaType === 'string' ? body.value.mediaType : body.contentType

    return { digest, mediaType, body: body.value }
  }

  async getJson (repository: string, digest: string, maxBytes = this.limits.maxDocumentBytes): Promise<unknown> {
    return (await this.getDocument(repository, 'blobs', digest, undefined, maxBytes)).value
  }

  private async getDocument (repository: string, kind: 'manifests' | 'blobs', digest: string, accept: string | undefined, maxBytes: number): Promise<{ value: Record<string, unknown>, contentType: string }> {
    if (!DIGEST.test(digest)) {
      throw new RegistryError(`invalid digest: ${digest}`)
    }

    const response = await this.request(repository, `${kind}/${digest}`, { accept, signal: this.documentSignal() })
    const text = (await this.readVerified(response, digest, maxBytes)).toString('utf8')
    let value: unknown

    try {
      value = JSON.parse(text)
    } catch {
      throw new RegistryError(`${digest} is not JSON`)
    }

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new RegistryError(`${digest} is not a JSON object`)
    }

    return {
      value: value as Record<string, unknown>,
      contentType: (response.headers.get('content-type') ?? '').split(';')[0].trim()
    }
  }

  async* streamBlob (repository: string, digest: string): AsyncGenerator<Uint8Array> {
    if (!DIGEST.test(digest)) {
      throw new RegistryError(`invalid digest: ${digest}`)
    }

    // A layer can take longer than one document; only the overall deadline
    // bounds it.
    const response = await this.request(repository, `blobs/${digest}`, { signal: this.deadline })
    const hash = createHash('sha256')

    for await (const chunk of this.chunks(response, this.limits.maxLayerBytes)) {
      hash.update(chunk)
      yield chunk
    }

    if (`sha256:${hash.digest('hex')}` !== digest) {
      throw new RegistryError(`content does not match ${digest}`)
    }
  }
}
