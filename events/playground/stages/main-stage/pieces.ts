// What the group brings: the inflatable, the ring, the disco shark, the smoke ring cannon, the PLAY letters, and the DJ's place.
// None of it has been measured. facts.md says which size came from where.
import { at, box, inside, limb, merge, nearest, pixelsAlong, V } from '@stage/core'
import type { Kit, Point2, Sizes, Vec } from '@stage/core'
import * as T from 'three'

/** The middle of the DJ's table. The DJ stands behind it and looks at the audience. */
export const BOOTH = { x: -.1, z: -.9 }
const ring3 = (r: number, tube: number) => new T.TorusGeometry(r, tube, 6, 40)

// ---- The inflatable: fat tubes along the edges of a twelve-sided body, so that every side is a hole ----
const PHI = (1 + Math.sqrt(5)) / 2
/** The 20 corners of a body with twelve five-sided faces, 1 away from its middle, in an order in which every corner is joined to the next one. */
const CORNERS = (() => {
  const s = [-1, 1], all = [...s.flatMap(x => s.flatMap(y => s.map(z => V(x, y, z)))), ...s.flatMap(a => s.flatMap(b => [V(0, a / PHI, b * PHI), V(a / PHI, b * PHI, 0), V(a * PHI, 0, b / PHI)]))].map(v => v.normalize()), next = all.map(a => all.flatMap((b, j) => Math.abs(a.distanceTo(b) - 2 / (PHI * Math.sqrt(3))) < .01 ? [j] : []))
  const walk = (way: number[]): number[] | null => { if (way.length === all.length) return way; for (const j of next[way.at(-1)!]) if (!way.includes(j)) { const w = walk([...way, j]); if (w) return w } return null }
  return walk([0])!.map(i => all[i])
})()
const EDGES = CORNERS.flatMap((a, i) => CORNERS.slice(i + 1).filter(b => a.distanceTo(b) < .72).map((b): [Vec, Vec] => [a, b]))

/** The skin of something soft: the surface where a distance is zero, found on a grid of small cubes ("surface nets"). */
function skin(distance: (p: Vec) => number, reach: number, n: number) {
  const step = 2 * reach / n, m = n + 1, at3 = (i: number, j: number, k: number) => (i * m + j) * m + k, spot = (i: number, j: number, k: number) => V(i * step - reach, j * step - reach, k * step - reach)
  const d = new Float32Array(m ** 3); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) for (let k = 0; k < m; k++) d[at3(i, j, k)] = distance(spot(i, j, k))
  const middle = new Map<number, Vec>(), pos: number[] = [], normal: number[] = [], uv: number[] = []
  const inCube = (i: number, j: number, k: number) => { const id = at3(i, j, k), known = middle.get(id); if (known) return known; const sum = V(0, 0, 0); let hits = 0; for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = e >> 1 & 1, a = [[0, u, v], [u, 0, v], [u, v, 0]][ax], b = a.map((q, r) => r === ax ? 1 : q), da = d[at3(i + a[0], j + a[1], k + a[2])], db = d[at3(i + b[0], j + b[1], k + b[2])]; if (da < 0 === db < 0) continue; sum.add(spot(i + a[0], j + a[1], k + a[2]).lerp(spot(i + b[0], j + b[1], k + b[2]), da / (da - db))); hits++ } sum.divideScalar(hits || 1); middle.set(id, sum); return sum }
  const out = (p: Vec) => { const h = step * .5, g = V(distance(V(p.x + h, p.y, p.z)) - distance(V(p.x - h, p.y, p.z)), distance(V(p.x, p.y + h, p.z)) - distance(V(p.x, p.y - h, p.z)), distance(V(p.x, p.y, p.z + h)) - distance(V(p.x, p.y, p.z - h))).normalize(); pos.push(p.x, p.y, p.z); normal.push(g.x, g.y, g.z); uv.push(Math.atan2(p.x, p.z) * .8, p.y) }
  for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) for (let k = 1; k < n; k++) for (let ax = 0; ax < 3; ax++) {
    const a = d[at3(i, j, k)] < 0, b = d[at3(i + +(ax === 0), j + +(ax === 1), k + +(ax === 2))] < 0; if (a === b) continue
    const quad = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => ax === 0 ? inCube(i, j - u, k - v) : ax === 1 ? inCube(i - v, j, k - u) : inCube(i - u, j - v, k)), q = a ? quad : quad.reverse(); for (const c of [0, 1, 2, 0, 2, 3]) out(q[c])
  }
  const g = new T.BufferGeometry(); for (const [name, list, size] of [['position', pos, 3], ['normal', normal, 3], ['uv', uv, 2]] as const) g.setAttribute(name, new T.Float32BufferAttribute(list, size)); return g
}
/** Both joined softly, as cloth under air is. */
const soft = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4 }

export function inflatable({ prop, line }: Kit, s: Sizes) {
  const group = 'Inflatable', size = s.orb / 2, tube = size * .14, R = size - tube, floats = s.orbPlace === 2, c = floats ? V(2.8, 2.1 + size, .9) : V(.45, .74 + size, -3.95), turn = new T.Matrix4().makeRotationFromEuler(new T.Euler(.12, .1, .3)).multiply(new T.Matrix4().makeRotationY(-Math.atan(1 / PHI))) /* one of the holes looks at the audience */, corners = CORNERS.map(v => v.clone().multiplyScalar(R).applyMatrix4(turn)), edges = EDGES.map(([a, b]) => [a, b].map(v => v.clone().multiplyScalar(R).applyMatrix4(turn)))
  const nearTo = (p: Vec, a: Vec, b: Vec) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab, t)) - tube * (1.08 - .14 * Math.sin(t * Math.PI)) }
  const shape = skin(p => { const l = p.length(); if (l < R * .45) return 1; let d = 9; for (const [a, b] of edges) d = soft(d, nearTo(p, a, b), tube * .55); return d }, size * 1.1, 40).translate(c.x, c.y, c.z)
  // one pixel for every corner, on a string that runs through the tubes
  const path = corners.map(v => v.clone().add(c)), strip = line('inflatable', { label: 'Inflatable, lights inside', group, role: 'inflatable', zone: 'inflatable', color: 0xffc27a, path, corners: true, pixels: 20, strength: .3, tube: { radius: .004 } }), long = path.slice(1).reduce((a, p, i) => a + p.distanceTo(path[i]), 0)
  prop('inflatable_skin', { group, material: 'balloon', shape, fixture: strip.id, pixels: nearest(shape, pixelsAlong(path, 20, long)), thin: true })
  if (floats) prop('inflatable_lines', { group, material: 'rope', shape: merge([0, 1, 2].map(i => limb([c.clone().add(V(.5 * size * Math.sin(i * 2.1), size * .8, .5 * size * Math.cos(i * 2.1))), V(3.7, s.canopyH + s.canopyR * .36, 1.3)], [.006, .006], 4))) })
  else prop('inflatable_plinth', { group, material: 'foil', shape: merge([box(.72, .72, .72).translate(c.x, .37, c.z), new T.CylinderGeometry(.03, .03, .2, 10).translate(c.x, .8, c.z)]) })
}

export function lightRing({ prop, line }: Kit, s: Sizes) {
  const group = 'Ring', r = s.ring / 2, place = s.ringPlace, up = place === 3, c = place === 2 ? V(BOOTH.x, s.sharkH + .85, BOOTH.z + .2) : up ? V(BOOTH.x, 1.85, BOOTH.z - 1.05) : V(-1.7, s.ringH, 2.7), n = 72
  const path = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return up ? V(c.x + r * Math.sin(a), c.y + r * Math.cos(a), c.z) : V(c.x + r * Math.cos(a), c.y, c.z + r * Math.sin(a)) })
  line('ring', { label: 'Ring', group, role: 'ring', zone: 'ring', color: 0xdfeaff, path, closed: true, pixelsPerMetre: s.ringPpm, strength: 1, tube: { radius: .022 } })
  prop('ring_frame', { group, material: 'steel', shape: up ? ring3(r + .03, .012).translate(c.x, c.y, c.z - .02) : ring3(r + .03, .012).rotateX(Math.PI / 2).translate(c.x, c.y + .02, c.z) })
  const top = up ? V(c.x, c.y + r + 2.6, c.z) : place === 2 ? V(c.x, c.y + 2.6, c.z) : V(c.x, s.canopyH + .25 + s.canopyR * .36, c.z)
  prop('ring_lines', { group, material: 'rope', shape: merge((up ? [-1, 1].map(k => V(c.x + k * r * .7, c.y + r * .72, c.z)) : [0, 1, 2].map(i => V(c.x + r * Math.cos(i * 2.094), c.y, c.z + r * Math.sin(i * 2.094)))).map(p => limb([p, up ? V(p.x, top.y, p.z) : top], [.005, .005], 4))) })
}

/** A shark covered in small mirrors, over the DJ. It throws spots like a mirror ball. */
export function discoShark(kit: Kit, s: Sizes) {
  const { prop, light, parts } = kit, group = 'Disco shark', L = s.shark, c = V(BOOTH.x + .05, s.sharkH, BOOTH.z + .35), m = at(c.x, c.y, c.z, -.42).multiply(new T.Matrix4().makeRotationZ(.1)) // it swims to the right and a little towards the audience
  const rings: [x: number, y: number, tall: number, wide: number][] = [[.5, .02, .004, .004], [.47, .015, .032, .035], [.41, .01, .064, .062], [.31, 0, .098, .088], [.18, 0, .122, .102], [.02, .002, .124, .1], [-.14, .008, .098, .076], [-.29, .018, .06, .044], [-.4, .026, .03, .02], [-.45, .03, .022, .012]]
  const sides = 18, corners: Vec[] = [], uvs: number[] = [], shell = (i: number, k: number) => { const [x, y, tall, wide] = rings[i], a = k / sides * 2 * Math.PI; return V(x * L, (y + tall * Math.sin(a) * (Math.sin(a) < 0 ? .86 : 1)) * L, wide * Math.cos(a) * L) }
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { corners.push(shell(i + a, k + b)); uvs.push(rings[i + a][0] * L * 1.6, (k + b) / sides * 1.6) }
  const body = new T.BufferGeometry(); body.setAttribute('position', new T.Float32BufferAttribute(corners.flatMap(v => [v.x, v.y, v.z]), 3)); body.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); body.computeVertexNormals()
  const fin = (outline: Point2[], thick: number) => { const g = new T.ExtrudeGeometry(new T.Shape(outline.map(([x, y]) => new T.Vector2(x * L, y * L))), { depth: thick * L, bevelEnabled: false }).translate(0, 0, -thick * L / 2), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.6, u.getY(i) * 1.6); return g }
  const chest = fin([[.1, 0], [-.02, 0], [-.14, .22], [-.06, .17]], .016)
  prop('shark', { group, material: 'mirror_tiles', at: m, shape: merge([body, fin([[.1, .11], [-.1, .1], [-.14, .25], [-.07, .22]], .018), fin([[-.43, .02], [-.47, .05], [-.56, .25], [-.5, .22], [-.4, .06], [-.42, .02], [-.5, -.13], [-.54, -.14], [-.46, 0]], .014), fin([[-.24, .06], [-.31, .05], [-.34, .1], [-.31, .1]], .01), fin([[-.2, -.06], [-.28, -.04], [-.31, -.1], [-.27, -.09]], .01), ...[-1, 1].map(k => chest.clone().rotateX(k * 2.05).translate(.08 * L, -.05 * L, k * .06 * L))]), fixture: 'shark_spot_left' })
  prop('shark_eyes', { group, material: 'dark', at: m, shape: merge([-1, 1].map(k => new T.SphereGeometry(.013 * L, 10, 8).translate(.4 * L, .035 * L, k * .057 * L))) })
  prop('shark_mouth', { group, material: 'dark', at: m, shape: merge([-1, 1].map(k => limb([V(.455 * L, -.022 * L, k * .02 * L), V(.41 * L, -.04 * L, k * .055 * L), V(.35 * L, -.032 * L, k * .083 * L)], [.005, .008, .004].map(r => r * L), 5))) })
  const hang = (x: number) => V(x * L, .12 * L, 0).applyMatrix4(m); prop('shark_lines', { group, material: 'rope', shape: merge([.25, -.25].map(x => limb([hang(x), hang(x).add(V(0, 2.2, 0))], [.005, .005], 4))) })
  parts.balls.push({ c, r: .03, group, spots: true }) // the page throws its spots from here; the ball itself is hidden in the body
  for (const [k, side] of [[-1, 'left'], [1, 'right']] as const) {
    const p = V(BOOTH.x + k * 1.72, 2.12, BOOTH.z + .25), aim = c.clone().sub(p).normalize(), q = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), aim)).setPosition(p)
    light('shark_spot_' + side, { label: `Spot on the shark, ${side}`, group: 'Spots', role: 'spot', zone: 'shark', color: 0xffffff, at: p.clone().addScaledVector(aim, .14), size: .12, strength: 9 })
    prop('shark_spot_body_' + side, { group: 'Spots', material: 'gear', shape: new T.CylinderGeometry(.075, .06, .22, 14).rotateX(Math.PI / 2), at: q }); prop('shark_spot_lens_' + side, { group: 'Spots', material: 'lens', shape: new T.CircleGeometry(.068, 18).translate(0, 0, .112), at: q, fixture: 'shark_spot_' + side })
  }
}

/** The mouth of the smoke ring cannon, and the way it points. */
export const CANNON = { from: V(-3.15, 1.25, -.5), to: V(.35, .26, 1).normalize() }
export function smokeCannon({ prop }: Kit) {
  const group = 'Smoke ring cannon', { from, to } = CANNON, m = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), to)).setPosition(from), r = .32
  prop('cannon_barrel', { group, material: 'cannon', at: m, shape: merge([new T.CylinderGeometry(r, r, .75, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.4), new T.RingGeometry(r * .48, r, 32).translate(0, 0, -.03), ...[-.05, -.4, -.76].map(z => ring3(r, .02).translate(0, 0, z)), ring3(r * .48, .018).translate(0, 0, -.02)]) })
  prop('cannon_skin', { group, material: 'canvas', at: m, shape: new T.CircleGeometry(r, 32).rotateY(Math.PI).translate(0, 0, -.77) }); prop('cannon_inside', { group, material: 'dark', at: m, shape: new T.CircleGeometry(r * .97, 24).translate(0, 0, -.7) })
  prop('cannon_stand', { group, material: 'steel', shape: merge([0, 1, 2].map(i => limb([from.clone().addScaledVector(to, -.4).add(V(0, -r, 0)), V(from.x - to.x * .4 + .55 * Math.sin(i * 2.1 + .5), 0, from.z - to.z * .4 + .55 * Math.cos(i * 2.1 + .5))], [.022, .022], 7))) })
}

/** The DJ's table with players and a mixer, and a speaker on each side. */
export function booth({ prop, line }: Kit) {
  const group = 'DJ', p = inside(BOOTH.x, BOOTH.z)
  prop('booth_table', { group, material: 'wood', shape: merge([box(1.9, .06, .75).translate(0, .97, 0), box(1.8, .06, .6).translate(0, .3, 0), ...[-1, 1].flatMap(k => [-.32, .32].map(z => box(.08, .95, .08).translate(k * .86, .475, z))), box(1.8, .5, .03).translate(0, .66, .34)]), at: p(0, 0, 0) })
  prop('booth_gear', { group, material: 'gear', shape: merge([-.56, 0, .56].map((x, i) => box(i === 1 ? .34 : .36, i === 1 ? .11 : .13, .42).translate(x, 1.06, 0))), at: p(0, 0, 0) }); prop('booth_jogs', { group, material: 'steel', shape: merge([-.56, .56].map(x => new T.CylinderGeometry(.105, .11, .025, 28).translate(x, 1.14, .04))), at: p(0, 0, 0) })
  line('booth_edge', { label: 'Table, front edge', group, role: 'edge', zone: 'shark', color: 0xffb060, path: [V(BOOTH.x - .92, .93, BOOTH.z + .37), V(BOOTH.x + .92, .93, BOOTH.z + .37)], pixelsPerMetre: 30, strength: .35, tube: { radius: .008 } })
  for (const k of [-1, 1]) { const q = p(k * 1.72, 0, .05, -k * .12); prop('speaker', { group: 'Speakers', material: 'speaker', shape: merge([box(.62, .78, .7).translate(0, .39, 0), box(.44, .82, .44).translate(0, 1.2, 0)]), at: q }); prop('speaker_front', { group: 'Speakers', material: 'grille', shape: merge([box(.56, .7, .02).translate(0, .39, .355), box(.39, .76, .02).translate(0, 1.2, .225)]), at: q }) }
}

/** PLAY, four soft letters 1.8 m high that lie on the ground for people to sit on. They lie one below the other, because the free strip beside the basin is long and narrow. */
export function letters({ prop }: Kit, s: Sizes) {
  const shapes: Record<string, { w: number; path: Point2[]; hole?: Point2[] }> = {
    P: { w: 1.3, path: [[0, 0], [.42, 0], [.42, .62], [.8, .62], [1.12, .74], [1.3, 1.02], [1.3, 1.4], [1.12, 1.68], [.8, 1.8], [0, 1.8]], hole: [[.42, 1.02], [.76, 1.02], [.9, 1.12], [.9, 1.3], [.76, 1.4], [.42, 1.4]] },
    L: { w: 1.1, path: [[0, 0], [1.1, 0], [1.1, .44], [.44, .44], [.44, 1.8], [0, 1.8]] },
    A: { w: 1.7, path: [[0, 0], [.46, 0], [.6, .38], [1.1, .38], [1.24, 0], [1.7, 0], [1.08, 1.8], [.62, 1.8]], hole: [[.72, .74], [.98, .74], [.85, 1.18]] },
    Y: { w: 1.6, path: [[.58, 0], [1.02, 0], [1.02, .78], [1.6, 1.8], [1.1, 1.8], [.8, 1.2], [.5, 1.8], [0, 1.8], [.58, .78]] },
  }
  const gap = .2, puff = .11, high = 1.8, total = Object.values(shapes).reduce((a, l) => a + l.w + gap, -gap); let x = 0
  for (const [name, { w, path, hole }] of Object.entries(shapes)) {
    const shape = new T.Shape(path.map(([a, b]) => new T.Vector2(a, b))); if (hole) shape.holes.push(new T.Path(hole.map(([a, b]) => new T.Vector2(a, b))))
    const g = new T.ExtrudeGeometry(shape, { depth: s.lettersT - 2 * puff, bevelEnabled: true, bevelThickness: puff, bevelSize: .07, bevelOffset: -.07, bevelSegments: 5 }).translate(0, 0, puff), u = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (q.getX(i) + x) / total, q.getY(i) / high)
    const i = Object.keys(shapes).indexOf(name), turn = [-.06, .05, -.03, .08][i]; prop('letter_' + name, { group: 'PLAY letters', material: 'patchwork', shape: g.rotateX(-Math.PI / 2), at: at(s.lettersX - w / 2, .035, s.lettersZ - (3 - i) * (high + gap), turn) }); x += w + gap
  }
}

/** Floodlights on the ground that wash the tower, the gate and the bougainvillea, and one behind the window of the house. */
export function floods({ prop, light }: Kit) {
  const group = 'Floodlights', one = (id: string, label: string, p: Vec, aim: Vec, zone: string, role: string, color: number, strength: number) => {
    const dir = aim.clone().sub(p).normalize(), m = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), dir)).setPosition(p)
    light(id, { label, group, role, zone, color, at: p.clone().addScaledVector(dir, .12), size: .2, strength }); prop(id + '_body', { group, material: 'gear', shape: merge([new T.CylinderGeometry(.11, .1, .18, 16).rotateX(Math.PI / 2), box(.26, .03, .05).translate(0, -.14, -.02)]), at: m }); prop(id + '_lens', { group, material: 'lens', shape: new T.CircleGeometry(.1, 18).translate(0, 0, .092), at: m, fixture: id })
  }
  one('tower_flood_front', 'Flood on the tower, front', V(-3.7, .2, -.6), V(-3.7, 5, -3), 'tower', 'wash', 0xffd2a0, 34); one('tower_flood_side', 'Flood on the tower, side', V(-.6, .2, -6.2), V(-2.2, 5, -4.8), 'tower', 'wash', 0xffd2a0, 34)
  for (const [i, [x, z]] of [[-4.6, -4], [-3, -5.6]].entries()) light('belfry_' + (i + 1), { label: `Belfry, inside ${i + 1}`, group, role: 'belfry', zone: 'tower', color: 0xffc27a, at: V(x, 8.3, z), size: .2, strength: 14 })
  one('gate_flood', 'Flood on the gate', V(2.88, .2, -4.4), V(2.88, 3, -6.9), 'tower', 'wash', 0xffd9ae, 18)
  one('flower_flood_left', 'Flood on the bougainvillea, left', V(-5.6, .2, -.3), V(-4.8, 3, -2.8), 'garden', 'flowers', 0xff2a22, 26); one('flower_flood_right', 'Flood on the bougainvillea, right', V(-1.3, .2, -1.9), V(-2.2, 3, -3), 'garden', 'flowers', 0xff2a22, 18)
  light('house_window', { label: 'Behind the window of the house', group, role: 'window', zone: 'garden', color: 0x3040ff, at: V(-5.8, 5.8, -2.9), size: .2, strength: 7 })
}
