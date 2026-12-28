// The courtyard of the finca: the tower, the house beside it, the gate, two arcades, the terrace, the long basin and the round fountain.
// The ground follows a plan with sizes that was drawn for another event in 2022. The heights come from two photos whose cameras were worked out with that plan as the ruler (see facts.md).
import { at, box, fine, limb, merge, place, V } from '@stage/core'
import type { Kit, Point2, Sizes, Vec } from '@stage/core'
import * as T from 'three'

const HOUSE = 'House', TOWER = 'Tower', GATE = 'Gate wall', ARCADE = 'Arcades', COURT = 'Courtyard', WATER = 'Basin and fountain', LAMPS = 'Lanterns'
/** The tower: its front looks at the audience, its right side at the gate. */
export const TOWER_AT = { left: -5.45, right: -2.17, back: -6.45, front: -3.17 }
/** The long basin. w and l belong to its rim, the plan's 1.8 m by 7 m to the step round it. */
export const BASIN = { x: 2.8, z: .55, w: 1.36, l: 6.7, step: { w: 1.8, l: 7 } }
/** The edges of the court on the plan: 9.7 m from the side of the tower to the way out, 9.8 m more to the arcade behind the fountain, and 13.2 m from the gate's wall to the terrace. */
export const COURT_AT = { right: BASIN.x + 5.2, middle: BASIN.x - 4.5, left: BASIN.x - 14.3, gate: BASIN.z - 7.6, audience: BASIN.z + 5.6 }
export const FOUNTAIN = V(BASIN.x - 10.6, 0, BASIN.z + 1.9)
/** Floor of the arcade beside the court and of the walk in front of the terrace, and floor of the terrace. */
export const WALK = .33, TERRACE = 1.1

// ---- Shapes ----
type Opening = { x: number; y: number; w: number; h: number; arch?: boolean }
const path = (points: Point2[]) => new T.Path(points.map(([x, y]) => new T.Vector2(x, y)))
/** The outline of an opening: x is its middle, y its foot, h its height with the arch. */
function hole({ x, y, w, h, arch = true }: Opening, grow = 0): Point2[] {
  const r = w / 2 + grow, foot = y > .05 ? y - grow : .015; if (!arch) return [[x - r, foot], [x + r, foot], [x + r, y + h + grow], [x - r, y + h + grow]]
  const spring = y + h - w / 2; return [[x - r, foot], [x + r, foot], ...Array.from({ length: 15 }, (_, i): Point2 => { const a = i / 14 * Math.PI; return [x + r * Math.cos(a), spring + r * Math.sin(a)] }), [x - r, foot]]
}
/** A flat wall with openings, d thick. Its front lies at z = 0 and looks along z. */
function slab(outline: Point2[], openings: Point2[][], d: number) {
  const s = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y))); for (const o of openings) s.holes.push(path(o))
  return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d)
}
/** A flat frame round an opening, a little in front of the wall. */
const trim = (o: Opening, w: number, out = .03) => slab(hole(o, w), [hole(o)], out).translate(0, 0, out)
const rect = (x0: number, x1: number, y0: number, y1: number): Point2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
/** A sloping roof with a texture that runs with the tiles: two corners at the eave, two at the top. */
function slope(a: Vec, b: Vec, c: Vec, d: Vec, thick = .1) { // a and b along the eave, c above b, d above a
  const along = b.clone().sub(a), wide = along.length(), dir = along.normalize(), up = (p: Vec, foot: Vec) => { const q = p.clone().sub(foot); return q.addScaledVector(dir, -q.dot(dir)).length() }, out: number[] = [], uv: number[] = []
  const face = (p: Vec[], q: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { out.push(p[i].x, p[i].y, p[i].z); uv.push(q[i][0], q[i][1]) } }, off = (p: Vec) => p.clone().sub(a).dot(dir)
  const low = [a, b, c, d].map(p => p.clone().add(V(0, -thick, 0)))
  face([a, b, c, d], [[0, 0], [wide, 0], [off(c), up(c, b)], [off(d), up(d, a)]]); face([low[1], low[0], low[3], low[2]], [[wide, 0], [0, 0], [off(d), up(d, a)], [off(c), up(c, b)]]); face([low[0], low[1], b, a], [[0, 0], [wide, 0], [wide, .1], [0, .1]])
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
/** A turned shape: radius and height of every ring. */
const turned = (rings: Point2[], sides = 24) => new T.LatheGeometry(rings.map(([r, y]) => new T.Vector2(Math.max(r, .001), y)), sides)

/** Which way a wall looks, and a point on it: along the wall, up, and out of it. */
type Wall = (x: number, y: number, out?: number) => T.Matrix4
const wallAt = (x: number, z: number, turn: number): Wall => (a, b, out = 0) => at(x, 0, z, turn).multiply(at(a, b, out))
export const towerFront: Wall = wallAt(TOWER_AT.left, TOWER_AT.front, 0)
export const towerSide: Wall = wallAt(TOWER_AT.right, TOWER_AT.front, Math.PI / 2)

export function finca({ prop, block, candle }: Kit, s: Sizes) {
  /** A part of a building that light falls on: the page gets it in small triangles, the exported model as it is. */
  const part = (name: string, group: string, material: string, shapes: T.BufferGeometry[], m = new T.Matrix4(), max = .55) => { const shape = place(merge(shapes), m); return prop(name, { group, material, shape, draw: { shape: fine(shape, max) } }) }
  const bars = (name: string, group: string, m: T.Matrix4, w: number, h: number) => prop(name, { group, material: 'iron', shape: merge([...Array.from({ length: Math.round(w / .13) + 1 }, (_, i) => box(.018, h, .018).translate(-w / 2 + i * w / Math.round(w / .13), h / 2, 0)), ...[.04, .5, .96].map(k => box(w + .04, .02, .025).translate(0, h * k, 0))]), at: m })
  /** Dark rooms behind windows. */
  const dark = (name: string, group: string, m: T.Matrix4, w: number, h: number) => prop(name, { group, material: 'dark', shape: new T.PlaneGeometry(w, h).translate(0, h / 2, 0), at: m, flatLight: true })
  /** A wall lantern: iron frame, glass, and a warm light. */
  const lamp = (name: string, m: T.Matrix4, k = 1) => {
    prop(name + '_iron', { group: LAMPS, material: 'iron', shape: merge([box(.03, .34, .02).translate(0, -.05, .01), limb([V(0, -.12, .02), V(0, -.2, .1), V(0, -.16, .2)], [.012, .012, .012], 5), turned([[.02, -.17], [.07, -.14], [.075, -.12]], 8).translate(0, 0, .2), turned([[.13, .14], [.1, .19], [.03, .27], [.01, .33]], 8).translate(0, 0, .2), ...[0, 1, 2, 3].map(i => box(.012, .28, .012).translate(.085, 0, 0).rotateY(i * Math.PI / 2 + .78).translate(0, 0, .2))]).scale(k, k, k), at: m })
    prop(name + '_glass', { group: LAMPS, material: 'lamp', shape: turned([[.055, -.12], [.09, .02], [.105, .13]], 8).translate(0, 0, .2).scale(k, k, k), at: m, flatLight: true }); candle(V(0, 0, .34 * k).applyMatrix4(m))
  }

  // ---- The ground ----
  const court = (name: string, material: string, points: Point2[], y: number, max = .45, holes: Point2[][] = []) => part(name, COURT, material, [slab(points.map(([x, z]) => [x, -z]), holes.map(h => h.map(([x, z]): Point2 => [x, -z])), .01).rotateX(-Math.PI / 2)], at(0, y, 0), max).walkable = true
  const { right: EXIT, middle: MIDDLE, left: LINK, gate: WALL, audience: EDGE } = COURT_AT
  court('paving', 'concrete', rect(LINK, EXIT, EDGE, WALL), .012, .8)
  court('gravel', 'gravel', rect(BASIN.x - 3.9, BASIN.x + 4.2, BASIN.z + 4, BASIN.z - 6.1), .03)
  court('tiles', 'tiles', rect(LINK, MIDDLE, EDGE, BASIN.z - 1.8), .022)
  court('round', 'concrete_pale', Array.from({ length: 40 }, (_, i): Point2 => [FOUNTAIN.x + 2.1 * Math.cos(i / 20 * Math.PI), FOUNTAIN.z + 2.1 * Math.sin(i / 20 * Math.PI)]), .034)

  // ---- The tower ----
  const { left, right, back, front } = TOWER_AT, w = right - left, sill = s.sill, eave = sill + s.belfry, mid = { x: (left + right) / 2, z: (front + back) / 2 }, sides: [string, Wall][] = [['front', towerFront], ['right', towerSide], ['back', wallAt(right, back, Math.PI)], ['left', wallAt(left, back, -Math.PI / 2)]]
  const high = (k: number) => sill * k / 7.43 // the photos put the openings at these heights in a tower whose sill is 7.43 m up
  const grille: Opening = { x: 1.53, y: high(2.28), w: .66, h: high(1.38), arch: false }, lattice: Opening = { x: 1.53, y: high(4.11), w: .82, h: high(1.86) }, small: Opening = { x: 1.53, y: high(3.12), w: .66, h: .42, arch: false }
  for (const [name, wall] of sides) {
    const holes = name === 'front' ? [hole(grille)] : name === 'right' ? [hole(lattice), hole(small)] : []
    part('tower_' + name, TOWER, 'plaster', [slab(rect(0, w, 0, sill), holes, .25)], wall(0, 0))
    // the belfry: two arches on every side, ochre round them, and a band where the arches begin
    const arches: Opening[] = [-1, 1].map(k => ({ x: w / 2 + k * .73, y: sill + .16, w: .78, h: s.belfry - .52 })), spring = arches[0].y + arches[0].h - .37
    part('belfry_' + name, TOWER, 'plaster', [slab(rect(0, w, sill + .12, eave), arches.map(a => hole(a)), .32)], wall(0, 0), .4)
    part('belfry_trim_' + name, TOWER, 'ochre', [...arches.map(a => { const o = { ...a, y: spring - .02, h: .39 }; return trim(o, .16) }), ...[[.0, .5], [w / 2 - .33, .66], [w - .5, .5]].map(([x, l]) => box(l, .09, .07).translate(x + l / 2, spring - .06, .03)), box(w + .36, .16, .2).translate(w / 2, sill + .04, .08)], wall(0, 0), .5)
  }
  prop('belfry_floor', { group: TOWER, material: 'plaster', shape: box(w - .3, .1, w - .3), at: at(mid.x, sill, mid.z) })
  { const out = .3, o = w / 2 + out, peak = eave + 1.35, top = V(mid.x, peak, mid.z), c = (i: number) => V(mid.x + o * [-1, 1, 1, -1][i % 4], eave - .06, mid.z + o * [1, 1, -1, -1][i % 4])
    part('tower_roof', TOWER, 'rooftiles', [0, 1, 2, 3].map(i => slope(c(i), c(i + 1), top, top)), undefined, .6)
    prop('tower_ridges', { group: TOWER, material: 'ridge', shape: merge([0, 1, 2, 3].map(i => limb([c(i).add(V(0, .03, 0)), top.clone().add(V(0, .03, 0))], [.075, .075], 6))) })
    prop('tower_rafters', { group: TOWER, material: 'wood_dark', shape: merge([0, 1, 2, 3].flatMap(i => Array.from({ length: 6 }, (_, k) => box(.08, .1, .42).translate(-w / 2 + .12 + k * (w - .24) / 5, eave - .19, w / 2 + .1).rotateY(i * Math.PI / 2)))), at: at(mid.x, 0, mid.z) })
    prop('tower_finial', { group: TOWER, material: 'plaster', shape: turned([[.1, 0], [.12, .08], [.05, .14], [.1, .26], [.06, .38], [.01, .55]], 12), at: at(mid.x, peak - .02, mid.z) })
    block([left, right], [0, sill], [back, front]); block([left, right], [eave - .1, eave + .5], [back, front]) }
  // front: a barred window in ochre, and a frame with four lobes above it
  part('tower_window_trim', TOWER, 'ochre', [box(1, .18, .12).translate(grille.x, grille.y - .12, .05), box(.86, .26, .05).translate(grille.x, grille.y + grille.h + .15, .02)], towerFront(0, 0))
  bars('tower_window_bars', TOWER, towerFront(grille.x, grille.y, .06), grille.w + .08, grille.h); dark('tower_window_dark', TOWER, towerFront(grille.x, grille.y, -.2), grille.w, grille.h)
  { const lobes = (r: number, grow: number): Point2[] => Array.from({ length: 49 }, (_, i) => { const a = i / 48 * 2 * Math.PI, k = r * (1 + .28 * Math.abs(Math.cos(2 * a)) ** 1.6) + grow; return [k * Math.cos(a), k * Math.sin(a)] })
    part('tower_quatrefoil', TOWER, 'ochre', [slab(lobes(.29, .07), [lobes(.29, 0)], .04).translate(0, 0, .04)], towerFront(1.47, high(6.65)), .3) }
  // right: a tall lattice window in a star, a small one, and an ornament
  { const c = lattice.y + lattice.h * .72, star: Point2[] = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 2 * Math.PI, r = i % 2 ? .68 : .9; return [lattice.x + r * Math.sin(a), c + r * Math.cos(a)] })
    part('tower_star', TOWER, 'ochre', [slab(star, [], .03).translate(0, 0, .015)], towerSide(0, 0)); part('tower_lattice_trim', TOWER, 'plaster', [trim(lattice, .06, .045)], towerSide(0, 0)) }
  for (const [name, o] of [['lattice', lattice], ['small', small]] as const) { const p = hole(o), g = new T.ShapeGeometry(new T.Shape(p.map(([x, y]) => new T.Vector2(x, y)))); prop('tower_' + name, { group: TOWER, material: 'lattice', shape: g, at: towerSide(0, 0, name === 'lattice' ? .04 : -.06) }) }
  part('tower_small_sill', TOWER, 'ochre', [box(.84, .13, .16).translate(small.x, small.y - .06, .06)], towerSide(0, 0))
  prop('tower_ornament', { group: TOWER, material: 'iron', shape: merge([turned([[.01, -.3], [.09, -.1], [.03, 0], [.12, .14], [.02, .3]], 8).scale(1, 1, .4), box(.34, .03, .03)]), at: towerSide(1.53, high(1.95), .05) })
  // floodlights that stand on the sill
  prop('tower_floods', { group: TOWER, material: 'gear', shape: merge([box(.2, .14, .1), box(.03, .12, .03).translate(0, -.12, 0)]), at: at(right + .12, sill + .26, front + .12, .78) })

  // ---- The house: a gable with a balcony over three arches ----
  const house = { left: -10.48, right: -5.38, front: -2.07, back: -10.2, eave: 6.9, peak: 8.3 }, hw = house.right - house.left, face = wallAt(house.left, house.front, 0), doors: Opening[] = [0, 1, 2].map(i => ({ x: 1.42 + i * 1.14, y: .4, w: .9, h: 3.04 })), balcony: Opening = { x: 2.4, y: 4.45, w: 3.25, h: 2.5, arch: false }
  part('house_front', HOUSE, 'plaster', [slab([[0, 0], [hw, 0], [hw, house.eave], [hw / 2, house.peak], [0, house.eave]], [...doors.map(d => hole(d)), hole(balcony)], .3)], face(0, 0))
  const slit: Opening = { x: .82, y: 5.18, w: .36, h: 1.42 }
  part('house_side', HOUSE, 'plaster', [slab(rect(0, 1.5, 0, house.eave), [hole(slit)], .25)], wallAt(house.right, house.front, Math.PI / 2)(0, 0)); part('house_left', HOUSE, 'plaster', [box(.25, house.eave, house.front - house.back)], at(house.left + .13, house.eave / 2, (house.front + house.back) / 2), .9)
  part('house_back', HOUSE, 'plaster', [box(hw, house.eave, .2)], at((house.left + house.right) / 2, house.eave / 2, house.back), 1.2); dark('house_slit', HOUSE, wallAt(house.right, house.front, Math.PI / 2)(slit.x, slit.y, -.2), .4, 1.46)
  { const x = house.left + hw / 2, z0 = house.front + .12, z1 = house.back - .2, y = (k: number) => house.eave + .07 - k; part('house_roof', HOUSE, 'rooftiles', [slope(V(house.right + .35, y(.17), z0), V(house.right + .35, y(.17), z1), V(x, house.peak + .1, z1), V(x, house.peak + .1, z0)), slope(V(house.left - .35, y(.17), z1), V(house.left - .35, y(.17), z0), V(x, house.peak + .1, z0), V(x, house.peak + .1, z1))], undefined, .7); prop('house_ridge', { group: HOUSE, material: 'ridge', shape: limb([V(x, house.peak + .13, z0), V(x, house.peak + .13, z1)], [.09, .09], 6) }) }
  // the balcony's back wall and floor, its posts, beam and railing
  part('house_rooms', HOUSE, 'plaster', [box(3.6, 2.9, .1).translate(balcony.x, 5.75, -1.3), box(3.5, .14, 1.3).translate(balcony.x, 4.4, -.72), box(.1, 2.7, 1.2).translate(balcony.x - 1.7, 5.65, -.75), box(.1, 2.7, 1.2).translate(balcony.x + 1.7, 5.65, -.75)], face(0, 0), .6)
  prop('house_balcony_wood', { group: HOUSE, material: 'wood_dark', shape: merge([box(3.5, .16, .2).translate(0, 2.42, .1), box(.12, 2.4, .12).translate(-.55, 1.2, -.02), box(.12, 2.4, .12).translate(1, 1.2, -.02), ...Array.from({ length: 9 }, (_, i) => box(.07, .1, .75).translate(-1.6 + i * .4, 2.55, .2)), ...Array.from({ length: 22 }, (_, i) => box(.022, .85, .022).translate(-1.55 + i * .148, .45, 0)), box(3.25, .05, .05).translate(0, .9, 0)]), at: face(balcony.x, balcony.y, 0) })
  part('house_balcony_trim', HOUSE, 'ochre', [box(3.4, .09, .14)], face(balcony.x, balcony.y - .03, .05)); dark('house_balcony_door', HOUSE, face(balcony.x - .9, balcony.y + .02, -1.22), .95, 1.9); dark('house_ground', HOUSE, face(2.55, .3, -1.6), 3.8, 3.25)
  for (const x of [1.99, 3.13]) prop('house_column', { group: HOUSE, material: 'ochre', shape: merge([box(.3, .12, .36), box(.26, .1, .32).translate(0, -2.3, 0)]), at: face(x, 2.83, -.12) })
  for (const [x, k] of [[1.42, 1], [2.56, .55], [3.7, .8]]) prop('house_blind', { group: HOUSE, material: 'bamboo', shape: box(1.02, 1.5 * k, .03).translate(0, -.75 * k, 0).rotateX(-.35), at: face(x, 3.5, .06) })
  lamp('house_lantern', face(2.56, 4.12), 1.15); block([house.left, house.right], [0, house.eave], [house.back, house.front])

  // ---- The wall and the gate ----
  const gate = { left: .8, right: 4.8, z: -6.9, top: 3.62, mid: 2.88 }, start = right - .6 /* behind the tower */, doorway: Opening = { x: gate.mid - gate.left, y: 0, w: 2.08, h: 2.4 }, gw = gate.right - gate.left, front2 = wallAt(gate.left, gate.z, 0)
  const windows: Opening[] = [{ x: 1.12, y: 1.1, w: .78, h: 1.03, arch: false }, { x: 2.65, y: 1.1, w: .73, h: 1.03, arch: false }]
  part('wall_left', GATE, 'plaster', [slab(rect(0, gate.left - start, 0, 2.4), windows.map(o => hole(o)), .28)], wallAt(start, WALL, 0)(0, 0)); part('wall_right', GATE, 'plaster', [box(EXIT + .3 - gate.right, 2.4, .28)], at((EXIT + .3 + gate.right) / 2, 1.2, WALL - .14)); part('wall_corner', GATE, 'plaster', [box(.28, 2.4, back - WALL + .1)], at(right - .16, 1.2, (back + WALL) / 2))
  part('wall_tiles', GATE, 'rooftiles', [[start, gate.left], [gate.right, EXIT + .3]].flatMap(([a, b]) => [slope(V(a, 2.4, WALL + .14), V(b, 2.4, WALL + .14), V(b, 2.56, WALL - .14), V(a, 2.56, WALL - .14), .06), slope(V(b, 2.4, WALL - .42), V(a, 2.4, WALL - .42), V(a, 2.56, WALL - .14), V(b, 2.56, WALL - .14), .06)]))
  windows.forEach((o, i) => bars('wall_bars_' + i, GATE, at(start + o.x, o.y, WALL - .1), o.w, o.h))
  part('gate', GATE, 'plaster', [slab(rect(0, gw, 0, gate.top - .1), [hole(doorway)], .55)], front2(0, 0), .45); part('gate_trim', GATE, 'ochre', [trim(doorway, .2, .035), box(gw + .3, .14, .8).translate(gw / 2, gate.top - .04, -.2), box(.5, .3, .04).translate(.42, .15, .02), box(.5, .3, .04).translate(gw - .3, .15, .02)], front2(0, 0))
  part('gate_roof', GATE, 'rooftiles', [slope(V(gate.left - .2, 2.8, gate.z + .85), V(gate.right + .2, 2.8, gate.z + .85), V(gate.right + .2, 3.4, gate.z), V(gate.left - .2, 3.4, gate.z))]); prop('gate_brackets', { group: GATE, material: 'wood_dark', shape: merge([box(gw + .3, .1, .1).translate(gw / 2, 2.7, .72), ...[.06, gw - .06].flatMap(x => [limb([V(x, 2.28, .02), V(x, 2.66, .7)], [.045, .045], 5), box(.09, .09, .8).translate(x, 2.74, .38)])]), at: front2(0, 0) })
  { // the curved gable with a horse in its niche
    const half: Point2[] = [[1.02, 0], [1.05, .16], [.95, .3], [.8, .32], [.72, .22], [.78, .14]], side: Point2[] = [[.98, .34], [.76, .46], [.64, .66], [.62, 1.02]], g0 = gate.top + .03, niche: Opening = { x: 0, y: .06, w: .5, h: .8 }
    const edge: Point2[] = [[-1.05, 0], [1.05, 0], ...side, ...[...side].reverse().map(([x, y]): Point2 => [-x, y])], m = at(gate.mid, g0, gate.z - .1)
    part('gable', GATE, 'plaster', [slab(edge, [hole(niche)], .24), box(1.56, .1, .34).translate(0, 1.06, -.12), slab([[-.76, 0], [.76, 0], [0, .32]], [], .26).translate(0, 1.11, 0)], m, .3)
    part('gable_trim', GATE, 'ochre', [trim(niche, .09, .03), ...[-1, 1].map(k => limb([V(k * .8, 1.13, .02), V(0, 1.47, .02)], [.035, .035], 5)), ...[-1, 1].map(k => limb([...side].reverse().concat(half).map(([x, y]) => V(k * (x + .015), y, .01)), Array(side.length + half.length).fill(.04), 6))], m, .3)
    dark('gable_niche', GATE, at(gate.mid, g0 + .05, gate.z - .3), .56, .85)
    prop('gable_finials', { group: GATE, material: 'plaster', shape: merge([[0, 1.42, 1], [-.68, 1.12, .7], [.68, 1.12, .7]].map(([x, y, k]) => turned([[.05, 0], [.08, .06], [.03, .1], [.08, .2], [.01, .32]], 10).scale(k, k, k).translate(x, y, -.1))), at: m })
    prop('horse', { group: GATE, material: 'plaster', shape: slab([[-.1, 0], [-.05, 0], [-.03, .13], [.02, .2], [.04, .06], [0, 0], [.07, 0], [.1, .16], [.09, .3], [.13, .37], [.2, .36], [.19, .4], [.13, .42], [.16, .48], [.23, .46], [.22, .5], [.12, .57], [.08, .62], [.07, .56], [.01, .46], [-.03, .33], [-.08, .25], [-.14, .3], [-.18, .2], [-.15, .1], [-.13, .2], [-.1, .16]], [], .03), at: at(gate.mid - .02, g0 + .1, gate.z - .18) })
    prop('obelisks', { group: GATE, material: 'plaster', shape: merge([.42, gw - .39].map(x => merge([box(.3, .1, .3).translate(x, .05, 0), new T.CylinderGeometry(.03, .11, .56, 4).rotateY(Math.PI / 4).translate(x, .38, 0)]))), at: at(gate.left, g0 - .02, gate.z - .2) }) }
  for (const k of [-1, 1]) { const m = at(gate.mid + k * 1.02, 0, gate.z + .02, k * 1.75); prop('gate_leaf', { group: GATE, material: 'iron', shape: merge([...Array.from({ length: 9 }, (_, i) => box(.022, 1.5 + .75 * Math.sin((i + .5) / 9 * Math.PI / 2), .022).translate(-k * (.96 - i * .115), (1.5 + .75 * Math.sin((i + .5) / 9 * Math.PI / 2)) / 2 + .05, 0)), ...[.12, 1, 1.5].map(y => box(.98, .035, .03).translate(-k * .5, y, 0))]), at: m }) }
  lamp('gate_lantern_left', at(gate.left + .38, 2.25, gate.z)); lamp('gate_lantern_right', at(gate.right - .38, 2.25, gate.z)); block([gate.left, gate.right], [0, gate.top], [gate.z - .55, gate.z]); for (const [a, b] of [[start, gate.left], [gate.right, EXIT]]) block([a, b], [0, 2.4], [WALL - .28, WALL])

  // ---- The two arcades: behind the fountain, and beside the court with a building behind it ----
  const row = (n: number, pitch: number, start: number, wide: number, foot: number, top: number): Opening[] => Array.from({ length: n }, (_, i) => ({ x: start + i * pitch, y: foot, w: wide, h: top - foot }))
  const link = wallAt(LINK, EDGE, Math.PI / 2), long = 9.4, arches = row(5, 1.96, .85, 1.5, .12, 2.42) // seen from the court, it runs away from the audience
  part('link_front', ARCADE, 'plaster', [slab(rect(0, long, 0, 3.05), arches.map(o => hole(o)), .3)], link(0, 0)); part('link_back', ARCADE, 'plaster', [slab(rect(-2.3, long, 0, 3.3), arches.map(o => hole(o)), .3)], link(0, 0, -2.3)); part('link_floor', ARCADE, 'terracotta', [box(2, .12, long)], at(LINK - 1.3, .06, EDGE - long / 2)); part('link_roof', ARCADE, 'rooftiles', [slope(V(LINK + .3, 3, EDGE), V(LINK + .3, 3, EDGE - long), V(LINK - 2.4, 3.7, EDGE - long), V(LINK - 2.4, 3.7, EDGE))], undefined, .8)
  // the building at the far end of it, by which people came in in 2022: only its corner shows
  { const x0 = LINK - 4.3, x1 = house.left + .1, z0 = EDGE - long, z1 = z0 - 5.4; part('entrance', ARCADE, 'plaster', [box(x1 - x0, 4.2, z0 - z1)], at((x0 + x1) / 2, 2.1, (z0 + z1) / 2), .9); part('entrance_trim', ARCADE, 'ochre', [box(x1 - x0 + .1, .12, .16)], at((x0 + x1) / 2, 4.2, z0 + .02)); block([x0, x1], [0, 4.2], [z1, z0]) }
  const inn = { right: -1.85, left: LINK, z: EDGE }, il = inn.right - inn.left, away = wallAt(inn.right, inn.z, Math.PI), end = wallAt(inn.right, inn.z, Math.PI / 2), pillars = row(5, 1.93, 1.2, 1.48, WALK, 2.33)
  part('inn_arcade', ARCADE, 'plaster', [slab(rect(0, il, 0, 3.05), pillars.map(o => hole(o)), .3)], away(0, 0)) // looks at the court, away from the audience
  // its end towards the terrace: the arcade, the gable, and a porch with a lower roof
  part('inn_end', ARCADE, 'plaster', [slab([[-9.9, 0], [0, 0], [0, 3.05], [-2.2, 4.35], [-2.2, 5.3], [-5.05, 6.75], [-7.9, 5.3], [-7.9, 4.1], [-9.9, 3.2]], [hole({ x: -1.08, y: WALK, w: 1.5, h: 1.95 })], .3)], end(0, 0)); part('inn_wall', ARCADE, 'plaster', [box(il, 5.3, .3)], at((inn.left + inn.right) / 2, 2.65, inn.z + 2.35), .8)
  part('inn_roof', ARCADE, 'rooftiles', [slope(V(inn.right + .2, 3, inn.z - .4), V(inn.left - 2.3, 3, inn.z - .4), V(inn.left - 2.3, 4.42, inn.z + 2.2), V(inn.right + .2, 4.42, inn.z + 2.2)), slope(V(inn.right + .2, 5.22, inn.z + 1.9), V(inn.left, 5.22, inn.z + 1.9), V(inn.left, 6.87, inn.z + 5.05), V(inn.right + .2, 6.87, inn.z + 5.05)), slope(V(inn.left, 5.22, inn.z + 8.2), V(inn.right + .2, 5.22, inn.z + 8.2), V(inn.right + .2, 6.87, inn.z + 5.05), V(inn.left, 6.87, inn.z + 5.05)), slope(V(inn.left, 3.15, inn.z + 10.2), V(inn.right + .2, 3.15, inn.z + 10.2), V(inn.right + .2, 4.2, inn.z + 7.9), V(inn.left, 4.2, inn.z + 7.9))], undefined, .9)
  lamp('inn_lantern', end(-1.08, 2.66), 1.2); for (const i of [1, 3]) lamp('inn_lantern_' + i, away(1.2 + (i - .5) * 1.93, 2.3), .9); for (const i of [1, 2]) lamp('link_lantern_' + i, link(.85 + (i + .5) * 1.96, 2.45), .9)
  block([inn.left, inn.right], [0, 5.3], [inn.z + 2.2, inn.z + 9.9]); block([inn.left, inn.right], [2.9, 3.4], [inn.z - .3, inn.z + 2.2])

  // ---- The walk in front of the terrace, the terrace, and the steps with painted tiles in line with the basin ----
  { const walk = 2.2, deep = 7.7, z1 = EDGE + walk, z2 = z1 + deep, wide = EXIT - inn.right, mid = (EXIT + inn.right) / 2, near = BASIN.x - 1.5, far = BASIN.x + 1.5
    court('walk_floor', 'terracotta', rect(LINK, EXIT, EDGE + walk, EDGE), WALK, .5); part('walk_edge', COURT, 'plaster', [box(EXIT - LINK, WALK - .02, .2)], at((EXIT + LINK) / 2, WALK / 2 - .01, EDGE + .1), .6)
    court('terrace_floor', 'terracotta', rect(inn.right, EXIT, z2, z1), TERRACE, .8)
    // a wall that ends half a metre above the terrace, open where the steps are
    part('terrace_walls', COURT, 'plaster', [[inn.right, near], [far, EXIT]].map(([a, b]) => box(b - a, TERRACE + .4, .25).translate((a + b) / 2, TERRACE / 2 + .2, z1 + .12)).concat([box(.25, TERRACE + .4, deep).translate(EXIT - .12, TERRACE / 2 + .2, z1 + deep / 2), box(wide, TERRACE + .4, .25).translate(mid, TERRACE / 2 + .2, z2 - .12), box(.25, WALK + .12, walk).translate(EXIT - .12, WALK / 2 + .06, EDGE + walk / 2)]), undefined, .7)
    part('terrace_coping', COURT, 'terracotta', [[inn.right, near], [far, EXIT]].map(([a, b]) => box(b - a, .05, .32).translate((a + b) / 2, TERRACE + .42, z1 + .12)).concat([box(.32, .05, deep).translate(EXIT - .12, TERRACE + .42, z1 + deep / 2)]), undefined, .8)
    const flight = (z: number, low: number, high: number, n: number, tread: number) => { for (let i = 0; i < n; i++) { const y = low + (high - low) * (i + 1) / n, z0 = z + i * tread; part('step_front', COURT, 'painted_tiles', [slab(rect(-1.5, 1.5, low, y - .02), [], .03)], at(BASIN.x, 0, z0, Math.PI), .6); court('step', 'terracotta', rect(near, far, z + n * tread, z0 - .02), y, .5) } }
    flight(EDGE - .4, 0, WALK, 3, .26); flight(z1, WALK, TERRACE, 5, .16)
    for (const k of [-1, 1]) { part('step_pier', COURT, 'plaster', [box(.8, WALK + .12, .8).translate(0, WALK / 2 + .06, EDGE), box(.8, TERRACE + .65, .8).translate(0, TERRACE / 2 + .325, z1 + .4)], at(BASIN.x + k * 1.9, 0, 0)); bowl(BASIN.x + k * 1.9, WALK + .12, EDGE) }
    block([inn.right, EXIT], [0, TERRACE], [z1 + .8, z2]) }

  // ---- Water ----
  { const { x, z, w: bw, l, step } = BASIN, ends = (grow: number, cut: number): Point2[] => { const a = bw / 2 + grow, b = l / 2 + grow, c = .28 + cut; return [[-a + c, -b], [a - c, -b], [a - c, -b + c * .6], [a, -b + c], [a, b - c], [a - c, b - c * .6], [a - c, b], [-a + c, b], [-a + c, b - c * .6], [-a, b - c], [-a, -b + c], [-a + c, -b + c * .6]] }
    const ring = (outer: Point2[], inner: Point2[] | null, h: number, y: number) => slab(outer, inner ? [inner] : [], h).rotateX(-Math.PI / 2).translate(0, y, 0)
    part('basin', WATER, 'marble', [ring(rect(-step.w / 2, step.w / 2, -step.l / 2, step.l / 2), null, .13, .13), ring(ends(-.04, 0), ends(-.2, -.06), .28, .38), ring(ends(0, 0), ends(-.22, -.06), .06, .42)], at(x, 0, z), .4)
    prop('basin_water', { group: WATER, material: 'water', shape: ring(ends(-.2, -.06), null, .01, .33), at: at(x, 0, z), flatLight: true })
    const spots: Point2[] = [[-1, -2.9], [-1, -1.35], [-1, .35], [-1, 2.3], [1, -2.9], [1, -1.1], [1, .8], [1, 2.6]]
    for (const [i, [k, dz]] of spots.entries()) basinLantern(`basin_lantern_${i + 1}`, x + k * (bw / 2 - .1), .42, z + dz) }
  part('fountain', WATER, 'marble', [slab(Array.from({ length: 8 }, (_, i): Point2 => [1.3 * Math.cos((i + .5) / 4 * Math.PI), 1.3 * Math.sin((i + .5) / 4 * Math.PI)]), [Array.from({ length: 8 }, (_, i): Point2 => [1.1 * Math.cos((i + .5) / 4 * Math.PI), 1.1 * Math.sin((i + .5) / 4 * Math.PI)])], .42).rotateX(-Math.PI / 2).translate(0, .42, 0), turned([[.3, 0], [.2, .2], [.12, .5], [.16, .7], [.1, .85], [.2, .95], [.62, 1.1], [.66, 1.16], [.1, 1.1], [.09, 1.35], [.15, 1.45], [.36, 1.55], [.38, 1.6], [.06, 1.55], [.06, 1.75], [.12, 1.85], [.04, 2.02], [.01, 2.08]], 20)], at(FOUNTAIN.x, 0, FOUNTAIN.z), .35)
  prop('fountain_water', { group: WATER, material: 'water', shape: new T.CircleGeometry(1.1, 8).rotateZ(Math.PI / 8).rotateX(-Math.PI / 2), at: at(FOUNTAIN.x, .34, FOUNTAIN.z), flatLight: true })

  // ---- The way out on the right: an opening 4 m wide between two piers with bowls of flowers. The court ends in a wall there, and steps go down about a metre behind it: they are left out ----
  for (const k of [-1, 1]) { const z = BASIN.z + k * 2.4; part('pier', COURT, 'plaster', [box(.8, .85, .8)], at(EXIT + .15, .43, z)); bowl(EXIT + .15, .85, z) }
  part('low_walls', COURT, 'plaster', [[WALL, BASIN.z - 2.8], [BASIN.z + 2.8, EDGE]].map(([a, b]) => box(.3, .14, b - a).translate(EXIT + .15, .07, (a + b) / 2)))

  function bowl(x: number, y: number, z: number) {
    prop('bowl', { group: COURT, material: 'marble', shape: turned([[.15, 0], [.3, .06], [.56, .32], [.6, .34], [.52, .3], [.001, .2]], 20), at: at(x, y + .17, z) })
    prop('bowl_stand', { group: COURT, material: 'iron', shape: merge([0, 1, 2, 3].map(k => box(.02, .3, .02).translate(.3, 0, 0).rotateY(k * Math.PI / 2 + .4))), at: at(x, y + .13, z) })
  }
  function basinLantern(name: string, x: number, y: number, z: number) { // black pierced metal with a candle, about 55 cm high
    const m = at(x, y, z), h = .55, r = .085
    prop(name + '_iron', { group: LAMPS, material: 'iron', shape: merge([turned([[r * 1.2, 0], [r * 1.2, .03], [r, .04]], 8), turned([[r * 1.25, h * .62], [r * .8, h * .74], [r * .3, h * .9], [.008, h]], 8), ...Array.from({ length: 8 }, (_, i) => box(.01, h * .6, .01).translate(r, h * .32, 0).rotateY(i * Math.PI / 4))]), at: m })
    prop(name + '_glass', { group: LAMPS, material: 'pierced', shape: new T.CylinderGeometry(r * .97, r * .97, h * .6, 8, 1, true).translate(0, h * .33, 0), at: m, flatLight: true }); candle(V(x, y + .28, z))
  }
  /** Where the bowls stand, for the flowers in them. */
  const bowls = [-1, 1].flatMap(k => [V(EXIT + .15, .85, BASIN.z + k * 2.4), V(BASIN.x + k * 1.9, WALK + .12, EDGE)])
  return { roof: V(mid.x, eave + 1.35, mid.z), sill, bowls }
}
