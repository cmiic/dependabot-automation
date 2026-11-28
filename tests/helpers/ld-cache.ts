// Writes `etc/ld.so.cache` the way glibc's ldconfig lays it out: a header, an
// entry per library, the strings the entries point at, a directory of
// extensions and, last, the line naming the glibc that wrote the file.

export interface CacheSpec {
  generator: string
  libraries?: Record<string, string>
  bigEndian?: boolean
  // Leave the extension directory out, as glibc before 2.33 did.
  withoutExtensions?: boolean
  // Bytes after the generator line, where a real cache ends.
  trailing?: string
}

const HEADER_BYTES = 48
const ENTRY_BYTES = 24

export function libraryCache ({ generator, libraries = { 'libssl.so.3': '/usr/lib/x86_64-linux-gnu/libssl.so.3' }, bigEndian = false, withoutExtensions = false, trailing = '' }: CacheSpec): Buffer {
  const names = Object.entries(libraries)
  const strings = Buffer.from(names.map(([name, path]) => `${name}\0${path}\0`).join(''), 'latin1')
  const directory = HEADER_BYTES + names.length * ENTRY_BYTES + strings.length
  const text = Buffer.from(generator + trailing, 'latin1')
  const cache = Buffer.alloc(directory + (withoutExtensions ? 0 : 24 + text.length))
  const write = (value: number, offset: number): void => {
    if (bigEndian) {
      cache.writeUInt32BE(value, offset)
    } else {
      cache.writeUInt32LE(value, offset)
    }
  }
  let string = HEADER_BYTES + names.length * ENTRY_BYTES

  cache.write('glibc-ld.so.cache1.1', 0, 'latin1')
  write(names.length, 20)
  write(strings.length, 24)
  strings.copy(cache, string)

  for (const [index, [name, path]] of names.entries()) {
    const entry = HEADER_BYTES + index * ENTRY_BYTES

    write(3, entry)
    write(string, entry + 4)
    write(string + name.length + 1, entry + 8)
    string += name.length + path.length + 2
  }

  if (!withoutExtensions) {
    write(directory, 32)
    write(0xeaa42174, directory)
    write(1, directory + 4)
    write(0, directory + 8)
    write(directory + 24, directory + 16)
    write(generator.length, directory + 20)
    text.copy(cache, directory + 24)
  }

  return cache
}
