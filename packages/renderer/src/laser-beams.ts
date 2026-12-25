// Where the laser points: its patterns, and what stops each beam. laser.ts draws them. The Unreal app does the same sums, and tools/unreal/StageApp/laser.test.ts compares the two.
import * as T from 'three';
import { hitBlock } from '@stage/core';
import type { Stage } from '@stage/core';

export interface LaserSettings { on: boolean; pattern: string; color: string; beams: number; spread: number; tilt: number; speed: number; bright: number; auto: boolean }
export const laserDefaults = (): LaserSettings => ({ on: true, pattern: 'Fan', color: '#30ff60', beams: 14, spread: 70, tilt: -4, speed: .5, bright: .8, auto: true });
/** The corners of a sheet of light. No pattern has more beams. */
export const MAX = 72;
/** Metres. A beam that hits nothing ends here. */
const FAR = 70, R = Math.PI / 180;
/** These patterns are sheets of light, the others single beams. */
export const isSheet = (pattern: string) => pattern === 'Liquid sky' || pattern === 'Tunnel';

/** What a beam can hit. The roof is a grid of heights, GRID on each side between two corners, and 99 where there is none. */
export interface LaserRoom { from: T.Vector3; blocks: Stage['blocks']; box: T.Box3 | null; heights: Float32Array }
export const GRID = 90;
export function laserRoom(s: Stage): LaserRoom | undefined {
  if (!s.laser) return; const roof = s.meshes.find(m => m.roof)?.geo, heights = new Float32Array(GRID * GRID).fill(99), room: LaserRoom = { from: s.laser, blocks: s.blocks, box: null, heights }; if (!roof) return room;
  roof.computeBoundingBox(); room.box = roof.boundingBox; const lo = room.box!.min, hi = room.box!.max, p = roof.attributes.position, fx = (GRID - 1) / (hi.x - lo.x), fz = (GRID - 1) / (hi.z - lo.z);
  for (let i = 0; i < p.count; i += 3) { const v = [0, 1, 2].map(k => [(p.getX(i + k) - lo.x) * fx, (p.getZ(i + k) - lo.z) * fz, p.getY(i + k)]), [a, b, c] = v, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-6) continue;
    for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(GRID - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) for (let z = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); z <= Math.min(GRID - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); z++) { const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1])) / d, w = ((b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; if (u > -.05 && w > -.05 && u + w < 1.05) heights[z * GRID + x] = a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2]); } }
  return room;
}
function roofAt({ box, heights }: LaserRoom, x: number, z: number) { if (!box) return 99; const i = Math.round((x - box.min.x) / (box.max.x - box.min.x) * (GRID - 1)), j = Math.round((z - box.min.z) / (box.max.z - box.min.z) * (GRID - 1)); return i < 0 || j < 0 || i >= GRID || j >= GRID ? 99 : heights[j * GRID + i]; }
/** How far a beam travels. */
function land(room: LaserRoom, d: T.Vector3) {
  const o = room.from; let far = FAR; if (d.y < -.001) far = Math.min(far, -o.y / d.y); for (const b of room.blocks) far = Math.min(far, hitBlock(b, o.x, o.y, o.z, d.x, d.y, d.z));
  const lim = Math.min(far, 16); for (let s = .4; s < lim; s += .25) if (o.y + d.y * s > roofAt(room, o.x + d.x * s, o.z + d.z * s)) return s - .1;
  return far;
}

const dir = (a: number, e: number) => new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
/** The directions of all beams. */
function shape(L: LaserSettings, t: number) {
  const n = Math.round(L.beams), S = L.spread * R, e0 = L.tilt * R, s = t * L.speed, out: T.Vector3[] = [], q = (i: number, m: number) => m > 1 ? i / (m - 1) - .5 : 0;
  switch (L.pattern) {
    case 'Wave': for (let i = 0; i < n; i++) out.push(dir(q(i, n) * S, e0 + .13 * Math.sin(i * .7 + s * 3))); break;
    case 'Cone': for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + s; out.push(dir(Math.cos(a) * S / 2, e0 + Math.sin(a) * S / 2 * .6)); } break;
    case 'Scissors': for (let i = 0; i < n; i++) { const k = i % 2 ? 1 : -1, m = Math.ceil(n / 2); out.push(dir(q(i >> 1, m) * S * .45 + k * Math.sin(s * 1.6) * S * .4, e0 + k * .06 * Math.cos(s))); } break;
    case 'Cross': { const m = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const v = q(i % m, m) * S, r = s * .8 + (i < m ? 0 : Math.PI / 2); out.push(dir(Math.cos(r) * v, e0 + Math.sin(r) * v * .6)); } break; }
    case 'Liquid sky': for (let i = 0; i < MAX; i++) out.push(dir(q(i, MAX) * S * 1.25, e0 + .05 * Math.sin(s * 1.4) + .012 * Math.sin(i * .35 + s * 4))); break;
    case 'Tunnel': for (let i = 0; i < MAX; i++) { const a = i / (MAX - 1) * 6.2832; out.push(dir(Math.cos(a) * S / 3, e0 + Math.sin(a) * S / 3 * .75)); } break;
    default: for (let i = 0; i < n; i++) out.push(dir(q(i, n) * S * (.75 + .25 * Math.sin(s * 1.3)) + Math.sin(s * .7) * .18, e0)); }
  return out;
}
/** Every beam at this moment: where it ends, whether something stops it there, and its colour. */
export function beamsNow(L: LaserSettings, t: number, room: LaserRoom) {
  return shape(L, t).map((d, i, all) => {
    const far = land(room, d), color = new T.Color(); if (L.color === 'rainbow') color.setHSL((i / all.length + t * L.speed * .12) % 1, 1, .5); else color.set(L.color);
    return { end: d.multiplyScalar(far).add(room.from), stops: far < FAR - 1, color };
  });
}
/** How bright the beams show in the dust, and the spots where they end. */
export const laserLight = (L: LaserSettings, night: number) => ({ dust: L.bright * (.02 + .42 * night * night), spots: L.bright * (isSheet(L.pattern) ? .5 : 3) * (.15 + night) });
