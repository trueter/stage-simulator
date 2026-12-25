// What a stage's measured drawing consists of, ready to draw. The page and the Unreal app draw the same.
import * as T from 'three';
import { defaults } from './build.ts';
import type { DrawingRow, DrawingSheet, Stage, StageDefinition } from './types.ts';

/** The sheets of the drawing, with what they say about themselves. */
export const SHEETS: Record<DrawingSheet, { name: string; hint: string }> = {
  plan: { name: 'Plan', hint: 'From above, audience at the bottom' }, front: { name: 'Front', hint: 'Seen from the audience' },
  side: { name: 'Side', hint: 'Cut down the middle, audience on the right' }, '3d': { name: '3D', hint: 'Drag to turn' },
};
/** Edges between faces that meet at a smaller angle than this, in degrees, are not drawn. */
const CREASE = 28;

/** A measurement with its number as it is written in the drawing. */
export interface Reading { code: string; name: string; part: string; kind: 'given' | 'est' | 'clash'; why: string; at: NonNullable<DrawingRow[4]>; v: number; text: string }

/** Turns a stage's list of measurements into numbers with their labels. */
export function readings(rows: DrawingRow[]) {
  let part = ''; const D: Reading[] = [];
  for (const [code, name, kind, why = '', at = {}, fixed, alt] of rows) { if (!kind) { part = name; continue; } const q = Object.values(at)[0], v = fixed ?? q[0].distanceTo(q[1]); D.push({ code, name, part, kind, why, at, v, text: typeof alt === 'string' ? alt : (kind === 'est' ? '≈' : '') + v.toFixed(2) + (alt ? ' ≠ ' + alt.toFixed(2) : '') }); }
  return D;
}

/** A body with its edges, as pairs of points in one long list. side: -1 left, 1 right, 0 both. The side view is cut down the middle and leaves out the left. */
export interface DrawnSolid { geo: T.BufferGeometry; tone: string; side: number; width: number; edges: ArrayLike<number> }
/** Lines as pairs of points in one long list. only: the sheets that have them. snaps: measuring by hand can catch their ends. */
export interface DrawnLines { points: ArrayLike<number>; width: number; color: number; dash?: number; only?: DrawingSheet[]; snaps?: boolean }

/** Everything there is to draw, apart from the measurements. */
export function drawnParts(def: StageDefinition, st: Stage, S = defaults(def)): { solids: DrawnSolid[]; lines: DrawnLines[] } {
  const plan = def.drawing!, solids: DrawnSolid[] = [], lines: DrawnLines[] = [];
  const solid = (geo: T.BufferGeometry, tone: string, side: number, width = 1.3) => solids.push({ geo, tone, side, width, edges: new T.EdgesGeometry(geo, CREASE).attributes.position.array });
  for (const { geo, tone, side, width } of plan.solids?.(st, S) ?? []) solid(geo, tone, side ?? 0, width);
  for (const m of st.meshes) { const part = plan.parts.find(([name]) => name.test(m.name)); if (!part) continue; m.geo.computeBoundingBox(); const b = m.geo.boundingBox!; solid(m.geo, part[1], b.max.x < -.3 && part[2] !== 'whole' ? -1 : b.min.x > .3 ? 1 : 0); }
  // ground grid: one square is one metre
  const grid: number[] = [], bold: number[] = []; for (let i = -14; i <= 14; i++) (i % 5 ? grid : bold).push(i, 0, -14, i, 0, 14, -14, 0, i, 14, 0, i);
  lines.push({ points: grid, width: .6, color: 0xe3e9ee, only: ['plan', '3d'] }, { points: bold, width: .9, color: 0xcdd7df, only: ['plan', '3d'] }, { points: [-40, 0, 0, 40, 0, 0], width: 1.6, color: 0x20262c, only: ['front'] }, { points: [0, 0, -40, 0, 0, 40], width: 1.6, color: 0x20262c, only: ['side'] }, { points: [0, .01, -13, 0, .01, 12.4], width: .9, color: 0x7f8d99, dash: .35, only: ['plan'] });
  for (const l of plan.lines?.(st, S) ?? []) lines.push({ ...l, snaps: true });
  return { solids, lines };
}
