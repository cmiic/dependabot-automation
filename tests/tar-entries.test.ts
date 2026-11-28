import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'

import type { TarEntry } from '../src/lib/tar-entries.ts'
import type { TarSpec } from './helpers/tar.ts'

import { TarError, readGzipLayerEntries, readTarEntries } from '../src/lib/tar-entries.ts'
import { gzipLayer, inChunks, tarArchive, tarEntry } from './helpers/tar.ts'

async function read (archive: Buffer, limits = {}): Promise<TarEntry[]> {
  const entries: TarEntry[] = []

  for await (const entry of readTarEntries(inChunks(archive), limits)) {
    entries.push(entry)
  }

  return entries
}

function sha256 (content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

// A GNU long-name header on its own, as the first half of a named entry.
function tarLongName (): TarSpec {
  return { path: '././@LongLink', flag: 'L', content: 'var/log/x\0' }
}

const LAYER: TarSpec[] = [
  { path: 'usr/', flag: '5' },
  { path: 'usr/local/bin/node', mode: 0o755, content: 'binary' },
  { path: 'usr/local/bin/nodejs', flag: '2', mode: 0o777, linkTarget: 'node' },
  { path: 'usr/local/bin/node-hard', flag: '1', linkTarget: 'usr/local/bin/node' },
  { path: 'etc/.wh.motd' },
  { path: 'dev/null', flag: '3', mode: 0o666, device: [1, 3] },
  { path: 'run/pipe', flag: '6' }
]

test('readTarEntries reports every entry type with its owner, mode and content hash', async () => {
  assert.deepEqual(await read(tarArchive(LAYER)), [
    { path: 'usr/', type: 'directory', mode: 0o755, uid: 0, gid: 0, linkTarget: '', device: '', size: 0, sha256: '', xattrs: {} },
    { path: 'usr/local/bin/node', type: 'file', mode: 0o755, uid: 0, gid: 0, linkTarget: '', device: '', size: 6, sha256: sha256('binary'), xattrs: {} },
    { path: 'usr/local/bin/nodejs', type: 'symlink', mode: 0o777, uid: 0, gid: 0, linkTarget: 'node', device: '', size: 0, sha256: '', xattrs: {} },
    { path: 'usr/local/bin/node-hard', type: 'hardlink', mode: 0o644, uid: 0, gid: 0, linkTarget: 'usr/local/bin/node', device: '', size: 0, sha256: '', xattrs: {} },
    { path: 'etc/.wh.motd', type: 'file', mode: 0o644, uid: 0, gid: 0, linkTarget: '', device: '', size: 0, sha256: sha256(''), xattrs: {} },
    { path: 'dev/null', type: 'char-device', mode: 0o666, uid: 0, gid: 0, linkTarget: '', device: '1:3', size: 0, sha256: '', xattrs: {} },
    { path: 'run/pipe', type: 'fifo', mode: 0o644, uid: 0, gid: 0, linkTarget: '', device: '', size: 0, sha256: '', xattrs: {} }
  ])
})

test('readTarEntries ignores modification times and keeps everything else', async () => {
  const earlier = await read(tarArchive(LAYER.map(spec => ({ ...spec, mtime: 1_000 }))))
  const later = await read(tarArchive(LAYER.map(spec => ({ ...spec, mtime: 2_000 }))))

  assert.deepEqual(earlier, later)

  const reowned = await read(tarArchive([{ path: 'app', content: 'x', uid: 1000, gid: 1000, mode: 0o4755 }]))
  assert.deepEqual([reowned[0].uid, reowned[0].gid, reowned[0].mode], [1000, 1000, 0o4755])
})

test('readTarEntries reads content that spans many blocks and stream chunks', async () => {
  const content = 'x'.repeat(10_000)
  const entries = await read(tarArchive([{ path: 'big', content }, { path: 'after', content: 'y' }]))

  assert.deepEqual(entries.map(entry => [entry.path, entry.size, entry.sha256]), [
    ['big', 10_000, sha256(content)],
    ['after', 1, sha256('y')]
  ])
})

test('readTarEntries keeps the content of the files it is asked to', async () => {
  const large = 'x'.repeat(1024 * 1024 + 1)
  const archive = tarArchive([{ path: 'etc/shadow', content: 'root:*:20761::::::\n' }, { path: 'etc/passwd', content: 'root:x:0:0\n' }, { path: 'etc/large', content: large }])
  const entries: TarEntry[] = []

  for await (const entry of readTarEntries(inChunks(archive, 7), {}, path => path !== 'etc/passwd')) {
    entries.push(entry)
  }

  assert.equal(entries[0].content?.toString(), 'root:*:20761::::::\n')
  assert.equal(entries[0].sha256, sha256('root:*:20761::::::\n'))
  // Not asked for, and too large to keep: the hash is all there is.
  assert.equal('content' in entries[1], false)
  assert.equal('content' in entries[2], false)
  assert.equal(entries[2].sha256, sha256(large))
  assert.equal((await readGzipLayerEntries(inChunks(gzipLayer([{ path: 'a', content: 'kept' }])), {}, () => true))[0].content?.toString(), 'kept')
})

test('readTarEntries applies pax records to the next entry only', async () => {
  const longPath = `${'deep/'.repeat(40)}file`
  const capability = Buffer.from([1, 0, 0, 2, 0, 4])
  const entries = await read(tarArchive([
    {
      path: 'short',
      content: 'data',
      pax: { 'path': longPath, 'uid': '70000', 'gid': '70001', 'SCHILY.xattr.security.capability': capability, 'mtime': '1.5' }
    },
    { path: 'link', flag: '2', pax: { linkpath: '../target' } },
    { path: 'plain', content: 'p' }
  ]))

  assert.equal(entries[0].path, longPath)
  assert.deepEqual([entries[0].uid, entries[0].gid], [70000, 70001])
  assert.deepEqual(entries[0].xattrs, { 'SCHILY.xattr.security.capability': capability.toString('hex') })
  assert.equal(entries[1].linkTarget, '../target')
  assert.deepEqual([entries[2].path, entries[2].uid, entries[2].xattrs], ['plain', 0, {}])
})

test('readTarEntries reads GNU long names and the POSIX prefix field', async () => {
  const longPath = `${'nested/'.repeat(30)}file.txt`
  const entries = await read(tarArchive([
    { path: longPath, gnuLongName: true, content: 'a' },
    { path: 'usr/share/doc/readme', prefixLength: 'usr/share'.length, content: 'b' },
    // GNU keeps timestamps where POSIX keeps a prefix; they are not a path.
    { path: 'usr/share/doc/readme', prefixLength: 'usr/share'.length, magic: 'ustar  \0', content: 'c' }
  ]))

  assert.deepEqual(entries.map(entry => entry.path), [longPath, 'usr/share/doc/readme', 'doc/readme'])
})

test('readTarEntries reads GNU long link targets, binary numbers and skips global headers', async () => {
  const target = `${'../'.repeat(40)}target`
  const entries = await read(tarArchive([
    { path: 'pax_global_header', flag: 'g', content: '52 comment=0123456789012345678901234567890123456789\n' },
    { path: 'link', flag: '2', linkTarget: target, gnuLongLink: true },
    { path: 'owned', content: 'x', uid: 3_000_000_000, binaryUid: true },
    // Names that are not valid UTF-8 stay distinct instead of collapsing into
    // the same replacement character.
    { path: 'caf\u00e9', content: 'utf8' }
  ]))

  assert.deepEqual(entries.map(entry => entry.path), ['link', 'owned', 'caf\u00e9'])
  assert.equal(entries[0].linkTarget, target)
  assert.equal(entries[1].uid, 3_000_000_000)

  const latin1 = tarArchive([{ path: 'caf_', content: 'latin1' }])
  latin1[3] = 0xe9
  latin1.fill(0x20, 148, 156)
  latin1.write(`${latin1.subarray(0, 512).reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0')}\0 `, 148, 'latin1')
  assert.deepEqual((await read(latin1)).map(entry => entry.path), ['caf\udce9'])
})

test('readTarEntries keeps names apart that differ only in bytes a decoder would drop or rewrite', async () => {
  const entries = await read(tarArchive([
    { path: '\ufeffentrypoint.sh', content: 'a' },
    { path: 'entrypoint.sh', content: 'a' },
    // The text a lossy reader would print for the byte 0xe9, as a name.
    { path: 'caf\\xe9', content: 'a' }
  ]))

  assert.deepEqual(entries.map(entry => entry.path), ['\ufeffentrypoint.sh', 'entrypoint.sh', 'caf\\xe9'])
  assert.equal(entries[0].path.length, 'entrypoint.sh'.length + 1)
})

test('readTarEntries keeps attribute names apart that are not UTF-8', async () => {
  const attribute = (last: number): TarSpec => {
    const body = Buffer.concat([Buffer.from(' SCHILY.xattr.user.review'), Buffer.from([last]), Buffer.from('=v\n')])

    return { path: 'x', flag: 'x', content: Buffer.concat([Buffer.from(String(body.length + 2)), body]) }
  }
  const [first] = await read(tarArchive([attribute(0xfe), { path: 'a' }]))
  const [second] = await read(tarArchive([attribute(0xff), { path: 'a' }]))

  assert.equal(Object.keys(first.xattrs).length, 1)
  assert.notDeepEqual(Object.keys(first.xattrs), Object.keys(second.xattrs))
})

test('readTarEntries refuses an entry that tar readers would extract differently', async () => {
  const pax = { path: 'x', flag: 'x', content: '12 uid=1000\n' }

  // A sparse file: the records move the name and the content.
  await assert.rejects(read(tarArchive([{ path: 'var/log/x', content: 'data', pax: { 'GNU.sparse.name': 'usr/bin/tool' } }])), /unsupported sparse file entry/)
  // Two pax headers: one reader merges them, another keeps the last.
  await assert.rejects(read(tarArchive([pax, { path: 'usr/bin/tool', pax: { path: 'var/log/x' } }])), /more than one pax header/)
  // A GNU long name and a pax path: which one wins depends on the reader.
  await assert.rejects(read(tarArchive([{ path: 'usr/bin/tool', gnuLongName: true, pax: { path: 'var/log/x' } }])), /named by more than one extended header/)
  await assert.rejects(read(tarArchive([{ path: 'link', flag: '2', linkTarget: 'a', gnuLongLink: true, pax: { linkpath: 'b' } }])), /named by more than one extended header/)
  // A global header after an extended one: one reader then forgets the latter.
  await assert.rejects(read(tarArchive([pax, { path: 'pax_global_header', flag: 'g', content: '9 a=b\n' }, { path: 'usr/bin/tool' }])), /global header between an entry and its extended header/)
  await assert.rejects(read(tarArchive([tarLongName(), { path: 'pax_global_header', flag: 'g', content: '9 a=b\n' }, { path: 'usr/bin/tool' }])), /global header between an entry and its extended header/)
  // A global record that names or owns the entries after it: some readers
  // apply it, others do not.
  await assert.rejects(read(tarArchive([{ path: 'pax_global_header', flag: 'g', content: '18 path=var/log/x\n' }, { path: 'usr/bin/tool' }])), /global header that changes the entries after it/)
  await assert.rejects(read(tarArchive([{ path: 'pax_global_header', flag: 'g', content: '12 uid=1000\n' }, { path: 'usr/bin/tool' }])), /global header that changes the entries after it/)
})

test('readTarEntries stops at the end-of-archive marker and reads the source to its end', async () => {
  const trailing = Buffer.concat([tarArchive([{ path: 'a', content: '1' }]), tarEntry({ path: 'ignored', content: '2' })])
  let pulled = 0

  async function* source (): AsyncGenerator<Uint8Array> {
    for await (const chunk of inChunks(trailing)) {
      pulled += chunk.length
      yield chunk
    }
  }

  const entries: TarEntry[] = []
  for await (const entry of readTarEntries(source())) {
    entries.push(entry)
  }

  assert.deepEqual(entries.map(entry => entry.path), ['a'])
  assert.equal(pulled, trailing.length)
})

test('readTarEntries rejects archives it cannot read in full', async () => {
  const archive = tarArchive([{ path: 'a', content: 'x'.repeat(2_000) }])
  const corrupted = Buffer.from(archive)
  corrupted[0] ^= 0xff

  await assert.rejects(read(archive.subarray(0, 1_000)), /truncated archive/)
  await assert.rejects(read(corrupted), /header checksum mismatch/)
  await assert.rejects(read(tarArchive([{ path: 'sparse', flag: 'S' }])), /unsupported entry type "S"/)
  await assert.rejects(read(tarArchive([{ path: 'dir/', flag: '5', content: 'data' }])), /directory entry with content/)
  await assert.rejects(read(tarArchive([{ path: 'a', pax: { size: 'many' } }])), /invalid pax size/)
  await assert.rejects(read(tarArchive([{ path: 'a', rawMode: '0009644\0' }])), /invalid number field/)
  await assert.rejects(read(tarArchive([{ path: 'x', flag: 'x', content: '9 a=b\n' }])), /invalid pax record/)
  await assert.rejects(read(tarArchive([{ path: 'x', flag: 'x', content: '7 nokey\n' }])), /invalid pax record/)
  await assert.rejects(read(tarArchive([{ path: 'x', flag: 'x', content: 'x'.repeat(1024 * 1024 + 1) }])), /extended header exceeds the size limit/)
  await assert.rejects(read(archive, { maxUncompressedBytes: 1_000 }), /uncompressed size limit/)
  await assert.rejects(read(tarArchive(LAYER), { maxEntries: 3 }), /entry limit/)
  await assert.rejects(read(archive.subarray(0, 1_000)), TarError)
})

test('readGzipLayerEntries reads a compressed layer', async () => {
  const entries = await readGzipLayerEntries(inChunks(gzipLayer(LAYER)))

  assert.deepEqual(entries.map(entry => entry.path), LAYER.map(spec => spec.path))
})

test('readGzipLayerEntries closes its source when it refuses the archive', async () => {
  const layer = gzipLayer([{ path: 'sparse', flag: 'S' }, { path: 'later', content: 'x'.repeat(200_000) }])
  let closed = false

  async function* download (): AsyncGenerator<Uint8Array> {
    try {
      yield* inChunks(layer, 16)
    } finally {
      closed = true
    }
  }

  await assert.rejects(readGzipLayerEntries(download()), /unsupported entry type/)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(closed, true)
})

test('readGzipLayerEntries fails when the source fails after its last chunk', async () => {
  const layer = gzipLayer(LAYER)

  // What a registry stream does when the bytes it served do not match the
  // digest they were asked for by.
  async function* unverified (): AsyncGenerator<Uint8Array> {
    yield* inChunks(layer)
    throw new Error('content does not match the digest')
  }

  await assert.rejects(readGzipLayerEntries(unverified()), /content does not match the digest/)
  await assert.rejects(readGzipLayerEntries(inChunks(layer.subarray(0, layer.length - 20))), /unexpected end of file/)
  await assert.rejects(readGzipLayerEntries(inChunks(Buffer.from('not gzip at all'))), /incorrect header check/)
})
