// Compares two folders that `pnpm replay` has written, such as the one from before a change and the one from after it.
import type { Colours, Light, Numbers, Run } from './numbers.ts'

export interface Picture { wide: number; high: number; pixels: Uint8Array }
/** share: how many points differ at all, 0 to 1. most: the largest step of a colour, 0 to 255. shown: the new picture in dark grey, with every difference in white. */
export function comparePictures(before: Picture, after: Picture): { share: number; most: number; shown: Uint8Array } | null {
  if (before.wide !== after.wide || before.high !== after.high) return null
  const a = before.pixels, b = after.pixels, shown = new Uint8Array(b.length); let other = 0, most = 0
  for (let i = 0; i < b.length; i += 3) {
    const step = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])), grey = (b[i] + b[i + 1] + b[i + 2]) / 12; if (step) { other++; most = Math.max(most, step) }
    shown.fill(step ? Math.min(255, 90 + step * 3) : grey, i, i + 3)
  }
  return { share: other * 3 / b.length, most, shown }
}

/** What has changed in one run, in words, or nothing. */
export interface RunChange { name: string; what: string[] }
/** The colours of one run: its moments, one after the other, each with every pixel of the stage. */
interface Side { numbers: Numbers; colours: Colours }

export function compareNumbers(before: Side, after: Side): { lights: string[]; runs: RunChange[]; same: number } {
  const was = new Map(before.numbers.lights.map(l => [l.id, l])), is = new Map(after.numbers.lights.map(l => [l.id, l])), lights: string[] = []
  for (const l of before.numbers.lights) if (!is.has(l.id)) lights.push(`${l.label} is gone`)
  const both: [Light, Light][] = []; for (const l of after.numbers.lights) { const old = was.get(l.id); if (!old) lights.push(`${l.label} is new, ${pixels(l.count)}`); else if (old.count !== l.count) lights.push(`${l.label} has ${pixels(l.count)}, not ${old.count}`); else both.push([old, l]) }
  const runs: RunChange[] = []; let same = 0
  before.numbers.runs.forEach(r => { if (!after.numbers.runs.some(n => n.name === r.name)) runs.push({ name: r.name, what: ['is gone'] }) })
  after.numbers.runs.forEach((run, i) => { const k = before.numbers.runs.findIndex(r => r.name === run.name); if (k < 0) { runs.push({ name: run.name, what: ['is new'] }); return } const what = compareRun(before.numbers.runs[k], run, before.colours[k], after.colours[i], both); if (what.length) runs.push({ name: run.name, what }); else same++ })
  return { lights, runs, same }
}
const pixels = (n: number) => `${n} pixel${n === 1 ? '' : 's'}`, percent = (v: number) => v < .01 ? 'under 1 %' : `${Math.round(v * 100)} %`

function compareRun(before: Run, after: Run, a: Uint8Array, b: Uint8Array, both: [Light, Light][]): string[] {
  const what: string[] = [], n = Math.min(before.moments.length, after.moments.length), wideA = a.length / before.moments.length, wideB = b.length / after.moments.length, groups = new Map<string, { other: number; all: number }>(); let first = -1, most = 0
  for (const [old, light] of both) {
    const g = groups.get(light.group) ?? { other: 0, all: 0 }; groups.set(light.group, g); g.all += light.count * n
    for (let m = 0; m < n; m++) for (let p = 0; p < light.count; p++) {
      let step = 0; for (let c = 0; c < 3; c++) step = Math.max(step, Math.abs(a[m * wideA + (old.first + p) * 3 + c] - b[m * wideB + (light.first + p) * 3 + c]))
      if (step) { g.other++; most = Math.max(most, step); if (first < 0 || after.moments[m].t < first) first = after.moments[m].t }
    }
  }
  if (first >= 0) { const list = [...groups].filter(([, g]) => g.other).sort((x, y) => y[1].other / y[1].all - x[1].other / x[1].all); what.push(`other colours from second ${first} on, by up to ${most} of 255: ${list.slice(0, 5).map(([name, g]) => `${name} ${percent(g.other / g.all)} of the time`).join(', ')}${list.length > 5 ? ` and ${list.length - 5} more` : ''}`) }
  if (before.moments.length !== after.moments.length) what.push(`lasts ${after.moments.at(-1)?.t} seconds, not ${before.moments.at(-1)?.t}`)
  const laser = (r: Run) => r.moments.slice(0, n).map(m => JSON.stringify([m.laser ?? null])), old = laser(before), now = laser(after), at = now.findIndex((l, i) => l !== old[i]); if (at >= 0) what.push(`another laser from second ${after.moments[at].t} on`)
  if (JSON.stringify(before.said) !== JSON.stringify(after.said)) { const k = after.said.findIndex((s, i) => JSON.stringify(s) !== JSON.stringify(before.said[i])), say = (s: Run['said'][number] | undefined) => s ? `"${s.what}" at ${s.t} s` : 'nothing', i = k < 0 ? after.said.length : k; what.push(`the show decides otherwise: ${say(after.said[i])}, before ${say(before.said[i])}`) }
  if (before.flashes !== after.flashes) what.push(`at most ${after.flashes} flashes a second, before ${before.flashes}`)
  if (before.dark !== after.dark) what.push(`dark for ${after.dark} seconds, before ${before.dark}`)
  return what
}
