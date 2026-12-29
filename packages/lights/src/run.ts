// Every pixel of every fixture gets a colour each frame, exactly like a DMX frame:
// run() fills an 8-bit RGB buffer, the viewer draws it, and incoming DMX could fill the same buffer instead.
import type { Program } from '@stage/core'
import { max, min } from './colour.ts'
import { pattern, PATTERN_MODES, SIGN_AUTO, signs } from './patterns.ts'
import type { PatternLook } from './patterns.ts'
import type { Pixel } from './pixels.ts'

/** Finds a program by name, or gives -1. */
export const byName = (programs: Program[], name: string) => programs.findIndex(p => p.name === name)

/** Patterns as the program wants them, all on one clock. */
export const plainLook = (t: number, paint?: PatternLook['paint']): PatternLook => ({ paint, spirals: PATTERN_MODES[0], poles: PATTERN_MODES[0], t, spread: .5, sign: SIGN_AUTO, signT: t })

/** A program with the patterns that go on top of it. */
export function painter(P: Program, look: PatternLook) {
  const auto = PATTERN_MODES[0], spirals = look.spirals === auto ? P.spirals : look.spirals, poles = P.plain ? undefined : look.poles === auto ? P.poles : look.poles // without a pattern the poles follow the program itself
  const paint = P.plain ? undefined : look.paint
  /** The colour of one pixel at second t of the program. */
  return (p: Pixel, t: number, o: number[]) => {
    P.f(p, t, o); if (p.spiral >= 0 && !P.plain) pattern(p, look.t, o, spirals, look.spread); else if (poles && p.pole >= 0) pattern(p, look.t, o, poles, look.spread); else if (p.sign >= 0 || p.role === 'fill') signs(p, P, o, look)
    if (paint) paint(o)
  }
}

const A = [0, 0, 0], B = [0, 0, 0]
/** Fills buf (RGBA bytes, display values) and spill (linear light per zone). Fades from program a to b by m. */
export function run(px: Pixel[], a: Program, b: Program, m: number, t: number, level: number, buf: Uint8Array, spill: Float32Array, look: PatternLook = plainLook(t)) {
  spill.fill(0); const one = painter(a, look), two = painter(b, look)
  for (let i = 0; i < px.length; i++) {
    const p = px[i]; if (p.role === 'laser') continue
    if (m < 1) one(p, t, A); if (m > 0) two(p, t, B)
    for (let c = 0; c < 3; c++) {
      const v = min(1, max(0, m <= 0 ? A[c] : m >= 1 ? B[c] : A[c] + (B[c] - A[c]) * m)) * level
      buf[i * 4 + c] = v * 255 + .5 | 0; spill[p.z8 * 3 + c] += v * v * (p.weight || 0)
    }
  }
}
