import { createHash } from 'node:crypto'
import { Readable, pipeline } from 'node:stream'
import { createGunzip } from 'node:zlib'

// What an image layer says about one path, without its modification time: two
// builds of the same Dockerfile write the same files at different moments.
export interface TarEntry {
  path: string
  type: TarEntryType
  mode: number
  uid: number
  gid: number
  linkTarget: string
  // `major:minor` for a character or block device, empty otherwise.
  device: string
  size: number
  // SHA-256 of the content of a regular file, empty for every other type.
  sha256: string
  // Extended attributes (file capabilities live here), value hex-encoded.
  xattrs: Record<string, string>
  // The content of a regular file the caller asked to keep; absent otherwise.
  content?: Buffer
}

// Says for which paths the content is kept beside its hash. Only small files
// are: one that is larger than a path may be comes back without it.
export type KeepContent = (path: string) => boolean

export type TarEntryType = 'file' | 'hardlink' | 'symlink' | 'char-device' | 'block-device' | 'directory' | 'fifo'

export interface TarLimits {
  maxUncompressedBytes: number
  maxEntries: number
}

export class TarError extends Error {}

const BLOCK = 512
// A path or a set of extended attributes; far more than any real layer needs,
// and small enough that a hostile header cannot exhaust memory.
const MAX_METADATA_BYTES = 1024 * 1024
const DEFAULT_LIMITS: TarLimits = {
  maxUncompressedBytes: 8 * 1024 * 1024 * 1024,
  maxEntries: 1_000_000
}
const XATTR_PREFIXES = ['SCHILY.xattr.', 'LIBARCHIVE.xattr.']
// Global pax records that change nothing this reader reports about an entry.
const INERT_GLOBAL_RECORDS = new Set(['comment', 'mtime', 'atime', 'ctime'])
const ENTRY_TYPES: Record<string, TarEntryType> = {
  '0': 'file',
  '\0': 'file',
  '7': 'file',
  '1': 'hardlink',
  '2': 'symlink',
  '3': 'char-device',
  '4': 'block-device',
  '5': 'directory',
  '6': 'fifo'
}

class ByteReader {
  private readonly iterator: AsyncIterator<Uint8Array>
  private readonly maxBytes: number
  private chunk: Uint8Array = new Uint8Array(0)
  private offset = 0
  private consumed = 0

  constructor (source: AsyncIterable<Uint8Array>, maxBytes: number) {
    this.iterator = source[Symbol.asyncIterator]()
    this.maxBytes = maxBytes
  }

  private async fill (): Promise<boolean> {
    while (this.offset >= this.chunk.length) {
      const next = await this.iterator.next()

      if (next.done) {
        return false
      }

      this.chunk = next.value
      this.offset = 0
    }

    return true
  }

  private count (bytes: number): void {
    this.consumed += bytes

    if (this.consumed > this.maxBytes) {
      throw new TarError('archive exceeds the uncompressed size limit')
    }
  }

  async consume (length: number, sink?: (piece: Uint8Array) => void): Promise<void> {
    let remaining = length

    while (remaining > 0) {
      if (!(await this.fill())) {
        throw new TarError('truncated archive')
      }

      const take = Math.min(remaining, this.chunk.length - this.offset)
      sink?.(this.chunk.subarray(this.offset, this.offset + take))
      this.offset += take
      remaining -= take
      this.count(take)
    }
  }

  async read (length: number): Promise<Buffer> {
    const buffer = Buffer.alloc(length)
    let filled = 0

    await this.consume(length, (piece) => {
      buffer.set(piece, filled)
      filled += piece.length
    })

    return buffer
  }

  // Null at a clean end of input, where a header would start.
  async readBlock (): Promise<Buffer | null> {
    return (await this.fill()) ? this.read(BLOCK) : null
  }

  // Reads to the end without keeping anything. The source verifies its digest
  // as its last step, so stopping at the end-of-archive marker would skip that.
  async drain (): Promise<void> {
    while (await this.fill()) {
      this.count(this.chunk.length - this.offset)
      this.offset = this.chunk.length
    }
  }
}

function fieldBytes (block: Buffer, start: number, length: number): Buffer {
  const field = block.subarray(start, start + length)
  const end = field.indexOf(0)

  return end === -1 ? field : field.subarray(0, end)
}

// A byte order mark is part of a file name, not a hint about its encoding.
const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

// Lossless for any byte sequence: two different names never decode to the same
// string. A name that is not UTF-8 keeps each of its bytes above ASCII as a
// lone surrogate, which no UTF-8 name decodes to.
function decodeText (bytes: Uint8Array): string {
  try {
    return UTF8.decode(bytes)
  } catch {
    return Array.from(bytes, byte => String.fromCodePoint(byte < 0x80 ? byte : 0xdc00 + byte)).join('')
  }
}

function parseNumber (block: Buffer, start: number, length: number): number {
  const field = block.subarray(start, start + length)

  // GNU base-256: the high bit marks a big-endian binary number.
  if ((field[0] & 0x80) !== 0) {
    let value = BigInt(field[0] & 0x7f)

    for (const byte of field.subarray(1)) {
      value = (value << 8n) | BigInt(byte)
    }

    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new TarError('number out of range')
    }

    return Number(value)
  }

  const text = fieldBytes(block, start, length).toString('latin1').trim()

  if (text === '') {
    return 0
  }

  if (!/^[0-7]+$/.test(text)) {
    throw new TarError(`invalid number field: ${JSON.stringify(text)}`)
  }

  return Number.parseInt(text, 8)
}

function verifyChecksum (block: Buffer): void {
  let sum = 0

  for (const [index, byte] of block.entries()) {
    sum += index >= 148 && index < 156 ? 0x20 : byte
  }

  if (sum !== parseNumber(block, 148, 8)) {
    throw new TarError('header checksum mismatch')
  }
}

function parsePaxRecords (data: Buffer): Map<string, Buffer> {
  const records = new Map<string, Buffer>()
  let position = 0

  while (position < data.length) {
    const space = data.indexOf(0x20, position)
    const length = space === -1 ? Number.NaN : Number(data.subarray(position, space).toString('latin1'))

    if (!Number.isInteger(length) || length <= space - position + 1 || position + length > data.length || data[position + length - 1] !== 0x0a) {
      throw new TarError('invalid pax record')
    }

    const record = data.subarray(space + 1, position + length - 1)
    const equals = record.indexOf(0x3d)

    if (equals === -1) {
      throw new TarError('invalid pax record')
    }

    records.set(decodeText(record.subarray(0, equals)), record.subarray(equals + 1))
    position += length
  }

  return records
}

function paxInteger (value: Buffer, name: string): number {
  const text = value.toString('latin1')
  const parsed = /^\d+$/.test(text) ? Number(text) : Number.NaN

  if (!Number.isSafeInteger(parsed)) {
    throw new TarError(`invalid pax ${name}: ${JSON.stringify(text)}`)
  }

  return parsed
}

interface Overrides {
  path?: string
  linkTarget?: string
  size?: number
  uid?: number
  gid?: number
  xattrs: Record<string, string>
  // Whether a pax header has been read for the entry that comes next.
  extended: boolean
}

function noOverrides (): Overrides {
  return { xattrs: {}, extended: false }
}

function isPending (overrides: Overrides): boolean {
  return overrides.extended || overrides.path !== undefined || overrides.linkTarget !== undefined
}

// Tar readers disagree about which of two headers that name the same entry
// wins. What one of them would extract under another name is not compared
// under this one, so such an entry is refused.
function nameOnce (overrides: Overrides, field: 'path' | 'linkTarget', value: string): void {
  if (overrides[field] !== undefined) {
    throw new TarError('entry is named by more than one extended header')
  }

  overrides[field] = value
}

function applyPaxRecords (overrides: Overrides, records: Map<string, Buffer>): void {
  if (overrides.extended) {
    throw new TarError('entry has more than one pax header')
  }

  overrides.extended = true

  for (const [key, value] of records) {
    if (key.startsWith('GNU.sparse.')) {
      // These change the name and the content a reader extracts.
      throw new TarError('unsupported sparse file entry')
    }

    if (key === 'path') {
      nameOnce(overrides, 'path', decodeText(value))
    } else if (key === 'linkpath') {
      nameOnce(overrides, 'linkTarget', decodeText(value))
    } else if (key === 'size') {
      overrides.size = paxInteger(value, key)
    } else if (key === 'uid') {
      overrides.uid = paxInteger(value, key)
    } else if (key === 'gid') {
      overrides.gid = paxInteger(value, key)
    } else if (XATTR_PREFIXES.some(prefix => key.startsWith(prefix))) {
      overrides.xattrs[key] = value.toString('hex')
    }
  }
}

function padding (size: number): number {
  return (BLOCK - (size % BLOCK)) % BLOCK
}

async function readMetadata (reader: ByteReader, size: number): Promise<Buffer> {
  if (size > MAX_METADATA_BYTES) {
    throw new TarError('extended header exceeds the size limit')
  }

  const data = await reader.read(size)
  await reader.consume(padding(size))

  return data
}

function trimAtNul (data: Buffer): Buffer {
  const end = data.indexOf(0)

  return end === -1 ? data : data.subarray(0, end)
}

function headerPath (block: Buffer): string {
  const name = decodeText(fieldBytes(block, 0, 100))
  // Only the POSIX format keeps a path prefix there; GNU reuses those bytes.
  const posix = block.subarray(257, 263).toString('latin1') === 'ustar\0'
  const prefix = posix ? decodeText(fieldBytes(block, 345, 155)) : ''

  return prefix === '' ? name : `${prefix}/${name}`
}

// A global record such as a path or an owner applies to every entry after it
// for some readers and to none for others.
function refuseGlobalRecords (records: Map<string, Buffer>): void {
  for (const key of records.keys()) {
    if (!INERT_GLOBAL_RECORDS.has(key)) {
      throw new TarError('global header that changes the entries after it')
    }
  }
}

// Reads a header that describes the entry after it instead of being one.
// False when the header is an entry of its own.
async function readExtension (reader: ByteReader, flag: string, size: number, overrides: Overrides): Promise<boolean> {
  if (flag === 'x') {
    applyPaxRecords(overrides, parsePaxRecords(await readMetadata(reader, size)))

    return true
  }

  if (flag === 'g') {
    // Readers disagree about whether a global header discards the extended
    // headers read before it.
    if (isPending(overrides)) {
      throw new TarError('global header between an entry and its extended header')
    }

    refuseGlobalRecords(parsePaxRecords(await readMetadata(reader, size)))

    return true
  }

  if (flag === 'L' || flag === 'K') {
    nameOnce(overrides, flag === 'L' ? 'path' : 'linkTarget', decodeText(trimAtNul(await readMetadata(reader, size))))

    return true
  }

  return false
}

function deviceNumbers (block: Buffer, type: TarEntryType): string {
  return type === 'char-device' || type === 'block-device'
    ? `${parseNumber(block, 329, 8)}:${parseNumber(block, 337, 8)}`
    : ''
}

// Reads the content that follows the header of a regular file and returns its
// SHA-256, with the content itself when it is to be kept. Nothing follows the
// header of any other type.
async function readContent (reader: ByteReader, type: TarEntryType, size: number, keep: boolean): Promise<{ sha256: string, content?: Buffer }> {
  if (type !== 'file') {
    if (size !== 0) {
      throw new TarError(`${type} entry with content`)
    }

    return { sha256: '' }
  }

  const hash = createHash('sha256')
  const kept: Uint8Array[] | null = keep && size <= MAX_METADATA_BYTES ? [] : null

  await reader.consume(size, (piece) => {
    hash.update(piece)
    kept?.push(Uint8Array.from(piece))
  })
  await reader.consume(padding(size))

  return kept === null ? { sha256: hash.digest('hex') } : { sha256: hash.digest('hex'), content: Buffer.concat(kept) }
}

async function readEntry (reader: ByteReader, block: Buffer, type: TarEntryType, overrides: Overrides, keep: KeepContent): Promise<TarEntry> {
  const size = overrides.size ?? parseNumber(block, 124, 12)
  const path = overrides.path ?? headerPath(block)

  return {
    ...await readContent(reader, type, size, keep(path)),
    path,
    type,
    mode: parseNumber(block, 100, 8) & 0o7777,
    uid: overrides.uid ?? parseNumber(block, 108, 8),
    gid: overrides.gid ?? parseNumber(block, 116, 8),
    linkTarget: overrides.linkTarget ?? decodeText(fieldBytes(block, 157, 100)),
    device: deviceNumbers(block, type),
    size: type === 'file' ? size : 0,
    xattrs: overrides.xattrs
  }
}

export async function* readTarEntries (source: AsyncIterable<Uint8Array>, limits: Partial<TarLimits> = {}, keep: KeepContent = () => false): AsyncGenerator<TarEntry> {
  const { maxUncompressedBytes, maxEntries } = { ...DEFAULT_LIMITS, ...limits }
  const reader = new ByteReader(source, maxUncompressedBytes)
  let overrides = noOverrides()
  let entries = 0

  for (;;) {
    const block = await reader.readBlock()

    // The archive ends at a block of zeros, or where the input does.
    if (block === null || block.every(byte => byte === 0)) {
      await reader.drain()

      return
    }

    verifyChecksum(block)

    const flag = String.fromCodePoint(block[156])

    if (await readExtension(reader, flag, parseNumber(block, 124, 12), overrides)) {
      continue
    }

    const type = ENTRY_TYPES[flag]

    if (type === undefined) {
      throw new TarError(`unsupported entry type ${JSON.stringify(flag)}`)
    }

    entries += 1

    if (entries > maxEntries) {
      throw new TarError('archive exceeds the entry limit')
    }

    yield await readEntry(reader, block, type, overrides, keep)

    overrides = noOverrides()
  }
}

// Reads a gzip-compressed layer to its end. An error from the source -- a
// digest that does not match, a size limit -- surfaces here as a rejection.
export async function readGzipLayerEntries (source: AsyncIterable<Uint8Array>, limits: Partial<TarLimits> = {}, keep: KeepContent = () => false): Promise<TarEntry[]> {
  const input = Readable.from(source)
  const gunzip = createGunzip()
  const entries: TarEntry[] = []

  // pipeline forwards a failure of the source into the gunzip stream; the loop
  // below is what reports it.
  pipeline(input, gunzip, () => {})

  try {
    for await (const entry of readTarEntries(gunzip, limits, keep)) {
      entries.push(entry)
    }
  } finally {
    // An archive this refuses is not read to its end; the download behind it
    // must not stay open for the rest of the run.
    input.destroy()
    gunzip.destroy()
  }

  return entries
}
