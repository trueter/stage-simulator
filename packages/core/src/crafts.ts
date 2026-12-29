// What stands, hangs and flies on the island of a theme: woven chairs, racks of winnowing baskets, lamps woven from bamboo, paper lanterns with long tails and others that rise into the sky, the lights of a temple fair, a small shop, and beer and tissues for the tables. All in coloured pieces without textures, so the page and the Unreal app take them from here.
import type { Crafts, Point3 } from './types.ts'

/** Lanterns that fly up: how far, how many metres below the sea they begin, and how long it takes. packages/renderer/src/materials.ts moves them, and growth_material in ground.py of the app. */
export const RISE = { high: 62, below: 2, seconds: 125 }

type Colour = readonly number[]
/** What growthOf builds with. corner: a point, where it faces, its colour as light and its sway, see Growth in island.ts. next: what comes now is lit as another piece. */
export interface Tools {
  corner(at: number[], face: number[], colour: Colour, sway: number): void;
  tube(rings: [Point3, number, number][], sides: number, colour: (i: number) => Colour): void;
  box(at: Point3, to: Point3, turned: number, colour: Colour, shines?: number): void;
  next(): void;
  /** 0 to 1, always the same row of numbers. */
  r(): number;
}

const CREAM = [.8, .7, .48], BLACK = [.02, .019, .02], RATTAN = [[.56, .33, .14], [.4, .21, .08]], TEAL = [.025, .15, .22], DEEP = [.012, .05, .085], BAMBOO = [[.5, .33, .12], [.4, .25, .085]], STRAW = [.72, .5, .2], WHITE = [.86, .78, .62], GOLD = [.62, .27, .03], WARM = [1, .7, .36], STRING = [.6, .57, .5]
const DYES = [[.62, .02, .03], [.62, .02, .03], [.7, .13, .015], [.012, .27, .27], [.015, .2, .07], [.66, .03, .15], [.16, .04, .34], [.78, .42, .02], [.02, .06, .3]]
const { sin, cos, abs, min, max, floor, hypot, PI } = Math
const soft = (a: number, b: number, v: number) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** From 0 to half of `long` and back. */
const fold = (v: number, long: number) => { const k = ((v % long) + long) % long; return min(k, long - k) }

/** Blue ikat: long diamonds with a light edge and a dark heart. */
const ikat = (i: number, j: number): Colour => { const d = fold(i, 8) / 4 + fold(j, 12) / 6; return d < .3 ? TEAL : d < .68 ? WHITE : d < 1.2 ? TEAL : DEEP }
/** Reed in bands: thin black lines, small checks, and a band of diamonds. j counts from the floor. */
function reed(i: number, j: number): Colour {
  const k = (j + 5) % 30; if (k < 9) { const d = fold(i, 8) + abs(k - 4); return d === 4 || d < 2 || k === 0 || k === 8 ? BLACK : CREAM }
  if (k === 10 || k === 11 || k === 27 || k === 28) return (i + k) % 2 ? BLACK : CREAM
  return k % 3 === 0 ? BLACK : CREAM
}
/** What people weave into a basket: whether a strip shows its dye, i and j from the middle. */
const WEAVES: ((i: number, j: number) => boolean)[] = [
  (i, j) => { const a = abs(i), b = abs(j); return (a + b) % 4 < 2 && a + b < 9 || a === b }, // a flower in a diamond
  (i, j) => fold(i + j, 6) < 1 || fold(i - j, 6) < 1, // a net
  (i, j) => abs(i) === abs(j) || max(abs(i), abs(j)) === 4 || i === 0 && abs(j) > 4 || j === 0 && abs(i) > 4, // a star
  (i, j) => (floor((i + 20) / 2) + floor((j + 20) / 2)) % 2 === 0, // checks
  (i, j) => fold(i + (abs(j) % 6), 4) < 1, // zigzag
  (i, j) => { const d = (abs(i) + abs(j)) % 5; return d < 2 }, // one diamond in the other
  (i, j) => (abs(i) + abs(j)) % 3 === 0 && (i + j) % 2 === 0 || abs(i) < 2 && abs(j) < 2, // seeds
  () => false, // left plain
]

/** Letters of the signs, the beer towers and the inhaler, five rows of three dots. */
export const DOTS: Record<string, string> = { E: '111100110100111', L: '100100100100111', P: '111101111100100', H: '101101111101101', I: '111010010010111', A: '111101111101101', D: '110101101101110', G: '111100101101111', M: '101111111101101', N: '111101101101101', O: '111101101101111', R: '110101110101101', S: '111100111001111', U: '101101101101111', Y: '101101010010010', T: '111010010010010' }
const NEON = { yellow: [1, .5, .02], green: [.03, .9, .1], red: [1, .02, .03], blue: [.04, .16, 1], white: [.85, .85, 1], pink: [1, .04, .42] }, STEEL = [.05, .05, .055]

export function craft({ chairs = [], baskets = [], lanterns = [], lamps = [], posts = [], sky, fair = [], shop, table }: Crafts, { corner, tube, box, next, r }: Tools) {
  const quad = (p: number[][], n: number[], c: Colour, sway = 0) => { for (const i of [0, 1, 2, 0, 2, 3]) corner(p[i], n, c, sway) }

  // A round chair whose back runs down into its arms. Seen from its middle it looks along `turned`: 0 towards the audience, half a turn towards the stage.
  for (const [x, y, z, turned, cloth] of chairs) {
    const N = 88, CELL = .0225, SEAT = .42, blue = cloth === 'ikat', far = (j: number) => abs(j - N / 2) / N * 2 * PI /* from the middle of the back */
    const top = (j: number) => .38 + .27 * (1 - soft(1.85, 2.3, far(j))) + .25 * (1 - soft(.45, 1.5, far(j)))
    const on = (j: number, h: number, inside: number) => { const a = turned + PI + (j / N * 2 - 1) * PI, w = .31 + .06 * h - inside; return [x + sin(a) * w, y + h, z + cos(a) * w] }, out = (j: number, k: number) => { const a = turned + PI + (j / N * 2 - 1) * PI; return [sin(a) * k, .1, cos(a) * k] }
    const throwOver = (j: number) => abs(j + .5 - N / 2) < 16, shell = (j: number, i: number, inside: number): Colour => blue ? throwOver(j) && (inside || i > 13) ? ikat(j - N / 2 + 40, i) : RATTAN[i % 2] : reed(j, i)
    next(); for (const [inside, k] of [[0, 1], [.035, -1]]) for (let i = inside ? floor(SEAT / CELL) : 0; i * CELL < 1; i++) for (let j = 0, from = 0; j < N; j++) { // rows of one colour in one piece, as long as they are nearly flat
      const open = (q: number) => top(q) > i * CELL && (!inside || far(q + .5) < 2.3), colour = shell(j, i, inside); if (j + 1 < N && j + 1 - from < 4 && shell(j + 1, i, inside) === colour) continue
      if (open(from) || open(j + 1)) { const at = (q: number, h: number) => on(q, min(top(q), h * CELL), inside); quad([at(from, i), at(j + 1, i), at(j + 1, i + 1), at(from, i + 1)], out((from + j + 1) / 2, k), colour) } from = j + 1
    }
    for (let j = 0; j < N; j += 2) quad([on(j, top(j), 0), on(j + 2, top(j + 2), 0), on(j + 2, top(j + 2), .035), on(j, top(j), .035)], [0, 1, 0], blue ? RATTAN[0] : BLACK)
    next(); const G = 26, W = .325, cell = 2 * W / G, up = [0, 1, 0]; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { // the cushion
      const u = (i + .5) * cell - W, v = (j + .5) * cell - W; if (hypot(u, v) > W) continue
      quad([[0, 0], [0, 1], [1, 1], [1, 0]].map(([a, b]) => { const p = u + (a - .5) * cell, q = v + (b - .5) * cell; return [x + p * cos(turned) + q * sin(turned), y + SEAT + .05 * (1 - (p * p + q * q) / W / W), z - p * sin(turned) + q * cos(turned)] }), up, blue ? ikat(i + 3, j) : reed(j, i))
    }
  }

  for (const { at: [x, z], turned, size: [wide, deep], high, count } of baskets) { // a cloud of them on strings, below a grid of bamboo on four poles
    const place = (u: number, y: number, v: number): Point3 => [x + u * cos(turned) + v * sin(turned), y, z - u * sin(turned) + v * cos(turned)]
    for (const u of [-1, 1]) for (const v of [-1, 1]) { const foot = place(u * wide / 2, 0, v * deep / 2); tube(Array.from({ length: 13 }, (_, i) => [[foot[0], i / 12 * (high + .08), foot[2]], .042 + (i % 3 === 0 ? .008 : 0), 0] as [Point3, number, number]), 8, i => BAMBOO[i % 3 === 0 ? 1 : 0]) }
    for (const v of [-1, 1]) box(place(0, high - .05, v * deep / 2), [wide / 2 + .2, .035, .035], turned, BAMBOO[1])
    for (let i = 0, n = Math.round(wide / .24); i <= n; i++) box(place((i / n - .5) * wide, high, 0), [.022, .018, deep / 2 + .2], turned, BAMBOO[i % 2]); for (let i = 0, n = Math.round(deep / .4); i <= n; i++) box(place(0, high + .035, (i / n - .5) * deep), [wide / 2 + .2, .015, .02], turned, BAMBOO[0])
    for (let k = 0; k < count; k++) {
      const t = (k + .5) / count, u = (t - .5) * wide * .92, v = (r() - .5) * deep * .84, thin = .5 + .5 * sin(t * PI), radius = .17 + .15 * r(), y = high - .55 - (.5 + .75 * t) * soft(0, .5, t) - (r() - .5) * .75 * thin, [px, , pz] = place(u, 0, v), centre = [px, y - radius * .4, pz]
      const a = r() * 2 * PI, tilt = (r() - .5) * .7, face = [sin(a) * cos(tilt), sin(tilt), cos(a) * cos(tilt)], side = [cos(a), 0, -sin(a)], head = [-sin(a) * sin(tilt), cos(tilt), -cos(a) * sin(tilt)], sway = .05
      const spot = (i: number, j: number, ahead = 0) => [0, 1, 2].map(q => centre[q] + side[q] * i + head[q] * j + face[q] * ahead), weave = WEAVES[floor(r() * WEAVES.length)], dye = DYES[floor(r() * DYES.length)], ground = r() < .25 ? DYES[floor(r() * DYES.length)] : STRAW, G = 7, cell = radius / (G + .5)
      next(); for (let j = -G; j <= G; j++) { // strips of one colour in one piece
        const reach = Math.sqrt(max(0, 1 - (j / (G + .5)) ** 2)) * radius, last = min(G, floor(reach / cell)); for (let i = -last, from = -last; i <= last; i++) if (i === last || weave(i, j) !== weave(i + 1, j)) {
          const l = from === -last ? -reach : (from - .5) * cell, m = i === last ? reach : (i + .5) * cell, c = (weave(i, j) ? dye : ground).map(q => q * (j % 2 ? .84 : 1)), b = (j - .5) * cell, e = (j + .5) * cell; quad([spot(l, b), spot(m, b), spot(m, e), spot(l, e)], face, c, sway); from = i + 1
        }
      }
      for (let i = 0; i < 20; i++) { const [p, q] = [i, i + 1].map(w => w / 20 * 2 * PI), rim = (w: number, k: number, d: number) => spot(cos(w) * radius * k, sin(w) * radius * k, d), n = [0, 1, 2].map(w => side[w] * cos(p) + head[w] * sin(p)); quad([rim(p, 1.03, -.02), rim(q, 1.03, -.02), rim(q, 1.03, .025), rim(p, 1.03, .025)], n, BAMBOO[1], sway); quad([rim(p, .95, .025), rim(q, .95, .025), rim(q, 1.03, .025), rim(p, 1.03, .025)], face, BAMBOO[0], sway) }
      const [hx, hy, hz] = spot(0, radius); for (const [dx, dz] of [[.004, 0], [0, .004]]) for (const [p, w] of [[[hx - dx, hy, hz - dz], sway], [[hx + dx, hy, hz + dz], sway], [[px + dx, high, pz + dz], 0], [[hx - dx, hy, hz - dz], sway], [[px + dx, high, pz + dz], 0], [[px - dx, high, pz - dz], 0]] as const) corner([...p], [dz, 0, dx], STRING, w)
    }
  }

  /** A lantern as they hang them for Yi Peng: eight sides of paper with golden seams, a crown of points and a tail. y: its middle. */
  function star(x: number, y: number, z: number, hook: number, turned: number) {
    const R = .24, S = 8, on = (k: number, w: number, h: number) => { const a = turned + k / S * 2 * PI; return [x + sin(a) * w, y + h, z + cos(a) * w] }, face = (k: number, up = 0) => { const a = turned + (k + .5) / S * 2 * PI; return [sin(a), up, cos(a)] }, SEAM = .014, glow = -.4
    /** A golden strip from one point to another, a little outside the paper. */
    const seam = (p: number[], q: number[], n: number[], wide = SEAM) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], s = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], l = hypot(...s) || 1, o = (a: number[], k: number) => a.map((v, i) => v + s[i] / l * wide * k + n[i] * .006); quad([o(p, -.5), o(q, -.5), o(q, .5), o(p, .5)], n, GOLD, -.12) }
    const rings = [[.14, -.27], [R, -.11], [R, .11], [.14, .25]]; next()
    for (let k = 0; k < S; k++) {
      for (let i = 0; i < 3; i++) { const [[a, b], [c, d]] = [rings[i], rings[i + 1]], n = face(k, [-.7, 0, .7][i]); quad([on(k, a, b), on(k + 1, a, b), on(k + 1, c, d), on(k, c, d)], n, WARM, glow * [.8, 1, .8][i]); seam(on(k, a, b), on(k, c, d), n); seam(on(k, c, d), on(k + 1, c, d), n) }
      seam(on(k, .14, -.27), on(k + 1, .14, -.27), face(k), .03)
      if (k % 2 === 0) { const n = face(k), [p, q] = [on(k, R, 0), on(k + 1, R, 0)], mid = p.map((v, i) => (v + q[i]) / 2 + n[i] * .008), s = p.map((v, i) => (q[i] - v) / hypot(q[0] - p[0], q[2] - p[2])); for (let f = 0; f < 8; f++) { const a = f / 8 * 2 * PI, long = f % 2 ? .05 : .078, tip = (w: number, d: number) => [mid[0] + s[0] * cos(w) * d, mid[1] + sin(w) * d, mid[2] + s[2] * cos(w) * d]; corner(tip(a, .012), n, GOLD, 0); corner(tip(a - .3, long * .6), n, GOLD, 0); corner(tip(a, long), n, GOLD, 0); corner(tip(a, .012), n, GOLD, 0); corner(tip(a, long), n, GOLD, 0); corner(tip(a + .3, long * .6), n, GOLD, 0) } } // a cut-out flower
      const n = face(k, .3), [a, b] = [on(k, .14, .25), on(k + 1, .14, .25)], tip = on(k + .5, .2, .44); for (const p of [a, b, tip]) corner(p, n, WHITE, -.18); seam(a, tip, n, .01); seam(tip, b, n, .01)
    }
    next(); for (let k = 0; k < S; k++) for (let i = 0; i < 9; i++) { // the tail: strips of paper, cut so that small wings stand off
      const h = -.27 - i * .075, w = .13 - .003 * i, m = [on(k + .08, w, h), on(k + .92, w, h), on(k + .92, w - .003, h - .075), on(k + .08, w - .003, h - .075)], s = .02 + .012 * i, n = face(k); [0, 1, 2, 0, 2, 3].forEach(q => corner(m[q], n, WHITE, q > 1 ? s + .012 : s))
      if (i % 2) for (const c of [on(k + .3, w, h), on(k + .7, w, h), on(k + .5, w + .035, h - .055)]) corner(c, n, WHITE.map(v => v * .8), s)
    }
    for (let k = 0; k < S; k += 2) { const p = on(k, .14, .25), t = [x, hook, z]; quad([p, [p[0] + .004, p[1], p[2] + .004], [t[0] + .004, t[1], t[2] + .004], t], face(k), STRING) }
  }
  for (const [x, hook, z] of lanterns) star(x, hook - .62, z, hook, r())

  /** A flat strip from one point to another. face: where it looks. */
  const strip = (p: number[], q: number[], face: number[], wide: number, c: Colour, sway = 0) => { const d = q.map((v, i) => v - p[i]), n = [face[1] * d[2] - face[2] * d[1], face[2] * d[0] - face[0] * d[2], face[0] * d[1] - face[1] * d[0]], l = hypot(...n) || 1, o = (a: number[], k: number) => a.map((v, i) => v + n[i] / l * wide * k); quad([o(p, -.5), o(q, -.5), o(q, .5), o(p, .5)], face, c, sway) }

  for (const [x, y, z, R, hook] of lamps) { // strips of bamboo that cross each other, so the bulb shows between them
    const S = 13, STEPS = 6, base = y - R * .45, turned = r() * 6, on = (a: number, t: number): number[] => { const w = .16 + t * 1.41; return [x + sin(a) * sin(w) * R, base + cos(w) * R * 1.05, z + cos(a) * sin(w) * R] }, out = (a: number, t: number) => [sin(a), 1.1 * (1 - t), cos(a)]
    next(); for (const way of [-1, 1]) for (let k = 0; k < S; k++) for (let i = 0; i < STEPS; i++) { const [t, u] = [i / STEPS, (i + 1) / STEPS], a = (v: number) => turned + k / S * 2 * PI + way * v * 1.15; strip(on(a(t), t), on(a(u), u), out(a(t), t), .02 + .012 * t, BAMBOO[way < 0 ? 0 : 1], -.1 - .08 * (1 - t)) }
    for (const [t, wide] of [[0, .05], [.55, .02], [1, .035]]) for (let k = 0; k < 16; k++) strip(on(k / 16 * 2 * PI, t), on((k + 1) / 16 * 2 * PI, t), out((k + .5) / 16 * 2 * PI, 1), wide, BAMBOO[0], -.1)
    next(); tube([-1, -.5, .5, 1].map(k => [[x, base + R * .42 + k * .075, z], .075 * Math.sqrt(1 - k * k) + .002, -1] as [Point3, number, number]), 6, () => WARM)
    for (const face of [[0, 0, 1], [1, 0, 0]]) strip([x, base + R * .42, z], [x, hook, z], face, .009, BLACK)
  }
  for (const [x, high, z] of posts) tube(Array.from({ length: 13 }, (_, i) => [[x, i / 12 * high, z], .06 + (i % 3 === 0 ? .01 : 0), 0] as [Point3, number, number]), 9, i => BAMBOO[i % 3 === 0 ? 1 : 0])

  if (sky) for (let k = 0; k < sky.count; k++) { // the paper is brightest low down, where the fire is
    const phase = (k + .8 * r()) / sky.count, a = k * 2.39996 + r(), far = sky.from + (sky.to - sky.from) * Math.sqrt(r()), size = .85 + .5 * r(), S = 6, x = sin(a) * far, z = cos(a) * far, y = phase * RISE.high - RISE.below, on = (j: number, [w, h]: number[]) => [x + sin(j / S * 2 * PI) * w * size, y + h * size, z + cos(j / S * 2 * PI) * w * size], rings = [[.26, 0], [.4, .62], [.33, .98], [.02, 1.1]], hue = .85 + .3 * r()
    next(); for (let i = 0; i < 3; i++) for (let j = 0; j < S; j++) { const b = (j + .5) / S * 2 * PI, c = [[1, .4 * hue, .07], [.9, .27 * hue, .035], [.55, .14 * hue, .02]][i]; quad([on(j, rings[i]), on(j + 1, rings[i]), on(j + 1, rings[i + 1]), on(j, rings[i + 1])], [sin(b), i - 1, cos(b)], c, 2 + phase) }
  }

  for (const { kind, at: [x, y, z], size: R, turned } of fair) {
    const face = [sin(turned), 0, cos(turned)], put = (u: number, v: number, d = 0) => [x + u * cos(turned) + d * sin(turned), y + v, z - u * sin(turned) + d * cos(turned)], round = (a: number, w: number, d = 0) => put(sin(a) * w * R, cos(a) * w * R, d), { yellow, green, red, blue, white, pink } = NEON
    /** A tube that is brightest when its turn comes, from 0 to 1. */
    const glow = (p: number[], q: number[], c: Colour, when: number, wide = .1) => strip(p, q, face, wide, c, -2 - min(.999, ((when % 1) + 1) % 1)); next()
    if (kind === 'wheel' || kind === 'flower') { // on a tower of two legs
      const foot = -y, leg = (h: number) => .1 + .42 * (h / foot); for (const k of [-1, 1]) for (const d of [-.25, -.5]) strip(put(k * .1 * R, 0, d), put(k * leg(foot) * R, foot, d), face, .16, STEEL); for (let i = 1; i < 6; i++) { const h = foot * i / 6; strip(put(-leg(h) * R, h, -.3), put(leg(h) * R, h, -.3), face, .09, STEEL); strip(put(-leg(h) * R, h, -.3), put(leg(h + foot / 6) * R, h + foot / 6, -.3), face, .06, STEEL) }
    }
    if (kind === 'wheel') {
      const N = 32; for (let k = 0; k < N; k++) {
        const a = k / N * 2 * PI, b = (k + 1) / N * 2 * PI, m = (a + b) / 2, when = k / N * 2
        glow(round(a, .33), round(a, .7), yellow, when, .13); glow(round(a, .76), round(m, .9), k % 2 ? green : pink, -when); glow(round(m, .9), round(b, .76), k % 2 ? green : pink, -when); glow(round(a, 1), round(b, 1), k % 4 < 2 ? blue : white, when, .12)
        if (k % 2 === 0) glow(round(m, .72), round(m, .8), red, when, .22)
      }
      for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI, h = PI / 8; glow(round(a - h, .12, .03), round(a, .29, .03), green, .5); glow(round(a, .29, .03), round(a + h, .12, .03), green, .5); glow(round(a, .02, .05), round(a, .2, .05), red, k / 8, .16) }
    } else if (kind === 'flower') {
      for (const [n, w, c, d] of [[8, 1, pink, 0], [8, .74, yellow, .03], [8, .48, blue, .06]] as const) for (let k = 0; k < n; k++) { const M = 10, mid = (k + (w === .74 ? .5 : 0)) / n * 2 * PI, on = (i: number) => { const t = i / M * PI; return round(mid - .36 * cos(t) * (1 - .1 * sin(t)), w * (.4 + .6 * Math.pow(sin(t), .8)), d) }; for (let i = 0; i < M; i++) glow(on(i), on(i + 1), c, k / n + w) }
      for (let k = 0; k < 16; k++) glow(round(k / 16 * 2 * PI, .03, .08), round(k / 16 * 2 * PI, .2, .08), k % 2 ? white : red, k / 8)
    } else if (kind === 'fan') {
      const N = 30, COLOURS = [blue, yellow, white, green, pink]; for (let k = 0; k <= N; k++) {
        const a = (k / N - .5) * PI, c = COLOURS[floor(min(k, N - 1) / 6)]; glow(round(a, .24), round(a, .84), c, abs(k / N - .5) * 2, .13); if (k === N) break
        const b = ((k + 1) / N - .5) * PI, m = (a + b) / 2; glow(round(a, .88), round(m, .97), c, k / N); glow(round(m, .97), round(b, .88), c, k / N); glow(round(a, .2), round(b, .2), red, k / N)
      }
      glow(put(-R, .06), put(R, .06), pink, 0); for (const k of [-.8, 0, .8]) strip(put(k * R, 0, -.4), put(k * R * .5, R * .7, -.05), face, .08, STEEL)
    } else for (let i = 0, n = Math.round(R * 2 / .55); i <= n; i++) { const u = (i / n - .5) * 2 * R, high = 1.9 + .8 * abs(sin(i * .52)); strip(put(u, 0, -.03), put(u, high, -.03), face, .05, STEEL); glow(put(u, .25), put(u, high), [pink, yellow, green, blue, white, red][i % 6], i / n * 3, .13) }
  }

  if (shop) { // bright inside, with full shelves. The sign is a joke of our own, not that of the real shops
    const [x, z, turned] = shop, W = 2.5, D = 1.7, H = 2.7, put = (u: number, v: number, d: number): Point3 => [x + u * cos(turned) + d * sin(turned), v, z - u * sin(turned) + d * cos(turned)], PAPER = [.86, .88, .84], ORANGE = [1, .2, .01], RED = [.85, .015, .015], GREEN = [0, .3, .06], put2 = (u: number, v: number, d: number, w: number, h: number, t: number, c: Colour, shines = 0) => box(put(u, v, d), [w, h, t], turned, c, shines)
    put2(0, .06, .1, W + .15, .06, D + .25, [.3, .3, .3]); put2(0, H / 2, -D, W, H / 2, .05, PAPER, .3); for (const k of [-1, 1]) put2(k * W, H / 2, 0, .05, H / 2, D, PAPER, .06); put2(0, H + .04, 0, W + .08, .06, D + .1, [.2, .2, .2])
    for (const u of [-1.4, 0, 1.4]) put2(u, H - .06, -.1, .16, .02, D * .8, [1, 1, 1], 1)
    for (const [v, h, c] of [[H + .33, .3, PAPER], [H + .49, .07, ORANGE], [H + .32, .07, RED], [H + .15, .07, GREEN]] as const) put2(0, v, D + (c === PAPER ? .06 : .1), W + .1, h, .06, c, c === PAPER ? .35 : .7)
    for (let row = 0; row < 4; row++) { const v = .45 + row * .5; put2(-.35, v - .12, -D + .3, W - .55, .015, .22, [.5, .5, .5]); for (let i = 0; i < 19; i++) put2(-2.3 + i * .21, v - .1 + .1 + .05 * r(), -D + .34, .075, .1 + .05 * r(), .1, DYES[floor(r() * DYES.length)].map(q => q * 1.3 + .04), .22) } // the goods
    put2(W - .42, 1.05, -D + .4, .36, 1, .32, [.3, .6, 1], .5); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) put2(W - .66 + k * .16, .4 + i * .45, -D + .75, .045, .12, .04, [NEON.red, NEON.green, NEON.yellow, NEON.blue][(i + k) % 4], .35)
    put2(-1.45, .52, .35, .75, .46, .28, [.75, .75, .72], .1); put2(-1.45, .72, .64, .75, .06, .01, ORANGE, .5); put2(-1.45, .5, .64, .75, .06, .01, GREEN, .5); put2(-1.8, 1.13, .35, .16, .14, .13, [.03, .03, .035]) // the till
    for (const u of [-W, -.75, .75, W]) put2(u, H / 2, D, .04, H / 2, .04, [.55, .57, .58]); put2(0, H - .45, D, W, .03, .03, [.55, .57, .58]); for (const k of [-1, 1]) put2(k * 1.62, .22, D, .86, .16, .03, GREEN, .1)
    put2(0, H + 1.12, D - .1, .72, .56, .07, PAPER, .22); const at = (u: number, v: number) => put(u, H + 1.12 + v, D - .02), face = [sin(turned), 0, cos(turned)], word = 'ELEPHANT' // the sign on the roof
    next(); strip(at(-.27, .41), at(.27, .41), face, .15, ORANGE, -.55); strip(at(.21, .36), at(-.03, -.12), face, .15, RED, -.55); for (let i = 0; i < word.length; i++) for (let k = 0; k < 15; k++) if (DOTS[word[i]][k] === '1') { const u = -.6 + i * .153 + (k % 3) * .04, v = -.22 - floor(k / 3) * .042; const p = at(u, v), q = at(u + .042, v); quad([p, q, [q[0], q[1] - .044, q[2]], [p[0], p[1] - .044, p[2]]].map(c => c.map((w, j) => w + face[j] * .02)), face, GREEN, -.25) }
  }

  if (table) {
    const YELLOW = [.85, .36, .01], SILVER = [.5, .51, .53], LAGER = [1, .42, .025], FOAM = [1, .93, .76]
    /** One piece of something round: between two angles, and between two rings of how wide and how high. */
    const wall = ([x, y, z]: Point3, a: number, b: number, [w, h]: number[], [v, k]: number[], c: Colour, sway = 0) => { const on = (q: number, r: number, up: number) => [x + sin(q) * r, y + up, z + cos(q) * r], m = (a + b) / 2, l = hypot(k - h, v - w) || 1, flat = (k - h) / l; quad([on(a, w, h), on(b, w, h), on(b, v, k), on(a, v, k)], [sin(m) * flat, (w - v) / l, cos(m) * flat], c, sway) }
    const turn = (at: Point3, rings: number[][], c: Colour, sway = 0, S = 14) => { for (let i = 1; i < rings.length; i++) for (let k = 0; k < S; k++) wall(at, k / S * 2 * PI, (k + 1) / S * 2 * PI, rings[i - 1], rings[i], c, sway) }
    for (const [x, y, z, turned] of table.towers) { // yellow and white, with a window in front that shows how much is left. The writing is our own, not that of a brewery
      const at: Point3 = [x, y, z], R = .062, S = 20, HIGH = .72, put = (h: number, d: number): Point3 => [x + sin(turned) * d, y + h, z + cos(turned) * d]; next()
      turn(at, [[.115, 0], [.115, .012], [.07, .03], [.066, .07]], SILVER, 0, S); turn(at, [[R + .004, HIGH], [R + .004, HIGH + .025], [.001, HIGH + .03]], WHITE, -.05, S)
      for (let k = 0; k < S; k++) { const a = turned + (k - .5) / S * 2 * PI, b = a + 2 * PI / S, d = min(k, S - k), rows: [number, number, Colour, number][] = d < 3 ? [[.07, .47, LAGER, -.4], [.47, .5, FOAM, -.3], [.5, HIGH, [.2, .19, .17], 0]] : d === 3 ? [[.07, HIGH, SILVER, 0]] : [[.07, .53, YELLOW, -.06], [.53, HIGH, WHITE, -.05]], w = d < 3 ? R - .006 : R; for (const [h, to, c, sway] of rows) wall(at, a, b, [w, h], [w, to], c, sway) }
      box(put(.16, .085), [.012, .012, .035], turned, SILVER); box(put(.145, .118), [.009, .03, .009], turned, SILVER); box(put(.215, .112), [.013, .045, .01], turned, WHITE, .05) // the tap
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) for (let k = 0; k < 15; k++) if (DOTS['THAI'[i]][k] === '1') { const DOT = .021, a = turned + side * 1.95 + (floor(k / 3) - 2.5) * DOT / R, h = .13 + i * .09 + (k % 3) * DOT; wall(at, a, a + DOT / R, [R + .002, h], [R + .002, h + DOT], FOAM, -.12) } // from the bottom to the top
      for (const side of [-1, 1]) for (const h of [-.045, .045]) { const a = turned + side * 1.95, on = (u: number, v: number) => [x + sin(a + u) * (R + .006), y + .625 + v, z + cos(a + u) * (R + .006)]; for (const p of [on(-.38, 0), on(.38, 0), on(0, h)]) corner(p, [sin(a), 0, cos(a)], GOLD, -.12) } // a golden diamond
    }
    for (const at of table.glasses) { next(); turn(at, [[.03, 0], [.03, .012]], SILVER); turn(at, [[.026, .012], [.029, .08], [.036, .16]], LAGER, -.38); turn(at, [[.036, .16], [.037, .185], [.03, .195], [.001, .197]], FOAM, -.25) }
     for (const [x, y, z, turned, colour] of table.tissues) { // the end of the paper stands out of the hole in the lid
      const BOX = { pink: [.8, .06, .2], blue: [.03, .22, .62], green: [.05, .42, .16] }[colour], PAPER = [1, .42, .5], put = (u: number, v: number, d: number): Point3 => [x + u * cos(turned) + d * sin(turned), y + v, z - u * sin(turned) + d * cos(turned)]; next()
      box(put(0, .052, 0), [.06, .052, .06], turned, BOX, .04); box(put(0, .112, 0), [.065, .009, .065], turned, BOX.map(v => min(1, v * 1.25 + .06)), .04); box(put(0, .122, 0), [.028, .002, .028], turned, [.03, .02, .025])
      const T = 9, on = (k: number, i: number) => { const a = k / T * 2 * PI, w = [.014, .02, .042, .058][i] * (1 + .28 * sin(k % T * 2.4 + i)), h = .12 + [0, .03, .062, .088][i] + (i === 3 ? .02 * sin(k % T * 4.1) : 0); return put(sin(a) * w + .008 * i, h, cos(a) * w) }
      next(); for (let k = 0; k < T; k++) for (let i = 0; i < 3; i++) for (const way of [1, -1]) { const a = turned + (k + .5) / T * 2 * PI, p = [on(k, i), on(k + 1, i), on(k + 1, i + 1), on(k, i + 1)]; quad(way > 0 ? p : p.reverse(), [sin(a) * way, -.3 * way, cos(a) * way], PAPER, -.05) }
    }
  }
}
