// Shapes and placements that every stage needs.
import * as T from 'three'

export const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
export const at = (x: number, y: number, z: number, ry = 0, rz = 0) => new T.Matrix4().makeRotationFromEuler(new T.Euler(0, ry, rz)).setPosition(x, y, z)
export const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d)

/** A square bar between two points. */
export function beam(a: T.Vector3, b: T.Vector3, w: number, d = w): [T.BufferGeometry, T.Matrix4] {
  const len = a.distanceTo(b), m = new T.Matrix4(), dir = b.clone().sub(a).normalize()
  const side = Math.abs(dir.z) > .9 ? V(1, 0, 0) : V(0, 0, 1)
  const x = dir.clone().cross(side).normalize(), z = x.clone().cross(dir)
  m.makeBasis(x, dir, z).setPosition(a.clone().add(b).multiplyScalar(.5))
  return [new T.BoxGeometry(w, len, d, 1, Math.max(1, Math.round(len / .35)), 1), m]
}

/** One shape out of several: positions, normals and uvs only. */
export function merge(list: T.BufferGeometry[]) {
  const out = new T.BufferGeometry()
  list = list.map(g => g.index ? g.toNonIndexed() : g)
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
    const arr = new Float32Array(list.reduce((t, g) => t + g.attributes[k].array.length, 0)); let o = 0
    for (const g of list) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length }
    out.setAttribute(k, new T.BufferAttribute(arr, n))
  }
  return out
}
export const poly = (pts: number[][]) => new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))))

/** Moves a shape to its place. Mirrored parts get their triangles flipped so they still face outwards. */
export function place(geo: T.BufferGeometry, m: T.Matrix4) {
  if (geo.index) geo = geo.toNonIndexed()
  geo = geo.clone().applyMatrix4(m)
  if (m.determinant() < 0) {
    for (const k in geo.attributes) {
      const a = geo.attributes[k], n = a.itemSize
      for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) {
        const p = (i + 1) * n + c, q = (i + 2) * n + c, t = a.array[p]; a.array[p] = a.array[q]; a.array[q] = t
      }
    }
  }
  return geo
}

/** The points of a line, back to the first one if it is closed. */
export const outline = (f: { pts: T.Vector3[]; closed?: boolean }) => f.closed ? [...f.pts, f.pts[0]] : f.pts

/** The middle of each pixel along a line. */
export function pixelsAlong(p: T.Vector3[], count: number, length: number) {
  const out: T.Vector3[] = []; let k = 0, done = 0
  for (let i = 0; i < count; i++) {
    const want = (i + .5) / count * length
    while (k < p.length - 2 && done + p[k].distanceTo(p[k + 1]) < want) done += p[k].distanceTo(p[++k])
    out.push(p[k].clone().lerp(p[k + 1], Math.min(1, (want - done) / (p[k].distanceTo(p[k + 1]) || 1))))
  }
  return out
}

/** Distance along a ray to a block, or Infinity. */
export function hitBlock(b: { m: T.Matrix4; inv?: number[]; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const e = b.inv ??= b.m.clone().invert().elements, ox = e[0] * x + e[4] * y + e[8] * z + e[12], oy = e[1] * x + e[5] * y + e[9] * z + e[13], oz = e[2] * x + e[6] * y + e[10] * z + e[14], vx = e[0] * dx + e[4] * dy + e[8] * dz, vy = e[1] * dx + e[5] * dy + e[9] * dz, vz = e[2] * dx + e[6] * dy + e[10] * dz
  let n = -Infinity, f = Infinity; for (const [o, v, a, c] of [[ox, vx, b.x0, b.x1], [oy, vy, b.y0, b.y1], [oz, vz, b.z0, b.z1]]) { if (Math.abs(v) < 1e-9) { if (o < a || o > c) return Infinity; continue } const p = (a - o) / v, q = (c - o) / v; n = Math.max(n, Math.min(p, q)); f = Math.min(f, Math.max(p, q)) }
  return n > .02 && n <= f ? n : Infinity
}

/** LED spirals are eight-sided and begin at this share of the radius, where the first ring of the LED sketches for the umbrellas is. The page draws them the same way. */
export const SPIRAL_START = .1
/** How far the edge of an eight-sided umbrella is from its middle in this direction, as a share of the way to a corner. Angle 0 is a corner. */
export const octagon = (angle: number) => { const eighth = Math.PI / 4, a = (angle % eighth + eighth) % eighth; return Math.cos(eighth / 2) / Math.cos(a - eighth / 2) }
