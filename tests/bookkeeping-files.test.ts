import assert from 'node:assert/strict'
import test from 'node:test'

import { sameLibraryCache, sameShadowAccounts } from '../src/lib/bookkeeping-files.ts'
import { libraryCache } from './helpers/ld-cache.ts'

const SHADOW = 'root:*:20761:0:99999:7:::\ndaemon:*:20761:0:99999:7:::\nnode:!:20768:0:99999:7:::\n'

function shadow (text: string): Buffer {
  return Buffer.from(text, 'latin1')
}

test('sameShadowAccounts allows another day of the last password change and nothing else', () => {
  const rebuilt = SHADOW.replaceAll('20761', '20780').replace('20768', '20781')

  assert.equal(sameShadowAccounts(shadow(SHADOW), shadow(rebuilt)), true)
  assert.equal(sameShadowAccounts(shadow(SHADOW), shadow(SHADOW)), true)
  assert.equal(sameShadowAccounts(shadow(SHADOW), shadow(SHADOW.replace('20768', ''))), true)

  const changes: Array<[string, string]> = [
    ['a password hash', rebuilt.replace('root:*:', 'root:$6$salt$hash:')],
    ['an unlocked account', rebuilt.replace('node:!:', 'node::')],
    ['another account', `${rebuilt}extra:*:20780:0:99999:7:::\n`],
    ['an account less', rebuilt.replace('daemon:*:20780:0:99999:7:::\n', '')],
    ['another order', rebuilt.split('\n').toReversed().join('\n')],
    ['another expiry rule', rebuilt.replace('node:!:20781:0:99999', 'node:!:20781:0:1')],
    ['another account name', rebuilt.replace('daemon', 'demon')],
    ['a day that is not a number', rebuilt.replace('20781', 'never')],
    ['a field more', rebuilt.replace('node:!:20781:0:99999:7:::', 'node:!:20781:0:99999:7::::')],
    ['a line without its end', rebuilt.trimEnd()]
  ]

  for (const [name, changed] of changes) {
    assert.equal(sameShadowAccounts(shadow(SHADOW), shadow(changed)), false, name)
  }
})

test('sameLibraryCache allows another glibc version in the last line and nothing else', () => {
  const before = { generator: 'ldconfig (Debian GLIBC 2.41-12+deb13u4) stable release version 2.41' }
  const after = { generator: 'ldconfig (Debian GLIBC 2.41-12+deb13u5) stable release version 2.41' }
  const longer = { generator: 'ldconfig (Debian GLIBC 2.41-12+deb13u10) stable release version 2.41' }

  assert.equal(sameLibraryCache(libraryCache(before), libraryCache(after)), true)
  assert.equal(sameLibraryCache(libraryCache(before), libraryCache(longer)), true)
  // s390x writes its cache the other way round.
  assert.equal(sameLibraryCache(libraryCache({ ...before, byteOrder: 'BE' }), libraryCache({ ...after, byteOrder: 'BE' })), true)

  const payload = { 'libssl.so.3': '/var/log/apt/libssl.so.3' }
  const changes: Array<[string, Buffer]> = [
    ['a library that resolves to another file', libraryCache({ ...after, libraries: payload })],
    ['a library more', libraryCache({ ...after, libraries: { 'libssl.so.3': '/usr/lib/x86_64-linux-gnu/libssl.so.3', 'libz.so.1': '/usr/lib/libz.so.1' } })],
    ['another byte order', libraryCache({ ...after, byteOrder: 'BE' })],
    ['bytes after the last line', libraryCache({ ...after, trailing: '\0/var/log/apt/libssl.so.3\0' })],
    ['no last line at all', libraryCache({ ...after, withoutExtensions: true })],
    ['something that is not a cache', Buffer.from('not a cache')],
    ['an empty file', Buffer.alloc(0)]
  ]

  for (const [name, changed] of changes) {
    assert.equal(sameLibraryCache(libraryCache(before), changed), false, name)
    assert.equal(sameLibraryCache(changed, libraryCache(after)), false, name)
  }

  // A layout this does not know is not explained, even when nothing differs.
  const old = libraryCache({ ...before, withoutExtensions: true })
  assert.equal(sameLibraryCache(old, old), false)

  // Neither is one that names two last lines, or points its directory nowhere.
  const twice = libraryCache(after)
  twice.writeUInt32LE(2, twice.readUInt32LE(32) + 4)
  assert.equal(sameLibraryCache(twice, twice), false)

  const astray = libraryCache(after)
  astray.writeUInt32LE(0xffff_fff0, 32)
  assert.equal(sameLibraryCache(astray, astray), false)

  const unmarked = libraryCache(after)
  unmarked.writeUInt32LE(0, unmarked.readUInt32LE(32))
  assert.equal(sameLibraryCache(unmarked, unmarked), false)
})
