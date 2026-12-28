// The debug view of the Autopilot: how fast the page runs, what sound arrives, what the page makes of it, and what the lights do and why. It lies over the picture and only shows, it changes nothing.
import { BANDS, STEPS, SURE } from '@stage/lights'
import type { Heard, LaserNow, LiveNow, Note } from '@stage/lights'
import { LOOK } from './look.ts'

/** Seconds that the curves go back. A frame that takes longer than SLOW shows as a jerk, and MOST is the height of the picture. */
const BACK = 10, SLOW = 1 / 25, MOST = 1 / 15, SONG = 240 // the second one for the chapters
const COLOURS = { bass: LOOK.on, mid: LOOK.pink, high: LOOK.cold, ink: LOOK.ink, soft: LOOK.soft, line: LOOK.line, held: LOOK.stop, good: LOOK.good, light: LOOK.lamp }
/** Something that held for a while: a level, a moment or the safe light, from second `at` on. build: something built up in it. */
export interface Chapter { at: number; name: string; /** Which look of the level, or -1. Another part of the song has another one. */ look: number; mood: number; /** For so many it has lasted. When the count begins anew, so does a chapter. */ beats: number; colours: string[]; build: boolean }
/** A colour from 0 to 1 as the page writes it. */
export const webColour = (c: number[]) => `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`
export interface DebugNow { live: LiveNow; on: boolean; /** The tempo comes from Ableton Link. */ linked: boolean; /** The song is known beforehand, its beat too. */ known: boolean; heard: Heard | null; /** The chapters so far, the newest at the end, and the name of the colours that they have now. */ story: Chapter[]; /** What comes next in a song that is known beforehand. */ next: { name: string; bars: number; drop: boolean } | null; mood: string; laser: LaserNow | null; zones: { name: string; light: number }[]; lost: number; flashes: number }
interface Moment { t: number; bass: number; mid: number; high: number; hit: '' | 'on' | 'between'; beat: boolean; level: number; light: number; lost: number; mark: string }

/** How many frames a second, and every frame of the last seconds, so that a single slow one shows, which a number hides. */
function speedView() {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, HIGH = 70; const past: { t: number; long: number }[] = []; let sharp = 1
  return {
    canvas,
    frame(now: number, long: number, sharpness: number) { sharp = sharpness; past.push({ t: now, long }); while (past[0].t < now - BACK) past.shift() },
    draw(now: number, W: number) {
      const dpr = devicePixelRatio; if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(HIGH * dpr); canvas.style.height = `${HIGH}px` } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, HIGH)
      const word = (text: string, x: number, y: number, colour: string, bold = false, align: CanvasTextAlign = 'left', size = 12) => { g.font = `${bold ? 700 : 500} ${size}px "Familjen Grotesk",system-ui,sans-serif`; g.textAlign = align; g.fillStyle = colour; g.fillText(text, x, y); return g.measureText(text).width }
      const last = past.filter(p => p.t > now - 1), usual = last.length ? last.reduce((n, p) => n + p.long, 0) / last.length : 0, slow = past.filter(p => p.long > SLOW).length
      word('How fast it runs', 0, 11, COLOURS.ink, true); word(`${sharp.toFixed(2).replace(/\.?0+$/, '')} pixels for each point`, W, 11, COLOURS.soft, false, 'right')
      const wide = word(usual ? String(Math.round(1 / usual)) : '–', 0, 33, COLOURS.ink, true, 'left', 20); word('frames a second', wide + 6, 33, COLOURS.soft); word(slow ? `${slow} slow frame${slow === 1 ? '' : 's'} in ${BACK} s` : '', W, 33, COLOURS.held, false, 'right')
      for (const p of past) { const h = Math.min(1, p.long / MOST) * 28; g.fillStyle = p.long > SLOW ? COLOURS.held : '#ffeadb80'; g.fillRect(W - (now - p.t) / BACK * W - 1, 66 - h, Math.max(1, W * p.long / BACK - 1), h) }
      g.fillStyle = '#ffeadb80'; for (let x = 0; x < W; x += 7) g.fillRect(x, 66 - SLOW / MOST * 28, 3, 1)
    },
  }
}

export function debugView(box: HTMLElement) {
  const canvas = document.createElement('canvas'), list = document.createElement('ol'), g = canvas.getContext('2d')!, speed = speedView(); box.append(speed.canvas, canvas, list); list.setAttribute('aria-label', 'What happened last')
  let past: Moment[] = [], hit: Moment['hit'] = '', mark = '', lastBeat = -1, brightest = .5
  const word = (text: string, x: number, y: number, colour: string, align: CanvasTextAlign = 'left', bold = false) => { g.font = `${bold ? 700 : 500} 12px "Familjen Grotesk",system-ui,sans-serif`; g.textAlign = align; g.fillStyle = colour; g.fillText(text, x, y) }
  const bar = (x: number, y: number, w: number, h: number, v: number, colour: string) => { g.fillStyle = '#ffeadb1f'; g.fillRect(x, y, w, h); g.fillStyle = colour; g.fillRect(x, y, w * Math.max(0, Math.min(1, v)), h) }
  return {
    /** Something happened, to be marked in the curves. Hits of the bass come too often for the list. */
    hit(between: boolean) { hit = between ? 'between' : 'on' },
    note({ who, what, sign }: Note) {
      const line = document.createElement('li'), time = document.createElement('time'), by = document.createElement('b'); time.textContent = new Date().toTimeString().slice(0, 8); by.textContent = who; by.className = who; line.append(time, by, what); list.prepend(line); while (list.children.length > 7) list.lastChild!.remove(); if (sign) mark = sign
    },
    clear() { past = [] },
    /** A frame was drawn. It counts also while the view is closed, so that it shows the last seconds at once. */
    frame: speed.frame,
    draw(now: number, { live, on, linked, known, heard, story, next, mood, laser, zones, lost, flashes }: DebugNow) {
      const light = zones.reduce((s, z) => s + z.light, 0); brightest = Math.max(light, brightest * .9995, .5); const whole = Math.floor(live.beat)
      past.push({ t: now, bass: heard?.sound.bass ?? 0, mid: heard?.sound.mid ?? 0, high: heard?.sound.high ?? 0, hit, beat: on && whole !== lastBeat, level: on ? live.level : -1, light: light / brightest, lost, mark }); hit = ''; mark = ''; lastBeat = whole; while (past.length && past[0].t < now - BACK) past.shift()
      const room = (box.parentElement?.clientHeight ?? 999) - 224, W = box.clientWidth - 24, H = room < 360 ? 222 : 364 /* a phone has no room for what comes last */, sharp = devicePixelRatio; list.hidden = room < H + 60; speed.draw(now, W); if (canvas.width !== Math.round(W * sharp) || canvas.height !== Math.round(H * sharp)) { canvas.width = Math.round(W * sharp); canvas.height = Math.round(H * sharp); canvas.style.height = `${H}px` } g.setTransform(sharp, 0, 0, sharp, 0, 0); g.clearRect(0, 0, W, H)
      const half = Math.floor(W * .5) - 8, right = half + 16, rest = W - right

      // what arrives
      word('What arrives', 0, 11, COLOURS.ink, 'left', true); const db = heard ? 20 * Math.log10(heard.rms + 1e-6) : -Infinity; word(!heard ? 'no sound' : db < -110 ? 'silence' : `${db.toFixed(0)} dB`, half, 11, COLOURS.soft, 'right')
      const each = half / BANDS; for (let b = 0; b < BANDS; b++) { const v = heard ? Math.max(0, Math.min(1, (heard.db[b] + 75) / 60)) : 0, h = v * 58; g.fillStyle = '#ffeadb14'; g.fillRect(b * each, 18, each - 2, 58); g.fillStyle = b < 7 ? COLOURS.bass : b < 9 ? COLOURS.soft : b < 17 ? COLOURS.mid : b < 20 ? COLOURS.soft : COLOURS.high; g.fillRect(b * each, 76 - h, each - 2, h) }

      // what it makes of it
      word('What it understands', right, 11, COLOURS.ink, 'left', true)
      word(known ? `${live.bpm.toFixed(1)} beats, rekordbox` : linked ? `${live.bpm.toFixed(1)} beats, from Link` : heard?.follows ? `${heard.follows.toFixed(1)} beats a minute` : live.known ? `${live.bpm.toFixed(1)} beats, by hand` : 'no beat yet', right, 28, known || linked || heard?.follows ? COLOURS.good : COLOURS.soft); word(heard && !linked && !known ? `${Math.round(heard.sure * 100)} % sure` : '', W, 28, heard && heard.sure >= SURE ? COLOURS.good : COLOURS.soft, 'right')
      for (let i = 0; i < 4; i++) { g.fillStyle = on && i === whole ? COLOURS.bass : '#ffeadb1f'; g.fillRect(right + i * rest / 4, 34, rest / 4 - 3, 6) }
      word(`Strength ${Math.round((heard?.strength ?? 0) * 100)} %`, right, 55, COLOURS.ink); word(on ? story.at(-1)?.name ?? '' : 'not playing', W, 55, COLOURS.ink, 'right', true); bar(right, 60, rest, 7, heard?.strength ?? 0, COLOURS.bass); g.fillStyle = COLOURS.ink; for (const s of STEPS) g.fillRect(right + s * rest - .5, 58, 1.5, 11)
      if (heard) { const p = heard.parts; word(`loud ${Math.round(p.loudness * 100)}  bass ${Math.round(p.bass * 100)}  treble ${Math.round(p.treble * 100)}`, right, 81, COLOURS.soft); if (heard.gap > 0) word(`no bass for ${heard.gap.toFixed(1)} s`, W, 81, COLOURS.held, 'right') }

      // the last seconds
      const x = (t: number) => W - (now - t) / BACK * W, rows = [['bass', 98, 30], ['mid', 131, 22], ['high', 156, 18]] as const
      for (const m of past) if (m.beat) { g.fillStyle = '#ffeadb40'; g.fillRect(x(m.t), 92, 1, 128) }
      const curve = (from: number, height: number, colour: string, of: (m: Moment) => number) => { if (past.length < 2) return; g.fillStyle = colour; g.beginPath(); g.moveTo(x(past[0].t), from + height); for (const m of past) g.lineTo(x(m.t), from + height - of(m) * height); g.lineTo(x(past[past.length - 1].t), from + height); g.fill() }
      for (const [k, from, height] of rows) { curve(from, height, `${COLOURS[k]}b0`, m => m[k]); word({ bass: 'Bass, bright marks on the beat', mid: 'Middle', high: 'Treble' }[k], 2, from + 10, COLOURS.ink) }
      for (const m of past) { if (m.hit) { const on = m.hit === 'on'; g.fillStyle = on ? COLOURS.ink : '#ffeadb66'; g.fillRect(x(m.t) - 1, on ? 92 : 94, 3, on ? 5 : 3) } }
      let free = Infinity; for (let i = past.length - 1; i >= 0; i--) { const { mark: said, t } = past[i], from = Math.min(W - 24, x(t)); if (!said || from <= 178) continue; g.font = '700 12px "Familjen Grotesk",system-ui,sans-serif'; if (from + g.measureText(said).width + 4 > free) continue; word(said, from, 108, COLOURS.ink, 'left', true); free = from } // the newest first: a word that would lie on it has to go
      curve(178, 38, `${COLOURS.light}b0`, m => m.light); word('Light on the stage', 2, 188, COLOURS.ink); g.fillStyle = COLOURS.held; for (const m of past) if (m.lost > .02) g.fillRect(x(m.t), 178, 2, m.lost * 38)

      // the chapters of the last minutes, with their colours
      const newest = story.at(-1), bars = Math.floor(live.since / 4); word('The song so far', 0, 238, COLOURS.ink, 'left', true); word(on && newest ? `${newest.name} for ${bars} bar${bars === 1 ? '' : 's'}${live.building ? ', building up' : ''}${next ? `. ${next.name} in ${next.bars}` : ''}` : '', W, 238, COLOURS.soft, 'right')
      story.forEach((c, i) => {
        const until = story[i + 1]?.at ?? now, left = Math.max(0, W - (now - c.at) / SONG * W), wide = W - (now - until) / SONG * W - left; if (wide <= 0) return
        c.colours.forEach((colour, n) => { g.fillStyle = colour; g.fillRect(left, 245 + [0, 12, 18][n], Math.max(1, wide - 1), [12, 6, 4][n]) }); g.font = '700 11px system-ui,sans-serif'; if (wide > g.measureText(c.name).width + 8) { g.lineWidth = 3; g.strokeStyle = '#1a0914'; g.textAlign = 'left'; g.strokeText(c.name, left + 4, 256); g.fillStyle = COLOURS.ink; g.fillText(c.name, left + 4, 256) }
        if (c.build) { g.fillStyle = COLOURS.ink; g.fillRect(left + wide - 4, 245, 2, 22) }
      })
      word(on ? live.moment >= 0 || live.safe ? live.program : `${live.program}, colours ${mood}` : '', 0, 282, COLOURS.soft); word(!on ? '' : laser ? `Laser: ${laser.pattern}, ${laser.pattern === 'Liquid sky' || laser.pattern === 'Tunnel' ? '' : `${laser.beams} beams, `}${Math.round(laser.bright * 100)} %` : 'Laser dark', W, 282, COLOURS.soft, 'right')

      // what the lights do
      word('What the lights do', 0, 302, COLOURS.ink, 'left', true); word(lost > .02 ? `The flash limit of ${flashes} a second takes ${Math.round(lost * 100)} % away` : `Within the flash limit of ${flashes} a second`, W, 302, lost > .02 ? COLOURS.held : COLOURS.soft, 'right')
      const cols = 4, w = W / cols; zones.slice(0, 8).forEach((z, i) => { const zx = i % cols * w, zy = 310 + Math.floor(i / cols) * 27; word(z.name, zx, zy + 9, COLOURS.soft); bar(zx, zy + 13, w - 8, 6, Math.sqrt(z.light / 3), COLOURS.light) })
    },
  }
}
export type DebugView = ReturnType<typeof debugView>
