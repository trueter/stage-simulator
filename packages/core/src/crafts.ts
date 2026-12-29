// Handmade things on the island of a theme: woven chairs, an installation of winnowing baskets, and paper lanterns with long tails. All in coloured pieces without textures, so the page and the Unreal app take them from here.
import type { Crafts, Point3 } from './types.ts'

type Colour = readonly number[]
/** What growthOf builds with. corner: a point, where it faces, its colour as light and how far it goes with the wind; below 0 it shines. next: what comes now is lit as another piece. */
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

export function craft({ chairs = [], baskets, lanterns }: Crafts, { corner, tube, box, next, r }: Tools) {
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

  if (baskets) { // a cloud of them on strings, below a grid of bamboo on four poles
    const { at: [x, z], turned, size: [wide, deep], high, count } = baskets, place = (u: number, y: number, v: number): Point3 => [x + u * cos(turned) + v * sin(turned), y, z - u * sin(turned) + v * cos(turned)]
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
  for (const [x, y, z, hook] of lanterns?.hung ?? []) star(x, y, z, hook, r())
  for (const [x, z, turned] of lanterns?.poles ?? []) { // a bamboo pole that bends over with the weight
    const N = 14, along = (i: number): Point3 => { const t = i / N, b = max(0, t - .62) / .38; return [x + sin(turned) * .62 * b * b, 3.15 * t - .28 * b * b * b, z + cos(turned) * .62 * b * b] }, [ex, ey, ez] = along(N)
    tube(Array.from({ length: N + 1 }, (_, i) => [along(i), .034 - .02 * i / N + (i % 3 === 0 ? .004 : 0), 0] as [Point3, number, number]), 7, i => BAMBOO[i % 3 === 0 ? 1 : 0]); star(ex, ey - .62, ez, ey, turned)
  }
}
