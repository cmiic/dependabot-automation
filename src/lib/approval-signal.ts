import { compareStrings } from './compare-strings.ts'

const APPROVAL_MARKER_PREFIX = '<!-- dependabot-automation:approval '
const APPROVAL_CHECKED_AT_SLACK_MS = 5 * 60 * 1000

// Dependabot's DATE_UNAVAILABLE_DESCRIPTION (dependabot-core,
// common/lib/dependabot/update_checkers/cooldown_calculation.rb). It opens the
// pull request with this notice when a cooldown was configured but the
// registry gave no publication date for at least one dependency -- GHCR among
// them -- and lets the update through without waiting.
const UNAPPLIED_COOLDOWN_NOTICE = 'Cooldown could not be applied because no publication date was available from the registry.'

// The dependency file status of an approval that rests on a digest-only update
// having been verified as a rebuild.
export const VERIFIED_REBUILD_STATUS = 'verified-rebuild'

interface TrustedCommentMetadata {
  created_at: string
}

export interface DependencyUpdate {
  dependencyName: string
  prevVersion?: unknown
  newVersion?: unknown
  updateType?: unknown
}

export interface ApprovalCommentPayload {
  status?: string
  sha?: string
  reason?: string
  packageEcosystem?: string
  updateType?: string
  dependencyFileStatus?: string
  lockfileStatus?: string
  dependencyKey?: string | null
  checkedAt?: unknown
  cooldownDays?: unknown
  rebuildDays?: unknown
}

export interface BuildApprovalCommentOptions {
  status: string
  sha: string
  reason: string
  packageEcosystem: string
  updateType: string
  dependencyFileStatus?: string
  lockfileStatus?: string
  dependencyKey?: string | null
  checkedAt?: string
  // Every day added before the quarantine, whatever the reason; the cron reads
  // this one number.
  cooldownDays?: number
  // The part of cooldownDays added for a digest-only update, for the comment.
  rebuildDays?: number
  // List items appended to the summary, each a complete `- ...` line.
  notes?: string[]
  // Markdown appended below the summary.
  details?: string[]
}

export interface ResolveApprovalCheckedAtOptions {
  existingPayload?: ApprovalCommentPayload | null
  existingComment?: TrustedCommentMetadata | null
  sha: string
  dependencyKey?: string | null
  verifiedRebuild?: boolean
  // This evaluation took a version from the commit's description because the
  // metadata named a stale one (reconcileUpdates).
  versionsCorrected?: boolean
  fallbackCheckedAt?: string
}

function isDependencyUpdate (value: unknown): value is DependencyUpdate {
  return typeof value === 'object' && value !== null && typeof (value as DependencyUpdate).dependencyName === 'string'
}

// The `updated-dependencies-json` output of dependabot/fetch-metadata. Null for
// anything that is not a non-empty list of dependencies.
export function parseUpdatedDependencies (updatedDependenciesJson?: string | null): DependencyUpdate[] | null {
  if (!updatedDependenciesJson) {
    return null
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(updatedDependenciesJson)
  } catch {
    return null
  }

  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.some(entry => !isDependencyUpdate(entry))) {
    return null
  }

  return parsed as DependencyUpdate[]
}

// A version as it goes into the key. fetch-metadata reports strings; anything
// else is written out in full, so two different values never share a key.
function keyPart (value: unknown): string {
  if (typeof value === 'string') {
    return value
  }

  return value === undefined || value === null ? '' : JSON.stringify(value) ?? ''
}

// Takes the dependencies as fetch-metadata's JSON or already parsed -- the
// evaluator passes them with stale versions corrected (reconcileUpdates).
//
// `imageKeys` are the image references a docker update now points at, digest
// included (imageDigestKeys). Dependabot's metadata names only the tag, so
// without them new content pushed under the same tag would count as the same
// update and inherit its quarantine.
export function buildDependencyKey (updatedDependencies?: DependencyUpdate[] | string | null, imageKeys: string[] = []): string | null {
  const dependencies = Array.isArray(updatedDependencies) ? updatedDependencies : parseUpdatedDependencies(updatedDependencies)

  if (!dependencies || dependencies.length === 0) {
    return null
  }

  const entries = dependencies
    .map(dep => `${dep.dependencyName}:${keyPart(dep.prevVersion)}:${keyPart(dep.newVersion)}`)
    .sort(compareStrings)

  const key = entries.join(',')

  return imageKeys.length > 0 ? `${key}|${imageKeys.join(',')}` : key
}

export function getApprovalCheckedAt (
  payload: ApprovalCommentPayload | null | undefined,
  comment?: TrustedCommentMetadata | null
): string | null {
  if (typeof payload?.checkedAt !== 'string') {
    return null
  }

  const payloadMs = Date.parse(payload.checkedAt)
  if (Number.isNaN(payloadMs)) {
    return null
  }

  if (typeof comment?.created_at === 'string') {
    const createdMs = Date.parse(comment.created_at)
    if (!Number.isNaN(createdMs) && payloadMs < createdMs - APPROVAL_CHECKED_AT_SLACK_MS) {
      return comment.created_at
    }
  }

  return payload.checkedAt
}

// The image references at the end of a key, digests included; empty when the
// key has none. Image names, tags and digests cannot contain the separator.
function imagePartOfKey (dependencyKey: string): string {
  const separator = dependencyKey.lastIndexOf('|')

  return separator === -1 ? '' : dependencyKey.slice(separator + 1)
}

// Whether a recorded key stands for the content the current one names: the
// same key, or the same image digests. A key with digests was written by a
// release that starts a new wait whenever they change, so its timestamp belongs
// to that content even where the versions before them were stale.
function namesSameContent (recordedKey: string | null | undefined, dependencyKey: string | null): boolean {
  if (!recordedKey || !dependencyKey) {
    return false
  }

  const images = imagePartOfKey(dependencyKey)

  return recordedKey === dependencyKey || (images !== '' && imagePartOfKey(recordedKey) === images)
}

// Whether an earlier evaluation covered the same update: the same head, or a
// rebase of an approved pull request that left the dependency versions alone.
//
// The same head is not enough once a stale version has been corrected. An
// earlier release may have evaluated this very head with the stale version,
// found the key of the release the pull request was opened for, and carried
// that release's timestamp over. The timestamp then counts only where the
// recorded key names the content this evaluation sees.
//
// A verified rebuild is held to more. Its approval rests on a comparison made
// at that moment, so its wait counts only from an earlier approval of the same
// kind: a head that was rejected last week and verifies today starts today.
function isSameUpdate ({ existingPayload, sha, dependencyKey, verifiedRebuild = false, versionsCorrected = false }: {
  existingPayload?: ApprovalCommentPayload | null
  sha: string
  dependencyKey: string | null
  verifiedRebuild?: boolean
  versionsCorrected?: boolean
}): boolean {
  const sameHead = existingPayload?.sha === sha
    && (!versionsCorrected || namesSameContent(existingPayload.dependencyKey, dependencyKey))
  const sameApprovedVersions = Boolean(dependencyKey)
    && existingPayload?.dependencyKey === dependencyKey
    && existingPayload?.status === 'approved'

  if (verifiedRebuild) {
    return existingPayload?.status === 'approved'
      && existingPayload.dependencyFileStatus === VERIFIED_REBUILD_STATUS
      && (sameHead || sameApprovedVersions)
  }

  return sameHead || sameApprovedVersions
}

export function resolveApprovalCheckedAt ({
  existingPayload,
  existingComment,
  sha,
  dependencyKey = null,
  verifiedRebuild = false,
  versionsCorrected = false,
  fallbackCheckedAt = new Date().toISOString()
}: ResolveApprovalCheckedAtOptions): string {
  const checkedAt = getApprovalCheckedAt(existingPayload, existingComment)

  if (checkedAt && isSameUpdate({ existingPayload, sha, dependencyKey, verifiedRebuild, versionsCorrected })) {
    return checkedAt
  }

  return fallbackCheckedAt
}

export function hasUnappliedCooldownNotice (body: string | null | undefined): boolean {
  if (typeof body !== 'string') {
    return false
  }

  // The notice sits in a `> [!WARNING]` block; drop the quote markers and
  // collapse whitespace so a re-wrapped body still matches.
  const text = body.replace(/^[ \t]*>[ \t]?/gm, '').replace(/\s+/g, ' ').toLowerCase()

  return text.includes(UNAPPLIED_COOLDOWN_NOTICE.toLowerCase())
}

function parseWholeDays (raw: string | null | undefined, input: string, fallback: number): number {
  const value = (raw ?? '').trim()

  if (value === '') {
    return fallback
  }

  // A long enough run of digits parses to Infinity, which the approval comment
  // would store as null -- a value the cron skips instead of a run that fails.
  const days = /^\d+$/.test(value) ? Number.parseInt(value, 10) : Number.NaN

  if (!Number.isSafeInteger(days)) {
    throw new TypeError(`${input} must be a whole number of days, got "${value}"`)
  }

  return days
}

// Both actions read this one. A value that parses to NaN makes every age
// comparison false, which the cron would take for a wait that is already over.
export function parseQuarantineDays (raw: string | null | undefined): number {
  return parseWholeDays(raw, 'quarantine-days', 3)
}

export function parseFallbackCooldownDays (raw: string | null | undefined): number {
  return parseWholeDays(raw, 'fallback-cooldown-days', 3)
}

export function parseDigestOnlyExtraDays (raw: string | null | undefined): number {
  return parseWholeDays(raw, 'digest-only-extra-days', 2)
}

// Missing means the approval predates the field, or no cooldown was added, and
// counts as zero. Anything else that is not a whole number of days is null, so
// a caller can refuse to merge on a value it cannot read.
export function getApprovalCooldownDays (payload: ApprovalCommentPayload | null | undefined): number | null {
  const value = payload?.cooldownDays

  if (value === undefined) {
    return 0
  }

  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

function recordedRebuildDays (payload: ApprovalCommentPayload | null | undefined): number {
  const value = payload?.rebuildDays

  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0
}

// The cooldown Dependabot could not apply is waited out first, then the
// quarantine on top: the same sequence a release goes through when Dependabot
// holds it back for the cooldown before opening the pull request.
export function requiredApprovalAgeDays ({ quarantineDays, cooldownDays }: { quarantineDays: number, cooldownDays: number }): number {
  return quarantineDays + cooldownDays
}

// Sticky for the same update, like the approval timestamp: once a pull request
// was flagged, a rebase that drops the notice from the body does not shorten
// the wait for the versions it was flagged for.
export function resolveApprovalCooldownDays ({
  existingPayload,
  sha,
  dependencyKey = null,
  verifiedRebuild = false,
  versionsCorrected = false,
  detectedCooldownDays
}: {
  existingPayload?: ApprovalCommentPayload | null
  sha: string
  dependencyKey?: string | null
  verifiedRebuild?: boolean
  versionsCorrected?: boolean
  detectedCooldownDays: number
}): number {
  if (!isSameUpdate({ existingPayload, sha, dependencyKey, verifiedRebuild, versionsCorrected })) {
    return detectedCooldownDays
  }

  const recordedDays = getApprovalCooldownDays(existingPayload) ?? 0
  // Days recorded for a verified rebuild belong to that verdict. An evaluation
  // that does not reach it again keeps only the rest.
  const rebuildDays = verifiedRebuild ? 0 : Math.min(recordedRebuildDays(existingPayload), recordedDays)

  return Math.max(recordedDays - rebuildDays, detectedCooldownDays)
}

export function buildApprovalComment ({
  status,
  sha,
  reason,
  packageEcosystem,
  updateType,
  dependencyFileStatus,
  lockfileStatus,
  dependencyKey = null,
  checkedAt = new Date().toISOString(),
  cooldownDays = 0,
  rebuildDays = 0,
  notes = [],
  details = []
}: BuildApprovalCommentOptions): string {
  const resolvedDependencyFileStatus = dependencyFileStatus || lockfileStatus || 'skipped'
  const resolvedLockfileStatus = lockfileStatus || resolvedDependencyFileStatus
  const digestOnlyDays = Math.min(rebuildDays, cooldownDays)
  const missedCooldownDays = cooldownDays - digestOnlyDays
  const payload = JSON.stringify({
    status,
    sha,
    reason,
    packageEcosystem,
    updateType,
    dependencyFileStatus: resolvedDependencyFileStatus,
    lockfileStatus: resolvedLockfileStatus,
    dependencyKey,
    checkedAt,
    // Only written when set, so every other approval keeps its earlier shape.
    ...(cooldownDays > 0 ? { cooldownDays } : {}),
    ...(digestOnlyDays > 0 ? { rebuildDays: digestOnlyDays } : {})
  })

  const humanStatus = status === 'approved' ? 'approved' : 'not approved'

  return [
    `${APPROVAL_MARKER_PREFIX}${payload} -->`,
    '',
    `Dependabot auto-merge evaluation for \`${sha}\`: ${humanStatus}.`,
    '',
    `- Status: \`${status}\``,
    `- Head SHA: \`${sha}\``,
    `- Reason: \`${reason}\``,
    `- Ecosystem: \`${packageEcosystem || 'unknown'}\``,
    `- Update type: \`${updateType || 'unknown'}\``,
    `- Dependency file status: \`${resolvedDependencyFileStatus}\``,
    `- Lockfile status: \`${resolvedLockfileStatus}\``,
    `- Checked at: \`${checkedAt}\``,
    ...(missedCooldownDays > 0 ? [`- Cooldown: not applied by Dependabot, \`${missedCooldownDays}\` day(s) added before the quarantine`] : []),
    ...(digestOnlyDays > 0 ? [`- Digest-only update: \`${digestOnlyDays}\` day(s) added before the quarantine`] : []),
    ...notes,
    ...(details.length > 0 ? ['', ...details] : [])
  ].join('\n')
}

export function parseApprovalComment (body: string | null | undefined): ApprovalCommentPayload | null {
  if (typeof body !== 'string' || !body.startsWith(APPROVAL_MARKER_PREFIX)) {
    return null
  }

  const suffix = ' -->'
  const endIndex = body.indexOf(suffix, APPROVAL_MARKER_PREFIX.length)
  if (endIndex === -1) {
    return null
  }

  try {
    return JSON.parse(body.slice(APPROVAL_MARKER_PREFIX.length, endIndex)) as ApprovalCommentPayload
  } catch {
    return null
  }
}

export function isAutomationApprovalComment (body: string | null | undefined): boolean {
  return typeof body === 'string' && body.startsWith(APPROVAL_MARKER_PREFIX)
}
