// Plants in the courtyard: the bougainvillea that climbs up between the house and the tower, and the green at the foot of the walls.
import { at, curve, fern, leaves, limb, random, V } from '@stage/core'
import type { Kit, Vec } from '@stage/core'

export function garden({ prop }: Kit, bowls: Vec[]) {
  const r = random(17), group = 'Bougainvillea'
  const stems: Vec[][] = [[V(-5.1, 0, -2.7), V(-5.2, 1.6, -2.7), V(-5, 3.3, -2.8), V(-4.8, 4.7, -2.9)], [V(-5.1, 0, -2.7), V(-4.6, 1.4, -2.65), V(-4, 2.4, -2.8), V(-3.1, 3.1, -2.9)], [V(-2.5, 0, -2.75), V(-2.4, 1.3, -2.7), V(-2.2, 2.4, -2.7), V(-1.8, 3.1, -2.9)], [V(-2.5, 0, -2.75), V(-3, 1.1, -2.7), V(-3.4, 1.9, -2.75)]]
  stems.forEach((s, i) => prop('bougainvillea_stem_' + i, { group, material: 'bark', shape: limb(curve(s, 12), Array.from({ length: 13 }, (_, k) => .05 - .0032 * k), 6) }))
  for (const [i, s] of stems.entries()) for (const [k, p] of curve(s, 11).entries()) { if (k < 2) continue; const wide = .46 + .3 * Math.sin(k / 11 * Math.PI); prop('bougainvillea', { group, material: 'petals', shape: leaves(wide, 120, .17, r), at: at(p.x + (r() - .5) * .3, p.y, p.z + .05 + r() * .22, i + k), thin: true, flatLight: true, walkable: true }) }
  const bed = (x0: number, z0: number, x1: number, z1: number, n: number) => { for (let i = 0; i < n; i++) { const k = (i + r()) / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k + (r() - .5) * .35; if (i % 3 === 2) prop('shrub', { group: 'Plants', material: 'leaf', shape: leaves(.38 + .16 * r(), 70, .16, r), at: at(x, .34, z), thin: true, flatLight: true }); else prop('fern', { group: 'Plants', material: 'leaf', shape: fern(.55 + .5 * r(), 12, r), at: at(x, 0, z), thin: true, flatLight: true }) } }
  bed(-10, -1.7, -5.6, -1.7, 12); bed(-5.2, -2.3, -2.2, -2.3, 13); bed(-1.8, -3.2, -1.8, -6.4, 9); bed(-1.4, -6.6, .6, -6.6, 8)
  for (const { x, y, z } of bowls) for (let i = 0; i < 3; i++) prop('bowl_flowers', { group: 'Plants', material: i ? 'petals' : 'leaf', shape: leaves(.4, 60, .11, r), at: at(x, y + .51 + .06 * i, z, i), thin: true, flatLight: true })
}
