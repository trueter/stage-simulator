import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import { test } from 'node:test';
import { upload } from './upload.ts';
import { brokenOff, FILES, isComplete, versionOf, waitingFor } from './parts.ts';
import type { Release } from './parts.ts';

const release = (tag_name: string, names: string[] = [], more: Partial<Release> = {}): Release => ({ id: 1, tag_name, draft: false, prerelease: true, upload_url: '', html_url: '', assets: names.map((name, id) => ({ id, name, state: 'uploaded' })), ...more });

test('a version has three numbers', () => {
  assert.deepEqual(['0.1.0', 'v0.1.0', '1.20.3'].map(versionOf), ['0.1.0', '0.1.0', '1.20.3']);
  for (const wrong of ['', '1', 'v0.1', '0.1.0-2', '01.2.3', 'v0.1.0; rm', 'app-v12']) assert.equal(versionOf(wrong), undefined, wrong);
});
test('a computer builds the newest release that has no file for it', () => {
  assert.equal(waitingFor('Mac', []), undefined);
  assert.equal(waitingFor('Mac', [release('v0.9.0'), release('v0.10.0'), release('notes')])?.tag_name, 'v0.10.0');
  assert.equal(waitingFor('Mac', [release('v0.1.0'), release('v0.2.0', [FILES.Mac])]), undefined, 'an old one stays as it is');
  assert.equal(waitingFor('Windows', [release('v0.2.0', [FILES.Mac])])?.tag_name, 'v0.2.0');
  assert.equal(waitingFor('Mac', [release('v0.2.0', [], { draft: true })]), undefined);
  assert.ok(waitingFor('Mac', [release('v0.2.0', [], { assets: [{ id: 7, name: FILES.Mac, state: 'starter' }] })]), 'half an upload does not count');
});
test('only an upload that broke off is taken away', () => {
  const assets = [{ id: 7, name: FILES.Mac, state: 'starter' }, { id: 8, name: FILES.Windows, state: 'uploaded' }], its = release('v0.1.0', [], { assets });
  assert.deepEqual(brokenOff(its, 'Mac').map(a => a.id), [7]); assert.deepEqual(brokenOff(its, 'Windows'), []);
});
test('a release is complete with both systems', () => { assert.ok(!isComplete(release('v0.1.0', [FILES.Mac]))); assert.ok(isComplete(release('v0.1.0', Object.values(FILES)))); });
test('the README links to the files of a release', () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../../README.md'), 'utf8');
  for (const file of Object.values(FILES)) assert.ok(text.includes(`/releases/latest/download/${file}`), file);
});
test('a file arrives whole, with its length and the headers', async t => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stage-upload-')), 'its.zip'), bytes = Buffer.alloc(3_000_000, 'stage'); fs.writeFileSync(file, bytes); t.after(() => fs.rmSync(path.dirname(file), { recursive: true }));
  let got = Buffer.alloc(0), headers: http.IncomingHttpHeaders = {};
  const server = http.createServer(async (ask, reply) => { headers = ask.headers; const parts: Buffer[] = []; for await (const part of ask) parts.push(part); got = Buffer.concat(parts); reply.writeHead(201).end('{"ok":true}'); }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r)); t.after(() => server.close());
  assert.deepEqual(await upload(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, file, { 'content-type': 'application/zip' }), { status: 201, text: '{"ok":true}' });
  assert.ok(got.equals(bytes)); assert.equal(headers['content-length'], String(bytes.length)); assert.equal(headers['content-type'], 'application/zip');
});
