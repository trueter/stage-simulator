// Sun, moon, stars and skyline for one place, as seen from a stage that faces a given way.
// Everything is worked out as north, up and east, and then turned to the stage: x to the audience's right, z towards the audience.
import type { Placement, Point2, Point3, Range, Site } from './types.ts';

const rad = Math.PI / 180;
const mixN = (a: number, b: number, k: number) => a + (b - a) * k;

/** Turns between the compass and the stage. heading: the compass direction from the stage towards the audience. */
export function frame(heading: number) {
  const tidy = (v: number) => Math.abs(v - Math.round(v)) < 1e-12 ? Math.round(v) : v, s = tidy(Math.sin(heading * rad)), c = tidy(Math.cos(heading * rad));
  return {
    /** Metres north and east to x and z. */
    toStage: (north: number, east: number): Point2 => [north * s - east * c, north * c + east * s],
    /** x and z to metres north and east. */
    toCompass: (x: number, z: number): Point2 => [x * s + z * c, z * s - x * c],
  };
}

/** Moves a point on the site's map (metres north and east) to x and z on the stage. */
export const siteToStage = ({ at, heading }: Placement) => { const { toStage } = frame(heading); return (north: number, east: number) => toStage(north - at[0], east - at[1]); };

/** The sun and the stars for a date: what a site needs besides its position. zone: hours ahead of UTC. */
export function sunOn(date: string, longitude: number, zone: number): Pick<Site, 'declination' | 'solarNoon' | 'sidereal'> {
  const days = (Date.parse(date + 'T00:00:00Z') - Date.UTC(2000, 0, 1, 12)) / 864e5, at = (hour: number) => days + (hour - zone) / 24; // days since the year 2000, at a clock time on the site
  const d = at(12), g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d, l = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, tilt = (23.439 - 3.6e-7 * d) * rad;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)) / rad, wrap = (v: number, n: number) => ((v % n) + n) % n, early = wrap(q - ra + 180, 360) - 180; // how far the real sun is ahead of the clock's, in degrees
  return { declination: Math.asin(Math.sin(tilt) * Math.sin(l)) / rad, solarNoon: 12 + zone - (longitude + early) / 15, sidereal: wrap(18.697374558 + 24.06570982441908 * at(2), 24) };
}

// ---- Stars ----
export const starDir = (ra: number, dec: number) => { const a = ra * 15 * rad, d = dec * rad; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]; };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const GALAXY = (() => { const x = starDir(266.405 / 15, -28.936), z = starDir(192.859 / 15, 27.128); return [x, cross(z, x), z]; })(); // towards its centre, sideways, and its pole
// bright stars: right ascension in hours, declination, magnitude, warmth (0 blue, 1 orange)
export const BRIGHT: [ra: number, dec: number, magnitude: number, warmth: number][] = [[6.752, -16.72, -1.46, .1], [6.399, -52.7, -.74, .3], [14.66, -60.83, -.27, .5], [14.261, 19.18, -.05, .8], [5.242, -8.2, .13, .05], [7.655, 5.22, .34, .4], [1.629, -57.24, .46, 0], [5.919, 7.41, .5, 1], [14.064, -60.37, .61, 0], [19.846, 8.87, .77, .2], [12.443, -63.1, .77, 0], [4.599, 16.51, .85, .9], [16.49, -26.43, .96, 1], [13.42, -11.16, .97, 0], [7.755, 28.03, 1.14, .7], [22.961, -29.62, 1.16, .2], [12.795, -59.69, 1.25, 0], [10.139, 11.97, 1.4, .1], [6.977, -28.97, 1.5, 0], [12.519, -57.11, 1.63, .95], [17.56, -37.1, 1.62, 0], [5.418, 6.35, 1.64, 0], [9.22, -69.72, 1.68, .2], [5.604, -1.2, 1.69, 0], [5.679, -1.94, 1.77, 0], [22.137, -46.96, 1.74, .05], [8.159, -47.34, 1.8, 0], [18.403, -34.38, 1.85, .1], [7.14, -26.39, 1.84, .4], [8.375, -59.51, 1.86, .8], [17.622, -43, 1.87, .4], [16.811, -69.03, 1.91, .8], [20.427, -56.74, 1.94, 0], [8.745, -54.71, 1.96, .1], [6.378, -17.96, 1.98, 0], [9.46, -8.66, 1.98, .8], [18.921, -26.3, 2.05, 0], [14.111, -36.37, 2.06, .7], [5.533, -.3, 2.23, 0], [5.796, -9.67, 2.09, 0], [9.133, -43.43, 2.21, .9], [8.06, -40, 2.25, 0], [9.285, -59.28, 2.25, .3], [16.836, -34.29, 2.29, .8], [16.006, -22.62, 2.32, 0], [14.592, -42.16, 2.31, 0], [14.699, -47.39, 2.3, 0], [13.665, -53.47, 2.3, 0], [17.708, -39.03, 2.41, 0], [7.402, -29.3, 2.45, 0], [9.369, -55.01, 2.5, 0], [12.139, -50.72, 2.52, 0], [13.926, -47.29, 2.55, 0], [16.091, -19.81, 2.62, 0], [15.981, -26.11, 2.89, 0], [17.531, -37.3, 2.7, 0], [18.35, -29.83, 2.7, .7], [18.466, -25.42, 2.81, .7], [19.043, -29.88, 2.6, .1], [18.097, -30.42, 2.98, .7], [12.252, -58.75, 2.8, 0], [12.356, -60.4, 3.59, .8], [16.353, -25.59, 2.89, 0], [16.598, -28.22, 2.82, 0], [17.202, -43.24, 3.33, .2], [16.864, -38.05, 3.04, 0], [16.91, -42.36, 3.6, .7], [17.793, -40.13, 3.03, .3], [12.62, -69.14, 2.69, 0], [12.26, -17.54, 2.59, 0], [12.573, -23.4, 2.65, .5], [12.169, -22.62, 3.02, .7], [12.498, -16.52, 2.95, 0], [20.691, 45.28, 1.25, .1], [18.616, 38.78, .03, .1]];

// ---- Colours of the sky ----
export interface SkyColours { zenith: Point3; near: Point3; far: Point3; sun: Point3; sunI: number; skyI: number; exposure: number; night: number }
const hex = (h: number) => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => Math.pow(v / 255, 2.2));
// sun height: zenith, horizon towards the sun, horizon away from it, sun colour, sun strength, sky light strength, exposure
const KEYS: any[][] = ([
  [-16, 0x070b20, 0x1a1f3a, 0x161a34, 0xffffff, 0, .75, 1.15], [-9, 0x101a44, 0x5a3452, 0x282a50, 0xffffff, 0, .6, 1.12], [-4, 0x182452, 0xd0603a, 0x3a3058, 0xff7030, 0, .5, 1.05],
  [-.5, 0x33487e, 0xff8a3c, 0x7a5a78, 0xff6a28, .5, .85, 1], [3, 0x4a6a9e, 0xffb060, 0xa88a94, 0xff8a3e, 2.5, 1.3, 1.05], [7, 0x4a74aa, 0xfbb562, 0x9c9094, 0xffa04e, 3.2, 1.4, .95], [10, 0x4f82bd, 0xf6d3a0, 0xb8bcc4, 0xffc07a, 3.9, 1.6, .95], [25, 0x3f7cc4, 0xdfe0d8, 0xc4d2dc, 0xffe6c4, 4.8, 1.9, .85], [60, 0x2f70c0, 0xd2dde2, 0xc8d8e2, 0xfff3e0, 5.2, 2, .8],
] as number[][]).map(k => [k[0], hex(k[1]), hex(k[2]), hex(k[3]), hex(k[4]), k[5], k[6], k[7]]);
export function skyAt(alt: number): SkyColours {
  let i = 0; while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0]))), m = (n: number): any => Array.isArray(a[n]) ? a[n].map((v: number, j: number) => mixN(v, b[n][j], k)) : mixN(a[n], b[n], k);
  return { zenith: m(1), near: m(2), far: m(3), sun: m(4), sunI: m(5), skyI: m(6), exposure: m(7), night: 1 - Math.max(0, Math.min(1, (alt + 7) / 13)) };
}

// ---- The skyline ----
const wob = (a: number) => .05 * Math.sin(a * 1.9) + .035 * Math.sin(a * 4.7 + 1) + .02 * Math.sin(a * 9.1 + 2);
const height = (pts: Point2[], a: number) => { for (let i = 1; i < pts.length; i++) if (a >= pts[i - 1][0] && a <= pts[i][0]) { const [p, q] = [pts[i - 1], pts[i]]; return Math.max(0, p[1] + (q[1] - p[1]) * (a - p[0]) / (q[0] - p[0] || 1)); } return 0; };
const compass = (d: number[]) => (Math.atan2(d[2], d[0]) / rad + 360) % 360;

export type Sky = ReturnType<typeof createSky>;
export function createSky(site: Site, heading = 90) {
  const LAT = site.latitude * rad, LON = site.longitude, DEC = site.declination * rad, NOON = site.solarNoon, { toStage, toCompass } = frame(heading);
  const turned = ([n, up, e]: number[]): Point3 => { const [x, z] = toStage(n, e); return [x, up, z]; };

  function trueSun(hour: number) { // unit vector towards the sun (north, up, east), and its height in degrees
    const H = (hour - NOON) * 15 * rad, up = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H);
    const east = -Math.cos(DEC) * Math.sin(H), north = Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H);
    return { dir: [north, up, east], alt: Math.asin(up) / rad };
  }
  let from: number | null = null; // compass direction, as an angle, where the sun clears the skyline
  function sun(hour: number) { // For sites with a steep sunrise: in the morning the sun drifts sideways less at first and catches up by noon; height and time stay true
    const s = trueSun(hour), h = ((hour % 24) + 24) % 24; if (from === null || h > NOON || h < NOON - 12) return s;
    const a = Math.atan2(s.dir[2], s.dir[0]), k = Math.max(0, Math.min(1, (s.alt - 10) / 32)), g = .3 + .7 * k * k * (3 - 2 * k), b = a > from ? from + (a - from) * .3 : from + (a - from) * g, c = Math.hypot(s.dir[0], s.dir[2]);
    return { dir: [Math.cos(b) * c, s.dir[1], Math.sin(b) * c], alt: s.alt };
  }
  const morningSun = (alt: number) => { let h = Math.floor(NOON) - 6; while (h < NOON && sun(h).alt < alt) h += .01; return compass(sun(h).dir); };
  const ranges: Range[] = site.skyline?.(morningSun) ?? [];
  const ridge = (az: number) => { let m = 0; for (const [, p] of ranges) for (const a of [az, az + 360]) m = Math.max(m, height(p, a)); return m; };
  const clearance = (h: number) => { const s = sun(h); return s.alt - ridge(compass(s.dir)); };
  const meet = (a: number, b: number) => { for (let h = a; h < b; h += .005) if ((clearance(h) > .1) !== (clearance(a) > .1)) return h; return b; };
  let early = Math.round((NOON - 7.13) * 100) / 100; while (clearance(early) > .1 && early > NOON - 12) early -= .5;
  const sunup = meet(early, NOON); if (site.steepSunrise) { const d = trueSun(sunup).dir; from = Math.atan2(d[2], d[0]); }
  const sundown = meet(Math.round((NOON + 2.37) * 100) / 100, NOON + 12);

  return {
    /** Clock times at which the sun clears the skyline and goes behind it. */
    sunup, sundown,
    /** Clock time in the evening at which the sun has sunk to a height in degrees, or midnight by the sun if it does not get that low. */
    evening(alt: number) { let h = NOON; while (h < NOON + 12 && trueSun(h).alt > alt) h += .01; return h; },
    /** Unit vector towards the sun, and its height in degrees. */
    sunAt(hour: number) { const s = sun(hour); return { dir: turned(s.dir), alt: s.alt }; },
    /** A waning moon that climbs over the plain after dark. */
    moonAt(hour: number) {
      const h = ((hour - 12 + 24) % 24), a = (h - 6) / 12 * Math.PI, up = Math.sin(a) * .8 + .12;
      const v = [LAT < 0 ? .55 : -.55, up, Math.cos(a) * .8], l = Math.hypot(...v); return turned(v.map(c => c / l));
    },
    /** Rows of the matrix from star coordinates (right ascension, declination) to x, y, z. The sky turns with the real sidereal time. */
    skyTurn(hour: number) {
      const h = hour < 12 ? hour + 24 : hour, t = (site.sidereal + (h - 2) * 1.00274 + LON / 15) * 15 * rad, c = Math.cos(t), s = Math.sin(t), a = Math.sin(LAT), b = Math.cos(LAT);
      const rows = [[-a * c, -a * s, b], [b * c, b * s, a], [-s, c, 0]], cols = [0, 1, 2].map(k => turned(rows.map(r => r[k]))); return [0, 1, 2].map(i => cols.map(c => c[i]));
    },
    /** Height of the skyline in a compass direction, in degrees. */
    ridge,
    /** How far the sun stands above the skyline, in degrees. */
    clearance,
    /** Compass direction of a vector on the stage, in degrees. */
    compass: (x: number, z: number) => { const [n, e] = toCompass(x, z); return Math.atan2(e, n) / rad; },
    partOfDay(h: number) { const a = sun(h).alt, am = ((h % 24) + 24) % 24 < NOON; return a > 28 ? 'Midday' : (am ? clearance(h) > 5 : a > 6) ? (am ? 'Morning' : 'Afternoon') : a > -1 ? (am ? 'Sunrise' : 'Sunset') : a > -12 ? (am ? 'Dawn' : 'Dusk') : 'Night'; },
    /** One strip per range: positions on a far ring, plus [compass degrees, share of the height, range height, haze]. */
    mountains() {
      const pos: number[] = [], inf: number[] = [], ix: number[] = [], R = 345, ROW = 6;
      ranges.forEach(([haze, pts], k) => { const a0 = pts[0][0], a1 = pts.at(-1)![0], as = new Set(pts.map(p => p[0])); for (let a = a0; a < a1; a += .16) as.add(a); const list = [...as].sort((x, y) => x - y), r = R - k * 3, base = pos.length / 3;
        list.forEach((a, i) => { const el = height(pts, a) + (i && i < list.length - 1 ? wob(a) : 0), c = Math.cos(a * rad), s = Math.sin(a * rad), top = Math.tan(Math.max(0, el) * rad) * r;
          for (let j = 0; j <= ROW; j++) { const v = j / ROW; pos.push(...turned([c * r, -2.5 + (top + 2.5) * v, s * r])); inf.push(a, v, el, haze); }
          if (i) for (let j = 0; j < ROW; j++) { const p = base + (i - 1) * (ROW + 1) + j, q = p + ROW + 1; ix.push(p, q, p + 1, p + 1, q, q + 1); } }); });
      return { pos, inf, ix };
    },
  };
}

export const clock = (h: number) => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
