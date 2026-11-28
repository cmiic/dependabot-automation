import { Readable } from 'node:stream'
import { gzipSync } from 'node:zlib'

// A tar writer just large enough to build layer fixtures: one header block per
// entry, optionally preceded by a pax or GNU long-name header.

export interface TarSpec {
  path: string
  // The raw type flag: '0' file, '1' hard link, '2' symlink, '5' directory...
  flag?: string
  mode?: number
  uid?: number
  gid?: number
  mtime?: number
  linkTarget?: string
  content?: string | Buffer
  pax?: Record<string, string | Buffer>
  // Write the path through a GNU 'L' header instead of the name field.
  gnuLongName?: boolean
  // Write the link target through a GNU 'K' header.
  gnuLongLink?: boolean
  // Write the owner as a GNU base-256 number, as tar does for ids too large
  // for seven octal digits.
  binaryUid?: boolean
  // Raw bytes for the mode field, to write one a reader must refuse.
  rawMode?: string
  // Split the path into the POSIX prefix and name fields at this index.
  prefixLength?: number
  magic?: string
  device?: [number, number]
}

const BLOCK = 512

function octal (value: number, length: number): string {
  return `${value.toString(8).padStart(length - 1, '0')}\0`
}

function header ({ name, prefix = '', flag, mode, uid, gid, size, mtime, linkTarget, magic, device, binaryUid = false, rawMode }: {
  name: string
  prefix?: string
  flag: string
  mode: number
  binaryUid?: boolean
  rawMode?: string
  uid: number
  gid: number
  size: number
  mtime: number
  linkTarget: string
  magic: string
  device?: [number, number]
}): Buffer {
  const block = Buffer.alloc(BLOCK)

  block.write(name, 0, 100, 'utf8')
  block.write(rawMode ?? octal(mode, 8), 100, 'latin1')

  if (binaryUid) {
    block.writeBigUInt64BE(BigInt(uid), 108)
    block[108] |= 0x80
  } else {
    block.write(octal(uid, 8), 108, 'latin1')
  }

  block.write(octal(gid, 8), 116, 'latin1')
  block.write(octal(size, 12), 124, 'latin1')
  block.write(octal(mtime, 12), 136, 'latin1')
  block.write(flag, 156, 'latin1')
  block.write(linkTarget, 157, 100, 'utf8')
  block.write(magic, 257, 'latin1')

  if (device) {
    block.write(octal(device[0], 8), 329, 'latin1')
    block.write(octal(device[1], 8), 337, 'latin1')
  }

  block.write(prefix, 345, 155, 'utf8')
  block.fill(0x20, 148, 156)
  block.write(`${block.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148, 'latin1')

  return block
}

function padded (content: Buffer): Buffer {
  return Buffer.concat([content, Buffer.alloc((BLOCK - (content.length % BLOCK)) % BLOCK)])
}

function paxRecord (key: string, value: string | Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(` ${key}=`), Buffer.from(value), Buffer.from('\n')])
  // The length counts its own digits.
  let length = body.length + 1

  while (String(length).length + body.length !== length) {
    length = String(length).length + body.length
  }

  return Buffer.concat([Buffer.from(String(length)), body])
}

export function tarEntry (spec: TarSpec): Buffer {
  const content = Buffer.from(spec.content ?? '')
  const flag = spec.flag ?? '0'
  const common = {
    mode: spec.mode ?? (flag === '5' ? 0o755 : 0o644),
    uid: spec.uid ?? 0,
    gid: spec.gid ?? 0,
    mtime: spec.mtime ?? 1_700_000_000,
    magic: spec.magic ?? 'ustar\x0000'
  }
  const blocks: Buffer[] = []

  if (spec.pax) {
    const records = Buffer.concat(Object.entries(spec.pax).map(([key, value]) => paxRecord(key, value)))

    blocks.push(header({ ...common, name: 'PaxHeader', flag: 'x', size: records.length, linkTarget: '' }), padded(records))
  }

  if (spec.gnuLongName) {
    const name = Buffer.from(`${spec.path}\0`)

    blocks.push(header({ ...common, name: '././@LongLink', flag: 'L', size: name.length, linkTarget: '' }), padded(name))
  }

  if (spec.gnuLongLink) {
    const target = Buffer.from(`${spec.linkTarget ?? ''}\0`)

    blocks.push(header({ ...common, name: '././@LongLink', flag: 'K', size: target.length, linkTarget: '' }), padded(target))
  }

  const split = spec.prefixLength ?? 0
  const nameStart = split === 0 ? 0 : split + 1

  blocks.push(
    header({
      ...common,
      name: spec.gnuLongName ? 'truncated' : spec.path.slice(nameStart),
      prefix: spec.path.slice(0, split),
      flag,
      size: content.length,
      linkTarget: spec.gnuLongLink ? 'truncated' : spec.linkTarget ?? '',
      device: spec.device,
      binaryUid: spec.binaryUid,
      rawMode: spec.rawMode
    }),
    padded(content)
  )

  return Buffer.concat(blocks)
}

export function tarArchive (specs: TarSpec[]): Buffer {
  return Buffer.concat([...specs.map(spec => tarEntry(spec)), Buffer.alloc(2 * BLOCK)])
}

export function gzipLayer (specs: TarSpec[]): Buffer {
  return gzipSync(tarArchive(specs))
}

function* pieces (data: Uint8Array, size: number): Generator<Uint8Array> {
  for (let offset = 0; offset < data.length; offset += size) {
    yield data.subarray(offset, offset + size)
  }
}

// Splits a buffer the way a network stream arrives: in pieces that respect no
// block boundary, handed over one at a time.
export function inChunks (data: Uint8Array, size = 700): AsyncIterable<Uint8Array> {
  return Readable.from(pieces(data, size))
}
