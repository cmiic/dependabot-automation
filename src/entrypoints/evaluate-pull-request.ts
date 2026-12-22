import { appendFileSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

import type { ApprovalCommentPayload } from '../lib/approval-signal.ts'
import type { IssueComment, PullRequest } from '../lib/github.ts'

import {
  buildApprovalComment,
  buildDependencyKey,
  hasUnappliedCooldownNotice,
  parseApprovalComment,
  parseDigestOnlyExtraDays,
  parseFallbackCooldownDays,
  parseQuarantineDays,
  requiredApprovalAgeDays,
  resolveApprovalCheckedAt,
  resolveApprovalCooldownDays
} from '../lib/approval-signal.ts'
import { checkChangedImageReferences, formatImageReference, imageDigestKeys } from '../lib/docker-images.ts'
import { GitHubClient, calculateAgeDays, parseCsvList } from '../lib/github.ts'
import { evaluateDigestOnlyUpdates, parseDigestOnlyMode, summarizeEvidence } from '../lib/image-rebuild.ts'
import { RegistryReader } from '../lib/image-registry.ts'
import { checkChangedLockfiles } from '../lib/lockfiles.ts'
import { checkChangedPipRequirements, classifyChangedPipFiles } from '../lib/pip-requirements.ts'
import { extractActionOwners, findUnexpectedFiles, listChangedFiles } from '../lib/pr-changes.ts'
import {
  describeCorrections,
  describeImageTagUpdate,
  describeUnlistedDependencies,
  largestImageTagUpdate,
  moreSevereUpdateType,
  reconcileUpdates
} from '../lib/update-versions.ts'
import { checkChangedUvLockfiles } from '../lib/uv-lockfiles.ts'

type ApprovalCommentEntry = {
  comment: IssueComment
  payload: ApprovalCommentPayload | null
}

type PullRequestEvent = {
  pull_request?: PullRequest | null
}

function requiredEnv (name: string): string {
  const value = process.env[name]

  if (!value) {
    throw new Error(`Missing ${name}`)
  }

  return value
}

const githubOutputPath = requiredEnv('GITHUB_OUTPUT')

function setOutput (name: string, value: string | number): void {
  const delimiter = `EOF_${randomUUID()}`
  appendFileSync(githubOutputPath, `${name}<<${delimiter}\n${String(value)}\n${delimiter}\n`)
}

function writeOutputs (outputs: Record<string, string>): void {
  for (const [name, value] of Object.entries(outputs)) {
    setOutput(name, value)
  }
}

function isAutoMergeableUpdateType (updateType: string): boolean {
  return updateType === 'version-update:semver-patch' || updateType === 'version-update:semver-minor'
}

function hasApprovalPayload (entry: ApprovalCommentEntry): entry is { comment: IssueComment, payload: ApprovalCommentPayload } {
  return entry.payload !== null
}

const event = JSON.parse(readFileSync(requiredEnv('GITHUB_EVENT_PATH'), 'utf8')) as PullRequestEvent
const pullRequest = event.pull_request

const outputs: Record<string, string> = {
  'candidate': 'false',
  'quarantine-passed': 'false',
  'automerge-enabled': 'false',
  'reason': 'not-pull-request',
  'package-ecosystem': '',
  'update-type': '',
  'age-days': '0',
  'cooldown-days': '0',
  'dependency-file-status': 'skipped',
  'lockfile-status': 'skipped'
}

function setDependencyFileStatus (status: string): void {
  outputs['dependency-file-status'] = status
  outputs['lockfile-status'] = status
}

if (!pullRequest) {
  writeOutputs(outputs)
  process.exit(0)
}

if (pullRequest.user?.login !== 'dependabot[bot]') {
  outputs.reason = 'not-dependabot'
  writeOutputs(outputs)
  process.exit(0)
}

const token = process.env.GITHUB_TOKEN
const quarantineDays = parseQuarantineDays(process.env.QUARANTINE_DAYS)
const fallbackCooldownDays = parseFallbackCooldownDays(process.env.FALLBACK_COOLDOWN_DAYS)
const digestOnlyMode = parseDigestOnlyMode(process.env.DIGEST_ONLY_UPDATES)
const digestOnlyExtraDays = parseDigestOnlyExtraDays(process.env.DIGEST_ONLY_EXTRA_DAYS)
const allowedEcosystems = new Set(parseCsvList(process.env.ALLOWED_ECOSYSTEMS))
const packageEcosystem = process.env.METADATA_PACKAGE_ECOSYSTEM ?? ''
const metadataUpdateType = process.env.METADATA_UPDATE_TYPE ?? ''
const updatedDependenciesJson = process.env.METADATA_UPDATED_DEPENDENCIES_JSON
const github = new GitHubClient({ token })

// Dependabot can move a pull request to a newer release and leave the metadata
// in its commit message behind. What the metadata says is checked against the
// description in the same message before any rule reads it.
const reconciled = reconcileUpdates({
  updatedDependenciesJson,
  updateType: metadataUpdateType,
  commitMessage: updatedDependenciesJson ? await github.getFirstCommitMessage(pullRequest.number) : null
})
let updateType = reconciled.updateType
let dependencyKey = buildDependencyKey(reconciled.dependencies)
const versionsCorrected = reconciled.corrections.length > 0
const approvalNotes = [
  ...describeCorrections(reconciled.corrections),
  ...describeUnlistedDependencies(reconciled.unlistedDependencies)
]

outputs['package-ecosystem'] = packageEcosystem
outputs['update-type'] = updateType

console.log(`Evaluating PR #${pullRequest.number}`)
console.log(`  Ecosystem: ${packageEcosystem || 'unknown'}`)
console.log(`  Update type: ${updateType || 'unknown'}`)

for (const correction of reconciled.corrections) {
  console.log(`  Stale metadata: ${correction.dependencyName} goes from ${correction.prevVersion || 'unknown'} to ${correction.newVersion}; the metadata still reports ${correction.metadataVersion} (${correction.metadataUpdateType || 'no update type'}).`)
}

let candidate = true
let reason = 'eligible'
let pipFileClassification: ReturnType<typeof classifyChangedPipFiles> | null = null
let changedFiles: string[] = []
let verifiedRebuild = false
let approvalDetails: string[] = []

if (!allowedEcosystems.has(packageEcosystem)) {
  candidate = false
  reason = `unsupported-ecosystem:${packageEcosystem || 'unknown'}`
  console.log(`  Skipping: ${reason}`)
}

if (candidate && reconciled.unlistedDependencies.length > 0) {
  candidate = false
  reason = 'inconsistent-update-metadata'
  console.log('  The commit message describes updates its metadata does not list:')
  for (const name of reconciled.unlistedDependencies) {
    console.log(`    - ${name}`)
  }
}

if (candidate && !isAutoMergeableUpdateType(updateType)) {
  candidate = false
  reason = `unsupported-update-type:${updateType || 'unknown'}`
  console.log(`  Skipping: ${reason}`)
}

if (candidate) {
  changedFiles = listChangedFiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha
  })
  pipFileClassification = packageEcosystem === 'pip'
    ? classifyChangedPipFiles({
        baseSha: pullRequest.base.sha,
        headSha: pullRequest.head.sha,
        changedFiles
      })
    : null
  const unexpectedFiles = pipFileClassification
    ? pipFileClassification.unexpectedFiles
    : findUnexpectedFiles({
        packageEcosystem,
        changedFiles
      })

  if (unexpectedFiles.length > 0) {
    candidate = false
    reason = 'unexpected-file-modifications'
    console.log('  Unexpected files changed:')
    for (const file of unexpectedFiles) {
      console.log(`    - ${file}`)
    }
  }
}

if (candidate && packageEcosystem === 'github_actions') {
  const trustedActionOwners = new Set(parseCsvList(process.env.TRUSTED_ACTION_OWNERS))
  const dependencyNames = process.env.METADATA_DEPENDENCY_NAMES ?? ''

  if (!trustedActionOwners.has('*')) {
    const owners = extractActionOwners(dependencyNames)

    if (owners.size === 0) {
      candidate = false
      reason = 'missing-action-dependency-names'
      console.log('  Trusted action owners check failed: no dependency names available.')
    } else {
      const untrustedOwners = [...owners].filter(owner => !trustedActionOwners.has(owner))

      if (untrustedOwners.length > 0) {
        candidate = false
        reason = 'untrusted-action-owner'
        console.log('  Untrusted action owners:')
        for (const owner of untrustedOwners) {
          console.log(`    - ${owner}`)
        }
      } else {
        console.log(`  All action owners trusted: ${[...owners].join(', ')}`)
      }
    }
  } else {
    console.log('  Trusted action owners check skipped (wildcard).')
  }
}

if (candidate && (packageEcosystem === 'docker' || packageEcosystem === 'docker_compose')) {
  console.log('  Checking changed image references...')

  const trustedImages = parseCsvList(process.env.TRUSTED_IMAGES)
  const imageResult = checkChangedImageReferences({
    baseSha: pullRequest.base.sha,
    changedFiles,
    trustedImages
  })
  let imageStatus = imageResult.status

  // The key Dependabot's metadata gives names the tag only. With the digests
  // added, new content under the same tag is a new update with its own wait.
  dependencyKey = buildDependencyKey(reconciled.dependencies, imageDigestKeys(imageResult.changes))

  for (const change of imageResult.changes) {
    console.log(`  ${change.file}:${change.line}: ${formatImageReference(change.from)} -> ${formatImageReference(change.to)}`)
  }

  // The tags in the diff are what will be built from, whatever the commit
  // message says about them. They can raise the update type, never lower it.
  const tagUpdate = largestImageTagUpdate(imageResult.changes)

  if (tagUpdate && moreSevereUpdateType(updateType, tagUpdate.updateType) !== updateType) {
    console.log(`  Image tags: ${tagUpdate.image} goes from ${tagUpdate.fromTag} to ${tagUpdate.toTag}, a ${tagUpdate.updateType} change; the commit message says ${updateType}.`)
    updateType = tagUpdate.updateType
    approvalNotes.push(describeImageTagUpdate(tagUpdate))
  }

  if (imageStatus === 'digest-only-update' && digestOnlyMode !== 'manual') {
    console.log('  Comparing digest-only updates with the content they replace...')

    const outcome = await evaluateDigestOnlyUpdates({
      imageResult,
      mode: digestOnlyMode,
      trustedImages,
      registry: new RegistryReader()
    })

    imageStatus = outcome.status
    verifiedRebuild = outcome.verifiedRebuild
    approvalDetails = outcome.details

    for (const line of summarizeEvidence(outcome.evidence)) {
      console.log(`    ${line}`)
    }
  }

  setDependencyFileStatus(imageStatus)

  if (imageStatus === 'error') {
    candidate = false
    reason = 'dependency-file-check-failed'
    console.log('  Image reference check failed:')
    for (const error of imageResult.errors) {
      console.log(`    - ${error}`)
    }
  } else if (imageStatus === 'invalid-trusted-images') {
    candidate = false
    reason = 'invalid-trusted-images'
    console.log('  Invalid trusted-images entries:')
    for (const entry of imageResult.invalidTrustedImages) {
      console.log(`    - ${entry}`)
    }
  } else if (imageStatus === 'unexpected-image-change') {
    candidate = false
    reason = 'unexpected-image-change'
    console.log('  Changes other than an image tag or digest:')
    for (const violation of imageResult.violations) {
      console.log(`    - ${violation}`)
    }
  } else if (imageStatus === 'unpinned-image') {
    candidate = false
    reason = 'unpinned-image'
    console.log('  Image references not pinned to a digest:')
    for (const image of imageResult.unpinnedImages) {
      console.log(`    - ${image}`)
    }
  } else if (imageStatus === 'digest-only-update') {
    candidate = false
    reason = 'digest-only-update'
    console.log('  Image tags re-pushed with new content (digest changed, tag unchanged):')
    for (const image of imageResult.digestOnlyUpdates) {
      console.log(`    - ${image}`)
    }
  } else if (imageStatus === 'no-image-changes') {
    candidate = false
    reason = 'no-image-changes'
    console.log('  No image references changed; manual review required.')
  } else if (imageStatus === 'untrusted-image') {
    candidate = false
    reason = 'untrusted-image'
    console.log('  Images not listed in trusted-images:')
    for (const image of imageResult.untrustedImages) {
      console.log(`    - ${image}`)
    }
  } else if (!isAutoMergeableUpdateType(updateType)) {
    candidate = false
    reason = `unsupported-update-type:${updateType}`
    console.log(`  Skipping: ${reason}`)
  } else if (verifiedRebuild) {
    console.log('  Digest-only updates verified as rebuilds; all changed image references are pinned and trusted.')
  } else {
    console.log('  All changed image references are pinned and trusted.')
  }
}

if (candidate && packageEcosystem === 'npm_and_yarn') {
  console.log('  Checking changed npm lockfiles for newly introduced dependencies...')

  const lockfileResult = checkChangedLockfiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha
  })

  setDependencyFileStatus(lockfileResult.status)

  if (lockfileResult.changedFiles.length > 0) {
    console.log(`  Changed lockfiles: ${lockfileResult.changedFiles.join(', ')}`)
  } else {
    console.log('  No changed npm lockfiles found.')
  }

  for (const unsupportedFile of lockfileResult.unsupportedFiles) {
    console.log(`  Unsupported lockfile changed: ${unsupportedFile}`)
  }

  for (const skippedFile of lockfileResult.skippedFiles) {
    console.log(`  Note: ${skippedFile}`)
  }

  if (lockfileResult.status === 'unsupported-lockfile') {
    candidate = false
    reason = 'unsupported-lockfile'
    console.log('  Unsupported lockfiles require manual review.')
  } else if (lockfileResult.status === 'no-lockfiles') {
    candidate = false
    reason = 'no-lockfiles'
    console.log('  No supported npm lockfiles changed; manual review required.')
  } else if (lockfileResult.errors.length > 0) {
    candidate = false
    reason = 'lockfile-check-failed'
    console.log('  Lockfile check failed:')
    for (const error of lockfileResult.errors) {
      console.log(`    - ${error}`)
    }
  } else if (lockfileResult.newDependencies.length > 0) {
    candidate = false
    reason = 'new-dependencies'
    console.log('  New dependencies detected:')
    for (const dependency of lockfileResult.newDependencies) {
      console.log(`    - ${dependency}`)
    }
  } else {
    console.log('  No newly introduced dependencies detected.')
  }
}

if (candidate && packageEcosystem === 'uv') {
  console.log('  Checking changed uv lockfiles for newly introduced dependencies...')

  const lockfileResult = checkChangedUvLockfiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha
  })

  setDependencyFileStatus(lockfileResult.status)

  if (lockfileResult.changedFiles.length > 0) {
    console.log(`  Changed uv lockfiles: ${lockfileResult.changedFiles.join(', ')}`)
  } else {
    console.log('  No changed uv lockfiles found.')
  }

  for (const skippedFile of lockfileResult.skippedFiles) {
    console.log(`  Note: ${skippedFile}`)
  }

  if (lockfileResult.status === 'no-lockfiles') {
    candidate = false
    reason = 'no-lockfiles'
    console.log('  No changed uv lockfiles found; manual review required.')
  } else if (lockfileResult.errors.length > 0) {
    candidate = false
    reason = 'dependency-file-check-failed'
    console.log('  uv lockfile check failed:')
    for (const error of lockfileResult.errors) {
      console.log(`    - ${error}`)
    }
  } else if (lockfileResult.newDependencies.length > 0) {
    candidate = false
    reason = 'new-dependencies'
    console.log('  New dependencies detected:')
    for (const dependency of lockfileResult.newDependencies) {
      console.log(`    - ${dependency}`)
    }
  } else {
    console.log('  No newly introduced dependencies detected.')
  }
}

if (candidate && packageEcosystem === 'pip') {
  console.log('  Checking changed pip requirements files for newly introduced dependencies...')

  const requirementsResult = checkChangedPipRequirements({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    changedFiles: pipFileClassification?.requirementFiles
  })

  setDependencyFileStatus(requirementsResult.status)

  if (requirementsResult.changedFiles.length > 0) {
    console.log(`  Changed pip requirements files: ${requirementsResult.changedFiles.join(', ')}`)
  } else {
    console.log('  No changed pip requirements files found.')
  }

  for (const skippedFile of requirementsResult.skippedFiles) {
    console.log(`  Note: ${skippedFile}`)
  }

  if (requirementsResult.errors.length > 0) {
    candidate = false
    reason = 'dependency-file-check-failed'
    console.log('  Pip requirements check failed:')
    for (const error of requirementsResult.errors) {
      console.log(`    - ${error}`)
    }
  } else if (requirementsResult.newDependencies.length > 0) {
    candidate = false
    reason = 'new-dependencies'
    console.log('  New dependencies detected:')
    for (const dependency of requirementsResult.newDependencies) {
      console.log(`    - ${dependency}`)
    }
  } else {
    console.log('  No newly introduced dependencies detected.')
  }
}

outputs.candidate = candidate ? 'true' : 'false'
outputs['update-type'] = updateType

const existingComments = await github.listIssueComments(pullRequest.number)
const existingApprovalComment = existingComments
  .filter(comment => comment.user?.login === 'github-actions[bot]')
  .map(comment => ({ comment, payload: parseApprovalComment(comment.body) }))
  .filter(hasApprovalPayload)
  .sort((left, right) => Date.parse(right.comment.updated_at) - Date.parse(left.comment.updated_at))[0]

const checkedAt = resolveApprovalCheckedAt({
  existingPayload: existingApprovalComment?.payload,
  existingComment: existingApprovalComment?.comment,
  sha: pullRequest.head.sha,
  dependencyKey,
  verifiedRebuild,
  versionsCorrected
})
const cooldownNoticed = hasUnappliedCooldownNotice(pullRequest.body)
const rebuildDays = verifiedRebuild ? digestOnlyExtraDays : 0
// One number for everything waited out before the quarantine: the cron adds it
// to its own quarantine-days, whatever the reason for the days.
const cooldownDays = resolveApprovalCooldownDays({
  existingPayload: existingApprovalComment?.payload,
  sha: pullRequest.head.sha,
  dependencyKey,
  verifiedRebuild,
  versionsCorrected,
  detectedCooldownDays: (cooldownNoticed ? fallbackCooldownDays : 0) + rebuildDays
})
const requiredAgeDays = requiredApprovalAgeDays({ quarantineDays, cooldownDays })
const ageDays = calculateAgeDays(checkedAt)
const quarantinePassed = ageDays >= requiredAgeDays
const approvalStatus = candidate ? 'approved' : 'rejected'

outputs['age-days'] = String(ageDays)
outputs['cooldown-days'] = String(cooldownDays)
outputs['quarantine-passed'] = quarantinePassed ? 'true' : 'false'
outputs['automerge-enabled'] = pullRequest.auto_merge ? 'true' : 'false'

if (cooldownNoticed) {
  console.log('  Dependabot could not apply its cooldown: the registry gave no publication date.')
}
if (rebuildDays > 0) {
  console.log(`  Digest-only update: ${rebuildDays} day(s) added before the quarantine.`)
}
if (cooldownDays > 0) {
  console.log(`  Waiting ${cooldownDays} day(s) before the ${quarantineDays}-day quarantine.`)
}
console.log(`  Approval age: ${ageDays} day(s)`)

const approvalCommentBody = buildApprovalComment({
  status: approvalStatus,
  sha: pullRequest.head.sha,
  reason,
  packageEcosystem,
  updateType,
  dependencyFileStatus: outputs['dependency-file-status'],
  lockfileStatus: outputs['lockfile-status'],
  dependencyKey,
  checkedAt,
  cooldownDays,
  rebuildDays,
  notes: approvalNotes,
  details: approvalDetails
})

if (existingApprovalComment) {
  await github.updateIssueComment(existingApprovalComment.comment.id, approvalCommentBody)
} else {
  await github.createIssueComment(pullRequest.number, approvalCommentBody)
}

if (!candidate) {
  outputs.reason = reason
  writeOutputs(outputs)
  process.exit(0)
}

if (!quarantinePassed) {
  outputs.reason = 'waiting-for-quarantine'
  console.log(`  Approval signal written. Waiting until the approval is ${requiredAgeDays} day(s) old.`)
  writeOutputs(outputs)
  process.exit(0)
}

if (pullRequest.auto_merge) {
  outputs.reason = 'auto-merge-already-enabled'
  console.log('  Auto-merge is already enabled.')
  writeOutputs(outputs)
  process.exit(0)
}

outputs.reason = 'approved-awaiting-cron'
console.log('  Approval signal written. Cron may enable auto-merge after quarantine.')
writeOutputs(outputs)
