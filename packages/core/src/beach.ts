// Life on the beach of a theme: long-tail boats, huts for a massage, barbecues, a cart full of durians, dogs that sleep where people want to walk, and a pot of yadom as high as a house. All in coloured pieces without textures, as in crafts.ts.
import { DOTS } from './crafts.ts'
import type { Tools } from './crafts.ts'
import type { Crafts, Point3 } from './types.ts'

type Colour = readonly number[]
const { sin, cos, min, max, hypot, sqrt, floor, PI } = Math
const WOOD = [.2, .085, .03], PLANK = [.34, .17, .065], DARK = [.02, .018, .018], STEEL = [.2, .2, .21], WHITE = [.82, .8, .74], RED = [.72, .02, .025], BLUE = [.02, .09, .5], GREEN = [.015, .3, .09], YELLOW = [.9, .5, .02], PINK = [.9, .06, .3], COAL = [1, .16, .012], BULB = [1, .72, .36]
/** How much things below a bulb of their own shine, because the bulb is only painted and lights nothing. */
const LIT = .045
const COATS: Record<string, [coat: Colour, belly: Colour]> = { sand: [[.42, .23, .09], [.6, .42, .24]], black: [[.03, .026, .024], [.2, .12, .06]], white: [[.66, .6, .5], [.72, .66, .56]], brown: [[.17, .075, .03], [.36, .22, .12]] }

/** Where people can't walk because something of a theme stands or lies there: x, z and how far it reaches. */
export function standsOf({ chairs = [], posts = [], baskets = [], fair = [], shop, huts = [], grills = [], cart, dogs = [], inhaler }: Crafts): Point3[] {
  const beside = (x: number, z: number, turned: number, u: number, d: number, r: number): Point3 => [x + cos(turned) * u + sin(turned) * d, z - sin(turned) * u + cos(turned) * d, r]
  return [
    ...chairs.filter(([, floor]) => floor < .1).map(([x, , z]): Point3 => [x, z, .4]), ...posts.map(([x, , z]): Point3 => [x, z, .1]),
    ...baskets.flatMap(({ at: [x, z], turned, size: [w, d] }) => [-1, 1].flatMap(i => [-1, 1].map(k => beside(x, z, turned, i * w / 2, k * d / 2, .1)))),
    ...fair.flatMap(({ kind, at: [x, , z], size, turned }) => kind === 'wheel' || kind === 'flower' ? [-1, 1].map(u => beside(x, z, turned, u * size * .52, -.4, .4)) : Array.from({ length: 9 }, (_, i) => beside(x, z, turned, (i / 4 - 1) * size, 0, .5))),
    ...(shop ? [-1.7, 0, 1.7].flatMap(u => [-.8, .8].map(d => beside(shop[0], shop[1], shop[2], u, d, 1.15))) : []),
    ...huts.flatMap(([x, z, turned]) => [-1, 0, 1].flatMap(u => [-.6, .6].map(d => beside(x, z, turned, u, d, .85)))),
    ...grills.flatMap(([x, z, turned]) => [-.5, 0, .5].map(u => beside(x, z, turned, u, 0, .4))), ...(cart ? [-.7, 0, .7].map(u => beside(cart[0], cart[1], cart[2], u, 0, .6)) : []),
    ...dogs.map(([x, , z]): Point3 => [x, z, .4]), ...(inhaler ? [[inhaler[0], inhaler[1], inhaler[3] * .33] as Point3] : []),
  ]
}

export function beach({ boats = [], huts = [], grills = [], cart, dogs = [], inhaler }: Crafts, { corner, box, next, r }: Tools) {
  const quad = (p: number[][], n: number[], c: Colour, sway: number | number[] = 0) => { for (const i of [0, 1, 2, 0, 2, 3]) corner(p[i], n, c, typeof sway === 'number' ? sway : sway[i]) }
  /** Each corner looks its own way, so that it seems round. */
  const round = (p: number[][], n: number[][], c: Colour, sway: number) => { for (const i of [0, 1, 2, 0, 2, 3]) corner(p[i], n[i], c, sway) }
  /** From along, up and ahead to a place. */
  const frame = (x: number, z: number, turned: number, y = 0) => (u: number, v: number, d: number): Point3 => [x + u * cos(turned) + d * sin(turned), y + v, z - u * sin(turned) + d * cos(turned)]
  const minus = (a: number[], b: number[]) => a.map((v, i) => v - b[i]), cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], one = (a: number[]) => { const l = hypot(...a) || 1; return a.map(v => v / l) }
  /** A round bar from one place to another, thicker or thinner at its end. */
  const bar = (p: number[], q: number[], a: number, b: number, c: Colour, S = 6, shines = 0) => {
    const d = one(minus(q, p)), u = one(cross(d, Math.abs(d[1]) > .8 ? [1, 0, 0] : [0, 1, 0])), w = cross(d, u), out = (k: number) => { const t = k / S * 2 * PI; return u.map((v, i) => v * cos(t) + w[i] * sin(t)) }, on = (m: number[], k: number, R: number) => m.map((v, i) => v + out(k)[i] * R)
    for (let k = 0; k < S; k++) round([on(p, k, a), on(p, k + 1, a), on(q, k + 1, b), on(q, k, b)], [out(k), out(k + 1), out(k + 1), out(k)], c, -shines)
  }
  /** Something round with three half axes. */
  const egg = (m: number[], a: number[], b: number[], c: number[], colour: (up: number) => Colour, S = 8, N = 5, shines = 0) => {
    const la = hypot(...a), lb = hypot(...b), lc = hypot(...c), at = (i: number, k: number) => { const t = i / N * PI, f = k / S * 2 * PI; return [cos(t), sin(t) * cos(f), sin(t) * sin(f)] }, on = ([p, q, w]: number[]) => m.map((v, i) => v + a[i] * p + b[i] * q + c[i] * w), out = ([p, q, w]: number[]) => m.map((_, i) => a[i] * p / la / la + b[i] * q / lb / lb + c[i] * w / lc / lc)
    for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) { const p = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], n = p.map(out); round(p.map(on), n, colour(one(out(at(i + .5, k + .5)))[1]), -shines) }
  }
  const ball = (m: number[], R: number, c: Colour, S = 8, N = 5, shines = 0) => egg(m, [0, R, 0], [R, 0, 0], [0, 0, R], () => c, S, N, shines)
  /** Words from dots. at: where a spot of the sign is, to the right and up from its middle. size: of a dot. */
  const WIDE: Record<string, string> = { M: '1000111011101011000110001', N: '10011101101110011001' }, rows = (one: string) => (WIDE[one] ?? DOTS[one]).length / 5 // three dots are too few for these
  const write = (word: string, size: number, at: (u: number, v: number) => number[], face: number[], c: Colour, shines: number) => { const wide = word.split('').reduce((sum, one) => sum + rows(one) + 1, -1); let left = -wide / 2; for (const one of word) { const W = rows(one), dots = WIDE[one] ?? DOTS[one]; for (let k = 0; k < W * 5; k++) if (dots[k] === '1') { const u = (left + k % W) * size, v = (2.5 - floor(k / W)) * size; quad([at(u, v), at(u + size, v), at(u + size, v - size), at(u, v - size)], face, c, -shines) } left += W + 1 } }
  /** A parasol in two colours on a pole. */
  const parasol = (x: number, z: number, foot: number, high: number, R: number, a: Colour, b: Colour) => {
    next(); bar([x, foot, z], [x, high, z], .025, .02, WHITE); const S = 12, on = (k: number, w: number, y: number) => [x + sin(k / S * 2 * PI) * w, y, z + cos(k / S * 2 * PI) * w]
    for (let k = 0; k < S; k++) { const t = (k + .5) / S * 2 * PI, c = k % 2 ? a : b; for (const way of [1, -1]) for (const [p, q] of [[[.01, high], [R * .55, high - R * .16]], [[R * .55, high - R * .16], [R, high - R * .42]]]) quad([on(k, p[0], p[1]), on(k + 1, p[0], p[1]), on(k + 1, q[0], q[1]), on(k, q[0], q[1])].map(([x, y, z]) => [x, way > 0 ? y : y - .03, z]), [sin(t) * .5 * way, way, cos(t) * .5 * way], c.map(v => v * (way > 0 ? 1 : .55)), -LIT); quad([on(k, R, high - R * .42), on(k + 1, R, high - R * .42), on(k + 1, R, high - R * .42 - .1), on(k, R, high - R * .42 - .1)], [sin(t), 0, cos(t)], c, [.02, .02, .06, .06]) }
  }

  for (const [x, z, turned, hue] of boats) { // x and z: where the keel touches the sand. It points up the beach
    const put = frame(x, z, turned), L = 9.4, N = 18, main = { blue: BLUE, red: RED, green: GREEN }[hue], ease = (t: number) => t * t * (3 - 2 * t), rise = (t: number) => max(0, (t - .55) / .45)
    const half = (t: number) => .52 + .26 * sin(min(1, t / .55) * PI / 2) - .72 * ease(rise(t)) * (t > .55 ? 1 : 0), keel = (t: number) => -.22 + .12 * (1 - min(1, t * 4)) + 2.1 * rise(t) ** 2.4, rim = (t: number) => .52 + .16 * (1 - min(1, t * 3)) + 2.0 * rise(t) ** 2.2 + .1, ahead = (t: number) => (t - .68) * L
    const ring = (t: number, k = 1): Point3[] => { const w = max(.03, half(t)) * k, lo = keel(t) + (1 - k) * .6, hi = rim(t), mid = lo + (hi - lo) * .42; return [put(-w, hi, ahead(t)), put(-w * .8, mid, ahead(t)), put(0, lo, ahead(t)), put(w * .8, mid, ahead(t)), put(w, hi, ahead(t))] }
    for (const k of [1, .88]) { next(); for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const [a, b] = [ring(i / N, k), ring((i + 1) / N, k)], n = one(cross(minus(b[j], a[j]), minus(a[j + 1], a[j]))), away = minus(a[j].map((v, q) => (v + a[j + 1][q]) / 2), put(0, 1.2, ahead(i / N))), way = (n[0] * away[0] + n[1] * away[1] + n[2] * away[2] > 0 ? 1 : -1) * (k === 1 ? 1 : -1); quad([a[j], b[j], b[j + 1], a[j + 1]], n.map(v => v * way), k < 1 ? PLANK : j === 0 || j === 3 ? main : WOOD) } }
    next(); for (let i = 0; i < N; i++) for (const s of [-1, 1]) for (const [y, c, wide] of [[.03, WHITE, .035], [-.1, YELLOW, .02]] as const) bar(put(s * (max(.03, half(i / N)) + .012), rim(i / N) + y, ahead(i / N)), put(s * (max(.03, half((i + 1) / N)) + .012), rim((i + 1) / N) + y, ahead((i + 1) / N)), wide, wide, c, 4)
    { const w = half(0); quad([put(-w, rim(0), ahead(0)), put(w, rim(0), ahead(0)), put(w * .7, keel(0), ahead(0)), put(-w * .7, keel(0), ahead(0))], minus(put(0, 0, -1), put(0, 0, 0)), main) }
    for (const t of [.2, .32, .44, .56]) box(put(0, rim(t) - .16, ahead(t)), [half(t) * .86, .02, .13], turned, PLANK) // the benches
    // The canopy: cloth over bars
    next(); const roof = [.14, .24, .34, .44, .54]; for (const t of [.14, .54]) for (const s of [-1, 1]) bar(put(s * half(t) * .92, rim(t), ahead(t)), put(s * .66, 1.9, ahead(t)), .02, .02, WHITE, 5)
    for (let i = 0; i < roof.length - 1; i++) for (let j = 0; j < 6; j++) { const on = (t: number, u: number) => put((u / 3 - 1) * .74, 1.9 + .2 * (1 - (u / 3 - 1) ** 2), ahead(t)), p = [on(roof[i], j), on(roof[i], j + 1), on(roof[i + 1], j + 1), on(roof[i + 1], j)], lean = minus(put((j + .5) / 3 - 1, 0, 0), put(0, 0, 0)); for (const way of [1, -1]) quad(way > 0 ? p : p.map(([x, y, z]) => [x, y - .02, z]), [lean[0] * .5 * way, way, lean[2] * .5 * way], (j % 2 ? WHITE : main).map(v => v * (way > 0 ? 1 : .5))) }
    // The motor of a car on a pivot, and the long shaft that gave the boat its name
    box(put(0, rim(0) + .3, ahead(.03)), [.17, .17, .3], turned, STEEL); box(put(0, rim(0) + .5, ahead(.03)), [.11, .05, .2], turned, RED); next(); bar(put(0, rim(0) + .24, ahead(0)), put(.5, -.1, ahead(0) - 3.4), .03, .022, STEEL); bar(put(0, rim(0) + .3, ahead(.05)), put(-.1, rim(0) + .55, ahead(.17)), .018, .018, DARK)
    // Cloth and flowers round the bow, for the spirit of the boat
    { const t = .965, m = put(0, rim(t) + .02, ahead(t)); next(); for (const [i, c] of [PINK, YELLOW, GREEN, WHITE].entries()) { const y = rim(t) - .02 - i * .085; for (let k = 0; k < 8; k++) { const on = (q: number, v: number) => { const a = q / 8 * 2 * PI; return put(sin(a) * .15, v, ahead(t) - .02 * i + cos(a) * .2) }, a = (k + .5) / 8 * 2 * PI, o = minus(put(sin(a), 0, cos(a)), put(0, 0, 0)); quad([on(k, y), on(k + 1, y), on(k + 1, y - .09), on(k, y - .09)], o, c) } }
      for (let i = 0; i < 9; i++) { const c = [PINK, YELLOW, GREEN][i % 3], a = i / 9 * 2 * PI, long = .55 + .3 * r(), p = put(sin(a) * .16, rim(t) - .28, ahead(t) + cos(a) * .21), wide = minus(put(cos(a) * .035, 0, -sin(a) * .035), put(0, 0, 0)), o = minus(put(sin(a), .1, cos(a)), put(0, 0, 0)), low = [p[0] + o[0] * .08, p[1] - long, p[2] + o[2] * .08]; for (const way of [1, -1]) quad([minus(p, wide), p.map((v, q) => v + wide[q]), low.map((v, q) => v + wide[q]), minus(low, wide)], o.map(v => v * way), c, [.02, .02, .4, .4]) }
      for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * PI; ball([m[0] + sin(a) * .17, m[1] - .36, m[2] + cos(a) * .17], .05, k % 2 ? YELLOW : [.95, .25, .01], 5, 3) } }
  }

  for (const [i, [x, z, turned]] of huts.entries()) {
    const put = frame(x, z, turned), W = 1.6, D = 1.25, FLOOR = .34, EAVES = 2.25, BAMBOO = [[.5, .33, .12], [.4, .25, .085]], THATCH = [[.42, .29, .13], [.33, .22, .095], [.25, .165, .07]], CLOTH = [.85, .82, .74], way = (u: number, v: number, d: number) => minus(put(u, v, d), put(0, 0, 0))
    for (let k = 0; k < 16; k++) box(put((k + .5) / 16 * 2 * W - W, FLOOR - .02, 0), [W / 16 * .92, .02, D], turned, BAMBOO[k % 2], LIT); for (const d of [-1, 1]) box(put(0, FLOOR - .09, d * (D - .05)), [W, .05, .04], turned, BAMBOO[1], LIT * .5)
    next(); for (const u of [-1, 1]) for (const d of [-1, 1]) { bar(put(u * (W - .06), 0, d * (D - .06)), put(u * (W - .06), EAVES + .1, d * (D - .06)), .05, .045, BAMBOO[0], 7, LIT * .5); bar(put(0, 0, d * (D - .1)), put(0, FLOOR - .05, d * (D - .1)), .05, .05, BAMBOO[1]) } for (const d of [-1, 1]) bar(put(-W - .1, EAVES, d * (D - .06)), put(W + .1, EAVES, d * (D - .06)), .035, .035, BAMBOO[1], 6, LIT * .5)
    // The roof: layers of dry palm leaves with a ragged edge. Upper and lower side never in the same place, or the app shows now one, now the other
    for (let k = 0; k < 5; k++) { const t = k / 5, s = (k + 1.35) / 5, at = (v: number) => ({ u: (W + .45) * (1 - v * .62), d: (D + .45) * (1 - v), y: EAVES - .12 + 1.25 * v }), [lo, hi] = [at(t), at(min(1, s))], up = .035 * (k % 2 ? 1 : 1.2)
      next(); for (const [ax, sign] of [['d', 1], ['d', -1], ['u', 1], ['u', -1]] as const) { const N = 22, on = (q: number, e: typeof lo, down: number) => { const c = q / N * 2 - 1; return ax === 'd' ? put(c * e.u, e.y + up - down, sign * e.d) : put(sign * e.u, e.y + up - down, c * e.d) }, n = ax === 'd' ? way(0, .7, sign) : way(sign, .7, 0)
        for (let q = 0; q < N; q++) { const c = THATCH[floor(r() * 3)], rag = [.02 + .09 * r(), .02 + .09 * r()], p = [on(q, lo, rag[0]), on(q + 1, lo, rag[1]), on(q + 1, hi, 0), on(q, hi, 0)]; quad(p, n, c, -LIT); quad(p.map(([x, y, z]) => [x, y - .05, z]), n.map(v => -v), c.map(v => v * .7), -LIT) } } }
    next(); bar(put(-(W + .45) * .4, EAVES + 1.16, 0), put((W + .45) * .4, EAVES + 1.16, 0), .06, .06, THATCH[2], 7, LIT)
    for (const u of [-1, 1]) { // a mat with a cushion, a folded cloth and the balls with warm herbs
      const c = [[PINK, YELLOW], [BLUE, GREEN], [RED, [.5, .1, .5]]][i % 3][u < 0 ? 0 : 1], m = u * .76; box(put(m, FLOOR + .07, .05), [.42, .07, 1.0], turned, c, LIT); box(put(m, FLOOR + .145, .35), [.425, .008, .62], turned, WHITE, LIT); for (const d of [-.1, .3, .7]) box(put(m, FLOOR + .156, d), [.427, .006, .045], turned, YELLOW, LIT)
      next(); egg(put(m, FLOOR + .2, -.72), way(.27, 0, 0), [0, .075, 0], way(0, 0, .16), () => CLOTH, 9, 6, LIT); box(put(m + .16, FLOOR + .19, .78), [.12, .035, .09], turned, c, LIT)
    }
    next(); for (const [u, d] of [[-.08, .1], [.08, .16], [0, -.02]]) { ball(put(u, FLOOR + .06, d), .055, [.72, .62, .42], 7, 5, LIT); bar(put(u, FLOOR + .1, d), put(u, FLOOR + .2, d), .016, .024, CLOTH, 5, LIT) } for (const [k, c] of [GREEN, YELLOW].entries()) { bar(put(-.08 + k * .13, FLOOR, -.35), put(-.08 + k * .13, FLOOR + .15, -.35), .032, .026, c, 7, LIT); bar(put(-.08 + k * .13, FLOOR + .15, -.35), put(-.08 + k * .13, FLOOR + .19, -.35), .012, .012, WHITE, 6, LIT) } // and two bottles of oil
    for (const u of [-1, 1]) for (const d of [-1, 1]) { next(); const N = 5; for (let k = 0; k < N; k++) { const on = (q: number, v: number) => put(u * (W - .1 - q / N * .34), v, d * (D - .03 + .035 * (q % 2))), tie = (q: number) => put(u * (W - .1 - (q / N - .3) * .09), 1.25, d * (D - .03 + .03 * (q % 2))), low = (q: number) => put(u * (W - .1 - q / N * .22), .45, d * (D - .02 + .035 * (q % 2))); for (const f of [1, -1]) { quad([on(k, EAVES - .03), on(k + 1, EAVES - .03), tie(k + 1), tie(k)], way(.2, .1, f), CLOTH, -LIT); quad([tie(k), tie(k + 1), low(k + 1), low(k)], way(.2, .1, f), CLOTH, -LIT) } } } // curtains, tied back
    const face = way(0, 0, 1), Y = EAVES - .2, OUT = D + .5; box(put(0, Y, OUT), [.92, .17, .02], turned, [.45, .02, .1], .12); next(); write('MASSAGE', .056, (u, v) => put(u, Y + v, OUT + .025), face, YELLOW, .45); for (const u of [-.8, .8]) bar(put(u, Y + .17, OUT), put(u, Y + .45, OUT - .1), .006, .006, DARK, 3)
    next(); ball(put(0, 1.95, 0), .1, BULB, 9, 6, 1); bar(put(0, 2.05, 0), put(0, 3.1, 0), .006, .006, DARK, 3)
  }

  for (const [x, z, turned] of grills) { // half an oil drum on legs, coals, and on the grate what smells so good
    const put = frame(x, z, turned), W = .62, R = .27, TOP = .86, S = 8; next()
    for (const u of [-1, 1]) for (const d of [-1, 1]) bar(put(u * W * .8, TOP - .16, d * .16), put(u * W * .92, 0, d * .26), .016, .016, STEEL, 5)
    for (const k of [1, .93]) for (let i = 0; i < S; i++) { const on = (u: number, q: number) => { const a = q / S * PI; return put(u, TOP - sin(a) * R * k, -cos(a) * R * k) }, a = (i + .5) / S * PI, n = minus(put(0, -sin(a), -cos(a)), put(0, 0, 0)); quad([on(-W, i), on(W, i), on(W, i + 1), on(-W, i + 1)], n.map(v => k < 1 ? -v : v), DARK); if (k === 1) for (const s of [-1, 1]) for (const p of [put(s * W, TOP, 0), on(s * W, i), on(s * W, i + 1)]) corner(p, minus(put(s, 0, 0), put(0, 0, 0)), [.05, .03, .025], 0) }
    next(); for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) ball(put(-W * .9 + i / 11 * W * 1.8 + (r() - .5) * .03, TOP - .1 - .02 * r(), (k / 3 - .5) * .36), .036 + .014 * r(), r() < .7 ? COAL : [.35, .03, .01], 5, 3, .55 + .4 * r())
    next(); for (let i = 0; i <= 16; i++) bar(put((i / 8 - 1) * W, TOP + .01, -R), put((i / 8 - 1) * W, TOP + .01, R), .004, .004, STEEL, 3)
    for (let i = 0; i < 6; i++) { const u = -W * .86 + i * .095, brown = [.36 + .12 * r(), .11, .025]; next(); bar(put(u, TOP + .035, -.16), put(u, TOP + .035, .4), .004, .004, PLANK, 3); for (let k = 0; k < 4; k++) egg(put(u, TOP + .04, -.12 + k * .085), minus(put(0, 0, .045), put(0, 0, 0)), [0, .02, 0], minus(put(.032, 0, 0), put(0, 0, 0)), () => brown, 6, 4, LIT * 1.5) } // pork on sticks
    for (let i = 0; i < 2; i++) { const u = .1 + i * .19, m = put(u, TOP + .05, 0), along = minus(put(0, 0, .2), put(0, 0, 0)); next(); egg(m, along, [0, .035, 0], minus(put(.06, 0, 0), put(0, 0, 0)), up => up > .3 ? [.62, .58, .5] : [.4, .3, .2], 8, 6, LIT); for (const way of [1, -1]) for (const p of [put(u, TOP + .05, -.18), put(u - .06, TOP + .05, -.29), put(u + .06, TOP + .05, -.29)]) corner(p, [0, way, 0], [.45, .36, .25], 0) } // fish in a crust of salt
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const u = .48, d = -.1 + i * .2; egg(put(u + s * .035, TOP + .05, d), minus(put(s * .06, 0, .03), put(0, 0, 0)), [0, .035, 0], minus(put(0, 0, .045), put(0, 0, 0)), () => [.6, .22, .035], 7, 5, LIT * 1.5) } // chicken
    box(put(0, .3, -.42), [.3, .3, .2], turned, [.6, .12, .03], LIT * .6); box(put(0, .62, -.42), [.32, .025, .22], turned, WHITE, LIT) // the cool box
    next(); bar(put(-W - .12, 0, -.3), put(-W - .12, 2.15, -.3), .02, .02, PLANK, 5); bar(put(-W - .12, 2.15, -.3), put(-.1, 2.1, -.1), .012, .012, PLANK, 4); next(); ball(put(-.1, 2.02, -.1), .06, BULB, 7, 5, 1)
  }

  /** A durian: a green ball full of thorns. */
  const durian = (m: number[], R: number) => {
    const n = 34, tint = .8 + .4 * r(), skin = [.3 * tint, .3 * tint, .035], turn = r() * 6; next(); egg(m, [0, R * 1.12, 0], [R * .9, 0, 0], [0, 0, R * .9], () => skin.map(v => v * .5), 7, 5, LIT)
    for (let i = 0; i < n; i++) { const up = 1 - 2 * (i + .5) / n, a = i * 2.39996 + turn, f = sqrt(1 - up * up), o = [cos(a) * f, up, sin(a) * f], u = one(cross(o, Math.abs(up) > .9 ? [1, 0, 0] : [0, 1, 0])), w = cross(o, u), foot = (k: number) => { const t = k * 2.0944; return m.map((v, q) => v + (o[q] * .88 * (q === 1 ? 1.12 : .95) + (u[q] * cos(t) + w[q] * sin(t)) * .28) * R) }, tip = m.map((v, q) => v + o[q] * R * 1.24); for (let k = 0; k < 3; k++) { const t = (k + .5) * 2.0944, face = o.map((v, q) => v * .5 + u[q] * cos(t) + w[q] * sin(t)); corner(foot(k), face, skin, -LIT); corner(foot(k + 1), face, skin, -LIT); corner(tip, face, skin.map(v => v * 1.5), -LIT) } }
  }
  if (cart) { // two wheels, a heap of durians, one of them open, and a parasol
    const [x, z, turned] = cart, put = frame(x, z, turned), W = .95, D = .5, TOP = .82
    box(put(0, TOP - .1, 0), [W, .03, D], turned, PLANK, LIT); for (const d of [-1, 1]) box(put(0, TOP, d * D), [W, .12, .02], turned, d > 0 ? GREEN : PLANK, LIT * .6); for (const u of [-1, 1]) box(put(u * W, TOP, 0), [.02, .12, D], turned, GREEN)
    for (const u of [-.85, .85]) for (const d of [-.4, .4]) if (u > 0) box(put(u, .36, d), [.025, .36, .025], turned, WOOD)
    next(); for (const d of [-1, 1]) { const m = put(-.35, .36, d * (D + .06)), S = 18, on = (k: number, w: number) => { const a = k / S * 2 * PI; return put(-.35 + sin(a) * w, .36 + cos(a) * w, d * (D + .06)) }; for (let k = 0; k < S; k++) bar(on(k, .34), on(k + 1, .34), .022, .022, DARK, 4); for (let k = 0; k < S; k += 2) bar(m, on(k, .33), .005, .005, STEEL, 3); bar(put(-.35, .36, d * (D - .1)), put(-.35, .36, d * (D + .1)), .03, .03, STEEL) }
    for (const d of [-.4, .4]) bar(put(-W, TOP - .06, d), put(-W - .5, TOP + .1, d), .02, .02, WOOD); bar(put(-W - .5, TOP + .1, -.4), put(-W - .5, TOP + .1, .4), .02, .02, WOOD)
    for (const [y, n, m, wide] of [[TOP + .06, 6, 3, 1], [TOP + .24, 5, 2, .82], [TOP + .41, 3, 1, .5]] as const) for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) durian(put((n > 1 ? i / (n - 1) * 2 - 1 : 0) * W * .8 * wide + (r() - .5) * .04, y + .03 * r(), (m > 1 ? k / (m - 1) * 2 - 1 : 0) * D * .64 * (m > 2 ? 1 : .55)), .135 + .02 * r())
    { const m = put(W + .5, .52, .1); box(put(W + .5, .2, .1), [.3, .2, .24], turned, PLANK, LIT * .5); next(); egg(m, minus(put(.2, 0, 0), put(0, 0, 0)), [0, .1, 0], minus(put(0, 0, .15), put(0, 0, 0)), up => up > .2 ? [.86, .78, .5] : [.24, .25, .03], 9, 6, LIT); for (const u of [-.09, .06]) egg(put(W + .5 + u, .59, .1), minus(put(.075, 0, 0), put(0, 0, 0)), [0, .045, 0], minus(put(0, 0, .055), put(0, 0, 0)), () => [.95, .58, .06], 7, 5, LIT) } // open, with its yellow flesh
    const face = minus(put(0, 0, 1), put(0, 0, 0)); box(put(0, TOP + .01, D + .035), [.62, .125, .012], turned, YELLOW, .15); next(); write('DURIAN', .04, (u, v) => put(u, TOP + .01 + v, D + .052), face, [.02, .16, .03], .02)
    const pole = put(W * .7, 0, -D - .08); parasol(pole[0], pole[2], 0, 2.75, 1.55, RED, YELLOW); next(); ball(put(W * .3, 2.0, .1), .06, BULB, 7, 5, 1); bar(put(W * .3, 2.05, .1), put(W * .3, 2.4, .1), .006, .006, DARK, 3)
  }

  for (const [x, y, z, turned, coat, lies] of dogs) { // street dogs, fast asleep
    const f = frame(x, z, turned, y), put = (u: number, v: number, d: number) => f(u, v, d), ax = (u: number, v: number, d: number) => minus(put(u, v, d), put(0, 0, 0)), [top, belly] = COATS[coat], fur = (up: number) => up < -.25 ? belly : top, NOSE = [.02, .015, .015]; next()
    const ear = (m: number[], out: number[], back: number[]) => { for (const way of [1, -1]) { const n = cross(out, back).map(v => v * way); for (const p of [minus(m, back), m.map((v, i) => v + back[i]), m.map((v, i) => v + out[i])]) corner(p, n, top.map(v => v * .7), 0) } }
    if (lies === 'side') { // stretched out on its side, legs away from it
      egg(put(0, .12, .05), ax(.3, 0, 0), ax(0, .125, 0), ax(0, 0, .15), fur, 10, 7); egg(put(.2, .125, .05), ax(.17, 0, 0), ax(0, .13, 0), ax(0, 0, .16), fur, 9, 6); egg(put(-.24, .11, .04), ax(.15, 0, 0), ax(0, .115, 0), ax(0, 0, .14), fur, 9, 6)
      bar(put(.3, .12, .03), put(.45, .09, -.02), .09, .07, top, 8); egg(put(.5, .085, -.03), ax(.105, 0, -.01), ax(0, .075, 0), ax(0, 0, .085), () => top, 9, 6); egg(put(.62, .065, .0), ax(.085, 0, .03), ax(0, .042, 0), ax(-.01, 0, .045), () => belly, 8, 5); ball(put(.7, .068, .03), .02, NOSE, 6, 4)
      ear(put(.46, .15, -.07), ax(-.05, .07, -.06), ax(.035, 0, .02)); ear(put(.46, .05, -.1), ax(-.07, 0, -.08), ax(.035, .01, .02))
      for (const [u, v, w] of [[.26, .1, .03], [.2, .04, -.05], [-.24, .09, -.02], [-.3, .04, -.1]]) { const knee = put(u + w * .4, v * .8, .27), foot = put(u + w * 1.4 + .04, .03, .47); bar(put(u, v, .1), knee, .05, .03, top, 6); bar(knee, foot, .028, .02, top, 6); egg(foot, ax(0, 0, .04), ax(0, .022, 0), ax(.026, 0, 0), () => belly, 6, 4) }
      let p = put(-.37, .1, 0); for (let i = 1; i < 7; i++) { const q = put(-.37 - .06 * i + .003 * i * i, max(.03, .1 - .025 * i), -.012 * i * i); bar(p, q, .034 - .004 * i, .03 - .004 * i, top, 6); p = q }
    } else { // rolled up, its nose under its tail
      const R = .165, N = 11; for (let i = 0; i < N; i++) { const a = -.5 + i / (N - 1) * 4.1, thick = .115 + .03 * sin(i / (N - 1) * PI), m = put(sin(a) * R, thick * .92, cos(a) * R); egg(m, ax(cos(a) * .17, 0, -sin(a) * .17), ax(0, thick, 0), ax(sin(a) * thick, 0, cos(a) * thick), fur, 8, 5) } egg(put(0, .07, 0), ax(.15, 0, 0), ax(0, .08, 0), ax(0, 0, .15), () => belly, 7, 4)
      egg(put(-.17, .13, .17), ax(-.09, 0, -.03), ax(0, .08, 0), ax(-.03, 0, .08), () => top, 9, 6); egg(put(-.27, .09, .08), ax(-.05, -.01, -.075), ax(0, .043, 0), ax(-.035, 0, .025), () => belly, 8, 5); ball(put(-.315, .09, .005), .02, NOSE, 6, 4)
      ear(put(-.13, .2, .2), ax(.02, .1, .03), ax(-.035, 0, .02)); ear(put(-.19, .19, .12), ax(.03, .1, -.02), ax(-.03, 0, .03))
      let p = put(-.02, .1, -.27); for (let i = 1; i < 8; i++) { const a = -2.95 - i * .2, q = put(sin(a) * .3, .08 - .005 * i, cos(a) * .3); bar(p, q, .036 - .003 * i, .033 - .003 * i, top, 6); p = q }
    }
  }

  if (inhaler) { // yadom, the green pot with dried herbs that everybody here carries, a hundred times as big
    const [x, z, turned, H] = inhaler, R = H * .3, S = 40, m = frame(x, z, turned), GREEN2 = [.16, .56, .03], LABEL = [.88, .78, .03], INK = [.62, .03, .015], NUT = [.2, .085, .03]
    const rings: [wide: number, y: number, c: Colour, shines: number][] = [[R * .94, 0, GREEN2, 0], [R, H * .015, GREEN2, .012], [R, H * .05, GREEN2, .012], [R, H * .62, LABEL, .015], [R, H * .69, GREEN2, .012], [R * .95, H * .705, GREEN2, .012], [R * .95, H * .74, GREEN2, .01], [R * 1.05, H * .74, GREEN2, .005], [R * 1.05, H * .975, GREEN2, .012], [R * 1.02, H * .993, GREEN2, .012], [R * .96, H, GREEN2, .012], [.001, H, GREEN2, .012]]
    for (let i = 1; i < rings.length; i++) { next(); const [w, y] = rings[i - 1], [v, h, c, shines] = rings[i], l = hypot(h - y, v - w) || 1; for (let k = 0; k < S; k++) { const on = (q: number, R: number, y: number) => m(sin(q / S * 2 * PI) * R, y, cos(q / S * 2 * PI) * R), a = (k + .5) / S * 2 * PI; quad([on(k, w, y), on(k + 1, w, y), on(k + 1, v, h), on(k, v, h)], minus(m(sin(a) * (h - y) / l, (w - v) / l, cos(a) * (h - y) / l), m(0, 0, 0)), c, -shines) } }
    // The label, twice round the pot: the name, a happy coconut in front of a red sun, and small print beside it
    for (const side of [0, PI]) {
      const on = (u: number, v: number, lift = 1) => { const a = side + u / R; return m(sin(a) * (R + .012 * lift), v, cos(a) * (R + .012 * lift)) }, out = (u: number) => { const a = side + u / R; return minus(m(sin(a), 0, cos(a)), m(0, 0, 0)) }
      const disc = (u: number, v: number, a: number, b: number, c: Colour, lift: number) => { next(); for (let k = 0; k < 16; k++) { const at = (q: number, way: number) => on(u - cos(q / 16 * PI) * a, v + way * sin(q / 16 * PI) * b, lift); quad([at(k, -1), at(k + 1, -1), at(k + 1, 1), at(k, 1)], out(u), c, -.03) } } // in upright strips, so that it bends with the pot
      const line = (points: number[][], w: number, c: Colour, lift: number) => { next(); for (let i = 1; i < points.length; i++) { const [a, b] = points[i - 1], [c2, d] = points[i], l = hypot(c2 - a, d - b) || 1, p = (c2 - a) / l * w / 2, q = (d - b) / l * w / 2; quad([on(a - p + q, b - q - p, lift), on(c2 + p + q, d + q - p, lift), on(c2 + p - q, d + q + p, lift), on(a - p - q, b - q + p, lift)], out((a + c2) / 2), c, -.03) } }
      const loop = (u: number, v: number) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => [u + .1 * sin(k * PI / 4), v + .1 * cos(k * PI / 4)])
      // Yadom in Thai letters, each a few strokes in a square of one by one
      const thai: number[][][][] = [[loop(.2, .88), [[.1, .85], [.1, .7], [.3, .52], [.1, .36], [.1, 0], [.8, 0], [.8, 1]]], [[[.05, .74], [.15, .93], [.32, 1], [.48, .92], [.55, .72], [.55, 0]]], [loop(.36, .5), [[.46, .5], [.17, 0], [.08, .5], [.15, .84], [.44, 1], [.73, .84], [.8, .6], [.8, 0]]], [loop(.13, .9), [[.23, .9], [.23, .1]], loop(.13, .1), [[.23, .24], [.8, 0], [.8, 1]]]]
      const word = (left: number, low: number, size: number) => { let u = left; for (const [i, strokes] of thai.entries()) { for (const points of strokes) line(points.map(([a, b]) => [u + a * size, low + b * size]), size * .13, INK, 1); u += size * [1.05, .8, 1.05, 1][i] } }
      word(-H * .175, H * .51, H * .09); const v = H * .315
      disc(0, v, H * .15, H * .15, RED, 1); disc(0, v, H * .1, H * .108, NUT, 2); for (const u of [-1, 1]) { disc(u * H * .036, v + H * .025, H * .023, H * .029, WHITE, 3); disc(u * H * .032, v + H * .022, H * .011, H * .015, DARK, 4) } line([-3, -2, -1, 0, 1, 2, 3].map(k => [k * H * .016, v - H * (.055 - .0035 * k * k)]), H * .012, WHITE, 3)
      next(); write('YADOM', H * .0135, (a, b) => on(a, H * .1 + b), out(0), INK, .03)
      const E = R * PI / 2; word(E - H * .12, H * .535, H * .06); for (let k = 0; k < 8; k++) { let u = E - H * .155; next(); while (u < E + H * .13) { const w = H * (.015 + .035 * r()), low = H * (.485 - k * .037); quad([on(u, low), on(u + w, low), on(u + w, low + H * .014), on(u, low + H * .014)], out(u), k % 3 ? [.05, .22, .02] : INK, -.03); u += w + H * .009 } } next(); for (let k = 0; k < 8; k++) { const at = (q: number, v: number) => on(E + H * (q / 8 * .3 - .15), v); quad([at(k, H * .095), at(k + 1, H * .095), at(k + 1, H * .15), at(k, H * .15)], out(E), WHITE, -.03) }
    }
  }
}
