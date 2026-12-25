import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { faceAxes, gridStep, heightAt, onGrid, straight } from '../src/snap.ts';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), near = (a: Vector3, b: Vector3) => assert.ok(a.distanceTo(b) < 1e-9, `${a.toArray()} is not ${b.toArray()}`);

test('the grid gets finer while zooming in, and its points stay far enough apart to hit', () => {
  assert.equal(gridStep(20), 1); assert.equal(gridStep(40), .5); assert.equal(gridStep(200), .1); assert.equal(gridStep(1), 5);
});
test('a grid point on the ground keeps the height', () => near(onGrid(V(1.1, .3, -2.4), faceAxes(V(0, 1, 0)), .5), V(1, .3, -2.5)));
test('a grid point on a slanted wall stays on the wall, at a round height', () => {
  const n = V(3, 0, 4).normalize(), p = V(4, 1.13, -3).addScaledVector(n, 2), q = onGrid(p, faceAxes(n), .25);
  assert.ok(Math.abs(q.dot(n) - 2) < 1e-9); assert.ok(Math.abs(q.y - 1.25) < 1e-9);
});
test('a straight line follows the direction it is closest to', () => {
  const axes = [V(1, 0, 0), V(0, 1, 0)];
  near(straight(V(1, 1, 0), V(4, 2, 0), axes), V(4, 1, 0)); near(straight(V(1, 1, 0), V(2, -5, 0), axes), V(1, -5, 0));
});
test('the height above a spot follows the pointer, not below the ground and not from straight above', () => {
  const up = V(0, Math.cos(.5), -Math.sin(.5)), foot = V(2, 0, 3);
  assert.ok(Math.abs(heightAt(foot, V(2, 1.7, 3).dot(up), up)! - 1.7) < 1e-9);
  assert.equal(heightAt(foot, V(2, -1, 3).dot(up), up), 0); assert.equal(heightAt(foot, 0, V(0, .05, -1)), null);
});
