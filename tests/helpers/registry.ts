import { createHash } from 'node:crypto'

import type { ImageReferenceChange } from '../../src/lib/docker-images.ts'
import type { ImageRegistry, RegistryManifest } from '../../src/lib/image-registry.ts'
import type { TarSpec } from './tar.ts'

import { normalizeImageName } from '../../src/lib/docker-images.ts'
import { gzipLayer, inChunks } from './tar.ts'

// A registry holding two builds of one image, for tests that compare them.

export const NODE = 'docker.io/library/node'
export const DEBIAN = 'docker.io/library/debian'
export const TAG = '26.13.1-trixie-slim'
export const TRUSTED = [NODE, DEBIAN]
const OCI_MANIFEST = 'application/vnd.oci.image.manifest.v1+json'
export const OCI_INDEX = 'application/vnd.oci.image.index.v1+json'
const GZIP_LAYER = 'application/vnd.oci.image.layer.v1.tar+gzip'
export const ENTRYPOINT = 'usr/local/bin/docker-entrypoint.sh'

export function digestOf (content: string | Buffer): string {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`
}

// An in-memory registry. Content is stored under its real digest, so a fixture
// cannot name a manifest it did not publish.
export class FakeRegistry implements ImageRegistry {
  readonly tags = new Map<string, string>()
  readonly documents = new Map<string, Record<string, unknown>>()
  readonly blobs = new Map<string, Buffer>()
  readonly streamed: string[] = []
  requests = 0
  failure: Error | null = null

  putDocument (repository: string, body: Record<string, unknown>): string {
    const digest = digestOf(JSON.stringify(body))
    this.documents.set(`${repository}@${digest}`, body)

    return digest
  }

  putBlob (repository: string, data: Buffer): string {
    const digest = digestOf(data)
    this.blobs.set(`${repository}@${digest}`, data)

    return digest
  }

  private document (repository: string, digest: string): Record<string, unknown> {
    this.requests += 1

    if (this.failure) {
      throw this.failure
    }

    const body = this.documents.get(`${repository}@${digest}`)

    if (!body) {
      throw new Error(`not found: ${repository}@${digest}`)
    }

    return body
  }

  async resolveTag (repository: string, tag: string): Promise<string> {
    this.requests += 1

    if (this.failure) {
      throw this.failure
    }

    const digest = this.tags.get(`${repository}:${tag}`)

    if (!digest) {
      throw new Error(`tag not found: ${repository}:${tag}`)
    }

    return digest
  }

  async getManifest (repository: string, digest: string): Promise<RegistryManifest> {
    const body = this.document(repository, digest)

    return { digest, mediaType: String(body.mediaType ?? ''), body }
  }

  async getJson (repository: string, digest: string): Promise<unknown> {
    return this.document(repository, digest)
  }

  async* streamBlob (repository: string, digest: string): AsyncGenerator<Uint8Array> {
    this.requests += 1
    this.streamed.push(digest)

    const data = this.blobs.get(`${repository}@${digest}`)

    if (!data) {
      throw new Error(`blob not found: ${repository}@${digest}`)
    }

    yield* inChunks(data)
  }
}

export interface ImageSpec {
  platforms: string[]
  single: boolean
  baseName: string | null
  declareBaseDigest: boolean
  // Declare the base in config labels, the way some build tools do.
  baseInLabels: boolean
  // Point the base digest at the base image's index rather than its manifest.
  baseAsIndex: boolean
  // Start the image with a layer its declared base does not have.
  foreignBaseLayer: boolean
  baseLayer: TarSpec[]
  appLayers: TarSpec[][]
  layerMediaType: string
  config: Record<string, unknown>
  created: string
  revision: string | null
  packages: Record<string, string> | null
}

// Shaped after a real slim Node image: a user, the runtime with the package
// manager's bookkeeping beside it, and an entrypoint script.
export function imageSpec (build: 'old' | 'new'): ImageSpec {
  const old = build === 'old'
  const stamp = old ? 'deb13u4' : 'deb13u5'
  const mtime = old ? 1_794_000_000 : 1_795_000_000

  return {
    platforms: ['linux/amd64', 'linux/arm64/v8'],
    single: false,
    baseName: 'debian:trixie-slim',
    declareBaseDigest: true,
    baseInLabels: false,
    baseAsIndex: false,
    foreignBaseLayer: false,
    baseLayer: [{ path: 'usr/lib/libssl.so.3', mode: 0o755, content: `openssl for ${stamp}`, mtime }],
    appLayers: [
      [
        { path: 'etc/passwd', content: 'node:x:1000:1000::/home/node:/bin/bash\n' },
        { path: 'etc/shadow', mode: 0o640, content: `node:!:${stamp}::::::\n`, mtime }
      ],
      [
        { path: 'usr/local/bin/node', mode: 0o755, content: 'the node binary', mtime },
        { path: 'etc/ld.so.cache', content: `cache for ${stamp}`, mtime },
        { path: 'var/lib/dpkg/status', content: `Package: libc6\nVersion: ${stamp}\n`, mtime },
        { path: 'var/log/', flag: '5', mtime },
        { path: 'var/log/dpkg.log', content: `installed ${stamp}\n`, mtime }
      ],
      [{ path: ENTRYPOINT, mode: 0o755, content: '#!/bin/sh\nexec "$@"\n', mtime }]
    ],
    layerMediaType: GZIP_LAYER,
    config: {
      Env: ['PATH=/usr/local/bin:/usr/bin', 'NODE_VERSION=26.13.1'],
      Entrypoint: ['docker-entrypoint.sh'],
      Cmd: ['node'],
      Labels: { 'org.opencontainers.image.created': old ? '2026-11-11T18:42:17Z' : '2026-11-24T04:42:26Z' }
    },
    created: old ? '2026-11-11T18:42:17Z' : '2026-11-24T04:42:26Z',
    revision: '1274f3ee37d4d0e59d308ea25b83d9e21e4db862',
    packages: { openssl: old ? '3.5.7-1~deb13u3' : '3.5.9-1~deb13u1', nodejs: '26.13.1' }
  }
}

function platformObject (platform: string): Record<string, string> {
  const [os, architecture, variant] = platform.split('/')

  return variant ? { os, architecture, variant } : { os, architecture }
}

function baseRepository (spec: ImageSpec): string {
  return normalizeImageName((spec.baseName ?? 'debian').split(':')[0])
}

// Publishes an image and the base it declares, and returns the digest a
// Dockerfile would pin: the index, or the manifest of a single-platform image.
export function publish (registry: FakeRegistry, repository: string, spec: ImageSpec): string {
  const baseRepo = baseRepository(spec)
  const entries: Record<string, unknown>[] = []
  const baseEntries: Record<string, unknown>[] = []

  for (const platform of spec.single ? spec.platforms.slice(0, 1) : spec.platforms) {
    const layer = (specs: TarSpec[]): Buffer => gzipLayer([...specs, { path: 'etc/platform', content: platform, mtime: 1 }])
    const baseLayer = registry.putBlob(baseRepo, layer(spec.baseLayer))
    const baseManifest = registry.putDocument(baseRepo, {
      mediaType: OCI_MANIFEST,
      config: { digest: registry.putDocument(baseRepo, { ...platformObject(platform), config: {} }) },
      layers: [{ mediaType: GZIP_LAYER, digest: baseLayer }]
    })
    baseEntries.push({ mediaType: OCI_MANIFEST, digest: baseManifest, platform: platformObject(platform) })

    const baseIndex = registry.putDocument(baseRepo, { mediaType: OCI_INDEX, manifests: [...baseEntries] })
    const declared: Record<string, string> = {}

    if (spec.baseName !== null) {
      declared['org.opencontainers.image.base.name'] = spec.baseName

      if (spec.declareBaseDigest) {
        declared['org.opencontainers.image.base.digest'] = spec.baseAsIndex ? baseIndex : baseManifest
      }
    }

    const annotations: Record<string, string> = {
      'org.opencontainers.image.created': spec.created,
      ...(spec.revision === null ? {} : { 'org.opencontainers.image.revision': spec.revision }),
      ...(spec.baseInLabels ? {} : declared)
    }
    const runtime = spec.baseInLabels
      ? { ...spec.config, Labels: { ...(spec.config.Labels as Record<string, string>), ...declared } }
      : spec.config
    const firstLayer = spec.foreignBaseLayer
      ? registry.putBlob(repository, layer([{ path: 'usr/lib/libssl.so.3', mode: 0o755, content: 'not from the base' }]))
      : baseLayer
    const manifest = registry.putDocument(repository, {
      mediaType: OCI_MANIFEST,
      config: { digest: registry.putDocument(repository, { ...platformObject(platform), created: spec.created, config: runtime }) },
      layers: [
        { mediaType: GZIP_LAYER, digest: firstLayer },
        ...spec.appLayers.map(specs => ({ mediaType: spec.layerMediaType, digest: registry.putBlob(repository, layer(specs)) }))
      ],
      annotations
    })

    entries.push({ mediaType: OCI_MANIFEST, digest: manifest, platform: platformObject(platform) })

    if (spec.packages !== null) {
      const sbom = registry.putDocument(repository, {
        predicate: { packages: Object.entries(spec.packages).map(([name, versionInfo]) => ({ name, versionInfo })) }
      })
      const attestation = registry.putDocument(repository, {
        mediaType: OCI_MANIFEST,
        layers: [{ digest: sbom, annotations: { 'in-toto.io/predicate-type': 'https://spdx.dev/Document' } }]
      })

      entries.push({
        mediaType: OCI_MANIFEST,
        digest: attestation,
        platform: { os: 'unknown', architecture: 'unknown' },
        annotations: { 'vnd.docker.reference.type': 'attestation-manifest', 'vnd.docker.reference.digest': manifest }
      })
    }
  }

  if (spec.baseName?.includes(':')) {
    registry.tags.set(`${baseRepo}:${spec.baseName.split(':')[1]}`, registry.putDocument(baseRepo, { mediaType: OCI_INDEX, manifests: baseEntries }))
  }

  return spec.single
    ? String(entries[0].digest)
    : registry.putDocument(repository, { mediaType: OCI_INDEX, manifests: entries })
}

export interface Scenario {
  registry: FakeRegistry
  change: ImageReferenceChange
  oldSpec: ImageSpec
  newSpec: ImageSpec
}

export function scenario (adjust: (newSpec: ImageSpec, oldSpec: ImageSpec) => void = () => {}): Scenario {
  const registry = new FakeRegistry()
  const oldSpec = imageSpec('old')
  const newSpec = imageSpec('new')

  adjust(newSpec, oldSpec)

  const from = publish(registry, NODE, oldSpec)
  const to = publish(registry, NODE, newSpec)

  registry.tags.set(`${NODE}:${TAG}`, to)

  return {
    registry,
    oldSpec,
    newSpec,
    change: { file: 'Dockerfile', line: 17, from: { name: NODE, tag: TAG, digest: from }, to: { name: NODE, tag: TAG, digest: to } }
  }
}
