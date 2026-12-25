// The measured drawing for the app's plan mode, from the same source as the Plan tab of the stage page. app.ts writes it to Content/Data/plan.txt.
// Plain lines of text, one thing each, so that Source/StageApp/Plan can read them without Unreal: a word that says what it is, then its values.
import type { Vector3 } from 'three';
import { drawnParts, readings, SHEETS } from '@stage/core';
import type { DrawingSheet, Stage } from '@stage/core';

/** Tenths of a millimetre are plenty. */
const list = (n: ArrayLike<number>) => Array.from(n, v => String(+v.toFixed(4) || 0)).join(' ');
const color = (c: number) => c.toString(16).padStart(6, '0');

export function planText(title: string, st: Stage) {
  const { def, sizes } = st, plan = def.drawing; if (!plan) throw new Error(`${def.id} has no drawing.`);
  const out = [`title ${title}`, `date ${plan.date}`, `first ${plan.first.join(' ')}`], { solids, lines } = drawnParts(def, st, sizes);
  for (const [id, { name, hint }] of Object.entries(SHEETS)) out.push(`sheet ${id} ${list(plan.box[id as DrawingSheet])} ${name}`, `hint ${hint}`);
  for (const [id, words] of Object.entries(plan.names)) for (const [text, ...at] of words) out.push(`word ${id} ${list(at)} ${text}`);
  let part = '';
  for (const d of readings(plan.measure(st, sizes))) {
    if (d.part !== part) out.push(`part ${part = d.part}`);
    out.push(`reading ${d.code} ${d.kind} ${d.name}`, `says ${d.text}`, `why ${d.why}`);
    for (const [id, points] of Object.entries(d.at)) out.push(`at ${id} ${list(points.flatMap((p: Vector3) => p.toArray()))}`);
  }
  for (const { geo, tone, side, width, edges } of solids) out.push(`solid ${color(plan.tones[tone])} ${side} ${width}`, `faces ${list((geo.index ? geo.toNonIndexed() : geo).attributes.position.array)}`, `edges ${list(edges)}`);
  for (const l of lines) out.push(`lines ${color(l.color)} ${l.width} ${l.dash ?? 0} ${l.snaps ? 1 : 0} ${l.only?.join(',') ?? 'all'}`, `through ${list(l.points)}`);
  return out.join('\n') + '\n';
}
