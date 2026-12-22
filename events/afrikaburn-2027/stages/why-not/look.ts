// How Why Not looks on the page: painted textures, materials and what the disco balls reflect. The exported files do not need any of this.
import * as T from 'three';
import type { Brushes, Look, MaterialTools } from '@stage/renderer';

function paint({ canvas, pixels, fbm, grid, rnd }: Brushes) {
  const plank = (x: number, y: number, w: number, h: number) => { const cell = (x / w * 3) % 1, u = Math.abs(cell - .5) * w / 3, v = Math.abs(y / h - .5) * h * .94, d = (u + v) / 30, n = Math.floor(d), e = d - n, s = Math.sign(cell - .5) * Math.sign(y / h - .5), along = (u - v) / 90, tone = grid[(n * 13 + Math.floor(x / w * 3) * 7 + (s > 0 ? 31 : 0)) % 999]; return { e, tone, grain: fbm(d * .13 + tone, along * .06 + tone, 32, 3) }; };
  const booth = canvas(1536, 582, (g, w, h) => pixels(g, w, h, (x, y) => { const p = plank(x, y, w, h), k = (.5 + .42 * p.tone) * (.62 + .75 * p.grain) * (p.e < .06 || p.e > .97 ? .3 : 1), f = y < 16 || y > h - 16 || x < 14 || x > w - 14 ? .75 : 1; return [222 * k * f, 138 * k * f, 74 * k * f]; }));
  const boothBump = canvas(768, 291, (g, w, h) => pixels(g, w, h, (x, y) => { const p = plank(x * 2, y * 2, w * 2, h * 2), k = p.e < .07 || p.e > .96 ? 20 : 190 + 50 * p.grain; return [k, k, k]; }), { data: true });
  const paint = canvas(1024, 512, (g, w, h) => { pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, d = fbm(u, v, 8, 5), st = Math.pow(fbm(u * 1, v * .08, 64, 2), 3) * 1.6 * v, k = .8 + .3 * d - st * .4; return [176 * k, (86 + 26 * st) * k, 68 * k]; }); for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 5; g.fillStyle = `rgba(90,40,20,${.2 + rnd() * .4})`; g.beginPath(); g.ellipse(x, y, r, r * 1.3, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(110,50,25,.13)'; g.fillRect(x - r * .4, y, r * .8, 20 + rnd() * 90); } });
  const parasol = canvas(512, 512, (g, w) => {
    const c = w / 2; g.translate(c, c); const ring = (r: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
    ring(256, '#f1a02c'); ring(244, '#d81e63'); ring(140, '#7d2496'); ring(132, '#f3b26c'); ring(120, '#c81d58');
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.2832); g.fillStyle = i % 2 ? '#fff1da' : '#ffc23c'; g.beginPath(); g.ellipse(192, 0, 40, 12, 0, 0, 7); g.fill(); g.fillStyle = i % 2 ? '#b3277f' : '#e2442c'; g.beginPath(); g.ellipse(190, 0, 24, 6, 0, 0, 7); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(34, 0); g.quadraticCurveTo(76, 15, 116, 0); g.quadraticCurveTo(76, -15, 34, 0); g.fill(); g.rotate(Math.PI / 16); g.strokeStyle = '#8a1746'; g.lineWidth = 3; g.beginPath(); g.moveTo(140, 0); g.lineTo(246, 0); g.stroke(); g.fillStyle = '#fff6e4'; for (const r of [160, 226]) { g.beginPath(); g.arc(r, 0, 5, 0, 7); g.fill(); } g.restore(); }
    ring(32, '#fff3d8'); ring(16, '#f7a52d');
  });
  const rug = canvas(1024, 640, (g, w, h) => {
    const C = ['#231a2a', '#cdb491', '#74302f', '#28243c', '#b0713f', '#87393c'], fr = (m: number, c: string) => { g.fillStyle = c; g.fillRect(m, m, w - 2 * m, h - 2 * m); };
    fr(0, C[1]); fr(8, C[0]); fr(22, C[1]); fr(84, C[2]); fr(94, C[1]); fr(100, C[2]);
    const dia = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 4; i++) { const [p, q] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i], [r, s] = [[0, 1], [-1, 0], [0, -1], [1, 0]][i]; for (let k = 0; k < 5; k++) { const e = k / 5; g.lineTo(x + a * (p * (1 - e) + r * e), y + b * (q * (1 - e) + s * e)); g.lineTo(x + a * (p * (1 - e) + r * (e + .2)), y + b * (q * (1 - e) + s * (e + .2) * .9)); } } g.closePath(); g.fill(); };
    for (let x = 53; x < w; x += 46) for (const y of [53, h - 53]) { dia(x, y, 20, 24, C[2]); dia(x, y, 10, 12, C[4]); }
    for (let y = 99; y < h - 60; y += 45) for (const x of [53, w - 53]) { dia(x, y, 20, 20, C[3]); dia(x, y, 9, 9, C[4]); }
    for (let x = 140; x < w - 110; x += 38) for (let y = 130; y < h - 110; y += 38) dia(x + (y / 38 % 2 | 0) * 19, y, 6, 6, (x + y) % 3 ? C[1] : C[4]);
    for (const [x, s] of [[w * .25, .72], [w * .5, 1], [w * .75, .72]]) ([[150, C[0]], [134, C[1]], [118, C[3]], [92, C[5]], [66, C[1]], [48, C[2]], [22, C[4]]] as [number, string][]).forEach(([r, c]) => dia(x, h / 2, r * s, r * 1.15 * s, c));
    const im = g.getImageData(0, 0, w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const k = (.86 + .14 * (y % 3 === 0 ? 0 : 1)) * (.84 + .3 * grid[(y * 7 + (x >> 2) * 131) % 60000]); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } g.putImageData(im, 0, 0);
  });
  // round umbrella cover, seen from above: panels, swirls and a dotted hem
  const umb = (a: string, b: string, line: string, dot: string) => canvas(512, 512, (g, w) => { const c = w / 2; g.translate(c, c); g.fillStyle = a; g.fillRect(-c, -c, w, w);
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.2832); if (i % 2) { g.fillStyle = b; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, -.196, .196); g.fill(); } g.strokeStyle = line; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(80, 0); g.bezierCurveTo(130, 6 * s, 190, 52 * s, 206, 20 * s); g.bezierCurveTo(212, 4 * s, 186, 4 * s, 184, 18 * s); g.stroke(); } g.restore(); }
    for (const [r, k] of [[70, 6], [222, 9], [250, 7]]) { g.strokeStyle = line; g.lineWidth = k; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.fillStyle = dot; for (let i = 0; i < 48; i++) { const q = i / 48 * 6.2832; g.beginPath(); g.arc(Math.cos(q) * 236, Math.sin(q) * 236, 5, 0, 7); g.fill(); } });
  const umbBlue = umb('#3f7fc4', '#7db7e0', '#fff0d0', '#ffcf6a'), umbPink = umb('#d02a86', '#f06ab0', '#ffe9c8', '#ffcf6a');
  // patterned cloth for the poufs: ribs of ikat diamonds, repeated round the seat
  const ikat = (bg: string, a: string, b: string, c2: string) => canvas(512, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = (i + .5) * 32; for (let j = 0; j < 7; j++) { const y = (j + .5) * h / 7; ([[15, 18, a], [10, 12, i % 2 ? b : bg], [5, 6, c2]] as [number, number, string][]).forEach(([p, q, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - p, y); g.lineTo(x, y - q); g.lineTo(x + p, y); g.lineTo(x, y + q); g.fill(); }); } g.fillStyle = 'rgba(20,5,20,.45)'; g.fillRect(i * 32 - 2, 0, 4, h); } }, { repeat: [1, 1] });
  const poufA = ikat('#7a1f3a', '#e6c9a0', '#c8562c', '#2a2344'), poufB = ikat('#4b2f78', '#d9c8e6', '#b8387a', '#e0a050');
  // the players' top plates: screen, jog wheel, lit buttons; and the mixer
  const player = canvas(256, 316, (g) => { g.fillStyle = '#17171b'; g.fillRect(0, 0, 256, 316); g.fillStyle = '#0b1a30'; g.fillRect(44, 14, 168, 82); g.fillStyle = '#3aa0ff'; for (let i = 0; i < 42; i++) { const q = 4 + 24 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * .37)); g.fillRect(48 + i * 3.9, 54 - q / 2, 2.4, q); } g.fillStyle = '#ff9a3a'; g.fillRect(48, 82, 90, 6); for (const [r, c] of [[92, '#2e2e34'], [84, '#8fc6ff'], [80, '#232328'], [34, '#5fb0ff'], [30, '#101014']] as const) { g.fillStyle = c; g.beginPath(); g.arc(128, 202, r, 0, 7); g.fill(); } for (const [x, y, c] of [[24, 292, '#35e070'], [24, 264, '#ff9a2a'], [230, 40, '#ffcf4a'], [230, 70, '#ff4a4a']] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } });
  const mixer = canvas(256, 300, (g) => { g.fillStyle = '#141417'; g.fillRect(0, 0, 256, 300); for (let i = 0; i < 4; i++) { const x = 46 + i * 54; for (let j = 0; j < 5; j++) { g.fillStyle = '#3c3c44'; g.beginPath(); g.arc(x, 26 + j * 30, 10, 0, 7); g.fill(); g.fillStyle = '#e8e8ee'; g.fillRect(x - 1, 17 + j * 30, 3, 9); } g.fillStyle = '#08080a'; g.fillRect(x - 3, 180, 6, 80); g.fillStyle = '#d8d8de'; g.fillRect(x - 11, 196 + i * 11, 22, 11); for (let j = 0; j < 9; j++) { g.fillStyle = j > 6 ? '#ff4a3a' : j > 4 ? '#ffc23a' : '#3ae06a'; g.fillRect(x + 16, 246 - j * 8, 5, 5); } g.fillStyle = '#ff9a2a'; g.fillRect(x - 9, 164, 18, 8); } g.fillStyle = '#d8d8de'; g.fillRect(118, 274, 18, 18); });
  return { booth, boothBump, paint, parasol, rug, umbBlue, umbPink, poufA, poufB, player, mixer };
}

const cloth = ({ lit, repeat, textures: x }: MaterialTools, color: number) => lit({ color, map: repeat(x.cloth, 5, 5), roughness: 1 });
const parasol = (color: number) => ({ lit, textures: x }: MaterialTools) => lit({ map: x.parasol, color, side: T.DoubleSide, roughness: .7 }, 'petal');
const glow = ({ lit }: MaterialTools, color: number) => lit({ color, side: T.DoubleSide, roughness: .7 }, 'glow');

export const look: Look = {
  paint,
  materials: {
    booth_front: ({ lit, textures: x }) => lit({ map: x.booth, bumpMap: x.boothBump, bumpScale: 3, roughness: .6 }),
    container_wall: ({ lit, textures: x }) => lit({ map: x.paint, roughness: .62, metalness: .15, side: T.DoubleSide }),
    container_body: ({ lit, repeat, textures: x }) => lit({ color: 0xd4cecb, map: repeat(x.cloth, 1, 1), roughness: .7 }),
    rug: ({ lit, textures: x }) => lit({ map: x.rug, roughness: 1 }),
    pouf: ({ lit, textures: x }) => lit({ map: x.poufA, roughness: 1 }),
    pouf_b: ({ lit, textures: x }) => lit({ map: x.poufB, roughness: 1 }),
    umbrella_blue: ({ lit, textures: x }) => lit({ map: x.umbBlue, side: T.DoubleSide }, 'soft'),
    umbrella_pink: ({ lit, textures: x }) => lit({ map: x.umbPink, side: T.DoubleSide }, 'soft'),
    umbrella_trim: ({ lit }, color) => lit({ color, roughness: .5 }, 'soft'),
    cloud_sign: ({ lit }) => lit({ color: 0xc89a78, side: T.DoubleSide }, 'soft'),
    cdj_top: ({ lit, textures: x }) => lit({ map: x.player, emissiveMap: x.player, emissive: 0x9a9a9a, roughness: .4 }),
    mixer_top: ({ lit, textures: x }) => lit({ map: x.mixer, emissiveMap: x.mixer, emissive: 0x8a8a8a, roughness: .4 }),
    cushion: ({ lit, repeat, textures: x }, color) => lit({ color, map: repeat(x.cloth, 2, 2), roughness: 1 }),
    sun_fill: ({ lit }) => lit({ color: 0xe8a040, side: T.DoubleSide, roughness: .4 }, 'fill'),
    sofa: cloth, pillow_a: cloth, pillow_b: cloth, pillow_c: cloth, pillow_d: cloth,
    flower_disc: parasol(0xffffff), flower_disc2: parasol(0xb08aff), flower_fringe: glow, star: glow, star_red: glow,
  },
  shadows: ['container_body', 'container_wall', 'booth_front', 'pouf', 'pouf_b', 'sofa', 'pillow_a', 'pillow_b', 'pillow_c', 'pillow_d', 'umbrella_blue', 'umbrella_pink', 'flower_disc', 'flower_disc2', 'sun_back', 'triangle_frame'],
  mirrors: `c+=(uC[0]+uC[1]+uC[2]+uC[3]+uC[4])*(.1+.12*h2);
  L(0,vec3(.3,.6,1.),14.,2.6)L(0,vec3(-.6,.5,-.3),14.,2.6)L(1,vec3(.35,-.02,1.),40.,5.)L(1,vec3(-.35,-.02,1.),40.,5.)L(2,vec3(.2-w.x,.6,-1.6),18.,4.)L(2,vec3(-.2-w.x,-.8,-1.),18.,3.)L(3,vec3(-1.,-.2,-.1),10.,2.5)L(4,vec3(1.,-.2,-.1),10.,2.5)L(5,vec3(-1.,.1,.4),30.,3.)L(5,vec3(1.,.1,.4),30.,3.)L(6,vec3(0.,1.,.5),10.,2.)L(7,vec3(0.,-.7,-.7),10.,2.)`,
};
