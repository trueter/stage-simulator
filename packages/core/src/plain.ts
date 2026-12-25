// The plain round the stage: where its streets are, and its dry grass. Nothing here draws, so every version of the stage can use it.
import { siteToStage } from './sky.ts';
import type { Placement, Point2, Site } from './types.ts';

/** Two square pictures say how much of a spot is street: a sharp one round the stage and a wide one for the whole city. Metres across, and pixels. */
export const STREET_NEAR = { size: 340, pixels: 1024 }, STREET_WIDE = { size: 3000, pixels: 2048 };
/** A street is drawn in layers, one over the other: how many times its width, and how much street that is, from 0 to 255. */
export const STREET_EDGE = [[1.25, 60], [1.08, 125], [.92, 190], [.76, 255]] as const;
/** In the sharp picture wheels have worn two tracks: this wide together, with a ridge this wide between them. In widths of the street. */
export const STREET_WORN = .66, STREET_RIDGE = .38;
/** In the wide picture streets are wider, and no layer is thinner than so many pixels, or it could not be seen. */
export const STREET_WIDER = 1.35, STREET_LEAST = 2.6;

/** width, and the street as a chain of curves: x and z of the beginning, of two points that pull at it, and of the end. */
export interface Street { width: number; curves: number[][] }

export interface Streets {
  lines: Street[];
  /** Where the wide picture has its middle, in metres on the stage. */
  middle: Point2;
  /** Is there street at this spot? */
  on(x: number, z: number): boolean;
}

/** The streets of the site, seen from the stage. */
export function streetsOf(site: Site, placement: Placement): Streets | null {
  if (!site.streets) return null;
  const onStage = siteToStage(placement), lines = site.streets.lines.map(([width, ...p]): Street => {
    const at = Array.from({ length: p.length / 2 }, (_, i) => onStage(p[2 * i], p[2 * i + 1])), n = at.length, P = (i: number) => at[Math.max(0, Math.min(n - 1, i))];
    return { width, curves: Array.from({ length: n - 1 }, (_, i) => { const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return [...b, b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, ...c]; }) };
  });
  const reach = STREET_NEAR.size / 2, near = lines.flatMap(({ width, curves }) => streetPoints(curves).map(p => ({ p, half: width * STREET_EDGE[0][0] / 2 }))).filter(({ p: [ax, az, bx, bz], half }) => Math.min(ax, bx) - half < reach && Math.max(ax, bx) + half > -reach && Math.min(az, bz) - half < reach && Math.max(az, bz) + half > -reach);
  return { lines, middle: onStage(...site.streets.centre), on: (x, z) => near.some(({ p, half }) => awayFrom(p, x, z) < half) };
}

/** Curves as straight pieces of a metre or two: x and z of both ends. */
export function streetPoints(curves: number[][]) {
  return curves.flatMap(([ax, az, bx, bz, cx, cz, dx, dz]) => {
    const n = Math.max(1, Math.ceil(Math.hypot(dx - ax, dz - az) / 2)), at = (i: number) => { const t = i / n, s = 1 - t, k = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [k[0] * ax + k[1] * bx + k[2] * cx + k[3] * dx, k[0] * az + k[1] * bz + k[2] * cz + k[3] * dz]; };
    return Array.from({ length: n }, (_, i) => [...at(i), ...at(i + 1)]);
  });
}
/** From a spot to a straight piece, in metres. */
export function awayFrom([ax, az, bx, bz]: number[], x: number, z: number) {
  const ux = bx - ax, uz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
  return Math.hypot(x - ax - k * ux, z - az - k * uz);
}

/** Colour of dry grass, for a shade of 1. */
export const GRASS = [.95, .78, .5];
const TUFTS = 1500, BLADES = 16;

/** One tuft, a metre tall: three corners for each blade with x, y and z, the direction they face, and their shade. Then every tuft on the plain: x, z, how far it is turned (radians), its size. */
export function grass(streets: Streets | null) {
  const at: number[] = [], facing: number[] = [], shade: number[] = []; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < BLADES; i++) { const a = r() * 6.2832, l = .5 + r() * .5, e = .35 + r() * .9, x = Math.cos(a), z = Math.sin(a), b = .05, k = .75 + r() * .35; at.push(-z * b, 0, x * b, z * b, 0, -x * b, x * l * Math.cos(e), l * Math.sin(e), z * l * Math.cos(e)); for (let j = 0; j < 3; j++) { facing.push(x * .4, .9, z * .4); shade.push(j < 2 ? .5 : k); } }
  const tufts: [x: number, z: number, turn: number, size: number][] = [];
  while (tufts.length < TUFTS) { const d = 14 + 105 * r() ** 1.7, a = r() * 6.2832, x = Math.cos(a) * d, z = Math.sin(a) * d + 2; if (Math.abs(x) < 12 && z > -8 && z < 19 || streets?.on(x, z)) continue; const k = .1 + .24 * r() ** 2; tufts.push([x, z, r() * 6, k]); }
  return { at, facing, shade, tufts };
}
/** A tuft is this many times wider than its size. */
export const GRASS_WIDE = 1.3;
