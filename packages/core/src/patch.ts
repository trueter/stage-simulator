// Lengths, pixel counts and a proposed DMX patch.
import { outline } from './geometry.ts'
import type { Fixture } from './types.ts'

/** Gives every fixture its pixels and its address, and returns the number of universes. */
export function patch(fixtures: Fixture[], pixelsPerMetre: number) {
  let uni = 1, ch = 1; const last = (f: Fixture) => f.kind === 'machine' ? 2 : f.kind === 'laser' ? 1 : 0 // a new machine moves no light
  const lines = fixtures.filter(f => f.kind === 'line').sort((a, b) => +!!a.last - +!!b.last), single = fixtures.filter(f => f.kind !== 'line').sort((a, b) => last(a) - last(b))
  for (const f of fixtures) {
    const p = outline(f); f.len = 0
    for (let i = 1; i < p.length; i++) f.len += p[i].distanceTo(p[i - 1])
    f.px = f.kind === 'line' ? f.count ?? Math.max(1, Math.round(f.len * (f.density ?? pixelsPerMetre))) : f.kind === 'machine' ? 0 : 1; f.channels ??= f.kind === 'machine' ? f.uses!.length : f.px * 3
  }
  // Single lights and machines come first and share a universe. Pixel strips follow: a line that does not fit moves to a fresh
  // universe, but the segments of one strip stay in sequence because they are one physical strip.
  // One universe holds 170 whole RGB pixels (510 channels).
  for (const f of single) { ch += f.reserve ?? 0; if (ch + f.channels > 513) { uni++; ch = 1 } f.universe = f.lastUniverse = uni; f.address = ch; ch += f.channels }
  let run: string | null = null, own: boolean | undefined = false
  if (lines.length && single.length) uni++; ch = 1
  for (const f of lines) {
    const room = () => Math.floor((511 - ch) / 3), sameRun = f.run && f.run === run
    if (room() < 1 || (f.run && !sameRun && ch > 1) || (!sameRun && room() < Math.min(f.px, 170))) { uni++; ch = 1 }
    if (!f.run && run) { if (ch > 1) uni++; ch = 1 }
    if ((f.own || own) && ch > 1) { uni++; ch = 1 } own = f.own // has a universe to itself
    run = f.run ?? null; f.universe = uni; f.address = ch
    let px = f.px; while (px > room()) { px -= room(); uni++; ch = 1 }
    ch += px * 3; f.lastUniverse = uni
  }
  return uni
}
