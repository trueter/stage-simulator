// The light programs of the stage page, for the app: app.ts packs this file and everything it needs into Content/Data/demos.js, and Source/StageApp/DemoPlayer runs it in the JavaScript engine of macOS or Windows.
import { run, tentVideo } from '@stage/lights';
import type { Pixel } from '@stage/lights';
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts';

/** One light: what all its pixels have in common, and lists of what differs. at: the red channel of each pixel in a frame, or -1. */
export interface PackedLight { count: number; same: Record<string, unknown>; differ: Record<string, number[]>; at: number[] }

const LONG = 24, FADE = 2.5; // seconds: how long each program plays when all come in turn, and how long one takes to turn into the next
const NOT_A_SHOW = ['Pixel test', 'Lights off'], programs = show.programs; // these two only play when somebody picks them, or in the demo flight
const inTurn = programs.map((_, i) => i).filter(i => !NOT_A_SHOW.includes(programs[i].name));

export const names = ['All in turn', ...programs.map(p => p.name)];

let px: Pixel[] = [], at: number[] = [], buf = new Uint8Array(0), from = 0, to = 0, since = -Infinity, last = -Infinity;
const spill = new Float32Array(24);
const tent = new Float32Array(11), tentBytes = new Uint8Array(tent.buffer); // what Tent in DemoScript.h holds

export function begin(lights: PackedLight[]) {
  px = []; at = [];
  const all = new Set<string>(); for (const l of lights) for (const k of [...Object.keys(l.same), ...Object.keys(l.differ)]) all.add(k); // not flatMap, which Windows' engine does not know
  const keys = [...all].sort();
  for (const l of lights) for (let i = 0; i < l.count; i++) {
    const p: Record<string, unknown> = {}; for (const k of keys) p[k] = k in l.differ ? l.differ[k][i] : l.same[k]; // all in the same order: the engine is then twice as fast
    px.push(p as unknown as Pixel); at.push(l.at[i]);
  }
  buf = new Uint8Array(px.length * 4); from = to = 0; since = -Infinity;
}

/** Fills a frame, with the channels as tools/bridge sends them, and after them what shows on the tent. choice: a number from names. t: seconds, which only go up or stand still. Gives back which program shows. */
export function draw(choice: number, t: number, frame: Uint8Array): number {
  const next = choice > 0 ? choice - 1 : inTurn[Math.floor(t / LONG) % inTurn.length];
  if (since === -Infinity) { from = to = next; since = t - FADE; } else if (next !== to) { from = to; to = next; since = t === last ? t - FADE : t; } // no time to fade while it stands still
  last = t;
  const k = Math.min(1, (t - since) / FADE);
  const m = k * k * (3 - 2 * k), video = tentVideo(programs[from], programs[to], m, t);
  run(px, programs[from], programs[to], m, t, 1, buf, spill); tent.set(video.colours); tent[9] = video.strength; tent[10] = video.speed; frame.set(tentBytes, frame.length - tentBytes.length);
  for (let i = 0; i < px.length; i++) { const a = at[i]; if (a >= 0) { frame[a] = buf[i * 4]; frame[a + 1] = buf[i * 4 + 1]; frame[a + 2] = buf[i * 4 + 2]; } }
  return to + 1;
}
