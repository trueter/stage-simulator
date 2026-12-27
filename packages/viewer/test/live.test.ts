import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLive } from '../src/live.ts'
import type { Patch } from '../src/live.ts'

const PATCH: Patch = { event: 'party', stage: 'main', key: '3-abc', size: 6 }, HERE = { protocol: 'http:', hostname: 'localhost', origin: 'http://localhost:5173' }
function setUp(page = HERE, refuse = false) {
  const sockets: any[] = [], timers = new Map<number, { f: () => void; at: number }>(); let now = 0, n = 0, changes = 0
  const live = createLive({ patch: PATCH, page, changed: () => { changes++ }, open: url => { if (refuse) throw new Error('SecurityError'); const s = { url, closed: false, sent: 0, binaryType: '', onopen: null, onmessage: null, onclose: null, close() { s.closed = true }, send() { s.sent++ } }; sockets.push(s); return s }, later: (f, ms) => { timers.set(++n, { f, at: now + ms }); return n }, cancel: t => { timers.delete(t) } })
  const pass = (ms: number) => { const end = now + ms; for (;;) { const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; timers.delete(next[0]); now = next[1].at; next[1].f() } now = end }
  const last = () => sockets.at(-1), say = (o: object) => last().onmessage({ data: JSON.stringify(o) }), hello = (o: Partial<Patch> = {}) => { last().onopen?.(); say({ type: 'hello', ...PATCH, ...o }) }, source = (quiet: number | null, more = {}) => say({ type: 'source', artnet: 0, sacn: 40, seen: 2, used: 3, quiet, ...more }), light = (...bytes: number[]) => last().onmessage({ data: Uint8Array.from(bytes).buffer })
  return { live, sockets, pass, last, hello, source, light, say, changes: () => changes }
}

test('nothing connects until someone asks', () => { const { live, sockets } = setUp(); assert.equal(live.state, 'off'); assert.equal(live.frame, null); assert.equal(sockets.length, 0) })
test('an open connection is not taken for light', () => {
  const { live, last, hello, source, light } = setUp(); live.start(); assert.equal(last().url, 'ws://localhost:8090/page'); assert.equal(live.state, 'connecting'); hello(); source(null); assert.equal(live.state, 'waiting'); assert.equal(live.frame, null)
  light(1, 2, 3, 4, 5, 6); source(20); assert.equal(live.state, 'live'); assert.deepEqual([...live.frame!], [1, 2, 3, 4, 5, 6]); assert.match(live.text(), /sACN from 2 of 3 universes, 40 packets/)
})
test('when the source stops, the last light stays and the page says so', () => { const { live, hello, source, light } = setUp(); live.start(); hello(); light(9, 9, 9, 9, 9, 9); source(10); source(5400, { sacn: 0 }); assert.equal(live.state, 'quiet'); assert.equal(live.frame![0], 9); assert.match(live.text(), /5 seconds/); source(12); assert.equal(live.state, 'live') })
test('light for another stage or another patch is not shown', () => {
  const { live, hello, source, light } = setUp(); live.start(); hello({ stage: 'side' }); source(5); light(1, 1, 1, 1, 1, 1); assert.equal(live.state, 'mismatch'); assert.equal(live.frame, null); assert.match(live.text(), /party \/ side.*pnpm bridge party main/)
  hello({ key: '3-def' }); assert.equal(live.state, 'mismatch'); assert.match(live.text(), /sizes under Setup/)
})
test('changed sizes stop the light, and the original ones bring it back', () => {
  const { live, sockets, hello, source, light } = setUp(); live.start(); hello(); light(1, 1, 1, 1, 1, 1); source(5); assert.equal(live.state, 'live'); live.setPatch({ ...PATCH, key: '3-new', size: 9 }); assert.equal(live.state, 'mismatch'); assert.equal(live.frame, null)
  light(2, 2, 2, 2, 2, 2); assert.equal(live.frame, null); live.setPatch(PATCH); assert.equal(sockets.length, 2, 'it asks for the last light again'); hello(); light(3, 3, 3, 3, 3, 3); source(5); assert.equal(live.state, 'live'); assert.equal(live.frame![0], 3)
})
test('a blackout may be the one of MadMapper\'s demo, and the page says so without being sure', () => {
  const { live, hello, source, light } = setUp(); live.start(); hello(); light(0, 0, 0, 0, 0, 0); source(5, { dark: 200, madmapper: true }); assert.equal(live.state, 'live'); source(5, { dark: 700, madmapper: true }); assert.equal(live.state, 'dark'); assert.match(live.text(), /demo does this by itself.*If you have a license/); assert.deepEqual([...live.frame!], [0, 0, 0, 0, 0, 0], 'the stage stays dark, as sent')
  source(5, { dark: 26000, madmapper: true }); assert.equal(live.state, 'live'); assert.match(live.text(), /at zero for 26 seconds/); source(5, { dark: 700, madmapper: false }); assert.equal(live.state, 'live'); assert.doesNotMatch(live.text(), /MadMapper/); source(5, { dark: null, madmapper: true }); assert.equal(live.state, 'live'); assert.match(live.text(), /sACN from/)
})
test('a frame of the wrong length is ignored', () => { const { live, hello, source, light } = setUp(); live.start(); hello(); light(1, 2, 3); source(5); assert.equal(live.state, 'waiting') })
test('a lost connection is tried again, more and more slowly, and the program comes back meanwhile', () => {
  const { live, sockets, pass, last, hello, source, light } = setUp(); live.start(); last().onclose(); assert.equal(live.state, 'lost'); assert.match(live.text(), /pnpm bridge party main\. Trying again in 1 second\./); pass(1000); assert.equal(sockets.length, 2); last().onclose(); pass(1999); assert.equal(sockets.length, 2); pass(1); assert.equal(sockets.length, 3)
  for (const wait of [4000, 8000, 8000]) { last().onclose(); pass(wait - 1); const n: number = sockets.length; pass(1); assert.equal(sockets.length, n + 1) } hello(); light(1, 1, 1, 1, 1, 1); source(3); assert.equal(live.state, 'live'); last().onclose(); assert.equal(live.frame, null); assert.match(live.text(), /stopped answering.*1 second\./)
})
test('a bridge that hangs counts as lost', () => { const { live, pass, hello, source, last } = setUp(); live.start(); hello(); source(null); pass(2900); assert.equal(live.state, 'waiting'); source(null); pass(2900); assert.equal(live.state, 'waiting'); const s = last(); pass(200); assert.equal(live.state, 'lost'); assert.ok(s.closed) })
test('switching off closes the connection for good', () => { const { live, sockets, pass, last } = setUp(); live.start(); const s = last(); live.stop(); assert.ok(s.closed); assert.equal(live.state, 'off'); pass(60000); assert.equal(sockets.length, 1) })
test('the page never sends anything', () => { const { live, sockets, hello, source, light, pass } = setUp(); live.start(); hello(); light(1, 1, 1, 1, 1, 1); source(5); pass(10000); live.stop(); assert.ok(sockets.every(s => s.sent === 0)) })
test('a page from the web says what the bridge and the browser need', () => {
  const web = { protocol: 'https:', hostname: 'stage.example.com', origin: 'https://stage.example.com' }, a = setUp(web); a.live.start(); a.last().onclose(); assert.match(a.live.text(), /--allow https:\/\/stage\.example\.com/); const b = setUp(web, true); b.live.start(); assert.equal(b.live.state, 'lost'); assert.match(b.live.text(), /does not let a page from https:\/\/stage\.example\.com/)
})
