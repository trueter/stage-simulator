// Shapes that the parts of the grove share: people who sit, and cushions. Grown wood, leaves and lanterns come from @stage/core.
import { at, limb, merge, V } from '@stage/core'
import type { Kit, Place, Vec } from '@stage/core'
import * as T from 'three'

export { curve, fern, inside, lantern, leaves, limb, random, sheet } from '@stage/core'
export type { Place, Vec } from '@stage/core'

/** A round floor cushion with a dimple. */
export function cushion({ prop }: Kit, x: number, z: number, d: number, material: string, y = 0) {
  const r = d / 2, h = d * .22, shape = new T.LatheGeometry([[.001, .72], [.12, .74], [.4, 1], [.72, .97], [.94, .72], [1, .45], [.92, .16], [.7, 0]].map(([a, b]) => new T.Vector2(a * r, b * h)).reverse(), 26)
  prop('cushion', { group: 'Cushions and carpets', material, shape, at: at(x, y, z, x * 7) })
}

export interface Clothes { top: string; legs: string; hair: string; long?: boolean }
/** Somebody who sits cross-legged and faces z before the turn. lean: how far they bend over what they write. */
export function sitting({ prop }: Kit, name: string, group: string, p: Place, { top, legs, hair, long }: Clothes, lean = .3, y = .06) {
  const rod = (a: Vec, b: Vec, r0: number, r1 = r0, sides = 9) => { const ends = [a.clone().lerp(b, -.04), a, a.clone().lerp(b, .5), b, b.clone().lerp(a, -.04)]; return limb(ends, [r0 * .5, r0, (r0 + r1) / 2 * 1.06, r1, r1 * .5], sides) }, ball = (c: Vec, r: number, sx = 1, sy = 1, sz = 1) => new T.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(c.x, c.y, c.z)
  const hip = V(0, y + .12, 0), chest = V(0, y + .47, lean * .5), neck = V(0, y + .6, lean * .66), head = V(0, y + .74, lean * 1.05), part = (what: string, material: string, ...shapes: T.BufferGeometry[]) => prop(name + '_' + what, { group, material, shape: merge(shapes), at: p(0, 0, 0) })
  const both = (f: (s: number) => T.BufferGeometry[]) => [-1, 1].flatMap(f), shoulder = (s: number) => V(s * .19, y + .55, lean * .55), elbow = (s: number) => V(s * .27, y + .3, lean * .55 + .1), hand = (s: number) => V(s * .08, y + .22, lean * .5 + .3), knee = (s: number) => V(s * .36, y + .12, .27)
  part('body', top, limb([hip.clone().add(V(0, -.06, 0)), hip, hip.clone().lerp(chest, .5), chest, neck.clone().add(V(0, -.05, 0)), neck], [.1, .165, .14, .165, .1, .05], 14), ball(neck, .054), ...both(s => [ball(shoulder(s), .06), rod(shoulder(s), shoulder(s).lerp(elbow(s), .6), .06, .054)]))
  part('skin', 'skin', rod(neck.clone().add(V(0, -.04, 0)), head, .05, .045), ball(head, .098, .88, 1.16, 1), ...both(s => [rod(shoulder(s), elbow(s), .047, .038), rod(elbow(s), hand(s), .037, .026), ball(hand(s), .038), ball(V(-s * .17, y, .38), .05, 1.5, .7, .9)]))
  part('legs', legs, ball(hip, .17, 1.15, .75, 1), ...both(s => [rod(V(s * .1, y + .1, .02), knee(s), .09, .07), rod(knee(s), V(-s * .1, y + .03, .4), .066, .045)]))
  part('hair', hair, ball(head.clone().add(V(0, .03, -.022)), .106, .92, 1.08, .98), ...(long ? [limb([head.clone().add(V(0, .04, -.06)), neck.clone().add(V(0, .02, -.11)), chest.clone().add(V(0, .02, -.17)), chest.clone().add(V(0, -.2, -.17))], [.08, .1, .12, .04], 10)] : [ball(head.clone().add(V(0, .14, -.05)), .045)]))
}
