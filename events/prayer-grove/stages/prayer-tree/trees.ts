// The trees: trunk, crown and leaves, and the LED strips wound round the trunk and laid along the branches.
import { at, V } from '@stage/core';
import type { Kit } from '@stage/core';
import type * as T from 'three';
import { curve, leaves, limb, random } from './shapes.ts';
import type { Vec } from './shapes.ts';

export interface Tree {
  id: string; name: string; group: string;
  x: number; z: number;
  /** Radius of the trunk at chest height, height where the branches begin, and how far they reach. */
  r: number; fork: number; reach: number;
  limbs: number; seed: number;
  /** Turns of the strip round the trunk, from the fork down to a height above the ground. */
  turns: number; foot?: number;
  /** Colours of the turns, from the top down, again and again. */
  bands: number[];
  zone: string;
  /** Colour and zone of the strip along a branch, by the direction it grows in. */
  branch(direction: Vec): { color: number; zone: string };
  /** Leaves in a tuft, and their size. */
  leaves: [number, number];
  /** Branches that carry a strip: every one, or every second. */
  lit?: number;
  uplight?: number;
}

export const rgb = (c: number) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
/** Radius of a trunk at a height: it widens at the foot. */
export const girth = ({ r, fork }: Pick<Tree, 'r' | 'fork'>, y: number) => r * (1.06 - .22 * y / fork + .5 * Math.exp(-y / .45));

export function tree({ prop, line, light }: Kit, t: Tree) {
  const { id, name, group, x, z, r, fork, reach, turns, foot = .35 } = t, rnd = random(t.seed), here = at(x, 0, z);
  // trunk, with roots
  const heights = Array.from({ length: 15 }, (_, i) => fork * 1.03 * (i / 14) ** 1.5), bow = (y: number) => V(Math.sin(y * .7 + t.seed) * .05, y, Math.cos(y * .6 + t.seed) * .05);
  prop(id + '_trunk', { group, material: 'bark', shape: limb(heights.map(bow), heights.map(y => girth(t, y)), 18, (y, a) => 1 + .24 * Math.exp(-y / .4) * Math.cos(a * 5 + t.seed) + .03 * Math.sin(a * 7 + y * 2)), at: here });

  // the strip round it: from the fork down, one turn after another in the colours of the bands
  const steps = turns * 18, top = fork - .15, wound = Array.from({ length: steps + 1 }, (_, i) => { const u = i / steps, y = top + (foot - top) * u, a = u * turns * 2 * Math.PI + t.seed, k = girth(t, y) * (1 + .24 * Math.exp(-y / .4)) + .03, c = bow(y); return V(x + c.x + Math.cos(a) * k, y, z + c.z + Math.sin(a) * k); });
  line(id + '_wrap', { label: `${name}, round the trunk`, group, role: 'pole', zone: t.zone, color: t.bands[0], color2: t.bands[1 % t.bands.length], path: wound, wrap: turns, note: `pixel strip, ${turns} turns round the trunk`, data: { bands: t.bands.map(rgb) }, strength: .13, tube: { dots: true, radius: .024 } });
  if (t.uplight !== undefined) for (const s of [-1, 1]) light(`${id}_uplight_${s < 0 ? 1 : 2}`, { label: `${name}, light at the foot ${s < 0 ? 1 : 2}`, group, role: 'uplight', zone: t.zone, color: t.uplight, size: .05, strength: 4, at: V(x + s * (r * 1.6 + .5), .1, z + r * 1.6 + .5), tube: { stub: true, radius: .03 } });

  // branches
  const wood: T.BufferGeometry[] = [], tufts: { at: Vec; strip: string; along: number }[] = [];
  const grow = (from: Vec, angle: number, rise: number, length: number, thick: number, n = 6) => {
    const p = [from.clone()], dir = V(Math.cos(angle) * Math.cos(rise), Math.sin(rise), Math.sin(angle) * Math.cos(rise));
    for (let i = 0; i < n; i++) { p.push(p[i].clone().addScaledVector(dir, length / n)); dir.x += (rnd() - .5) * .42; dir.z += (rnd() - .5) * .42; dir.y += (rnd() - .5) * .3 - .07; dir.normalize(); }
    const path = curve(p, n + 2), radii = path.map((_, i) => thick * (1 - .82 * i / (path.length - 1))); wood.push(limb(path, radii, thick > .07 ? 7 : 4)); return { path, radii, dir };
  };
  for (let i = 0; i < t.limbs; i++) {
    const a = (i + (rnd() - .5) * .5) / t.limbs * 2 * Math.PI, main = grow(bow(fork - .12).add(V(Math.cos(a) * r * .3, 0, Math.sin(a) * r * .3)), a, .95 - .45 * rnd(), reach * (.85 + .3 * rnd()), r * .42), out = V(Math.cos(a), 0, Math.sin(a)), { color, zone } = t.branch(out), strip = `${id}_branch_${i + 1}`, lit = i % (t.lit ?? 1) === 0;
    if (lit) line(strip, { label: `${name}, branch ${i + 1}`, group, role: 'tree', zone, color, path: main.path.map((p, k) => p.clone().add(V(x, -main.radii[k] - .012, z))), data: { branch: i }, strength: .4, tube: { dots: true, radius: .018 } });
    const near = lit ? strip : id + '_wrap';
    for (const [share, side] of [[.42, 1], [.62, -1], [.8, 1]]) {
      const k = Math.round(share * (main.path.length - 1)), sub = grow(main.path[k], a + side * (.5 + .6 * rnd()), .25 + .5 * rnd(), reach * (.42 + .22 * rnd()), main.radii[k] * .62, 4);
      tufts.push({ at: sub.path[3], strip: near, along: lit ? share : .05 }, { at: sub.path.at(-1)!, strip: near, along: lit ? Math.min(1, share + .15) : 0 });
    }
    tufts.push({ at: main.path.at(-1)!, strip: near, along: lit ? 1 : 0 }, { at: main.path[Math.round(main.path.length * .7)].clone().add(V(0, .4, 0)), strip: near, along: lit ? .7 : .1 });
  }
  wood.forEach((shape, i) => prop(`${id}_wood_${i + 1}`, { group, material: 'bark', shape, at: here }));
  const [count, size] = t.leaves;
  tufts.forEach((tuft, i) => { // each leaf glows a little with a pixel nearby on its branch
    const pixels = Array.from({ length: count }, () => { const p = Math.max(0, Math.floor((tuft.along + (rnd() - .5) * .3) * reach * 18)); return Array(6).fill(p); }).flat();
    prop(`${id}_leaves_${i + 1}`, { group, material: 'leaf', shape: leaves(reach * .16 + .26, count, size, rnd), at: at(tuft.at.x + x, tuft.at.y, tuft.at.z + z), fixture: tuft.strip, pixels, thin: true, flatLight: true });
  });
}
