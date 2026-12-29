// Patterns for spirals, wound poles and round signs. An effect shapes the colour that the program gives, pixel by pixel.
import type { Program, Theme } from '@stage/core'
import { PI, abs, comet, cos, exp, floor, fract, hash, hue, max, min, sat, sin, smooth, wave } from './colour.ts'
import type { Colour } from './colour.ts'
import type { Pixel } from './pixels.ts'

type Pattern = (p: Pixel, t: number) => number[]
export interface SignLook { mode: string; dir: number }
/** What someone chose for the patterns, with their own clocks. */
export interface PatternLook { spirals: string; poles: string; t: number; spread: number; sign: SignLook[]; signT: number; /** The colours of a theme, see Theme. */ paint?: Theme['paint'] }

// ---- Spirals: each one is a coil of pixels, as in the flowers of Why Not. An effect shapes the colour that the program gives, pixel by pixel. ----
// f(p, t) returns brightness and how far to lean towards the flower's second colour; p.u runs along the wire from the centre (0) to the rim (1).
const K = [0, 0], two = (k: number, q: number) => { K[0] = k; K[1] = q; return K }
export const SPIRAL_FX: Record<string, Pattern> = {
  Wash: (p, t) => two(.72 + .28 * wave(t * .16), wave(t * .07)), // the whole flower in one colour, breathing
  Grow: (p, t) => { const c = fract(t * .16) * 1.5, head = min(1, c * 1.12), on = p.u < head ? 1 : 0, out = c > 1.12 ? 1 - (c - 1.12) / .38 : 1; return two((.05 + on * .75 + (c < 1 ? 1.1 * comet(head - p.u, .05) * on : 0)) * max(.05, out), p.u) }, // a spiral growing from the inside out
  Unwind: (p, t) => { const c = fract(t * .13) * 2, d = c < 1 ? c - p.u : p.u - (c - 1); return two(.05 + (d > 0 ? .8 + .5 * comet(d, .06) : 0), c < 1 ? .1 : .9) }, // grows out in one colour, then empties from the centre
  Chase: (p, t) => { const d = fract(t * .3 - p.u * 1.25), e = exp(-d * 5.5); return two(.1 + 1.05 * e, 1 - e) }, // light running along the wire
  Ripple: (p, t) => { const w = wave(p.rad * 1.6 - t * .42); return two(.1 + .95 * w * w * w, 1 - p.rad) }, // rings from the centre outwards
  Rings: (p, t) => { let d = abs(p.rad * 5.4 - 1 - fract(t * .22) * 5); d = min(d, 5 - d); const v = smooth(.95, 0, d); return two(.08 + v, p.rad) }, // one turn of the spiral after another, after the old show's ring material
  Spokes: (p, t) => { const w = wave(p.ang * 8 - t * .4); return two(.06 + 1.05 * w * w * w, 0) }, // eight turning rays, after the old show's "rotating spoke"
  Pinwheel: (p, t) => { const w = wave(p.ang * 4 + p.rad * .5 - t * .5); return two(.12 + .9 * smooth(.35, .75, w), p.rad) }, // turning blades
  Swirl: (p, t) => { const w = wave(p.ang * 2 - p.rad * 1.6 - t * .32); return two(.3 + .7 * w, 1 - w) }, // two curved arms in two colours
  Bloom: (p, t) => { const open = .22 + .86 * smooth(.08, .8, wave(t * .11)), edge = open * (.8 + .2 * cos(p.ang * 8 * 2 * PI)); return two(.07 + .93 * (1 - smooth(edge - .1, edge + .07, p.rad)), smooth(0, 1, p.rad / open)) }, // petals opening and closing
  Twinkle: (p, t) => { const h = hash(p.id * 1.31), v = max(0, sin(t * (.6 + h) * 1.6 + h * 40)) ** 10; return two(.2 + 1.1 * v, v) }, // slow sparks over a glow
  Rainbow: (p, t) => two(.95, -1 - fract(p.u * .9 - t * .13 + p.spiral * .09)), // a value below -1 asks for a hue
}
// The same patterns on poles. The strip is wound round the pole, so v runs along the wire from the foot (0) to the top (1), and turn counts the revolutions.
export const POLE_FX: Record<string, Pattern> = {
  Wash: SPIRAL_FX.Wash,
  Grow: (p, t) => { const v = 1 - p.u, c = fract(t * .13) * 1.5, head = min(1, c * 1.12), on = v < head ? 1 : 0, out = c > 1.12 ? 1 - (c - 1.12) / .38 : 1; return two((.28 + on * .7 + (c < 1 ? 1.1 * comet(head - v, .04) * on : 0)) * max(.4, out), v) }, // winds up the leg
  Unwind: (p, t) => { const v = 1 - p.u, c = fract(t * .11) * 2, d = c < 1 ? c - v : v - (c - 1); return two(.28 + (d > 0 ? .75 + .5 * comet(d, .05) : 0), c < 1 ? .1 : .9) },
  Chase: (p, t) => { const d = fract(t * .42 + p.u * 3), e = exp(-d * 5.5); return two(.28 + 1.05 * e, 1 - e) }, // three lights running along the wire, round and round the leg
  Ripple: (p, t) => { const w = wave((1 - p.u) * 1.6 - t * .42); return two(.28 + .9 * w * w * w, p.u) },
  Rings: (p, t) => { const n = floor((1 - p.u) * p.turns), at = floor(t * 3) % max(4, p.turns), d = (at - n + p.turns) % p.turns; return two(.28 + (d < 1 ? 1 : d < 2 ? .4 : d < 3 ? .15 : 0), n / p.turns) }, // one turn after another
  Spokes: (p, t) => { const w = wave(p.u * p.turns - t * .4); return two(.28 + w * w * w, 0) }, // a lit side that turns round the leg
  Pinwheel: (p, t) => { const w = wave(p.u * (p.turns - 1.5) - t * .5); return two(.28 + .9 * smooth(.4, .75, w), p.u) }, // a ribbon that also climbs, like a barber's pole
  Swirl: (p, t) => { const w = wave(p.u * 2.5 + t * .3); return two(.3 + .7 * w, 1 - w) }, // two colours chasing each other up the wire
  Bloom: (p, t) => { const open = .06 + .5 * smooth(.08, .8, wave(t * .11)), d = abs(p.u - .5); return two(.28 + .85 * (1 - smooth(open - .06, open + .04, d)), smooth(0, .5, d)) }, // opens from the middle of the leg
  Twinkle: SPIRAL_FX.Twinkle,
  Rainbow: (p, t) => two(.95, -1 - fract(p.u * 1.3 + t * .13 + p.pole * .07)),
}
const FX = Object.keys(SPIRAL_FX), GOLDEN = [1, .62, .12], CREAM = [1, .8, .6], ROSY = [1, .1, .5]
export const PATTERN_MODES = ['With the program', ...FX, 'All different']
export function pattern(p: Pixel, t: number, o: Colour, name: string | undefined, spread: number) {
  const b = max(o[0], o[1], o[2]); if (b < .01) return; const n = p.pole >= 0 ? p.pole : p.spiral, T0 = t - n * spread * .9 + 60, fx = name === 'All different' ? FX[(n * 5 + floor(t / 9)) % FX.length] : name
  const [k, q] = ((p.pole >= 0 ? POLE_FX : SPIRAL_FX)[fx!] ?? SPIRAL_FX.Wash)(p, T0), g = (.45 + .55 * min(1, b)) * k; if (q <= -1) return hue(o, -q - 1, g)
  lean(o, b, q, g)
}
function lean(o: Colour, b: number, q: number, g: number) { // mixes in a second colour that stands out against the first
  const c = o[0] > .75 * b && o[1] > .4 * b ? ROSY : o[2] > .6 * b && o[0] < .7 * b ? CREAM : GOLDEN, m = sat(q) * .8; for (let i = 0; i < 3; i++) o[i] = (o[i] / b + (c[i] - o[i] / b) * m) * g
}

/** What the laser can draw; packages/renderer/src/laser-beams.ts has their shapes. */
export const LASER_PATTERNS = ['Fan', 'Wave', 'Cone', 'Scissors', 'Cross', 'Liquid sky', 'Tunnel']
export const LASER_COLORS: [string, string][] = [['#30ff60', 'Green'], ['#ff2030', 'Red'], ['#2a5aff', 'Blue'], ['#ff2ad0', 'Pink'], ['#20e0d0', 'Turquoise'], ['#ffb020', 'Amber'], ['#ffffff', 'White'], ['rainbow', 'Rainbow']]
/** Patterns that turn until somebody picks another rotation. The others don't. */
export const LASER_TURNS: Record<string, number> = { Cone: -30, Cross: -25 }
/** How far its sliders go. turn: degrees a second that a pattern turns round its middle, clockwise as the audience sees it. */
export const LASER_RANGES = { beams: { min: 1, max: 40, step: 1 }, spread: { min: 5, max: 150, step: 1 }, tilt: { min: -35, max: 35, step: 1 }, turn: { min: -180, max: 180, step: 5 }, speed: { min: 0, max: 3, step: .1 }, bright: { min: 0, max: 1.5, step: .05 } }

/** How far the sliders for the light programs go, and where they stand at first. wires: spirals and poles. turn: how far one of them is behind the one before. */
export const LIGHT_RANGES = { bright: { min: 0, max: 1, step: .01, opens: 1 }, speed: { min: 0, max: 2, step: .05, opens: 1 }, wires: { min: 0, max: 3, step: .05, opens: 1 }, turn: { min: 0, max: 1, step: .05, opens: .5 }, sign: { min: 0, max: 3, step: .05, opens: 1 } }

// Round signs, in two parts: 0 is the logo, 1 the edge. v runs once round it in the chosen direction, from the top; the edge has more lights chasing than the logo.
export const SIGN_FX: Record<string, (p: Pixel, t: number, v: number) => number[]> = {
  Wash: SPIRAL_FX.Wash,
  Chase: (p, t, v) => { const d = fract((t * .22 - v) * (p.sign ? 4 : 2)), e = exp(-d * 3.4); return two(.2 + 1.05 * e, 1 - e) }, // lights with a tail, round and round
  'Fill up': (p, t, v) => { const c = fract(t * .15) * 1.5, head = min(1, c * 1.12), on = v < head ? 1 : 0, out = c > 1.12 ? 1 - (c - 1.12) / .38 : 1; return two((.18 + on * .7 + (c < 1 ? .6 * comet(head - v, .04) * on : 0)) * max(.1, out), v) }, // lights up once round, then fades
  'Two colours': (p, t, v) => two(.9, smooth(.35, .65, wave(v - t * .18))), // two halves in two colours, turning
  Steps: (p, t, v) => { const m = ((floor(v * 16 + .5) - floor(t * 5)) % 4 + 4) % 4; return two(m === 0 ? 1.1 : m === 3 ? .45 : .18, m ? 1 : 0) }, // ray by ray, every fourth one lit
  Pulse: (p, t) => { const e = exp(-fract(t * .8 - p.out * .45) * 3.2); return two(.2 + e, 1 - e) }, // beats from the middle outwards
  Twinkle: SPIRAL_FX.Twinkle,
  Rainbow: (p, t, v) => two(.95, -1 - fract(v - t * .16 + 1)),
}
export const SIGN_MODES = ['With the program', ...Object.keys(SIGN_FX)], SIGN_AUTO: SignLook[] = [{ mode: SIGN_MODES[0], dir: 1 }, { mode: SIGN_MODES[0], dir: -1 }] // logo clockwise, edge the other way
const signOf = (P: Program, part: number, look: PatternLook) => P.sign && (look.sign[part].mode === SIGN_MODES[0] ? P.sign[part % P.sign.length] : look.sign[part].mode)
export function signs(p: Pixel, P: Program, o: Colour, look: PatternLook) {
  if (p.role === 'fill') { if (['Chase', 'Steps', 'Fill up'].includes(signOf(P, 0, look) || '')) for (let i = 0; i < 3; i++) o[i] *= .75; return } // the filled areas step back so that the running lights stand out
  const fx = p.sign >= 0 && signOf(P, p.sign, look), b = max(o[0], o[1], o[2]); if (!fx || b < .01) return; const v = look.sign[p.sign].dir > 0 ? p.round : (1 - p.round) % 1
  const [k, q] = SIGN_FX[fx](p, look.signT + 60, v); if (q <= -1) hue(o, -q - 1, k); else lean(o, b, q, (.45 + .55 * min(1, b)) * k)
}
