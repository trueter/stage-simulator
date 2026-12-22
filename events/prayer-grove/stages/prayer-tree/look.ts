// How the prayer grove looks on the page: painted textures and materials. The exported files do not need any of this.
import * as T from 'three';
import type { Brushes, Look, MaterialTools } from '@stage/renderer';
import { EMBLEM } from './emblem.ts';

const LOTUS = 'M0 30C-60 10-95-20-110-60C-80-55-60-45-45-30C-50-65-30-100 0-125C30-100 50-65 45-30C60-45 80-55 110-60C95-20 60 10 0 30Z';

function paint({ canvas, pixels, fbm, grid, rnd }: Brushes) {
  const emblem = new Path2D(EMBLEM), lotus = new Path2D(LOTUS);
  /** Draws a shape that is `size` wide round a point; the shapes are drawn 1000 and 220 wide. */
  const stamp = (g: CanvasRenderingContext2D, shape: Path2D, x: number, y: number, k: number) => { g.save(); g.translate(x, y); g.scale(k, k); g.fill(shape, 'evenodd'); g.restore(); };
  // 50 g/m² polyester, printed in black as in the drawing for the factory: 15 by 22 cm, the emblem 14.3 cm wide and a little above the middle
  const flag = canvas(300, 440, (g, w, h) => { pixels(g, w, h, (x, y) => { const weave = 236 + 8 * +((x + y) % 2) + 9 * (fbm(x / w, y / h, 6) - .5); return [weave, weave, weave]; }); g.fillStyle = 'rgba(120,120,130,.5)'; g.fillRect(12, 0, 1.5, h); g.fillRect(w - 13, 0, 1.5, h); g.fillRect(0, h - 12, w, 1.5); g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, w, 9); stamp(g, emblem, w / 2, h * .475, w * .955 / 1000); });
  const shades = canvas(64, 8, (g, w, h) => pixels(g, w, h, x => { const k = grid[x * 3 + 1], q = grid[x * 5 + 2]; return [190 + 50 * k, 172 + 40 * q, 104 + 50 * q]; }));
  const blades = canvas(64, 32, (g, w, h) => pixels(g, w, h, (x, y) => { const k = grid[x * 3 + 1], v = .6 + .5 * (1 - y / h); return [(96 + 50 * k) * v, (128 + 40 * k) * v, 58 * v]; }));
  const bark = canvas(256, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const n = fbm(x / w, y / h * .5, 8, 4), ridge = Math.abs(((x / w * 9 + n * 3.4) % 1 + 1) % 1 - .5) * 2, k = .42 + .55 * ridge ** .7 * (.6 + .6 * fbm(x / w, y / h, 24, 3)); return [156 * k, 116 * k, 88 * k]; }), { repeat: [1, 1] });
  // forest floor: earth, and fallen leaves by the thousand
  const litter = canvas(1024, 1024, (g, w, h) => { pixels(g, w, h, (x, y) => { const k = .55 + .55 * fbm(x / w, y / h, 12, 5) + (rnd() - .5) * .12; return [104 * k, 78 * k, 58 * k]; }); for (let i = 0; i < 6500; i++) { const x = rnd() * w, y = rnd() * h, l = 6 + rnd() * 11, k = .4 + .75 * rnd(), a = rnd() * 6.28; g.fillStyle = `rgb(${168 * k},${(92 + 40 * rnd()) * k},${50 * k})`; for (const dx of [0, x < 20 ? w : x > w - 20 ? -w : 0]) for (const dy of [0, y < 20 ? h : y > h - 20 ? -h : 0]) { g.save(); g.translate(x + dx, y + dy); g.rotate(a); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * .62, l, 0); g.quadraticCurveTo(0, l * .62, -l, 0); g.fill(); g.restore(); } } }, { repeat: [1, 1] });
  const litterBump = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const k = 255 * Math.min(1, fbm(x / w, y / h, 24, 4)); return [k, k, k]; }), { data: true, repeat: [1, 1] });
  // the circle round the drums: rings of small stones
  const mandala = canvas(1024, 1024, (g, w) => { const c = w / 2; g.fillStyle = '#4c4038'; g.fillRect(0, 0, w, w); g.translate(c, c); for (let r = 26, j = 0; r < c; j++) { const band = [26, 18, 34, 18][j % 4], n = Math.max(8, Math.round(2 * Math.PI * r / (band * (j % 4 === 2 ? .8 : 1.5)))); for (let i = 0; i < n; i++) { const a = (i + (j % 2) / 2) / n * 2 * Math.PI, d = Math.PI / n * .86, k = .7 + .45 * rnd(), t = j % 4 === 1 ? [206, 172, 132] : j % 4 === 3 ? [120, 84, 88] : [158, 136, 120]; g.fillStyle = `rgb(${t.map(v => v * k).join()})`; g.beginPath(); if (j % 4 === 2) { const q = r + band / 2; g.ellipse(Math.cos(a) * q, Math.sin(a) * q, band * .46, Math.PI * q / n * .8, a, 0, 7); } else { g.arc(0, 0, r + band - 1.5, a - d, a + d); g.arc(0, 0, r + 1.5, a + d, a - d, true); } g.fill(); } r += band; } });
  const stones = canvas(1024, 256, (g, w, h) => { g.fillStyle = '#2e2620'; g.fillRect(0, 0, w, h); for (let y = 0, j = 0; y < h; j++) { const t = 38 + 16 * grid[j * 7]; for (let x = -60 * grid[j * 11 + 3]; x < w; ) { const l = 50 + 80 * rnd(), k = .62 + .45 * rnd(); g.fillStyle = `rgb(${156 * k},${132 * k},${112 * k})`; g.beginPath(); g.roundRect(x + 3, y + 3, l - 6, t - 6, 10); g.fill(); g.fillStyle = 'rgba(255,235,210,.12)'; g.beginPath(); g.roundRect(x + 6, y + 4, l - 12, 7, 4); g.fill(); x += l; } y += t; } }, { repeat: [3, 1] });
  // ---- Hand-written flags for the tent: eight by eight, dark cloth with bright ink that answers to black light ----
  const INK = ['#ff4fd0', '#59ff8a', '#ffb03a', '#5ad8ff', '#d98aff', '#ffe85a', '#ff6a5a'], CLOTH = ['#33124a', '#4a1236', '#17204e', '#123c42', '#3a2412', '#2a1040', '#551a24', '#20164a'], BRIGHT = ['#e8851e', '#c22a6a', '#2a48c8', '#d8a21e', '#7a34c0'], WORDS = ['Love', 'Peace', 'Joy', 'Thank you', 'Hope', 'For Mum', 'Be free', 'One', 'Breathe', 'Home'];
  const prayers = canvas(2048, 2048, (g, w) => {
    const s = w / 8; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const bright = rnd() < .24, ink = bright ? '#1c0c26' : INK[Math.floor(rnd() * INK.length)], kind = rnd(); g.save(); g.translate(i * s, j * s); g.fillStyle = '#0c0612'; g.fillRect(0, 0, s, s);
      g.beginPath(); g.rect(5, 3, s - 10, s - 7); g.clip(); g.fillStyle = bright ? BRIGHT[Math.floor(rnd() * 5)] : CLOTH[Math.floor(rnd() * 8)]; g.fillRect(0, 0, s, s); const shade = g.createLinearGradient(0, 0, 0, s); shade.addColorStop(0, 'rgba(0,0,0,.35)'); shade.addColorStop(.25, 'rgba(0,0,0,0)'); g.fillStyle = shade; g.fillRect(0, 0, s, s);
      g.translate(s / 2, s / 2); g.rotate((rnd() - .5) * .16); g.fillStyle = g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
      const scribble = (y: number, from: number, to: number) => { g.beginPath(); for (let x = from; x < to; x += 5) { const a = Math.sin(x * .33 + y) * 7 + Math.sin(x * .71 + y * 3) * 5; x === from ? g.moveTo(x, y + a) : g.lineTo(x, y + a); } g.stroke(); };
      if (kind < .2) stamp(g, emblem, 0, 0, s * .8 / 1000);
      else if (kind < .36) { stamp(g, lotus, 0, 30, .85); g.lineWidth = 5; scribble(78, -70, 70); }
      else if (kind < .48) { g.beginPath(); g.moveTo(-95, 45); g.lineTo(-40, -45); g.lineTo(-10, 5); g.lineTo(28, -62); g.lineTo(98, 45); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(8, -30); g.lineTo(28, -14); g.lineTo(44, -34); g.stroke(); scribble(82, -80, 80); }
      else if (kind < .58) { g.beginPath(); g.moveTo(0, 50); g.bezierCurveTo(-110, -20, -50, -90, 0, -40); g.bezierCurveTo(50, -90, 110, -20, 0, 50); g.stroke(); scribble(86, -60, 60); }
      else { const word = WORDS[Math.floor(rnd() * WORDS.length)]; g.font = `italic 600 ${word.length > 6 ? 48 : 68}px "Segoe Script","Bradley Hand","Snell Roundhand",cursive`; g.textAlign = 'center'; g.fillText(word, 0, -38); g.lineWidth = 6; for (const y of [8, 46, 84]) scribble(y, -88 + rnd() * 20, 60 + rnd() * 30); }
      g.restore();
    }
  }, { repeat: [1, 1] });
  const lantern = canvas(128, 160, (g, w, h) => { const glow = g.createRadialGradient(w / 2, h * .6, 6, w / 2, h * .55, h * .62); glow.addColorStop(0, '#fff0c0'); glow.addColorStop(.35, '#ffb84a'); glow.addColorStop(1, '#c8641a'); g.fillStyle = glow; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#1e0e06'; g.lineWidth = 7; g.strokeRect(3, 3, w - 6, h - 6); g.lineWidth = 4.5; for (let y = 20; y < h; y += 40) for (let x = 24; x < w; x += 40) { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * 2 * Math.PI, r = i % 2 ? 9 : 19; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); g.beginPath(); g.arc(x + 20, y + 20, 7, 0, 7); g.fill(); } });
  const rug = canvas(768, 512, (g, w, h) => { const C = ['#7a2430', '#d8b27a', '#24304e', '#b8602c', '#e8d8b8', '#3a1a24']; g.fillStyle = C[4]; g.fillRect(0, 0, w, h); [[10, 5], [26, 1], [34, 2], [78, 1], [86, 0]].forEach(([m, c]) => { g.fillStyle = C[c]; g.fillRect(m, m, w - 2 * m, h - 2 * m); }); const diamond = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - a, y); g.lineTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.fill(); }; for (let x = 60; x < w - 40; x += 36) for (const y of [56, h - 56]) { diamond(x, y, 14, 16, C[3]); diamond(x, y, 6, 7, C[4]); } for (let y = 92; y < h - 70; y += 36) for (const x of [56, w - 56]) { diamond(x, y, 16, 14, C[3]); diamond(x, y, 7, 6, C[4]); } for (const x of [.27, .5, .73]) [[92, 2], [76, 1], [66, 3], [46, 5], [30, 4], [16, 0]].forEach(([r, c]) => diamond(w * x, h / 2, r, r * 1.35, C[c])); const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const k = .84 + .24 * grid[(i >> 2) * 7 % 60000]; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } g.putImageData(im, 0, 0); });
  const sign = canvas(632, 1072, (g, w, h) => { g.fillStyle = '#160b20'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = '#ffe9c8'; const say = (text: string, y: number, size = 104) => { g.font = `600 ${size}px "Segoe Print","Bradley Hand","Chalkboard SE","Comic Neue",cursive`; g.fillText(text, w / 2, y, w * .9); }; say('Write', 140); say('Your Prayer', 252, 96); g.fillStyle = '#ff9a3a'; g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * 2 * Math.PI, r = i % 2 ? 9 : 27; g.lineTo(w / 2 + Math.sin(a) * r, 325 - Math.cos(a) * r); } g.fill(); g.fillStyle = '#ffe9c8'; say('Take a Flag', 455, 96); say('Write', 567); say('Hang it', 679); g.fillStyle = '#ff9a5a'; stamp(g, emblem, w / 2, 860, .3); g.fillStyle = '#f05ad8'; });
  const quilt = canvas(512, 64, (g, w, h) => pixels(g, w, h, (x, y) => { const k = 178 + 60 * Math.abs(Math.sin(x / w * Math.PI * 16)) ** .5 + 24 * (fbm(x / w, y / h, 16) - .5); return [k, k, k]; }));
  const fade = canvas(8, 128, (g, w, h) => pixels(g, w, h, (_, y) => { const k = 255 * (1 - y / h) ** 1.8; return [k, k, k]; }));
  return { flag, shades, blades, bark, litter, litterBump, mandala, stones, prayers, lantern, rug, sign, quilt, fade };
}

const cloth = ({ lit, repeat, textures: x }: MaterialTools, color: number) => lit({ color, map: repeat(x.cloth, 5, 5), roughness: 1 });
const cushion = ({ lit, textures: x }: MaterialTools, color: number) => lit({ color, map: x.quilt, roughness: 1 });
const metal = (roughness: number) => ({ lit }: MaterialTools, color: number) => lit({ color, roughness, metalness: .35, side: T.DoubleSide });

export const look: Look = {
  paint,
  materials: {
    floor: ({ lit, textures: x }) => lit({ color: 0xffeade, map: x.litter, bumpMap: x.litterBump, bumpScale: .8, roughness: 1 }, 'ground'),
    bark: ({ lit, textures: x }) => lit({ map: x.bark, bumpMap: x.bark, bumpScale: 3, roughness: .95 }),
    leaf: ({ lit, textures: x }) => lit({ map: x.shades, side: T.DoubleSide, roughness: .8 }, 'soft'),
    fern: ({ lit, textures: x }) => lit({ map: x.blades, side: T.DoubleSide, roughness: .8 }),
    flag: ({ lit, textures: x }) => lit({ map: x.flag, side: T.DoubleSide, roughness: .9 }, 'flag'),
    prayers: ({ lit, textures: x }) => lit({ map: x.prayers, side: T.DoubleSide, roughness: .95 }, 'ink'),
    stones: ({ lit, textures: x }) => lit({ map: x.stones, bumpMap: x.stones, bumpScale: 3, roughness: .9 }),
    mandala: ({ lit, textures: x }) => lit({ map: x.mandala, bumpMap: x.mandala, bumpScale: 2, roughness: .9 }),
    bronze: metal(.42), bronze_dark: metal(.5), copper: metal(.45),
    halo: ({ lit }, color) => lit({ color, side: T.DoubleSide, roughness: .4 }, 'fill'),
    lens: ({ lit }) => lit({ color: 0x222228, roughness: .2 }, 'fill'),
    drum_head: ({ lit }, color) => lit({ color, roughness: .5 }, 'fill'),
    screen: ({ lit }) => lit({ color: 0x101018, emissive: 0x2a3ae0, emissiveIntensity: .9, roughness: .3 }),
    lantern: ({ lit, textures: x }) => lit({ color: 0x40200c, emissive: 0xffffff, emissiveMap: x.lantern, emissiveIntensity: 1.5, side: T.DoubleSide }),
    sign: ({ lit, textures: x }) => lit({ map: x.sign, emissiveMap: x.sign, emissive: 0x9a9a9a, roughness: .8 }),
    rug: ({ lit, textures: x }) => lit({ map: x.rug, roughness: 1 }),
    beam: ({ lit, textures: x }) => lit({ color: 0x000000, alphaMap: x.fade, transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, roughness: 1 }, 'glow'),
    speaker: ({ lit, repeat, textures: x }) => lit({ color: 0x8a848c, map: repeat(x.sandBump, 2, 2), roughness: .7 }),
    cushion_red: cushion, cushion_lilac: cushion,
    cloth_grey: cloth, cloth_dark: cloth, cloth_rose: cloth, cloth_sand: cloth, cloth_teal: cloth, cloth_blue: cloth,
  },
  shadows: ['bark', 'leaf', 'fern', 'flag', 'prayers', 'stones', 'bronze', 'bronze_dark', 'copper', 'cushion_red', 'cushion_lilac', 'cloth_grey', 'cloth_dark', 'cloth_rose', 'cloth_sand', 'cloth_teal', 'cloth_blue', 'hair_dark', 'hair_brown'],
};
