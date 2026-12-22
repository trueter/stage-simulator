// Painted textures: the ones every stage needs, and the tools a stage uses to paint its own.
import * as T from 'three';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
/** A picture drawn by code. data: numbers instead of colours, for bumps. */
const canvas = (w: number, h: number, f: Draw, o: { data?: boolean; repeat?: [number, number] } = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; f(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = 8; if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...o.repeat); } return t; };
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Colours a picture pixel by pixel. */
const pixels = (g: CanvasRenderingContext2D, w: number, h: number, f: (x: number, y: number) => number[]) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = f(x, y); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } g.putImageData(im, 0, 0); };
// tileable value noise
const N = 256, grid = Array.from({ length: N * N }, rnd), nz = (x: number, y: number, p: number) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i: number, j: number) => grid[((j % p + p) % p) * N + ((i % p + p) % p)]; return (q(X, Y) * (1 - a) + q(X + 1, Y) * a) * (1 - b) + (q(X, Y + 1) * (1 - a) + q(X + 1, Y + 1) * a) * b; };
const fbm = (u: number, v: number, p: number, oct = 4) => { let s = 0, k = .5; for (let i = 0; i < oct; i++) { s += k * nz(u * p, v * p, p); p *= 2; k /= 2; } return s; };

export function noiseTexture() { // tileable cloud noise, spread over the full range
  const n = 512, a = new Float32Array(n * n); let lo = 9, hi = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = fbm(x / n, y / n, 8, 5); a[y * n + x] = k; lo = Math.min(lo, k); hi = Math.max(hi, k); }
  const d = new Uint8Array(n * n * 4); a.forEach((k, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 * (k - lo) / (hi - lo); d[i * 4 + 3] = 255; });
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function galaxyTexture() { // the Milky Way unrolled: 360 degrees along it, 34 degrees to each side, its centre in the middle
  const w = 1536, h = 288, d = new Uint8Array(w * h * 4), E = Math.exp, spots = [[-1.274, -.011, .02, .8], [.106, -.021, .016, .7], [.29, -.014, .012, .5], [-.12, .012, .012, .45], [-.96, -.01, .009, .3], [-.42, .02, .01, .3]];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const l = (x / w - .5) * 6.2832, b = (y / h - .5) * 1.2, u = x / w, v = y / h * .19, near = E(-l * l * .55), core = E(-l * l * 2.6);
    const big = fbm(u, v, 8, 4), wx = u + (big - .47) * .05, wy = v + (big - .47) * .04, fine = fbm(wx, wy, 60, 3) / .875 * .97, clump = fbm(wx + .5, wy, 20, 4), warp = (clump - .47) * .03, rid = 1 - Math.abs(2 * fbm(wx + .31 + warp, wy + .17 + warp, 28, 4) / .94 - 1), rid2 = 1 - Math.abs(2 * fbm(wx + .11, wy + .4 + warp, 64, 3) / .875 - 1);
    const t = .05 + .075 * near, a = Math.abs(b) / t, disk = E(-Math.pow(a, 1.25)), bulge = E(-Math.pow((l / .36) ** 2 + (b / .2) ** 2, .8)), halo = E(-((b / .28) ** 2)) * (.05 + .13 * near);
    let I = (disk * (.3 + .55 * near) + bulge * .62) * (.3 + .75 * fine + .85 * clump) + halo;
    const mid = b - .008 + (big - .47) * .07 + (clump - .47) * .1, lane = E(-((mid / (.03 + .045 * near)) ** 2)), arm = E(-(((b - .1 - .26 * l + (big - .47) * .22) / .035) ** 2)) * E(-((l - .12) ** 2) * 14);
    const web = Math.max(0, rid - .66) * 1.9 + Math.max(0, rid2 - .6) * 1.1, tau = lane * (.42 + 1.9 * web + 2.4 * Math.max(0, clump - .46)) * (.4 + .9 * near) + arm * (.5 + web) * 1.1 + disk * web * .8 + 1.2 * E(-(((l + .99) / .05) ** 2) - ((b + .005) / .045) ** 2);
    const cut = E(-1.75 * tau), grain = rnd(); I *= cut; let R = I * (.8 + .32 * core + .16 * Math.min(1, tau)), G = I * (.82 + .04 * core), B = I * (1.02 - .34 * core - .22 * Math.min(1, tau));
    for (const [sl, sb, r, k] of spots) { const q = ((l - sl) ** 2 + (b - sb) ** 2) / (r * r); if (q < 8) { const e = k * E(-q) * (.3 + 1.2 * fine) * .42; R += e; G += e * .3; B += e * .5; } }
    const s = grain > .988 ? 1 + 1.6 * rnd() * Math.min(1, I * 2) : .94 + .12 * grain; d[i] = 255 * Math.min(1, Math.sqrt(R * s * .8)); d[i + 1] = 255 * Math.min(1, Math.sqrt(G * s * .8)); d[i + 2] = 255 * Math.min(1, Math.sqrt(B * s * .8)); d[i + 3] = 255;
  }
  const t = new T.DataTexture(d, w, h); t.wrapS = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
}

/** What a stage's look paints with: noise that repeats at the edges, random numbers that are the same on every visit, and a grid of them. */
export const brushes = { canvas, pixels, fbm, grid, rnd };
export type Brushes = typeof brushes;

export type Textures = Record<string, T.Texture>;
export function textures(): Textures {
  const wood = canvas(256, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const n = fbm(x / w, y / h * .12, 16), r = .5 + .5 * Math.sin((x / w * 9 + n * 5) * 6.28), k = .68 + .22 * r + .22 * fbm(x / w, y / h * .06, 32, 3); return [205 * k, 142 * k, 88 * k]; }), { repeat: [1, 1] });
  const sand = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, f = fbm(u, v, 4, 5), q = Math.max(0, Math.min(1, (f - .3) * 2.2)), k = .74 + .3 * fbm(u, v, 32, 3) + (rnd() - .5) * .22; return [(128 + 48 * q) * k, (108 + 34 * q) * k, (88 + 22 * q) * k]; }), { repeat: [1, 1] });
  const sandBump = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, k = 255 * Math.min(1, fbm(u, v, 16, 4) * .9 + (rnd() > .985 ? .35 : 0) + rnd() * .08); return [k, k, k]; }), { data: true, repeat: [1, 1] });
  const cloth = canvas(256, 256, (g, w, h) => pixels(g, w, h, (x, y) => { const k = 200 + 28 * +((x % 4 < 2) !== (y % 4 < 2)) + 40 * (fbm(x / w, y / h, 8) - .5); return [k, k, k]; }), { repeat: [14, 14] });
  const planks = canvas(1024, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const c = x / w * 34, i = Math.floor(c), e = c - i, j = (y / h + grid[i * 3 + 1]) % 1, end = Math.abs(j - .5) < .003, k = (.62 + .4 * grid[i * 17 + (j > .5 ? 5 : 9)]) * (.72 + .5 * fbm(x / w + i * .13, y / h * .1, 64, 3)) * (e < .045 || e > .965 || end ? .25 : 1); return [214 * k, 158 * k, 108 * k]; }));
  return { wood, sand, sandBump, cloth, planks };
}
