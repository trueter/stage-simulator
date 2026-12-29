// An island for a theme: where its beach is, and what stands on it. Nothing here draws, so the page and the Unreal app take it from here.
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
  /** A box that may be turned round the upright. at: its middle. to: from there to its sides. wide: how much wider it is at the top. */
  const box = ([x, y, z]: Point3, [w, h, d]: Point3, turned: number, c: readonly number[], shines = 0, wide = 1) => {
    piece++; const [co, si] = [cos(turned), sin(turned)], on = (u: number, v: number, t: number) => { const k = v > 0 ? wide : 1, px = u * w * k, pz = t * d * k; return [x + px * co + pz * si, y + v * h, z - px * si + pz * co] }
    for (const [n, a, b] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]] as const) {
      const face = [n[0] * co + n[2] * si, n[1], n[2] * co - n[0] * si], at = (u: number, v: number) => on(n[0] + a[0] * u + b[0] * v, n[1] + a[1] * u + b[1] * v, n[2] + a[2] * u + b[2] * v); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) corner(at(u, v), face, c, -shines)
    }
  }
  if (place?.crafts) craft(place.crafts, { corner, tube, box, r, next: () => { piece++ } })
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
