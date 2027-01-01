import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import { test } from 'node:test'
import { upload } from './upload.ts'
import { brokenOff, FILES, isComplete, listOf, releaseBefore, versionOf, waitingFor } from './parts.ts'
import type { Release } from './parts.ts'
import { versionInfo, writeInfo } from './windows-info.ts'

const release = (tag_name: string, names: string[] = [], more: Partial<Release> = {}): Release => ({ id: 1, tag_name, draft: false, prerelease: true, upload_url: '', html_url: '', assets: names.map((name, id) => ({ id, name, state: 'uploaded' })), ...more })

test('a version has three numbers', () => {
  assert.deepEqual(['0.1.0', 'v0.1.0', '1.20.3'].map(versionOf), ['0.1.0', '0.1.0', '1.20.3'])
  for (const wrong of ['', '1', 'v0.1', '0.1.0-2', '01.2.3', 'v0.1.0; rm', 'app-v12']) assert.equal(versionOf(wrong), undefined, wrong)
})
test('a computer builds the newest release that has no file for it', () => {
  assert.equal(waitingFor('Mac', []), undefined)
  assert.equal(waitingFor('Mac', [release('v0.9.0'), release('v0.10.0'), release('notes')])?.tag_name, 'v0.10.0')
  assert.equal(waitingFor('Mac', [release('v0.1.0'), release('v0.2.0', [FILES.Mac])]), undefined, 'an old one stays as it is')
  assert.equal(waitingFor('Windows', [release('v0.2.0', [FILES.Mac])])?.tag_name, 'v0.2.0')
  assert.equal(waitingFor('Mac', [release('v0.2.0', [], { draft: true })]), undefined)
  assert.ok(waitingFor('Mac', [release('v0.2.0', [], { assets: [{ id: 7, name: FILES.Mac, state: 'starter' }] })]), 'half an upload does not count')
})
test('only an upload that broke off is taken away', () => {
  const names = ['a-full.nupkg', listOf('Mac'), FILES.Mac], assets = [{ id: 6, name: 'a-full.nupkg', state: 'uploaded' }, { id: 7, name: FILES.Mac, state: 'starter' }, { id: 8, name: FILES.Windows, state: 'uploaded' }]
  assert.deepEqual(brokenOff(release('v0.1.0', [], { assets }), 'Mac', names).map(a => a.id), [6, 7])
  assert.deepEqual(brokenOff(release('v0.1.0', names), 'Mac', names), [], 'what people have already stays')
})
test('an update starts from the last public release with packages', () => {
  const with1 = (tag: string, more = {}) => release(tag, [FILES.Mac, listOf('Mac')], { prerelease: false, ...more }), before = (version: string, ...all: Release[]) => releaseBefore(version, 'Mac', all)?.tag_name
  assert.equal(before('0.1.2', release('v0.1.1', [FILES.Mac], { prerelease: false })), undefined, 'it has none yet')
  assert.equal(before('0.10.0', with1('v0.9.0'), with1('v0.8.0'), release('v0.10.0')), 'v0.9.0'); assert.equal(before('0.9.0', with1('v0.9.0'), with1('v0.10.0'), with1('v0.8.0')), 'v0.8.0')
  assert.equal(before('0.3.0', with1('v0.2.0', { prerelease: true }), with1('v0.1.0')), 'v0.1.0')
  assert.equal(releaseBefore('0.2.0', 'Windows', [with1('v0.1.0')]), undefined)
})
test('a release is complete with both systems', () => { assert.ok(!isComplete(release('v0.1.0', [FILES.Mac]))); assert.ok(isComplete(release('v0.1.0', Object.values(FILES)))) })
test('the README names the files of a release, and links to the newest one', () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../../README.md'), 'utf8')
  for (const file of Object.values(FILES)) assert.ok(text.includes(`[${file}](https://github.com/trueter/stage-simulator/releases/latest`), file)
})
test('a file arrives whole, with its length and the headers', async t => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stage-upload-')), 'its.zip'), bytes = Buffer.alloc(3_000_000, 'stage'); fs.writeFileSync(file, bytes); t.after(() => fs.rmSync(path.dirname(file), { recursive: true }))
  let got = Buffer.alloc(0), headers: http.IncomingHttpHeaders = {}
  const server = http.createServer(async (ask, reply) => { headers = ask.headers; const parts: Buffer[] = []; for await (const part of ask) parts.push(part); got = Buffer.concat(parts); reply.writeHead(201).end('{"ok":true}') }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r)); t.after(() => server.close())
  assert.deepEqual(await upload(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, file, { 'content-type': 'application/zip' }), { status: 201, text: '{"ok":true}' })
  assert.ok(got.equals(bytes)); assert.equal(headers['content-length'], String(bytes.length)); assert.equal(headers['content-type'], 'application/zip')
})
test('a release on a Mac may do all that the app may do before it is signed again', () => {
  const rights = (file: string) => [...fs.readFileSync(path.join(import.meta.dirname, file), 'utf8').matchAll(/<key>(.+?)<\/key>\s*<true\/>/g)].map(m => m[1]), release = rights('app.entitlements'), built = rights('../unreal/StageSimulator/Build/Mac/Resources/App.entitlements')
  assert.ok(built.length > 1); for (const right of built) assert.ok(release.includes(right), `${right} is missing in tools/release/app.entitlements`)
})
test('a program for Windows gets the name and the version of the release', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-info-')), file = path.join(folder, 'its.exe'), room = 600; t.after(() => fs.rmSync(folder, { recursive: true }))
  /** The least that Windows takes for a 64-bit program: one section, at 0x1000 in memory and 0x200 in the file, with a version info of 600 bytes in it. */
  const program = ({ signed = 0, kind = 16 } = {}) => {
    const exe = Buffer.alloc(0x200 + 0x400, 0xee), rsrc = 0x200; exe.fill(0, 0, rsrc + 88)
    exe.write('MZ'); exe.writeUInt32LE(0x40, 0x3c); exe.write('PE', 0x40); exe.writeUInt16LE(1, 0x46); exe.writeUInt16LE(240, 0x54); exe.writeUInt16LE(0x20b, 0x58); exe.writeUInt32LE(0x1234, 0x98)
    exe.writeUInt32LE(0x1000, 0xd8); exe.writeUInt32LE(0x400, 0xdc); exe.writeUInt32LE(0x500, 0xe8); exe.writeUInt32LE(8, 0xec); if (signed) exe.writeUInt32LE(signed, 0x504) // where a signature lies, or once lay
    exe.writeUInt32LE(0x1000, 0x148 + 12); exe.writeUInt32LE(0x400, 0x148 + 16); exe.writeUInt32LE(rsrc, 0x148 + 20)
    for (const [at, id, to] of [[0, kind, 0x80000018], [24, 1, 0x80000030], [48, 1033, 72]]) { exe.writeUInt16LE(1, rsrc + at + 14); exe.writeUInt32LE(id, rsrc + at + 16); exe.writeUInt32LE(to, rsrc + at + 20) }
    exe.writeUInt32LE(0x1000 + 88, rsrc + 72); exe.writeUInt32LE(room, rsrc + 76); fs.writeFileSync(file, exe); return exe
  }
  const words = { ProductName: 'Stage Simulator' }, info = versionInfo('1.20.3', words), before = program(); writeInfo(file, '1.20.3', words)
  const after = fs.readFileSync(file), at = 0x200 + 88; assert.equal(after.length, before.length); assert.equal(after.readUInt32LE(0x200 + 76), info.length); assert.equal(after.readUInt32LE(0x98), 0, 'no checksum instead of a wrong one'); assert.equal(after.readBigUInt64LE(0xe8), 0n, 'and no place of a signature that is gone')
  assert.ok(after.subarray(at, at + info.length).equals(info)); assert.ok(after.subarray(at + info.length, at + room).every(b => !b)); assert.ok(after.subarray(at + room).equals(before.subarray(at + room)), 'what lies behind it stays')
  assert.deepEqual([info.readUInt16LE(0), info.readUInt16LE(2)], [info.length, 52]); assert.equal(info.readUInt32LE(40), 0xfeef04bd); assert.deepEqual([info.readUInt32LE(48), info.readUInt32LE(52)], [1 << 16 | 20, 3 << 16])
  for (const [name, text] of Object.entries({ ...words, FileVersion: '1.20.3', ProductVersion: '1.20.3' })) { const its = info.indexOf(Buffer.from(`${name}\0`, 'utf16le')), value = its + name.length * 2 + 2 + 3 & ~3; assert.equal(info.toString('utf16le', value, value + text.length * 2 + 2), `${text}\0`, name) }
  assert.throws(() => writeInfo(file, '1.20.3', { ProductName: 'x'.repeat(300) }), /are needed/)
  program({ signed: 0x00020200 }); assert.throws(() => writeInfo(file, '0.2.0', words), /signed/); program({ kind: 3 }); assert.throws(() => writeInfo(file, '0.2.0', words), /no version info/)
  fs.writeFileSync(file, Buffer.alloc(200)); assert.throws(() => writeInfo(file, '0.2.0', words), /not a program/)
})
