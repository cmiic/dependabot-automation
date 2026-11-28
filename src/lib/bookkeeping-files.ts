// Two files a package manager rewrites on every rebuild say more than a log
// does: one holds password hashes, the other tells the loader which file to
// load for a library. Each may differ only in the one place a rebuild changes.

const SHADOW_LAST_CHANGE = 2
const DAYS = /^\d*$/

// `etc/shadow` has a line per account, and in it the day the password was last
// changed: the day the image was built. Everything else -- the accounts, their
// order, the password hashes, the expiry rules -- has to stay as it was.
export function sameShadowAccounts (before: Buffer, after: Buffer): boolean {
  const oldLines = before.toString('latin1').split('\n')
  const newLines = after.toString('latin1').split('\n')

  return oldLines.length === newLines.length && oldLines.every((line, index) => {
    const oldFields = line.split(':')
    const newFields = newLines[index].split(':')

    return oldFields.length === newFields.length && oldFields.every((field, position) =>
      field === newFields[position]
      || (position === SHADOW_LAST_CHANGE && DAYS.test(field) && DAYS.test(newFields[position])))
  })
}

const CACHE_MAGIC = Buffer.from('glibc-ld.so.cache1.1', 'latin1')
const CACHE_HEADER_BYTES = 48
const EXTENSION_OFFSET_FIELD = 32
const EXTENSION_MAGIC = 0xeaa42174
const SECTION_BYTES = 16
const MAX_SECTIONS = 16
const GENERATOR_TAG = 0

interface Generator {
  // Where the text starts; it runs to the end of the file.
  start: number
  // Where the directory records how long the text is.
  sizeField: number
}

function locateGeneratorWith (cache: Buffer, read: (offset: number) => number): Generator | null {
  const directory = read(EXTENSION_OFFSET_FIELD)

  if (directory < CACHE_HEADER_BYTES || directory + 8 > cache.length || read(directory) !== EXTENSION_MAGIC) {
    return null
  }

  const count = read(directory + 4)
  const end = directory + 8 + count * SECTION_BYTES

  if (count > MAX_SECTIONS || end > cache.length) {
    return null
  }

  const generators: Generator[] = []

  for (let section = directory + 8; section < end; section += SECTION_BYTES) {
    if (read(section) === GENERATOR_TAG && read(section + 8) >= end && read(section + 8) + read(section + 12) === cache.length) {
      generators.push({ start: read(section + 8), sizeField: section + 12 })
    }
  }

  return generators.length === 1 ? generators[0] : null
}

// The cache is written in the byte order of the platform it is for.
function locateGenerator (cache: Buffer): Generator | null {
  if (cache.length < CACHE_HEADER_BYTES || !cache.subarray(0, CACHE_MAGIC.length).equals(CACHE_MAGIC)) {
    return null
  }

  return locateGeneratorWith(cache, offset => cache.readUInt32LE(offset))
    ?? locateGeneratorWith(cache, offset => cache.readUInt32BE(offset))
}

function withoutGenerator (cache: Buffer, generator: Generator): Buffer {
  const copy = Buffer.from(cache.subarray(0, generator.start))

  copy.fill(0, generator.sizeField, generator.sizeField + 4)

  return copy
}

// `etc/ld.so.cache` ends with a line naming the glibc that wrote it, which
// changes with every glibc update. The loader does not read that line. What it
// does read -- which file stands for which library -- has to be the same,
// byte for byte. A cache in any other layout is not explained here, and then
// only an identical one passes.
export function sameLibraryCache (before: Buffer, after: Buffer): boolean {
  const oldGenerator = locateGenerator(before)
  const newGenerator = locateGenerator(after)

  return oldGenerator !== null
    && newGenerator !== null
    && oldGenerator.start === newGenerator.start
    && oldGenerator.sizeField === newGenerator.sizeField
    && withoutGenerator(before, oldGenerator).equals(withoutGenerator(after, newGenerator))
}
