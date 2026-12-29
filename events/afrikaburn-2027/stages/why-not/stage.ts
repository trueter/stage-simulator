// The Why Not stage, in metres. x = right as the audience sees it, y = up, z = towards the audience.
// Origin: on the floor, centred on the line between the audience-side corners of the two containers.
import type { BufferGeometry, Matrix4, Vector3 } from 'three'
import * as T from 'three'
import { at, beam, box, defineStage, merge, outline, pixelsAlong, poly, SPIRAL_START, V } from '@stage/core'
import type { Built, Fixture, Kit, Point2, PointOptions, PropOptions, Role, Size, Sizes, Stage, View, Zone } from '@stage/core'
import { HEART } from '../../extras/fire-shapes.ts'
import { drawing } from './drawing.ts'
import { show } from './show.ts'

const SIZES: Size[] = [
  // key, label, value, lowest, highest, step, where it comes from
  ['gapF', 'Containers apart, audience end', 14.89, 8, 24, .01, 'plan'],
  ['gapB', 'Containers apart, DJ end', 8.79, 4, 24, .01, 'plan'],
  ['bW', 'DJ booth width', 2.9, 1.5, 8, .01, 'plan'],
  ['deckZ', 'Booth to front deck', 7.06, 3, 16, .01, 'plan'],
  ['aW', 'Main pyramid base', 3.23, 2, 9, .01, 'plan'],
  ['aH', 'Main pyramid height', 5.1, 3, 9, .05, 'read off the drawing'],
  ['sH', 'Small pyramid height', 3.75, 2, 7, .05, 'read off the drawing'],
  ['deckH', 'Front stage deck, height', .55, .2, 1.5, .05, 'read off the picture'],
  ['postH', 'Container corner posts, height', 3.9, 2.6, 7, .05, 'read off the drawing'],
  ['signD', 'Why Not logo, diameter', 1.4, .4, 3, .05, 'the spec sheet says 0.8 m'],
  ['cL', 'Container length', 6.06, 2.9, 12.2, .01, 'standard 20 ft'],
  ['cH', 'Container height', 2.59, 2, 3, .01, 'standard 20 ft'],
  ['bH', 'DJ booth height', 1.1, .8, 2, .05, 'guess'],
  ['starPpm', 'Star garland, pixels per metre', 5, 1, 144, 1, 'notes'],
  ['pyrPpm', 'Pyramid strips, pixels per metre', 20, 1, 144, 1, 'notes'],
  ['ppm', 'Container and tree neon, pixels per metre', 20, 1, 144, 1, 'guess'],
  ['wrapA', 'Main pyramid, strip turns per leg (0: straight)', 0, 0, 24, 1, 'design picture'],
  ['wrapB', 'Small pyramids, strip turns per leg (0: straight)', 0, 0, 24, 1, 'our choice'],
  ['flPx', 'Flower spiral, LEDs per flower', 120, 8, 170, 1, 'old MadMapper project'],
  ['flTurns', 'Flower spiral, turns', 4.875, 1, 8, .125, 'old MadMapper project'],
]

const PAINT = {
  wood: 0xa85a24, wood_dark: 0x4a2412, steel: 0x17131a, speaker: 0x1b1418, grille: 0x0d0a0d,
  container_wall: 0xb5402f, container_body: 0xe9e4e0, rope: 0x120a12, mirror_ball: 0xc9ced8, gear: 0x16161f, person: 0x141014, skin: 0x9a5a3c,
  floor: 0x7a4656, rug_red: 0x8f2233, rug_cream: 0xd9a57c, rug_dark: 0x2b1430, pouf: 0xa8324a, cushion: 0xd8791f,
  tent: 0xc9a27c, booth_front: 0xffffff, deck: 0xb58a68, plank_edge: 0x7a4a2c, rug_fringe: 0xe0cba8, pillow_a: 0xc8432e, pillow_b: 0x7c3a96, pillow_c: 0xe09a2c, pillow_d: 0xb82a62, sofa: 0xa8457c, lantern: 0x2a1c14, flame: 0xffc46a, umbrella_blue: 0x4a8fd0, umbrella_pink: 0xe0359a, umbrella_trim: 0xffb84a, cloud_sign: 0xffd9a8, cdj_top: 0x1a1a20, mixer_top: 0x1a1a20, laser_glass: 0x1d3a2c, sun_back: 0x1a1210, sun_fill: 0xffa62b,
  flower_pink: 0xe0226e, flower_violet: 0x8a2bb0, flower_peach: 0xf59a63, flower_white: 0xfff0e2, flower_fringe: 0xffb21f, star: 0xff9a12, star_red: 0xff3340, triangle_frame: 0x8a2440,
}

const ZONES: Zone[] = [ // light that spills on the stage
  { id: 'star', ambient: 1, mirror: 1, haze: 'split' }, { id: 'front', ambient: .5, mirror: 1, haze: true }, { id: 'centre', mirror: 1, dust: true, haze: true },
  { id: 'left', fine: true, haze: true }, { id: 'right', fine: true, haze: true }, { id: 'trees', ambient: 1 }, { id: 'clouds', ambient: 1, mirror: .5, haze: true }, { id: 'uplights' }]
const ZONE: Record<string, string> = { // the zone of every group of lights
  'Star garland': 'star', 'Front stage': 'front', Umbrellas: 'front', 'Main pyramid': 'centre', 'Why Not sign': 'centre', Laser: 'centre', 'Container left': 'left', 'Container right': 'right', Trees: 'trees', Flowers: 'trees', Clouds: 'clouds', Stars: 'clouds', Uplights: 'uplights', 'Container lights': 'uplights' }
const LAMP = { tube: { stub: true, radius: .045 } } // small round lamps, drawn on the page

/** The strip on each leg of the main pyramid, in metres: 4 of 5 m in the notes. */
const LEG_STRIP = 5
// A rug as one woven piece, with corners close enough together to catch the light
function woven(geo: BufferGeometry): BufferGeometry {
  geo.computeBoundingBox(); const b = geo.boundingBox!, w = b.max.x - b.min.x, d = b.max.z - b.min.z, long = w > d, g = new T.PlaneGeometry(long ? w : d, long ? d : w, 14, 9)
  if (!long) g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2); g.translate((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2); return g.toNonIndexed()
}

function build(kit: Kit, s: Sizes): Built {
  const hangs: [string, Vector3][] = [], clouds: Vector3[] = []
  const add = (name: string, group: string, shape: BufferGeometry, material: string, at?: Matrix4, extra: Partial<PropOptions> = {}) => kit.prop(name, { group, material, shape, at, ...extra })
  const line = (id: string, label: string, group: string, role: Role, path: Vector3[], flat: Point2[], color: number, color2 = color, closed = false, corners = false) => kit.line(id, { label, group, role, zone: ZONE[group], path, flat, color, color2, closed, corners })
  const point = (id: string, label: string, group: string, role: Role, at: Vector3, flat: Point2, color: number, size: number, extra: Partial<PointOptions> = {}) => kit.light(id, { label, group, role, zone: ZONE[group], at, flat, color, size, ...extra })

  // ---- Fixed points of the plan ----
  const bz = .52, az = -2.055                       // booth front; centre of the main pyramid
  const dz = Math.sqrt(Math.max(.01, s.cL ** 2 - ((s.gapF - s.gapB) / 2) ** 2)) // how far the containers reach back
  const sx0 = 2.92, sz = bz + s.deckZ + 1.67, sB = 3.26 // small pyramids: centre x, centre z, base
  const apex = V(0, s.aH, az)
  const K = (sx: number) => ({ back: V(sx * s.gapB / 2, s.postH, -dz), front: V(sx * s.gapF / 2, s.postH, 0), small: V(sx * sx0, s.sH, sz) })
  const KL = K(-1), KR = K(1)
  const tentFront = (sx: number) => (sx < 0 ? KL : KR).small // the tent reaches the small pyramids, as in the pictures

  const pyramid = (name: string, group: string, c: Vector3, w: number, h: number) => {
    const top = V(c.x, h, c.z), feet = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => V(c.x + x * w / 2, 0, c.z + z * w / 2))
    feet.forEach((f, i) => { const [g, m] = beam(f, top, .11); add(name + '_pole_' + (i + 1), group, g, 'wood', m) })
    return { top, feet }
  }
  // An LED strip on a square leg from p to q: wound round it, or with 0 turns straight down one face. sign: 1 if it starts on the side of the audience, or stays there, -1 on the other side. Wound, it lies taut on the four faces, so it bends at the corners.
  const onLeg = (p: Vector3, q: Vector3, turns: number, sign: number) => {
    const d = q.clone().sub(p), side = d.clone().normalize().cross(V(0, 0, 1)).normalize(), out = side.clone().cross(d).normalize(), n = Math.max(1, Math.round(turns * 4)), R = .055 * Math.SQRT2 + .012
    if (V(0, 0, sign).dot(out) < 0) out.negate()
    if (!turns) return [p, q].map(v => v.clone().addScaledVector(out, .055 + .018))
    return Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 4 + i * Math.PI / 2; return p.clone().addScaledVector(d, i / n).addScaledVector(out, Math.sin(a) * R).addScaledVector(side, Math.cos(a) * R) })
  }
  const leg = (f: Fixture, turns: number, top: Vector3) => { // top: where the strip begins, in the middle of the leg
    f.corners = true; f.wrap = turns; f.density = s.pyrPpm; f.own = true // a universe to itself, so its length moves no other address
    if (!turns) { f.tube = { radius: .022 }; f.facing = f.pts[0].clone().sub(top).normalize() }
    return f
  }
  const main = pyramid('main_pyramid', 'Main pyramid', V(0, 0, az), s.aW, s.aH);
  ['front left', 'front right', 'rear right', 'rear left'].forEach((n, i) => { // one strip per leg, from the top down. Straight, it is as long as in the notes, and those of the rear legs look to the rear: so the audience sees a single line on each side, as in the design picture
    const f = main.feet[i], u = f.clone().sub(main.top).normalize(), L = main.top.distanceTo(f), from = s.wrapA ? .16 : .24, to = s.wrapA ? L - .12 : Math.min(L - .04, from + LEG_STRIP)
    const top = main.top.clone().addScaledVector(u, from), w = onLeg(top, main.top.clone().addScaledVector(u, to), s.wrapA, i < 2 ? 1 : -1)
    const k = i < 2 ? 1 : .55
    leg(line('pyramid_' + n.replace(' ', '_'), 'Pyramid leg, ' + n, 'Main pyramid', 'pole', w, w.map(p => [p.x * k, p.y]), 0xff2fa0, 0xff7a1e), s.wrapA, top)
  })
  // The wooden block that joins the four legs, with a bolt on the front. Its size is read off the picture.
  add('main_pyramid_block', 'Main pyramid', box(.34, .26, .34), 'wood', at(0, s.aH - .03, az))
  add('main_pyramid_bolt', 'Main pyramid', new T.CylinderGeometry(.05, .05, .03, 16).rotateX(Math.PI / 2), 'steel', at(0, s.aH - .03, az + .18))
  frontStage()

  // ---- Front stage: a raised wooden deck through the two small pyramids, with the lounge on it ----
  function frontStage() {
    const G = 'Front stage', H = s.deckH, z0 = bz + s.deckZ, z1 = z0 + 3.09, zm = (z0 + z1) / 2, hw = 4.885
    add('front_deck', G, box(hw * 2, .06, 3.09), 'deck', at(0, H - .03, zm))
    for (const z of [z0 + .04, z1 - .04]) add('deck_edge', G, box(hw * 2, .16, .06), 'plank_edge', at(0, H - .14, z))
    for (const x of [-hw + .03, hw - .03]) add('deck_edge', G, box(.06, .16, 3.0), 'plank_edge', at(x, H - .14, zm))
    for (let i = -3; i <= 3; i++) for (const z of [z0 + .2, zm, z1 - .2]) add('deck_leg', G, box(.13, H - .06, .13), 'wood', at(i * 1.5, (H - .06) / 2, z));
    // light under both long edges: three pieces towards the DJ, two towards the crowd
    [[-hw + .1, -1.55], [-1.45, 1.45], [1.55, hw - .1]].forEach(([a, b], i) => { line(`deck_dj_side_${i + 1}`, `Deck edge, DJ side ${i + 1}`, G, 'under', [V(a, H - .25, z0 - .02), V(b, H - .25, z0 - .02)], [[a, -.7], [b, -.7]], 0xff2ab0, 0xff3a90).density = s.ppm });
    [[-hw + .1, -.1], [.1, hw - .1]].forEach(([a, b], i) => { line(`deck_crowd_side_${i + 1}`, `Deck edge, crowd side ${i + 1}`, G, 'under', [V(a, H - .25, z1 + .02), V(b, H - .25, z1 + .02)], [[a, -1], [b, -1]], 0xa04aff, 0xff3ac0).density = s.ppm })
    for (const sx of [-1, 1]) {
      const side = sx < 0 ? 'left' : 'right', c = V(sx * sx0, 0, sz), p = pyramid('small_pyramid_' + side, G, c, sB, s.sH)
      add('small_pyramid_cap_' + side, G, box(.2, .16, .2), 'wood', at(c.x, s.sH, c.z));
      ['crowd left', 'crowd right', 'DJ right', 'DJ left'].forEach((n, i) => { // one strip per leg, from the top down to the deck. Straight, each looks away from the middle of the pyramid, as on the main one
        const f = p.feet[i], u = f.clone().sub(p.top).normalize(), k = i < 2 ? 1 : .5, top = p.top.clone().addScaledVector(u, .2), w = onLeg(top, p.top.clone().addScaledVector(u, (s.sH - H - .06) / -u.y), s.wrapB, i < 2 ? 1 : -1)
        leg(line(`small_pyramid_${side}_${n.replace(' ', '_').toLowerCase()}`, `Small pyramid ${side}, ${n} leg`, G, 'pole', w, w.map(q => [sx * (hw + 4.6) + (q.x - c.x) * k, q.y - 5]), 0xff2a9c, 0xe030ff), s.wrapB, top).data = { front: true }
      })
      for (const k of [-1, 1]) point(`front_foot_${side}_${k < 0 ? 1 : 2}`, `Foot light, small pyramid ${side} ${k < 0 ? 1 : 2}`, G, 'uplight', V(c.x + k * 1.45, H + .06, sz + 1.32), [sx * (hw + 4.6) + k * 2, -5.3], 0xff8a2a, .05, LAMP)
      lounge(sx, side, H, zm)
    }
    // hanging between the pyramids, as seen from the DJ: cloud, umbrella, cloud, umbrella
    const y = s.sH - .42, z = sz - .25
    clouds.push(V(1.75, y - .12, z), V(-.6, y - .12, z)); umbrella('umbrella_1', 'Umbrella 1, blue', V(.6, y, z), .46, 'blue', 3); umbrella('umbrella_2', 'Umbrella 2, pink', V(-1.75, y, z), .46, 'pink', 3) // three channels stay free in front of each, where a cloud had its only address: so no other light moves
    umbrella('umbrella_3', 'Umbrella 3, blue', V(-2.05, 3.2, 6.1), .62, 'blue'); umbrella('umbrella_4', 'Umbrella 4, pink', V(2.05, 3.2, 6.1), .62, 'pink')
  }
  function pillow(w: number, h: number, d: number) { // a stuffed cushion with pinched corners
    const g = new T.SphereGeometry(1, 20, 14), p = g.attributes.position, f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), .45)
    for (let i = 0; i < p.count; i++) { const x = f(p.getX(i)), y = f(p.getY(i)), z = p.getZ(i), e = Math.max(Math.abs(x), Math.abs(y)); p.setXYZ(i, x * w / 2 * (1 - .06 * (1 - Math.abs(y))), y * h / 2 * (1 - .06 * (1 - Math.abs(x))), z * d / 2 * Math.pow(Math.max(0, 1.02 - e * e * .82), .35)) }
    g.computeVertexNormals(); return g
  }
  function pouf(r: number) { // a round, ribbed floor pouf
    const g = new T.SphereGeometry(1, 48, 14), p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), q = Math.hypot(x, z), k = Math.pow(q, .62) * (1 - .07 * Math.pow(Math.abs(Math.cos(a * 8)), 6) * q) / (q || 1); p.setXYZ(i, x * k * r, (Math.sign(y) * Math.pow(Math.abs(y), .7) - (y > 0 ? .16 * Math.exp(-q * q * 40) : 0)) * r * .46, z * k * r) }
    g.computeVertexNormals(); return g
  }
  function table(name: string, x: number, y: number, z: number, r: number) {
    add(name, 'Lounge', new T.CylinderGeometry(r, r * .96, .05, 32), 'wood_dark', at(x, y + .34, z))
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + .8, [g, m] = beam(V(x + Math.cos(a) * r * .85, y, z + Math.sin(a) * r * .85), V(x + Math.cos(a) * r * .6, y + .33, z + Math.sin(a) * r * .6), .045); add(name + '_leg', 'Lounge', g, 'wood_dark', m) }
  }
  function lantern(x: number, y: number, z: number, h: number) {
    for (const v of [0, h]) add('lantern_frame', 'Candles', new T.CylinderGeometry(.062, .066, .02, 8), 'lantern', at(x, y + v + .01, z))
    for (let i = 0; i < 4; i++) add('lantern_frame', 'Candles', box(.009, h, .009), 'lantern', at(x + Math.cos(i * 1.571) * .057, y + h / 2, z + Math.sin(i * 1.571) * .057))
    add('lantern_candle', 'Candles', new T.CylinderGeometry(.026, .026, h * .45, 10), 'rug_fringe', at(x, y + h * .24, z))
    const p = V(x, y + h * .62, z); add('lantern_flame', 'Candles', new T.SphereGeometry(.021, 10, 8).scale(1, 1.9, 1), 'flame', at(p.x, p.y, p.z)); kit.candle(p)
  }
  // One layer of a rug. The files keep the plain layers; the page draws the first one as a woven rug and leaves out the others.
  function rugLayer(name: string, group: string, k: number, w: number, d: number, material: string, x: number, y: number, z: number, weave = 'rug') {
    const m = add(`${name}_${k + 1}`, group, new T.PlaneGeometry(w, d), material, new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z), { exportOnly: k > 0, walkable: true })
    if (!k) m.draw = { material: weave, shape: woven(m.geo) }
  }
  // Fringe on both ends of a rug: single tufts, a little uneven, as long as the rug is deep
  function fringe(name: string, w: number, d: number, x: number, y: number, z: number, long = .09) {
    const tufts: BufferGeometry[] = [], n = Math.round(d / .035)
    for (const sx of [-1, 1]) for (let i = 0; i < n; i++) { const l = long * (.8 + .2 * Math.sin(i * 2.4 + sx)), a = -d / 2 + (i + .5) * d / n, lean = .012 * Math.sin(i * 1.7 + sx); tufts.push(poly([[0, a - .011], [sx * l, a + lean - .007], [sx * l, a + lean + .007], [0, a + .011]].map(([q, v]) => [sx * w / 2 + q, v]))) }
    const g = merge(tufts), up = g.attributes.normal; for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 0, 1) // the shapes of one side come out turned over
    add(name, 'Floor', g, 'rug_fringe', new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z))
  }
  function lounge(sx: number, side: string, H: number, zm: number) {
    const L = 'Lounge', X = (v: number) => sx * v, n = (k: number) => ['pillow_a', 'pillow_b', 'pillow_c', 'pillow_d'][((k + (sx > 0 ? 2 : 0)) % 4 + 4) % 4], back = -sx * Math.PI / 2;
    ([['rug_dark', 0], ['rug_red', .15]] as const).forEach(([c, i], k) => rugLayer(`rug_lounge_${side}`, L, k, 2.3 - i * 2, 2.5 - i * 2, c, X(2.75), H + .012 + k * .004, zm + .05))
    add('sofa_base', 'Couches', box(.86, .2, 2.05), 'sofa', at(X(4.2), H + .12, zm))
    for (let i = 0; i < 3; i++) { const z = zm + (i - 1) * .68; add('sofa_seat', 'Couches', pillow(.84, .69, .3).rotateX(Math.PI / 2), 'sofa', at(X(4.18), H + .3, z)); add('sofa_back', 'Couches', pillow(.68, .5, .26), 'sofa', at(X(4.52), H + .56, z, back, 0)) }
    [[-.82, .42, .1], [-.42, .36, -.25], [.02, .44, .16], [.45, .38, -.12], [.84, .42, .2]].forEach(([z, w, t], i) => add('sofa_pillow', 'Couches', pillow(w, w, .17), n(i), at(X(4.3 - (i % 2) * .1), H + .55 - (i % 2) * .05, zm + z).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(-.28, back + t, t * .8, 'YXZ')))))
    table('table_' + side, X(3.05), H, zm - .05, .42); lantern(X(2.9), H + .365, zm - .15, .25); lantern(X(3.2), H + .365, zm + .1, .17); lantern(X(3.05), H + .365, zm + .2, .12)
    table('side_table_' + side, X(3.75), H, zm + 1.2, .24); lantern(X(3.75), H + .365, zm + 1.2, .22);
    [[2.15, .75, .36], [2.02, -.55, .33], [2.95, 1.02, .34], [3.02, -1.02, .3]].forEach(([x, z, r], i) => add(i % 2 ? 'pouf_b' : 'pouf', L, pouf(r), i % 2 ? 'pouf_b' : 'pouf', at(X(x), H + r * .44, zm + z, i)));
    [[2.45, .2, .4, 0], [2.4, -1.15, .36, 1]].forEach(([x, z, w, i]) => add('floor_cushion', L, pillow(w * 1.3, w * 1.3, .2).rotateX(Math.PI / 2), n(i + 1), at(X(x), H + .1, zm + z, i + .4)))
  }
  function umbrella(id: string, label: string, p: Vector3, R: number, hue: string, reserve = 0) { // festival parasol, hung open, with beads and a tassel
    const o = { fixture: id }, n = 16, dome = new T.SphereGeometry(1, n * 3, 10, 0, 6.2832, 0, 1.25), q = dome.attributes.position, u = dome.attributes.uv, M = at(p.x, p.y, p.z)
    for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), e = Math.hypot(q.getX(i), q.getZ(i)) / Math.sin(1.25), sc = 1 - .05 * Math.pow(Math.abs(Math.cos(a * n / 4)), 2) * e; u.setXY(i, .5 + .5 * e * Math.cos(a), .5 + .5 * e * Math.sin(a)); q.setXYZ(i, Math.cos(a) * e * R * sc, (q.getY(i) - .32) * R * .62, Math.sin(a) * e * R * sc) }
    dome.computeVertexNormals(); add(id + '_dome', 'Umbrellas', dome, 'umbrella_' + hue, M, o)
    const trim: BufferGeometry[] = [], ring = new T.TorusGeometry(R * .985, R * .022, 6, 48).rotateX(Math.PI / 2); trim.push(ring)
    for (let i = 0; i < 32; i++) { const a = i / 32 * 6.2832, L = R * (i % 2 ? .2 : .3), x = Math.cos(a) * R * .985, z = Math.sin(a) * R * .985; trim.push(new T.CylinderGeometry(R * .007, R * .007, L, 4).translate(x, -L / 2, z), new T.SphereGeometry(R * .03, 6, 5).translate(x, -L, z)) }
    trim.push(new T.CylinderGeometry(R * .015, R * .015, R * .95, 6).translate(0, -R * .05, 0), new T.SphereGeometry(R * .06, 8, 6).translate(0, -R * .5, 0), new T.ConeGeometry(R * .07, R * .34, 10).translate(0, -R * .7, 0), new T.SphereGeometry(R * .05, 8, 6).translate(0, R * .46, 0))
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, [g, m] = beam(V(0, R * .02, 0), V(Math.cos(a) * R * .72, R * .2, Math.sin(a) * R * .72), R * .016); trim.push(g.applyMatrix4(m)) }
    add(id + '_trim', 'Umbrellas', merge(trim), 'umbrella_trim', M, o)
    hangs.push([id, V(p.x, p.y + R * .46, p.z)])
    point(id, label, 'Umbrellas', 'umbrella', V(p.x, p.y - R * .1, p.z), [p.x * 1.3, 6.2 + p.z * .06 + 1.6 - (R > .5 ? 1 : 0)], hue === 'blue' ? 0x5ab4ff : 0xff4ab8, R * .8, { reserve })
  }
  /** A flat cloud with an outline and five curls of pixel neon. Both sides show the same: the pixels in front and behind share their addresses. The pixels are an assumption, see facts.md. */
  function cloudSign(n: number, p: Vector3) {
    const w = .5, id = `cloud_sign_${n}`, label = `Neon cloud ${n}`, spiral = (cx: number, cy: number, r: number, a0: number, dir: number, turns = 1.5): Point2[] => Array.from({ length: 26 }, (_, i) => { const k = i / 25, a = a0 + dir * k * turns * 6.2832, q = r * (1 - .82 * k); return [cx + Math.cos(a) * q, cy + Math.sin(a) * q] })
    const lobes = [[-.95, -.12, .24], [-.6, .12, .34], [0, .3, .46], [.6, .12, .34], [.95, -.12, .24]], edge: Point2[] = []
    for (let i = 0; i <= 60; i++) { const a = Math.PI * (1 - i / 60) * 1.12 - .19; let best = 0; for (const [cx, cy, r] of lobes) { const dx = Math.cos(a), dy = Math.sin(a), b = dx * cx + dy * cy, d = b * b - cx * cx - cy * cy + r * r; if (d >= 0) best = Math.max(best, b + Math.sqrt(d)) } if (best) edge.push([Math.cos(a) * best, Math.sin(a) * best]) }
    const face: Point2[] = [...edge, [.95, -.36], [-.95, -.36]], P = ([x, y]: Point2, z: number) => V(p.x + x * w, p.y + y * w, p.z + z), fx = p.x * 1.3, fy = 8.1
    // one data line: the outline clockwise as the crowd sees it, then the curls from left to right, each from the outside in
    const lines = [{ part: 'outline', name: 'outline', at: face, closed: true }, ...lobes.map(([cx, cy, r], i) => ({ part: `curl_${i + 1}`, name: `curl ${i + 1}`, at: spiral(cx, cy - .03, r * .72, cx < 0 ? 2.6 : .5, cx < 0 ? -1 : 1), closed: false }))].map(l => {
      const f = line(`${id}_${l.part}`, `${label}, ${l.name}`, 'Umbrellas', 'neon', l.at.map(q => P(q, .035)), l.at.map(([x, y]) => [fx + x * w, fy + y * w]), 0xffa24a, 0xffa24a, l.closed, true), path = outline(f), long = path.slice(1).reduce((t, q, i) => t + q.distanceTo(path[i]), 0)
      f.copy = l.at.map(q => P(q, -.035)); f.count = Math.round(long * s.ppm); f.run = label; f.last = true; f.tube = { radius: .011, step: .012 }; f.data = { cloud: n }
      return { f, long, pixels: pixelsAlong(path, f.count, long), at: [] as number[], normal: [] as number[], glow: [] as number[], away: [] as number[] }
    })
    const all = lines.reduce((t, l) => t + l.long, 0); for (const { f } of lines) f.strength = +(.72 / all).toFixed(3) // together as much light as the single light that a cloud was before
    // the board, in small pieces that glow with the pixels next to their corners, all of one line, so that the glow blends along it, and how far every corner is from the lines, for its paint in look.ts
    const dense = lines.flatMap(l => pixelsAlong(outline(l.f), Math.round(l.long * 100), l.long)), away = (q: Vector3) => Math.min(.99, Math.min(...dense.map(m => Math.hypot(m.x - q.x, m.y - q.y))) / .12)
    const rim = pixelsAlong(outline({ pts: face.map(q => P(q, 0)), closed: true }), 120, lines[0].long), RINGS = 10
    const piece = (corners: Vector3[], z: number) => { // four corners, clockwise as the crowd sees them
      const middle = corners.reduce((t, c) => t.add(c), V(0, 0, 0)).divideScalar(4).setZ(p.z + .035); let near = lines[0], pixel = 0, best = Infinity
      for (const l of lines) l.pixels.forEach((q, i) => { const d = q.distanceTo(middle); if (d < best) { best = d; near = l; pixel = i } })
      const beside = (q: Vector3) => { let at = pixel, least = Infinity; for (let i = Math.max(0, pixel - 2); i <= Math.min(near.pixels.length - 1, pixel + 2); i++) { const v = near.pixels[i], d = Math.hypot(v.x - q.x, v.y - q.y); if (d < least) { least = d; at = i } } return at } // not further along, where a curl comes round again
      const [a, b, c, d] = z > 0 ? corners : [...corners].reverse(); for (const q of a.equals(d) ? [a, c, b] : [a, c, b, a, d, c]) { near.at.push(q.x, q.y, p.z + z); near.normal.push(0, 0, Math.sign(z)); near.glow.push(beside(q)); near.away.push(away(q), .5) }
    }
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % rim.length], at = (q: Vector3, k: number) => p.clone().lerp(q, k / RINGS), l = lines[0], pixel = Math.floor((i + 1) / rim.length * l.pixels.length) % l.pixels.length, out = V(a.y - b.y, b.x - a.x, 0).normalize()
      for (let k = 0; k < RINGS; k++) for (const z of [.025, -.025]) piece([at(a, k), at(a, k + 1), at(b, k + 1), at(b, k)], z)
      for (const [q, z] of [[a, .025], [a, -.025], [b, -.025], [a, .025], [b, -.025], [b, .025]] as const) { l.at.push(q.x, q.y, p.z + z); l.normal.push(...out.toArray()); l.glow.push(pixel); l.away.push(0, .5) }
    })
    for (const { f, at, normal, glow, away } of lines) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(away, 2))
      add(f.id + '_board', 'Umbrellas', g, 'cloud_sign', undefined, { fixture: f.id, pixels: glow, flatLight: true })
    }
    hangs.push([id, V(p.x, p.y + .36, p.z)])
  }

  // ---- Star garland: two strips, both fed from the left container, numbered as in the sketch ----
  const star = (n: number, a: Vector3, b: Vector3, na: string, nb: string, side = 0) => {
    const pts: Vector3[] = [], flat: Point2[] = [], sag = a.distanceTo(b) * .02
    for (let i = 0; i <= 14; i++) { const p = a.clone().lerp(b, i / 14); p.y -= sag * 4 * (i / 14) * (1 - i / 14) + .06 + side * .07; p.z += side * .1; pts.push(p); flat.push([p.x, 6.6 + sz - p.z]) }
    const f = line('star_' + String(n).padStart(2, '0'), `Star ${n}: ${na} to ${nb}`, 'Star garland', 'garland', pts, flat, n < 10 ? 0xffa52e : 0xff5fa8, n < 10 ? 0xff5a7a : 0xffa52e)
    f.density = s.starPpm; f.run = n < 10 ? 'Strip one' : 'Strip two'; f.data = { second: n >= 10 }
  }
  type End = [Vector3, string]
  const LB: End = [KL.back, 'left container back'], LF: End = [KL.front, 'left container front'], RB: End = [KR.back, 'right container back'], RF: End = [KR.front, 'right container front'], SL: End = [KL.small, 'small pyramid left'], SR: End = [KR.small, 'small pyramid right'], AP: End = [apex, 'main pyramid'];
  ([[1, LB, AP], [2, AP, RB], [3, RB, LB], [4, LB, LF], [5, LF, AP], [6, AP, RF], [7, RF, RB], [11, LF, SL], [12, SL, AP], [13, AP, SR], [14, SR, SL], [15, SL, SR, 1], [16, SR, RF]] as [number, End, End, number?][]).forEach(([n, a, b, o]) => star(n, a[0], b[0], a[1], b[1], o))

  // ---- Why Not sign: pixel neon along the outlines, in two parts, and one light for the filled areas ----
  // Pixel counts as on the old sign: 170 in the logo in the middle, 510 on the edge (circles and rays). All paths start at the top and run clockwise as the crowd sees it.
  const R = s.signD / 2, sunY = s.aH - .22 - R, zs = az + (s.aH - sunY + R * .5) / s.aH * s.aW / 2 + .16, hole = R * .05
  const arc = (r: number, a0: number, a1: number, cx = 0, cy = 0, n = 40): Point2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
  const ringPath = (r: number) => arc(r, Math.PI / 2, -Math.PI * 1.5, 0, 0, 96).slice(0, -1), turn = ([x, y]: Point2, t: number): Point2 => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]
  const fills: BufferGeometry[] = [], rays: Point2[] = [], emb: Point2[] = [], markEdge: Point2[] = [], marks: BufferGeometry[] = []
  for (let i = 0; i < 16; i++) {
    const a = Math.PI / 2 - i / 16 * 6.2832, big = i % 4 === 0, wavy = i % 2, r = R * (big ? 1 : wavy ? .8 : .86), w = big ? .16 : wavy ? .085 : .125, P = (t: number, rr: number): Point2 => [Math.cos(a + t) * rr, Math.sin(a + t) * rr]
    const ray = wavy ? [P(-w, R * .6), P(-w * .4, R * .7), P(.02, r), P(w * .9, R * .7), P(w, R * .6)] : [P(-w, R * .6), P(0, r), P(w, R * .6)]
    fills.push(poly(ray)); rays.push(...[...ray].reverse())
  }
  const holed = (pts: Point2[], r: number) => { const o = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))); o.holes.push(new T.Path(arc(r, 0, 6.2832, 0, 0, 24).slice(0, -1).map(p => new T.Vector2(p[0], p[1])))); return o }
  const q: Point2[] = [[1.2, 4], [1.2, 3.1], [2.1, 3.1], [2.1, 2.1], [3.1, 2.1], [3.1, 1.2], [4, 1.2], [4, -1.2]]
  for (let k = 0; k < 4; k++) for (const p of q) emb.push(turn([p[0] * R * .1, p[1] * R * .1], -k * Math.PI / 2))
  fills.push(new T.ShapeGeometry(holed(emb, hole)))
  for (let k = 0; k < 4; k++) { // four question marks meeting round the laser's opening, each with a line of light round it
    const t = -k * Math.PI / 2, up: Point2[] = [[0, R * .068], [0, R * .1], ...arc(R * .1, -1.2, 2.9, 0, R * .24, 14)], w = R * .056, side = up.map((p, i) => { const a = up[Math.max(0, i - 1)], b = up[Math.min(up.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] })
    const at2 = (i: number, k1: number, k2 = 0): Point2 => [up[i][0] - side[i][1] * w * k1 + side[i][0] * w * k2, up[i][1] + side[i][0] * w * k1 + side[i][1] * w * k2], n = up.length - 1
    markEdge.push(...[...[...up.keys()].map(i => at2(i, 1)), at2(n, .7, .7), at2(n, 0, 1), at2(n, -.7, .7), ...[...up.keys()].reverse().map(i => at2(i, -1))].map(p => turn(p, t)))
    marks.push(new T.TubeGeometry(new T.CatmullRomCurve3(up.map(p => { const v = turn(p, t); return V(v[0], v[1], 0) })), 28, R * .046, 6).scale(1, 1, .2))
  }
  add('why_not_back', 'Why Not sign', new T.ExtrudeGeometry(holed(arc(R * .6, 0, 6.2832, 0, 0, 48).slice(0, -1), hole), { depth: .06, bevelEnabled: false }), 'sun_back', at(0, sunY, zs - .07), { flatLight: true })
  add('why_not_fills', 'Why Not sign', merge(fills), 'sun_fill', at(0, sunY, zs), { fixture: 'why_not_fills' })
  add('why_not_marks', 'Why Not sign', merge(marks), 'sun_back', at(0, sunY, zs + .006), { flatLight: true })
  const neon = (part: number, run: string, total: number, list: [string, string, Point2[]][]) => { // one data line through several closed shapes; the pixels are shared out by length
    const lens = list.map(([, , p]) => p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + Math.hypot(b[0] - a[0], b[1] - a[1]) }, 0)), sum = lens.reduce((a, b) => a + b, 0); let left = total
    list.forEach(([id, label, p], i) => { const f = line(id, label, 'Why Not sign', 'outline', p.map(([x, y]) => V(x, y + sunY, zs + .03)), p.map(([x, y]) => [x, y + sunY]), 0x35e0e8, 0x35e0e8, true, true); f.count = i === list.length - 1 ? left : Math.round(total * lens[i] / sum); left -= f.count; f.run = run; f.last = true; f.sign = { part, centre: V(0, sunY, zs), R }; f.tube = { radius: .009 * Math.max(1, s.signD), step: .011 } })
  }
  neon(0, 'Why Not logo', 170, [['why_not_logo', 'Why Not sign, inner logo: stepped outline', emb], ['why_not_question_marks', 'Why Not sign, inner logo: question marks', markEdge]])
  neon(1, 'Why Not edge', 510, [['why_not_circle_inner', 'Why Not sign, outer edge: inner circle', ringPath(R * .48)], ['why_not_circle_outer', 'Why Not sign, outer edge: outer circle', ringPath(R * .56)], ['why_not_rays', 'Why Not sign, outer edge: rays', rays]])
  // Four channels are kept free in front of the fills: the outline circuit, should the sign be the plain one with two circuits.
  point('why_not_fills', 'Why Not sign, filled areas', 'Why Not sign', 'fill', V(0, sunY, zs), [0, sunY], 0xffa62b, R * .5, { channels: 4, uses: ['red', 'green', 'blue'], reserve: 4, note: 'single, 4 channels assumed' })

  clouds.forEach((p, i) => cloudSign(i + 1, p)) // after the sign, so that the clouds get the universes behind it

  // ---- Laser behind the sign, shining out through a small opening in the middle of the logo ----
  const laser = V(0, sunY, zs - .028)
  add('laser_body', 'Laser', box(.14, .1, .16), 'gear', at(0, sunY, zs - .155))
  add('laser_nose', 'Laser', new T.CylinderGeometry(hole * .92, hole * .92, .046, 20).rotateX(Math.PI / 2), 'gear', at(0, sunY, zs - .053))
  add('laser_window', 'Laser', new T.CircleGeometry(hole * .8, 20), 'laser_glass', at(0, sunY, zs - .0285))
  kit.laser('laser', { label: 'Laser behind the Why Not logo', group: 'Laser', role: 'laser', zone: ZONE.Laser, at: laser, flat: [0, sunY], color: 0x30ff60, size: .06 })

  // ---- Booth, with the speaker beam from the plan and the floor stacks from the picture ----
  const bd = .9
  add('booth_body', 'Booth', box(s.bW, s.bH, bd - .02), 'wood', at(0, s.bH / 2, bz - bd / 2 - .02))
  { const n = Math.round(s.bW / .18), w = s.bW / n; for (let i = 0; i < n; i++) add('booth_back', 'Booth', box(w - .008, s.bH - .03, .02), 'wood_dark', at(-s.bW / 2 + (i + .5) * w, s.bH / 2 - .015, bz - bd - .03)); add('booth_back_sheet', 'Booth', box(s.bW - .01, s.bH - .03, .008), 'steel', at(0, s.bH / 2 - .015, bz - bd - .015)) } // upright boards on the DJ's side, dark between them
  add('booth_front', 'Booth', new T.PlaneGeometry(s.bW, s.bH, 16, 8), 'booth_front', at(0, s.bH / 2, bz), { surface: 'booth_front' })
  for (let i = -2; i <= 2; i++) { // four players and a mixer, facing the DJ
    const w = i ? .34 : .36, M = at(i * .42, s.bH + .05, bz - .36); add('deck_' + (i + 3), 'Booth', box(w, .1, .42), 'gear', M)
    add(i ? 'cdj_top' : 'mixer_top', 'Booth', new T.PlaneGeometry(w, .42).rotateX(-Math.PI / 2).rotateY(Math.PI), i ? 'cdj_top' : 'mixer_top', M.clone().multiply(at(0, .052, 0)))
  }
  for (const sx of [-1, 1]) { // the two short posts behind the DJ, read off the picture
    add('booth_post', 'Booth', box(.13, 1.72, .13), 'wood', at(sx * 1.22, .86, bz - 1.75)); add('booth_post_cap', 'Booth', box(.2, .08, .2), 'wood', at(sx * 1.22, 1.76, bz - 1.75))
  }
  const dj: BufferGeometry[] = [new T.CapsuleGeometry(.2, .42, 4, 12).applyMatrix4(at(0, s.bH + .2, 0)), new T.CylinderGeometry(.055, .055, .14, 8).applyMatrix4(at(0, s.bH + .55, 0))]
  for (const x of [-1, 1]) { const [g, m] = beam(V(x * .24, s.bH + .36, 0), V(x * .14, s.bH + .12, .38), .08); dj.push(g.applyMatrix4(m)) }
  add('dj_body', 'Booth', merge(dj), 'person', at(0, 0, bz - 1.05))
  add('dj_head', 'Booth', new T.SphereGeometry(.105, 16, 12).scale(1, 1.25, 1), 'skin', at(0, s.bH + .7, bz - 1.05))
  const spx = Math.max(2.3, s.aW / 2 + .6)
  for (const sx of [-1, 1]) { // three bass bins, a frame and two tops per side, as in the pictures
    const side = sx < 0 ? 'left' : 'right', X = sx * spx, zc = -.75; let y = .09
    for (const h of [.63, .54, .54]) { add('speaker_sub_' + side, 'Speakers', box(.87, h - .012, .8), 'speaker', at(X, y + h / 2, zc)); add('speaker_grille_' + side, 'Speakers', box(.8, h - .08, .02), 'grille', at(X, y + h / 2, zc + .4)); add('speaker_badge', 'Speakers', box(.045, .045, .01), 'steel', at(X + .28, y + .1, zc + .415)); y += h }
    for (const x of [-.2, .2]) for (const z of [-.2, .2]) add('speaker_frame', 'Speakers', box(.035, .2, .035), 'steel', at(X + x, y + .1, zc + z))
    for (const k of [-1, 1]) { const [g, m] = beam(V(X - .2 * k, y, zc + .2), V(X + .2 * k, y + .2, zc + .2), .025); add('speaker_frame', 'Speakers', g, 'steel', m) } y += .2
    for (let i = 0; i < 2; i++) { add('speaker_top_' + side, 'Speakers', box(.72, .318, .5), 'speaker', at(X, y + .16, zc + .05)); add('speaker_grille_' + side, 'Speakers', box(.66, .255, .02), 'grille', at(X, y + .16, zc + .31)); y += .325 }
    const zb = -2.15
    add('flower_post_' + side, 'Flowers', box(.16, 3.1, .16), 'wood', at(sx * 2.5, 1.55, zb))
    add('flower_beam_' + side, 'Flowers', box(2.1, .18, .14), 'wood', at(sx * 2.05, 3.02, zb))
    for (let i = 0; i < 2; i++) { const x = sx * (2.62 - .95 * i); flower(`flower_back_${side}_${i + 1}`, `Back flower ${side} ${i + 1}`, V(x, 3.1, zb + .14), V(0, 0, 1), .36, i, [x * 1.3, 3.1]) }
  }

  function flower(id: string, label: string, pos: Vector3, dir: Vector3, r: number, hue: number, flat: Point2) {
    const m = new T.Matrix4().lookAt(dir, V(0, 0, 0), V(0, 1, 0)).setPosition(pos)
    const petals: BufferGeometry[] = [], spokes: BufferGeometry[] = [], fringe: BufferGeometry[] = []
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * 6.28318, rot = new T.Matrix4().makeRotationZ(a)
      spokes.push(new T.PlaneGeometry(r * .34, r * (i % 2 ? .035 : .06)).applyMatrix4(at(r * .76, 0, .012)).applyMatrix4(rot))
      spokes.push(new T.PlaneGeometry(r * .24, r * .03).applyMatrix4(at(r * .34, 0, .014)).applyMatrix4(rot))
      petals.push(poly([[r * .98, -r * .1], [r * (i % 2 ? 1.12 : 1.22), 0], [r * .98, r * .1]]).applyMatrix4(rot))
      if (!(i % 2)) fringe.push(new T.SphereGeometry(r * .045, 6, 5).applyMatrix4(at(r * 1.24, 0, 0)).applyMatrix4(rot))
    }
    spokes.push(new T.CircleGeometry(r * .15, 20).applyMatrix4(at(0, 0, .016)))
    spokes.push(new T.RingGeometry(r * .49, r * .52, 40).applyMatrix4(at(0, 0, .014)))
    const o = { fixture: id }, dome = (g: BufferGeometry) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getX(i), p.getY(i)) / r; p.setZ(i, p.getZ(i) + r * .32 * Math.max(-.4, 1 - q * q)) } g.computeVertexNormals(); return g }
    const disc = (a: number, b: number) => { const g = new T.RingGeometry(a, b, 40, 5), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, .5 + p.getX(i) / r / 2, .5 + p.getY(i) / r / 2); return g }
    add(id + '_disc', 'Flowers', dome(disc(.001, r)), hue % 2 ? 'flower_violet' : 'flower_pink', m, { ...o, draw: { material: hue % 2 ? 'flower_disc2' : 'flower_disc' } })
    add(id + '_centre', 'Flowers', dome(disc(.001, r * .5).applyMatrix4(at(0, 0, .008))), hue % 3 === 1 ? 'flower_peach' : 'flower_pink', m, { ...o, exportOnly: true })
    add(id + '_pattern', 'Flowers', dome(merge(spokes)), 'flower_white', m, { ...o, exportOnly: true })
    add(id + '_fringe', 'Flowers', dome(merge([...petals, ...fringe])), 'flower_fringe', m, { ...o, rim: true })
    // One LED strip per flower: an eight-sided spiral from the centre to the rim, fixed to the umbrella's ribs behind the cloth.
    // As in the old MadMapper project: LED 1 at the centre, counterclockwise as the crowd sees it, one universe per flower.
    const turns = Math.round(s.flTurns * 8) / 8, spin = SPIRAL_START, pts: Vector3[] = [], fl: Point2[] = []
    for (let k = 0; k <= Math.round(turns * 8); k++) { const a = k / 8 * 6.28318, q = (spin + (1 - spin) * k / (turns * 8)) * .97, x = Math.cos(a) * q, y = Math.sin(a) * q; pts.push(V(x * r, y * r, r * .32 * (1 - q * q) - .025).applyMatrix4(m)); fl.push([flat[0] + x * r, flat[1] + y * r]) }
    const f = line(id, label, 'Flowers', 'flower', pts, fl, hue % 2 ? 0xb45cff : 0xff4a9a, hue % 2 ? 0xb45cff : 0xff4a9a); f.count = Math.round(s.flPx); f.own = true; f.size = r; f.spiral = { turns, r, inv: m.clone().invert(), centre: pos.clone() }
  }

  // ---- Containers with their neon walls and light trees ----
  const th = Math.atan2((s.gapF - s.gapB) / 2, dz), kx = s.cL / 6.06, ky = s.cH / 2.59
  const wall = new T.Matrix4().makeBasis(V(Math.sin(th), 0, -Math.cos(th)), V(0, 1, 0), V(Math.cos(th), 0, Math.sin(th))).setPosition(-s.gapF / 2, 0, 0)
  const mirror = new T.Matrix4().makeScale(-1, 1, 1)
  const TREES: Record<string, [string, Point2[], number?][]> = { // [along the wall, height], read off the picture for a 6.06 x 2.59 m container
    front: [
      ['trunk', [[-.46, 0], [-.43, .64], [-.41, 1.15], [-.36, 1.96], [-.25, 2.12]]], ['root_1', [[-.65, 0], [-.53, .64], [-.41, 1.15]]], ['root_2', [[-.26, 0], [-.34, .63], [-.41, 1.15]]],
      ['arch', [[-.25, 2.12], [.06, 2.55], [.38, 2.98], [.98, 3.46], [1.63, 3.76], [2.41, 3.93]], 0xff3f8a], ['branch_1', [[-.25, 2.12], [.02, 2.41], [.47, 2.76], [.98, 2.95], [1.61, 3.09]]],
      ['branch_2', [[-.16, 2.21], [.22, 2.57], [.81, 2.77], [1.35, 2.77], [2.02, 2.68], [2.76, 2.75], [3.21, 2.9]]], ['twig_1', [[2.76, 2.75], [3.21, 2.67], [3.53, 2.69]]], ['twig_2', [[1.35, 2.77], [1.73, 2.65], [2, 2.56]]],
      ['stem_1', [[-.25, 2.12], [-.25, 2.45], [-.34, 2.64], [-.51, 2.74]]], ['stem_2', [[-.06, 2.38], [.14, 2.68], [.18, 2.94], [.1, 3.13]]], ['stem_3', [[-.41, 1.35], [-.51, 1.59], [-.73, 1.72], [-.97, 1.81]]], ['stem_4', [[-.41, 1.15], [-.62, 1.33], [-.87, 1.45], [-1.07, 1.48]]]],
    rear: [
      ['trunk', [[6.22, 0], [6.22, 1.11], [6.14, 2.09], [5.91, 2.31]]], ['root_1', [[6.04, 0], [6.14, .59], [6.22, 1.11]]], ['root_2', [[6.43, 0], [6.3, .59], [6.22, 1.11]]],
      ['branch_1', [[5.99, 2.2], [5.54, 2.52], [5.11, 2.65], [4.3, 2.71], [3.99, 2.92]]], ['branch_2', [[5.11, 2.65], [4.63, 2.65], [4.05, 2.51], [3.6, 2.55], [2.98, 2.72]]], ['branch_3', [[5.84, 2.37], [5.4, 2.68], [5.18, 2.99], [5.32, 3.25], [5.61, 3.37]]],
      ['twig_1', [[5.4, 2.68], [5.04, 2.87], [4.67, 2.95]]], ['stem_1', [[5.91, 2.31], [5.69, 2.61], [5.84, 2.85], [6.11, 2.94]]], ['stem_2', [[6.11, 2.09], [6.22, 2.44], [6.38, 2.6], [6.7, 2.69]]], ['stem_3', [[6.19, 1.52], [6.38, 1.72], [6.7, 1.85]]], ['stem_4', [[6.19, 1.28], [6.46, 1.49], [6.98, 1.63]]]],
  }
  const FLOWERS = [[-.82, 2.96, .42, 1], [-1.23, 1.9, .42, 0], [2.4, 3.44, .42, 0], [4.3, 3.55, .38, 1], [6.9, 3.13, .42, 0], [7, 2.1, .32, 2]]
  const TY = .93 // the picture's trees, lowered to stay under the garland
  const inner = s.aW / 2 + 1.9 // unfolded layout: distance from centre to the rear end of each wall
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'left' : 'right', S = 'container_' + side, L = sx < 0 ? wall : mirror.clone().multiply(wall), G = 'Container ' + side
    const P = (t: number, y: number, n: number) => V(t * kx, y * ky, n).applyMatrix4(L), F = (t: number, y: number): Point2 => [sx * (inner + s.cL - t * kx), y * ky]
    const loc = (m: Matrix4) => L.clone().multiply(m)
    add(S + '_body', G, box(s.cL, s.cH, 2.38), 'container_body', loc(at(s.cL / 2, s.cH / 2, -1.25)))
    for (const z of [-.5, -.9, -1.55, -1.95]) add(S + '_door_bar', G, new T.CylinderGeometry(.018, .018, s.cH * .9, 6), 'steel', loc(at(-.03, s.cH / 2, z)))
    for (const [a, b, c, d] of [[-.02, s.cH / 2, -1.25, .02], [-.02, s.cH / 2, -.07, .1], [-.02, s.cH / 2, -2.4, .1]]) add(S + '_door_frame', G, box(.03, s.cH, d), 'steel', loc(at(a, b, c)))
    for (const y of [.08, s.cH - .08]) add(S + '_door_frame', G, box(.03, .14, 2.36), 'container_body', loc(at(-.02, y, -1.24)))
    for (const z of [-.5, -.9, -1.55, -1.95]) add(S + '_door_handle', G, box(.05, .04, .3), 'steel', loc(at(-.05, 1.05, z + .1)))
    // corrugated wall
    const n = Math.round(s.cL / .28), pos: number[] = [], uv: number[] = [], prof: Point2[] = []
    for (let i = 0; i < n; i++) for (const [u, d] of [[0, 0], [.3, 0], [.5, -.04], [.8, -.04]]) prof.push([(i + u) / n, d])
    prof.push([1, 0])
    for (let i = 0; i < prof.length - 1; i++) {
      const [a, da] = prof[i], [b, db] = prof[i + 1], U = (v: number) => sx < 0 ? v : 1 - v
      for (let k = 0; k < 12; k++) for (const [u, w, d] of [[a, 0, da], [b, 0, db], [b, 1, db], [a, 0, da], [b, 1, db], [a, 1, da]]) { const v = (k + w) / 12; pos.push(u * s.cL, v * s.cH, d); uv.push(U(u), v) }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals()
    add(S + '_wall', G, g, 'container_wall', L, { surface: S })
    for (const [n, t] of [['front', .06], ['back', s.cL - .06]] as const) add(`${S}_post_${n}`, G, box(.12, s.postH, .12), 'wood_dark', loc(at(t, s.postH / 2, -.03)))
    for (const y of [.05, s.cH - .06]) add(S + '_rail', G, box(s.cL, .12, .1), 'wood', loc(at(s.cL / 2, y, .03)))

    const lit = (id: string, label: string, role: Role, pts: number[][], c: number, c2?: number, closed = false, group = G, corners = true) => line(`${side}_${id}`, `${label}, ${side}`, group, role, pts.map(p => P(p[0], p[1], p[2] ?? .12)), pts.map(p => F(p[0], p[1])), c, c2, closed, corners)
    lit('edge_top', 'Top edge', 'edge', [[.05, 2.5, .1], [6, 2.5, .1]], 0xffa030)
    lit('edge_bottom', 'Bottom edge', 'edge', [[.05, .07, .1], [6, .07, .1]], 0xffa030)
    const tri = (id: string, label: string, nest: number, c: number, half: number, y0: number, y1: number, col: number, col2?: number) => {
      const p = [[c, y1], [c - half, y0], [c + half, y0]]; lit(id, label, 'figure', p, col, col2, true).nest = nest
      const up = y1 > y0, k = (w: number, d: number) => { const e = up ? d : -d; return [[c, y1 + e * 2], [c - half - w, y0 - e], [c + half + w, y0 - e]] }
      const o = k(.1, .06), i = k(-.12, -.07), sh = new T.Shape(o.map(v => new T.Vector2(v[0] * kx, v[1] * ky))); sh.holes.push(new T.Path(i.map(v => new T.Vector2(v[0] * kx, v[1] * ky))))
      add(`${side}_${id}_frame`, G, new T.ExtrudeGeometry(sh, { depth: .09, bevelEnabled: false }), 'triangle_frame', L)
    }
    tri('triangle_large', 'Large triangle', 2, 2.8, 1.8, .24, 2.13, 0xff8a20, 0xffa040)
    tri('triangle_middle', 'Middle triangle', 1, 2.8, 1.13, .47, 1.64, 0xff4a70, 0xff6a50)
    tri('triangle_inner', 'Inner triangle', 0, 2.8, .56, .67, 1.24, 0xff30c0, 0xff50a0)
    tri('triangle_1', 'Small triangle up, front', 3, .63, .42, 1.54, 2.02, 0xe03cff)
    tri('triangle_2', 'Small triangle down, front', 3, .63, .42, 1.17, .69, 0xff6a5a)
    tri('triangle_3', 'Small triangle up, rear', 3, 5, .42, 1.48, 1.94, 0xe03cff)
    tri('triangle_4', 'Small triangle down, rear', 3, 5, .42, 1.14, .66, 0xff6a5a)
    for (let i = 0; i < 6; i++) { const t = .55 + i; point(`${side}_uplight_${i + 1}`, `Wall uplight ${i + 1}, ${side}`, 'Container lights', 'uplight', P(t, .12, .22), F(t, .12), i % 4 === 0 ? 0xc040ff : 0xff7a20, .05, LAMP) }

    for (const tree of ['front', 'rear']) for (const [id, pts, c2] of TREES[tree]) {
      const curve = new T.CatmullRomCurve3(pts.map(p => V(p[0], p[1] * TY, .16))).getSpacedPoints(pts.length * 6).map(p => [p.x, p.y, p.z])
      lit(`tree_${tree}_${id}`, `${tree === 'front' ? 'Front' : 'Rear'} tree ${id.replace('_', ' ')}`, 'tree', curve, 0xff8c1e, c2, false, 'Trees', false)
    }
    for (const t of [-.46, 6.22]) add(side + '_tree_foot', 'Trees', box(.62, .12, .5), 'wood_dark', loc(at(t * kx, .06, .16)))
    FLOWERS.forEach(([t, y, r, h], i) => { const p = P(t, y * TY, .24); flower(`${side}_flower_${i + 1}`, `Tree flower ${i + 1}, ${side}`, p, V(-sx * .75, -.1, 1).normalize(), r, h, F(t, y * TY)) })
  }

  // ---- Tent: a stretched roof over the main pyramid and the container posts, and a flap down behind the DJ ----
  const rim = [KL.back, KR.back, KR.front, tentFront(1), tentFront(-1), KL.front], roofPos: Vector3[] = [], N = 10, up = .12
  const xs = rim.map(p => p.x), zz = rim.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zz), z1 = Math.max(...zz)
  rim.forEach((b, i) => { // fan from the pyramid top, with the edges pulled in a little like stretched fabric
    const c = rim[(i + 1) % 6], mid = V((x0 + x1) / 2, s.postH, 0)
    const pt = (r: number, t: number) => { const e = c.clone().lerp(b, t).lerp(mid, .12 * Math.sin(Math.PI * t) * r); const p = apex.clone().lerp(e, r); p.y += up - .5 * r * (1 - r) - .15 * Math.sin(Math.PI * t) * r; return p }
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) {
      const A = pt(k / N, j / N), B = pt((k + 1) / N, j / N), C = pt((k + 1) / N, (j + 1) / N), D = pt(k / N, (j + 1) / N)
      for (const t of [[A, C, B], [A, D, C]]) if (t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).length() > 1e-6) roofPos.push(...t)
    }
  })
  const soft = (pos: Vector3[], uvOf: (p: Vector3) => number[]) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos.flatMap(p => [p.x, p.y, p.z]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(pos.flatMap(uvOf), 2)); g.computeVertexNormals(); return g }
  // Looking up from the crowd: the DJ end is the bottom of the texture.
  add('tent_roof', 'Tent', soft(roofPos, p => [(p.x - x0) / (x1 - x0), (p.z - z0) / (z1 - z0)]), 'tent', undefined, { surface: 'tent_roof', roof: true, walkable: true })
  const f0 = [V(KL.back.x, s.postH + up, -dz), V(KR.back.x, s.postH + up, -dz)], f1 = [V(-5.68 / 4.395 * s.gapB / 2, 0, -dz - 6), V(5.68 / 4.395 * s.gapB / 2, 0, -dz - 6)], flap: Vector3[] = [], uvs = new Map<Vector3, number[]>()
  for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
    const p = (u: number, v: number) => { const q = f1[0].clone().lerp(f1[1], u).lerp(f0[0].clone().lerp(f0[1], u), v); q.y -= .5 * v * (1 - v); uvs.set(q, [u, v]); return q }
    const A = p(i / 12, j / 8), B = p((i + 1) / 12, j / 8), C = p((i + 1) / 12, (j + 1) / 8), D = p(i / 12, (j + 1) / 8); flap.push(A, B, C, A, C, D)
  }
  add('tent_back', 'Tent', soft(flap, p => uvs.get(p)!), 'tent', undefined, { surface: 'tent_back', walkable: true })

  // ---- Clouds and stars, hung from the roof as in the picture ----
  const roofAt = (x: number, z: number) => { // straight-line roof height over a floor point
    for (let i = 0; i < 6; i++) {
      const b = rim[i], c = rim[(i + 1) % 6], d = (b.x - apex.x) * (c.z - apex.z) - (c.x - apex.x) * (b.z - apex.z)
      const u = ((x - apex.x) * (c.z - apex.z) - (c.x - apex.x) * (z - apex.z)) / d, v = ((b.x - apex.x) * (z - apex.z) - (x - apex.x) * (b.z - apex.z)) / d
      if (u >= -1e-6 && v >= -1e-6) return apex.y + u * (b.y - apex.y) + v * (c.y - apex.y) - .3 * Math.min(1, u + v)
    }
  }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const HANG: [string, number, number, number, number][] = [ // kind, x, z, drop below the roof, width
    ['cloud', 4, 4.7, .4, 1.05], ['star', 1.2, 5, .5, .3], ['cloud', .75, 6.9, .4, .6], ['cloud', 3.9, 2.4, .5, .8], ['star', 2.9, 2.9, .7, .3], ['cloud', 1.75, 2.2, .75, .75], ['cloud', 5.4, .3, .45, .75],
    ['star', 4.4, .4, .75, .3], ['cloud', 3.1, .1, .85, .7], ['cloud', 4.6, -1.9, .5, .7], ['star', 3.4, -2.3, .75, .28], ['cloud', 2.9, -3.6, .6, .65]]
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'left' : 'right'; let nc = 0, ns = 0
    for (const [kind, x, z, drop, w] of HANG) {
      const X = sx * x * s.gapF / 14.89, h = roofAt(X, z); if (h === undefined) continue
      const p = V(X, h - drop, z), cloud = kind === 'cloud', id = cloud ? `cloud_${side}_${++nc}` : `star_shape_${side}_${++ns}`
      const [g, m] = beam(p, V(X, h + .1, z), .008); add(id + '_string', 'Clouds', g, 'rope', m)
      if (cloud) {
        const puffs: BufferGeometry[] = [], balls: [number, number, number, number][] = []
        for (let i = 0; i < 44; i++) { // big puffs in the middle, small ones at the rim and on top
          const a = rnd() * 6.283, e = Math.sqrt(rnd()), up = rnd(), r = w * (.15 - .085 * e) * (.7 + rnd() * .6)
          balls.push([Math.cos(a) * e * w * .43, (1 - e * e) * w * .2 * up - w * .03 + (rnd() - .5) * w * .05, Math.sin(a) * e * w * .3, r])
        }
        for (const [x, y, z, r] of balls) puffs.push(new T.IcosahedronGeometry(r, 1).applyMatrix4(at(x, y, z)))
        add(id, 'Clouds', merge(puffs), 'cloud', at(p.x, p.y, p.z), { fixture: id, walkable: true, puffs: { centre: p, balls } })
        point(id, `Cloud ${side} ${nc}`, 'Clouds', 'cloud', p, [p.x, p.y + 1.2], 0xff9a3c, w / 2)
      } else {
        const g: number[] = [], r = w / 2 // folded five-point star
        const v = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.283 + 1.5708, k = i % 2 ? r * .4 : r; return [Math.cos(a) * k, Math.sin(a) * k, 0] })
        for (let i = 0; i < 10; i++) { const a = v[i], b = v[(i + 1) % 10]; for (const f of [[[0, 0, r * .35], a, b], [[0, 0, -r * .35], b, a]]) g.push(...f.flat()) }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(g, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.length / 3 * 2), 2)); geo.computeVertexNormals()
        const red = ns === 2; add(id, 'Stars', geo, red ? 'star_red' : 'star', at(p.x, p.y, p.z, 0, .15), { fixture: id })
        point(id, `Hanging star ${side} ${ns}`, 'Stars', 'ornament', p, [p.x, p.y + 1.2], red ? 0xff3344 : 0xffa020, r)
      }
    }
  }

  // Six disco balls over the DJ booth: x, y, z, radius. They hang from the tent and have no address of their own.
  [[-1.05, 3.0, .35, .22], [-1.7, 3.42, .05, .16], [-2.3, 2.8, .45, .18], [1.1, 3.3, .1, .17], [1.65, 2.82, .5, .23], [2.35, 3.38, .2, .15]].forEach(([x, y, z, r], i) => {
    kit.mirrorBall(`disco_ball_${i + 1}`, { group: 'Disco balls', centre: V(x, y, z), radius: r, spots: i === 0 || i === 4 }); const [g, m] = beam(V(x, y + r, z), V(x, Math.max(roofAt(x, z) ?? 0, y + r + .2) + .02, z), .01); add(`disco_ball_${i + 1}_string`, 'Disco balls', g, 'rope', m)
  })
  for (const [id, p] of hangs) { const h = roofAt(p.x, p.z) ?? p.y + .3, [g, m] = beam(p, V(p.x, Math.max(h + .1, p.y + .08), p.z), .01); add(id + '_string', 'Umbrellas', g, 'rope', m) }

  // ---- Floor ----
  add('floor', 'Floor', new T.PlaneGeometry(34, 34), 'floor', new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0, 2), { exportOnly: true, walkable: true })
  const rug = (n: string, w: number, d: number, z: number, y: number, x = 0, weave = 'rug') => { ([['rug_dark', 0], ['rug_cream', .12], ['rug_red', .3], ['rug_dark', .55], ['rug_cream', .62]] as const).forEach(([c, i], k) => rugLayer(`rug_${n}`, 'Floor', k, w - i * 2, d - i * 2, c, x, y + k * .004, z, weave)); fringe(`rug_${n}_fringe`, w, d, x, y, z) }
  rug('centre', 3.5, 1.9, 1.75, .02, 0, 'rug_light'); rug('left', 2.5, 1.8, 1.95, .012, -2.75, 'rug_light'); rug('right', 2.5, 1.8, 1.95, .012, 2.75, 'rug_light'); rug('front', 5.4, 3, 4.15, .034)
  for (const sx of [-1, 1]) { // cushions beside the dance floor
    [[4.5, 5.9, .4], [5.2, 5.2, .36], [3.9, 6.6, .34]].forEach(([x, z, r], i) => add(i === 1 ? 'pouf_b' : 'pouf', 'Lounge', pouf(r), i === 1 ? 'pouf_b' : 'pouf', at(sx * x, r * .44, z, i)))
    const M = at(sx * 6.1, 0, 4.4, -sx * .5), on = (m: Matrix4) => M.clone().multiply(m)
    add('bench', 'Couches', box(1.7, .07, .75), 'wood', on(at(0, .26, 0))); for (const x of [-.75, .75]) for (const z of [-.3, .3]) add('bench_leg', 'Couches', box(.08, .24, .08), 'wood', on(at(x, .12, z)))
    for (const x of [-.42, .42]) add('bench_seat', 'Couches', pillow(.84, .74, .24).rotateX(Math.PI / 2), 'pillow_c', on(at(x, .4, 0)));
    ([[-.55, 'pillow_a', .2], [-.05, 'pillow_b', -.2], [.5, 'pillow_d', .12]] as const).forEach(([x, c, t]) => add('bench_pillow', 'Couches', pillow(.44, .42, .18), c, on(at(x, .66, -.22).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(-.35, 0, t))))))
  }

  // ---- Lights that the picture suggests and our notes do not have. They come last, so that only the laser moves to another address. ----
  const lamp = (id: string, label: string, x: number, y: number, z: number, strength: number, flat: Point2) => point(id, label, 'Uplights', 'uplight', V(x, y, z), flat, 0xff9a30, .05, { ...LAMP, strength, note: 'single RGB light, suggested by the picture' });
  [-2.6, -.9, .9, 2.6].forEach((x, i) => { lamp(`back_glow_${i + 1}`, `Glow behind the DJ ${i + 1}`, x, .15, -dz - 4.2, 16, [x * .5, 1.6]) });
  [-1, 0, 1].forEach((k, i) => { lamp(`booth_light_${i + 1}`, `Light on the booth ${i + 1}`, k * s.bW / 3, .07, bz + .24, 1.6, [k * s.bW / 3, -.2]) })

  // ---- Blocks that shade the sky and stop laser beams ----
  for (const [side, m] of [['left', wall], ['right', mirror.clone().multiply(wall)]] as const) kit.block([0, s.cL], [0, s.cH], [-2.44, -.05], m, 'Container ' + side)
  kit.block([-s.bW / 2, s.bW / 2], [0, s.bH], [bz - bd, bz - .02])
  for (const k of [-1, 1]) kit.block([k * spx - .43, k * spx + .43], [0, 1.8], [-1.15, -.36])
  kit.block([-4.885, 4.885], [s.deckH - .08, s.deckH], [bz + s.deckZ, bz + s.deckZ + 3.09])
  return {
    focus: apex,
    shades: [...rim.map((p, i) => [apex, p, rim[(i + 1) % 6]]), [f0[0], f0[1], f1[1]], [f0[0], f1[1], f1[0]]],
    plan: { apex, rim, flap: [...f0, ...f1], dz, th, bz, bd, az, sx0, sz, sB, spx, sunY, zs, hw: 4.885, deck0: bz + s.deckZ, deck1: bz + s.deckZ + 3.09, stack: 2.65 },
  }
}

const VIEWS: Record<string, View> = {
  Crowd: { at: [0, 1.6, 8.2], look: [0, 2.35, -2], fov: 58 },
  Streets: { at: [-330, 1500, -1500], look: [-330, 0, -470], fov: 44, aerial: true },
  Logo: { at: [1.1, 2.1, 3.2], look: [0, 3.95, -1.3], fov: 42 },
  'Under the star': { at: [2.2, 1.5, 7], look: [-.6, 3.1, -2], fov: 62 },
  Flowers: { at: [-6.3, 1.75, 5], look: [-6.95, 2.35, .6], fov: 46 },
  'Left container': { at: [-1.4, 1.7, 2.6], look: [-6.1, 1.8, -2.6], fov: 62 },
  'Right container': { at: [1.4, 1.7, 2.6], look: [6.1, 1.8, -2.6], fov: 62 },
  'DJ view': { at: [0, 1.85, -.38], look: [0, 1.9, 6], fov: 74 },
  Lounge: { at: [.7, 1.75, 9.6], look: [-3.3, 1.0, 8.3], fov: 62 },
  'Through the front': { at: [0, 1.8, 15.6], look: [0, 2.3, 0], fov: 50 },
  Sunrise: { at: [-1.95, 1.7, .9], look: [-.25, 2.35, 8.8], fov: 56 },
  'Runners\' mountain': { at: [-10, 1.7, 9], look: [-18.4, 3, 14.4], fov: 62 },
  'Open plain': { at: [5.4, 1.7, 12.6], look: [9.6, 3.1, 24], fov: 56 },
  'Night sky': { at: [13, 1.3, 21], look: [-2, 14.5, 0], fov: 78, hour: 28 },
  Sunset: { at: [9, 1.7, 19], look: [10.4, 3.2, 0], fov: 52 },
  Outside: { at: [9.5, 2.2, 15.5], look: [-.4, 2.4, .5], fov: 46 },
  'From above': { at: [0, 26, 15], look: [0, 0, 1.6], fov: 42, hide: ['Tent'], pullBack: 1.35 },
  'Burning sky': { at: [0, 1.7, 40], look: [0, 13, 0], fov: 64 }, // these two show what extras/fire.ts adds
  'Burning heart': { at: [HEART.at[0], 17, HEART.at[1] + 33], look: [HEART.at[0], 19.6, HEART.at[1]], fov: 85, home: [HEART.at[0], 0, HEART.at[1]] },
}

/** Those that make sense at night and show the whole stage. The Unreal app has the others behind its button More views. */
export const VIEW_KEYS = ['Crowd', 'Under the star', 'Logo', 'DJ view', 'Flowers', 'Left container', 'Right container', 'Through the front', 'Outside']

// Where people dance and stand together, and where they do not go
const crowd = ({ laser }: Stage) => {
  const booth = laser!.z, deck = 7.2, front = booth + 2.7
  const sight = (x: number) => Math.abs(x) > .42 // just wide enough to see the DJ from the back, not an aisle
  return {
    areas: [
      { count: 44, gap: .6, kind: 'floor' as const, x: [-3.8, 3.8] as Point2, z: [front, 5.6] as Point2, ok: sight, onRoute: true }, // the carpets
      { count: 40, gap: .56, kind: 'floor' as const, x: [-4.6, 4.6] as Point2, z: [front, deck - .4] as Point2, ok: sight },
      { count: 16, gap: .75, kind: 'floor' as const, x: [-9, 9] as Point2, z: [booth + 3.4, deck] as Point2, ok: (x: number) => Math.abs(x) > 4.4 },
      { count: 22, gap: .8, kind: 'far' as const, x: [-8.5, 8.5] as Point2, z: [11.8, 18.5] as Point2 },
    ],
    chat: { count: 12, x: [-15, 15] as Point2, z: [-1, 23] as Point2, ok: (x: number, z: number) => !(Math.abs(x) < 6.5 && z < 12) },
    staffOnly: { x: [-2.4, 2.4] as Point2, z: [booth - 3, booth + 1] as Point2 }, // the DJ's own space
    focus: [0, -2] as Point2, // towards the booth
    keepClear: [[0, 8.2], [2.2, 7], [9.5, 15.5], [9, 19], [13, 21], [0, 15.6], [5.4, 12.6], [-10, 9], [-6.3, 5]] as Point2[], // the cameras of the views, but not those over the carpets: people dance there, and step aside
  }
}

export type WhyNotPlan = Record<string, any>
export default defineStage<WhyNotPlan>({
  id: 'why-not', title: 'Why Not', marker: 'Our stage', sizes: SIZES, zones: ZONES, paint: PAINT, pixelsPerMetre: s => s.ppm,
  build, views: VIEWS, viewKeys: VIEW_KEYS, laser: true, crowd, show, drawing,
  words: { spirals: 'Flowers', poles: 'Pyramids', both: 'Flowers and pyramids', sign: 'Why Not sign', signParts: ['Inner logo', 'Outer edge'] },
  partGroups: {
    Stage: ['Main pyramid', 'Booth', 'Speakers', 'Front stage', 'Why Not sign', 'Laser'],
    Overhead: ['Tent', 'Clouds', 'Stars', 'Star garland', 'Disco balls', 'Umbrellas'],
    'Round the stage': ['Container left', 'Container right', 'Container lights', 'Uplights', 'Trees', 'Flowers'],
    'On the ground': ['Crowd', 'Lounge', 'Couches', 'Candles', 'Floor'],
  },
  atlas: {
    tent_roof: { at: [.01, .51, .48, .48], color: '#7a2a9a' }, tent_back: { at: [.51, .51, .48, .30], color: '#b0452a' },
    container_left: { at: [.01, .27, .48, .22], color: '#c8324a' }, container_right: { at: [.51, .27, .48, .22], color: '#c8324a' },
    booth_front: { at: [.01, .05, .48, .20], color: '#c87a2a' },
  },
  storage: { sizes: 'stage-sizes-1', fixes: 'stage-plan-fixes-1' }, // names from before there were several stages, so that saved changes stay
})
