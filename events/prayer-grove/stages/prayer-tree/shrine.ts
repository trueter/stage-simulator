// The shrine in front of the big tree: a round stone platform, the seated figure with its halo, plants and lanterns.
import { at, merge, V } from '@stage/core';
import type { Kit } from '@stage/core';
import * as T from 'three';
import { fern, inside, lantern, limb, random } from './shapes.ts';
import { girth } from './trees.ts';

const GROUP = 'Shrine', GOLD = 0xffa63a;

export function shrine(kit: Kit, { radius, height, trunk, fork }: { radius: number; height: number; trunk: number; fork: number }) {
  const { prop, line, light } = kit, rnd = random(77), H = height, front = trunk * 1.5 + .36;
  prop('platform_wall', { group: GROUP, material: 'stones', shape: new T.CylinderGeometry(radius * .97, radius, H - .08, 48, 3, true), at: at(0, (H - .08) / 2, 0) });
  prop('platform_rim', { group: GROUP, material: 'slab', shape: merge([new T.CylinderGeometry(radius + .06, radius + .06, .08, 48, 1, true), new T.RingGeometry(radius * .84, radius + .06, 48).rotateX(-Math.PI / 2).translate(0, .04, 0)]), at: at(0, H - .04, 0) });
  prop('platform_soil', { group: GROUP, material: 'soil', shape: new T.CircleGeometry(radius * .86, 36).rotateX(-Math.PI / 2), at: at(0, H - .02, 0) });

  // ---- The figure, about 1.7 m high ----
  const p = inside(0, front, 0, H), ball = (x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1) => new T.SphereGeometry(r, r < .12 ? 8 : 16, r < .12 ? 6 : 10).scale(sx, sy, sz).translate(x, y, z), both = (f: (s: number) => T.BufferGeometry[]) => [-1, 1].flatMap(f), turned = (points: number[][], z = 1) => new T.LatheGeometry(points.map(([a, b]) => new T.Vector2(a, b)), 26).scale(1, 1, z);
  prop('figure_base', { group: GROUP, material: 'bronze_dark', shape: merge([turned([[.001, 0], [.74, 0], [.76, .08], [.66, .11], [.6, .17], [.66, .24], [.62, .28], [.001, .28]], .74), ...Array.from({ length: 18 }, (_, i) => { const a = i / 18 * 2 * Math.PI; return ball(0, 0, 0, .1, .62, 1, .34).rotateX(-.35).translate(0, .19, .66).rotateY(a).scale(1, 1, .76); })]), at: p(0, 0, 0) });
  prop('figure', { group: GROUP, material: 'bronze', shape: merge([
    ball(0, .39, .05, .3, 1.55, .5, 1.05), // lap
    ...both(s => [limb([V(s * .12, .4, .02), V(s * .36, .41, .14), V(s * .55, .39, .2), V(s * .6, .38, .22)], [.15, .135, .11, .05], 12), limb([V(s * .57, .36, .22), V(s * .3, .36, .36), V(-s * .06, .35, .4), V(-s * .16, .35, .39)], [.09, .095, .07, .03], 12)]),
    turned([[.001, .36], [.24, .38], [.2, .56], [.185, .66], [.25, .86], [.285, .98], [.24, 1.06], [.09, 1.11], [.075, 1.2]], .66),
    ...both(s => [ball(s * .285, 1, 0, .085), limb([V(s * .285, 1.01, 0), V(s * .375, .82, .02), V(s * .4, .66, .07), V(s * .39, .63, .09)], [.075, .07, .06, .05], 10), limb([V(s * .4, .66, .06), V(s * .26, .52, .27), V(s * .08, .47, .36), V(s * .02, .47, .37)], [.06, .05, .045, .02], 10)]),
    ball(0, 1.29, .025, .125, .9, 1.16, 1), ...both(s => [ball(s * .115, 1.26, .01, .035, .5, 1.6, .8), limb([V(s * .012, 1.318, .15), V(s * .045, 1.336, .143), V(s * .085, 1.315, .115)], [.006, .008, .004], 5), ball(s * .045, 1.3, .132, .02, 1.25, .5, .6)]), // ears, brows, closed eyes
    limb([V(0, 1.32, .146), V(0, 1.27, .163), V(0, 1.245, .172), V(0, 1.236, .15)], [.008, .012, .019, .01], 6), ball(0, 1.205, .143, .026, 1.2, .42, .5), // nose and mouth
    limb([V(-.24, 1.03, .1), V(-.1, .84, .2), V(0, .78, .215), V(.1, .84, .2), V(.24, 1.03, .1)], [.012, .016, .02, .016, .012], 6), ball(0, .765, .225, .04, .8, 1.2, .5), limb([V(.2, 1.04, .1), V(.06, .86, .2), V(-.08, .68, .175), V(-.17, .54, .13)], [.03, .034, .034, .03], 6), // necklace, and the edge of the robe over one shoulder
    turned([[.13, 1.34], [.135, 1.38], [.115, 1.4], [.12, 1.45], [.085, 1.47], [.09, 1.52], [.055, 1.55], [.05, 1.6], [.001, 1.7]]), // crown
    new T.TorusGeometry(.17, .02, 6, 24).rotateX(1.15).translate(0, 1, .1), new T.TorusGeometry(.12, .014, 6, 24).rotateX(1.1).translate(0, 1.06, .07),
  ]), at: p(0, 0, 0) });
  // the arch behind it, pointed like a lotus petal, and the halo round the head
  const arch = (k: number) => { const s = new T.Shape(); s.moveTo(-.74 * k, .1); s.bezierCurveTo(-.98 * k, .9, -.82 * k, 1.35 * k, -.42 * k, 1.68 * k); s.quadraticCurveTo(-.12 * k, 1.86 * k, 0, 2.2 * k); s.quadraticCurveTo(.12 * k, 1.86 * k, .42 * k, 1.68 * k); s.bezierCurveTo(.82 * k, 1.35 * k, .98 * k, .9, .74 * k, .1); return s; };
  prop('arch', { group: GROUP, material: 'bronze_dark', shape: new T.ExtrudeGeometry(arch(1), { depth: .07, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 10 }), at: p(0, .05, -.42) });
  prop('arch_beads', { group: GROUP, material: 'bronze', shape: merge(arch(.9).getSpacedPoints(44).map(q => ball(q.x, q.y + .1, 0, .034))), at: p(0, 0, -.3) });
  prop('halo', { group: GROUP, material: 'halo', shape: merge([new T.CircleGeometry(.4, 40), ...Array.from({ length: 24 }, (_, i) => new T.ConeGeometry(.04, .13, 4).scale(1, 1, .4).translate(0, .5, 0).rotateZ(i / 24 * 2 * Math.PI))]), at: p(0, 1.32, -.24), fixture: 'halo_ring' });
  line('halo_ring', { label: 'Halo behind the figure', group: GROUP, role: 'edge', zone: 'shrine', color: GOLD, closed: true, path: Array.from({ length: 40 }, (_, i) => V(Math.sin(i / 40 * 2 * Math.PI) * .42, H + 1.32 + Math.cos(i / 40 * 2 * Math.PI) * .42, front - .21)), data: { still: true }, tube: { radius: .012 } });
  line('arch_edge', { label: 'Edge of the arch', group: GROUP, role: 'edge', zone: 'shrine', color: GOLD, path: arch(1.03).getSpacedPoints(60).slice(0, -1).map(q => V(q.x, H + q.y + .05, front - .33)), strength: .5, tube: { dots: true, radius: .012 } });
  for (const s of [-1, 1]) light(`figure_light_${s < 0 ? 1 : 2}`, { label: `Light on the figure ${s < 0 ? 1 : 2}`, group: GROUP, role: 'uplight', zone: 'shrine', color: GOLD, size: .06, strength: 9, at: V(s * 1.15, H + .12, front + 1.15), tube: { stub: true, radius: .02 } });
  // a curtain of small lights down the trunk behind the figure
  for (let i = 0; i < 13; i++) { const a = (i / 12 - .5) * 2.7, from = Math.min(fork - .6, H + 2.5 + .5 * rnd()), path = Array.from({ length: 12 }, (_, k) => { const y = from + (H + .15 - from) * k / 11, r = girth({ r: trunk, fork }, y) * (1 + .24 * Math.exp(-y / .4)) + .06 + .02 * Math.sin(k * 2 + i); return V(Math.sin(a) * r, y, Math.cos(a) * r); }); line(`curtain_${i + 1}`, { label: `Curtain of lights ${i + 1}`, group: GROUP, role: 'edge', zone: 'shrine', color: GOLD, path, strength: .25, tube: { dots: true, radius: .013 } }); }

  // ---- Plants, boulders and lanterns ----
  for (let i = 0; i < 20; i++) { const a = .75 + i / 19 * (2 * Math.PI - 1.5), d = radius * (.62 + .16 * rnd()); prop('platform_plant', { group: 'Plants', material: 'fern', shape: fern(.45 + .3 * rnd(), 13, rnd), at: at(Math.sin(a) * d, H - .02, Math.cos(a) * d), thin: true }); }
  for (let i = 0; i < 24; i++) { const a = .55 + i / 23 * (2 * Math.PI - 1.1), d = radius + .25 + .5 * rnd(); prop('ground_plant', { group: 'Plants', material: 'fern', shape: fern(.45 + .4 * rnd(), 11, rnd), at: at(Math.sin(a) * d, 0, Math.cos(a) * d), thin: true }); }
  [[-1.25, 1.35], [.05, 2.02], [1.3, 1.35]].forEach(([x, z], i) => lantern(kit, `shrine_lantern_${i + 1}`, 'Lanterns', x * radius / 2.2, H, z * radius / 2.2, .4, i));
}
