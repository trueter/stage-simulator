// The percussion in the middle: six drums that drive the light, with a tablet between them.
import { box, merge, V } from '@stage/core';
import type { Kit } from '@stage/core';
import * as T from 'three';
import { inside, limb } from './shapes.ts';
import { rgb } from './trees.ts';

export interface Pad { name: string; centre: T.Vector3; r: number; color: number[] }
const GROUP = 'Drums';
// across, height, towards the audience, radius, lean sideways, colour
const DRUMS: [number, number, number, number, number, number][] = [[-.72, .8, 0, .23, -.2, 0x9a4aff], [-.38, .84, -.2, .13, -.08, 0xb060ff], [-.25, .55, .3, .22, -.05, 0x7a4aff], [.35, .55, .3, .22, .05, 0x4a6aff], [.42, .84, -.2, .13, .08, 0xff8a4a], [.76, .8, 0, .22, .2, 0xff6a2a]];

export function drums({ prop, line }: Kit, x: number, z: number): Pad[] {
  const p = inside(x, z), metal: T.BufferGeometry[] = [], rod = (a: T.Vector3, b: T.Vector3, r: number) => limb([a, b], [r, r], 6);
  const pads = DRUMS.map(([dx, h, dz, r, lean, color], i) => {
    const m = p(dx, h, dz).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(.3, 0, -lean))), id = `drum_${i + 1}`, name = `Drum ${i + 1}`, ring = Array.from({ length: 28 }, (_, k) => V(Math.sin(k / 28 * 2 * Math.PI) * r, .012, Math.cos(k / 28 * 2 * Math.PI) * r).applyMatrix4(m));
    prop(id, { group: GROUP, material: 'gear', shape: merge([new T.CylinderGeometry(r, r * .92, r * .55, 28).translate(0, -r * .28 - .012, 0), new T.TorusGeometry(r, .012, 6, 28).rotateX(Math.PI / 2)]), at: m });
    line(id + '_rim', { label: `${name}, rim`, group: GROUP, role: 'drum', zone: 'drums', color, closed: true, path: ring, data: { pad: i, color: rgb(color) }, tube: { radius: .011 } });
    prop(id + '_head', { group: GROUP, material: 'drum_head', shape: new T.CircleGeometry(r * .95, 28).rotateX(-Math.PI / 2), at: m, fixture: id + '_rim' });
    metal.push(rod(V(dx, h - r * .5, dz - .03), V(dx, .28, dz - .05), .016)); for (let k = 0; k < 3; k++) { const a = k * 2.094 + i; metal.push(rod(V(dx, .3, dz - .05), V(dx + Math.sin(a) * .24, .01, dz - .05 + Math.cos(a) * .24), .011)); }
    return { name, centre: V(0, 0, 0).applyMatrix4(m), r, color: rgb(color) };
  });
  metal.push(rod(V(.05, .76, 0), V(.05, .02, 0), .018), box(.4, .03, .3).translate(.05, .02, 0)); prop('drum_stands', { group: GROUP, material: 'gear', shape: merge(metal), at: p(0, 0, 0) });
  prop('tablet', { group: GROUP, material: 'gear', shape: box(.36, .02, .24).rotateX(.9), at: p(.05, .84, .02) }); prop('tablet_screen', { group: GROUP, material: 'screen', shape: new T.PlaneGeometry(.33, .21).rotateX(-Math.PI / 2 + .9).translate(0, .0065, .0085), at: p(.05, .84, .02) });
  return pads;
}
