import assert from 'node:assert/strict'
import test from 'node:test'

import type { ImageReferenceChange } from '../src/lib/docker-images.ts'

import { buildDependencyKey } from '../src/lib/approval-signal.ts'
import {
  calculateUpdateType,
  describeCorrections,
  describeImageTagUpdate,
  describeUnlistedDependencies,
  largestImageTagUpdate,
  moreSevereUpdateType,
  parseDescribedUpdates,
  reconcileUpdates
} from '../src/lib/update-versions.ts'

const PATCH = 'version-update:semver-patch'
const MINOR = 'version-update:semver-minor'
const MAJOR = 'version-update:semver-major'

// What dependabot/fetch-metadata v3.1.0 reports for a commit message: version
// and update type from the metadata block where it has them, the previous
// version from the description.
function metadata (...dependencies: Array<[name: string, prevVersion: string, newVersion: string, updateType: string]>): string {
  return JSON.stringify(dependencies.map(([dependencyName, prevVersion, newVersion, updateType]) => ({ dependencyName, prevVersion, newVersion, updateType })))
}

function trailer (...dependencies: Array<[name: string, version: string, updateType?: string]>): string {
  return [
    '---',
    'updated-dependencies:',
    ...dependencies.flatMap(([name, version, updateType]) => [
      `- dependency-name: ${name}`,
      `  dependency-version: ${version}`,
      '  dependency-type: direct:production',
      ...(updateType ? [`  update-type: ${updateType}`] : [])
    ]),
    '...',
    '',
    'Signed-off-by: dependabot[bot] <support@github.com>'
  ].join('\n')
}

// A pull request opened for uv 0.13.14 and moved to 0.14.0 by `@dependabot
// rebase`: title and description follow, the metadata block does not.
const RETARGETED_SINGLE = [
  'build(deps): bump astral-sh/uv from 0.13.13 to 0.14.0',
  '',
  'Bumps [astral-sh/uv](https://github.com/astral-sh/uv) from 0.13.13 to 0.14.0.',
  '- [Release notes](https://github.com/astral-sh/uv/releases)',
  '- [Changelog](https://github.com/astral-sh/uv/blob/main/CHANGELOG.md)',
  '- [Commits](https://github.com/astral-sh/uv/compare/0.13.13...0.14.0)',
  '',
  trailer(['astral-sh/uv', '0.13.14', PATCH])
].join('\n')

const RETARGETED_GROUP = [
  'chore(deps): bump the npm-prod group across 1 directory with 2 updates',
  '',
  'Bumps the npm-prod group with 2 updates in the / directory: [simple-keyboard](https://github.com/hodgef/simple-keyboard) and [vuetify](https://github.com/vuetifyjs/vuetify/tree/HEAD/packages/vuetify).',
  '',
  '',
  'Updates `simple-keyboard` from 3.8.179 to 3.8.187',
  '- [Release notes](https://github.com/hodgef/simple-keyboard/releases)',
  '- [Commits](https://github.com/hodgef/simple-keyboard/commits)',
  '',
  'Updates `vuetify` from 4.1.12 to 4.2.1',
  '- [Release notes](https://github.com/vuetifyjs/vuetify/releases)',
  '- [Commits](https://github.com/vuetifyjs/vuetify/commits/v4.2.1/packages/vuetify)',
  '',
  trailer(['simple-keyboard', '3.8.183', PATCH], ['vuetify', '4.2.0', MINOR])
].join('\n')

test('calculateUpdateType reads the step between two versions', () => {
  assert.equal(calculateUpdateType('0.13.13', '0.13.14'), PATCH)
  assert.equal(calculateUpdateType('0.13.13', '0.14.0'), MINOR)
  assert.equal(calculateUpdateType('0.13.13', '1.0.0'), MAJOR)
  assert.equal(calculateUpdateType('v4.0.22', 'v4.0.25'), PATCH)
  assert.equal(calculateUpdateType('v4.0.22', '4.1.0'), MINOR)
  assert.equal(calculateUpdateType('9.9.9', '10.0.0'), MAJOR)
  // Image tags carry a suffix after the version.
  assert.equal(calculateUpdateType('3.13-slim', '3.15-slim'), MINOR)
  assert.equal(calculateUpdateType('24.22.1-trixie-slim', '24.22.3-trixie-slim'), PATCH)
  assert.equal(calculateUpdateType('24-trixie-slim', '26-trixie-slim'), MAJOR)
  assert.equal(calculateUpdateType('18.6-alpine', '18.6-alpine3.24'), PATCH)
  // A version that gains or loses its minor number has changed it.
  assert.equal(calculateUpdateType('3', '3.1'), MINOR)
  assert.equal(calculateUpdateType('1.0rc1', '1.1rc1'), MINOR)
  assert.equal(calculateUpdateType('1.08.0', '1.8.1'), PATCH)
})

test('calculateUpdateType makes no claim about what is not a version', () => {
  assert.equal(calculateUpdateType('0.13.13', '0.13.13'), '')
  assert.equal(calculateUpdateType('', '1.0.0'), '')
  assert.equal(calculateUpdateType('1.0.0', ''), '')
  assert.equal(calculateUpdateType('latest', 'stable'), '')
  assert.equal(calculateUpdateType('trixie-20261201', 'trixie-20261215'), '')
  // Abbreviated commit SHAs that happen to start with a digit.
  assert.equal(calculateUpdateType('8f58fd6', '0115267'), '')
  assert.equal(calculateUpdateType('3d3c42e', '8fccf15'), '')
  // The number before `!` is an epoch (PEP 440) and the one before `:` a
  // Debian epoch: the version behind it is not read, so neither is the step.
  assert.equal(calculateUpdateType('1!2.0.0', '1!3.0.0'), '')
  assert.equal(calculateUpdateType('1!2.0.0', '2!1.0.0'), '')
  assert.equal(calculateUpdateType('2.0.0', '1!1.0.0'), '')
  assert.equal(calculateUpdateType('1:2.3-1', '1:3.0-1'), '')
})

test('moreSevereUpdateType ranks an unknown type below every known one', () => {
  assert.equal(moreSevereUpdateType(PATCH, MINOR), MINOR)
  assert.equal(moreSevereUpdateType(MAJOR, MINOR), MAJOR)
  assert.equal(moreSevereUpdateType(PATCH, PATCH), PATCH)
  assert.equal(moreSevereUpdateType('', PATCH), PATCH)
  assert.equal(moreSevereUpdateType(MINOR, ''), MINOR)
  assert.equal(moreSevereUpdateType('', ''), '')
  assert.equal(moreSevereUpdateType(PATCH, 'something-else'), PATCH)
})

test('parseDescribedUpdates reads the description of a single and of a grouped update', () => {
  const single = parseDescribedUpdates(RETARGETED_SINGLE)
  assert.deepEqual(single.bump, { dependencyName: 'astral-sh/uv', prevVersion: '0.13.13', newVersion: '0.14.0' })
  assert.equal(single.updates.size, 0)

  const group = parseDescribedUpdates(RETARGETED_GROUP)
  assert.equal(group.bump, null)
  assert.deepEqual([...group.updates], [
    ['simple-keyboard', [{ prevVersion: '3.8.179', newVersion: '3.8.187' }]],
    ['vuetify', [{ prevVersion: '4.1.12', newVersion: '4.2.1' }]]
  ])

  const tagged = parseDescribedUpdates('Bumps [actions/checkout](https://github.com/actions/checkout) from 6.0.2 to 7.0.1. This release includes the previously tagged commit.\n')
  assert.deepEqual(tagged.bump, { dependencyName: 'actions/checkout', prevVersion: '6.0.2', newVersion: '7.0.1' })

  // The line names the dependency as a link or plainly.
  assert.deepEqual(parseDescribedUpdates('Bumps python from 3.13-slim to 3.15-slim.\n').bump, { dependencyName: 'python', prevVersion: '3.13-slim', newVersion: '3.15-slim' })

  // A newly added dependency has no previous version.
  assert.deepEqual([...parseDescribedUpdates('Updates `left-pad` to 1.3.0\n').updates], [['left-pad', [{ prevVersion: '', newVersion: '1.3.0' }]]])
  // A digest update names no versions at all.
  assert.equal(parseDescribedUpdates('Bumps node from `af02d57` to `4d00acb`.\n').bump, null)
})

test('a pull request moved to a newer release is judged by the release it now contains', () => {
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['astral-sh/uv', '0.13.13', '0.13.14', PATCH]),
    updateType: PATCH,
    commitMessage: RETARGETED_SINGLE
  })

  assert.equal(result.updateType, MINOR)
  assert.deepEqual(result.corrections, [{
    dependencyName: 'astral-sh/uv',
    prevVersion: '0.13.13',
    newVersion: '0.14.0',
    metadataVersion: '0.13.14',
    metadataUpdateType: PATCH,
    updateType: MINOR
  }])
  assert.deepEqual(result.unlistedDependencies, [])
  // The key follows the release, so the wait of the old one is not inherited.
  assert.equal(buildDependencyKey(result.dependencies), 'astral-sh/uv:0.13.13:0.14.0')
  assert.notEqual(buildDependencyKey(result.dependencies), buildDependencyKey(metadata(['astral-sh/uv', '0.13.13', '0.13.14', PATCH])))
})

test('a patch update moved to a major release is a major update', () => {
  const message = RETARGETED_SINGLE.replaceAll('0.14.0', '1.0.0')
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['astral-sh/uv', '0.13.13', '0.13.14', PATCH]),
    updateType: PATCH,
    commitMessage: message
  })

  assert.equal(result.updateType, MAJOR)
  assert.equal(result.corrections[0].updateType, MAJOR)
})

test('the stale update type still counts where it is the larger one', () => {
  // Opened for 7.0.0 while the base was on 6.0.3; the base has since moved to 7.0.0.
  const message = [
    'Bumps [actions/checkout](https://github.com/actions/checkout) from 7.0.0 to 7.0.1.',
    '',
    trailer(['actions/checkout', '7.0.0', MAJOR])
  ].join('\n')
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['actions/checkout', '7.0.0', '7.0.0', MAJOR]),
    updateType: MAJOR,
    commitMessage: message
  })

  assert.equal(result.updateType, MAJOR)
  assert.equal(result.corrections.length, 1)
})

test('metadata without an update type is corrected the same way', () => {
  // npm writes no update type for an indirect dependency; fetch-metadata then
  // works one out from the previous version and the stale new one.
  const message = [
    'Bumps [ip-address](https://github.com/beaugunderson/ip-address) from 10.7.1 to 10.8.0.',
    '',
    '---',
    'updated-dependencies:',
    '- dependency-name: ip-address',
    '  dependency-version: 10.7.4',
    '  dependency-type: indirect',
    '...'
  ].join('\n')
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['ip-address', '10.7.1', '10.7.4', PATCH]),
    updateType: PATCH,
    commitMessage: message
  })

  assert.equal(result.updateType, MINOR)
  assert.equal(buildDependencyKey(result.dependencies), 'ip-address:10.7.1:10.8.0')

  // A digest pull request that became a tag bump: the metadata still names the
  // old tag, so fetch-metadata sees no change and reports no type.
  const python = reconcileUpdates({
    updatedDependenciesJson: metadata(['library/python', '3.13-slim', '3.13-slim', '']),
    updateType: '',
    commitMessage: `Bumps library/python from 3.13-slim to 3.15-slim.\n\n${trailer(['library/python', '3.13-slim'])}`
  })

  assert.equal(python.updateType, MINOR)
  assert.equal(python.corrections[0].metadataUpdateType, '')
})

test('each dependency of a grouped update is corrected on its own', () => {
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['simple-keyboard', '3.8.179', '3.8.183', PATCH], ['vuetify', '4.1.12', '4.2.0', MINOR]),
    updateType: MINOR,
    commitMessage: RETARGETED_GROUP
  })

  assert.equal(result.updateType, MINOR)
  assert.deepEqual(result.corrections.map(correction => [correction.dependencyName, correction.newVersion, correction.updateType]), [
    ['simple-keyboard', '3.8.187', PATCH],
    ['vuetify', '4.2.1', MINOR]
  ])
  assert.equal(buildDependencyKey(result.dependencies), 'simple-keyboard:3.8.179:3.8.187,vuetify:4.1.12:4.2.1')

  // One dependency of the group moved to a major release; the other is current.
  const major = reconcileUpdates({
    updatedDependenciesJson: metadata(['simple-keyboard', '3.8.179', '3.8.187', PATCH], ['vuetify', '4.1.12', '4.2.0', MINOR]),
    updateType: MINOR,
    commitMessage: RETARGETED_GROUP.replace('to 4.2.1', 'to 5.0.0')
  })

  assert.equal(major.updateType, MAJOR)
  assert.deepEqual(major.corrections.map(correction => correction.dependencyName), ['vuetify'])
  assert.equal(buildDependencyKey(major.dependencies), 'simple-keyboard:3.8.179:3.8.187,vuetify:4.1.12:5.0.0')
})

test('a dependency updated in several directories is paired by position', () => {
  const message = [
    'Updates `actions/setup-node` from 7.1.0 to 7.2.0',
    '',
    'Updates `actions/setup-node` from 7.1.0 to 8.0.0',
    '',
    trailer(['actions/setup-node', '7.2.0', MINOR], ['actions/setup-node', '7.2.0', MINOR])
  ].join('\n')
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['actions/setup-node', '7.1.0', '7.2.0', MINOR], ['actions/setup-node', '7.1.0', '7.2.0', MINOR]),
    updateType: MINOR,
    commitMessage: message
  })

  assert.equal(result.updateType, MAJOR)
  assert.equal(result.corrections.length, 1)
  assert.equal(buildDependencyKey(result.dependencies), 'actions/setup-node:7.1.0:7.2.0,actions/setup-node:7.1.0:8.0.0')
})

test('metadata that agrees with the description is left exactly as it is', () => {
  const json = metadata(['astral-sh/uv', '0.13.13', '0.14.0', MINOR])
  const result = reconcileUpdates({
    updatedDependenciesJson: json,
    updateType: MINOR,
    commitMessage: RETARGETED_SINGLE.replace('dependency-version: 0.13.14', 'dependency-version: 0.14.0')
  })

  assert.equal(result.updateType, MINOR)
  assert.deepEqual(result.corrections, [])
  assert.equal(buildDependencyKey(result.dependencies), buildDependencyKey(json))

  // Whatever fetch-metadata reported stands, also where this module would
  // have worked out something else.
  const untouched = reconcileUpdates({ updatedDependenciesJson: json, updateType: PATCH, commitMessage: 'Bumps astral-sh/uv from 0.13.13 to 0.14.0.\n' })
  assert.equal(untouched.updateType, PATCH)
})

test('versions that cannot be compared are not taken for stale ones', () => {
  // A digest update: the description names digests, the metadata the tag.
  const digest = reconcileUpdates({
    updatedDependenciesJson: metadata(['node', '', '24.22.3-trixie-slim', PATCH]),
    updateType: PATCH,
    commitMessage: `Bumps node from \`af02d57\` to \`4d00acb\`.\n\n${trailer(['node', '24.22.3-trixie-slim', PATCH])}`
  })
  assert.deepEqual(digest.corrections, [])
  assert.equal(digest.updateType, PATCH)

  const groupedDigest = reconcileUpdates({
    updatedDependenciesJson: metadata(['node', '`af02d57`', '24.22.3-trixie-slim', PATCH]),
    updateType: PATCH,
    commitMessage: 'Updates `node` from `af02d57` to `4d00acb`\n'
  })
  assert.deepEqual(groupedDigest.corrections, [])

  // An action pinned by SHA without a version comment.
  const sha = reconcileUpdates({
    updatedDependenciesJson: metadata(['actions/checkout', '3d3c42e', '8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce', '']),
    updateType: '',
    commitMessage: 'Updates `actions/checkout` from 3d3c42e to 8fccf15\n'
  })
  assert.deepEqual(sha.corrections, [])
  assert.equal(sha.updateType, '')
})

test('a stale version whose step cannot be worked out leaves the update type unknown', () => {
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['left-pad', '', '1.2.0', PATCH], ['vuetify', '4.1.12', '4.2.1', MINOR]),
    updateType: MINOR,
    commitMessage: 'Updates `left-pad` to 1.3.0\n\nUpdates `vuetify` from 4.1.12 to 4.2.1\n'
  })

  assert.equal(result.updateType, '')
  assert.equal(result.corrections[0].updateType, '')
})

test('a version with an epoch moved to a newer release leaves the update type unknown', () => {
  const result = reconcileUpdates({
    updatedDependenciesJson: metadata(['pytz-epoch', '1!2.0.0', '1!2.0.1', PATCH]),
    updateType: PATCH,
    commitMessage: ['build(deps): bump pytz-epoch from 1!2.0.0 to 1!3.0.0', '', 'Bumps pytz-epoch from 1!2.0.0 to 1!3.0.0.', '', trailer(['pytz-epoch', '1!2.0.1', PATCH])].join('\n')
  })

  assert.equal(result.updateType, '')
  assert.equal(result.corrections[0].newVersion, '1!3.0.0')
  assert.equal(buildDependencyKey(result.dependencies), 'pytz-epoch:1!2.0.0:1!3.0.0')
})

test('a Bumps line that names another dependency corrects nothing and is reported', () => {
  const json = metadata(['left-pad', '1.0.0', '1.0.0', PATCH])
  const other = reconcileUpdates({
    updatedDependenciesJson: json,
    updateType: PATCH,
    commitMessage: 'Bumps [right-pad](https://github.com/example/right-pad) from 1.0.0 to 2.0.0.\n'
  })

  assert.deepEqual(other.corrections, [])
  assert.deepEqual(other.unlistedDependencies, ['right-pad'])
  assert.equal(other.updateType, PATCH)
  assert.equal(buildDependencyKey(other.dependencies), buildDependencyKey(json))

  // The same line under its own name is a correction, in either form.
  for (const subject of ['left-pad', '[left-pad](https://github.com/example/left-pad)']) {
    const own = reconcileUpdates({ updatedDependenciesJson: json, updateType: PATCH, commitMessage: `Bumps ${subject} from 1.0.0 to 2.0.0.\n` })

    assert.deepEqual(own.unlistedDependencies, [])
    assert.equal(own.updateType, MAJOR)
  }

  // With several metadata entries the line is not used, but it still has to
  // name one of them.
  const several = metadata(['left-pad', '1.0.0', '1.0.1', PATCH], ['left-pad', '1.0.0', '1.0.1', PATCH])
  assert.deepEqual(reconcileUpdates({ updatedDependenciesJson: several, updateType: PATCH, commitMessage: 'Bumps left-pad from 1.0.0 to 1.0.1.\n' }).unlistedDependencies, [])
  assert.deepEqual(reconcileUpdates({ updatedDependenciesJson: several, updateType: PATCH, commitMessage: 'Bumps right-pad from 1.0.0 to 1.0.1.\n' }).unlistedDependencies, ['right-pad'])
})

test('a description of more updates than the metadata lists is reported', () => {
  const json = metadata(['vuetify', '4.1.12', '4.2.1', MINOR])
  const extra = reconcileUpdates({
    updatedDependenciesJson: json,
    updateType: MINOR,
    commitMessage: 'Updates `vuetify` from 4.1.12 to 4.2.1\n\nUpdates `left-pad` from 1.0.0 to 2.0.0\n'
  })
  assert.deepEqual(extra.unlistedDependencies, ['left-pad'])

  const repeated = reconcileUpdates({
    updatedDependenciesJson: json,
    updateType: MINOR,
    commitMessage: 'Updates `vuetify` from 4.1.12 to 4.2.1\n\nUpdates `vuetify` from 3.0.0 to 4.2.1\n'
  })
  assert.deepEqual(repeated.unlistedDependencies, ['vuetify'])

  // Metadata entries without a line of their own are left alone, as before.
  const fewer = reconcileUpdates({
    updatedDependenciesJson: metadata(['vuetify', '4.1.12', '4.2.1', MINOR], ['left-pad', '', '1.3.0', PATCH]),
    updateType: MINOR,
    commitMessage: 'Updates `vuetify` from 4.1.12 to 4.2.1\n'
  })
  assert.deepEqual(fewer.unlistedDependencies, [])
  assert.deepEqual(fewer.corrections, [])
})

test('without metadata or a commit message there is nothing to reconcile', () => {
  for (const updatedDependenciesJson of [null, undefined, '', 'not-json', '[]']) {
    const result = reconcileUpdates({ updatedDependenciesJson, updateType: PATCH, commitMessage: RETARGETED_SINGLE })

    assert.equal(result.dependencies, null)
    assert.equal(result.updateType, PATCH)
    assert.deepEqual(result.corrections, [])
  }

  const json = metadata(['astral-sh/uv', '0.13.13', '0.13.14', PATCH])
  const noMessage = reconcileUpdates({ updatedDependenciesJson: json, updateType: PATCH, commitMessage: null })
  assert.equal(noMessage.updateType, PATCH)
  assert.equal(buildDependencyKey(noMessage.dependencies), buildDependencyKey(json))

  // A commit someone else wrote describes no update.
  const foreign = reconcileUpdates({ updatedDependenciesJson: json, updateType: PATCH, commitMessage: 'fix lint' })
  assert.deepEqual(foreign.corrections, [])

  // Several dependencies and a single `Bumps` line: no way to tell which one it means.
  const ambiguous = reconcileUpdates({
    updatedDependenciesJson: metadata(['a', '1.0.0', '1.0.1', PATCH], ['b', '1.0.0', '1.0.1', PATCH]),
    updateType: PATCH,
    commitMessage: 'Bumps a from 1.0.0 to 2.0.0.\n'
  })
  assert.deepEqual(ambiguous.corrections, [])
})

function change (fromTag: string | null, toTag: string | null, name = 'ghcr.io/astral-sh/uv'): ImageReferenceChange {
  return { file: 'Dockerfile', line: 1, from: { name, tag: fromTag, digest: 'sha256:a' }, to: { name, tag: toTag, digest: 'sha256:b' } }
}

test('largestImageTagUpdate reads the largest step between the tags in the diff', () => {
  assert.deepEqual(largestImageTagUpdate([change('0.13.13', '0.14.0')]), {
    image: 'ghcr.io/astral-sh/uv',
    fromTag: '0.13.13',
    toTag: '0.14.0',
    updateType: MINOR
  })
  assert.equal(largestImageTagUpdate([change('0.13.13', '0.13.14'), change('24-slim', '26-slim', 'node'), change('3.13-slim', '3.15-slim', 'python')])?.image, 'docker.io/library/node')
  assert.equal(largestImageTagUpdate([change('0.13.13', '0.13.14'), change('24-slim', '26-slim', 'node')])?.updateType, MAJOR)

  // Nothing to read: an unchanged tag, a missing one, tags that are not versions.
  assert.equal(largestImageTagUpdate([]), null)
  assert.equal(largestImageTagUpdate([change('0.13.13', '0.13.13')]), null)
  assert.equal(largestImageTagUpdate([change(null, '0.14.0'), change('0.13.13', null)]), null)
  assert.equal(largestImageTagUpdate([change('latest', 'stable'), change('trixie-20261201', 'trixie-20261215')]), null)
})

test('the notes for the evaluation comment name what was corrected', () => {
  const { corrections } = reconcileUpdates({
    updatedDependenciesJson: metadata(['astral-sh/uv', '0.13.13', '0.13.14', PATCH]),
    updateType: PATCH,
    commitMessage: RETARGETED_SINGLE
  })

  assert.deepEqual(describeCorrections(corrections), [
    '- Stale Dependabot metadata: `astral-sh/uv` goes from `0.13.13` to `0.14.0`; the metadata still reports `0.13.14` as `version-update:semver-patch`'
  ])
  assert.deepEqual(describeCorrections([{ ...corrections[0], metadataUpdateType: '' }]), [
    '- Stale Dependabot metadata: `astral-sh/uv` goes from `0.13.13` to `0.14.0`; the metadata still reports `0.13.14`'
  ])
  assert.deepEqual(describeCorrections([]), [])

  // Values come from a commit message: they stay inside their code spans.
  const hostile = describeCorrections([{ ...corrections[0], dependencyName: 'x`<img>', prevVersion: '' }])[0]
  assert.match(hostile, /`x<img>` goes from ` ` to/)

  const many = describeCorrections(Array.from({ length: 13 }, () => corrections[0]))
  assert.equal(many.length, 11)
  assert.equal(many[10], '- Stale Dependabot metadata: 3 more dependencies')

  assert.deepEqual(describeUnlistedDependencies([]), [])
  assert.deepEqual(describeUnlistedDependencies(['left-pad', 'vuetify']), [
    '- Inconsistent Dependabot metadata: the commit message describes updates its metadata does not list: `left-pad`, `vuetify`'
  ])
  assert.equal(
    describeImageTagUpdate({ image: 'ghcr.io/astral-sh/uv', fromTag: '0.13.13', toTag: '1.0.0', updateType: MAJOR }),
    '- Image tags: `ghcr.io/astral-sh/uv` goes from `0.13.13` to `1.0.0`, a `version-update:semver-major` change'
  )
})
