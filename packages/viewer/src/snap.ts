// The sums behind measuring by hand in the drawing: which point is meant when someone points near it.
import { Vector3 } from 'three';

const STEPS = [.05, .1, .25, .5, 1, 5];
const UP = new Vector3(0, 1, 0);

/** Distance between grid points, in metres, at k screen pixels a metre: as fine as still can be hit. */
export const gridStep = (k: number) => STEPS.find(s => s * k >= 16) ?? 5;

/** The two directions of the grid on a face with this normal. On the ground they are x and z, on a wall sideways and up. */
export function faceAxes(normal: Vector3): [Vector3, Vector3] {
  if (Math.abs(normal.y) > .999) return [new Vector3(1, 0, 0), new Vector3(0, 0, 1)];
  const across = UP.clone().cross(normal).normalize();
  return [across, normal.clone().cross(across).normalize()];
}

/** The nearest grid point. What lies across the two directions, such as the height of the ground, stays. */
export function onGrid(p: Vector3, [a, b]: Vector3[], step: number) {
  const move = (d: Vector3) => Math.round(p.dot(d) / step) * step - p.dot(d);
  return p.clone().addScaledVector(a, move(a)).addScaledVector(b, move(b));
}

/** Keeps a line along one of two directions: the one it already follows more. */
export function straight(from: Vector3, to: Vector3, [a, b]: Vector3[]) {
  const d = to.clone().sub(from), x = d.dot(a), y = d.dot(b);
  return Math.abs(x) >= Math.abs(y) ? from.clone().addScaledVector(a, x) : from.clone().addScaledVector(b, y);
}

/** How high above y = 0 the pointer is on the upright line through foot. v: the pointer's place along the screen's up direction. Nothing when looking almost straight down. */
export const heightAt = (foot: Vector3, v: number, up: Vector3) => up.y < .2 ? null : Math.max(0, foot.y + (v - foot.dot(up)) / up.y);
