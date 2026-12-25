// The measured drawing of Why Not for the people who build it: what to measure, where each number comes from and what to draw.
import * as T from 'three';
import type { Vector3 } from 'three';
import { V } from '@stage/core';
import type { Drawing, DrawingLine, DrawingRow as Row, DrawingSolid, Sizes, Stage } from '@stage/core';

function measure(st: Stage, S: Sizes): Row[] {
  const p = st.plan, fx = S.gapF / 2, bx = S.gapB / 2, dz = p.dz, a = S.aW / 2, top: Vector3 = p.apex, h = S.postH, out = 1.22, yF = .02, st0 = V(p.sx0, S.sH, p.sz), deckF = p.deck1, inner = p.sx0 - p.sB / 2;
  const n = V(Math.cos(p.th), 0, -Math.sin(p.th)), w = 2.44, rf = V(fx, 0, 0), rb = V(bx, 0, -dz), off = (v: Vector3, k: number) => v.clone().multiplyScalar(k), PLAN = 'Written on the SketchUp plan', NOTES = 'Lights 2k27 notes';
  return [
    ['C', 'Containers'],
    ['C1', 'Apart at the audience end', 'given', PLAN + '.', { plan: [V(-fx, 0, 0), V(fx, 0, 0), V(0, 0, 3.4)] }],
    ['C2', 'Apart at the DJ end', 'given', PLAN + '.', { plan: [V(-bx, 0, -dz), V(bx, 0, -dz), V(0, 0, -.75)] }],
    ['C3', 'Length', 'est', 'Assumes standard 20 ft containers. The notes say 6 m.', { plan: [rf, rb, off(n, -.7)] }],
    ['C4', 'Height', 'est', 'Assumes standard 20 ft containers.', { front: [V(bx + n.x * w + .55, 0, -dz), V(bx + n.x * w + .55, S.cH, -dz), V(2.9, 0, 0)], '3d': [V(fx + n.x * w, 0, n.z * w), V(fx + n.x * w, S.cH, n.z * w), V(.5, 0, 0)] }],
    ['C5', 'Width', 'est', 'Assumes standard 20 ft containers.', { plan: [rf, rf.clone().addScaledVector(n, w), V(-Math.sin(p.th) * -.55, 0, Math.cos(p.th) * .55)] }],
    ['C6', 'Corner posts, height above the ground', 'est', 'Read off the perspective of the SketchUp picture. No number is written there. Depends on M2, see L1.', { front: [V(-fx, 0, 0), V(-fx, h, 0), V(-3.2, 0, 0)], side: [V(0, 0, 0), V(0, h, 0), V(0, 0, 3.4)], '3d': [V(-fx, 0, 0), V(-fx, h, 0), V(0, 0, .5)] }],
    ['C7', 'From the front corners back to the rear corners', 'est', 'Worked out from C1, C2 and C3.', { plan: [V(-bx, 0, 0), V(-bx, 0, -dz), V(-5.6, 0, 0)] }],
    ['M', 'Main pyramid'],
    ['M1', 'Base, width', 'given', 'Worked out from the plan: C1 less M3 and M4.', { plan: [V(-a, 0, p.az - a), V(a, 0, p.az - a), V(0, 0, -.75)] }],
    ['M2', 'Height, ground to top', 'est', 'Read off the perspective of the SketchUp picture. No number is written there. The notes point to a taller pyramid or lower posts, see L1.', { front: [V(0, 0, p.az), top, V(-2.15, 0, 0)], side: [V(0, 0, p.az), top, V(0, 0, -2.5)], '3d': [V(0, 0, p.az), top, V(0, 0, 0)] }],
    ['M3', 'Left container to the pyramid foot', 'given', PLAN + '. The plan has the pyramid 2 cm right of the middle. Our model centres it.', { plan: [V(-fx, 0, 0), V(-a, 0, 0), V(0, 0, 1.7)] }, 5.85],
    ['M4', 'Right pyramid foot to the container', 'given', PLAN + '.', { plan: [V(a, 0, 0), V(fx, 0, 0), V(0, 0, 1.7)] }, 5.81],
    ['M5', 'Leg, straight from foot to top', 'est', 'Worked out from M1 and M2, so it changes with M2.', { '3d': [V(-a, 0, p.az + a), top, V(0, 0, 0)] }],
    ['M6', 'Base, depth', 'est', 'Assumes a square base.', { side: [V(0, 0, p.az - a), V(0, 0, p.az + a), V(0, -.8, 0)] }],
    ['M7', 'Middle of the pyramid behind the line between the front corners', 'est', 'Read off the SketchUp picture.', { plan: [V(0, 0, 0), V(0, 0, p.az), V(2.9, 0, 0)] }],
    ['M8', 'Legs, thickness', 'est', 'Our guess, no source.', {}, .11],
    ['B', 'DJ booth'],
    ['B1', 'Width', 'given', PLAN + '.', { plan: [V(-S.bW / 2, 0, p.bz), V(S.bW / 2, 0, p.bz), V(0, 0, 1.7 - p.bz)] }],
    ['B2', 'Height', 'est', 'Our guess, no source.', { front: [V(S.bW / 2, 0, p.bz), V(S.bW / 2, S.bH, p.bz), V(.3, 0, 0)], side: [V(0, 0, p.bz), V(0, S.bH, p.bz), V(0, 0, 1)] }],
    ['B3', 'Depth', 'est', 'Our guess, no source.', { side: [V(0, S.bH, p.bz - p.bd), V(0, S.bH, p.bz), V(0, .45, 0)] }],
    ['B4', 'Booth front ahead of the line between the front corners', 'est', 'Read off the SketchUp picture.', { side: [V(0, 0, 0), V(0, 0, p.bz), V(0, -.8, 0)] }],
    ['K', 'Speakers'],
    ['K1', 'Stacks apart, middle to middle', 'est', 'Placed by eye after the pictures. The plan hangs its speakers from a beam instead.', { front: [V(-p.spx, 0, -.35), V(p.spx, 0, -.35), V(0, -.8, 0)] }],
    ['K2', 'Stack, height', 'est', 'Placed by eye after the pictures.', { front: [V(p.spx + .435, 0, -.35), V(p.spx + .435, p.stack, -.35), V(.35, 0, 0)] }],
    ['D', 'Front deck'],
    ['D1', 'Booth front to the deck', 'given', PLAN + '.', { plan: [V(0, 0, p.bz), V(0, 0, p.deck0), V(-3.1, 0, 0)], side: [V(0, 0, p.bz), V(0, 0, p.deck0), V(0, -.8, 0)] }],
    ['D2', 'Depth', 'given', PLAN + '.', { plan: [V(0, 1, p.deck0), V(0, 1, deckF), V(0, 0, 0)], side: [V(0, 0, p.deck0), V(0, 0, deckF), V(0, -.8, 0)] }],
    ['D3', 'Width', 'given', PLAN + '.', { plan: [V(-p.hw, 0, deckF), V(p.hw, 0, deckF), V(0, 0, 2.7)] }],
    ['D4', 'Height', 'est', 'Read off the pictures.', { front: [V(p.hw, 0, deckF), V(p.hw, S.deckH, deckF), V(.35, 0, 0)], side: [V(0, 0, deckF), V(0, S.deckH, deckF), V(0, 0, .5)], '3d': [V(p.hw, 0, deckF), V(p.hw, S.deckH, deckF), V(.3, 0, 0)] }],
    ['S', 'Small pyramids'],
    ['S1', 'Gap between the two, foot to foot', 'given', PLAN + '.', { plan: [V(-inner, 0, p.sz + p.sB / 2), V(inner, 0, p.sz + p.sB / 2), V(0, 0, .95)] }],
    ['S2', 'Base, width', 'est', 'Read off the SketchUp picture. Taken as square.', { plan: [V(inner, 0, p.sz + p.sB / 2), V(inner + p.sB, 0, p.sz + p.sB / 2), V(0, 0, .95)] }],
    ['S3', 'Height, ground to top', 'est', 'Read off the perspective of the SketchUp picture. No number is written there.', { front: [V(-p.sx0, 0, p.sz), V(-p.sx0, S.sH, p.sz), V(-2.35, 0, 0)], side: [V(0, 0, p.sz), V(0, S.sH, p.sz), V(0, 0, 2.7)], '3d': [V(p.sx0, 0, p.sz), st0, V(0, 0, 0)] }],
    ['S4', 'Tops apart', 'est', 'Worked out from S1 and S2. The notes say 6 m.', { front: [V(-p.sx0, S.sH, p.sz), st0, V(0, -S.sH - 1.6, 0)] }],
    ['S5', 'Leg, straight from foot to top', 'est', 'Worked out from S2 and S3.', { '3d': [V(-inner - p.sB, 0, p.sz + p.sB / 2), V(-p.sx0, S.sH, p.sz), V(0, 0, 0)] }],
    ['T', 'Tent'],
    ['T1', 'Rear sheet, from the rear corners to the ground edge', 'est', 'Read off the SketchUp picture, measured flat along the ground.', { plan: [V(bx, 0, -dz), V(bx, 0, -dz - 6), V(2.6, 0, 0)] }],
    ['T2', 'Rear sheet, width on the ground', 'est', 'Read off the SketchUp picture.', { plan: [p.flap[2], p.flap[3], V(0, 0, -.7)] }],
    ['W', 'Why Not sign'],
    ['W1', 'Diameter', 'clash', 'The production sheet says 0.80 m. The model draws it bigger, at 1.40 m.', { front: [V(-S.signD / 2, p.sunY, p.zs), V(S.signD / 2, p.sunY, p.zs), V(0, S.signD / 2 + .75, 0)] }, undefined, '1.40 or 0.80'],
    ['W2', 'Middle of the sign above the ground', 'est', 'Placed by eye below the top of the pyramid.', { front: [V(0, 0, p.zs), V(0, p.sunY, p.zs), V(-.95, 0, 0)] }],
    ['L', 'Lines between the tops, straight'],
    ['L1', 'Pyramid top to a rear container post', 'clash', 'The notes say 6.50 m. That needs the pyramid top about 3.6 m above the posts. We drew 1.2 m, so M2 or C6 is probably wrong.', { '3d': [top, V(bx, h, -dz), V(0, 0, 0)] }, undefined, 6.5],
    ['L2', 'Pyramid top to a front container post', 'clash', 'The notes say 8.50 m, which points the same way as L1.', { '3d': [top, V(fx, h, 0), V(0, 0, 0)] }, undefined, 8.5],
    ['L3', 'Pyramid top to a small pyramid top', 'est', 'Worked out from our heights. The notes say 11.70 m.', { '3d': [top, V(-p.sx0, S.sH, p.sz), V(0, 0, 0)] }],
    ['L4', 'Front container post to a small pyramid top', 'est', 'Worked out from our heights. The notes say 10 m.', { '3d': [V(fx, h, 0), st0, V(0, 0, 0)] }],
  ];
}

// The two containers as plain boxes, square to their walls as in the 3D model
const solids = ({ plan: G }: Stage, S: Sizes): DrawingSolid[] => [-1, 1].map(sx => {
  const a = V(sx * S.gapF / 2, 0, 0), b = V(sx * S.gapB / 2, 0, -G.dz), n = V(sx * Math.cos(G.th), 0, -Math.sin(G.th)), shape = new T.Shape([a, b, b.clone().addScaledVector(n, 2.44), a.clone().addScaledVector(n, 2.44)].map(p => new T.Vector2(p.x, -p.z)));
  return { geo: new T.ExtrudeGeometry(shape, { depth: S.cH, bevelEnabled: false }).rotateX(-Math.PI / 2), tone: 'box', side: sx, width: 1.6 };
});

// The tent's edges, and the lines from the pyramid top to its corners, which also carry the light garland
function lines({ plan }: Stage): DrawingLine[] {
  const tent: number[] = [], R: Vector3[] = plan.rim, F: Vector3[] = plan.flap, seg = (a: Vector3, b: Vector3) => tent.push(...a.toArray(), ...b.toArray());
  R.forEach((p, i) => { seg(p, R[(i + 1) % 6]); seg(plan.apex, p); }); seg(F[0], F[2]); seg(F[1], F[3]); seg(F[2], F[3]); seg(F[0], F[1]); return [{ points: tent, width: 1.1, color: 0x5f7486, dash: .22 }];
}

export const drawing: Drawing = {
  date: '25 Dec 2026', measure, solids, lines,
  first: ['M2', 'C6', 'S3', 'D4', 'B2', 'W1'],
  tones: { wood: 0xf3e6d2, box: 0xe6edf3, deck: 0xf8efe0, gear: 0xe4e2e6, sign: 0xffe3b3 },
  parts: [[/^container_.*_post/, 'wood'], [/^main_pyramid.*(pole|cap)/, 'wood', 'whole'], [/^small_pyramid.*(pole|cap)/, 'wood'], [/^front_deck|^deck_edge|^deck_leg/, 'deck'], [/^booth_body/, 'wood'], [/^speaker_(sub|top)_/, 'gear'], [/^why_not_(back|fills)/, 'sign']],
  names: { plan: [['Container', -7, 0, -2], ['Container', 7, 0, -2], ['Booth', 0, 2, .1], ['Deck', -3, 2, 8.4], ['Audience', 0, 0, 5]], side: [['Audience', 0, 1, 4.6]], '3d': [['Audience', 0, 0, 4.6]] },
  box: { plan: [-10.4, 10.4, -14, 13.4], front: [-11.2, 11.4, -2.6, 6.5], side: [-11.6, 13, -2, 5.9], '3d': [-10.6, 10.6, -9, 9.5] },
};
