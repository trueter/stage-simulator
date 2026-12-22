// The light programs of the grove. A beat on a drum runs through every program as a ring of light, outwards from the drums.
import type { Program, Show } from '@stage/core';
import { AMBER, VIOLET, exp, floor, fract, hash, max, min, mix, PROGRAMS, set, sin, wave } from '@stage/lights';
import type { Colour, Pixel } from '@stage/lights';

// ---- Beats ----
interface Beat { at: number; pad: number; color: Colour }
const SPEED = 7.5; // metres a second
const beats: Beat[] = []; let now = 0;
/** Somebody hits a drum. */
export function hit(pad: number, color: Colour) { beats.push({ at: now, pad, color }); if (beats.length > 6) beats.shift(); }
/** The light of one beat at a pixel: its own drum flashes, then a ring runs out and fades. */
function ring(p: Pixel, o: Colour, age: number, pad: number, color: Colour) {
  if (age < 0 || age > 5) return; if (p.role === 'drum') { const k = p.data.pad === pad ? 1.5 * exp(-age * 5) : 0; for (let i = 0; i < 3; i++) o[i] += k * (.5 + color[i]); return; }
  const behind = age * SPEED - p.r; if (behind < 0 || behind > 7) return; const k = 1.7 * exp(-behind * .95) * exp(-age * .55); if (k < .01) return;
  for (let i = 0; i < 3; i++) o[i] = o[i] * (1 - .7 * min(1, k)) + color[i] * k;
}
/** Any program, with the beats that people play on top of it. */
const played = (program: Program): Program => program.name === 'Lights off' || program.plain ? program : { ...program, f(p: Pixel, t, o) { now = t; program.f(p, t, o); for (const b of beats) ring(p, o, t - b.at, b.pad, b.color); } };

// ---- Programs ----
const twinkle = (p: Pixel, t: number) => { const h = hash(p.id * 1.7); return .72 + .28 * wave(t * (.12 + .2 * h) + h) + 1.1 * max(0, sin(t * (.5 + h) + h * 40)) ** 24; };
const NO_TENT = { tent: [0, 0, 0] as [number, number, number], proj: 0, speed: 0 };
/** The colours of the picture. */
function picture(p: Pixel, o: Colour) {
  const { bands, colors, line } = p.data;
  if (bands) set(o, bands[floor(p.u * p.turns) % bands.length], 1); else if (colors) set(o, colors[(p.i + line * 4) % colors.length], 1); else set(o, p.base, 1);
}
const LUNG_TA = [[.06, .22, 1], [.85, .85, 1], [1, .05, .05], [.04, .8, .16], [1, .72, .04]]; // the traditional order: blue sky, white air, red fire, green water, yellow earth
// a slow groove: at which sixteenth of two bars which drum plays
const GROOVE: [number, number][] = [[0, 2], [3, 0], [6, 3], [8, 5], [11, 1], [14, 4], [16, 2], [19, 5], [22, 3], [24, 0], [27, 4], [30, 1]], STEP = .19, BAR = 32 * STEP, PADS = [[.6, .24, 1], [.75, .4, 1], [.45, .25, 1], [.2, .4, 1], [1, .5, .22], [1, .36, .1]];

const OWN: Record<string, Program> = {
  'Like the picture': { name: 'Like the picture', ...NO_TENT, f(p, t, o) { picture(p, o); const k = p.data.still ? .6 : p.role === 'pole' || p.role === 'tree' || p.role === 'edge' ? twinkle(p, t) : p.role === 'flag' ? .82 + .18 * wave(t * .1 + p.s * .03) : p.role === 'drum' ? .72 : .95; for (let i = 0; i < 3; i++) o[i] *= k; } },
  'Drum circle': { name: 'Drum circle', ...NO_TENT, f(p, t, o) { // plays by itself; beats that people play come on top
    picture(p, o); const k = p.role === 'uv' ? .8 : p.role === 'drum' ? .5 : p.zone === 'shrine' ? .55 : .2; for (let i = 0; i < 3; i++) o[i] *= k;
    const bar = floor(t / BAR), into = t - bar * BAR; for (const [step, pad] of GROOVE) { let age = into - step * STEP; if (age < 0) age += BAR; if (age < 3.4) ring(p, o, age, pad, PADS[pad]); }
  } },
  'Five elements': { name: 'Five elements', ...NO_TENT, poles: 'Swirl', f(p, t, o) { // the five colours of Tibetan prayer flags, carried outwards by a slow wind
    const v = p.role === 'flag' ? p.i - floor(t * .7) : (p.r * .16 - t * .1), n = ((floor(v) % 5) + 5) % 5, gust = .55 + .45 * wave(p.x * .06 + p.z * .04 - t * .13); set(o, LUNG_TA[n], gust); if (p.role === 'uv') set(o, VIOLET, .9); if (p.zone === 'shrine') set(o, AMBER, .8); } },
  'Write a prayer': { name: 'Write a prayer', ...NO_TENT, f(p, t, o) { // everything steps back so that the ink in the tent stands out
    if (p.role === 'uv') return set(o, VIOLET, 1); const near = p.zone === 'tent' || p.zone === 'shrine'; mix(o, [.25, .08, .7], [.05, .12, .6], wave(p.x * .05 + p.z * .07 + t * .05), near ? .45 : .28 + .14 * wave(t * .08 + hash(p.f))); if (p.zone === 'shrine') set(o, AMBER, .6 + .1 * wave(t * .3)); if (fract(hash(p.id) + t * .03) > .992) for (let i = 0; i < 3; i++) o[i] += .5; } },
};

export const show: Show = {
  programs: [OWN['Like the picture'], OWN['Drum circle'], OWN['Five elements'], OWN['Write a prayer'], PROGRAMS['Warm-up'], PROGRAMS['Golden hour'], PROGRAMS.Rainbow, PROGRAMS.Heartbeat, PROGRAMS['Full power'], PROGRAMS['Deep night'], PROGRAMS['First light'], PROGRAMS['Pixel test'], PROGRAMS['Lights off']].map(played),
};
