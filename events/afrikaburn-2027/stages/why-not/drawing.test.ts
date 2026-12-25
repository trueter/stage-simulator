import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { buildStage, drawnParts } from '@stage/core';
import definition from './stage.ts';

const corners = (geo: BufferGeometry) => { const p = geo.attributes.position, all = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i)); return all.filter((v, i) => all.findIndex(w => w.distanceTo(v) < .001) === i); };

test('the drawing has the containers where the stage has them', () => {
  const stage = buildStage(definition), boxes = drawnParts(definition, stage, stage.sizes).solids.filter(s => s.tone === 'box');
  assert.equal(boxes.length, 2);
  for (const { geo, side } of boxes) {
    const body = corners(stage.meshes.find(m => m.name === `container_${side < 0 ? 'left' : 'right'}_body`)!.geo), drawn = corners(geo); assert.equal(body.length, 8); assert.equal(drawn.length, 8);
    // the body lies 6 cm behind the wall with the lights, which the drawing counts as part of the container
    for (const c of drawn) { const far = Math.min(...body.map(b => b.distanceTo(c))); assert.ok(far < .1, `a corner is ${far.toFixed(2)} m off`); }
  }
});
