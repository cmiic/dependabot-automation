import type { DependencyUpdate } from './approval-signal.ts'
import type { ImageReferenceChange } from './docker-images.ts'

import { parseUpdatedDependencies } from './approval-signal.ts'
import { normalizeImageName } from './docker-images.ts'

// Dependabot can move an open pull request to a newer release in place: on its
// own schedule, on `@dependabot rebase` and on `@dependabot recreate`. It then
// rewrites the title, the description and the diff, but leaves the
// `updated-dependencies` block of the commit message as it was when the pull
// request was opened (dependabot/dependabot-core#16921). dependabot/fetch-metadata
// reads the version and the update type from that block first, so what it
// reports can describe a release the pull request no longer contains.
//
// This module compares the block with the description in the same commit
// message and, where they disagree, takes the versions from the description.

const PATCH = 'version-update:semver-patch'
const MINOR = 'version-update:semver-minor'
const MAJOR = 'version-update:semver-major'
const SEVERITY = [PATCH, MINOR, MAJOR]

// The one line a single-dependency update carries, with fetch-metadata's own
// pattern: versions only, so a digest update (`abc1234` in backticks) is not read.
const BUMP_LINE = /^Bumps (?<subject>.*) from (?<from>v?\d[^ ]*) to (?<to>v?\d[^ ]*)\.(?: This release includes the previously tagged commit\.)?$/m
// One line per dependency in a grouped update, and once per directory.
const UPDATES_LINE = /^Updates `(?<name>\S+)` (?:from (?<from>\S+) )?to (?<to>\S+)$/gm
// A number, then the end, a dot or one of the separators a tag or a
// pre-release uses. `8f58fd6` is not version 8, and the 1 of `1!2.0.0` is an
// epoch (PEP 440), not the version, so neither is read.
const VERSION = /^v?(?<major>\d+)(?=$|[.+_-])(?:\.(?<minor>\d+))?/i
const FULL_SHA = /^[0-9a-f]{40}/i

export interface DescribedUpdate {
  prevVersion: string
  newVersion: string
}

export interface DescribedBump extends DescribedUpdate {
  dependencyName: string
}

export interface DescribedUpdates {
  // The `Bumps x from a to b.` line of a single-dependency update.
  bump: DescribedBump | null
  // The `Updates` lines of a grouped update, by dependency name, in order.
  updates: Map<string, DescribedUpdate[]>
}

export interface VersionCorrection {
  dependencyName: string
  prevVersion: string
  // What the pull request bumps to, by its own description.
  newVersion: string
  // What the metadata block still names.
  metadataVersion: string
  metadataUpdateType: string
  // The update type that applies; empty when it cannot be worked out.
  updateType: string
}

export interface ReconciledUpdates {
  // The updated dependencies with the corrections applied, for the key that
  // tells one update from the next. Null when the metadata could not be read.
  dependencies: DependencyUpdate[] | null
  updateType: string
  corrections: VersionCorrection[]
  // Dependencies the description updates and the metadata does not list.
  unlistedDependencies: string[]
}

function severity (updateType: string): number {
  return SEVERITY.indexOf(updateType)
}

// An unknown type ranks below every known one: it makes no claim to weigh.
export function moreSevereUpdateType (left: string, right: string): string {
  return severity(right) > severity(left) ? right : left
}

function sameNumber (left: string | undefined, right: string | undefined): boolean {
  const strip = (value: string | undefined): string | undefined => value?.replace(/^0+(?=\d)/, '')

  return strip(left) === strip(right)
}

// Empty when either side does not start with a version number, or nothing
// changed: a caller must not read that as a small update.
export function calculateUpdateType (from: string, to: string): string {
  const before = VERSION.exec(from)?.groups
  const after = VERSION.exec(to)?.groups

  if (!before || !after || from === to) {
    return ''
  }

  if (!sameNumber(before.major, after.major)) {
    return MAJOR
  }

  return sameNumber(before.minor, after.minor) ? PATCH : MINOR
}

// The line names the dependency plainly or as a link: `x` or `[x](url)`.
function bumpedDependencyName (subject: string): string {
  const end = subject.startsWith('[') ? subject.indexOf('](') : -1

  return end === -1 ? subject : subject.slice(1, end)
}

export function parseDescribedUpdates (commitMessage: string): DescribedUpdates {
  const bump = BUMP_LINE.exec(commitMessage)?.groups
  const updates = new Map<string, DescribedUpdate[]>()

  for (const match of commitMessage.matchAll(UPDATES_LINE)) {
    const { name, from, to } = match.groups as { name: string, from?: string, to: string }
    const described = updates.get(name) ?? []

    described.push({ prevVersion: from ?? '', newVersion: to })
    updates.set(name, described)
  }

  return {
    bump: bump ? { dependencyName: bumpedDependencyName(bump.subject), prevVersion: bump.from, newVersion: bump.to } : null,
    updates
  }
}

function asString (value: unknown): string {
  return typeof value === 'string' ? value : ''
}

// A digest in the description is written as a code span while the metadata
// names the tag, and an action pinned without a version comment is named by
// its full SHA: neither pair says whether the two agree.
function isComparable (describedVersion: string, metadataVersion: string): boolean {
  return describedVersion !== ''
    && metadataVersion !== ''
    && !describedVersion.includes('`')
    && !FULL_SHA.test(metadataVersion)
}

// Pairs each dependency in the metadata with its line in the description: by
// name, and by position where a name repeats. fetch-metadata gives the one
// `Bumps` line to the first dependency whatever the line names; here it counts
// only for the dependency it names.
function pairWithDescription (dependencies: DependencyUpdate[], described: DescribedUpdates): Array<DescribedUpdate | undefined> {
  if (described.updates.size === 0) {
    return dependencies.length === 1 && described.bump?.dependencyName === dependencies[0].dependencyName ? [described.bump] : []
  }

  const seen = new Map<string, number>()

  return dependencies.map(({ dependencyName }) => {
    const position = seen.get(dependencyName) ?? 0
    seen.set(dependencyName, position + 1)

    return described.updates.get(dependencyName)?.[position]
  })
}

function findUnlistedDependencies (dependencies: DependencyUpdate[], described: DescribedUpdates): string[] {
  const listed = new Map<string, number>()

  for (const { dependencyName } of dependencies) {
    listed.set(dependencyName, (listed.get(dependencyName) ?? 0) + 1)
  }

  // Without `Updates` lines the `Bumps` line is the whole description.
  if (described.updates.size === 0) {
    return described.bump && !listed.has(described.bump.dependencyName) ? [described.bump.dependencyName] : []
  }

  return [...described.updates]
    .filter(([name, updates]) => updates.length > (listed.get(name) ?? 0))
    .map(([name]) => name)
}

export function reconcileUpdates ({ updatedDependenciesJson, updateType, commitMessage }: {
  updatedDependenciesJson: string | null | undefined
  // The highest update type fetch-metadata found, empty when it found none.
  updateType: string
  // The message of the commit fetch-metadata read; null when there is none to compare.
  commitMessage: string | null
}): ReconciledUpdates {
  const dependencies = parseUpdatedDependencies(updatedDependenciesJson)

  if (!dependencies || commitMessage === null) {
    return { dependencies, updateType, corrections: [], unlistedDependencies: [] }
  }

  const described = parseDescribedUpdates(commitMessage)
  const pairs = pairWithDescription(dependencies, described)
  const corrections = new Map<number, VersionCorrection>()

  for (const [index, dependency] of dependencies.entries()) {
    const description = pairs[index]
    const metadataVersion = asString(dependency.newVersion)

    if (!description || !isComparable(description.newVersion, metadataVersion) || description.newVersion === metadataVersion) {
      continue
    }

    const prevVersion = description.prevVersion || asString(dependency.prevVersion)
    const metadataUpdateType = asString(dependency.updateType)
    const describedUpdateType = calculateUpdateType(prevVersion, description.newVersion)

    corrections.set(index, {
      dependencyName: dependency.dependencyName,
      prevVersion,
      newVersion: description.newVersion,
      metadataVersion,
      metadataUpdateType,
      // The stale type still counts where it is the larger one: it can raise
      // the result, never lower it.
      updateType: describedUpdateType === '' ? '' : moreSevereUpdateType(describedUpdateType, metadataUpdateType)
    })
  }

  const unlistedDependencies = findUnlistedDependencies(dependencies, described)

  if (corrections.size === 0) {
    return { dependencies, updateType, corrections: [], unlistedDependencies }
  }

  const correctionList = [...corrections.values()]
  const corrected = dependencies.map((dependency, index) => {
    const correction = corrections.get(index)

    return correction
      ? { ...dependency, prevVersion: correction.prevVersion, newVersion: correction.newVersion, updateType: correction.updateType }
      : dependency
  })
  // One corrected dependency of unknown size makes the whole update unknown.
  // An uncorrected one without a type is left out, as fetch-metadata leaves it out.
  const effectiveUpdateType = correctionList.some(correction => correction.updateType === '')
    ? ''
    : corrected.reduce((highest, dependency) => moreSevereUpdateType(highest, asString(dependency.updateType)), updateType)

  return { dependencies: corrected, updateType: effectiveUpdateType, corrections: correctionList, unlistedDependencies }
}

export interface ImageTagUpdate {
  image: string
  fromTag: string
  toTag: string
  updateType: string
}

// The largest step between the tags a pull request actually changes, read from
// the diff. Tags that are not version numbers say nothing and are skipped.
export function largestImageTagUpdate (changes: ImageReferenceChange[]): ImageTagUpdate | null {
  let largest: ImageTagUpdate | null = null

  for (const { from, to } of changes) {
    if (from.tag === null || to.tag === null) {
      continue
    }

    const updateType = calculateUpdateType(from.tag, to.tag)

    if (updateType !== '' && (largest === null || severity(updateType) > severity(largest.updateType))) {
      largest = { image: normalizeImageName(to.name), fromTag: from.tag, toTag: to.tag, updateType }
    }
  }

  return largest
}

function code (value: string): string {
  // Inside a code span nothing is rendered, and without a backtick of its own
  // the value cannot end the span.
  return `\`${value.replaceAll('`', '') || ' '}\``
}

const MAX_NOTES = 10

function limitNotes (notes: string[]): string[] {
  return notes.length > MAX_NOTES
    ? [...notes.slice(0, MAX_NOTES), `- Stale Dependabot metadata: ${notes.length - MAX_NOTES} more dependencies`]
    : notes
}

// Lines for the evaluation comment, one per dependency the metadata was wrong about.
export function describeCorrections (corrections: VersionCorrection[]): string[] {
  return limitNotes(corrections.map(({ dependencyName, prevVersion, newVersion, metadataVersion, metadataUpdateType }) => {
    const claimed = metadataUpdateType ? ` as ${code(metadataUpdateType)}` : ''

    return `- Stale Dependabot metadata: ${code(dependencyName)} goes from ${code(prevVersion)} to ${code(newVersion)}; the metadata still reports ${code(metadataVersion)}${claimed}`
  }))
}

export function describeUnlistedDependencies (names: string[]): string[] {
  return names.length > 0
    ? [`- Inconsistent Dependabot metadata: the commit message describes updates its metadata does not list: ${names.slice(0, MAX_NOTES).map(code).join(', ')}`]
    : []
}

export function describeImageTagUpdate ({ image, fromTag, toTag, updateType }: ImageTagUpdate): string {
  return `- Image tags: ${code(image)} goes from ${code(fromTag)} to ${code(toTag)}, a ${code(updateType)} change`
}
