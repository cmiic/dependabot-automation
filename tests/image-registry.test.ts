import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import type { TestContext } from 'node:test'

import { RegistryError, RegistryReader } from '../src/lib/image-registry.ts'

const NODE = 'docker.io/library/node'
const API = 'https://registry-1.docker.io/v2/library/node'
const TOKEN_URL = 'https://auth.docker.io/token?service=registry.docker.io&scope=repository%3Alibrary%2Fnode%3Apull'
const CDN = 'https://production.cloudfront.docker.com/blobs/data'
const BUCKET = 'https://docker-images-prod.s3.dualstack.us-east-1.amazonaws.com/registry-v2/docker/registry/v2/blobs/data?X-Amz-Signature=abc'

interface Call {
  url: string
  method: string
  authorization: string | null
  redirect: string | undefined
}

type Route = (call: Call) => Response | Promise<Response>

function digestOf (content: string | Buffer): string {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`
}

// Serves the token endpoint and whatever routes a test adds; anything else is
// a request the reader should not have made.
function mockRegistry (t: TestContext, routes: Record<string, Route>): Call[] {
  const calls: Call[] = []

  t.mock.method(globalThis, 'fetch', async (input: URL | string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    const call = { url: String(input), method: init.method ?? 'GET', authorization: headers.get('authorization'), redirect: init.redirect }
    calls.push(call)

    if (call.url === TOKEN_URL) {
      return Response.json({ token: 'pull-token' })
    }

    const route = routes[`${call.method} ${call.url}`]

    return route ? route(call) : new Response('unexpected request', { status: 500 })
  })

  return calls
}

function redirect (location: string, status = 307): Response {
  return new Response(null, { status, headers: { location } })
}

test('resolveTag asks the fixed token endpoint and sends the token to the API host', async (t) => {
  const digest = digestOf('index')
  const calls = mockRegistry(t, {
    [`HEAD ${API}/manifests/26.13.1-trixie-slim`]: () => new Response(null, { headers: { 'docker-content-digest': digest } })
  })

  assert.equal(await new RegistryReader().resolveTag(NODE, '26.13.1-trixie-slim'), digest)
  assert.deepEqual(calls, [
    { url: TOKEN_URL, method: 'GET', authorization: null, redirect: 'error' },
    { url: `${API}/manifests/26.13.1-trixie-slim`, method: 'HEAD', authorization: 'Bearer pull-token', redirect: 'manual' }
  ])
})

test('a challenge naming another token service is not followed', async (t) => {
  const digest = digestOf('index')
  let attempts = 0
  const calls = mockRegistry(t, {
    [`HEAD ${API}/manifests/latest`]: () => {
      attempts += 1

      return attempts === 1
        ? new Response(null, { status: 401, headers: { 'www-authenticate': 'Bearer realm="https://evil.example/token",service="registry.docker.io"' } })
        : new Response(null, { headers: { 'docker-content-digest': digest } })
    }
  })

  assert.equal(await new RegistryReader().resolveTag(NODE, 'latest'), digest)
  // The expired token is replaced once, from the same fixed endpoint.
  assert.deepEqual(calls.map(call => call.url), [TOKEN_URL, `${API}/manifests/latest`, TOKEN_URL, `${API}/manifests/latest`])
})

test('a request that stays unauthorized fails instead of retrying forever', async (t) => {
  const calls = mockRegistry(t, { [`HEAD ${API}/manifests/latest`]: () => new Response(null, { status: 401 }) })

  await assert.rejects(new RegistryReader().resolveTag(NODE, 'latest'), /failed with status 401/)
  assert.equal(calls.filter(call => call.method === 'HEAD').length, 2)
})

test('getManifest returns content that matches its digest and rejects content that does not', async (t) => {
  const manifest = JSON.stringify({ mediaType: 'application/vnd.oci.image.index.v1+json', manifests: [] })
  const digest = digestOf(manifest)
  const other = digestOf('something else')
  mockRegistry(t, {
    [`GET ${API}/manifests/${digest}`]: () => new Response(manifest),
    [`GET ${API}/manifests/${other}`]: () => new Response(manifest)
  })
  const reader = new RegistryReader()

  assert.deepEqual(await reader.getManifest(NODE, digest), {
    digest,
    mediaType: 'application/vnd.oci.image.index.v1+json',
    body: JSON.parse(manifest)
  })
  await assert.rejects(reader.getManifest(NODE, other), new RegistryError(`content does not match ${other}`))
})

test('getJson follows a blob redirect to the registry CDN without the token', async (t) => {
  const config = JSON.stringify({ architecture: 'amd64' })
  const digest = digestOf(config)
  const calls = mockRegistry(t, {
    [`GET ${API}/blobs/${digest}`]: () => redirect(CDN),
    [`GET ${CDN}`]: () => new Response(config)
  })

  assert.deepEqual(await new RegistryReader().getJson(NODE, digest), { architecture: 'amd64' })
  assert.deepEqual(calls.slice(1), [
    { url: `${API}/blobs/${digest}`, method: 'GET', authorization: 'Bearer pull-token', redirect: 'manual' },
    { url: CDN, method: 'GET', authorization: null, redirect: 'manual' }
  ])
})

test('getJson follows a blob redirect to the registry bucket without the token', async (t) => {
  const config = JSON.stringify({ architecture: 'arm64' })
  const digest = digestOf(config)
  const calls = mockRegistry(t, {
    [`GET ${API}/blobs/${digest}`]: () => redirect(BUCKET),
    [`GET ${BUCKET}`]: () => new Response(config)
  })

  assert.deepEqual(await new RegistryReader().getJson(NODE, digest), { architecture: 'arm64' })
  assert.deepEqual(calls.slice(1), [
    { url: `${API}/blobs/${digest}`, method: 'GET', authorization: 'Bearer pull-token', redirect: 'manual' },
    { url: BUCKET, method: 'GET', authorization: null, redirect: 'manual' }
  ])
})

test('a redirect that leaves the registry is refused before it is followed', async (t) => {
  const digest = digestOf('{}')

  for (const location of [
    'https://evil.example/blob',
    'http://production.cloudfront.docker.com/blob',
    'https://production.cloudfront.docker.com:8443/blob',
    'https://user:secret@production.cloudfront.docker.com/blob',
    'https://production.cloudfront.docker.com.evil.example/blob',
    'https://evildocker.com/blob',
    'https://other-bucket.s3.dualstack.us-east-1.amazonaws.com/blob',
    'https://docker-images-prod.s3.dualstack.eu-west-1.amazonaws.com/blob',
    'https://docker-images-prod.s3.dualstack.us-east-1.amazonaws.com.evil.example/blob',
    'http://docker-images-prod.s3.dualstack.us-east-1.amazonaws.com/blob',
    'https://169.254.169.254/latest/meta-data'
  ]) {
    const calls = mockRegistry(t, { [`GET ${API}/blobs/${digest}`]: () => redirect(location) })

    await assert.rejects(new RegistryReader().getJson(NODE, digest), /redirect outside the registry refused/, location)
    assert.deepEqual(calls.map(call => call.url), [TOKEN_URL, `${API}/blobs/${digest}`], location)
    t.mock.restoreAll()
  }
})

test('a chain of redirects ends after three hops', async (t) => {
  const digest = digestOf('{}')
  const calls = mockRegistry(t, {
    [`GET ${API}/blobs/${digest}`]: () => redirect(CDN),
    [`GET ${CDN}`]: () => redirect(CDN)
  })

  await assert.rejects(new RegistryReader().getJson(NODE, digest), /too many redirects/)
  assert.equal(calls.filter(call => call.url === CDN).length, 3)
})

test('streamBlob yields the content and fails at the end when it does not match', async (t) => {
  const layer = Buffer.from('layer bytes '.repeat(1_000))
  const digest = digestOf(layer)
  const other = digestOf('expected something else')
  mockRegistry(t, {
    [`GET ${API}/blobs/${digest}`]: () => new Response(layer),
    [`GET ${API}/blobs/${other}`]: () => new Response(layer)
  })
  const reader = new RegistryReader()
  const read = async (blob: string): Promise<Buffer> => {
    const chunks: Uint8Array[] = []

    for await (const chunk of reader.streamBlob(NODE, blob)) {
      chunks.push(chunk)
    }

    return Buffer.concat(chunks)
  }

  assert.deepEqual(await read(digest), layer)
  await assert.rejects(read(other), new RegistryError(`content does not match ${other}`))
})

test('size, download and request limits stop a reader', async (t) => {
  const document = JSON.stringify({ padding: 'x'.repeat(2_000) })
  const digest = digestOf(document)
  mockRegistry(t, { [`GET ${API}/manifests/${digest}`]: () => new Response(document), [`GET ${API}/blobs/${digest}`]: () => new Response(document) })

  await assert.rejects(new RegistryReader({ maxDocumentBytes: 1_000 }).getManifest(NODE, digest), /response exceeds the size limit/)
  await assert.rejects(new RegistryReader({ maxTotalBytes: 1_000 }).getManifest(NODE, digest), /download budget exhausted/)
  await assert.rejects(new RegistryReader({ maxRequests: 1 }).getManifest(NODE, digest), /request limit reached/)

  const stream = new RegistryReader({ maxLayerBytes: 1_000 }).streamBlob(NODE, digest)
  await assert.rejects(async () => {
    for await (const chunk of stream) {
      assert.ok(chunk)
    }
  }, /response exceeds the size limit/)
})

test('registry failures are reported, not thrown through', async (t) => {
  const digest = digestOf('{}')
  mockRegistry(t, {
    [`GET ${API}/manifests/${digest}`]: () => new Response('rate limited', { status: 429 }),
    [`GET ${API}/blobs/${digest}`]: () => { throw new DOMException('The operation timed out', 'TimeoutError') },
    [`HEAD ${API}/manifests/latest`]: () => new Response(null),
    [`HEAD ${API}/manifests/gone`]: () => new Response(null, { status: 404 })
  })
  const reader = new RegistryReader()

  await assert.rejects(reader.resolveTag(NODE, 'gone'), new RegistryError('manifests request for docker.io/library/node failed with status 404'))

  await assert.rejects(reader.getManifest(NODE, digest), new RegistryError('rate limited by the registry while reading docker.io/library/node; a later re-run can succeed'))
  await assert.rejects(reader.getJson(NODE, digest), new RegistryError('request to registry-1.docker.io failed: timed out'))
  await assert.rejects(reader.resolveTag(NODE, 'latest'), /registry reported no digest/)
})

test('documents that are not JSON objects are rejected', async (t) => {
  const text = 'plain text'
  const list = '[1, 2]'
  mockRegistry(t, {
    [`GET ${API}/blobs/${digestOf(text)}`]: () => new Response(text),
    [`GET ${API}/blobs/${digestOf(list)}`]: () => new Response(list)
  })
  const reader = new RegistryReader()

  await assert.rejects(reader.getJson(NODE, digestOf(text)), /is not JSON/)
  await assert.rejects(reader.getJson(NODE, digestOf(list)), /is not a JSON object/)
})

test('nothing is requested for a registry, repository, tag or digest the reader does not accept', async (t) => {
  const calls = mockRegistry(t, {})
  const reader = new RegistryReader()
  const digest = digestOf('{}')

  await assert.rejects(reader.getManifest('ghcr.io/owner/image', digest), new RegistryError('registry not supported: ghcr.io'))
  await assert.rejects(reader.getManifest('docker.io/library/../node', digest), /invalid repository name/)
  await assert.rejects(reader.getManifest('docker.io', digest), /invalid repository name/)
  await assert.rejects(reader.getManifest(NODE, 'sha256:short'), /invalid digest/)
  await assert.rejects(reader.getJson(NODE, 'latest'), /invalid digest/)
  await assert.rejects(reader.resolveTag(NODE, '../blobs/x'), /invalid tag/)
  await assert.rejects(async () => {
    for await (const chunk of reader.streamBlob(NODE, 'not-a-digest')) {
      assert.ok(chunk)
    }
  }, /invalid digest/)
  assert.deepEqual(calls, [])
})
