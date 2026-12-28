// Parachutes that hang over the dance floor from lines between the tower and poles. An LED strip lies on top of each, so that the cloth glows from behind.
import { at, limb, merge, nearest, pixelsAlong, sheet, V } from '@stage/core'
import type { Kit, Sizes, Vec } from '@stage/core'
import * as T from 'three'

const GROUP = 'Parachutes', RIG = 'Rigging', GORES = 24, SAG = .42
/** Name, place of the middle, and how much higher or lower it hangs than the others. */
export const CANOPIES: { id: 'blue' | 'green' | 'olive'; name: string; zone: string; x: number; z: number; up: number }[] = [
  { id: 'blue', name: 'Blue parachute', zone: 'canopy_1', x: -1.7, z: 2.7, up: .25 },
  { id: 'green', name: 'Green parachute', zone: 'canopy_2', x: 3.7, z: 1.3, up: 0 },
  { id: 'olive', name: 'Olive parachute', zone: 'canopy_3', x: -7.6, z: 2.6, up: -.2 },
]
/** Poles that carry the lines away from the tower: x, z, height. */
const POLES: [number, number, number][] = [[7.5, -3.4, 6.3], [7.5, 5.5, 6.3]]
/** Where the lines end on the building beside the audience, under its upper roof. */
const HOOKS = [V(-2.5, 5, 8.3), V(-9.6, 5, 8.3)]

export function parachutes(kit: Kit, s: Sizes, tower: { x: number; z: number; y: number }) {
  const { prop, line } = kit, R = s.canopyR, H = R * .36, shades: Vec[][] = []
  /** Height of the cloth above the rim: r from 0 in the middle to 1 at the rim. The cloth bulges between the seams, and its edge is scalloped. */
  const cloth = (r: number, a: number, off = 0) => { const seam = Math.abs(Math.sin(a * GORES / 2)), reach = R * r * (1 - .035 * (1 - seam) * r); return V(Math.cos(a) * reach, H * (1 - r ** 2.1) + .1 * R * .36 * seam * r - (r > .97 ? .14 * seam : 0) + off, Math.sin(a) * reach) }
  for (const { id, name, zone, x, z, up } of CANOPIES) {
    const y = s.canopyH + up, m = at(x, y, z), rings = [.035, .12, .22, .32, .42, .52, .62, .72, .81, .89, .95, 1], steps = GORES * 4, corners: [Vec, number, number][] = []
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < steps; k++) { const q = (r: number, n: number): [Vec, number, number] => [cloth(r, n / steps * 2 * Math.PI), n / steps * GORES / 8, 1 - r], a = q(rings[i], k), b = q(rings[i + 1], k), c = q(rings[i + 1], k + 1), d = q(rings[i], k + 1); corners.push(a, c, b, a, d, c) }
    // the strip runs in a spiral from the middle to the rim, a hand's width above the cloth
    const turns = s.canopyTurns, n = 26 * turns, way = Array.from({ length: n + 1 }, (_, i) => { const k = i / n, r = .1 + .82 * k ** .85; return cloth(r, k * turns * 2 * Math.PI, .08).add(V(x, y, z)) })
    const strip = line('canopy_' + id, { label: name + ', LED strip on top', group: GROUP, role: 'canopy', zone, color: { blue: 0x3a7aff, green: 0x2ad89a, olive: 0xffc04a }[id], path: way, pixelsPerMetre: s.canopyPpm, strength: 1.1, tube: { radius: .007 }, data: { canopy: id, x, z } })
    let long = 0; for (let i = 1; i <= n; i++) long += way[i].distanceTo(way[i - 1]); const shape = sheet(corners).applyMatrix4(m)
    prop(`canopy_${id}_cloth`, { group: GROUP, material: 'canopy_' + id, shape, fixture: strip.id, pixels: nearest(shape, pixelsAlong(way, Math.max(1, Math.round(long * s.canopyPpm)), long)), thin: true })
    prop(`canopy_${id}_ring`, { group: RIG, material: 'steel', shape: new T.TorusGeometry(R * .035, .015, 6, 20).rotateX(Math.PI / 2), at: at(x, y + H + .02, z) })
    for (let k = 0; k < 8; k++) shades.push([V(x, y + H, z), ...[k, k + 1].map(i => cloth(1, i / 8 * 2 * Math.PI).add(V(x, y, z)))])
  }
  // ---- Lines and poles ----
  const rope = (a: Vec, b: Vec, sag: number, r = .012) => limb(Array.from({ length: 13 }, (_, i) => a.clone().lerp(b, i / 12).add(V(0, -4 * sag * (i / 12) * (1 - i / 12), 0))), Array(13).fill(r), 5), lines: T.BufferGeometry[] = [], corner = V(tower.x, tower.y, tower.z), tops = [...POLES.map(([x, z, h]) => V(x, h, z)), ...HOOKS]
  for (const t of tops) lines.push(rope(corner, t, SAG)); lines.push(rope(tops[0], tops[1], SAG), rope(tops[1], tops[2], SAG))
  for (const { x, z, up } of CANOPIES) { // each hangs from its ring by a short line, and its rim is tied out in six places
    const y = s.canopyH + up, top = V(x, y + H, z), anchors = [corner, ...tops]; for (const p of anchors) if (Math.hypot(p.x - x, p.z - z) < 8.6) lines.push(rope(top, p, .12, .008))
    for (const p of anchors) { const a = Math.atan2(p.z - z, p.x - x); if (Math.hypot(p.x - x, p.z - z) < 7.4) lines.push(rope(cloth(1, a).add(V(x, y, z)), p, .05, .006)) }
  }
  prop('rig_lines', { group: RIG, material: 'rope', shape: merge(lines) })
  POLES.forEach(([x, z, h], i) => { prop('rig_pole_' + (i + 1), { group: RIG, material: 'pole', shape: new T.CylinderGeometry(.038, .045, h + .1, 12), at: at(x, h / 2, z) }); const out = V(x + 1.6, 0, z - 2.5).normalize(); prop('rig_guy_' + (i + 1), { group: RIG, material: 'rope', shape: merge([-.5, .5].map(t => rope(V(x, h, z), V(x, .03, z).addScaledVector(out.clone().applyAxisAngle(V(0, 1, 0), t), 2.1), 0, .01))) }) })
  return { shades, top: s.canopyH + H }
}
