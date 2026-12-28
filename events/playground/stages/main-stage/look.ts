// How the Playground looks on the page: painted textures and materials. The exported files do not need any of this.
import * as T from 'three'
import type { Brushes, Look, MaterialTools } from '@stage/renderer'
import { paintTextiles } from './textiles.ts'

type RGB = [number, number, number]
function paint({ canvas, pixels, fbm, grid, rnd }: Brushes) {
  const grey = (f: (u: number, v: number) => number) => (g: CanvasRenderingContext2D, w: number, h: number) => pixels(g, w, h, (x, y) => { const k = f(x / w, y / h); return [k, k, k] })
  // lime plaster: nearly white, with the marks of the trowel and a little dirt
  const plaster = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const k = .86 + .16 * fbm(x / w, y / h, 4, 5) - .05 * fbm(x / w, y / h, 24, 3); return [250 * k, 246 * k, 238 * k] }), { repeat: [.3, .3] })
  const plasterBump = canvas(512, 512, grey((u, v) => 255 * Math.min(1, fbm(u, v, 16, 5))), { data: true, repeat: [.5, .5] })
  // half-round clay tiles: 5 columns and 3 rows to a square metre
  const tile = (x: number, y: number, w: number, h: number) => { const c = x / w * 5, r = (1 - y / h) * 3, i = Math.floor(c), j = Math.floor(r), e = c - i, f = r - j, round = Math.sin(e * Math.PI), chance = grid[i * 31 + j * 57 + 11]; return { round, f, chance, i, j } }
  const rooftiles = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const { round, f, chance } = tile(x, y, w, h), k = (.42 + .62 * round ** .7) * (f < .1 ? .5 : 1) * (.8 + .3 * chance) * (.82 + .3 * fbm(x / w, y / h, 16, 3)); return [196 * k, (104 + 26 * chance) * k, (70 + 24 * chance) * k] }), { repeat: [1, 1] })
  const rooftilesBump = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const { round, f } = tile(x, y, w, h), k = 255 * (.75 * round ** .8 + .25 * (1 - f)); return [k, k, k] }), { data: true, repeat: [1, 1] })
  const speck = (g: CanvasRenderingContext2D, w: number, h: number, stone: RGB, spread: number) => { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const k = 1 - spread / 2 + spread * rnd(); d[i] = stone[0] * d[i] / 255 * k; d[i + 1] = stone[1] * d[i + 1] / 255 * k; d[i + 2] = stone[2] * d[i + 2] / 255 * k } g.putImageData(im, 0, 0) }
  // the court: brick-red tiles laid on the diagonal, with small blue and white ones between them; one square of the picture is 1.2 m
  const tiles = canvas(768, 768, (g, w) => {
    g.fillStyle = '#d8c8b4'; g.fillRect(0, 0, w, w); const n = 4, s = w / n
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) for (const o of [0, .5]) { const x = (i + o) * s, y = (j + o) * s, k = .72 + .4 * grid[((i + n) % n) * 7 + ((j + n) % n) * 13 + o * 90]; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); const a = s / Math.SQRT2 / 2 - 5; g.fillStyle = `rgb(${184 * k},${90 * k},${64 * k})`; g.fillRect(-a, -a, 2 * a, 2 * a); g.restore() }
    for (let j = 0; j <= n * 2; j++) for (let i = 0; i <= n * 2; i++) if ((i + j) % 2) { const x = i * s / 2, y = j * s / 2; g.save(); g.translate(x, y); g.fillStyle = '#f2efe6'; g.fillRect(-19, -19, 38, 38); g.fillStyle = '#3560a8'; for (let q = 0; q < 4; q++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(0, -9.5, 4.4, 8.5, 0, 0, 7); g.fill() } g.restore() }
    speck(g, w, w, [255, 255, 255], .14)
  }, { repeat: [1 / 1.2, 1 / 1.2] })
  const terracotta = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const c = x / w * 3, r = y / h * 3, i = Math.floor(c), j = Math.floor(r), e = c - i, f = r - j, line = Math.min(e, 1 - e, f, 1 - f) < .018, k = (.76 + .3 * grid[i * 5 + j * 17 + 3]) * (.86 + .26 * fbm(x / w, y / h, 12, 4)); return line ? [196, 178, 158] : [172 * k, 86 * k, 62 * k] }), { repeat: [1, 1] })
  // the painted tiles on the front of the steps: blue and orange stars on white; one square of the picture is 40 cm
  const painted = canvas(256, 256, (g, w) => { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, w); const s = w / 2; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.save(); g.translate((i + .5) * s, (j + .5) * s); for (const [color, r, n] of [['#d98a34', 56, 8], ['#2f5a9a', 40, 8], ['#efe6d2', 20, 4]] as const) { g.fillStyle = color; g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = k / n * Math.PI, q = k % 2 ? r * .5 : r; g.lineTo(q * Math.cos(a), q * Math.sin(a)) } g.fill() } g.strokeStyle = '#a89a84'; g.lineWidth = 3; g.strokeRect(-s / 2, -s / 2, s, s); g.restore() } }, { repeat: [2.5, 2.5] })
  const gravel = canvas(1024, 1024, (g, w, h) => { g.fillStyle = '#8d857b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const x = rnd() * w, y = rnd() * h, r = 2.4 + 3.6 * rnd(), k = .66 + .42 * rnd(), a = rnd() * 3; g.fillStyle = `rgb(${242 * k},${226 * k},${204 * k})`; for (const dx of [0, x < 8 ? w : x > w - 8 ? -w : 0]) for (const dy of [0, y < 8 ? h : y > h - 8 ? -h : 0]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (.6 + .4 * rnd()), a, 0, 7); g.fill() } } }, { repeat: [.6, .6] })
  const gravelBump = canvas(512, 512, grey(() => 255 * rnd()), { data: true, repeat: [3, 3] })
  const concrete = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const k = .72 + .34 * fbm(x / w, y / h, 5, 5) + (rnd() - .5) * .08; return [176 * k, 150 * k, 124 * k] }), { repeat: [.3, .3] })
  const marble = canvas(512, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const n = fbm(x / w, y / h, 5, 5), v = Math.abs(((x / w + n * 1.4) * 3 % 1) - .5) * 2, k = .84 + .14 * v; return [246 * k, 243 * k, 238 * k] }), { repeat: [.6, .6] })
  // the lattices in the tower: small stars cut out of dark metal
  const lattice = canvas(256, 256, (g, w) => { g.fillStyle = '#070608'; g.fillRect(0, 0, w, w); g.strokeStyle = '#4a4440'; g.lineWidth = 9; const s = w / 2; for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) { g.beginPath(); for (let k = 0; k <= 16; k++) { const a = k / 16 * 2 * Math.PI, r = k % 2 ? s * .27 : s * .44; g.lineTo((i + .5) * s + Math.cos(a) * r, (j + .5) * s + Math.sin(a) * r) } g.stroke(); g.strokeRect(i * s, j * s, s, s) } }, { repeat: [5, 5] })
  const pierced = canvas(256, 128, (g, w, h) => { g.fillStyle = '#120a06'; g.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 16) for (let x = (y / 16 | 0) % 2 * 8; x < w; x += 16) { const glow = g.createRadialGradient(x, y, 0, x, y, 6.5); glow.addColorStop(0, '#fff2c8'); glow.addColorStop(.55, '#ffb04a'); glow.addColorStop(1, 'rgba(120,50,10,0)'); g.fillStyle = glow; g.fillRect(x - 7, y - 7, 14, 14) } })
  const lamp = canvas(16, 64, (g, w, h) => { const c = g.createLinearGradient(0, 0, 0, h); c.addColorStop(0, '#ffcf8a'); c.addColorStop(.45, '#fff3d8'); c.addColorStop(1, '#ffb45a'); g.fillStyle = c; g.fillRect(0, 0, w, h) })
  const petals = canvas(64, 32, (g, w, h) => pixels(g, w, h, (x, y) => { const k = grid[x * 3 + 1], q = grid[x * 7 + 5], v = .7 + .4 * (y / h), leaf = q > .74; return leaf ? [74 * v, 104 * v, 44 * v] : [(208 + 40 * k) * v, (34 + 34 * k) * v, (118 + 44 * k) * v] }))
  const shades = canvas(64, 32, (g, w, h) => pixels(g, w, h, (x, y) => { const k = grid[x * 3 + 1], v = .62 + .5 * (1 - y / h); return [(84 + 50 * k) * v, (118 + 44 * k) * v, 52 * v] }))
  // a parachute: across the picture one gore after another, from the vent at the top to the rim below; brighter cloth between dark seams, and a fine net of threads
  const canopy = canvas(1024, 512, (g, w, h) => pixels(g, w, h, (x, y) => { const e = (x / w * 8) % 1, seam = Math.min(e, 1 - e), v = y / h, tape = [.02, .34, .67, .985].some(t => Math.abs(v - t) < .008), k = (seam < .025 || tape ? .42 : .8 + .2 * Math.min(1, seam * 5)) * (.94 + .06 * +((x + y) % 3 > 0)) * (.86 + .28 * fbm(x / w, y / h, 10, 4)); return [255 * k, 255 * k, 255 * k].map(c => Math.min(255, c)) }), { repeat: [1, 1] })
  // cloth of the inflatable, with the seams of its panels
  const balloon = canvas(256, 256, (g, w, h) => pixels(g, w, h, (x, y) => { const k = (.93 + .1 * fbm(x / w, y / h, 6, 4)); return [255 * k, 250 * k, 240 * k].map(c => Math.min(255, c)) }), { repeat: [1, 1] })
  const mirrors = canvas(512, 512, (g, w) => { g.fillStyle = '#0a0a10'; g.fillRect(0, 0, w, w); const n = 16, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = rnd(), v = k > .84 ? 255 : 60 + 150 * k; g.fillStyle = `rgb(${v * .94},${v * .97},${v})`; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4) } }, { repeat: [1, 1] })
  const foil = canvas(256, 256, (g, w, h) => pixels(g, w, h, (x, y) => { const n = fbm(x / w, y / h, 9, 4), a = Math.sin(n * 40), k = .55 + .45 * Math.sin(n * 63 + 1), c = [1 + .25 * a, 1 - .1 * a, 1 - .25 * a]; return c.map(v => Math.min(255, 210 * k * v)) }), { repeat: [1, 1] })
  // the letters: patches in the colours of the drawing, each letter 1.8 m high; the picture covers the whole word
  const patchwork = canvas(1024, 512, (g, w, h) => { const C = ['#d9583f', '#e0a63a', '#3f8f86', '#3d66a8', '#7a5a9a', '#ece2cc', '#e58a72']; let n = 0; for (let x = 0; x < w;) { const l = 54 + 60 * rnd(); for (let y = 0; y < h;) { const t = 70 + 90 * rnd(); g.fillStyle = C[(n++ * 3 + Math.floor(rnd() * 3)) % 7]; g.fillRect(x, y, l, t); g.strokeStyle = 'rgba(30,20,20,.35)'; g.lineWidth = 2; g.strokeRect(x, y, l, t); if (rnd() < .3) { g.fillStyle = 'rgba(255,255,255,.35)'; for (let q = 8; q < t; q += 16) g.fillRect(x, y + q, l, 5) } y += t } x += l } speck(g, w, h, [255, 255, 255], .12) })
  return { plaster, plasterBump, rooftiles, rooftilesBump, tiles, terracotta, painted, gravel, gravelBump, concrete, marble, lattice, pierced, lamp, petals, shades, canopy, balloon, mirrors, foil, patchwork, ...paintTextiles({ canvas, pixels, fbm, grid, rnd }) }
}

const cloth = (kind: 'glow' | '' = '') => ({ lit, textures: x }: MaterialTools, color: number) => lit({ color, map: x.canopy, side: T.DoubleSide, roughness: 1 }, kind)
export const look: Look = {
  paint,
  materials: {
    floor: ({ lit, textures: x }) => lit({ color: 0xb8c08a, map: x.sand, bumpMap: x.sandBump, bumpScale: .5, roughness: 1 }, 'ground'),
    plaster: ({ lit, textures: x }) => lit({ map: x.plaster, bumpMap: x.plasterBump, bumpScale: 1.1, roughness: .95 }),
    ochre: ({ lit, textures: x }, color) => lit({ color, map: x.plaster, roughness: .9 }),
    rooftiles: ({ lit, textures: x }) => lit({ map: x.rooftiles, bumpMap: x.rooftilesBump, bumpScale: 6, roughness: .9, side: T.DoubleSide }),
    ridge: ({ lit }, color) => lit({ color, roughness: .9 }),
    tiles: ({ lit, textures: x }) => lit({ map: x.tiles, roughness: .55 }),
    terracotta: ({ lit, textures: x }) => lit({ map: x.terracotta, roughness: .6 }),
    painted_tiles: ({ lit, textures: x }) => lit({ map: x.painted, roughness: .5 }),
    gravel: ({ lit, textures: x }) => lit({ map: x.gravel, bumpMap: x.gravelBump, bumpScale: 1.5, roughness: 1 }),
    concrete: ({ lit, textures: x }) => lit({ map: x.concrete, roughness: .9 }),
    concrete_pale: ({ lit, textures: x }) => lit({ color: 0xffffff, map: x.marble, roughness: .9 }),
    marble: ({ lit, textures: x }) => lit({ map: x.marble, roughness: .6 }),
    water: ({ lit }) => lit({ color: 0x3c6a68, roughness: .12, metalness: .2 }),
    dark: ({ lit }) => lit({ color: 0x0c0a0c, roughness: 1 }),
    iron: ({ lit }, color) => lit({ color, roughness: .6, metalness: .3, side: T.DoubleSide }),
    lattice: ({ lit, textures: x }) => lit({ map: x.lattice, roughness: .6 }),
    lamp: ({ lit, textures: x }) => lit({ color: 0x40200c, emissive: 0xffffff, emissiveMap: x.lamp, emissiveIntensity: 2.2, side: T.DoubleSide }),
    pierced: ({ lit, textures: x }) => lit({ color: 0x20140c, emissive: 0xffffff, emissiveMap: x.pierced, emissiveIntensity: 1.8, side: T.DoubleSide }),
    bamboo: ({ lit, repeat, textures: x }, color) => lit({ color, map: repeat(x.cloth, .5, 6), roughness: 1 }),
    petals: ({ lit, textures: x }) => lit({ map: x.petals, side: T.DoubleSide, roughness: .8 }),
    leaf: ({ lit, textures: x }) => lit({ map: x.shades, side: T.DoubleSide, roughness: .8 }),
    canopy_blue: cloth('glow'), canopy_green: cloth('glow'), canopy_olive: cloth('glow'),
    balloon: ({ lit, textures: x }, color) => lit({ color, map: x.balloon, roughness: .8 }, 'soft'),
    pole: ({ lit }, color) => lit({ color, roughness: .5, metalness: .3 }),
    mirror_tiles: ({ lit, textures: x }) => lit({ map: x.mirrors, roughness: .18, metalness: .35, emissive: 0x30343c, emissiveMap: x.mirrors }, 'glow'),
    foil: ({ lit, textures: x }) => lit({ map: x.foil, roughness: .25, metalness: .5, side: T.DoubleSide }),
    patchwork: ({ lit, textures: x }) => lit({ map: x.patchwork, roughness: 1 }),
    textile_a: ({ lit, textures: x }) => lit({ map: x.textileA, side: T.DoubleSide, roughness: 1 }), textile_b: ({ lit, textures: x }) => lit({ map: x.textileB, side: T.DoubleSide, roughness: 1 }),
    lens: ({ lit }) => lit({ color: 0x222228, roughness: .2 }, 'fill'),
  },
  shadows: ['plaster', 'ochre', 'rooftiles', 'ridge', 'marble', 'iron', 'petals', 'leaf', 'canopy_blue', 'canopy_green', 'canopy_olive', 'balloon', 'mirror_tiles', 'foil', 'patchwork', 'textile_a', 'textile_b'],
}
