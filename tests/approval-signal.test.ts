import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildApprovalComment,
  buildDependencyKey,
  getApprovalCheckedAt,
  getApprovalCooldownDays,
  hasUnappliedCooldownNotice,
  isAutomationApprovalComment,
  parseApprovalComment,
  parseDigestOnlyExtraDays,
  parseFallbackCooldownDays,
  parseQuarantineDays,
  requiredApprovalAgeDays,
  resolveApprovalCheckedAt,
  resolveApprovalCooldownDays
} from '../src/lib/approval-signal.ts'

// The opening of a Dependabot pull request body for an image on a registry
// that gives no publication date.
const UNAPPLIED_COOLDOWN_BODY = [
  '> [!WARNING]',
  '> Cooldown could not be applied because no publication date was available from the registry.',
  '>',
  '',
  'Bumps [astral-sh/uv](https://github.com/astral-sh/uv) from 0.11.7 to 0.13.1.'
].join('\n')

test('buildApprovalComment creates a parseable machine marker', () => {
  const comment = buildApprovalComment({
    status: 'approved',
    sha: 'abc123',
    reason: 'eligible',
    packageEcosystem: 'npm_and_yarn',
    updateType: 'version-update:semver-minor',
    dependencyFileStatus: 'clear',
    lockfileStatus: 'clear',
    dependencyKey: 'vue:3.5.31:3.5.32',
    checkedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(isAutomationApprovalComment(comment), true)

  const payload = parseApprovalComment(comment)

  assert.deepEqual(payload, {
    status: 'approved',
    sha: 'abc123',
    reason: 'eligible',
    packageEcosystem: 'npm_and_yarn',
    updateType: 'version-update:semver-minor',
    dependencyFileStatus: 'clear',
    lockfileStatus: 'clear',
    dependencyKey: 'vue:3.5.31:3.5.32',
    checkedAt: '2026-04-10T12:00:00.000Z'
  })
})

test('parseApprovalComment ignores unrelated bodies', () => {
  assert.equal(parseApprovalComment('plain comment'), null)
  assert.equal(isAutomationApprovalComment('plain comment'), false)
})

test('resolveApprovalCheckedAt preserves the original timestamp for the same sha', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      checkedAt: '2026-04-07T12:00:00.000Z'
    },
    sha: 'abc123',
    fallbackCheckedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-07T12:00:00.000Z')
})

test('resolveApprovalCheckedAt resets the timestamp for a new sha', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      checkedAt: '2026-04-07T12:00:00.000Z'
    },
    sha: 'def456',
    fallbackCheckedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-10T12:00:00.000Z')
})

test('resolveApprovalCheckedAt preserves the timestamp when sha changes but dependencyKey matches', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      status: 'approved',
      dependencyKey: 'vue:3.5.31:3.5.32',
      checkedAt: '2026-04-07T12:00:00.000Z'
    },
    sha: 'def456',
    dependencyKey: 'vue:3.5.31:3.5.32',
    fallbackCheckedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-07T12:00:00.000Z')
})

test('resolveApprovalCheckedAt resets the timestamp when both sha and dependencyKey change', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      dependencyKey: 'vue:3.5.31:3.5.32',
      checkedAt: '2026-04-07T12:00:00.000Z'
    },
    sha: 'def456',
    dependencyKey: 'vue:3.5.31:3.5.33',
    fallbackCheckedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-10T12:00:00.000Z')
})

test('resolveApprovalCheckedAt resets when dependencyKey is null on both sides', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      checkedAt: '2026-04-07T12:00:00.000Z'
    },
    sha: 'def456',
    dependencyKey: null,
    fallbackCheckedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-10T12:00:00.000Z')
})

test('resolveApprovalCheckedAt resets when dependencyKey matches but previous status was rejected', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      status: 'rejected',
      dependencyKey: 'vue:3.5.31:3.5.32',
      checkedAt: '2026-04-07T12:00:00.000Z'
    },
    sha: 'def456',
    dependencyKey: 'vue:3.5.31:3.5.32',
    fallbackCheckedAt: '2026-04-10T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-10T12:00:00.000Z')
})

test('buildDependencyKey produces a stable sorted key', () => {
  const json = JSON.stringify([
    { dependencyName: 'b-pkg', prevVersion: '1.0.0', newVersion: '1.0.1' },
    { dependencyName: 'a-pkg', prevVersion: '2.0.0', newVersion: '2.1.0' }
  ])

  assert.equal(buildDependencyKey(json), 'a-pkg:2.0.0:2.1.0,b-pkg:1.0.0:1.0.1')
})

test('buildDependencyKey writes versions that are not strings out in full', () => {
  const key = (prevVersion: unknown, newVersion: unknown): string | null => buildDependencyKey(JSON.stringify([{ dependencyName: 'pkg', prevVersion, newVersion }]))

  assert.equal(key('1.0.0', '1.0.1'), 'pkg:1.0.0:1.0.1')
  assert.equal(key(undefined, null), 'pkg::')
  assert.equal(key(1, 2), 'pkg:1:2')
  // Two different values never share a key.
  assert.equal(key({ a: 1 }, ['1.0.1']), 'pkg:{"a":1}:["1.0.1"]')
  assert.notEqual(key('1.0.0', { a: 1 }), key('1.0.0', { a: 2 }))
  assert.equal(buildDependencyKey([{ dependencyName: 'pkg', prevVersion: '1.0.0', newVersion: '1.0.1' }]), 'pkg:1.0.0:1.0.1')
})

test('buildDependencyKey returns null for invalid input', () => {
  assert.equal(buildDependencyKey(null), null)
  assert.equal(buildDependencyKey(''), null)
  assert.equal(buildDependencyKey('not-json'), null)
  assert.equal(buildDependencyKey('[]'), null)
})

test('getApprovalCheckedAt rejects missing or invalid timestamps', () => {
  assert.equal(getApprovalCheckedAt({}), null)
  assert.equal(getApprovalCheckedAt({ checkedAt: 123 }), null)
  assert.equal(getApprovalCheckedAt({ checkedAt: 'not-a-date' }), null)
  assert.equal(getApprovalCheckedAt({ checkedAt: '2026-04-10T12:00:00.000Z' }), '2026-04-10T12:00:00.000Z')
})

test('getApprovalCheckedAt clamps backdated payload to comment.created_at', () => {
  const clamped = getApprovalCheckedAt(
    { checkedAt: '2024-01-01T00:00:00.000Z' },
    { created_at: '2026-04-10T12:00:00.000Z' }
  )

  assert.equal(clamped, '2026-04-10T12:00:00.000Z')
})

test('getApprovalCheckedAt preserves payload within clock-skew slack', () => {
  const checkedAt = getApprovalCheckedAt(
    { checkedAt: '2026-04-10T11:58:00.000Z' },
    { created_at: '2026-04-10T12:00:00.000Z' }
  )

  assert.equal(checkedAt, '2026-04-10T11:58:00.000Z')
})

test('getApprovalCheckedAt ignores malformed comment.created_at and falls back to payload', () => {
  const checkedAt = getApprovalCheckedAt(
    { checkedAt: '2026-04-07T12:00:00.000Z' },
    { created_at: 'not-a-date' }
  )

  assert.equal(checkedAt, '2026-04-07T12:00:00.000Z')
})

test('getApprovalCheckedAt without comment metadata behaves as before', () => {
  assert.equal(
    getApprovalCheckedAt({ checkedAt: '2024-01-01T00:00:00.000Z' }),
    '2024-01-01T00:00:00.000Z'
  )
})

test('resolveApprovalCheckedAt clamps backdated payload on same-sha path', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      checkedAt: '2024-01-01T00:00:00.000Z'
    },
    existingComment: { created_at: '2026-04-10T12:00:00.000Z' },
    sha: 'abc123',
    fallbackCheckedAt: '2026-04-11T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-10T12:00:00.000Z')
})

test('resolveApprovalCheckedAt clamps backdated payload on dependency-key carry-forward', () => {
  const checkedAt = resolveApprovalCheckedAt({
    existingPayload: {
      sha: 'abc123',
      status: 'approved',
      dependencyKey: 'vue:3.5.31:3.5.32',
      checkedAt: '2024-01-01T00:00:00.000Z'
    },
    existingComment: { created_at: '2026-04-10T12:00:00.000Z' },
    sha: 'def456',
    dependencyKey: 'vue:3.5.31:3.5.32',
    fallbackCheckedAt: '2026-04-11T12:00:00.000Z'
  })

  assert.equal(checkedAt, '2026-04-10T12:00:00.000Z')
})

test('hasUnappliedCooldownNotice finds Dependabot\'s warning in a pull request body', () => {
  assert.equal(hasUnappliedCooldownNotice(UNAPPLIED_COOLDOWN_BODY), true)
  assert.equal(hasUnappliedCooldownNotice(UNAPPLIED_COOLDOWN_BODY.replaceAll('\n', '\r\n')), true)
})

test('hasUnappliedCooldownNotice still matches the warning re-wrapped across quote lines', () => {
  const rewrapped = [
    '> [!WARNING]',
    '> Cooldown could not be applied because no publication',
    '>   date was available from the registry.'
  ].join('\n')

  assert.equal(hasUnappliedCooldownNotice(rewrapped), true)
})

test('hasUnappliedCooldownNotice ignores bodies without the warning', () => {
  assert.equal(hasUnappliedCooldownNotice('Bumps [vue](https://github.com/vuejs/core) from 3.5.31 to 3.5.32.'), false)
  assert.equal(hasUnappliedCooldownNotice('> [!WARNING]\n> Cooldown could not be applied.'), false)
  assert.equal(hasUnappliedCooldownNotice(''), false)
  assert.equal(hasUnappliedCooldownNotice(null), false)
  assert.equal(hasUnappliedCooldownNotice(undefined), false)
})

test('parseFallbackCooldownDays defaults to Dependabot\'s three days and reads whole days', () => {
  assert.equal(parseFallbackCooldownDays(undefined), 3)
  assert.equal(parseFallbackCooldownDays(''), 3)
  assert.equal(parseFallbackCooldownDays('0'), 0)
  assert.equal(parseFallbackCooldownDays(' 7 '), 7)
})

test('parseFallbackCooldownDays rejects anything but a whole number of days', () => {
  for (const raw of ['-1', '1.5', 'three', '3d', '9007199254740993', '9'.repeat(400)]) {
    assert.throws(() => parseFallbackCooldownDays(raw), /fallback-cooldown-days must be a whole number of days/, raw)
  }
})

test('parseQuarantineDays defaults to three days when the input is missing or blank', () => {
  assert.equal(parseQuarantineDays(undefined), 3)
  assert.equal(parseQuarantineDays(''), 3)
  assert.equal(parseQuarantineDays('  '), 3)
  assert.equal(parseQuarantineDays('0'), 0)
  assert.equal(parseQuarantineDays(' 1 '), 1)
})

test('parseQuarantineDays rejects anything but a whole number of days', () => {
  for (const raw of ['-1', '1.5', 'abc', '3d', 'NaN', '9007199254740993', '9'.repeat(400)]) {
    assert.throws(() => parseQuarantineDays(raw), /quarantine-days must be a whole number of days/, raw)
  }
})

test('getApprovalCooldownDays reads missing as zero and refuses unreadable values', () => {
  assert.equal(getApprovalCooldownDays({}), 0)
  assert.equal(getApprovalCooldownDays(null), 0)
  assert.equal(getApprovalCooldownDays({ cooldownDays: 0 }), 0)
  assert.equal(getApprovalCooldownDays({ cooldownDays: 3 }), 3)

  for (const cooldownDays of [-1, 1.5, '3', null, Number.NaN]) {
    assert.equal(getApprovalCooldownDays({ cooldownDays }), null, String(cooldownDays))
  }
})

test('requiredApprovalAgeDays waits out the cooldown before the quarantine', () => {
  assert.equal(requiredApprovalAgeDays({ quarantineDays: 1, cooldownDays: 3 }), 4)
  assert.equal(requiredApprovalAgeDays({ quarantineDays: 1, cooldownDays: 0 }), 1)
})

test('buildApprovalComment records cooldown days only when some were added', () => {
  const options = {
    status: 'approved',
    sha: 'abc123',
    reason: 'eligible',
    packageEcosystem: 'docker',
    updateType: 'version-update:semver-minor',
    dependencyKey: 'astral-sh/uv:0.11.7:0.13.1',
    checkedAt: '2026-10-17T21:23:54.764Z'
  }

  const flagged = buildApprovalComment({ ...options, cooldownDays: 3 })
  assert.equal(parseApprovalComment(flagged)?.cooldownDays, 3)
  assert.match(flagged, /- Cooldown: not applied by Dependabot, `3` day\(s\) added before the quarantine/)

  const unflagged = buildApprovalComment({ ...options, cooldownDays: 0 })
  assert.equal(Object.hasOwn(parseApprovalComment(unflagged) ?? {}, 'cooldownDays'), false)
  assert.doesNotMatch(unflagged, /Cooldown:/)
})

test('resolveApprovalCooldownDays takes the detected days for a new update', () => {
  assert.equal(resolveApprovalCooldownDays({ sha: 'abc', detectedCooldownDays: 3 }), 3)
  assert.equal(resolveApprovalCooldownDays({ sha: 'abc', detectedCooldownDays: 0 }), 0)
  assert.equal(resolveApprovalCooldownDays({
    existingPayload: { status: 'approved', sha: 'old', dependencyKey: 'uv:0.11.7:0.13.1', cooldownDays: 3 },
    sha: 'new',
    dependencyKey: 'uv:0.11.7:0.13.2',
    detectedCooldownDays: 0
  }), 0)
})

test('resolveApprovalCooldownDays keeps the days for the same update when the warning disappears', () => {
  const existingPayload = { status: 'approved', sha: 'abc', dependencyKey: 'uv:0.11.7:0.13.1', cooldownDays: 3 }

  assert.equal(resolveApprovalCooldownDays({ existingPayload, sha: 'abc', detectedCooldownDays: 0 }), 3)
  assert.equal(resolveApprovalCooldownDays({ existingPayload, sha: 'rebased', dependencyKey: 'uv:0.11.7:0.13.1', detectedCooldownDays: 0 }), 3)
  assert.equal(resolveApprovalCooldownDays({ existingPayload, sha: 'abc', detectedCooldownDays: 5 }), 5)
})

test('resolveApprovalCooldownDays does not carry days across a rejected rebase or an unreadable value', () => {
  assert.equal(resolveApprovalCooldownDays({
    existingPayload: { status: 'rejected', sha: 'old', dependencyKey: 'uv:0.11.7:0.13.1', cooldownDays: 3 },
    sha: 'rebased',
    dependencyKey: 'uv:0.11.7:0.13.1',
    detectedCooldownDays: 0
  }), 0)
  assert.equal(resolveApprovalCooldownDays({
    existingPayload: { status: 'approved', sha: 'abc', cooldownDays: 'three' },
    sha: 'abc',
    detectedCooldownDays: 3
  }), 3)
})

const NODE_KEY = 'library/node::26.13.1-trixie-slim'
const OLD_IMAGE = `docker.io/library/node:26.13.1-trixie-slim@sha256:${'a'.repeat(64)}`
const NEW_IMAGE = `docker.io/library/node:26.13.1-trixie-slim@sha256:${'b'.repeat(64)}`
const NODE_METADATA = JSON.stringify([{ dependencyName: 'library/node', prevVersion: '', newVersion: '26.13.1-trixie-slim' }])

test('buildDependencyKey tells new content under the same tag apart', () => {
  assert.equal(buildDependencyKey(NODE_METADATA), NODE_KEY)
  assert.equal(buildDependencyKey(NODE_METADATA, []), NODE_KEY)
  assert.equal(buildDependencyKey(NODE_METADATA, [OLD_IMAGE]), `${NODE_KEY}|${OLD_IMAGE}`)
  assert.equal(buildDependencyKey(NODE_METADATA, [OLD_IMAGE, 'docker.io/library/postgres:18.1@sha256:c']), `${NODE_KEY}|${OLD_IMAGE},docker.io/library/postgres:18.1@sha256:c`)
  assert.notEqual(buildDependencyKey(NODE_METADATA, [OLD_IMAGE]), buildDependencyKey(NODE_METADATA, [NEW_IMAGE]))
  // Without Dependabot's metadata there is no key, and nothing carries over.
  assert.equal(buildDependencyKey(null, [OLD_IMAGE]), null)
})

test('a quarantine restarts when the digest under an approved tag changes', () => {
  const existingPayload = { status: 'approved', sha: 'old', dependencyKey: buildDependencyKey(NODE_METADATA, [OLD_IMAGE]), checkedAt: '2026-11-20T10:00:00.000Z' }
  const options = { existingPayload, sha: 'new', fallbackCheckedAt: '2026-11-28T10:00:00.000Z' }

  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: buildDependencyKey(NODE_METADATA, [OLD_IMAGE]) }), '2026-11-20T10:00:00.000Z')
  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: buildDependencyKey(NODE_METADATA, [NEW_IMAGE]) }), '2026-11-28T10:00:00.000Z')
  // An approval written before digests were part of the key: a rebase starts
  // over, a rerun on the same head does not.
  const legacy = { ...existingPayload, dependencyKey: NODE_KEY }
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: legacy, dependencyKey: buildDependencyKey(NODE_METADATA, [OLD_IMAGE]) }), '2026-11-28T10:00:00.000Z')
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: legacy, sha: 'old', dependencyKey: buildDependencyKey(NODE_METADATA, [OLD_IMAGE]) }), '2026-11-20T10:00:00.000Z')
})

test('a verified rebuild waits from its first verified approval, not from an earlier rejection', () => {
  const dependencyKey = buildDependencyKey(NODE_METADATA, [NEW_IMAGE])
  const earlier = '2026-11-20T10:00:00.000Z'
  const now = '2026-11-28T10:00:00.000Z'
  const resolve = (existingPayload: Record<string, unknown>, sha = 'head'): string => resolveApprovalCheckedAt({
    existingPayload,
    sha,
    dependencyKey,
    verifiedRebuild: true,
    fallbackCheckedAt: now
  })
  const verified = { status: 'approved', sha: 'head', dependencyKey, dependencyFileStatus: 'verified-rebuild', checkedAt: earlier }

  // Rejected last week on this very head, verified today.
  assert.equal(resolve({ status: 'rejected', sha: 'head', dependencyKey, dependencyFileStatus: 'digest-only-update', checkedAt: earlier }), now)
  // Approved before, but not as a verified rebuild.
  assert.equal(resolve({ ...verified, dependencyFileStatus: 'clear' }), now)
  // Verified before: a rerun and a rebase both keep the wait.
  assert.equal(resolve(verified), earlier)
  assert.equal(resolve({ ...verified, sha: 'before-rebase' }), earlier)
  // Verified before, for other content.
  assert.equal(resolve({ ...verified, sha: 'before-rebase', dependencyKey: buildDependencyKey(NODE_METADATA, [OLD_IMAGE]) }), now)
  // Without the flag the head alone is enough, as for every other update.
  assert.equal(resolveApprovalCheckedAt({
    existingPayload: { status: 'rejected', sha: 'head', dependencyKey, checkedAt: earlier },
    sha: 'head',
    dependencyKey,
    fallbackCheckedAt: now
  }), earlier)
})

test('the days added for a verified rebuild follow the same rule', () => {
  const dependencyKey = buildDependencyKey(NODE_METADATA, [NEW_IMAGE])
  const verified = { status: 'approved', sha: 'before-rebase', dependencyKey, dependencyFileStatus: 'verified-rebuild', cooldownDays: 5 }
  const resolve = (existingPayload: Record<string, unknown>, detectedCooldownDays: number): number => resolveApprovalCooldownDays({
    existingPayload,
    sha: 'head',
    dependencyKey,
    verifiedRebuild: true,
    detectedCooldownDays
  })

  // Sticky across a rebase, even when the input was lowered since.
  assert.equal(resolve(verified, 2), 5)
  assert.equal(resolve(verified, 7), 7)
  // Nothing to inherit from a rejection or from other content.
  assert.equal(resolve({ ...verified, status: 'rejected' }, 2), 2)
  assert.equal(resolve({ ...verified, dependencyKey: 'other' }, 2), 2)
})

test('days recorded for a verified rebuild do not outlive the verdict', () => {
  const dependencyKey = buildDependencyKey(NODE_METADATA, [NEW_IMAGE])
  // Approved as a rebuild with two days added, three more for a missed cooldown.
  const existingPayload = { status: 'approved', sha: 'head', dependencyKey, dependencyFileStatus: 'verified-rebuild', cooldownDays: 5, rebuildDays: 2 }
  const rerun = (detectedCooldownDays: number, payload: Record<string, unknown> = existingPayload): number => resolveApprovalCooldownDays({
    existingPayload: payload,
    sha: 'head',
    dependencyKey,
    detectedCooldownDays
  })

  // A rerun that cannot verify the rebuild (the registry is down, say) keeps
  // the cooldown days and drops the rebuild's.
  assert.equal(rerun(0), 3)
  assert.equal(rerun(4), 4)
  assert.equal(rerun(0, { ...existingPayload, cooldownDays: 2 }), 0)
  // A value the comment should never hold takes nothing away.
  assert.equal(rerun(0, { ...existingPayload, rebuildDays: 'two' }), 5)
  assert.equal(rerun(0, { ...existingPayload, rebuildDays: 9 }), 0)
})

test('parseDigestOnlyExtraDays defaults to two days and rejects anything but whole days', () => {
  assert.equal(parseDigestOnlyExtraDays(undefined), 2)
  assert.equal(parseDigestOnlyExtraDays(' '), 2)
  assert.equal(parseDigestOnlyExtraDays('0'), 0)
  assert.equal(parseDigestOnlyExtraDays('5'), 5)

  for (const value of ['-1', '1.5', 'two', '9'.repeat(400)]) {
    assert.throws(() => parseDigestOnlyExtraDays(value), /digest-only-extra-days must be a whole number of days/)
  }
})

test('buildApprovalComment separates the two reasons for extra days and appends details', () => {
  const options = {
    status: 'approved',
    sha: 'abc123',
    reason: 'eligible',
    packageEcosystem: 'docker',
    updateType: 'version-update:semver-patch',
    dependencyFileStatus: 'verified-rebuild'
  }
  const both = buildApprovalComment({ ...options, cooldownDays: 5, rebuildDays: 2, details: ['### Digest-only updates', '', '- evidence --> here'] })
  const payload = parseApprovalComment(both)

  // The cron reads the total; the split is for the reader.
  assert.equal(payload?.cooldownDays, 5)
  assert.equal(payload?.rebuildDays, 2)
  assert.equal(getApprovalCooldownDays(payload), 5)
  assert.equal(payload?.dependencyFileStatus, 'verified-rebuild')
  assert.match(both, /- Cooldown: not applied by Dependabot, `3` day\(s\) added before the quarantine\n- Digest-only update: `2` day\(s\) added before the quarantine\n\n### Digest-only updates\n\n- evidence --> here$/)
  assert.equal(isAutomationApprovalComment(both), true)

  const rebuildOnly = buildApprovalComment({ ...options, cooldownDays: 2, rebuildDays: 2 })
  assert.doesNotMatch(rebuildOnly, /Cooldown: not applied/)
  assert.match(rebuildOnly, /- Digest-only update: `2` day\(s\) added before the quarantine$/)

  // The split never claims more days than the total the cron enforces.
  assert.equal(parseApprovalComment(buildApprovalComment({ ...options, cooldownDays: 1, rebuildDays: 2 }))?.rebuildDays, 1)

  const plain = buildApprovalComment(options)
  assert.equal(Object.hasOwn(parseApprovalComment(plain) ?? {}, 'rebuildDays'), false)
  assert.doesNotMatch(plain, /Digest-only update/)
})

// An earlier release evaluated a head whose metadata was stale: it found the
// key of the release the pull request was opened for and kept that timestamp.

test('a corrected version resets a wait the same head inherited through a stale key', () => {
  const inherited = '2026-12-01T10:00:00.000Z'
  const now = '2026-12-22T10:00:00.000Z'
  const existingPayload = { status: 'approved', sha: 'head', dependencyKey: 'x:1.0.0:1.0.1', checkedAt: inherited }
  const options = { existingPayload, sha: 'head', fallbackCheckedAt: now }

  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: 'x:1.0.0:1.0.2', versionsCorrected: true }), now)
  // Once the corrected key is recorded, a rerun keeps the new wait.
  const corrected = { ...existingPayload, dependencyKey: 'x:1.0.0:1.0.2', checkedAt: now }
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: corrected, dependencyKey: 'x:1.0.0:1.0.2', versionsCorrected: true, fallbackCheckedAt: '2026-12-25T10:00:00.000Z' }), now)
  // So does a rebase that leaves the corrected versions alone.
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: corrected, sha: 'rebased', dependencyKey: 'x:1.0.0:1.0.2', versionsCorrected: true, fallbackCheckedAt: '2026-12-25T10:00:00.000Z' }), now)

  // Without a correction the same head keeps its timestamp whatever the key says, as before.
  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: 'x:1.0.0:1.0.2' }), inherited)
  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: 'x:1.0.0:1.0.2', versionsCorrected: false }), inherited)

  // An approval without a key says nothing about what it covered.
  for (const dependencyKey of [undefined, null, '']) {
    assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: { ...existingPayload, dependencyKey }, dependencyKey: 'x:1.0.0:1.0.2', versionsCorrected: true }), now)
  }

  // A rejection inherited nothing worth keeping either.
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: { ...existingPayload, status: 'rejected' }, dependencyKey: 'x:1.0.0:1.0.2', versionsCorrected: true }), now)
})

test('a corrected version keeps the wait of an image approval that names the same digests', () => {
  const started = '2026-12-18T10:00:00.000Z'
  const now = '2026-12-22T10:00:00.000Z'
  // Written when the digests arrived: stale version, current content.
  const existingPayload = { status: 'approved', sha: 'head', dependencyKey: `uv:0.13.13:0.13.14|${NEW_IMAGE}`, checkedAt: started }
  const options = { existingPayload, sha: 'head', versionsCorrected: true, fallbackCheckedAt: now }

  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: `uv:0.13.13:0.14.0|${NEW_IMAGE}` }), started)
  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: `uv:0.13.13:0.14.0|${OLD_IMAGE}` }), now)
  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: `uv:0.13.13:0.14.0|${NEW_IMAGE},${OLD_IMAGE}` }), now)
  // A key from before digests were recorded cannot vouch for the content.
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: { ...existingPayload, dependencyKey: 'uv:0.13.13:0.13.14' }, dependencyKey: `uv:0.13.13:0.14.0|${NEW_IMAGE}` }), now)
  // Nor does one key without images match another.
  assert.equal(resolveApprovalCheckedAt({ ...options, existingPayload: { ...existingPayload, dependencyKey: 'uv:0.13.13:0.13.14' }, dependencyKey: 'uv:0.13.13:0.14.0' }), now)
})

test('the cooldown days recorded for a stale key go with its wait', () => {
  const existingPayload = { status: 'approved', sha: 'head', dependencyKey: 'x:1.0.0:1.0.1', checkedAt: '2026-12-01T10:00:00.000Z', cooldownDays: 3 }
  const options = { existingPayload, sha: 'head', dependencyKey: 'x:1.0.0:1.0.2' }

  // Kept for the same head, as before; detected afresh once the version is corrected.
  assert.equal(resolveApprovalCooldownDays({ ...options, detectedCooldownDays: 0 }), 3)
  assert.equal(resolveApprovalCooldownDays({ ...options, versionsCorrected: true, detectedCooldownDays: 0 }), 0)
  assert.equal(resolveApprovalCooldownDays({ ...options, versionsCorrected: true, detectedCooldownDays: 5 }), 5)
  assert.equal(resolveApprovalCooldownDays({ ...options, existingPayload: { ...existingPayload, dependencyKey: 'x:1.0.0:1.0.2' }, versionsCorrected: true, detectedCooldownDays: 0 }), 3)
})

test('a verified rebuild follows the same rule for a corrected version', () => {
  const started = '2026-12-18T10:00:00.000Z'
  const now = '2026-12-22T10:00:00.000Z'
  const existingPayload = { status: 'approved', sha: 'head', dependencyFileStatus: 'verified-rebuild', dependencyKey: `node:1.0.0:1.0.1|${NEW_IMAGE}`, checkedAt: started }
  const options = { existingPayload, sha: 'head', verifiedRebuild: true, versionsCorrected: true, fallbackCheckedAt: now }

  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: `node:1.0.0:1.0.2|${NEW_IMAGE}` }), started)
  assert.equal(resolveApprovalCheckedAt({ ...options, dependencyKey: `node:1.0.0:1.0.2|${OLD_IMAGE}` }), now)
})
