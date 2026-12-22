// Painted textures, and the lighting that is worked out once per vertex:
// how much of the sky each point sees, and how strongly each light zone reaches it.
import * as T from 'three';

const canvas = (w, h, f, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = 8; if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...o.repeat); } return t; };
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pixels = (g, w, h, f) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = f(x, y); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } g.putImageData(im, 0, 0); };
// tileable value noise
const N = 256, grid = Array.from({ length: N * N }, rnd), nz = (x, y, p) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i, j) => grid[((j % p + p) % p) * N + ((i % p + p) % p)]; return (q(X, Y) * (1 - a) + q(X + 1, Y) * a) * (1 - b) + (q(X, Y + 1) * (1 - a) + q(X + 1, Y + 1) * a) * b; };
const fbm = (u, v, p, oct = 4) => { let s = 0, k = .5; for (let i = 0; i < oct; i++) { s += k * nz(u * p, v * p, p); p *= 2; k /= 2; } return s; };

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

export function textures() {
  const wood = canvas(256, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const n = fbm(x / w, y / h * .12, 16), r = .5 + .5 * Math.sin((x / w * 9 + n * 5) * 6.28), k = .68 + .22 * r + .22 * fbm(x / w, y / h * .06, 32, 3); return [205 * k, 142 * k, 88 * k]; }), { repeat: [1, 1] });
  const plank = (x, y, w, h) => { const cell = (x / w * 3) % 1, u = Math.abs(cell - .5) * w / 3, v = Math.abs(y / h - .5) * h * .94, d = (u + v) / 30, n = Math.floor(d), e = d - n, s = Math.sign(cell - .5) * Math.sign(y / h - .5), along = (u - v) / 90, tone = grid[(n * 13 + Math.floor(x / w * 3) * 7 + (s > 0 ? 31 : 0)) % 999]; return { e, tone, grain: fbm(d * .13 + tone, along * .06 + tone, 32, 3) }; };
  const booth = canvas(1536, 582, (g, w, h) => pixels(g, w, h, (x, y) => { const p = plank(x, y, w, h), k = (.5 + .42 * p.tone) * (.62 + .75 * p.grain) * (p.e < .06 || p.e > .97 ? .3 : 1), f = y < 16 || y > h - 16 || x < 14 || x > w - 14 ? .75 : 1; return [222 * k * f, 138 * k * f, 74 * k * f]; }));
  const boothBump = canvas(768, 291, (g, w, h) => pixels(g, w, h, (x, y) => { const p = plank(x * 2, y * 2, w * 2, h * 2), k = p.e < .07 || p.e > .96 ? 20 : 190 + 50 * p.grain; return [k, k, k]; }), { data: true });
  const sand = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, f = fbm(u, v, 4, 5), q = Math.max(0, Math.min(1, (f - .3) * 2.2)), k = .74 + .3 * fbm(u, v, 32, 3) + (rnd() - .5) * .22; return [(128 + 48 * q) * k, (108 + 34 * q) * k, (88 + 22 * q) * k]; }), { repeat: [1, 1] });
  const sandBump = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, k = 255 * Math.min(1, fbm(u, v, 16, 4) * .9 + (rnd() > .985 ? .35 : 0) + rnd() * .08); return [k, k, k]; }), { data: true, repeat: [1, 1] });
  const paint = canvas(1024, 512, (g, w, h) => { pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, d = fbm(u, v, 8, 5), st = Math.pow(fbm(u * 1, v * .08, 64, 2), 3) * 1.6 * v, k = .8 + .3 * d - st * .4; return [176 * k, (86 + 26 * st) * k, 68 * k]; }); for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 5; g.fillStyle = `rgba(90,40,20,${.2 + rnd() * .4})`; g.beginPath(); g.ellipse(x, y, r, r * 1.3, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(110,50,25,.13)'; g.fillRect(x - r * .4, y, r * .8, 20 + rnd() * 90); } });
  const cloth = canvas(256, 256, (g, w, h) => pixels(g, w, h, (x, y) => { const k = 200 + 28 * ((x % 4 < 2) !== (y % 4 < 2)) + 40 * (fbm(x / w, y / h, 8) - .5); return [k, k, k]; }), { repeat: [14, 14] });
  const parasol = canvas(512, 512, (g, w) => {
    const c = w / 2; g.translate(c, c); const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
    ring(256, '#f1a02c'); ring(244, '#d81e63'); ring(140, '#7d2496'); ring(132, '#f3b26c'); ring(120, '#c81d58');
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.2832); g.fillStyle = i % 2 ? '#fff1da' : '#ffc23c'; g.beginPath(); g.ellipse(192, 0, 40, 12, 0, 0, 7); g.fill(); g.fillStyle = i % 2 ? '#b3277f' : '#e2442c'; g.beginPath(); g.ellipse(190, 0, 24, 6, 0, 0, 7); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(34, 0); g.quadraticCurveTo(76, 15, 116, 0); g.quadraticCurveTo(76, -15, 34, 0); g.fill(); g.rotate(Math.PI / 16); g.strokeStyle = '#8a1746'; g.lineWidth = 3; g.beginPath(); g.moveTo(140, 0); g.lineTo(246, 0); g.stroke(); g.fillStyle = '#fff6e4'; for (const r of [160, 226]) { g.beginPath(); g.arc(r, 0, 5, 0, 7); g.fill(); } g.restore(); }
    ring(32, '#fff3d8'); ring(16, '#f7a52d');
  });
  const rug = canvas(1024, 640, (g, w, h) => {
    const C = ['#231a2a', '#cdb491', '#74302f', '#28243c', '#b0713f', '#87393c'], fr = (m, c) => { g.fillStyle = c; g.fillRect(m, m, w - 2 * m, h - 2 * m); };
    fr(0, C[1]); fr(8, C[0]); fr(22, C[1]); fr(84, C[2]); fr(94, C[1]); fr(100, C[2]);
    const dia = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 4; i++) { const [p, q] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i], [r, s] = [[0, 1], [-1, 0], [0, -1], [1, 0]][i]; for (let k = 0; k < 5; k++) { const e = k / 5; g.lineTo(x + a * (p * (1 - e) + r * e), y + b * (q * (1 - e) + s * e)); g.lineTo(x + a * (p * (1 - e) + r * (e + .2)), y + b * (q * (1 - e) + s * (e + .2) * .9)); } } g.closePath(); g.fill(); };
    for (let x = 53; x < w; x += 46) for (const y of [53, h - 53]) { dia(x, y, 20, 24, C[2]); dia(x, y, 10, 12, C[4]); }
    for (let y = 99; y < h - 60; y += 45) for (const x of [53, w - 53]) { dia(x, y, 20, 20, C[3]); dia(x, y, 9, 9, C[4]); }
    for (let x = 140; x < w - 110; x += 38) for (let y = 130; y < h - 110; y += 38) dia(x + (y / 38 % 2 | 0) * 19, y, 6, 6, (x + y) % 3 ? C[1] : C[4]);
    for (const [x, s] of [[w * .25, .72], [w * .5, 1], [w * .75, .72]]) [[150, C[0]], [134, C[1]], [118, C[3]], [92, C[5]], [66, C[1]], [48, C[2]], [22, C[4]]].forEach(([r, c]) => dia(x, h / 2, r * s, r * 1.15 * s, c));
    const im = g.getImageData(0, 0, w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const k = (.86 + .14 * (y % 3 === 0 ? 0 : 1)) * (.84 + .3 * grid[(y * 7 + (x >> 2) * 131) % 60000]); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } g.putImageData(im, 0, 0);
  });
  // round umbrella cover, seen from above: panels, swirls and a dotted hem
  const umb = (a, b, line, dot) => canvas(512, 512, (g, w) => { const c = w / 2; g.translate(c, c); g.fillStyle = a; g.fillRect(-c, -c, w, w);
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.2832); if (i % 2) { g.fillStyle = b; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, -.196, .196); g.fill(); } g.strokeStyle = line; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(80, 0); g.bezierCurveTo(130, 6 * s, 190, 52 * s, 206, 20 * s); g.bezierCurveTo(212, 4 * s, 186, 4 * s, 184, 18 * s); g.stroke(); } g.restore(); }
    for (const [r, k] of [[70, 6], [222, 9], [250, 7]]) { g.strokeStyle = line; g.lineWidth = k; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.fillStyle = dot; for (let i = 0; i < 48; i++) { const q = i / 48 * 6.2832; g.beginPath(); g.arc(Math.cos(q) * 236, Math.sin(q) * 236, 5, 0, 7); g.fill(); } });
  const umbBlue = umb('#3f7fc4', '#7db7e0', '#fff0d0', '#ffcf6a'), umbPink = umb('#d02a86', '#f06ab0', '#ffe9c8', '#ffcf6a');
  // patterned cloth for the poufs: ribs of ikat diamonds, repeated round the seat
  const ikat = (bg, a, b, c2) => canvas(512, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = (i + .5) * 32; for (let j = 0; j < 7; j++) { const y = (j + .5) * h / 7; [[15, 18, a], [10, 12, i % 2 ? b : bg], [5, 6, c2]].forEach(([p, q, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - p, y); g.lineTo(x, y - q); g.lineTo(x + p, y); g.lineTo(x, y + q); g.fill(); }); } g.fillStyle = 'rgba(20,5,20,.45)'; g.fillRect(i * 32 - 2, 0, 4, h); } }, { repeat: [1, 1] });
  const poufA = ikat('#7a1f3a', '#e6c9a0', '#c8562c', '#2a2344'), poufB = ikat('#4b2f78', '#d9c8e6', '#b8387a', '#e0a050');
  // the players' top plates: screen, jog wheel, lit buttons; and the mixer
  const player = canvas(256, 316, (g) => { g.fillStyle = '#17171b'; g.fillRect(0, 0, 256, 316); g.fillStyle = '#0b1a30'; g.fillRect(44, 14, 168, 82); g.fillStyle = '#3aa0ff'; for (let i = 0; i < 42; i++) { const q = 4 + 24 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * .37)); g.fillRect(48 + i * 3.9, 54 - q / 2, 2.4, q); } g.fillStyle = '#ff9a3a'; g.fillRect(48, 82, 90, 6); for (const [r, c] of [[92, '#2e2e34'], [84, '#8fc6ff'], [80, '#232328'], [34, '#5fb0ff'], [30, '#101014']]) { g.fillStyle = c; g.beginPath(); g.arc(128, 202, r, 0, 7); g.fill(); } for (const [x, y, c] of [[24, 292, '#35e070'], [24, 264, '#ff9a2a'], [230, 40, '#ffcf4a'], [230, 70, '#ff4a4a']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } });
  const mixer = canvas(256, 300, (g) => { g.fillStyle = '#141417'; g.fillRect(0, 0, 256, 300); for (let i = 0; i < 4; i++) { const x = 46 + i * 54; for (let j = 0; j < 5; j++) { g.fillStyle = '#3c3c44'; g.beginPath(); g.arc(x, 26 + j * 30, 10, 0, 7); g.fill(); g.fillStyle = '#e8e8ee'; g.fillRect(x - 1, 17 + j * 30, 3, 9); } g.fillStyle = '#08080a'; g.fillRect(x - 3, 180, 6, 80); g.fillStyle = '#d8d8de'; g.fillRect(x - 11, 196 + i * 11, 22, 11); for (let j = 0; j < 9; j++) { g.fillStyle = j > 6 ? '#ff4a3a' : j > 4 ? '#ffc23a' : '#3ae06a'; g.fillRect(x + 16, 246 - j * 8, 5, 5); } g.fillStyle = '#ff9a2a'; g.fillRect(x - 9, 164, 18, 8); } g.fillStyle = '#d8d8de'; g.fillRect(118, 274, 18, 18); });
  const planks = canvas(1024, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const c = x / w * 34, i = Math.floor(c), e = c - i, j = (y / h + grid[i * 3 + 1]) % 1, end = Math.abs(j - .5) < .003, k = (.62 + .4 * grid[i * 17 + (j > .5 ? 5 : 9)]) * (.72 + .5 * fbm(x / w + i * .13, y / h * .1, 64, 3)) * (e < .045 || e > .965 || end ? .25 : 1); return [214 * k, 158 * k, 108 * k]; }));
  return { planks, umbBlue, umbPink, poufA, poufB, player, mixer, wood, booth, boothBump, sand, sandBump, paint, cloth, parasol, rug };
}

// ---- Light worked out once per vertex ----
export function lightPoints(px) { // pixels gathered into short pieces, weighted by how much light they give
  const out = [], total = new Float32Array(8), W = { flower: .3, cloud: .75, hang: .08, uplight: .3, umbrella: .45, neoncloud: .5, fill: .9, outline: .5 }; let cur = null;
  for (const p of px) {
    if (p.kind === 'laser') { p.weight = 0; continue; }
    const w = p.len ? p.len * (p.kind === 'star' ? .55 : p.kind === 'pyramid' ? .72 : p.kind === 'under' ? .7 : p.kind === 'tree' ? .3 : p.kind === 'flower' ? .03 : p.kind === 'outline' ? .06 : .5) : W[p.kind] * Math.max(.4, p.size * (p.kind === 'fill' ? 2.4 : p.kind === 'uplight' ? 20 : 1.6)); p.weight = w; total[p.zone] += w;
    const step = p.kind === 'flower' || p.kind === 'outline' ? 99 : p.kind === 'pyramid' ? .8 : p.zone === 3 || p.zone === 4 ? .17 : .4;
    if (cur && p.len && cur.f === p.f && cur.len + p.len <= step) { const k = w / (cur.w + w); cur.x += (p.x - cur.x) * k; cur.y += (p.y - cur.y) * k; cur.z += (p.z - cur.z) * k; cur.w += w; cur.len += p.len; }
    else { cur = { x: p.x, y: p.y, z: p.z, w, len: p.len, f: p.f, zone: p.zone }; out.push(cur); }
  }
  for (const p of px) p.weight /= total[p.zone] || 1;
  return out.map(o => [o.x, o.y, o.z, o.w, o.zone]);
}

export function baker(st, lights) {
  const L = new Float32Array(lights.flat()), nL = lights.length, blocks = st.blocks.map(b => ({ ...b, inv: b.m.clone().invert().elements }));
  const tris = []; st.rim.forEach((p, i) => tris.push([st.apex, p, st.rim[(i + 1) % 6]])); { const [a, b, c, d] = st.flap; tris.push([a, b, d], [a, d, c]); }
  const T3 = tris.map(([a, b, c]) => [a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z]);
  const dirs = Array.from({ length: 20 }, (_, i) => { const z = 1 - (i + .5) / 10, a = i * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; });
  const blocked = (x, y, z, dx, dy, dz) => {
    for (const t of T3) { const px = dy * t[8] - dz * t[7], py = dz * t[6] - dx * t[8], pz = dx * t[7] - dy * t[6], det = t[3] * px + t[4] * py + t[5] * pz; if (Math.abs(det) < 1e-7) continue; const sx = x - t[0], sy = y - t[1], sz = z - t[2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const qx = sy * t[5] - sz * t[4], qy = sz * t[3] - sx * t[5], qz = sx * t[4] - sy * t[3], v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; if ((t[6] * qx + t[7] * qy + t[8] * qz) / det > .02) return true; }
    for (const b of blocks) if (hitBlock(b, x, y, z, dx, dy, dz) < 40) return true;
    return false;
  };
  return (x, y, z, nx, ny, nz, o, tent) => { // o: 8 zone strengths, the share of open sky, then candle light
    o.fill(0);
    for (let i = 0, k = 0; i < nL; i++, k += 5) {
      const dx = L[k] - x, dy = L[k + 1] - y, dz = L[k + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 110) continue;
      const c = dx * nx + dy * ny + dz * nz, cc = tent ? Math.abs(c) : c; if (cc <= 0) continue; const s = d2 + .035; o[L[k + 4]] += L[k + 3] * cc / (s * Math.sqrt(s));
    }
    for (const l of st.lamps) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 14) continue; const c = dx * nx + dy * ny + dz * nz; if (c > 0) { const s = d2 + .03; o[9] += .1 * c / (s * Math.sqrt(s)); } }
    if (tent) { o[8] = .55; return; }
    let vis = 0, sum = 0; x += nx * .04; y += ny * .04; z += nz * .04;
    for (const [dx, dy, dz] of dirs) { const c = dx * nx + dy * ny + dz * nz; if (c <= 0) continue; sum += c; if (dy < 0) vis += c * .35; else if (!blocked(x, y, z, dx, dy, dz)) vis += c; }
    o[8] = sum ? vis / sum : .4;
  };
}

export function hitBlock(b, x, y, z, dx, dy, dz) { // distance along the ray to a block, or Infinity
  const e = b.inv ??= b.m.clone().invert().elements, ox = e[0] * x + e[4] * y + e[8] * z + e[12], oy = e[1] * x + e[5] * y + e[9] * z + e[13], oz = e[2] * x + e[6] * y + e[10] * z + e[14], vx = e[0] * dx + e[4] * dy + e[8] * dz, vy = e[1] * dx + e[5] * dy + e[9] * dz, vz = e[2] * dx + e[6] * dy + e[10] * dz;
  let n = -Infinity, f = Infinity; for (const [o, v, a, c] of [[ox, vx, b.x0, b.x1], [oy, vy, b.y0, b.y1], [oz, vz, b.z0, b.z1]]) { if (Math.abs(v) < 1e-9) { if (o < a || o > c) return Infinity; continue; } const p = (a - o) / v, q = (c - o) / v; n = Math.max(n, Math.min(p, q)); f = Math.min(f, Math.max(p, q)); }
  return n > .02 && n <= f ? n : Infinity;
}
