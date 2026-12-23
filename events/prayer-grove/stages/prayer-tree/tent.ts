// The prayer tent: a round tent of hand-written flags round a tree, lit by black light, open towards the drums.
import { at, box, merge, V } from '@stage/core';
import type { Kit } from '@stage/core';
import * as T from 'three';
import { inside, lantern, limb, sheet, sitting } from './shapes.ts';
import type { Vec } from './shapes.ts';

const GROUP = 'Prayer tent', SIDES = 10, EDGE = [0xff8a2a, 0xff3aa0, 0x9a40ff, 0x3a70ff];
export interface TentSizes { x: number; z: number; turn: number; radius: number; height: number }

export function tent(kit: Kit, { x, z, turn, radius: R, height: H }: TentSizes) {
  const { prop, line, light, candle } = kit, p = inside(x, z, turn), world = (v: Vec) => v.applyMatrix4(p(0, 0, 0)), eave = H * .45, rEave = R * .77;
  const spoke = (i: number, r: number, y: number) => { const a = (i + .5) / SIDES * 2 * Math.PI; return V(Math.sin(a) * r, y, Math.cos(a) * r); };
  // Outline from the top down: the roof sags a little, the walls run outwards to the ground
  const roof = [[.34, H], [rEave * .42, H * .74], [rEave * .74, H * .57], [rEave, eave]], wall = [[rEave, eave], [R * .85, eave * .52], [R, .03]];
  const poles: T.BufferGeometry[] = [], shades: Vec[][] = [], uv = (i: number) => `black_light_${Math.floor(((i + SIDES) % SIDES) / SIDES * 4) + 1}`;
  /** One side of the tent, from outline points; the cloth hangs through between the poles. k: patches of prayer flags across it. */
  const panel = (rows: number[][], i: number, k: number, a = 0, b = 1) => {
    const out: [Vec, number, number][] = [], n = 4; let way = 0;
    for (let j = 1; j < rows.length; j++) {
      const [r0, y0] = rows[j - 1], [r1, y1] = rows[j], long = Math.hypot(r1 - r0, y1 - y0), P = (row: number, t: number): [Vec, number, number] => { const [r, y] = row ? [r1, y1] : [r0, y0], q = spoke(i - 1, r, y).lerp(spoke(i, r, y), t), belly = Math.sin(t * Math.PI) * (row && j === rows.length - 1 && y < .1 ? 0 : .09); q.x *= 1 - belly / 3; q.z *= 1 - belly / 3; q.y -= belly; return [q, (i * k + t * k) / 8, 1 - (way + (row ? long : 0)) / 3.4]; };
      for (let c = 0; c < n; c++) { const t0 = a + (b - a) * c / n, t1 = a + (b - a) * (c + 1) / n; out.push(P(0, t0), P(1, t0), P(1, t1), P(0, t0), P(1, t1), P(0, t1)); } way += long;
    }
    return sheet(out);
  };
  for (let i = 0; i < SIDES; i++) {
    prop(`tent_roof_${i + 1}`, { group: GROUP, material: 'prayers', shape: panel(roof, i, 4), at: p(0, 0, 0), fixture: uv(i), roof: true });
    if (i) prop(`tent_wall_${i + 1}`, { group: GROUP, material: 'prayers', shape: panel(wall, i, 4), at: p(0, 0, 0), fixture: uv(i) });
    else for (const [n, a, b] of [['left', 0, .16], ['right', .84, 1]] as const) prop('tent_door_' + n, { group: GROUP, material: 'prayers', shape: panel(wall, i, 4, a, b), at: p(0, 0, 0), fixture: uv(i) });
    shades.push([spoke(i - 1, rEave, eave), spoke(i, rEave, eave), V(0, H, 0)].map(world));
    const ridge = roof.map(([r, y]) => spoke(i, r, y)), foot = wall.map(([r, y]) => spoke(i, r, y)); poles.push(limb(ridge, ridge.map(() => .035), 6), limb(foot, foot.map(() => .03), 6));
    line(`tent_ridge_${i + 1}`, { label: `Tent, ridge ${i + 1}`, group: GROUP, role: 'edge', zone: 'tent', color: EDGE[i % EDGE.length], path: ridge.map(v => world(v.clone().multiplyScalar(1.012).add(V(0, .045, 0)))), strength: .3, tube: { dots: true, radius: .015 } });
    // a row of small flags along the edge of the roof
    const hem = Array.from({ length: 8 }, (_, k): [Vec, number, number][] => { const n = (i * 8 + k) * 5 % 64, u = n % 8 / 8, v = Math.floor(n / 8) / 8, q = (t: number, down: number) => { const e = spoke(i - 1, rEave + .05, eave - .06 - Math.sin(t * Math.PI) * .09 - down).lerp(spoke(i, rEave + .05, eave - .06 - Math.sin(t * Math.PI) * .09 - down), t); return e; }, a = (k + .12) / 8, b = (k + .88) / 8, A: [Vec, number, number] = [q(a, 0), u, v + .125], B: [Vec, number, number] = [q(b, 0), u + .125, v + .125], C: [Vec, number, number] = [q(a, .28), u, v], D: [Vec, number, number] = [q(b, .28), u + .125, v]; return [A, C, D, A, D, B]; });
    prop(`tent_hem_${i + 1}`, { group: GROUP, material: 'prayers', shape: sheet(hem.flat()), at: p(0, 0, 0), fixture: uv(i) });
  }
  prop('tent_poles', { group: GROUP, material: 'wood_dark', shape: merge(poles), at: p(0, 0, 0) });
  line('tent_eave', { label: 'Tent, edge of the roof', group: GROUP, role: 'edge', zone: 'tent', color: 0xff8a2a, closed: true, path: Array.from({ length: SIDES }, (_, i) => world(spoke(i, rEave + .06, eave + .02))), strength: .3, tube: { dots: true, radius: .015 } });
  for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * 2 * Math.PI; light(`black_light_${i + 1}`, { label: `Black light ${i + 1}`, group: GROUP, role: 'uv', zone: 'tent', color: 0x7a30ff, size: .3, note: 'black light, one channel for brightness is enough', at: world(V(Math.sin(a) * rEave * .72, eave * .97, Math.cos(a) * rEave * .72)), tube: { stub: true, radius: .03 } }); }

  // ---- Inside: a low table with candles, where people write ----
  const F = 'Inside the tent';
  prop('table', { group: F, material: 'wood', shape: merge([new T.CylinderGeometry(.82, .82, .05, 28).translate(0, .4, 0), ...[0, 1, 2, 3].map(i => box(.07, .4, .07).translate(Math.sin(i * 1.571 + .8) * .6, .2, Math.cos(i * 1.571 + .8) * .6))]), at: p(0, 0, 1.45) });
  prop('tent_carpet', { group: F, material: 'rug', shape: box(3.4, .015, 2.6), at: p(0, .008, 1.3), walkable: true });
  const candles: T.BufferGeometry[] = [], flames: T.BufferGeometry[] = [];
  [[0, 0, .14], [.3, .12, .1], [-.28, .18, .12], [.12, -.3, .09], [-.2, -.24, .11]].forEach(([a, b, h], i) => { candles.push(new T.CylinderGeometry(.03, .03, h, 10).translate(a, .425 + h / 2, b)); flames.push(new T.SphereGeometry(.017, 8, 6).scale(1, 2, 1).translate(a, .455 + h, b)); if (i < 3) candle(world(V(a, .5 + h, b + 1.45))); });
  prop('candles', { group: F, material: 'wax', shape: merge(candles), at: p(0, 0, 1.45) }); prop('flames', { group: F, material: 'flame', shape: merge(flames), at: p(0, 0, 1.45) });
  prop('notes', { group: F, material: 'paper', shape: merge([[.5, .3, .3], [-.52, .25, -.4], [.5, -.35, 1.2], [-.45, -.4, 2]].map(([a, b, r]) => new T.PlaneGeometry(.15, .22).rotateX(-Math.PI / 2).rotateY(r).translate(a, .428, b))), at: p(0, 0, 1.45) });
  const looks = [{ top: 'cloth_rose', legs: 'cloth_dark', hair: 'hair_dark', long: true }, { top: 'cloth_sand', legs: 'cloth_blue', hair: 'hair_dark' }, { top: 'cloth_teal', legs: 'cloth_dark', hair: 'hair_brown', long: true }, { top: 'cloth_dark', legs: 'cloth_sand', hair: 'hair_brown' }];
  [[-1.2, 1.35], [1.2, 1.5], [-.72, .45], [.78, .5]].forEach(([a, b], i) => { const w = world(V(a, 0, b)); sitting(kit, `writer_${i + 1}`, 'People in the tent', inside(w.x, w.z, turn + Math.atan2(-a, 1.45 - b)), looks[i], .26); });
  const lamp = world(V(0, 0, 1.5)); prop('tent_lamp_rope', { group: F, material: 'tape', shape: box(.012, H * .6 - eave * .82 - .4, .012).translate(0, (H * .6 + eave * .82 + .4) / 2, 0), at: p(0, 0, 1.5) });
  lantern(kit, 'tent_lamp', F, lamp.x, eave * .82, lamp.z, .45, turn);
  for (const s of [-1, 1]) { const q = world(V(s * 1.15, 0, R + .1)); lantern(kit, `door_lantern_${s < 0 ? 1 : 2}`, 'Lanterns', q.x, 0, q.z, .5, turn); prop('door_stone', { group: GROUP, material: 'slab', shape: new T.DodecahedronGeometry(.2, 1).scale(1.4, .7, 1), at: p(s * 1.7, .08, R + .05, s) }); }
  return { shades, doorway: (r: number, y: number, side = 0) => world(V(side, y, r)) };
}
