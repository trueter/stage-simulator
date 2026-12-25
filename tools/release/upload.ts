// Sends a large file. Not with fetch: Node's gives up when the answer takes more than five minutes, which a slow line needs for the file alone.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';

export async function upload(to: string, file: string, headers: Record<string, string>) {
  const ask = (to.startsWith('https:') ? https : http).request(to, { method: 'POST', headers: { ...headers, 'content-length': fs.statSync(file).size } });
  ask.setTimeout(120_000, () => ask.destroy(new Error('Nothing has moved for two minutes'))); // of silence, not in all
  const answer = new Promise<http.IncomingMessage>((done, fail) => ask.once('response', done).once('error', fail));
  const [reply] = await Promise.all([answer, pipeline(fs.createReadStream(file), ask)]);
  let text = ''; for await (const part of reply.setEncoding('utf8')) text += part;
  return { status: reply.statusCode, text };
}
