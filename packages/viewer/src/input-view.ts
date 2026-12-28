// The light data as it arrives, in DMX: who sends it, what is wrong with it, every universe, and the 512 channels of one of them. It only shows, it changes nothing but which light is chosen.
// The bridge counts and says what is wrong. The Unreal app has the same view in InputView.h.
import { channelSays, channelsOf, lightAt, usesOf } from '@stage/core'
import type { Fixture, Warning } from '@stage/core'
import { LOOK } from './look.ts'

export interface InputNow { key: string; says: string; warnings: Warning[]; universes: { number: number; arrives: boolean; data: Uint8Array }[] }
const ACROSS = 32, DOWN = 16, CELL = 11, JUST = 1 // channels in a row; rows; how high one is, for the page; seconds that a channel stays marked after it changed

/** Reads what the bridge says, or nothing if it is something else. */
export function readInput(text: string): InputNow | null {
  let m: any; try { m = JSON.parse(text) } catch { return null }
  if (m?.type !== 'input' || !Array.isArray(m.universes)) return null
  return { ...m, universes: m.universes.map((u: { data: string }) => ({ ...u, data: Uint8Array.from(atob(u.data), c => c.charCodeAt(0)) })) }
}

/** The universes to show: all that the stage uses, and those that arrive besides. */
export const universesOf = (lights: Fixture[], now: InputNow | null) => [...new Set([...lights.flatMap(f => channelsOf(f).map(c => c.universe)), ...now?.universes.map(u => u.number) ?? []])].sort((a, b) => a - b)

/** The colour of a channel: what it does, as bright as its value. Without a light it is yellow, because that light is lost. */
function colourOf(use: string | undefined, value: number) {
  const [r, g, b] = use === 'red' ? [255, 70, 70] : use === 'green' ? [90, 230, 110] : use === 'blue' ? [90, 140, 255] : use === undefined ? [255, 207, 92] : [255, 234, 219], share = value ? .2 + .8 * value / 255 : 0
  return `rgb(${[r, g, b].map(v => Math.round(v * share + 26 * (1 - share))).join(' ')})`
}

export interface InputOptions { box: HTMLElement; /** The lights of the stage. */ lights(): Fixture[]; /** The key of the patch, to know a bridge that runs for another. */ key(): string; chosen(): Fixture | null; choose(id: string): void; open?(url: string): Pick<WebSocket, 'close' | 'onmessage' | 'onclose'> }

export function inputView({ box, lights, key, chosen, choose, open = url => new WebSocket(url) }: InputOptions) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name = '') => { const e = document.createElement(tag); if (name) e.className = name; return e }
  const head = make('p', 'in-says'), warns = make('ul'), tiles = make('div', 'in-tiles'), title = make('b'), canvas = make('canvas'), line = make('p', 'in-line'), g = canvas.getContext('2d')!; box.append(head, warns, tiles, title, canvas, line)
  head.setAttribute('role', 'status'); tiles.setAttribute('role', 'group'); tiles.ariaLabel = 'Universes'; canvas.setAttribute('role', 'img')
  let now: InputNow | null = null, universe = 0, follows: string | null = null, at = 0, over = 0, port: number | null = null, socket: ReturnType<typeof open> | undefined, retry: ReturnType<typeof setTimeout> | undefined, buttons = '', drawn = '', before = new Map<number, Uint8Array>()
  const changed = new Map<number, number[]>() // of every universe, when each channel changed

  const data = () => now?.universes.find(u => u.number === universe)
  function show(n: number) { universe = n; at = over = 0; draw() }
  function draw() {
    const all = universesOf(lights(), now), f = chosen(); if (!all.length) return
    if (f && f.id !== follows) { const its = channelsOf(f); if (!its.some(c => c.universe === universe)) { universe = its[0].universe; at = 0 } } follows = f?.id ?? null; if (!all.includes(universe)) universe = all[0]
    const wrong = !!now && now.key !== key(), warnings = now && !wrong ? now.warnings : [], says = port === null ? 'Switch on the light data to see what arrives.' : wrong ? 'The bridge has other addresses than this page. Start it again for this stage.' : now?.says ?? 'The bridge does not answer yet.'
    if (head.textContent !== says) head.textContent = says
    const text = warnings.map(w => w.says).join('\n'); if (text !== drawn) { drawn = text; warns.replaceChildren(...warnings.map(w => { const li = make('li'); li.textContent = w.says; return li })) } warns.hidden = !warnings.length
    if (buttons !== all.join()) { buttons = all.join(); tiles.replaceChildren(...all.map(n => { const b = make('button'); b.textContent = String(n); b.dataset.n = String(n); return b })) }
    const about = new Set(warnings.flatMap(w => w.universes)), arrives = new Set(now?.universes.filter(u => u.arrives).map(u => u.number))
    for (const b of tiles.children as Iterable<HTMLElement>) { const n = Number(b.dataset.n), state = arrives.has(n) ? about.has(n) ? 'warns' : 'here' : 'gone', label = `Universe ${n}, ${arrives.has(n) ? 'arrives' : 'does not arrive'}${about.has(n) ? ', with a warning' : ''}`; if (b.dataset.state !== state) b.dataset.state = state; if (b.ariaLabel !== label) b.ariaLabel = b.title = label; b.setAttribute('aria-pressed', String(n === universe)) }
    grid(f)
  }
  /** What each channel of the universe does. One without a light is not in it. */
  function usesIn() { const out = new Map<number, string>(); for (const f of lights()) for (const c of channelsOf(f)) if (c.universe === universe) for (let n = c.from; n <= c.to; n++) out.set(n, usesOf(f)[f.kind === 'line' ? (n - c.from) % 3 : n - c.from] ?? ''); return out }
  function grid(f: Fixture | null) {
    const W = canvas.clientWidth, H = DOWN * CELL, dpr = devicePixelRatio; if (!W) return
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr) } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
    const u = data(), uses = usesIn(), w = W / ACROSS, since = changed.get(universe), time = performance.now() / 1000, own = f ? channelsOf(f).filter(c => c.universe === universe) : []
    title.textContent = `Universe ${universe}${u?.arrives ? '' : ', does not arrive'}`; canvas.ariaLabel = `The 512 channels of universe ${universe}`; canvas.style.opacity = u?.arrives ? '1' : '.45'
    for (let i = 0; i < 512; i++) {
      const x = i % ACROSS * w, y = Math.floor(i / ACROSS) * CELL, value = u?.data[i] ?? 0; g.globalAlpha = own.length && !own.some(c => i + 1 >= c.from && i + 1 <= c.to) ? .3 : 1; g.fillStyle = uses.has(i + 1) || value ? colourOf(uses.get(i + 1), value) : '#ffeadb0a'; g.fillRect(x, y, w - 1, CELL - 1)
      if (time - (since?.[i] ?? -9) < JUST) { g.fillStyle = LOOK.ink; g.fillRect(x, y + CELL - 3, w - 1, 2) }
      g.globalAlpha = 1; if (i + 1 === (over || at)) { g.strokeStyle = LOOK.ink; g.lineWidth = 2; g.strokeRect(x, y, w - 1, CELL - 1) }
    }
    const n = over || at, says = n ? channelSays(lights(), universe, n, u?.data[n - 1] ?? 0) : 'Point at a channel. A click chooses its light. A white line under it: it has just changed.'; if (line.textContent !== says) line.textContent = says
  }
  const channelAt = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * ACROSS), y = Math.floor((e.clientY - r.top) / r.height * DOWN); return x < 0 || y < 0 || x >= ACROSS || y >= DOWN ? 0 : y * ACROSS + x + 1 }
  canvas.onpointermove = e => { over = e.pointerType === 'mouse' ? channelAt(e) : 0; draw() }; canvas.onpointerleave = () => { over = 0; draw() }
  canvas.onclick = e => { at = channelAt(e); const f = lightAt(lights(), universe, at); if (f && f !== chosen()) { follows = f.id; choose(f.id) } draw() }
  tiles.onclick = e => { const n = (e.target as HTMLElement).dataset.n; if (n) show(Number(n)) }

  /** What the bridge says now. */
  function take(m: InputNow) {
    const time = performance.now() / 1000, last = before; before = new Map(m.universes.map(u => [u.number, u.data]))
    for (const { number, data: light } of m.universes) { const old = last.get(number); if (!old) continue; let when = changed.get(number); if (!when) changed.set(number, when = []); for (let i = 0; i < light.length; i++) if (light[i] !== old[i]) when[i] = time }
    now = m; draw()
  }
  const drop = () => { clearTimeout(retry); if (socket) { socket.onmessage = socket.onclose = null; socket.close(); socket = undefined } now = null; before = new Map(); changed.clear() }
  function connect() {
    drop(); const again = () => { drop(); draw(); retry = setTimeout(connect, 2000) }
    try { socket = open(`ws://localhost:${port}/input`) } catch { return again() } // a secure page may not be allowed to use a connection that is not
    socket.onmessage = ({ data: text }: MessageEvent) => { const m = typeof text === 'string' ? readInput(text) : null; if (m) take(m) }; socket.onclose = again
  }
  return {
    /** Listens to the bridge on that port, or with null to nobody. */
    listen(p: number | null) { if (p === port) return; port = p; if (p === null) drop(); else connect(); draw() },
    /** Another light is chosen, or the stage is another. */
    draw, show,
  }
}
