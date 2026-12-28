// Plays the lights of a stage without drawing them, faster than real time, and writes down what every pixel does. The page and the Unreal app run the same code (packages/lights), so these are the colours of both.
import { buildStage } from '@stage/core'
import type { StageDefinition } from '@stage/core'
import { createLimiter, createListener, createLivePlay, createTestBeat, EVENING, FLASHES, lightPoints, pixelMap, run } from '@stage/lights'
import type { Pixel, SongParts, TestPart } from '@stage/lights'
import { watcher } from '../../packages/lights/test/flashes.ts'

/** seconds: how long each light program is watched. every: how often the colours are written down. pace: frames in a second, as many as the app makes. rate: samples in a second of the made-up song. */
export const REPLAY = { seconds: 12, every: .5, pace: 40, rate: 24_000, bpm: 126 }
/** A made-up song with all chapters, so that a show has to rest, build and drop. */
const SONG: TestPart[] = ([['intro', 8, 0, .1, 0, .3, 0], ['groove', 24, .75, .25, .35, .25, 0], ['break', 8, 0, .05, 0, .3, 0], ['build', 8, 0, .1, 0, .3, 1], ['drop', 24, 1, .5, .7, .4, 0], ['end', 8, 0, 0, 0, .1, 0]] as const).map(([name, bars, kick, hat, bass, pad, rise]) => ({ name, bars, kick, hat, bass, pad, rise }))

/** What the lights do at one moment. zones: red, green and blue of the light in each part of the stage, 0 to 1. lost: the share of the light that the flash limiter takes away. */
export interface Moment { t: number; shows: string; zones: Record<string, number[]>; lost: number; bpm?: number; colours?: number[][]; laser?: { pattern: string; beams: number; bright: number; colour: number[] } | null }
/** said: what the show noted in its list, with the second. flashes: the most flashes in one second in any part. dark: seconds without any light. */
export interface Run { name: string; moments: Moment[]; said: { t: number; what: string }[]; flashes: number; dark: number }
/** One light: its first pixel in the colours, and how many it has. */
export interface Light { id: string; label: string; group: string; first: number; count: number }
export interface Numbers { stage: string; every: number; lights: Light[]; runs: Run[] }
/** The colours of every pixel at every moment of each run, three bytes a pixel, one moment after the other. */
export type Colours = Uint8Array[]

const short = (v: number) => Math.round(v * 1e4) / 1e4

/** songs: made by `pnpm rekordbox --out`, to play instead of the made-up one. only: a part of the name of a run. */
export function numbersOf(def: StageDefinition, { songs = [], only = '' }: { songs?: SongParts[]; only?: string } = {}): { numbers: Numbers; colours: Colours } {
  const stage = buildStage(def), px = pixelMap(stage), programs = def.show?.programs ?? EVENING, plan = def.show?.live, runs: Run[] = [], colours: Colours = [], zones = stage.zones.map(z => z.id); lightPoints(px, stage)
  const total = zones.map((_, z) => px.reduce((s, p) => s + (p.z8 === z && p.role !== 'laser' ? p.weight ?? 0 : 0), 0) || 1), groups = zones.map((_, z) => px.filter(p => p.z8 === z && p.role !== 'laser').map(p => p.id)).filter(g => g.length)
  /** Plays frame by frame for so many seconds. frame: fills the pixels, and says what a moment has beside its colours. */
  function play(name: string, seconds: number, frame: (t: number, buf: Uint8Array, spill: Float32Array) => () => Omit<Moment, 't' | 'zones' | 'lost'>, said: Run['said'] = []) {
    if (!name.toLowerCase().includes(only.toLowerCase())) return
    const buf = new Uint8Array(px.length * 4), spill = new Float32Array(24), limiter = createLimiter(), flashes = watcher(groups, i => px[i].weight ?? 0), moments: Moment[] = [], kept: Uint8Array[] = [], often = Math.round(REPLAY.every * REPLAY.pace); let dark = 0
    for (let i = 0; i <= seconds * REPLAY.pace; i++) {
      const t = i / REPLAY.pace, says = frame(t, buf, spill); limiter.apply(px, buf, spill, t, FLASHES.opens); flashes.see(buf, t); if (spill.every(v => v === 0)) dark += 1 / REPLAY.pace
      if (i % often) continue
      moments.push({ t, ...says(), lost: short(limiter.lost), zones: Object.fromEntries(zones.map((z, n) => [z, [0, 1, 2].map(c => short(spill[n * 3 + c] / total[n]))])) }); kept.push(rgb(px, buf))
    }
    runs.push({ name, moments, said, flashes: flashes.most(), dark: short(dark) }); colours.push(joined(kept))
  }
  for (const p of programs) play(p.name, REPLAY.seconds, (t, buf, spill) => { run(px, p, p, 1, t, 1, buf, spill); return () => ({ shows: p.name }) })
  if (plan) {
    const live = (name: string, seconds: number, begin: (l: ReturnType<typeof createLivePlay>, listener: ReturnType<typeof createListener>) => (t: number) => void) => {
      const l = createLivePlay(plan, programs), said: Run['said'] = []; let now = 0; const listener = createListener(plan, l, n => { said.push({ t: short(now), what: n.what }) }, () => {}); l.begin(programs[0].name); const before = begin(l, listener)
      play(name, seconds, (t, buf, spill) => {
        now = t; before(t); l.step(t); l.draw(px, 1, buf, spill)
        return () => { const n = l.now, beam = l.laser(FLASHES.opens); return { shows: n.program, bpm: short(n.bpm), colours: n.colours.map(c => c.map(short)), laser: beam && { pattern: beam.pattern, beams: beam.beams, bright: short(beam.bright), colour: beam.colour.map(short) } } }
      }, said)
    }
    plan.levels.forEach((level, i) => level.looks.forEach((look, k) => live(`Live: ${level.name}, ${look.name}`, REPLAY.seconds, l => { l.press('bpm', REPLAY.bpm, 0); l.press('level', i, 0); l.press('look', k, 0); return () => {} })))
    plan.moments.forEach((moment, i) => live(`Live: ${moment.name}`, REPLAY.seconds, l => { l.press('bpm', REPLAY.bpm, 0); l.press('moment', i, 0); return () => {} }))
    if (!songs.length) live('Live: a made-up song', SONG.reduce((s, p) => s + p.bars, 0) * 240 / REPLAY.bpm, (_, listener) => {
      const beat = createTestBeat(REPLAY.rate, REPLAY.bpm, SONG), lot = REPLAY.rate / REPLAY.pace; listener.begin('the made-up song', 0); return t => { if (t > 0) listener.feed(beat.next(lot), REPLAY.rate, t) }
    })
    songs.forEach((song, i) => live(`Live: song ${i + 1}, ${song.name}`, Math.ceil(song.parts.at(-1)?.until ?? 0), (_, listener) => { listener.begin('a song', 0); if (!listener.know(song, 'rekordbox')) throw new Error(`The parts of "${song.name}" are not enough for a show.`); return t => { listener.play(t, t) } }))
  }
  return { numbers: { stage: def.id, every: REPLAY.every, lights: stage.fixtures.flatMap(f => f.px && f.kind !== 'laser' ? [{ id: f.id, label: f.label, group: f.group, first: f.first ?? 0, count: f.px }] : []), runs }, colours }
}
function rgb(px: Pixel[], buf: Uint8Array) { const out = new Uint8Array(px.length * 3); for (let i = 0; i < px.length; i++) if (px[i].role !== 'laser') for (let c = 0; c < 3; c++) out[i * 3 + c] = buf[i * 4 + c]; return out }
function joined(list: Uint8Array[]) { const out = new Uint8Array(list.reduce((s, a) => s + a.length, 0)); let at = 0; for (const a of list) { out.set(a, at); at += a.length } return out }
