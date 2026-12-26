import assert from 'node:assert/strict'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { fakeSession } from './fake-session.ts'
import { listenToLink, parseClock, parseTold } from './link.ts'
import type { LinkNow } from './link.ts'
import { answerClock, tell } from './packets.ts'
import { linkDesk } from './serve.ts'

const HERE = '127.0.0.1', wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Waits, because a busy computer for tests stands still now and then. */
async function until(what: string, is: () => boolean) { for (let i = 0; i < 300; i++) { if (is()) return; await wait(30) } assert.fail(what) }
const id = '0102030405060708', session = '5028377142397648', timeline = { long: 476190, beat: 1051500, at: 0 }

test('the packets of real programs are read, and broken ones are not', () => {
  // as Ableton's own library sent it at 126 beats a minute
  const real = Buffer.from('5f617364705f7601010500005028377142397648746d6c6e00000018000000000007441e0000000000100b6c000000000000000073657373000000085028377142397648737473740000001100000000000000000000000000000000006d657034000000067f000001a953', 'hex')
  assert.deepEqual(parseTold(real), { id: session, gone: false, lasts: 5, session, timeline, port: 43347 }); assert.deepEqual(tell({ id: session, session, timeline, port: 43347 }), real)
  for (let n = 0; n < real.length; n++) parseTold(real.subarray(0, n)); assert.equal(parseTold(real.subarray(0, 60)), null); const long = Buffer.from(real); long.writeUInt32BE(0xffffffff, 24); assert.equal(parseTold(long), null)
  for (const beat of [0, -5, 1e12]) assert.equal(parseTold(tell({ id, session, timeline: { ...timeline, long: beat }, port: 1 })), null); assert.equal(parseTold(tell({ id, session, timeline, port: 1, kind: 3 }))?.gone, true)
  const ask = Buffer.concat([Buffer.from('_link_v\u0001\u0001__ht\0\0\0\u0008', 'latin1'), Buffer.from('00063c8c348fad47'.padStart(16, '0'), 'hex')]); assert.deepEqual(parseClock(answerClock(ask, session, 751292)), { session, theirs: 751292, ours: Number(ask.readBigInt64BE(17)) }); assert.equal(parseClock(ask), null)
})

test('tempo and beat come through, also when they change, and it is noticed when nobody is there any more', async t => {
  const fake = await fakeSession(126); t.after(() => fake.stop()); let now: LinkNow | null = null; const ear = listenToLink({ ...fake, address: HERE, says(n) { now = n } }); t.after(() => ear.stop())
  const near = () => !!now && now.beat !== null && Math.abs((now.beat - fake.beat(now.at) + 6) % 4 - 2) < .1
  await until('the beat', () => now?.programs === 1 && Math.abs(now.bpm - 126) < .01 && near()); fake.tempo(174); await until('another tempo', () => Math.abs(now!.bpm - 174) < .01 && near())
  const one = fake.asks; await wait(1500); assert.ok(fake.asks - one <= 6, 'it does not ask all the time'); fake.leave(); await until('it is gone', () => now!.programs === 0 && now!.beat === null)
})

test('the page hears it from pnpm dev, which listens only while somebody wants to know', async t => {
  const fake = await fakeSession(126); t.after(() => fake.stop()); const desk = linkDesk({ ...fake, address: HERE }), server = http.createServer((_, res) => { desk.add(res) }); await new Promise<void>(done => { server.listen(0, HERE, done) }); t.after(() => { server.closeAllConnections(); server.close() })
  assert.equal(desk.listens, false); const stop = new AbortController(), answer = await fetch(`http://${HERE}:${(server.address() as AddressInfo).port}`, { signal: stop.signal }); assert.equal(answer.headers.get('content-type'), 'text/event-stream'); assert.equal(desk.listens, true)
  let text = ''; const reading = (async () => { for await (const part of answer.body!.pipeThrough(new TextDecoderStream())) text += part })().catch(() => {}); await until('the tempo', () => /data: \{"programs":1,"bpm":126[^}]+"beat":[\d.]+/.test(text)); stop.abort(); await reading; await until('nobody listens', () => !desk.listens)
})
