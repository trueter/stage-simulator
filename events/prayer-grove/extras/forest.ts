// The wood round the grove. It belongs to the page only: it is not part of the plan or of the exported files.
import * as T from 'three';
import type { MakeExtra } from '@stage/viewer';
import { leaves, limb, random } from '../stages/prayer-tree/shapes.ts';
import { V } from '@stage/core';

const TREES = 110, TUFTS = 8, LIT = [0x9a30ff, 0x18c0b0, 0xff8a22, 0xff3ab0, 0x2a5aff];

export const forest: MakeExtra = scene => {
  const r = random(93), group = new T.Group(), m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), c = new T.Color();
  const trunk = limb([V(0, 0, 0), V(0, .3, 0), V(.1, 3, .05), V(-.05, 7, .1), V(.1, 11, 0)], [.42, .3, .25, .2, .08], 8), tuft = leaves(1.75, 46, .55, r);
  const trunks = new T.InstancedMesh(trunk, new T.MeshStandardMaterial({ color: 0x5a4434, roughness: 1 }), TREES), crowns = new T.InstancedMesh(tuft, new T.MeshStandardMaterial({ color: 0x5f7034, roughness: 1, side: T.DoubleSide }), TREES * TUFTS);
  // light at the foot of some trunks: a shell that fades upwards
  const shell = trunk.clone(), p = shell.attributes.position, fade: number[] = []; for (let i = 0; i < p.count; i++) { const k = Math.exp(-p.getY(i) / 1.9); fade.push(k, k, k); p.setX(i, p.getX(i) * 1.03); p.setZ(i, p.getZ(i) * 1.03); } shell.setAttribute('color', new T.Float32BufferAttribute(fade, 3));
  const glow = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), shells = new T.InstancedMesh(shell, glow, TREES);
  for (let i = 0, t = 0; i < TREES && t < 5000; t++) {
    const a = r() * 2 * Math.PI, d = 21 + 42 * r() ** 1.2, x = Math.cos(a) * d + 1, z = Math.sin(a) * d + 1, k = .75 + .55 * r(); if (Math.hypot(x + 7.5, z - 16.5) < 4 || Math.hypot(x - 2.4, z - 20) < 7) continue; // a tree of the grove, and the view from above
    q.setFromAxisAngle(up, r() * 6); trunks.setMatrixAt(i, m.compose(V(x, 0, z), q, V(k, k, k))); shells.setMatrixAt(i, m); shells.setColorAt(i, c.set(LIT[i % LIT.length]).multiplyScalar(i % 2 ? .5 : 0));
    for (let j = 0; j < TUFTS; j++) { const b = r() * 6.28, e = 2.6 * r() ** .5; crowns.setMatrixAt(j * TREES + i /* so that fewer of them leave every tree a thinner crown */, m.compose(V(x + Math.cos(b) * e * k, (5.2 + 6 * r()) * k, z + Math.sin(b) * e * k), q.setFromAxisAngle(up, b), V(k, k, k))); }
    i++;
  }
  group.add(trunks, crowns, shells); for (const o of group.children) o.frustumCulled = false; scene.add(group);
  return ({ scene: page }) => ({ quality({ scenery }) { crowns.count = TREES * Math.max(3, Math.round(TUFTS * scenery)); }, update() { group.visible = !page.high; glow.opacity = page.night; shells.visible = page.night > .02; } });
};
