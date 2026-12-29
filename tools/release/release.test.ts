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
