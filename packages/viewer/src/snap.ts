// The sums behind measuring by hand in the drawing: which point is meant when someone points near it.
import { Vector3 } from 'three'
import type { Sight } from './sight.ts'

const STEPS = [.05, .1, .25, .5, 1, 5]
const UP = new Vector3(0, 1, 0)

/** Distance between grid points, in metres, at k screen pixels a metre: as fine as still can be hit. */
export const gridStep = (k: number) => STEPS.find(s => s * k >= 16) ?? 5

/** The two directions of the grid on a face with this normal. On the ground they are x and z, on a wall sideways and up. */
export function faceAxes(normal: Vector3): [Vector3, Vector3] {
  if (Math.abs(normal.y) > .999) return [new Vector3(1, 0, 0), new Vector3(0, 0, 1)]
  const across = UP.clone().cross(normal).normalize()
  return [across, normal.clone().cross(across).normalize()]
}

/** The nearest grid point. What lies across the two directions, such as the height of the ground, stays. */
export function onGrid(p: Vector3, [a, b]: Vector3[], step: number) {
  const move = (d: Vector3) => Math.round(p.dot(d) / step) * step - p.dot(d)
  return p.clone().addScaledVector(a, move(a)).addScaledVector(b, move(b))
}

/** Keeps a line along one of two directions: the one it already follows more. */
export function straight(from: Vector3, to: Vector3, [a, b]: Vector3[]) {
  const d = to.clone().sub(from), x = d.dot(a), y = d.dot(b)
  return Math.abs(x) >= Math.abs(y) ? from.clone().addScaledVector(a, x) : from.clone().addScaledVector(b, y)
}

/** How high above y = 0 the pointer is on the upright line through foot. y: its place on the screen. Nothing when looking almost straight down. */
export function heightAt(foot: Vector3, y: number, L: Sight) {
  const v = (L.middle[1] - y) / L.k, above = foot.dot(L.U) - L.eye.dot(L.U), up = L.U.y // v: so many metres above the middle, in perspective for a metre in front of the eye
  if (up < .2) return null; if (!L.deep) return Math.max(0, foot.y + (v - above) / up)
  const gain = up - v * L.F.y; return gain < .1 ? null : Math.max(0, foot.y + (v * L.depth(foot) - above) / gain) // going up also comes nearer, or goes away
}
