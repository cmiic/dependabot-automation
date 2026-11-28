import type { ImageCheckResult, ImageReferenceChange, TrustedImages } from './docker-images.ts'
import type { ImageRegistry, RegistryManifest } from './image-registry.ts'
import type { TarEntry } from './tar-entries.ts'

import { VERIFIED_REBUILD_STATUS } from './approval-signal.ts'
import { compareStrings } from './compare-strings.ts'
import {
  formatImageReference,
  isTrustedImage,
  normalizeImageName,
  parseImageReference,
  parseTrustedImages,
  resolveImageStatus
} from './docker-images.ts'
import { sameLibraryCache, sameShadowAccounts } from './bookkeeping-files.ts'
import { readGzipLayerEntries } from './tar-entries.ts'

// A digest-only update is new content under an unchanged tag. Nothing in a
// registry is signed, so the question this module answers is narrower than "is
// it safe": is the new image the old one rebuilt on a newer base image? It is
// when the base comes from a trusted repository, the image config is unchanged
// and every file above the base is the same, package-manager bookkeeping aside.

export type DigestOnlyMode = 'manual' | 'evidence' | 'verified-rebuild'

export type Criterion = 'tag-current' | 'same-platforms' | 'same-config' | 'base-declared' | 'base-genuine' | 'same-content'

export interface CriterionFailure {
  criterion: Criterion
  platform: string | null
  detail: string
}

export interface PlatformEvidence {
  platform: string
  oldCreated: string | null
  newCreated: string | null
  oldRevision: string | null
  newRevision: string | null
  baseName: string | null
  oldBaseDigest: string | null
  newBaseDigest: string | null
  contentCompared: boolean
  layersAboveBase: number
  identicalEntries: number
  bookkeepingPaths: string[]
  otherPaths: string[]
}

export interface PackageChange {
  name: string
  from: string
  to: string
}

export interface RebuildEvidence {
  image: string
  fromDigest: string | null
  toDigest: string | null
  verified: boolean
  // Why no comparison could be made at all; null when one was.
  unavailable: string | null
  failures: CriterionFailure[]
  platforms: PlatformEvidence[]
  // Whether the base tag serves the new base digest right now.
  baseCurrent: boolean | null
  packageChanges: PackageChange[] | null
  packagePlatform: string | null
}

export interface LayerComparison {
  identical: number
  bookkeeping: string[]
  violations: string[]
  // The first path that comes at another place among the entries both layers
  // have; null when they come in the same order.
  reordered: string | null
}

class EvidenceError extends Error {}

interface LayerDescriptor {
  digest: string
  mediaType: string
}

interface PlatformImage {
  manifest: Record<string, unknown>
  config: Record<string, unknown>
  layers: LayerDescriptor[]
}

interface PlatformList {
  single: boolean
  platforms: Map<string, string>
  // Attestation manifest digest by the digest of the image it describes.
  attestations: Map<string, string>
  duplicates: string[]
}

interface DeclaredBase {
  name: string
  repository: string
  tag: string | null
  digest: string
}

const SINGLE_PLATFORM = 'single manifest'
// What an index entry that is not an image carries where an image has its
// platform; no runtime selects it.
const NO_PLATFORM = 'unknown/unknown'
const PREFERRED_PLATFORM = 'linux/amd64'
const DIGEST = /^sha256:[0-9a-f]{64}$/
const CREATED = 'org.opencontainers.image.created'
const GZIP_LAYER_TYPES = new Set([
  'application/vnd.oci.image.layer.v1.tar+gzip',
  'application/vnd.docker.image.rootfs.diff.tar.gzip'
])
const SBOM_PREDICATE = 'https://spdx.dev/Document'
const MAX_SBOM_BYTES = 32 * 1024 * 1024
const MAX_LISTED_PATHS = 30
const MAX_LISTED_PACKAGES = 30
const MAX_DETAILS_LENGTH = 20_000

// Files a package manager rewrites whenever the packages below it change, as
// seen in a real rebuild of a Debian-based image. The list is closed on
// purpose: a difference anywhere else keeps the update with a reviewer.
const BOOKKEEPING_FILES = new Set([
  'var/cache/ldconfig/aux-cache',
  'var/lib/dpkg/status',
  'var/lib/dpkg/status-old'
])
const BOOKKEEPING_TREES = ['var/log/']
// Below these only directories may come and go; a file has to stay as it was.
const BOOKKEEPING_DIRECTORY_TREES = ['var/cache/debconf/']
// These may differ only the way the check for each allows.
const CHECKED_FILES = new Map<string, (before: Buffer, after: Buffer) => boolean>([
  ['etc/ld.so.cache', sameLibraryCache],
  ['etc/shadow', sameShadowAccounts],
  ['etc/shadow-', sameShadowAccounts]
])

function asRecord (value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function asString (value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function shortDigest (digest: string | null): string {
  return digest === null ? 'none' : `${digest.slice(0, 19)}…`
}

// Key order is not part of a JSON document's meaning; two configs are equal
// when they are equal after sorting it away.
export function stableStringify (value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(item => stableStringify(item)).join(',')}]`
  }

  const record = asRecord(value)

  if (record === null) {
    return JSON.stringify(value) ?? 'null'
  }

  const members = Object.keys(record).sort(compareStrings).map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`)

  return `{${members.join(',')}}`
}

function platformKey (platform: unknown): string {
  const record = asRecord(platform)

  if (record === null) {
    return 'unknown'
  }

  const variant = asString(record.variant)
  const osVersion = asString(record['os.version'])
  const name = [asString(record.os) ?? 'unknown', asString(record.architecture) ?? 'unknown', ...(variant === null ? [] : [variant])].join('/')

  return osVersion === null ? name : `${name}@${osVersion}`
}

export function listPlatforms (top: RegistryManifest): PlatformList {
  const list: PlatformList = { single: false, platforms: new Map(), attestations: new Map(), duplicates: [] }

  if (!Array.isArray(top.body.manifests)) {
    list.single = true
    list.platforms.set(SINGLE_PLATFORM, top.digest)

    return list
  }

  for (const item of top.body.manifests) {
    const entry = asRecord(item)
    const digest = asString(entry?.digest)

    if (entry === null || digest === null) {
      throw new EvidenceError('malformed image index')
    }

    const annotations = asRecord(entry.annotations)
    const key = platformKey(entry.platform)

    // A runtime picks an entry by its platform and does not read annotations:
    // one that names a platform is an image, whatever it says it is.
    if (key === NO_PLATFORM && annotations?.['vnd.docker.reference.type'] === 'attestation-manifest') {
      const subject = asString(annotations['vnd.docker.reference.digest'])

      if (subject !== null) {
        list.attestations.set(subject, digest)
      }

      continue
    }

    if (list.platforms.has(key)) {
      list.duplicates.push(key)
    }

    list.platforms.set(key, digest)
  }

  return list
}

function layerDescriptors (manifest: Record<string, unknown>): LayerDescriptor[] {
  if (!Array.isArray(manifest.layers)) {
    throw new EvidenceError('manifest lists no layers')
  }

  return manifest.layers.map((item) => {
    const layer = asRecord(item)
    const digest = asString(layer?.digest)

    if (digest === null) {
      throw new EvidenceError('malformed layer descriptor')
    }

    return { digest, mediaType: asString(layer?.mediaType) ?? '' }
  })
}

async function fetchPlatformImage (registry: ImageRegistry, repository: string, digest: string, top: RegistryManifest): Promise<PlatformImage> {
  const manifest = digest === top.digest ? top.body : (await registry.getManifest(repository, digest)).body
  const configDigest = asString(asRecord(manifest.config)?.digest)

  if (configDigest === null) {
    throw new EvidenceError('manifest names no image config')
  }

  const config = asRecord(await registry.getJson(repository, configDigest))

  if (config === null) {
    throw new EvidenceError('image config is not an object')
  }

  return { manifest, config, layers: layerDescriptors(manifest) }
}

// Everything that decides how a container or a downstream build behaves,
// whatever the field is called: the whole runtime config, not a list of known
// fields. Only the build date is left out, which every rebuild changes.
export function comparableConfig (config: Record<string, unknown>): Record<string, unknown> {
  const runtime = { ...asRecord(config.config) }
  const labels = { ...asRecord(runtime.Labels) }

  delete labels[CREATED]
  runtime.Labels = labels

  return {
    'os': config.os ?? null,
    'architecture': config.architecture ?? null,
    'variant': config.variant ?? null,
    'os.version': config['os.version'] ?? null,
    'os.features': config['os.features'] ?? null,
    'config': runtime
  }
}

function differingConfigKeys (oldConfig: Record<string, unknown>, newConfig: Record<string, unknown>): string[] {
  const flatten = (config: Record<string, unknown>): Record<string, unknown> => {
    const { config: runtime, ...platform } = comparableConfig(config)

    return { ...platform, ...asRecord(runtime) }
  }
  const before = flatten(oldConfig)
  const after = flatten(newConfig)

  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(key => stableStringify(before[key]) !== stableStringify(after[key]))
    .sort(compareStrings)
}

// An annotation on the manifest, or the label of the same name that build
// tools write into the config instead.
function imageAnnotation (image: PlatformImage, key: string): string | null {
  return asString(asRecord(image.manifest.annotations)?.[key])
    ?? asString(asRecord(asRecord(image.config.config)?.Labels)?.[key])
}

function declaredBase (image: PlatformImage): DeclaredBase | string {
  const name = imageAnnotation(image, 'org.opencontainers.image.base.name')
  const digest = imageAnnotation(image, 'org.opencontainers.image.base.digest')

  if (name === null || digest === null) {
    return 'declares no base image name and digest'
  }

  const reference = parseImageReference(name)

  if (reference === null || !DIGEST.test(digest)) {
    return 'declares a base image that cannot be read'
  }

  // Without a tag there is no telling whether old and new follow the same
  // line of the base image.
  if (reference.tag === null) {
    return 'declares a base image without a tag'
  }

  return { name, repository: normalizeImageName(reference.name), tag: reference.tag, digest }
}

// The platform an image is for, as an index of its base would list it. A
// single manifest stands in no index that says so; its config does.
function basePlatform (platform: string, image: PlatformImage): string {
  return platform === SINGLE_PLATFORM ? platformKey(image.config) : platform
}

async function fetchBaseLayers (registry: ImageRegistry, base: DeclaredBase, platform: string): Promise<string[] | null> {
  let manifest = await registry.getManifest(base.repository, base.digest)

  // The digest names the base for this platform, or the index that holds it.
  if (Array.isArray(manifest.body.manifests)) {
    const digest = listPlatforms(manifest).platforms.get(platform)

    if (digest === undefined) {
      return null
    }

    manifest = await registry.getManifest(base.repository, digest)
  }

  return layerDescriptors(manifest.body).map(layer => layer.digest)
}

function startsWith (layers: LayerDescriptor[], prefix: string[]): boolean {
  return prefix.length <= layers.length && prefix.every((digest, index) => layers[index].digest === digest)
}

// The path a layer entry is extracted to, or null when the name does not say
// so plainly: `var/log/../../bin/sh` starts like a log file and is not one.
function extractionPath (path: string): string | null {
  const segments = path.replace(/^\.?\//, '').replace(/\/$/, '').split('/')

  return segments.some(segment => segment === '' || segment === '.' || segment === '..') ? null : segments.join('/')
}

function isBelowTree (path: string, trees: string[]): boolean {
  return trees.some(tree => path.startsWith(tree) && path.length > tree.length)
}

export function isBookkeepingPath (path: string): boolean {
  const normalized = extractionPath(path)

  return normalized !== null && (
    BOOKKEEPING_FILES.has(normalized)
    || CHECKED_FILES.has(normalized)
    || isBelowTree(normalized, BOOKKEEPING_TREES)
    || isBelowTree(normalized, BOOKKEEPING_DIRECTORY_TREES)
  )
}

// Whether the layer reader should keep the content of the file at this path
// beside its hash.
export function keepsContent (path: string): boolean {
  return CHECKED_FILES.has(extractionPath(path) ?? '')
}

// Bookkeeping is data: a directory, or a plain file nothing can execute.
function isInertEntry (entry: TarEntry): boolean {
  return entry.type === 'directory'
    || (entry.type === 'file' && (entry.mode & 0o7111) === 0 && Object.keys(entry.xattrs).length === 0)
}

// A checked file is the same file on both sides -- one entry, same owner and
// mode -- whose content differs only where its check allows.
function isCheckedDifference (check: (before: Buffer, after: Buffer) => boolean, oldGroup: TarEntry[], newGroup: TarEntry[]): boolean {
  if (oldGroup.length !== 1 || newGroup.length !== 1) {
    return false
  }

  const [before] = oldGroup
  const [after] = newGroup

  return before.content !== undefined
    && after.content !== undefined
    && isInertEntry(before)
    && entrySignature({ ...before, size: 0, sha256: '' }) === entrySignature({ ...after, size: 0, sha256: '' })
    && check(before.content, after.content)
}

// Whether what differs at this path is something a rebuild changes.
function isBookkeepingDifference (path: string, oldGroup: TarEntry[], newGroup: TarEntry[]): boolean {
  const normalized = extractionPath(path)

  if (normalized === null) {
    return false
  }

  const entries = [...oldGroup, ...newGroup]
  const check = CHECKED_FILES.get(normalized)

  if (check !== undefined) {
    return isCheckedDifference(check, oldGroup, newGroup)
  }

  if (isBelowTree(normalized, BOOKKEEPING_DIRECTORY_TREES)) {
    return entries.every(entry => entry.type === 'directory')
  }

  return (BOOKKEEPING_FILES.has(normalized) || isBelowTree(normalized, BOOKKEEPING_TREES)) && entries.every(entry => isInertEntry(entry))
}

// A hard link is the same file as its target. One that reaches into the
// bookkeeping from outside it would change whenever a file there does.
function linksIntoBookkeeping (path: string, entries: TarEntry[]): boolean {
  return !isBookkeepingPath(path) && entries.some(entry => entry.type === 'hardlink'
    && (extractionPath(entry.linkTarget) === null || isBookkeepingPath(entry.linkTarget)))
}

// A file below a symbolic link is written where the link leads, which need
// not be bookkeeping at all.
function isBelowSymlink (path: string, symlinks: Set<string>): boolean {
  const segments = (extractionPath(path) ?? path).split('/')

  return segments.slice(1).some((_segment, index) => symlinks.has(segments.slice(0, index + 1).join('/')))
}

function entrySignature (entry: TarEntry): string {
  return stableStringify([entry.type, entry.mode, entry.uid, entry.gid, entry.linkTarget, entry.device, entry.size, entry.sha256, entry.xattrs])
}

function groupByPath (entries: TarEntry[]): Map<string, TarEntry[]> {
  const groups = new Map<string, TarEntry[]>()

  for (const entry of entries) {
    const group = groups.get(entry.path)

    if (group) {
      group.push(entry)
    } else {
      groups.set(entry.path, [entry])
    }
  }

  return groups
}

// `symlinks` collects the symbolic links seen so far and is handed on from one
// layer to the next above it. Those of the base are not in it: the base is
// taken on trust as a whole.
export function compareLayerEntries (oldEntries: TarEntry[], newEntries: TarEntry[], symlinks = new Set<string>()): LayerComparison {
  for (const entry of [...oldEntries, ...newEntries]) {
    if (entry.type === 'symlink') {
      symlinks.add(extractionPath(entry.path) ?? entry.path)
    }
  }

  const before = groupByPath(oldEntries)
  const after = groupByPath(newEntries)
  const comparison: LayerComparison = { identical: 0, bookkeeping: [], violations: [], reordered: null }

  for (const path of [...new Set([...before.keys(), ...after.keys()])].sort(compareStrings)) {
    const oldGroup = before.get(path) ?? []
    const newGroup = after.get(path) ?? []
    const same = oldGroup.length === newGroup.length
      && oldGroup.every((entry, index) => entrySignature(entry) === entrySignature(newGroup[index]))

    if (linksIntoBookkeeping(path, [...oldGroup, ...newGroup])) {
      comparison.violations.push(path)
    } else if (same) {
      comparison.identical += oldGroup.length
    } else if (!isBelowSymlink(path, symlinks) && isBookkeepingDifference(path, oldGroup, newGroup)) {
      comparison.bookkeeping.push(path)
    } else {
      comparison.violations.push(path)
    }
  }

  // What a hard link points at depends on what was extracted before it, so
  // the same entries in another order can be another file system.
  const differing = new Set([...comparison.bookkeeping, ...comparison.violations])
  const order = (entries: TarEntry[]): string[] => entries.filter(entry => !differing.has(entry.path)).map(entry => entry.path)
  const oldOrder = order(oldEntries)

  comparison.reordered = order(newEntries).find((path, index) => path !== oldOrder[index]) ?? null

  return comparison
}

function packageVersions (document: unknown): Map<string, string> {
  const packages = asRecord(asRecord(document)?.predicate)?.packages
  const versions = new Map<string, Set<string>>()

  for (const item of Array.isArray(packages) ? packages : []) {
    const name = asString(asRecord(item)?.name)
    const version = asString(asRecord(item)?.versionInfo)

    if (name !== null && version !== null) {
      versions.set(name, (versions.get(name) ?? new Set()).add(version))
    }
  }

  return new Map([...versions].map(([name, set]) => [name, [...set].sort(compareStrings).join(', ')]))
}

export function diffPackages (oldDocument: unknown, newDocument: unknown): PackageChange[] {
  const before = packageVersions(oldDocument)
  const after = packageVersions(newDocument)

  return [...new Set([...before.keys(), ...after.keys()])]
    .filter(name => before.get(name) !== after.get(name))
    .sort(compareStrings)
    .map(name => ({ name, from: before.get(name) ?? 'absent', to: after.get(name) ?? 'absent' }))
}

async function fetchSbom (registry: ImageRegistry, repository: string, list: PlatformList, platform: string): Promise<unknown> {
  const attestation = list.attestations.get(list.platforms.get(platform) ?? '')

  if (attestation === undefined) {
    return null
  }

  const manifest = await registry.getManifest(repository, attestation)
  const layers = Array.isArray(manifest.body.layers) ? manifest.body.layers : []
  const digest = layers
    .map(layer => asRecord(layer))
    .find(layer => asRecord(layer?.annotations)?.['in-toto.io/predicate-type'] === SBOM_PREDICATE)
    ?.digest

  return typeof digest === 'string' ? registry.getJson(repository, digest, MAX_SBOM_BYTES) : null
}

async function compareContent ({ registry, repository, oldLayers, newLayers, platform }: {
  registry: ImageRegistry
  repository: string
  oldLayers: LayerDescriptor[]
  newLayers: LayerDescriptor[]
  platform: PlatformEvidence
}): Promise<string | null> {
  const symlinks = new Set<string>()
  let reordered: string | null = null

  for (const [index, oldLayer] of oldLayers.entries()) {
    const newLayer = newLayers[index]

    if (!GZIP_LAYER_TYPES.has(oldLayer.mediaType) || !GZIP_LAYER_TYPES.has(newLayer.mediaType)) {
      return 'unsupported layer format'
    }

    // A layer both images share is read as well: a hard link in it can point
    // at a file that another layer changes.
    const oldEntries = await readGzipLayerEntries(registry.streamBlob(repository, oldLayer.digest), {}, keepsContent)
    const comparison = compareLayerEntries(
      oldEntries,
      oldLayer.digest === newLayer.digest ? oldEntries : await readGzipLayerEntries(registry.streamBlob(repository, newLayer.digest), {}, keepsContent),
      symlinks
    )

    platform.identicalEntries += oldLayer.digest === newLayer.digest ? 0 : comparison.identical
    platform.bookkeepingPaths.push(...comparison.bookkeeping)
    platform.otherPaths.push(...comparison.violations)
    reordered ??= comparison.reordered
  }

  platform.contentCompared = true

  if (platform.otherPaths.length > 0) {
    return `${platform.otherPaths.length} path(s) differ outside package-manager bookkeeping`
  }

  return reordered === null ? null : `layer entries come in a different order, first at ${reordered}`
}

async function comparePlatform ({ registry, repository, trusted, evidence, platform, oldImage, newImage }: {
  registry: ImageRegistry
  repository: string
  trusted: TrustedImages
  evidence: RebuildEvidence
  platform: PlatformEvidence
  oldImage: PlatformImage
  newImage: PlatformImage
}): Promise<void> {
  const fail = (criterion: Criterion, detail: string): void => {
    evidence.failures.push({ criterion, platform: platform.platform, detail })
  }

  if (stableStringify(comparableConfig(oldImage.config)) !== stableStringify(comparableConfig(newImage.config))) {
    fail('same-config', `changed: ${differingConfigKeys(oldImage.config, newImage.config).join(', ')}`)
  }

  const oldBase = declaredBase(oldImage)
  const newBase = declaredBase(newImage)

  if (typeof newBase === 'string') {
    fail('base-declared', `new image ${newBase}`)

    return
  }

  if (typeof oldBase === 'string') {
    fail('base-declared', `old image ${oldBase}`)

    return
  }

  platform.baseName = newBase.name
  platform.oldBaseDigest = oldBase.digest
  platform.newBaseDigest = newBase.digest

  if (oldBase.repository !== newBase.repository || oldBase.tag !== newBase.tag) {
    fail('base-declared', `base image changed from ${oldBase.name} to ${newBase.name}`)

    return
  }

  if (!isTrustedImage(newBase.repository, trusted)) {
    fail('base-declared', `base image ${newBase.repository} is not in trusted-images`)

    return
  }

  const oldBaseLayers = await fetchBaseLayers(registry, oldBase, basePlatform(platform.platform, oldImage))
  const newBaseLayers = await fetchBaseLayers(registry, newBase, basePlatform(platform.platform, newImage))

  if (oldBaseLayers === null || !startsWith(oldImage.layers, oldBaseLayers)) {
    fail('base-genuine', 'old image does not start with the layers of its declared base')

    return
  }

  if (newBaseLayers === null || !startsWith(newImage.layers, newBaseLayers)) {
    fail('base-genuine', 'new image does not start with the layers of its declared base')

    return
  }

  const oldLayers = oldImage.layers.slice(oldBaseLayers.length)
  const newLayers = newImage.layers.slice(newBaseLayers.length)

  platform.layersAboveBase = newLayers.length

  if (oldLayers.length !== newLayers.length) {
    fail('same-content', `layers above the base changed from ${oldLayers.length} to ${newLayers.length}`)

    return
  }

  // Layers are the expensive part. Once anything has failed the update stays
  // with a reviewer whatever they contain, so they are not downloaded.
  if (evidence.failures.length > 0) {
    return
  }

  const failure = await compareContent({ registry, repository, oldLayers, newLayers, platform })

  if (failure !== null) {
    fail('same-content', failure)
  }
}

function newPlatformEvidence (platform: string, oldImage: PlatformImage, newImage: PlatformImage): PlatformEvidence {
  return {
    platform,
    oldCreated: imageAnnotation(oldImage, CREATED) ?? asString(oldImage.config.created),
    newCreated: imageAnnotation(newImage, CREATED) ?? asString(newImage.config.created),
    oldRevision: imageAnnotation(oldImage, 'org.opencontainers.image.revision'),
    newRevision: imageAnnotation(newImage, 'org.opencontainers.image.revision'),
    baseName: null,
    oldBaseDigest: null,
    newBaseDigest: null,
    contentCompared: false,
    layersAboveBase: 0,
    identicalEntries: 0,
    bookkeepingPaths: [],
    otherPaths: []
  }
}

function primaryPlatform (evidence: RebuildEvidence): PlatformEvidence | undefined {
  return evidence.platforms.find(platform => platform.platform === PREFERRED_PLATFORM) ?? evidence.platforms[0]
}

// Context for a reviewer, never a criterion: a failure here leaves a gap in
// the comment and nothing else.
async function addInformation ({ registry, repository, trusted, evidence, oldList, newList }: {
  registry: ImageRegistry
  repository: string
  trusted: TrustedImages
  evidence: RebuildEvidence
  oldList: PlatformList
  newList: PlatformList
}): Promise<void> {
  const primary = primaryPlatform(evidence)

  if (primary === undefined) {
    return
  }

  try {
    const base = primary.baseName === null ? null : parseImageReference(primary.baseName)

    const baseRepository = base === null ? null : normalizeImageName(base.name)

    // Nothing is asked of a repository that is not trusted, not even this.
    if (base?.tag && baseRepository !== null && primary.newBaseDigest !== null && isTrustedImage(baseRepository, trusted)) {
      const current = await registry.resolveTag(baseRepository, base.tag)
      const served = current === primary.newBaseDigest
        || [...listPlatforms(await registry.getManifest(baseRepository, current)).platforms.values()].includes(primary.newBaseDigest)

      evidence.baseCurrent = served
    }
  } catch {
    evidence.baseCurrent = null
  }

  try {
    const oldSbom = await fetchSbom(registry, repository, oldList, primary.platform)
    const newSbom = await fetchSbom(registry, repository, newList, primary.platform)

    if (oldSbom !== null && newSbom !== null) {
      evidence.packageChanges = diffPackages(oldSbom, newSbom)
      evidence.packagePlatform = primary.platform
    }
  } catch {
    evidence.packageChanges = null
  }
}

async function gatherEvidence ({ change, trusted, registry, evidence }: {
  change: ImageReferenceChange
  trusted: TrustedImages
  registry: ImageRegistry
  evidence: RebuildEvidence
}): Promise<void> {
  const { from, to } = change

  if (from.digest === null || to.digest === null) {
    throw new EvidenceError('the reference is not pinned to a digest on both sides')
  }

  const repository = normalizeImageName(to.name)

  if (to.tag === null) {
    evidence.failures.push({ criterion: 'tag-current', platform: null, detail: 'the reference has no tag to resolve' })
  } else {
    const current = await registry.resolveTag(repository, to.tag)

    if (current !== to.digest) {
      evidence.failures.push({ criterion: 'tag-current', platform: null, detail: `the tag now resolves to ${shortDigest(current)}` })
    }
  }

  const oldTop = await registry.getManifest(repository, from.digest)
  const newTop = await registry.getManifest(repository, to.digest)
  const oldList = listPlatforms(oldTop)
  const newList = listPlatforms(newTop)
  const oldKeys = [...oldList.platforms.keys()].sort(compareStrings)
  const newKeys = [...newList.platforms.keys()].sort(compareStrings)

  if (oldList.single !== newList.single) {
    evidence.failures.push({ criterion: 'same-platforms', platform: null, detail: 'one side is a single image and the other an image index' })
  } else if (oldList.duplicates.length > 0 || newList.duplicates.length > 0) {
    evidence.failures.push({ criterion: 'same-platforms', platform: null, detail: 'a platform is listed more than once' })
  } else if (oldKeys.join(',') !== newKeys.join(',')) {
    evidence.failures.push({ criterion: 'same-platforms', platform: null, detail: `platforms changed from ${oldKeys.join(', ')} to ${newKeys.join(', ')}` })
  }

  for (const key of newKeys.filter(key => oldList.platforms.has(key))) {
    const oldImage = await fetchPlatformImage(registry, repository, oldList.platforms.get(key) ?? '', oldTop)
    const newImage = await fetchPlatformImage(registry, repository, newList.platforms.get(key) ?? '', newTop)
    const platform = newPlatformEvidence(key, oldImage, newImage)

    evidence.platforms.push(platform)
    await comparePlatform({ registry, repository, trusted, evidence, platform, oldImage, newImage })
  }

  await addInformation({ registry, repository, trusted, evidence, oldList, newList })
}

export async function collectRebuildEvidence ({ change, trusted, registry }: {
  change: ImageReferenceChange
  trusted: TrustedImages
  registry: ImageRegistry
}): Promise<RebuildEvidence> {
  const evidence: RebuildEvidence = {
    image: formatImageReference({ ...change.to, digest: null }),
    fromDigest: change.from.digest,
    toDigest: change.to.digest,
    verified: false,
    unavailable: null,
    failures: [],
    platforms: [],
    baseCurrent: null,
    packageChanges: null,
    packagePlatform: null
  }

  try {
    await gatherEvidence({ change, trusted, registry, evidence })
  } catch (error) {
    // A registry that is down, slow or unknown, a layer in a format this
    // cannot read: no comparison, so no verdict but "not verified".
    evidence.unavailable = error instanceof Error ? error.message : String(error)
  }

  evidence.verified = evidence.unavailable === null
    && evidence.failures.length === 0
    && evidence.platforms.length > 0
    && evidence.platforms.every(platform => platform.contentCompared)

  return evidence
}

// Registry content is written by whoever published the image and ends up in a
// comment the bot posts. It is shown only inside a code span, with everything
// that could end the span or address someone taken out.
export function inlineCode (value: string | null | undefined, maxLength = 120): string {
  const text = (value ?? '')
    // A byte of a name that is not UTF-8, which the layer reader keeps as a
    // lone surrogate.
    .replaceAll(/\p{Cs}/gu, char => String.raw`\x` + ((char.codePointAt(0) ?? 0) & 0xff).toString(16))
    .replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('`', '\'')
    .replaceAll(/[|@<>]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
  const shown = text.length > maxLength ? `${text.slice(0, maxLength)}…` : text

  return `\`${shown === '' ? '(empty)' : shown}\``
}

function listed (values: string[], limit: number): string {
  const shown = values.slice(0, limit).map(value => inlineCode(value)).join(', ')

  return values.length > limit ? `${shown} and ${values.length - limit} more` : shown
}

function changed (before: string | null, after: string | null, format: (value: string | null) => string = value => inlineCode(value ?? 'none')): string {
  return before === after ? `${format(after)} (unchanged)` : `${format(before)} → ${format(after)}`
}

interface FailureGroup {
  criterion: Criterion
  detail: string
  platforms: string[]
}

// The same finding on four platforms is one finding.
function groupFailures (failures: CriterionFailure[]): FailureGroup[] {
  const groups = new Map<string, FailureGroup>()

  for (const { criterion, detail, platform } of failures) {
    const key = `${criterion}\n${detail}`
    const group = groups.get(key) ?? { criterion, detail, platforms: [] }

    if (platform !== null) {
      group.platforms.push(platform)
    }

    groups.set(key, group)
  }

  return [...groups.values()]
}

function verdict (evidence: RebuildEvidence): string {
  if (evidence.unavailable !== null) {
    return 'evidence unavailable'
  }

  return evidence.verified ? 'verified rebuild' : 'not verified'
}

function renderDigest (value: string | null): string {
  return inlineCode(shortDigest(value))
}

// Why the update is not a verified rebuild, if it is not.
function renderFindings (evidence: RebuildEvidence): string[] {
  const lines = evidence.unavailable === null ? [] : [`- No comparison was made: ${inlineCode(evidence.unavailable, 200)}`]

  for (const failure of groupFailures(evidence.failures)) {
    const where = failure.platforms.length === 0 ? '' : ` on ${listed(failure.platforms, 12)}`

    lines.push(`- Failed ${inlineCode(failure.criterion)}${where}: ${inlineCode(failure.detail, 200)}`)
  }

  return lines
}

function renderBase (evidence: RebuildEvidence, primary: PlatformEvidence): string[] {
  if (primary.baseName === null) {
    return []
  }

  let current = ''

  if (evidence.baseCurrent !== null) {
    current = evidence.baseCurrent ? '; the base tag serves the new digest' : '; the base tag no longer serves the new digest'
  }

  return [`- Base ${inlineCode(primary.baseName)}: ${changed(primary.oldBaseDigest, primary.newBaseDigest, renderDigest)}${current}`]
}

function renderContent (evidence: RebuildEvidence): string[] {
  const compared = evidence.platforms.filter(platform => platform.contentCompared)
  const bookkeeping = [...new Set(evidence.platforms.flatMap(platform => platform.bookkeepingPaths))].sort(compareStrings)
  const others = [...new Set(evidence.platforms.flatMap(platform => platform.otherPaths))].sort(compareStrings)
  const lines: string[] = []

  if (compared.length === 0) {
    lines.push('- Files above the base were not compared.')
  } else {
    const identical = compared.reduce((sum, platform) => sum + platform.identicalEntries, 0)

    lines.push(
      `- Files above the base, compared on ${listed(compared.map(platform => platform.platform), 12)}: ${identical} identical entries in rebuilt layers`,
      `- Package-manager bookkeeping that differs: ${bookkeeping.length === 0 ? 'none' : listed(bookkeeping, MAX_LISTED_PATHS)}`
    )
  }

  if (others.length > 0) {
    lines.push(`- Other paths that differ: ${listed(others, MAX_LISTED_PATHS)}`)
  }

  return lines
}

function renderPackages (evidence: RebuildEvidence): string[] {
  if (evidence.packageChanges === null) {
    return []
  }

  const shown = evidence.packageChanges.slice(0, MAX_LISTED_PACKAGES)
  const more = evidence.packageChanges.length - shown.length

  return [
    `- Package changes on ${inlineCode(evidence.packagePlatform)}, from the SBOM the image carries (unsigned, the publisher's own claim):${shown.length === 0 ? ' none' : ''}`,
    ...shown.map(change => `  - ${inlineCode(change.name)}: ${inlineCode(change.from)} → ${inlineCode(change.to)}`),
    ...(more > 0 ? [`  - and ${more} more`] : [])
  ]
}

function renderOne (evidence: RebuildEvidence): string[] {
  const lines = [
    `**${inlineCode(evidence.image)}** ${renderDigest(evidence.fromDigest)} → ${renderDigest(evidence.toDigest)}: ${verdict(evidence)}`,
    '',
    ...renderFindings(evidence)
  ]
  const primary = primaryPlatform(evidence)

  if (primary === undefined) {
    return lines
  }

  return [
    ...lines,
    `- Built (${inlineCode(primary.platform)}): ${changed(primary.oldCreated, primary.newCreated)}`,
    `- Source revision, as the image states it: ${changed(primary.oldRevision, primary.newRevision)}`,
    ...renderBase(evidence, primary),
    ...renderContent(evidence),
    ...renderPackages(evidence)
  ]
}

function plainText (value: string, maxLength = 200): string {
  return inlineCode(value, maxLength).slice(1, -1)
}

function summarizeFailure (failure: FailureGroup): string {
  const where = failure.platforms.length === 0 ? '' : ` on ${failure.platforms.map(platform => plainText(platform)).join(', ')}`

  return `  failed ${failure.criterion}${where}: ${plainText(failure.detail)}`
}

// One line per finding for the workflow log, with the same care as the
// comment: a value from a registry never starts a line of its own.
export function summarizeEvidence (evidence: RebuildEvidence[]): string[] {
  return evidence.flatMap(item => [
    `- ${plainText(item.image)}: ${verdict(item)}`,
    ...(item.unavailable === null ? [] : [`  no comparison was made: ${plainText(item.unavailable)}`]),
    ...groupFailures(item.failures).map(failure => summarizeFailure(failure))
  ])
}

export function renderEvidence (evidence: RebuildEvidence[], notes: string[] = []): string[] {
  if (evidence.length === 0 && notes.length === 0) {
    return []
  }

  const lines = [
    '### Digest-only updates',
    '',
    'New content under an unchanged tag, compared with the content it replaces. Nothing here is signed: the comparison shows whether the new image is the old one rebuilt on a newer base image, not that the base image itself is sound.',
    '',
    ...evidence.flatMap(item => [...renderOne(item), '']),
    ...notes.map(note => `- ${note}`)
  ]
  const text = lines.join('\n').trimEnd()

  return text.length > MAX_DETAILS_LENGTH
    ? [...text.slice(0, MAX_DETAILS_LENGTH).split('\n').slice(0, -1), '', '_Truncated._']
    : text.split('\n')
}

export function parseDigestOnlyMode (raw: string | null | undefined): DigestOnlyMode {
  const value = (raw ?? '').trim()

  if (value === '') {
    return 'manual'
  }

  if (value === 'manual' || value === 'evidence' || value === 'verified-rebuild') {
    return value
  }

  throw new Error(`digest-only-updates must be manual, evidence or verified-rebuild, got "${value}"`)
}

export function digestOnlyChangeKey (change: ImageReferenceChange): string {
  return `${normalizeImageName(change.to.name)}:${change.to.tag ?? ''}@${change.from.digest ?? ''}->${change.to.digest ?? ''}`
}

export interface DigestOnlyOutcome {
  // The image check status with verified rebuilds no longer counted against
  // the pull request; `verified-rebuild` when that alone made it clear.
  status: string
  verifiedRebuild: boolean
  evidence: RebuildEvidence[]
  details: string[]
}

// Runs once the image check has stopped at `digest-only-update`. Collects the
// evidence for every such change and, in verified-rebuild mode, decides
// whether the pull request may go ahead.
export async function evaluateDigestOnlyUpdates ({ imageResult, mode, trustedImages, registry }: {
  imageResult: ImageCheckResult
  mode: DigestOnlyMode
  trustedImages: string[]
  registry: ImageRegistry
}): Promise<DigestOnlyOutcome> {
  const outcome: DigestOnlyOutcome = { status: imageResult.status, verifiedRebuild: false, evidence: [], details: [] }

  if (mode === 'manual' || imageResult.status !== 'digest-only-update') {
    return outcome
  }

  const trusted = parseTrustedImages(trustedImages)
  const byKey = new Map<string, RebuildEvidence>()
  const notes: string[] = []

  // One Dockerfile often names the same image in several stages.
  for (const change of imageResult.digestOnlyChanges) {
    const key = digestOnlyChangeKey(change)

    if (byKey.has(key)) {
      continue
    }

    if (!isTrustedImage(change.to.name, trusted)) {
      const note = `${inlineCode(formatImageReference({ ...change.to, digest: null }))} is not in \`trusted-images\`; its registry was not contacted.`

      if (!notes.includes(note)) {
        notes.push(note)
      }

      continue
    }

    byKey.set(key, await collectRebuildEvidence({ change, trusted, registry }))
  }

  if (mode === 'evidence') {
    notes.push('`digest-only-updates` is `evidence`: the comparison is for a reviewer, and no digest-only update is approved on it.')
  }

  outcome.evidence = [...byKey.values()]
  outcome.details = renderEvidence(outcome.evidence, notes)

  if (mode === 'verified-rebuild') {
    const status = resolveImageStatus(imageResult, change => byKey.get(digestOnlyChangeKey(change))?.verified === true)

    outcome.verifiedRebuild = status === 'clear'
    outcome.status = outcome.verifiedRebuild ? VERIFIED_REBUILD_STATUS : status
  }

  return outcome
}
