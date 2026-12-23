// The prayer grove, built from one picture: a big tree with a shrine, drums that drive the light, lines of prayer flags from tree to tree, and a tent of hand-written flags.
// Metres, y up, x to the right as the picture shows it, z towards the person who looks at it. The middle of the big tree is 0, 0.
// Where things stand comes from measuring the picture, taking its camera to be at eye height (1.6 m). Only the flags have real sizes, from the drawing for the factory.
import { at, box, defineStage, merge, V } from '@stage/core';
import type { CrowdPlan, Kit, Sizes, Stage } from '@stage/core';
import * as T from 'three';
import { drums } from './drums.ts';
import type { Pad } from './drums.ts';
import { cushion, fern, inside, lantern, limb, random, sheet, sitting } from './shapes.ts';
import type { Vec } from './shapes.ts';
import { shrine } from './shrine.ts';
import { show } from './show.ts';
import { tent } from './tent.ts';
import { girth, rgb, tree } from './trees.ts';
import type { Tree } from './trees.ts';

const ORANGE = 0xff8a22, PINK = 0xff3ab0, BLUE = 0x2a5aff, VIOLET = 0xa838ff, TEAL = 0x18d8c0, ROSE = 0xff7a90;
const TENT = { x: 9.1, z: -1.5, turn: -.45 }, DRUMS = [1.4, 8] as const;

/** Every tree but the big one: place, trunk radius, height of the fork, reach, limbs, turns of LED strip, and colours of the turns, the branches and the foot. */
const GROVE: [id: string, name: string, x: number, z: number, r: number, fork: number, reach: number, limbs: number, turns: number, bands: number[], branch: number, foot?: number][] = [
  ['front_left', 'Front tree, left', -3.7, 7.5, .4, 6.4, 3.4, 6, 15, [BLUE, PINK, ORANGE], ORANGE, VIOLET],
  ['front_right', 'Front tree, right', 8.3, 6.5, .4, 6.4, 3.4, 6, 15, [BLUE, PINK, ORANGE], ORANGE, VIOLET],
  ['teal', 'Teal tree', 6.1, -6.5, .27, 4.6, 3, 5, 15, [TEAL, TEAL, 0x20b0ff], 0xffb040, TEAL],
  ['far_left', 'Blue tree, far left', -11.4, -4.5, .3, 5, 3, 5, 15, [BLUE, TEAL], TEAL, TEAL],
  ['back_1', 'Back tree 1', -7.8, -8.5, .26, 4.4, 2.8, 5, 15, [ROSE, PINK, BLUE], VIOLET, PINK],
  ['back_2', 'Back tree 2', -4.5, -12.5, .26, 4.6, 2.8, 5, 15, [BLUE, 0x4a50ff], PINK, BLUE],
  ['back_3', 'Back tree 3', 2.4, -14, .26, 4.6, 2.8, 5, 15, [BLUE, VIOLET], PINK, BLUE],
  ['back_4', 'Back tree 4', 6.6, -12.5, .26, 4.6, 2.8, 5, 15, [PINK, ORANGE, VIOLET], VIOLET, PINK],
  ['behind_left', 'Tree behind the audience, left', -7.5, 16.5, .32, 5.8, 3.2, 5, 15, [VIOLET, BLUE], VIOLET, VIOLET],
  ['behind_right', 'Tree behind the audience, right', 10.5, 15, .32, 5.8, 3.2, 5, 15, [ORANGE, PINK], ORANGE, PINK],
];
/** Lines of flags: from tree to tree, height at both ends (a share of the height of the lines in Setup), and how far the middle hangs down. */
const LINES: [from: string, to: string, a: number, b: number, sag: number][] = [
  // as in the picture
  ['big', 'front_left', 1, .84, .5], ['big', 'far_left', .97, .62, .7], ['big', 'behind_right', 1, 1, .9], ['big', 'teal', .95, .62, .5],
  // our addition: the canopy goes on all the way round
  ['big', 'behind_left', 1.02, .95, .9], ['big', 'front_right', .98, .9, .5], ['big', 'back_1', .96, .7, .6], ['big', 'back_2', .97, .7, .6], ['big', 'back_3', .98, .7, .6], ['big', 'back_4', .96, .7, .6],
  ['front_left', 'behind_left', .84, .9, .6], ['front_left', 'far_left', .8, .62, .7], ['front_right', 'behind_right', .9, .96, .6], ['behind_left', 'behind_right', .93, .98, 1], ['far_left', 'back_1', .64, .68, .4], ['back_1', 'back_2', .66, .66, .4], ['back_2', 'back_3', .66, .66, .5], ['back_3', 'back_4', .66, .66, .4], ['back_4', 'teal', .68, .64, .4],
  ['front_right', 'tent', .92, .98, .5], ['tent', 'teal', .96, .64, .4], ['tent', 'back_4', .97, .7, .6], ['tent', 'behind_right', .98, .97, .9], ['front_right', 'teal', .9, .66, .7], ['far_left', 'back_2', .66, .7, .6], ['front_left', 'back_1', .85, .7, .8], ['behind_left', 'far_left', .92, .64, 1],
];
/** The colours of the flags in the picture, one after another. */
const FLAGS = [0xa838ff, 0x1a8aff, 0xffa01a, 0xff2a3a, 0xb040ff, 0x2a60ff, 0x18c890, 0xff9a1a, 0xff3a5a];

function flags({ prop, line }: Kit, s: Sizes, trees: Record<string, Tree>) {
  let count = 0; const group = 'Prayer flags', pitch = s.flagW + s.flagGap;
  LINES.forEach(([from, to, ha, hb, sag], n) => {
    const A = trees[from], B = trees[to], dir = V(B.x - A.x, 0, B.z - A.z).normalize(), start = (t: Tree, k: number, h: number) => V(t.x, h * s.lines, t.z).addScaledVector(dir, k * (girth(t, h * s.lines) + .05)), a = start(A, 1, ha), b = start(B, -1, hb), N = 40, id = `flags_${n + 1}`;
    const path = Array.from({ length: N + 1 }, (_, i) => a.clone().lerp(b, i / N).add(V(0, -4 * sag * (i / N) * (1 - i / N), 0))), way = [0]; for (let i = 1; i <= N; i++) way.push(way[i - 1] + path[i].distanceTo(path[i - 1]));
    const long = way[N], on = (d: number) => { let i = 1; while (i < N && way[i] < d) i++; return path[i - 1].clone().lerp(path[i], (d - way[i - 1]) / (way[i] - way[i - 1])); };
    const strip = line(id, { label: `Flags, ${A.name.toLowerCase()} to ${B.name.toLowerCase()}`, group, role: 'flag', zone: 'flags', color: FLAGS[n % FLAGS.length], path, pixelsPerMetre: s.flagPpm, data: { line: n, colors: FLAGS.map(rgb) }, strength: .3, tube: { dots: true, radius: .009 } });
    prop(id + '_tape', { group, material: 'tape', shape: limb(path.map(p => p.clone().add(V(0, .012, 0))), path.map(() => .009), 3) });
    const pixels: number[] = [], cloth: [Vec, number, number][] = [], total = Math.max(1, Math.round(long * s.flagPpm)), fit = Math.floor((long - .5) / pitch), first = (long - fit * pitch) / 2, side = V(-dir.z, 0, dir.x);
    for (let i = 0; i < fit; i++) { // each flag hangs from the line and shines with the pixel nearest to its middle
      const d0 = first + i * pitch + s.flagGap / 2, d1 = d0 + s.flagW, p0 = on(d0), p1 = on(d1), swing = .1 * Math.sin(i * .9 + n) + .06 * Math.sin(i * 2.3), px = Math.floor((d0 + d1) / 2 / long * total);
      const at = (q: Vec, u: number, v: number): [Vec, number, number] => [q.clone().add(V(0, -v * s.flagH, 0)).addScaledVector(side, s.flagH * (swing * v * v * 1.6 + (v ? .05 * Math.sin(u * 5 + i) : 0))), u, 1 - v];
      for (const [v0, v1] of [[0, .5], [.5, 1]]) cloth.push(at(p0, 0, v0), at(p0, 0, v1), at(p1, 1, v1), at(p0, 0, v0), at(p1, 1, v1), at(p1, 1, v0));
      pixels.push(...Array(12).fill(px)); count++;
    }
    if (cloth.length) prop(id + '_cloth', { group, material: 'flag', shape: sheet(cloth), fixture: strip.id, pixels, thin: true });
  });
  return count;
}

function sound({ prop, light }: Kit, t: Tree, side: number) { // on both front trees: a speaker and a moving head, turned towards the drums
  const turn = Math.atan2(DRUMS[0] - t.x, DRUMS[1] + 1 - t.z), p = inside(t.x, t.z, turn), r = girth(t, 4), g = 'Sound and moving heads', n = side < 0 ? 'left' : 'right';
  const tilt = (y: number, z: number, a: number) => p(0, y, z).multiply(new T.Matrix4().makeRotationX(a));
  prop('speaker_' + n, { group: g, material: 'speaker', shape: box(.42, .74, .4), at: tilt(3.35, r + .42, .22) }); prop('speaker_grille_' + n, { group: g, material: 'grille', shape: box(.38, .7, .02).translate(0, 0, .205), at: tilt(3.35, r + .42, .22) });
  prop('speaker_bracket_' + n, { group: g, material: 'steel', shape: merge([box(.06, .5, .06).translate(0, 3.4, r + .03), box(.05, .05, .3).translate(0, 3.5, r + .14), new T.TorusGeometry(r + .02, .02, 5, 24).rotateX(Math.PI / 2).translate(0, 3.6, 0), new T.TorusGeometry(r + .02, .02, 5, 24).rotateX(Math.PI / 2).translate(0, 3.15, 0)]), at: p(0, 0, 0) });
  const y = 4.9, z = r + .75, down = .5; prop('head_arm_' + n, { group: g, material: 'steel', shape: merge([box(.09, .09, 1).translate(0, y + .42, r + .45), box(.3, .08, .26).translate(0, y + .33, z), ...[-1, 1].map(k => box(.04, .34, .1).translate(k * .15, y + .13, z))]), at: p(0, 0, 0) });
  prop('head_' + n, { group: g, material: 'gear', shape: new T.CylinderGeometry(.115, .09, .3, 18).rotateX(Math.PI / 2), at: tilt(y, z, down) });
  prop('head_lens_' + n, { group: g, material: 'lens', shape: new T.CircleGeometry(.1, 20).translate(0, 0, .152), at: tilt(y, z, down), fixture: 'moving_head_' + n });
  light('moving_head_' + n, { label: `Moving head, ${n}`, group: g, role: 'head', zone: 'front', color: 0x4a40ff, size: .12, strength: 190, channels: 16, note: 'moving head, 16 channels reserved', at: V(0, 0, .16).applyMatrix4(tilt(y, z, down)) });
  const beam = new T.CylinderGeometry(.09, 1.15, 7.5, 28, 1, true).translate(0, -3.75, 0).rotateX(-Math.PI / 2).translate(0, 0, .16); prop('beam_' + n, { group: g, material: 'beam', shape: beam, at: tilt(y, z, down), fixture: 'moving_head_' + n, pageOnly: true, walkable: true });
}

function build(kit: Kit, s: Sizes) {
  const { prop } = kit, rnd = random(41), [dx, dz] = DRUMS;
  const big: Tree = { id: 'big', name: 'Big tree', group: 'Big tree', x: 0, z: 0, r: s.trunk, fork: s.fork, reach: 5.4, limbs: 9, seed: 5, turns: 17, foot: s.shrineH + .2, bands: [ORANGE, ORANGE, VIOLET], zone: 'crown_left', branch: d => d.x < .12 ? { color: ORANGE, zone: 'crown_left' } : { color: 0xf03aff, zone: 'crown_right' }, leaves: [84, .18] };
  const trees: Record<string, Tree> = { big };
  for (const [id, name, x, z, r, fork, reach, limbs, turns, bands, color, uplight] of GROVE) trees[id] = { id, name, group: id.startsWith('front') ? 'Front trees' : 'Trees round the grove', x, z, r, fork, reach, limbs, turns, bands, uplight, seed: 11 + x * 7 + z | 0, zone: id.startsWith('front') ? 'front' : 'grove', branch: () => ({ color, zone: id.startsWith('front') ? 'front' : 'grove' }), leaves: id.startsWith('front') ? [56, .17] : [32, .2], lit: id.startsWith('front') ? 1 : 2 };
  for (const t of Object.values(trees)) t.seed = Math.abs(t.seed) + 3;
  trees.tent = { ...trees.teal, id: 'tent_tree', name: 'Tree in the tent', x: TENT.x, z: TENT.z, r: .22, fork: s.tentH + .35, reach: 2.8, limbs: 7, seed: 29, turns: 16, bands: [ORANGE, PINK, VIOLET], uplight: undefined, zone: 'tent', branch: d => ({ color: d.x < 0 ? VIOLET : ORANGE, zone: 'tent' }), lit: 1 };
  for (const t of Object.values(trees)) tree(kit, t);
  shrine(kit, { radius: s.shrineR, height: s.shrineH, trunk: s.trunk, fork: s.fork });
  const { shades } = tent(kit, { ...TENT, radius: s.tentR, height: s.tentH }), count = flags(kit, s, trees);
  sound(kit, trees.front_left, -1); sound(kit, trees.front_right, 1);
  const pads = drums(kit, dx, dz);

  // ---- The floor round the drums ----
  const carpets = 'Cushions and carpets';
  prop('circle', { group: 'Stone circle', material: 'mandala', shape: new T.CircleGeometry(2.5, 64).rotateX(-Math.PI / 2), at: at(dx, .012, dz), walkable: true });
  for (const [x, z, a] of [[-1.15, 9.9, .5], [3.75, 10.2, -.45], [-2.1, 5.6, -.3], [5, 6.9, .35]]) prop('carpet', { group: carpets, material: 'rug', shape: box(2.1, .016, 1.4), at: at(x, .012, z, a), walkable: true });
  for (const [x, z, d, m] of [[-.15, 10.35, 1, 'red'], [3.45, 10.95, 1.02, 'lilac'], [4.5, 9.3, 1, 'lilac'], [5.15, 7.2, .8, 'lilac'], [2.9, 5.2, .85, 'red'], [-1.65, 5.5, 1, 'red'], [4.7, 5.8, .95, 'red'], [-2.9, 4.4, .8, 'lilac'], [-2.6, 5.9, .85, 'red'], [-1.9, 11.2, .9, 'lilac']] as const) cushion(kit, x, z, d, 'cushion_' + m, .02);
  [[.87, 11.3], [-2.1, 9.1], [-.7, 5.8], [3.5, 6.2], [5.45, 10.1], [-3.4, 12.4], [7, 12.1], [-3.3, 1.6], [3.4, 2.6]].forEach(([x, z], i) => lantern(kit, `lantern_${i + 1}`, 'Lanterns', x, 0, z, i ? .5 : .56, i * .7));
  sitting(kit, 'writer_left', 'People who write', inside(-1.05, 9.8, 1.25), { top: 'cloth_grey', legs: 'cloth_dark', hair: 'hair_dark' }, .36, .05); sitting(kit, 'writer_right', 'People who write', inside(3.4, 10.05, -2.3), { top: 'cloth_rose', legs: 'cloth_dark', hair: 'hair_brown', long: true }, .3, .05);
  prop('flags_to_write', { group: 'People who write', material: 'paper', shape: merge([[-.45, .035, 10.1, 1.2], [2.8, .035, 9.75, -.6], [2.45, .035, 9.95, .2]].map(([x, y, z, a]) => new T.PlaneGeometry(s.flagW * 1.6, s.flagH * 1.6).rotateX(-Math.PI / 2).rotateY(a).translate(x, y, z))) });

  // ---- The sign ----
  const p = inside(6.35, 9.4, -.38), lean = p(0, 1.24, 0).multiply(new T.Matrix4().makeRotationX(-.1)), sign = 'Sign';
  prop('sign_board', { group: sign, material: 'copper', shape: merge([box(.92, .07, .06).translate(0, .7, 0), box(.92, .07, .06).translate(0, -.7, 0), box(.07, 1.47, .06).translate(-.425, 0, 0), box(.07, 1.47, .06).translate(.425, 0, 0), box(.8, 1.36, .02).translate(0, 0, -.01)]), at: lean });
  prop('sign_text', { group: sign, material: 'sign', shape: new T.PlaneGeometry(.79, 1.34).translate(0, 0, .006), at: lean, flatLight: true });
  prop('sign_legs', { group: sign, material: 'wood_dark', shape: merge([limb([V(-.36, 2.1, -.12), V(-.46, 0, .14)], [.025, .025], 6), limb([V(.36, 2.1, -.12), V(.46, 0, .14)], [.025, .025], 6), limb([V(0, 2, -.13), V(0, 0, -.75)], [.025, .025], 6)]), at: p(0, 0, 0) });

  // ---- Plants at the front trees ----
  for (const t of [trees.front_left, trees.front_right]) for (let i = 0; i < 13; i++) { const a = rnd() * 2 * Math.PI, d = .8 + rnd() * .9; prop('fern', { group: 'Plants', material: 'fern', shape: fern(.45 + .5 * rnd(), 11, rnd), at: at(t.x + Math.sin(a) * d, 0, t.z + Math.cos(a) * d), thin: true }); }
  kit.block([-s.shrineR, s.shrineR], [0, s.shrineH], [-s.shrineR, s.shrineR]);
  return { focus: V(dx, .8, dz), shades, plan: { pads, flags: count } };
}

const crowd = (): CrowdPlan => {
  const ok = (x: number, z: number) => Math.hypot(x - TENT.x, z - TENT.z) > 5.4 && Math.hypot(x, z) > 3.4;
  return { max: 20, areas: [{ count: 12, gap: 1.3, kind: 'floor', x: [-10, 5], z: [-12, -3.6], ok }, { count: 5, gap: 2, kind: 'far', x: [-12, 12], z: [-17, -10], ok }], chat: { count: 4, x: [-10, 5], z: [-9, 0], ok }, focus: [0, 0], keepClear: [[1.8, 17.5], [1.4, 12], [-3, -6.5], [-1.2, -7], [.8, -7.2], [2.2, -6.6]] /* the picture, the drums, and the demo's view past the big tree in the morning */ };
};

export interface Plan { pads: Pad[]; flags: number }
export default defineStage<Plan>({
  id: 'prayer-tree', title: 'Prayer grove', marker: 'Prayer grove',
  sizes: [
    ['flagW', 'Flag, width', .15, .05, 1, .01, 'factory drawing'],
    ['flagH', 'Flag, height', .22, .05, 1.5, .01, 'factory drawing'],
    ['flagGap', 'Gap between flags', .025, 0, .5, .005, 'factory drawing'],
    ['flagPpm', 'Flag lines, LED pixels per metre', 5, 1, 60, 1, 'LED garland picture: one every 20 cm'],
    ['treePpm', 'Trees and tent, LED pixels per metre', 20, 1, 60, 1, 'our guess'],
    ['lines', 'Flag lines, height at the big tree', 5.5, 3, 7, .1, 'measured in the picture'],
    ['trunk', 'Big tree, radius of the trunk', .6, .3, 1.2, .05, 'measured in the picture'],
    ['fork', 'Big tree, height of the first branches', 6.3, 4, 9, .1, 'measured in the picture'],
    ['shrineR', 'Shrine platform, radius', 2.2, 1.6, 3.2, .1, 'measured in the picture'],
    ['shrineH', 'Shrine platform, height', .72, .2, 1.2, .02, 'measured in the picture'],
    ['tentR', 'Prayer tent, radius', 4.1, 2.5, 6, .1, 'measured in the picture'],
    ['tentH', 'Prayer tent, height', 5.2, 3.5, 7, .1, 'measured in the picture'],
  ],
  zones: [
    { id: 'crown_left', haze: true, ambient: .12 },
    { id: 'crown_right', haze: true, ambient: .12, dust: true },
    { id: 'front', haze: 'split', ambient: .5 },
    { id: 'flags', ambient: .3 },
    { id: 'tent', haze: true, ambient: .05 },
    { id: 'grove', haze: true, ambient: .12 },
    { id: 'shrine' },
    { id: 'drums' },
  ],
  paint: {
    bark: 0x6a4a36, leaf: 0x8a9a3e, fern: 0x6a8a3a, flag: 0xf4f2ee, tape: 0x0c0c0e, prayers: 0x6a3a8a, stones: 0x8a7464, slab: 0x9a8674, soil: 0x3a281c, bronze: 0xc8842e, bronze_dark: 0x8a5420, halo: 0xe0a040, wax: 0xf0e0c0, flame: 0xffb050, copper: 0x9a5426, lantern: 0xffb458,
    wood: 0xa85a24, wood_dark: 0x4a2c1a, gear: 0x16161c, steel: 0x1c1a20, speaker: 0x17151a, grille: 0x0d0c0f, lens: 0xffffff, drum_head: 0xe8e4f0, screen: 0x3a4ac0, mandala: 0x8a7a70, rug: 0x7a3a3a, paper: 0xf0ece4, sign: 0x1c1026, cushion_red: 0xa83a34, cushion_lilac: 0xa88ab0,
    skin: 0xa8704a, hair_dark: 0x1c1410, hair_brown: 0x4a2c1a, cloth_grey: 0x6a6470, cloth_dark: 0x2c2a30, cloth_rose: 0xa85a5a, cloth_sand: 0xb89a74, cloth_teal: 0x3a7a78, cloth_blue: 0x34486a,
  },
  pixelsPerMetre: s => s.treePpm,
  build, show, crowd,
  words: { poles: 'Tree wraps' },
  views: {
    'The picture': { at: [1.8, 1.6, 17.5], look: [1.8, 2.8, 0], fov: 39.7 },
    Shrine: { at: [.9, 1.6, 6.6], look: [0, 1.95, 0], fov: 44 },
    Drums: { at: [1.5, 1.75, 11.2], look: [1.2, 1.35, 4], fov: 52 },
    'Prayer tent': { at: [4.6, 1.6, 7.4], look: [8.8, 2.1, -1], fov: 50 },
    'Inside the tent': { at: [7.72, 1.45, 1.35], look: [9.7, 1.3, -2.8], fov: 70 },
    'Under the flags': { at: [-2.4, 1.5, 10.8], look: [2.4, 4.9, 2], fov: 62 },
    'From above': { at: [2.4, 17, 20], look: [1.7, 0, 1.6], fov: 52 },
  },
});
export type Grove = Stage<Plan>;
