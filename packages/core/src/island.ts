// An island for a theme: where its beach is, and what stands on it. Nothing here draws, so the page and the Unreal app take it from here.
import { beach } from './beach.ts'
import { craft } from './crafts.ts'
import type { Island, Point3, Theme } from './types.ts'

/** The shader knows so many islands, and the crowd so many dancers. */
export const ISLES = 2, DANCERS = 2

/** How many metres a spot lies inside the beach of the nearest island, below 0 in the sea. As SeaLand in Shaders/Sea.ush of the app. */
export function landAt(isles: Island['isles'], x: number, z: number) {
  return Math.max(...isles.map(([cx, cz, r]) => { const dx = x - cx, dz = z - cz, a = Math.atan2(dz, dx); return r * (1 + .05 * Math.sin(a * 3 + .7) + .035 * Math.sin(a * 5 + 2.1) + .015 * Math.sin(a * 11 + .4)) - Math.hypot(dx, dz) }))
}

/** Triangles, three corners each. colour: as light, not as on a screen. sway: how far a corner goes with the wind, 0 to 1. From 0 to -1: it stands still and shines by itself. From -2 to -3: it shines when its turn comes, as lights that run round a wheel. From 2 to 3: it shines and flies up, see RISE, and what comes after the 2 is how far it has come. piece: corners with the same number are lit as one. */
export interface Growth { at: number[]; facing: number[]; colour: number[]; sway: number[]; piece: number[] }

const TRUNK = [[.21, .15, .1], [.3, .23, .16]], COCONUT = [.2, .13, .05], RED = [.42, .015, .03], GOLD = [.75, .45, .09]
const BARK = [.075, .045, .035], PINK = [.86, .27, .4], PALE = [.92, .58, .66], VERMILION = [.72, .075, .02], INK = [.018, .016, .018], STONE = [.2, .2, .19], FLAME = [1, .56, .2], PAPER = [.9, .008, .012]
const { sin, cos, hypot, max } = Math

/** What grows and stands on an island, and the podiums of the dancers. */
export function growthOf({ place, dancers = [] }: Pick<Theme, 'place' | 'dancers'>): Growth {
  const out: Growth = { at: [], facing: [], colour: [], sway: [], piece: [] }; let s = 9, piece = 0; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  const corner = (p: number[], n: number[], c: readonly number[], w: number) => { const l = hypot(...n) || 1; out.at.push(...p); out.facing.push(...n.map(v => v / l)); out.colour.push(...c); out.sway.push(w); out.piece.push(piece) }
  /** A tube through rings of [middle, radius, sway]. colour: of each ring that begins a piece of it. */
  const tube = (rings: [Point3, number, number][], sides: number, colour: (i: number) => readonly number[]) => {
    const on = ([[x, y, z], w]: (typeof rings)[number], j: number) => { const a = j / sides * 2 * Math.PI; return [x + cos(a) * w, y, z + sin(a) * w] }, out = (j: number) => { const a = j / sides * 2 * Math.PI; return [cos(a), .12, sin(a)] }
    for (let i = 0; i + 1 < rings.length; i++) { const [p, q] = [rings[i], rings[i + 1]], c = colour(i); if (i % 3 === 0) piece++; for (let j = 0; j < sides; j++) for (const [ring, k] of [[p, j], [q, j], [q, j + 1], [p, j], [q, j + 1], [p, j + 1]] as const) corner(on(ring, k), out(k), c, ring[2]) }
  }
  const ball = (x: number, y: number, z: number, w: number, c: number[], sway: number) => tube([-1, -.6, 0, .6, 1].map(k => [[x, y + k * w * 1.1, z], w * Math.sqrt(1 - k * k) + .001, sway]), 6, () => c)

  for (const [x, z, high, leans] of place?.palms ?? []) {
    const far = high * (.18 + .16 * r()), N = 12, middle = (t: number): Point3 => [x + cos(leans) * far * t * t, high * t * (1 - .06 * t), z + sin(leans) * far * t * t], [cx, cy, cz] = middle(1)
    tube(Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [[...middle(t)], .1 + .05 * (1 - t) + .13 * Math.exp(-t * 14), .3 * t * t] as [Point3, number, number] }), 7, i => TRUNK[i % 2])
    for (let i = 0, a = r() * 6; i < 6; i++, a += 1.1) ball(cx + cos(a) * .2, cy - .16 - .08 * (i % 2), cz + sin(a) * .2, .115, COCONUT, .3)
    const FRONDS = 15, turned = r() * 6, STEPS = 13
    for (let f = 0; f < FRONDS; f++) {
      piece++; const a = turned + f * 2.39996, young = f / (FRONDS - 1), long = 2.5 + .9 * r(), green = [.055 + .07 * young, .16 + .12 * r(), .03], [ax, az] = [cos(a), sin(a)], drop = 1.5 + .5 * r(); let up = -.25 + 1.35 * young, p: Point3 = [cx, cy, cz]; if (r() < .13) { green[0] = .24; green[1] = .17 }
      for (let i = 0; i < STEPS; i++) {
        const u = i / STEPS, step = long / STEPS, q: Point3 = [p[0] + ax * cos(up) * step, p[1] + sin(up) * step, p[2] + az * cos(up) * step], w0 = .3 + .7 * u, w1 = .3 + .7 * (u + 1 / STEPS), rib = .035 * (1 - u), face = [-ax * sin(up), max(.35, cos(up)), -az * sin(up)], side = [-az, 0, ax]
        const at = (o: Point3, k: number, down = 0, on = 0): number[] => [o[0] + side[0] * k + ax * on, o[1] - down, o[2] + side[2] * k + az * on], stalk = green.map(v => v * 1.5)
        for (const [o, k, w] of [[p, -rib, w0], [q, -rib, w1], [q, rib, w1], [p, -rib, w0], [q, rib, w1], [p, rib, w0]] as const) corner(at(o, k), face, stalk, w)
        const leaf = .85 * Math.pow(sin(Math.PI * Math.min(1, .16 + u * .84)), .7) + .06; if (i) for (const k of [-1, 1]) { // a leaflet on each side hangs down a little and points ahead
          const tip = at(q, k * leaf * .78, leaf * (.42 + .16 * r()), leaf * .5 * cos(up)), n = [face[0] + side[0] * k * .5, face[1], face[2] + side[2] * k * .5], shade = green.map(v => v * (.8 + .4 * r()))
          corner(at(p, 0), n, shade, w0); corner(at(q, 0), n, shade, w1); corner(tip, n, shade.map(v => v * 1.35), Math.min(1, w1 + .12))
        }
        p = q; up -= drop / STEPS * (.55 + 1.5 * u)
      }
    }
  }
  for (const [x, z, high, reach] of place?.cherries ?? []) {
    const lean = r() * 6, foot: Point3 = [x, 0, z], fork: Point3 = [x + cos(lean) * .35, high * .34, z + sin(lean) * .35], puffs: [Point3, number][] = [[[x + cos(lean) * .3, high * .84, z + sin(lean) * .3], reach * .42]]
    const limb = (from: Point3, to: Point3, thick: number, thin: number, sways: number) => { const N = 5, bend = .1 * hypot(to[0] - from[0], to[2] - from[2]); tube(Array.from({ length: N + 1 }, (_, i) => { const t = i / N, up = bend * sin(t * Math.PI) * 1.4; return [[from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + up, from[2] + (to[2] - from[2]) * t], thick + (thin - thick) * t + (from === foot ? .12 * Math.exp(-t * 9) : 0), sways * t * t] as [Point3, number, number] }), 6, () => BARK) }
    limb(foot, fork, .19, .15, .02)
    for (let i = 0, a = r() * 6; i < 9; i++, a += 2.39996) { const far = reach * (i % 3 ? .74 : .4) * (.85 + .3 * r()), to: Point3 = [x + cos(a) * far, high * (i % 3 ? .58 + .12 * r() : .76), z + sin(a) * far]; limb(fork, to, .1, .03, .2); puffs.push([to, reach * (.3 + .1 * r())]) }
    for (const [[px, py, pz], wide] of puffs) {
      piece++; const n = Math.round(90 + 480 * wide * wide / reach)
      for (let i = 0; i < n; i++) { // petals in bunches, as triangles that lie on a flat ball
        const up = 1 - 2 * (i + .5) / n, a = i * 2.39996, flat = Math.sqrt(1 - up * up), k = wide * (.72 + .36 * r()), out = [cos(a) * flat, up, sin(a) * flat], p = [px + out[0] * k, py + out[1] * k * .62, pz + out[2] * k], half = .085 + .08 * r(), turn = r() * 6, tilt = r() * 2 - 1
        const shade = (.72 + .28 * r()) * (.72 + .28 * (up * .5 + .5)), c = (r() < .22 ? PALE : PINK).map(v => v * shade), face = [out[0], out[1] + .5, out[2]]
        // It lies the way it faces, a little tilted. Leaning another way, it would show its unlit back
        const long = hypot(...face), f = face.map(v => v / long), l = hypot(f[1], f[2]) || 1, u = [0, f[2] / l, -f[1] / l], w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]
        for (let j = 0; j < 3; j++) { const b = turn + j * 2.0944; corner(p.map((v, q) => v + (cos(b) * u[q] + sin(b) * w[q] + sin(b) * tilt * f[q]) * half), face, c, .22) }
      }
    }
    piece++; for (let i = 0; i < 70; i++) { const a = r() * 6.2832, far = reach * 1.35 * Math.sqrt(r()), turn = r() * 6, c = (i % 3 ? PINK : PALE).map(v => v * .8), [px, pz] = [x + cos(a) * far, z + sin(a) * far]; for (let j = 0; j < 3; j++) { const b = turn - j * 2.0944, half = .05; corner([px + cos(b) * half, .015, pz + sin(b) * half], [0, 1, 0], c, 0) } } // petals on the ground
  }
  /** A box that may be turned round the upright. at: its middle. to: from there to its sides. wide: how much wider it is at the top. */
  const box = ([x, y, z]: Point3, [w, h, d]: Point3, turned: number, c: readonly number[], shines = 0, wide = 1) => {
    piece++; const [co, si] = [cos(turned), sin(turned)], on = (u: number, v: number, t: number) => { const k = v > 0 ? wide : 1, px = u * w * k, pz = t * d * k; return [x + px * co + pz * si, y + v * h, z - px * si + pz * co] }
    for (const [n, a, b] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]] as const) {
      const face = [n[0] * co + n[2] * si, n[1], n[2] * co - n[0] * si], at = (u: number, v: number) => on(n[0] + a[0] * u + b[0] * v, n[1] + a[1] * u + b[1] * v, n[2] + a[2] * u + b[2] * v); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) corner(at(u, v), face, c, -shines)
    }
  }
  if (place?.crafts) for (const make of [craft, beach]) make(place.crafts, { corner, tube, box, r, next: () => { piece++ } })
  for (const [x, z, high, turned] of place?.gates ?? []) {
    const [co, si] = [cos(turned), sin(turned)], put = (u: number, y: number, d = 0): Point3 => [x + u * co + d * si, y * high, z - u * si + d * co], half = high * .36, thick = high * .042
    for (const side of [-1, 1]) {
      tube([0, .1, .1, .82].map((t, i) => { const [px, , pz] = put(side * half * (1.09 - .09 * t / .82), 0); return [[px, t * high - (i ? 0 : .5), pz], thick * (i < 2 ? 1.18 : 1 - .15 * t), 0] as [Point3, number, number] }), 12, i => i < 2 ? INK : VERMILION)
      for (const d of [-1, 1]) { const [px, , pz] = put(side * half * 1.08, 0, d * high * .17); tube([[[px, -.5, pz], thick * .62, 0], [[px, high * .42, pz], thick * .55, 0]], 10, () => VERMILION); box(put(side * half * 1.08, .43, d * high * .17), [thick * .8, thick * .3, thick * .8], turned, INK) } // the small posts that hold it in the water
      for (const y of [.14, .34]) box(put(side * half * 1.07, y), [thick * .35, thick * .4, high * .19], turned, VERMILION)
    }
    box(put(0, .63), [half * 1.34, thick * .75, thick * .5], turned, VERMILION); box(put(0, .73), [high * .045, high * .055, thick * .35], turned, INK); box(put(0, .73, thick * .3), [high * .032, high * .042, thick * .12], turned, GOLD, .25) // the lower beam and the plate over it
    for (const [y, tall, deep, long, c] of [[.835, .75, .95, 1.42, VERMILION], [.885, .55, 1.25, 1.5, VERMILION], [.918, .3, 1.6, 1.56, INK]] as const) for (let i = 0, N = 14; i < N; i++) { // the upper beams rise at both ends
      const u = (i + .5) / N * 2 - 1, w = half * long; box(put(u * w, y + .045 * u * u * u * u), [w / N * 1.03, thick * tall + high * .01 * u * u, thick * deep], turned, [...c])
    }
  }
  for (const [x, z, turned] of place?.lanterns?.stone ?? []) {
    const at = (y: number): Point3 => [x, y, z]
    tube([[at(0), .34, 0], [at(.14), .3, 0], [at(.14), .13, 0], [at(.8), .11, 0], [at(.86), .27, 0], [at(.96), .29, 0]], 6, () => STONE)
    for (const k of [-1, 1]) for (const l of [-1, 1]) box([x + cos(turned) * k * .15 + sin(turned) * l * .15, 1.11, z - sin(turned) * k * .15 + cos(turned) * l * .15], [.035, .15, .035], turned, STONE)
    box(at(1.11), [.14, .145, .14], turned, FLAME, 1)
    tube([[at(1.24), .43, 0], [at(1.31), .42, 0], [at(1.52), .1, 0], [at(1.56), .07, 0], [at(1.64), .1, 0], [at(1.76), .005, 0]], 6, () => STONE)
  }
  for (const [x, z, turned] of place?.lanterns?.paper ?? []) {
    tube([[[x, 0, z], .05, 0], [[x, 3.1, z], .04, 0]], 8, () => BARK); box([x, 2.95, z], [.72, .03, .03], turned, BARK)
    for (const k of [-1, 1]) {
      const [px, pz] = [x + cos(turned) * k * .6, z - sin(turned) * k * .6], rings = [[.36, .1], [.32, .19], [.2, .26], [0, .285], [-.2, .26], [-.32, .19], [-.36, .1]]
      tube(rings.map(([y, w]) => [[px, 2.42 - y, pz], w, -.3] as [Point3, number, number]), 14, () => PAPER); for (const y of [2.8, 2.03]) box([px, y, pz], [.085, .03, .085], turned, INK); box([px, 2.87, pz], [.008, .06, .008], turned, INK)
    }
  }
  for (const [x, z, turned] of place?.lanterns?.floating ?? []) { box([x, .05, z], [.25, .04, .25], turned, BARK); box([x, .27, z], [.17, .19, .17], turned, FLAME, 1, 1.12) }
  for (const [x, high, z] of dancers) {
    const R = .46, ring = (y: number, w: number): [Point3, number, number] => [[x, y, z], w, 0], bands: [number, number, number[]][] = [[0, R + .03, GOLD], [.07, R + .03, GOLD], [.07, R, RED], [high - .06, R, RED], [high - .06, R + .03, GOLD], [high, R + .03, GOLD]]
    tube(bands.map(([y, w]) => ring(y, w)), 28, i => bands[i][2]); piece++
    for (let j = 0; j < 28; j++) { const [a, b] = [j, j + 1].map(k => k / 28 * 2 * Math.PI), on = (v: number) => [x + cos(v) * (R + .03), high, z + sin(v) * (R + .03)]; for (const p of [[x, high, z], on(b), on(a)]) corner(p, [0, 1, 0], RED, 0) }
  }
  for (let i = 0; i < out.sway.length; i += 3) { // the corners of each triangle run round the side that it faces, or Unreal and the page light it from behind
    const [a, b, c] = [0, 1, 2].map(k => out.at.slice((i + k) * 3, (i + k) * 3 + 3)), [u, v] = [b, c].map(q => q.map((w, k) => w - a[k])), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (n.reduce((sum, w, k) => sum + w * [0, 1, 2].reduce((all, q) => all + out.facing[(i + q) * 3 + k], 0), 0) >= 0) continue
    for (const list of [out.at, out.facing, out.colour, out.sway, out.piece]) { const wide = list.length / out.sway.length, from = (i + 1) * wide; list.splice(from, wide * 2, ...list.slice(from + wide, from + wide * 2), ...list.slice(from, from + wide)) }
  }
  return out
}
