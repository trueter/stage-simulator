import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { faceAxes, gridStep, heightAt, onGrid, straight } from '../src/snap.ts'
import { facing, Sight, standing } from '../src/sight.ts'

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), near = (a: Vector3, b: Vector3) => assert.ok(a.distanceTo(b) < 1e-9, `${a.toArray()} is not ${b.toArray()}`)

test('the grid gets finer while zooming in, and its points stay far enough apart to hit', () => {
  assert.equal(gridStep(20), 1); assert.equal(gridStep(40), .5); assert.equal(gridStep(200), .1); assert.equal(gridStep(1), 5)
})
test('a grid point on the ground keeps the height', () => near(onGrid(V(1.1, .3, -2.4), faceAxes(V(0, 1, 0)), .5), V(1, .3, -2.5)))
test('a grid point on a slanted wall stays on the wall, at a round height', () => {
  const n = V(3, 0, 4).normalize(), p = V(4, 1.13, -3).addScaledVector(n, 2), q = onGrid(p, faceAxes(n), .25)
  assert.ok(Math.abs(q.dot(n) - 2) < 1e-9); assert.ok(Math.abs(q.y - 1.25) < 1e-9)
})
test('a straight line follows the direction it is closest to', () => {
  const axes = [V(1, 0, 0), V(0, 1, 0)]
  near(straight(V(1, 1, 0), V(4, 2, 0), axes), V(4, 1, 0)); near(straight(V(1, 1, 0), V(2, -5, 0), axes), V(1, -5, 0))
})
test('the height above a spot follows the pointer, not below the ground and not from straight above', () => {
  const foot = V(2, 0, 3), zero = V(0, 0, 0), flat = (el: number) => { const [R, U, F] = facing(0, el); return new Sight({ at: '3d', deep: false, R, U, F, eye: zero, middle: [300, 200], k: 40, W: 600, H: 400 }) }, y = (h: number, L: Sight) => L.toScreen(V(2, h, 3))[1]
  const L = flat(.5); assert.ok(Math.abs(heightAt(foot, y(1.7, L), L)! - 1.7) < 1e-9)
  assert.equal(heightAt(foot, y(-1, L), L), 0); assert.equal(heightAt(foot, 0, flat(1.54)), null)
  const deep = standing({ at: V(-1, 2, 12), target: V(0, 2.5, 0), fov: 50, high: false, home: { x: 0, z: 0 } }, { left: 0, top: 0, right: 600, bottom: 400 }).sight(600, 400); assert.ok(Math.abs(heightAt(foot, y(1.7, deep), deep)! - 1.7) < 1e-9)
})
