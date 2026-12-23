// Ways to light the prayer flags: what shines on them, how it moves, and in which colours. They work on top of any light program.
// The plan and the exported files have the garland. The others are there to compare: they show what each kind of lamp can do and what it cannot.
import type { Program } from '@stage/core';
import { VIOLET, exp, fract, hash, hue, max, sin, wave } from '@stage/lights';
import type { Colour, Pixel } from '@stage/lights';

/** cloth: how much of the light comes from the strip above, evenly from behind, from below, and as ink that answers to black light. */
type Cloth = [above: number, even: number, below: number, ink: number];
export const SOURCES: Record<string, { cloth: Cloth; lamps?: true }> = {
  'LED garland': { cloth: [1, 0, 0, 0] },
  'A light in every flag': { cloth: [0, 1.15, 0, 0] },
  Floodlights: { cloth: [0, 0, 2.3, 0], lamps: true },
  'Black light': { cloth: [0, 0, 0, 1.6], lamps: true },
};
/** Where the twelve lamps on the ground stand, for floodlights and black light. */
export const LAMPS: [x: number, z: number][] = [[-5.7, 12.4], [-.6, 15.2], [5.6, 13.6], [9.8, 10.6], [-6.2, 5.2], [-7.9, .2], [-6.9, -6.3], [-1.4, -10], [3.6, -9.4], [5.1, -7.8], [3.5, 3.4], [9.6, 4.1]];

export const AS_PROGRAM = 'As the program';
const LINES = 27;
/** How bright a flag is, 0 to 1, by its place and the time. */
const MOVES: Record<string, ((p: Pixel, t: number) => number) | undefined> = {
  Still: () => 1,
  Wave: (p, t) => .12 + .88 * wave(p.s * .11 - t * .3 + p.data.line * .13) ** 1.6,
  Chase: (p, t) => .06 + .94 * exp(-fract(t * .16 - p.s * .07 + p.data.line * .37) * 3.4),
  'From the drums': (p, t) => .08 + .92 * wave(p.r * .13 - t * .3) ** 3,
  Wind: (p, t) => .15 + .85 * max(0, .5 + .5 * sin(p.x * .55 - t * .9 + 1.4 * sin(p.z * .4 + t * .35)) * (.6 + .4 * sin(p.z * .8 - t * .5))) ** 1.5,
  Breathe: (_, t) => .18 + .82 * wave(t * .11) ** 1.4,
  'Line by line': (p, t) => .07 + .93 * exp(-(((t * 1.1 - p.data.line) % 9 + 9) % 9) * .36),
  Sparkle: (p, t) => { const h = hash(p.id * 2.3); return .22 + .78 * max(0, sin(t * (.6 + h) + h * 60)) ** 14; },
};
export const PATTERNS = [AS_PROGRAM, ...Object.keys(MOVES)];

/** The colours of the flags, one after another along each line. */
export const COLOURS: Record<string, number[][] | undefined> = {
  'Five elements': [[.06, .22, 1], [.85, .85, 1], [1, .05, .05], [.04, .8, .16], [1, .72, .04]],
  Rainbow: Array.from({ length: 24 }, (_, i) => { const o = [0, 0, 0]; hue(o, i / 24); return o; }),
  'Warm white': [[1, .62, .28]],
  Sunset: [[1, .5, .05], [1, .22, .12], [1, .1, .4], [.6, .12, .9], [1, .1, .4], [1, .22, .12]],
  Moonlight: [[.35, .55, 1], [.7, .82, 1], [.2, .35, 1]],
  Forest: [[.05, .8, .3], [.4, .9, .1], [.02, .7, .65], [.9, .75, .1]],
};
export const ONE_COLOUR = 'One colour', PALETTES = [AS_PROGRAM, ...Object.keys(COLOURS), ONE_COLOUR];

export interface FlagLook { source: string; pattern: string; palette: string; one: number[] }
export const PLANNED: FlagLook = { source: 'LED garland', pattern: AS_PROGRAM, palette: AS_PROGRAM, one: [1, .35, .7] };
/** What the page has set: the look, the look before it that is still fading out, how far the fade is, and the sliders. */
export const flagLight = { look: PLANNED, was: PLANNED, fade: 1, speed: 1, level: 1, clock: 0 };
const FADE = 1.5; // seconds
export function chooseFlags(look: FlagLook, quick = false) { const s = flagLight; if (s.fade > .5) { s.was = s.look; s.fade = 0; } s.look = look; if (quick) s.fade = 1; }
export function stepFlags(dt: number, speed = flagLight.speed) { flagLight.clock += dt * speed; flagLight.fade = Math.min(1, flagLight.fade + dt / FADE); }
const into = () => flagLight.fade ** 2 * (3 - 2 * flagLight.fade);
/** How the cloth gets its light now. */
export function cloth(): Cloth { const k = into(), a = SOURCES[flagLight.was.source].cloth, b = SOURCES[flagLight.look.source].cloth; return b.map((v, i) => a[i] + (v - a[i]) * k) as Cloth; }

/** The light on one flag as its own light would make it, over the colour o of the program. */
function own({ pattern, palette, one }: FlagLook, p: Pixel, o: Colour) {
  const { level, clock } = flagLight, move = MOVES[pattern], colours = palette === ONE_COLOUR ? [one] : COLOURS[palette];
  if (colours) { const k = move ? 1 : max(o[0], o[1], o[2]), c = colours[(p.i + p.data.line * 4) % colours.length]; for (let i = 0; i < 3; i++) o[i] = c[i] * k; }
  const k = level * (move ? move(p, clock) : 1); for (let i = 0; i < 3; i++) o[i] *= k;
}

// ---- Lamps on the ground ----
// A lamp lights every flag near it in one colour, so patterns run from lamp to lamp and not from flag to flag.
let lampAt: Pixel[] = []; const reach = new WeakMap<Pixel, [lamp: number, share: number][]>();
/** The stage has been built: finds the flag above each lamp, and how far each lamp reaches. */
export function placeLamps(pixels: Pixel[]) {
  const flags = pixels.filter(p => p.role === 'flag'), away = (p: Pixel, [x, z]: [number, number]) => Math.hypot(p.x - x, p.z - z);
  lampAt = flags.length ? LAMPS.map((l, i) => { const p = flags.reduce((a, b) => away(b, l) < away(a, l) ? b : a), line = Math.round(i * LINES / LAMPS.length); return { ...p, data: { ...p.data, line } }; }) /* 'Line by line' goes from lamp to lamp */ : [];
  for (const p of flags) { const w = LAMPS.map((l, i): [number, number] => [i, 1 / (1 + (away(p, l) / 2.4) ** 2) ** 2]), all = Math.max(.3, w.reduce((a, b) => a + b[1], 0)); reach.set(p, w.map(([i, v]): [number, number] => [i, v / all]).filter(v => v[1] > .02)); }
}
interface Lit { t: number; clock: number; light: Colour[] }
const lit = new WeakMap<FlagLook, Map<Program, Lit>>(), latest = new WeakMap<FlagLook, Colour[]>();
function lamps(look: FlagLook, program: Program, t: number, beats: Beats): Colour[] {
  let by = lit.get(look); if (!by) lit.set(look, by = new Map()); const { clock } = flagLight, had = by.get(program); if (had && had.t === t && had.clock === clock) return had.light;
  const light = lampAt.map(p => { const o: Colour = [0, 0, 0]; program.f(p, t, o); own(look, p, o); beats(p, o); return o; }); by.set(program, { t, clock, light }); latest.set(look, light); return light;
}

type Beats = (p: Pixel, o: Colour) => void;
function shine(look: FlagLook, program: Program, p: Pixel, t: number, o: Colour, beats: Beats) {
  const { lamps: fromLamps, cloth } = SOURCES[look.source]; if (!fromLamps) { own(look, p, o); beats(p, o); return; }
  const light = lamps(look, program, t, beats), near = reach.get(p) ?? []; let r = 0, g = 0, b = 0; for (const [i, w] of near) { const c = light[i]; if (c) { r += c[0] * w; g += c[1] * w; b += c[2] * w; } }
  if (!cloth[3]) { o[0] = r; o[1] = g; o[2] = b; return; }
  // black light is only brighter or darker; the colour comes from the ink on the flag
  const k = max(r, g, b), ink = look.palette === ONE_COLOUR ? [look.one] : COLOURS[look.palette] ?? p.data.colors, c = ink[(p.i + p.data.line * 4) % ink.length]; for (let i = 0; i < 3; i++) o[i] = c[i] * k;
}
const before: Colour = [0, 0, 0];
/** Lights a flag the chosen way. o holds the colour of the program; beats adds what people drum. */
export function lightFlag(program: Program, p: Pixel, t: number, o: Colour, beats: Beats) {
  const { was, look, fade } = flagLight; if (fade === 1) return shine(look, program, p, t, o, beats);
  for (let i = 0; i < 3; i++) before[i] = o[i]; shine(was, program, p, t, before, beats); shine(look, program, p, t, o, beats); const k = into(); for (let i = 0; i < 3; i++) o[i] = before[i] + (o[i] - before[i]) * k;
}
/** The colour that lamp i shows on the page, or nothing when no lamps are in use. */
export function lampColour(i: number): number[] | undefined {
  const { was, look, fade } = flagLight, k = into(); let out: number[] | undefined;
  for (const [l, share] of fade === 1 ? [[look, 1] as const] : [[was, 1 - k] as const, [look, k] as const]) {
    if (!SOURCES[l.source].lamps) continue; const c = latest.get(l)?.[i] ?? [0, 0, 0], b = max(c[0], c[1], c[2]), shown = SOURCES[l.source].cloth[3] ? VIOLET.map(v => v * b) : c; out ??= [0, 0, 0]; for (let n = 0; n < 3; n++) out[n] += shown[n] * share;
  }
  return out;
}
