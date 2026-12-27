// The garden round the finca: trees behind the walls and hedges on the hill. It belongs to the page only: it is not part of the plan or of the exported files.
// Photos show trees and bushes all round, but not where each one stands, so these places are made up.
import { leaves, limb, random, V } from '@stage/core'
import type { MakeExtra } from '@stage/viewer'
import * as T from 'three'

const TREES = 120, TUFTS = 7, BUSHES = 260
/** Inside the walls, with some room for the views from outside. */
const free = (x: number, z: number) => x > -16 && x < 13 && z > -10 && z < 22

export const trees: MakeExtra = scene => {
  const r = random(71), group = new T.Group(), m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), c = new T.Color()
  const green = () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: T.DoubleSide }), trunk = limb([V(0, 0, 0), V(.08, 1.4, .05), V(-.05, 3.2, .1), V(.06, 5, 0)], [.2, .15, .12, .05], 7), tuft = leaves(1.25, 60, .5, r), bush = leaves(.75, 44, .3, r).translate(0, .4, 0)
  const trunks = new T.InstancedMesh(trunk, new T.MeshStandardMaterial({ color: 0x54443a, roughness: 1 }), TREES), crowns = new T.InstancedMesh(tuft, green(), TREES * TUFTS), bushes = new T.InstancedMesh(bush, green(), BUSHES)
  const place = (near: number, far: number) => { for (;;) { const a = r() * 2 * Math.PI, d = near + (far - near) * r() ** 1.4, x = Math.cos(a) * d - 1, z = Math.sin(a) * d + 3; if (!free(x, z)) return [x, z] } }
  for (let i = 0; i < TREES; i++) {
    const [x, z] = place(14, 70), k = .75 + .7 * r(); trunks.setMatrixAt(i, m.compose(V(x, 0, z), q.setFromAxisAngle(up, r() * 6), V(k, k, k))); c.setRGB(.1 + .06 * r(), .15 + .07 * r(), .045 + .03 * r())
    for (let j = 0; j < TUFTS; j++) { const b = r() * 6.28, e = 1.7 * r() ** .5, n = j * TREES + i /* so that fewer of them leave every tree a thinner crown */; crowns.setMatrixAt(n, m.compose(V(x + Math.cos(b) * e * k, (3.2 + 2.9 * r()) * k, z + Math.sin(b) * e * k), q.setFromAxisAngle(up, b), V(k, k, k))); crowns.setColorAt(n, c) }
  }
  for (let i = 0; i < BUSHES; i++) { const [x, z] = place(11, 48), k = .7 + 1.1 * r(); bushes.setMatrixAt(i, m.compose(V(x, 0, z), q.setFromAxisAngle(up, r() * 6), V(k, k * (.8 + .5 * r()), k))); bushes.setColorAt(i, c.setRGB(.1 + .08 * r(), .15 + .07 * r(), .045 + .03 * r())) }
  group.add(trunks, crowns, bushes); for (const o of group.children) o.frustumCulled = false; scene.add(group)
  return ({ scene: page }) => ({ quality({ scenery }) { crowns.count = TREES * Math.max(3, Math.round(TUFTS * scenery)); bushes.count = Math.round(BUSHES * Math.max(.4, scenery)) }, update() { group.visible = !page.high } })
}
