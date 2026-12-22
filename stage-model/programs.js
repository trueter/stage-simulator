// Light programs. Every pixel of every fixture gets a colour each frame, exactly like a DMX frame:
// run() fills an 8-bit RGB buffer, the viewer draws it, and incoming DMX could fill the same buffer instead.

export const CHANNELS = ['star', 'front', 'centre', 'left', 'right', 'trees', 'clouds', 'uplights']; // light that spills on the stage, per zone
const zoneOf = f => f.group === 'Star garland' ? 0 : f.group === 'Front stage' || f.group === 'Umbrellas' ? 1 : f.group === 'Main pyramid' || f.group === 'Why Not sign' || f.group === 'Laser' ? 2 : f.group === 'Container left' ? 3 : f.group === 'Container right' ? 4 : f.group === 'Trees' || f.group === 'Flowers' ? 5 : f.group === 'Clouds' || f.group === 'Stars' ? 6 : 7;

export function pixelMap(st) {
  const px = []; let runS = 0, run = null, flowers = 0, legs = 0;
  for (const f of st.fixtures) {
    f.first = px.length; f.zone = zoneOf(f);
    const p = f.closed ? [...f.pts, f.pts[0]] : f.pts, n = f.kind === 'line' ? f.px : 1; let k = 0, done = 0;
    if (f.run !== run) { runS = 0; run = f.run; }
    const kind = f.id.startsWith('front_foot') ? 'uplight' : f.id.startsWith('deck_') ? 'under' : f.group === 'Front stage' ? 'pyramid' : f.id.startsWith('umbrella') ? 'umbrella' : f.id.startsWith('cloud_sign') ? 'neoncloud' : f.group === 'Star garland' ? 'star' : f.group === 'Main pyramid' ? 'pyramid' : f.id === 'why_not_fills' ? 'fill' : f.sign ? 'outline' : f.id.includes('triangle') ? 'triangle' : f.id.includes('edge') ? 'edge' : f.group === 'Trees' ? 'tree' : f.group === 'Flowers' ? 'flower' : f.group === 'Clouds' ? 'cloud' : f.group === 'Stars' ? 'hang' : f.group === 'Uplights' ? 'uplight' : 'laser';
    if (f.spiral) f.flower = flowers++; if (kind === 'pyramid') f.leg = legs++;
    const nest = f.id.includes('triangle_inner') ? 0 : f.id.includes('triangle_middle') ? 1 : f.id.includes('triangle_large') ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const want = (i + .5) / n * f.len; let v = p[0];
      if (f.kind === 'line') {
        while (k < p.length - 2 && done + p[k].distanceTo(p[k + 1]) < want) done += p[k].distanceTo(p[++k]);
        v = p[k].clone().lerp(p[k + 1], Math.min(1, (want - done) / (p[k].distanceTo(p[k + 1]) || 1)));
      }
      const col = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], a = col(f.color), b = col(f.color2 ?? f.color), q = (i + .5) / n;
      const s1 = f.spiral && v.clone().applyMatrix4(f.spiral.inv); // for flowers: how far from the centre (0 to 1), and the angle round it (0 to 1)
      const dx = f.sign ? v.x - f.sign.centre.x : 0, dy = f.sign ? v.y - f.sign.centre.y : 0; // on the sign: the way round it, clockwise from the top as the crowd sees it (0 to 1)
      px.push({ sign: f.sign ? f.sign.part : -1, round: f.sign ? (Math.atan2(dx, dy) / 6.28318 + 1) % 1 : 0, out: f.sign ? Math.hypot(dx, dy) / f.sign.R : 0, flower: f.flower ?? -1, leg: f.leg ?? -1, turns: f.wrap || 1, count: n, rad: s1 ? Math.min(1, Math.hypot(s1.x, s1.y) / f.spiral.r) : 0, ang: s1 ? (Math.atan2(s1.y, s1.x) / 6.28318 + 1) % 1 : 0, i, x: v.x, y: v.y, z: v.z, u: q, s: runS + want, r: v.distanceTo(st.apex), kind, nest, zone: f.zone, front: f.group === 'Front stage' ? f.pts[0].x : 0, second: f.run === 'Strip two', id: px.length, f: st.fixtures.indexOf(f), base: a.map((c, j) => c + (b[j] - c) * q), len: f.kind === 'line' ? f.len / n : 0, size: f.size || 0 });
    }
    if (f.run) runS += f.len;
  }
  return px;
}

const { sin, cos, exp, abs, max, min, floor, PI } = Math;
const fract = v => v - floor(v), sat = v => max(0, min(1, v)), smooth = (a, b, v) => { v = sat((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const hash = n => fract(sin(n * 127.1) * 43758.55);
const wave = v => .5 + .5 * sin(v * 2 * PI);
const comet = (d, tail) => d < 0 ? 0 : exp(-d / tail);
const set = (o, c, k) => { o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
const mix = (o, a, b, m, k = 1) => { for (let i = 0; i < 3; i++) o[i] = (a[i] + (b[i] - a[i]) * m) * k; };
const hue = (o, h, k = 1, s = 1) => { h = fract(h) * 6; const f = n => { const v = (n + h) % 6; return 1 - s * max(0, min(v, 4 - v, 1)); }; o[0] = f(5) * k; o[1] = f(3) * k; o[2] = f(1) * k; };
const AMBER = [1, .5, .08], ROSE = [1, .16, .36], PINK = [1, .1, .6], VIOLET = [.5, .1, 1], BLUE = [.08, .2, 1], TEAL = [.05, .8, .75], WARM = [1, .72, .42], RED = [1, .06, .04], GOLD = [1, .66, .16], ICE = [.6, .8, 1];

// colour round: amber, rose, magenta, violet blue and back; reach 1 goes all the way to blue
const ROUND = [[1, .42, .08], [1, .14, .3], [.95, .1, .75], [.35, .16, 1], [.9, .12, .7], [1, .2, .22]];
const drift = (v, reach) => { v = fract(v) * 6; const i = floor(v), a = ROUND[i], b = ROUND[(i + 1) % 6], e = smooth(0, 1, v - i); return a.map((x, k) => { const y = x + (b[k] - x) * e, m = ROUND[2][k]; return i === 2 || i === 3 ? m + (y - m) * reach : y; }); };
const drift3 = (o, v, reach, k = 1) => { const c = drift(v, reach); set(o, c, k); };

// name, tent projection colours, projection strength, projection speed, laser setting for the demo, pixel function(p, t, out)
export const PROGRAMS = [
  { name: 'Like the picture', sign: ['Chase', 'Chase'], flowers: 'Bloom', tent: [0xff6a1e, 0x8a2a9a, 0xe8306a], proj: 1, speed: .25, f(p, t, o) { set(o, p.base, .86 + .14 * sin(t * .9 + p.x + p.y * 2));
    if (p.front && p.kind === 'pyramid') { const d = (fract(p.u - t * .06 + p.f * .37) - .5) * 9; mix(o, o, [.12, .45, 1], exp(-d * d)); } } }, // a blue glint wanders along the magenta poles, as in the picture from the DJ
  { name: 'Slow drift', sign: ['Two colours', 'Two colours'], flowers: 'Ripple', tent: [0xff6a1e, 0xe0208a, 0x6a30e0], proj: 1.1, speed: .22, tentAt: (t, i) => drift(t * .1 - i * .07, 1), f(p, t, o) { // your two animations: amber turns magenta, then violet and blue, and back
    const c = t * .1; if (p.kind === 'tree' || p.kind === 'edge') mix(o, AMBER, WARM, .35 + .2 * sin(t * .5 + p.y), .95);
    else if (p.kind === 'fill') set(o, GOLD, .9); else if (p.kind === 'outline') mix(o, AMBER, PINK, wave(c), 1);
    else if (p.kind === 'pyramid') drift3(o, c - p.u * .12 - (p.front ? .2 : 0), .72); else if (p.kind === 'triangle') { if (p.nest === 3) { const w = hash(p.f) > .45 ? wave(c - .3) ** 2 : 0; mix(o, AMBER, ICE, w, .95); } else drift3(o, c + p.nest * .05, .72); }
    else if (p.kind === 'cloud' || p.kind === 'hang' || p.kind === 'neoncloud') { const w = wave(c - .3 - .2 * hash(p.f * 3.1)); mix(o, [1, .45, .5], hash(p.f) > .4 ? [.35, .5, 1] : [.95, .3, .95], w * w, .95); }
    else if (p.kind === 'under') mix(o, PINK, BLUE, wave(p.x * .08 + c) ** 2 * .8, 1); else if (p.kind === 'star') drift3(o, c - p.s * .012, 1, .8); else drift3(o, c - p.x * .02, .8); } },
  { name: 'Warm-up', sign: ['Wash', 'Fill up'], legs: 'Swirl', flowers: 'Wash', tent: [0xff9a4a, 0xd86a3a, 0xffc27a], proj: .35, speed: .15, f(p, t, o) { mix(o, AMBER, WARM, wave(t * .07 + p.y * .12), p.kind === 'fill' || p.kind === 'outline' ? 1 : .55 + .35 * wave(t * .12 - p.x * .05 + p.z * .04)); } },
  { name: 'Golden hour', sign: ['Fill up', 'Fill up'], legs: 'Grow', flowers: 'Grow', tent: [0xff8a2a, 0xff4a5a, 0xffb84a], proj: .7, speed: .2, f(p, t, o) { const w = wave(p.y * .13 - t * .09 + p.x * .03); mix(o, GOLD, ROSE, w, .75 + .25 * wave(t * .2 + p.x * .1)); if (p.kind === 'outline') set(o, TEAL, 1); } },
  { name: 'Star wakes up', sign: ['Chase', 'Steps'], flowers: 'Chase', tent: [0x3a1a7a, 0x7a1f8a, 0x1a1a5a], proj: .6, speed: .15, f(p, t, o) {
    if (p.kind === 'star') { const L = p.second ? 56 : 48, d = fract(t * .11) * (L + 14) - p.s; mix(o, VIOLET, GOLD, comet(d, 5), .32 + 1.1 * comet(d, 5)); }
    else if (p.kind === 'pyramid') { const d = fract(t * .33) * 7 - (5 - p.u * 5); mix(o, PINK, WARM, comet(d, 1), .2 + comet(d, 1)); }
    else if (p.kind === 'fill') set(o, AMBER, .9); else if (p.kind === 'outline') set(o, TEAL, 1);
    else mix(o, VIOLET, ROSE, wave(p.x * .06 + t * .05), .62); } },
  { name: 'Rainbow', sign: ['Rainbow', 'Rainbow'], legs: 'Rainbow', flowers: 'Rainbow', tent: [0xff2a6a, 0x2a7aff, 0xffc21a], proj: .6, speed: .5, f(p, t, o) { hue(o, p.kind === 'star' ? p.s * .035 - t * .18 : p.x * .05 + p.y * .09 - t * .15, p.kind === 'star' ? 1 : .9); } },
  { name: 'Heartbeat', sign: ['Pulse', 'Pulse'], flowers: 'Rings', tent: [0xc0102a, 0x4a0a3a, 0xff4a2a], proj: .8, speed: .3, f(p, t, o) { const b = t * .85, d = fract(b - p.r * .055), e = exp(-d * 3.2), e2 = .55 * exp(-fract(b - p.r * .055 - .2) * 5); mix(o, RED, PINK, wave(p.r * .1), .14 + max(e, e2)); if (p.kind === 'fill') set(o, AMBER, .35 + .75 * max(exp(-fract(b) * 3), .5 * exp(-fract(b - .2) * 5))); } },
  { name: 'Triangles', sign: ['Steps', 'Chase'], flowers: 'Pinwheel', tent: [0xff5a1a, 0x5a1aa0, 0xff1a7a], proj: .9, speed: .45, f(p, t, o) {
    if (p.kind === 'triangle') { const step = fract(t * .28 + (p.zone === 4 ? .5 : 0)) * 5, on = p.nest === 3 ? smooth(3, 3.4, step) : smooth(p.nest, p.nest + .4, step); mix(o, GOLD, PINK, p.nest / 3, .08 + 1.05 * on * (1 - smooth(4.5, 5, step))); }
    else if (p.kind === 'edge') { const d = fract(t * .28 + (p.zone === 4 ? .5 : 0)) * 1.4 - p.u; mix(o, AMBER, WARM, .4, .15 + comet(d, .25)); }
    else if (p.kind === 'pyramid') mix(o, PINK, AMBER, p.u, .35 + .65 * wave(p.u * 2 + t * .56));
    else if (p.kind === 'fill') set(o, GOLD, .9); else if (p.kind === 'outline') set(o, PINK, 1); else mix(o, VIOLET, ROSE, wave(p.x * .07 - t * .06), .6); } },
  { name: 'Desert storm', sign: ['Twinkle', 'Twinkle'], legs: 'Twinkle', flowers: 'Twinkle', tent: [0x142a8a, 0x3a62d0, 0x2a1470], proj: .9, speed: .6, f(p, t, o) { // soft lightning, one cloud at a time and never faster than about once a second
    const beat = floor(t * .9), age = fract(t * .9), who = floor(hash(beat) * 14), flash = exp(-age * 5) + .5 * exp(-abs(age - .28) * 14);
    if (p.kind === 'cloud') { const mine = floor(hash(p.f) * 14) === who || p.f % 14 === who; mix(o, BLUE, ICE, mine ? flash : 0, .5 + (mine ? .6 * flash : 0)); }
    else if (p.kind === 'star') { const rain = fract(p.s * .09 + t * .5 + hash(floor(p.s * .5)) * .3); mix(o, BLUE, ICE, rain ** 6, .34 + .75 * rain ** 6); }
    else if (p.kind === 'tree') mix(o, VIOLET, ICE, .2 + .3 * flash, .55 + .35 * flash); else if (p.kind === 'fill') set(o, ICE, .5 + .4 * flash); else mix(o, BLUE, VIOLET, wave(p.y * .2 + t * .1), .62); } },
  { name: 'Full power', sign: ['Steps', 'Chase'], legs: 'Chase', flowers: 'All different', tent: [0xff1a8a, 0x1ac8ff, 0xffc81a], proj: 1.2, speed: .9, f(p, t, o) {
    const bar = floor(t * .5), h = hash(bar) , sweep = wave(p.x * .09 + p.z * .05 - t * .55), spark = hash(p.id * 1.7 + floor(t * 5)) > .985 ? .8 : 0;
    if (p.kind === 'star') { const d = fract(p.s * .06 - t * .8); hue(o, h + p.r * .02, .3 + 1.1 * exp(-d * 3)); }
    else hue(o, h + .12 * sweep + (p.kind === 'triangle' ? .45 + p.nest * .06 : p.kind === 'tree' ? .1 : p.kind === 'cloud' ? .55 : 0), .4 + .75 * sweep ** 2);
    for (let i = 0; i < 3; i++) o[i] += spark; } },
  { name: 'Deep night', sign: ['Two colours', 'Chase'], legs: 'Chase', flowers: 'Swirl', tent: [0x123a8a, 0x2a1470, 0x0a6a7a], proj: .8, speed: .08, f(p, t, o) { const w = wave(p.x * .05 + p.z * .06 + t * .035) * wave(p.y * .11 - t * .05 + .3); mix(o, [.1, .12, .8], TEAL, w, .42 + .55 * w); if (p.kind === 'fill') mix(o, VIOLET, AMBER, .5, .7); const tw = hash(p.id) > .93 ? max(0, sin(t * .8 + p.id)) ** 8 : 0; for (let i = 0; i < 3; i++) o[i] += tw * .8; } },
  { name: 'First light', sign: ['Fill up', 'Wash'], legs: 'Unwind', flowers: 'Unwind', tent: [0xff8a7a, 0x7a5ac0, 0xffc89a], proj: .5, speed: .12, f(p, t, o) { const w = sat(.5 + .5 * sin(t * .22 - (p.z + 6) * .22)); mix(o, [.42, .22, .95], [1, .5, .38], w, .4 + .5 * w); if (p.kind === 'fill') set(o, GOLD, .9); } },
  { name: 'Pixel test', tent: [0x222222, 0x222222, 0x222222], proj: .1, speed: 0, f(p, t, o) { const k = (p.id + floor(t * 2)) % 3; o[0] = k === 0 ? 1 : .04; o[1] = k === 1 ? 1 : .04; o[2] = k === 2 ? 1 : .04; } },
  { name: 'Lights off', tent: [0, 0, 0], proj: 0, speed: 0, f(p, t, o) { o[0] = o[1] = o[2] = 0; } },
];
export const byName = n => PROGRAMS.findIndex(p => p.name === n);

// ---- Flowers: each one is a spiral of pixels. An effect shapes the colour that the program gives, pixel by pixel. ----
// f(p, t) returns brightness and how far to lean towards the flower's second colour; p.u runs along the wire from the centre (0) to the rim (1).
const K = [0, 0], two = (k, q) => { K[0] = k; K[1] = q; return K; };
export const FLOWER_FX = {
  Wash: (p, t) => two(.72 + .28 * wave(t * .16), wave(t * .07)), // the whole flower in one colour, breathing
  Grow: (p, t) => { const c = fract(t * .16) * 1.5, head = min(1, c * 1.12), on = p.u < head ? 1 : 0, out = c > 1.12 ? 1 - (c - 1.12) / .38 : 1; return two((.05 + on * .75 + (c < 1 ? 1.1 * comet(head - p.u, .05) * on : 0)) * max(.05, out), p.u); }, // a spiral growing from the inside out
  Unwind: (p, t) => { const c = fract(t * .13) * 2, d = c < 1 ? c - p.u : p.u - (c - 1); return two(.05 + (d > 0 ? .8 + .5 * comet(d, .06) : 0), c < 1 ? .1 : .9); }, // grows out in one colour, then empties from the centre
  Chase: (p, t) => { const d = fract(t * .3 - p.u * 1.25), e = exp(-d * 5.5); return two(.1 + 1.05 * e, 1 - e); }, // light running along the wire
  Ripple: (p, t) => { const w = wave(p.rad * 1.6 - t * .42); return two(.1 + .95 * w * w * w, 1 - p.rad); }, // rings from the centre outwards
  Rings: (p, t) => { let d = abs(p.rad * 5.4 - 1 - fract(t * .22) * 5); d = min(d, 5 - d); const v = smooth(.95, 0, d); return two(.08 + v, p.rad); }, // one turn of the spiral after another, after the old show's ring material
  Spokes: (p, t) => { const w = wave(p.ang * 8 - t * .4); return two(.06 + 1.05 * w * w * w, 0); }, // eight turning rays, after the old show's "rotating spoke"
  Pinwheel: (p, t) => { const w = wave(p.ang * 4 + p.rad * .5 - t * .5); return two(.12 + .9 * smooth(.35, .75, w), p.rad); }, // turning blades
  Swirl: (p, t) => { const w = wave(p.ang * 2 - p.rad * 1.6 - t * .32); return two(.3 + .7 * w, 1 - w); }, // two curved arms in two colours
  Bloom: (p, t) => { const open = .22 + .86 * smooth(.08, .8, wave(t * .11)), edge = open * (.8 + .2 * cos(p.ang * 8 * 2 * PI)); return two(.07 + .93 * (1 - smooth(edge - .1, edge + .07, p.rad)), smooth(0, 1, p.rad / open)); }, // petals opening and closing
  Twinkle: (p, t) => { const h = hash(p.id * 1.31), v = max(0, sin(t * (.6 + h) * 1.6 + h * 40)) ** 10; return two(.2 + 1.1 * v, v); }, // slow sparks over a glow
  Rainbow: (p, t) => two(.95, -1 - fract(p.u * .9 - t * .13 + p.flower * .09)), // a value below -1 asks for a hue
};
// The same patterns on the pyramid legs. The strip is wound round the leg, so v runs along the wire from the foot (0) to the top (1), and turn counts the revolutions.
export const LEG_FX = {
  Wash: FLOWER_FX.Wash,
  Grow: (p, t) => { const v = 1 - p.u, c = fract(t * .13) * 1.5, head = min(1, c * 1.12), on = v < head ? 1 : 0, out = c > 1.12 ? 1 - (c - 1.12) / .38 : 1; return two((.28 + on * .7 + (c < 1 ? 1.1 * comet(head - v, .04) * on : 0)) * max(.4, out), v); }, // winds up the leg
  Unwind: (p, t) => { const v = 1 - p.u, c = fract(t * .11) * 2, d = c < 1 ? c - v : v - (c - 1); return two(.28 + (d > 0 ? .75 + .5 * comet(d, .05) : 0), c < 1 ? .1 : .9); },
  Chase: (p, t) => { const d = fract(t * .42 + p.u * 3), e = exp(-d * 5.5); return two(.28 + 1.05 * e, 1 - e); }, // three lights running along the wire, round and round the leg
  Ripple: (p, t) => { const w = wave((1 - p.u) * 1.6 - t * .42); return two(.28 + .9 * w * w * w, p.u); },
  Rings: (p, t) => { const n = floor((1 - p.u) * p.turns), at = floor(t * 3) % max(4, p.turns), d = (at - n + p.turns) % p.turns; return two(.28 + (d < 1 ? 1 : d < 2 ? .4 : d < 3 ? .15 : 0), n / p.turns); }, // one turn after another
  Spokes: (p, t) => { const w = wave(p.u * p.turns - t * .4); return two(.28 + w * w * w, 0); }, // a lit side that turns round the leg
  Pinwheel: (p, t) => { const w = wave(p.u * (p.turns - 1.5) - t * .5); return two(.28 + .9 * smooth(.4, .75, w), p.u); }, // a ribbon that also climbs, like a barber's pole
  Swirl: (p, t) => { const w = wave(p.u * 2.5 + t * .3); return two(.3 + .7 * w, 1 - w); }, // two colours chasing each other up the wire
  Bloom: (p, t) => { const open = .06 + .5 * smooth(.08, .8, wave(t * .11)), d = abs(p.u - .5); return two(.28 + .85 * (1 - smooth(open - .06, open + .04, d)), smooth(0, .5, d)); }, // opens from the middle of the leg
  Twinkle: FLOWER_FX.Twinkle,
  Rainbow: (p, t) => two(.95, -1 - fract(p.u * 1.3 + t * .13 + p.leg * .07)),
};
const FX = Object.keys(FLOWER_FX), GOLDEN = [1, .62, .12], CREAM = [1, .8, .6], ROSY = [1, .1, .5];
export const FLOWER_MODES = ['With the program', ...FX, 'All different'];
function pattern(p, t, o, name, spread) {
  const b = max(o[0], o[1], o[2]); if (b < .01) return; const n = p.leg >= 0 ? p.leg : p.flower, T0 = t - n * spread * .9 + 60, fx = name === 'All different' ? FX[(n * 5 + floor(t / 9)) % FX.length] : name;
  const [k, q] = ((p.leg >= 0 ? LEG_FX : FLOWER_FX)[fx] ?? FLOWER_FX.Wash)(p, T0), g = (.45 + .55 * min(1, b)) * k; if (q <= -1) return hue(o, -q - 1, g);
  lean(o, b, q, g);
}
function lean(o, b, q, g) { // mixes in a second colour that stands out against the first
  const c = o[0] > .75 * b && o[1] > .4 * b ? ROSY : o[2] > .6 * b && o[0] < .7 * b ? CREAM : GOLDEN, m = sat(q) * .8; for (let i = 0; i < 3; i++) o[i] = (o[i] / b + (c[i] - o[i] / b) * m) * g;
}

// The Why Not sign. v runs once round it in the chosen direction, from the top; the edge has more lights chasing than the logo.
export const SIGN_FX = {
  Wash: FLOWER_FX.Wash,
  Chase: (p, t, v) => { const d = fract((t * .22 - v) * (p.sign ? 4 : 2)), e = exp(-d * 3.4); return two(.2 + 1.05 * e, 1 - e); }, // lights with a tail, round and round
  'Fill up': (p, t, v) => { const c = fract(t * .15) * 1.5, head = min(1, c * 1.12), on = v < head ? 1 : 0, out = c > 1.12 ? 1 - (c - 1.12) / .38 : 1; return two((.18 + on * .7 + (c < 1 ? .6 * comet(head - v, .04) * on : 0)) * max(.1, out), v); }, // lights up once round, then fades
  'Two colours': (p, t, v) => two(.9, smooth(.35, .65, wave(v - t * .18))), // two halves in two colours, turning
  Steps: (p, t, v) => { const m = ((floor(v * 16 + .5) - floor(t * 5)) % 4 + 4) % 4; return two(m === 0 ? 1.1 : m === 3 ? .45 : .18, m ? 1 : 0); }, // ray by ray, every fourth one lit
  Pulse: (p, t) => { const e = exp(-fract(t * .8 - p.out * .45) * 3.2); return two(.2 + e, 1 - e); }, // beats from the middle outwards
  Twinkle: FLOWER_FX.Twinkle,
  Rainbow: (p, t, v) => two(.95, -1 - fract(v - t * .16 + 1)),
};
export const SIGN_MODES = ['With the program', ...Object.keys(SIGN_FX)], SIGN_AUTO = [{ mode: SIGN_MODES[0], dir: 1 }, { mode: SIGN_MODES[0], dir: -1 }]; // logo clockwise, edge the other way
const signOf = (n, part, look) => PROGRAMS[n].sign && (look.sign[part].mode === SIGN_MODES[0] ? PROGRAMS[n].sign[part] : look.sign[part].mode);
function signs(p, n, o, look) {
  if (p.kind === 'fill') { if (['Chase', 'Steps', 'Fill up'].includes(signOf(n, 0, look))) for (let i = 0; i < 3; i++) o[i] *= .75; return; } // the filled areas step back so that the running lights stand out
  const fx = p.sign >= 0 && signOf(n, p.sign, look), b = max(o[0], o[1], o[2]); if (!fx || b < .01) return; const v = look.sign[p.sign].dir > 0 ? p.round : (1 - p.round) % 1;
  const [k, q] = SIGN_FX[fx](p, look.signT + 60, v); if (q <= -1) hue(o, -q - 1, k); else lean(o, b, q, (.45 + .55 * min(1, b)) * k);
}

const A = [0, 0, 0], B = [0, 0, 0];
// Fills buf (RGBA bytes, display values) and spill (linear light per zone). Fades from program a to b by m.
export function run(px, a, b, m, t, level, buf, spill, look = { mode: FLOWER_MODES[0], legs: FLOWER_MODES[0], t, spread: .5, sign: SIGN_AUTO, signT: t }) {
  const fa = PROGRAMS[a].f, fb = PROGRAMS[b].f, auto = look.mode === FLOWER_MODES[0], xa = auto ? PROGRAMS[a].flowers : look.mode, xb = auto ? PROGRAMS[b].flowers : look.mode, plain = n => PROGRAMS[n].name === 'Pixel test'; spill.fill(0);
  const pa = plain(a), pb = plain(b), own = look.legs === FLOWER_MODES[0], la = pa ? 0 : own ? PROGRAMS[a].legs : look.legs, lb = pb ? 0 : own ? PROGRAMS[b].legs : look.legs; // without a pattern the legs follow the program itself
  for (let i = 0; i < px.length; i++) {
    const p = px[i]; if (p.kind === 'laser') continue;
    if (m < 1) { fa(p, t, A); if (p.flower >= 0 && !pa) pattern(p, look.t, A, xa, look.spread); else if (la && p.leg >= 0) pattern(p, look.t, A, la, look.spread); else if (p.zone === 2) signs(p, a, A, look); } if (m > 0) { fb(p, t, B); if (p.flower >= 0 && !pb) pattern(p, look.t, B, xb, look.spread); else if (lb && p.leg >= 0) pattern(p, look.t, B, lb, look.spread); else if (p.zone === 2) signs(p, b, B, look); }
    for (let c = 0; c < 3; c++) {
      const v = min(1, max(0, m <= 0 ? A[c] : m >= 1 ? B[c] : A[c] + (B[c] - A[c]) * m)) * level;
      buf[i * 4 + c] = v * 255 + .5 | 0; spill[p.zone * 3 + c] += v * v * (p.weight || 0);
    }
  }
}
