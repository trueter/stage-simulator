// Shapes that the parts of the grove share: grown wood, leaves, plants, people who sit, lanterns and cushions.
import { at, box, merge, V } from '@stage/core';
import type { Kit } from '@stage/core';
import * as T from 'three';

export type Vec = T.Vector3;
/** Random numbers that are the same on every visit. */
export const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A round limb along a path, with a radius for every point. swell: thicker or thinner by height and angle, such as roots. */
export function limb(path: Vec[], radii: number[], sides = 7, swell: (y: number, angle: number) => number = () => 1) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], up = V(0, 1, 0), side = V(1, 0, 0); let way = 0;
  path.forEach((p, i) => {
    const dir = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize(); if (i) way += p.distanceTo(path[i - 1]);
    side.addScaledVector(dir, -side.dot(dir)); if (side.lengthSq() < 1e-4) side.copy(up).cross(dir); side.normalize(); const other = dir.clone().cross(side);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * 2 * Math.PI, r = radii[i] * swell(p.y, a), v = p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r);
      pos.push(v.x, v.y, v.z); uv.push(k / sides * Math.max(1, Math.round(radii[0] * 5)), way * .8);
      if (i && k) { const q = i * (sides + 1) + k, w = q - sides - 1; index.push(w - 1, q - 1, w, w, q - 1, q); }
    }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < path.length; i++) { const a = i * (sides + 1), b = a + sides, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } // no seam
  return g;
}

/** Points on a smooth curve through a few. */
export const curve = (points: Vec[], n: number) => new T.CatmullRomCurve3(points).getSpacedPoints(n);

/** Triangles from corners, three by three, each with its place on the texture. */
export function sheet(corners: [Vec, number, number][]) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(corners.flatMap(([p]) => [p.x, p.y, p.z]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(corners.flatMap(([, u, v]) => [u, v]), 2)); g.computeVertexNormals(); return g;
}

/** A tuft of n leaves round the origin. Every leaf is folded along its middle and takes one shade from the texture. */
export function leaves(radius: number, n: number, size: number, r: () => number) {
  const out: [Vec, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const c = V(r() * 2 - 1, (r() * 2 - 1) * .62, r() * 2 - 1).multiplyScalar(radius * (.55 + .45 * r())), a = r() * 2 * Math.PI, l = size * (.7 + .6 * r()), along = V(Math.cos(a), -.35 - .5 * r(), Math.sin(a)).normalize(), across = V(-Math.sin(a), (r() - .5) * .9, Math.cos(a)).normalize(), u = r();
    const foot = c, tip = c.clone().addScaledVector(along, l), left = c.clone().addScaledVector(along, l * .45).addScaledVector(across, l * .3), right = c.clone().addScaledVector(along, l * .45).addScaledVector(across, -l * .3);
    out.push([foot, u, 0], [left, u, .5], [tip, u, 1], [foot, u, 0], [tip, u, 1], [right, u, .5]);
  }
  return sheet(out);
}

/** A fern or another low plant: n arching blades. */
export function fern(height: number, n: number, r: () => number) {
  const out: [Vec, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i + r() * .7) / n * 2 * Math.PI, reach = height * (.55 + .6 * r()), top = height * (.65 + .45 * r()), u = r(), w = height * .075, dx = Math.cos(a), dz = Math.sin(a);
    const p = (t: number) => V(dx * reach * t * (.5 + .5 * t), top * (1.7 * t - .95 * t * t), dz * reach * t * (.5 + .5 * t)), wide = (t: number) => w * (t < .15 ? .4 : 1.15 - t);
    for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4, e = (t: number, s: number) => p(t).add(V(-dz * wide(t) * s, 0, dx * wide(t) * s)), A = e(t0, -1), B = e(t0, 1), C = e(t1, -1), D = e(t1, 1); out.push([A, u, t0], [B, u, t0], [C, u, t1], [B, u, t0], [D, u, t1], [C, u, t1]); }
  }
  return sheet(out);
}

export type Place = (x: number, y: number, z: number, ry?: number) => T.Matrix4;
/** Places parts inside something that itself stands somewhere and is turned. */
export const inside = (x: number, z: number, turn = 0, y = 0): Place => { const base = at(x, y, z, turn); return (a, b, c, ry = 0) => base.clone().multiply(at(a, b, c, ry)); };

/** A lantern with pierced metal sides and a candle. */
export function lantern({ prop, candle }: Kit, name: string, group: string, x: number, y: number, z: number, h = .55, turn = .3) {
  const p = inside(x, z, turn, y), w = h * .42, metal = [box(w * 1.12, h * .07, w * 1.12).translate(0, h * .035, 0), box(w * 1.12, h * .04, w * 1.12).translate(0, h * .68, 0), new T.ConeGeometry(w * .86, h * .2, 4).rotateY(Math.PI / 4).translate(0, h * .8, 0), new T.TorusGeometry(h * .055, h * .012, 5, 12).translate(0, h * .95, 0)];
  for (const a of [-1, 1]) for (const b of [-1, 1]) metal.push(box(h * .035, h * .62, h * .035).translate(a * w / 2, h * .37, b * w / 2));
  prop(name + '_frame', { group, material: 'copper', shape: merge(metal), at: p(0, 0, 0) });
  prop(name + '_sides', { group, material: 'lantern', shape: merge([0, 1, 2, 3].map(i => new T.PlaneGeometry(w * .94, h * .6).translate(0, h * .37, w * .48).rotateY(i * Math.PI / 2))), at: p(0, 0, 0), flatLight: true });
  candle(V(x, y + h * .4, z));
}

/** A round floor cushion with a dimple. */
export function cushion({ prop }: Kit, x: number, z: number, d: number, material: string, y = 0) {
  const r = d / 2, h = d * .22, shape = new T.LatheGeometry([[.001, .72], [.12, .74], [.4, 1], [.72, .97], [.94, .72], [1, .45], [.92, .16], [.7, 0]].map(([a, b]) => new T.Vector2(a * r, b * h)).reverse(), 26);
  prop('cushion', { group: 'Cushions and carpets', material, shape, at: at(x, y, z, x * 7) });
}

export interface Clothes { top: string; legs: string; hair: string; long?: boolean }
/** Somebody who sits cross-legged and faces z before the turn. lean: how far they bend over what they write. */
export function sitting({ prop }: Kit, name: string, group: string, p: Place, { top, legs, hair, long }: Clothes, lean = .3, y = .06) {
  const rod = (a: Vec, b: Vec, r0: number, r1 = r0, sides = 9) => { const ends = [a.clone().lerp(b, -.04), a, a.clone().lerp(b, .5), b, b.clone().lerp(a, -.04)]; return limb(ends, [r0 * .5, r0, (r0 + r1) / 2 * 1.06, r1, r1 * .5], sides); }, ball = (c: Vec, r: number, sx = 1, sy = 1, sz = 1) => new T.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(c.x, c.y, c.z);
  const hip = V(0, y + .12, 0), chest = V(0, y + .47, lean * .5), neck = V(0, y + .6, lean * .66), head = V(0, y + .74, lean * 1.05), part = (what: string, material: string, ...shapes: T.BufferGeometry[]) => prop(name + '_' + what, { group, material, shape: merge(shapes), at: p(0, 0, 0) });
  const both = (f: (s: number) => T.BufferGeometry[]) => [-1, 1].flatMap(f), shoulder = (s: number) => V(s * .19, y + .55, lean * .55), elbow = (s: number) => V(s * .27, y + .3, lean * .55 + .1), hand = (s: number) => V(s * .08, y + .22, lean * .5 + .3), knee = (s: number) => V(s * .36, y + .12, .27);
  part('body', top, limb([hip.clone().add(V(0, -.06, 0)), hip, hip.clone().lerp(chest, .5), chest, neck.clone().add(V(0, -.05, 0)), neck], [.1, .165, .14, .165, .1, .05], 14), ball(neck, .054), ...both(s => [ball(shoulder(s), .06), rod(shoulder(s), shoulder(s).lerp(elbow(s), .6), .06, .054)]));
  part('skin', 'skin', rod(neck.clone().add(V(0, -.04, 0)), head, .05, .045), ball(head, .098, .88, 1.16, 1), ...both(s => [rod(shoulder(s), elbow(s), .047, .038), rod(elbow(s), hand(s), .037, .026), ball(hand(s), .038), ball(V(-s * .17, y, .38), .05, 1.5, .7, .9)]));
  part('legs', legs, ball(hip, .17, 1.15, .75, 1), ...both(s => [rod(V(s * .1, y + .1, .02), knee(s), .09, .07), rod(knee(s), V(-s * .1, y + .03, .4), .066, .045)]));
  part('hair', hair, ball(head.clone().add(V(0, .03, -.022)), .106, .92, 1.08, .98), ...(long ? [limb([head.clone().add(V(0, .04, -.06)), neck.clone().add(V(0, .02, -.11)), chest.clone().add(V(0, .02, -.17)), chest.clone().add(V(0, -.2, -.17))], [.08, .1, .12, .04], 10)] : [ball(head.clone().add(V(0, .14, -.05)), .045)]));
}
