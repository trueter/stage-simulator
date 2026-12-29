// Shows the error reports of the page or the app as they arrive, in place of Sentry, to try them: node tools/reports/listen.ts [port] [folder to keep them in]. What they are: docs/error-reports.md
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

/** One letter to Sentry: a line about all of it, then for each part a line about it and the part, which may have line breaks if its length is given. */
export function parts(letter: Buffer) {
  const found: { type: string; name?: string; body: Buffer }[] = []; let at = letter.indexOf(10) + 1 || letter.length
  while (at < letter.length) {
    const end = letter.indexOf(10, at), line = letter.toString('utf8', at, end < 0 ? letter.length : end); if (end < 0) break
    at = end + 1; if (!line.trim()) continue
    const { type, length, filename } = JSON.parse(line) as { type: string; length?: number; filename?: string }, next = letter.indexOf(10, at), until = length === undefined ? next < 0 ? letter.length : next : at + length
    found.push({ type, name: filename, body: letter.subarray(at, until) }); at = until + 1
  }
  return found
}
/** Which of these words are in there, also as Windows writes them in memory. Nothing personal should be, but a piece of memory can hold anything. */
export const holds = (body: Buffer, words: string[]) => words.filter(word => word.length > 2 && (body.includes(word) || body.includes(Buffer.from(word, 'utf16le'))))

if (import.meta.main) {
  const port = Number(process.argv[2] ?? 8098), keep = process.argv[3], own = [os.userInfo().username, os.hostname()]; let count = 0
  http.createServer((request, answer) => {
    answer.setHeader('Access-Control-Allow-Origin', '*'); answer.setHeader('Access-Control-Allow-Headers', '*')
    const got: Buffer[] = []; request.on('data', (part: Buffer) => { got.push(part) }); request.on('end', () => {
      if (request.method === 'POST') {
        const raw = Buffer.concat(got), body = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw, crash = request.url?.includes('/minidump')
        if (keep) { fs.mkdirSync(keep, { recursive: true }); fs.writeFileSync(path.join(keep, `${++count}${crash ? '.minidump' : '.envelope'}`), body) }
        const personal = holds(body, own)
        try {
          if (crash) console.log(`A crash of Windows, ${body.length} bytes`)
          else for (const { type, name, body: part } of parts(body)) console.log(type, name ?? '', type === 'attachment' ? `${part.length} bytes` : JSON.stringify(JSON.parse(part.toString()), null, 2))
        } catch { console.log('Not readable:', body.toString().slice(0, 500)) }
        console.log(personal.length ? `Look at this: the name of ${personal.map(word => word === own[0] ? 'the user' : 'the computer').join(' and of ')} is in it.` : 'Neither the name of the user nor of the computer is in it.')
      }
      answer.setHeader('Content-Type', 'application/json'); answer.end('{"id":"00000000000000000000000000000000"}')
    })
  }).listen(port, '127.0.0.1', () => { console.log(`Waiting for error reports. Their address: http://key@127.0.0.1:${port}/1`) })
}
