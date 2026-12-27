// Shapes that several stages share: grown wood, leaves, plants and lanterns, and tools for surfaces that lights fall on.
import * as T from 'three'
import { at, box, merge, V } from './geometry.ts'
import type { Kit } from './kit.ts'

export type Vec = T.Vector3
/** Random numbers that are the same on every visit. */
export const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** A round limb along a path, with a radius for every point. swell: thicker or thinner by height and angle, such as roots. */
export function limb(path: Vec[], radii: number[], sides = 7, swell: (y: number, angle: number) => number = () => 1) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], up = V(0, 1, 0), side = V(1, 0, 0); let way = 0
  path.forEach((p, i) => {
    const dir = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize(); if (i) way += p.distanceTo(path[i - 1])
    side.addScaledVector(dir, -side.dot(dir)); if (side.lengthSq() < 1e-4) side.copy(up).cross(dir); side.normalize(); const other = dir.clone().cross(side)
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * 2 * Math.PI, r = radii[i] * swell(p.y, a), v = p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r)
      pos.push(v.x, v.y, v.z); uv.push(k / sides * Math.max(1, Math.round(radii[0] * 5)), way * .8)
      if (i && k) { const q = i * (sides + 1) + k, w = q - sides - 1; index.push(w - 1, q - 1, w, w, q - 1, q) }
    }
  })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals()
  const n = g.attributes.normal; for (let i = 0; i < path.length; i++) { const a = i * (sides + 1), b = a + sides, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z) } // no seam
  return g
}

/** Points on a smooth curve through a few. */
export const curve = (points: Vec[], n: number) => new T.CatmullRomCurve3(points).getSpacedPoints(n)

/** Triangles from corners, three by three, each with its place on the texture. */
export function sheet(corners: [Vec, number, number][]) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(corners.flatMap(([p]) => [p.x, p.y, p.z]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(corners.flatMap(([, u, v]) => [u, v]), 2)); g.computeVertexNormals(); return g
}

/** A tuft of n leaves round the origin. Every leaf is folded along its middle and takes one shade from the texture. */
export function leaves(radius: number, n: number, size: number, r: () => number) {
  const out: [Vec, number, number][] = []
  for (let i = 0; i < n; i++) {
    const c = V(r() * 2 - 1, (r() * 2 - 1) * .62, r() * 2 - 1).multiplyScalar(radius * (.55 + .45 * r())), a = r() * 2 * Math.PI, l = size * (.7 + .6 * r()), along = V(Math.cos(a), -.35 - .5 * r(), Math.sin(a)).normalize(), across = V(-Math.sin(a), (r() - .5) * .9, Math.cos(a)).normalize(), u = r()
    const foot = c, tip = c.clone().addScaledVector(along, l), left = c.clone().addScaledVector(along, l * .45).addScaledVector(across, l * .3), right = c.clone().addScaledVector(along, l * .45).addScaledVector(across, -l * .3)
    out.push([foot, u, 0], [left, u, .5], [tip, u, 1], [foot, u, 0], [tip, u, 1], [right, u, .5])
  }
  return sheet(out)
}

/** A fern or another low plant: n arching blades. */
export function fern(height: number, n: number, r: () => number) {
  const out: [Vec, number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i + r() * .7) / n * 2 * Math.PI, reach = height * (.55 + .6 * r()), top = height * (.65 + .45 * r()), u = r(), w = height * .075, dx = Math.cos(a), dz = Math.sin(a)
    const p = (t: number) => V(dx * reach * t * (.5 + .5 * t), top * (1.7 * t - .95 * t * t), dz * reach * t * (.5 + .5 * t)), wide = (t: number) => w * (t < .15 ? .4 : 1.15 - t)
    for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4, e = (t: number, s: number) => p(t).add(V(-dz * wide(t) * s, 0, dx * wide(t) * s)), A = e(t0, -1), B = e(t0, 1), C = e(t1, -1), D = e(t1, 1); out.push([A, u, t0], [B, u, t0], [C, u, t1], [B, u, t0], [D, u, t1], [C, u, t1]) }
  }
  return sheet(out)
}

export type Place = (x: number, y: number, z: number, ry?: number) => T.Matrix4
/** Places parts inside something that itself stands somewhere and is turned. */
export const inside = (x: number, z: number, turn = 0, y = 0): Place => { const base = at(x, y, z, turn); return (a, b, c, ry = 0) => base.clone().multiply(at(a, b, c, ry)) }

/** A lantern with pierced metal sides and a candle. */
export function lantern({ prop, candle }: Kit, name: string, group: string, x: number, y: number, z: number, h = .55, turn = .3) {
  const p = inside(x, z, turn, y), w = h * .42, metal = [box(w * 1.12, h * .07, w * 1.12).translate(0, h * .035, 0), box(w * 1.12, h * .04, w * 1.12).translate(0, h * .68, 0), new T.ConeGeometry(w * .86, h * .2, 4).rotateY(Math.PI / 4).translate(0, h * .8, 0), new T.TorusGeometry(h * .055, h * .012, 5, 12).translate(0, h * .95, 0)]
  for (const a of [-1, 1]) for (const b of [-1, 1]) metal.push(box(h * .035, h * .62, h * .035).translate(a * w / 2, h * .37, b * w / 2))
  prop(name + '_frame', { group, material: 'copper', shape: merge(metal), at: p(0, 0, 0) })
  prop(name + '_sides', { group, material: 'lantern', shape: merge([0, 1, 2, 3].map(i => new T.PlaneGeometry(w * .94, h * .6).translate(0, h * .37, w * .48).rotateY(i * Math.PI / 2))), at: p(0, 0, 0), flatLight: true })
  candle(V(x, y + h * .4, z))
}

/**
 * The same surface out of smaller triangles, none with an edge longer than max. The page works out light per corner, so a large wall needs many.
 * Triangles that share an edge split it in the same place, so no gaps open.
 */
export function fine(geo: T.BufferGeometry, max: number) {
  if (geo.index) geo = geo.toNonIndexed()
  const sizes = [['position', 3], ['normal', 3], ['uv', 2]] as const, out: Record<string, number[]> = { position: [], normal: [], uv: [] }, { position: p } = geo.attributes
  type Corner = number[] // position, normal and place on the texture in one row
  const corner = (i: number): Corner => sizes.flatMap(([k, n]) => Array.from({ length: n }, (_, j) => geo.attributes[k].array[i * n + j])), far = (a: Corner, b: Corner) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid = (a: Corner, b: Corner) => a.map((v, i) => (v + b[i]) / 2)
  const todo: [Corner, Corner, Corner][] = []; for (let i = 0; i < p.count; i += 3) todo.push([corner(i), corner(i + 1), corner(i + 2)])
  for (let t = todo.pop(); t; t = todo.pop()) {
    const [a, b, c] = t, e = [far(a, b), far(b, c), far(c, a)], long = Math.max(...e)
    if (long <= max) { for (const q of t) { out.position.push(q[0], q[1], q[2]); out.normal.push(q[3], q[4], q[5]); out.uv.push(q[6], q[7]) } continue }
    const k = e.indexOf(long), [x, y, z] = [[a, b, c], [b, c, a], [c, a, b]][k], m = mid(x, y); todo.push([x, m, z], [m, y, z])
  }
  const g = new T.BufferGeometry(); for (const [k, n] of sizes) g.setAttribute(k, new T.Float32BufferAttribute(out[k], n)); return g
}

/** For every corner of a surface, the number of the point nearest to it: which pixel shines through there. */
export function nearest(geo: T.BufferGeometry, points: Vec[]) {
  const p = geo.attributes.position, v = V(0, 0, 0)
  return Array.from({ length: p.count }, (_, i) => { v.fromBufferAttribute(p, i); let best = 0, d = Infinity; points.forEach((q, k) => { const e = q.distanceToSquared(v); if (e < d) { d = e; best = k } }); return best })
}
