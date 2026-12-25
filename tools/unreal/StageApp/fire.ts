// The fire for the app: four huge symbols that burn in the sky, and a wooden heart that burns in the middle of the playa.
// app.ts writes the shapes of the symbols as a picture to Saved/Sky, and everything else to Content/Data/fire.json. How it burns is in Shaders/Fire.ush.
// Of the heart only its height is given (by the project lead, 25 December 2026: "structure 3 meters high"). Its length, its place and how it is built are assumed, and so are the size and the place of the symbols.
import { streetPoints, streetsOf, type Point3 } from '@stage/core';
import { findStage } from '@tools/events';

type Point = [x: number, y: number];
/** A line that is drawn: its points and half its width. In half heights of the symbol: x to the right, y up, both from -1 to 1. */
interface Line { points: Point[]; half: number }

// ---- The symbols ----
/** A smooth line through all points. */
function smooth(p: Point[], closed = false): Point[] {
  const n = p.length, at = (i: number) => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))], out: Point[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 8; k++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = k / 8, by = (j: 0 | 1) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([by(0), by(1)]); }
  out.push(at(closed ? 0 : n - 1)); return out;
}
/** A closed line with rounded corners, as a neon tube has them. */
function tube(p: Point[]): Point[] {
  for (let twice = 0; twice < 2; twice++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length], mix = (k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; return [mix(.22), mix(.78)]; });
  return [...p, p[0]];
}
const round = (x: number, y: number, r: number, high = r, from = 0, to = 360): Point[] => Array.from({ length: 41 }, (_, i) => { const a = (from + (to - from) * i / 40) * Math.PI / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * high]; });
/** A long loop round the way from one point to another, as a neon tube shows one stroke of a brush. */
const loop = ([ax, ay]: Point, [bx, by]: Point, r: number): Point[] => { const a = Math.atan2(by - ay, bx - ax) * 180 / Math.PI; const p = [...round(bx, by, r, r, a - 90, a + 90), ...round(ax, ay, r, r, a + 90, a + 270)]; return [...p, p[0]]; };
/** Turns points on a sheet, with y down, into those of a symbol. */
const sheet = (x: number, y: number, half: number) => (...p: Point[]): Point[] => p.map(([u, v]) => [(u - x) / half, (y - v) / half]);

function eyeOfHorus(): Line[] {
  const at = sheet(136, 146, 84), half = .068, [middle] = at([105, 131]);
  return [
    { half, points: smooth(at([58, 98], [84, 87], [114, 84], [144, 90], [170, 101], [194, 108], [217, 109])) },                    // the brow
    { half, points: smooth(at([59, 131], [76, 116], [103, 107], [130, 115], [150, 131], [130, 149], [103, 157], [76, 147]), true) }, // the eye
    { half, points: at([150, 131], [214, 131]) },
    { half: .035, points: round(...middle, .17) }, { half: .05, points: round(...middle, .035) },
    { half, points: at([90, 155], [90, 204]) },
    { half: .055, points: smooth(at([121, 153], [136, 172], [157, 188], [182, 194], [203, 189], [210, 176], [202, 168], [194, 174])) },  // the curl
  ];
}

function pentagram(): Line[] {
  const r = .92, tip = (k: number): Point => { const a = (90 + 144 * k) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
  return [{ half: .06, points: round(0, 0, r) }, { half: .05, points: Array.from({ length: 6 }, (_, k) => tip(k)) }];
}

function hamsa(): Line[] {
  const at = sheet(146, 173, 138), half = .036, both = (p: Point[]) => [p, p.map(([x, y]): Point => [-x, y])], [eye] = at([146, 236]);
  const side = [...smooth(at([146, 41], [140, 52], [124, 62], [119, 76])), ...at([119, 170])], outer = smooth(at([119, 76], [110, 66], [98, 63], [86, 68], [79, 82], [79, 120], [79, 158], [72, 172], [52, 180], [33, 196], [46, 208], [50, 234], [62, 266], [90, 293], [122, 302], [146, 303]));
  return [
    ...[side, outer].flatMap(both).map(points => ({ half, points })),
    { half: .028, points: smooth([[eye[0] - .2, eye[1]], [eye[0], eye[1] + .115], [eye[0] + .2, eye[1]], [eye[0], eye[1] - .115]], true) }, { half: .045, points: round(...eye, .025) },
    ...Array.from({ length: 14 }, (_, k) => { const a = (k + .5) / 14 * 2 * Math.PI, ray = (r: number): Point => [eye[0] + Math.cos(a) * r * 1.12, eye[1] + Math.sin(a) * r]; return { half: .011, points: [ray(.27), ray(k % 2 ? .37 : .33)] }; }),
  ];
}

/** Two characters one above the other, each stroke as the outline that a neon tube makes. */
function neon(): Line[] {
  const at = sheet(327, 537, 452), half = .0165, dots: [Point, Point][] = [[[205, 134], [253, 190]], [[202, 266], [257, 313]], [[262, 392], [205, 474]]];
  const wide = (...p: Point[]) => ({ half, points: tube(at(...p)) });
  return [
    ...dots.map(([a, b]) => { const [from, to] = at(a, b); return { half, points: loop(from, to, .043) }; }),
    wide([286, 106], [452, 108], [452, 150], [378, 150], [358, 240], [462, 240], [462, 279], [366, 279], [348, 326], [450, 326], [440, 390], [412, 503], [318, 472], [322, 444], [382, 466], [402, 362], [302, 358], [318, 278], [284, 268], [286, 238], [320, 236], [332, 142], [288, 140]),
    wide([188, 612], [448, 545], [456, 578], [362, 612], [348, 675], [457, 675], [457, 826], [360, 826], [360, 930], [424, 930], [428, 872], [468, 872], [471, 957], [332, 967], [317, 930], [317, 818], [300, 822], [226, 968], [200, 952], [268, 830], [189, 830], [186, 676], [310, 676], [320, 614], [198, 654]),
    wide([236, 706], [311, 706], [292, 804], [238, 804]), wide([350, 700], [412, 698], [414, 794], [330, 794]), { half, points: round(...at([397, 868])[0], .048, .092) },
  ];
}

/** From the audience's left to its right, as it looks at the stage. half: half of what the eye sees from bottom to top, in degrees. tall: how far the flames reach, in half heights; the finer the lines, the lower. */
export const SYMBOLS = [
  { name: 'Eye of Horus', lines: eyeOfHorus(), half: 9, across: -31, up: 26, tall: .42 },
  { name: 'Pentagram', lines: pentagram(), half: 9, across: -8.5, up: 26, tall: .36 },
  { name: 'Hamsa', lines: hamsa(), half: 10.5, across: 13.5, up: 26.5, tall: .24 },
  { name: 'Neon characters', lines: neon(), half: 12, across: 32, up: 27.5, tall: .13 },
];
/** The picture has two symbols in a row. REACH: how many half heights a symbol's square reaches from its middle, so that there is room for flames. The brightness says how far away the next line is: NEAREST is black, deep inside a line, and NEAREST + FAR is white. */
export const SHAPES = { pixels: 512, REACH: 1.4, NEAREST: -.08, FAR: .48 };

/** Half heights from a spot to the nearest line. Less than 0 is inside of it. */
export function awayFrom(lines: Line[]) {
  const pieces = lines.flatMap(({ points, half }) => points.slice(1).map(([bx, by], i) => { const [ax, ay] = points[i], ux = bx - ax, uy = by - ay; return [ax, ay, ux, uy, 1 / (ux * ux + uy * uy || 1), half]; }));
  return (x: number, y: number) => {
    let least = Infinity;
    for (const p of pieces) { const dx = x - p[0], dy = y - p[1], k = Math.max(0, Math.min(1, (dx * p[2] + dy * p[3]) * p[4])), ox = dx - k * p[2], oy = dy - k * p[3]; least = Math.min(least, Math.sqrt(ox * ox + oy * oy) - p[5]); }
    return least;
  };
}

export function shapesPicture() {
  const { pixels, REACH, NEAREST, FAR } = SHAPES, wide = pixels * 2, out = new Uint8Array(wide * wide);
  SYMBOLS.forEach(({ lines }, n) => { const away = awayFrom(lines); for (let y = 0; y < pixels; y++) for (let x = 0; x < pixels; x++) { const at = (v: number) => ((v + .5) / pixels * 2 - 1) * REACH, d = away(at(x), -at(y)); out[((n >> 1) * pixels + y) * wide + (n & 1) * pixels + x] = Math.round(Math.max(0, Math.min(1, (d - NEAREST) / FAR)) * 255); } });
  return { wide, high: wide, channels: 1 as const, pixels: out };
}

// ---- The heart ----
/** Metres. It lies on the ground: long is from its tip to its lobes. */
export const HEART = { high: 3, long: 16, wall: 1.1 };

/** The outline of a heart that lies on the plain, from its tip once round, with the tip towards +z. Fire.ush has the same shape: two half circles on two sides of a square. */
export function heartLine(long = HEART.long, steps = 26): Point[] {
  const size = long / HEART_LONG, point = (x: number, y: number): Point => [x * size, -(y - HEART_MIDDLE) * size], r = Math.SQRT2 / 4, side: Point[] = [];
  for (let i = 0; i < steps / 2; i++) { const k = i / (steps / 2) * .5; side.push(point(k, k)); }
  for (let i = 0; i <= steps / 2; i++) { const a = (-45 + 180 * i / (steps / 2)) * Math.PI / 180; side.push(point(.25 + Math.cos(a) * r, .75 + Math.sin(a) * r)); }
  return [...side, ...side.slice(1, -1).reverse().map(([x, z]): Point => [-x, z])];
}
/** Of the heart in Fire.ush, whose tip is at 0 and whose sides meet again at 1: how long it is, and where its middle is. */
export const HEART_LONG = .75 + Math.SQRT2 / 4, HEART_MIDDLE = HEART_LONG / 2;

/** One beam: its middle, the direction it runs in and the one across it, half its length, height and thickness, and how dark its wood is. */
interface Beam { at: number[]; along: number[]; across: number[]; half: number[]; shade: number }

/** Two fences along the outline, tied to each other, with firewood between them. */
export function beams(): Beam[] {
  const out: Beam[] = [], line = heartLine(), n = line.length; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const between = (a: number[], b: number[], high: number, thick: number) => {
    const d = a.map((v, i) => b[i] - v), long = Math.hypot(...d), along = d.map(v => v / long), flat = Math.hypot(along[0], along[2]), across = flat > .01 ? [-along[2] / flat, 0, along[0] / flat] : [1, 0, 0];
    out.push({ at: a.map((v, i) => (v + b[i]) / 2), along, across, half: [long / 2, high / 2, thick / 2], shade: .7 + .5 * r() });
  };
  const outward = line.map((_, i) => { const a = line[(i + n - 1) % n], b = line[(i + 1) % n], x = b[1] - a[1], z = a[0] - b[0], l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  const post = (i: number, side: number) => { const k = i % n; return [line[k][0] + outward[k][0] * side * HEART.wall / 2, line[k][1] + outward[k][1] * side * HEART.wall / 2]; }, { high } = HEART;
  for (let i = 0; i < n; i++) {
    for (const side of [-1, 1]) {
      const [ax, az] = post(i, side), [bx, bz] = post(i + 1, side);
      between([ax, 0, az], [ax, high, az], .16, .16);
      for (const y of [.35, 1.05, 1.75, 2.45]) between([ax, y + (r() - .5) * .08, az], [bx, y + (r() - .5) * .08, bz], .17, .05);
      if (i % 2 === (side > 0 ? 0 : 1)) between([ax, .15, az], [bx, high - .2, bz], .12, .05);
    }
    const [ax, az] = post(i, -1), [bx, bz] = post(i, 1); for (const y of [.7, 2.1, high - .1]) between([ax, y, az], [bx, y, bz], .1, .1);
    for (let k = 0; k < 7; k++) { // firewood, thrown in
      const t = r(), [cx, cz] = post(i, 0), [dx, dz] = post(i + 1, 0), x = cx + (dx - cx) * t, z = cz + (dz - cz) * t, turn = r() * 7, lean = (r() - .5) * 1.1, half = .3 + r() * .25, y = .15 + (k + r()) / 7 * (high - .8), way = [Math.cos(turn) * Math.cos(lean) * half, Math.sin(lean) * half, Math.sin(turn) * Math.cos(lean) * half];
      between([x - way[0], Math.max(.08, y - way[1]), z - way[2]], [x + way[0], Math.max(.08, y + way[1]), z + way[2]], .13, .13);
    }
  }
  return out;
}

/** Where it lies: the middle of the widest street, which is the ring round the playa. */
export async function playa() {
  const { event, placement } = await findStage('afrikaburn-2027', 'why-not'), streets = streetsOf(event.site, placement)!; if (!streets) throw new Error('This site has no streets.');
  const ring = streets.lines.reduce((a, b) => b.width > a.width ? b : a), points = streetPoints(ring.curves), middle = (i: number) => { const v = points.map(p => p[i]); return Math.round((Math.min(...v) + Math.max(...v)) / 2); };
  return { at: [middle(0), middle(1)] as Point, streets, points };
}

/** Views that only the app has. home: the camera may go 60 metres from there, instead of from the stage. */
export async function fireViews() {
  const { at: [x, z] } = await playa(), same = { hour: -1, high: false, hide: [] as string[] };
  const views: { name: string; at: Point3; look: Point3; fov: number; home: Point3; hour: number; high: boolean; hide: string[] }[] = [
    { name: 'Burning sky', at: [0, 1.7, 40], look: [0, 13, 0], fov: 64, home: [0, 0, 0], ...same },
    { name: 'Burning heart', at: [x, 17, z + 26], look: [x, 16, z - 3], fov: 84, home: [x, 0, z], ...same },
  ];
  return views;
}

export async function fireData() {
  const { at } = await playa(), packed = (v: number[]) => Buffer.from(new Float32Array(v).buffer).toString('base64');
  return {
    /** For each symbol: the direction to its middle, x to the audience's right, y up, z towards the audience. Then half its height, one metre away, and how far its flames reach. */
    symbols: SYMBOLS.flatMap(({ half, across, up, tall }) => { const [a, u, h] = [across, up, half].map(v => v * Math.PI / 180); return [Math.sin(a) * Math.cos(u), Math.sin(u), -Math.cos(a) * Math.cos(u), Math.tan(h), tall].map(v => +v.toFixed(5)); }),
    shapes: [SHAPES.pixels, SHAPES.REACH, SHAPES.NEAREST, SHAPES.FAR], at, high: HEART.high, size: HEART.long / HEART_LONG,
    /** 13 numbers for each beam. */
    beams: packed(beams().flatMap(b => [...b.at, ...b.along, ...b.across, ...b.half, b.shade])),
  };
}
