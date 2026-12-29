// How Why Not looks on the page: painted textures, materials and what the disco balls reflect. The exported files do not need any of this.
import * as T from 'three'
import type { Brushes, Look, MaterialTools } from '@stage/renderer'

function paint({ canvas, pixels, fbm, grid, rnd }: Brushes) {
  // The front of the booth: three large diamonds of boards laid round their middle, in a frame of flat boards
  const W = 1536, H = 582, EDGE = 34, CELL = (W - 2 * EDGE) / 3, BOARD = CELL / 14 /* seven boards from the middle of a diamond to its tip */
  function plank(x: number, y: number) {
    if (y < EDGE || y > H - EDGE || x < EDGE || x > W - EDGE) { const flat = y < EDGE || y > H - EDGE, from = flat ? Math.min(y, H - y) : Math.min(x, W - x), e = from / EDGE; return { gap: e > .93 || e < .03, groove: 0, tone: flat ? .62 : .5, grain: flat ? fbm(y / 90, x / 2600, 16, 3) : fbm(x / 90, y / 2600, 16, 3) } }
    const u = (x - EDGE) % CELL - CELL / 2, v = (y - H / 2) * CELL / (H - 2 * EDGE), d = (Math.abs(u) + Math.abs(v)) / BOARD, n = Math.floor(d), e = d - n, side = (u > 0 ? 1 : 0) + (v > 0 ? 2 : 0), along = (Math.abs(u) - Math.abs(v)) / 2600
    const joint = Math.min(Math.abs(u), Math.abs(v)) < 1 && n > 0, cell = Math.floor((x - EDGE) / CELL), deep = n % 2 === 0 // every second board lies lower and in the shadow of its neighbour
    return { gap: e < (n === 7 ? .12 : .07), groove: (deep && n < 7 ? .2 : 0) + Math.exp(-e * 6) * .3 + (joint ? .25 : 0), tone: .75 * grid[(n * 13 + cell * 7) % 999] + .25 * grid[(n * 5 + side * 31) % 999], grain: fbm(e * .22 + n * .31 + side * .17, along + n * .13 + cell * .4, 16, 4) }
  }
  const booth = canvas(W, H, (g, w, h) => pixels(g, w, h, (x, y) => { const p = plank(x, y), ring = .5 + .5 * Math.sin(p.grain * 46), k = (.8 + .2 * p.tone) * (.78 + .34 * p.grain + .1 * ring) * (1 - p.groove) * (p.gap ? .3 : 1); return [Math.min(255, 262 * k), 182 * k, 104 * k * (.92 + .1 * p.tone)] }))
  const boothBump = canvas(W / 2, H / 2, (g, w, h) => pixels(g, w, h, (x, y) => { const p = plank(x * 2, y * 2), k = p.gap ? 20 : 200 + 45 * p.grain - 90 * p.groove; return [k, k, k] }), { data: true })
  const paint = canvas(1024, 512, (g, w, h) => { pixels(g, w, h, (x, y) => { const u = x / w, v = y / h, d = fbm(u, v, 8, 5), st = Math.pow(fbm(u * 1, v * .08, 64, 2), 3) * 1.6 * v, k = .8 + .3 * d - st * .4; return [176 * k, (86 + 26 * st) * k, 68 * k] }); for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 5; g.fillStyle = `rgba(90,40,20,${.2 + rnd() * .4})`; g.beginPath(); g.ellipse(x, y, r, r * 1.3, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(110,50,25,.13)'; g.fillRect(x - r * .4, y, r * .8, 20 + rnd() * 90) } })
  const parasol = canvas(512, 512, (g, w) => {
    const c = w / 2; g.translate(c, c); const ring = (r: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill() }, eight = (r: number, col: string) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) g.lineTo(r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)); g.fill() }
    eight(256, '#f1a02c'); eight(246, '#d81e63'); ring(140, '#7d2496'); ring(132, '#f3b26c'); ring(120, '#c81d58')
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.2832); g.fillStyle = i % 2 ? '#fff1da' : '#ffc23c'; g.beginPath(); g.ellipse(192, 0, 40, 12, 0, 0, 7); g.fill(); g.fillStyle = i % 2 ? '#b3277f' : '#e2442c'; g.beginPath(); g.ellipse(190, 0, 24, 6, 0, 0, 7); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(34, 0); g.quadraticCurveTo(76, 15, 116, 0); g.quadraticCurveTo(76, -15, 34, 0); g.fill(); g.rotate(Math.PI / 16); g.strokeStyle = '#8a1746'; g.lineWidth = 3; g.beginPath(); g.moveTo(140, 0); g.lineTo(246, 0); g.stroke(); g.fillStyle = '#fff6e4'; for (const r of [160, 226]) { g.beginPath(); g.arc(r, 0, 5, 0, 7); g.fill() } g.restore() }
    ring(32, '#fff3d8'); ring(16, '#f7a52d')
  })
  // Woven rugs, all in steps like knots: a wide border with flowers between two bands, scattered flowers in the field, and one large medallion.
  const NAVY = '#1d1a3c', CREAM = '#ecd3ac', RED = '#a3202f', WINE = '#5c1226', ORANGE = '#dd7d2c', ROSE = '#cf4a4a'
  const weave = (field: string, dots: string[], rings: [number, string][], corner: string) => canvas(1536, 960, (g, w, h) => {
    const K = 4, knot = (v: number) => Math.round(v / K) * K, rect = (x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.fillRect(knot(x), knot(y), knot(a), knot(b)) }
    const frame = (m: number, c: string) => rect(m, m, w - 2 * m, h - 2 * m, c)
    const dia = (x: number, y: number, a: number, b: number, c: string, step = K) => { g.fillStyle = c; for (let q = -b; q < b; q += step) { const r = Math.round(a * (1 - Math.abs(q + step / 2) / b) / step) * step; if (r > 0) g.fillRect(knot(x) - r, knot(y + q), 2 * r, step) } }
    const flower = (x: number, y: number, r: number, a: string, b: string, c: string) => { for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dia(x + p * r * .62, y + q * r * .62, r * .42, r * .42, a); for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) dia(x + p * r * .5, y + q * r * .5, r * .26, r * .26, b); dia(x, y, r * .5, r * .5, b); dia(x, y, r * .24, r * .24, c) }
    const band = (m: number, a: string, b: string) => { const n = Math.round((w - 2 * m) / 16), o = Math.round((h - 2 * m) / 16); for (let i = 0; i < n; i++) for (const y of [m, h - m - 8]) rect(m + i * (w - 2 * m) / n, y, 8, 8, i % 2 ? a : b); for (let i = 0; i < o; i++) for (const x of [m, w - m - 8]) rect(x, m + i * (h - 2 * m) / o, 8, 8, i % 2 ? a : b) }
    frame(0, NAVY); frame(16, WINE); band(20, ORANGE, CREAM); frame(32, NAVY); frame(40, CREAM)
    const mid = 84, turn = ['x', 'y'] as const; for (const way of turn) { // the wide border: a flower in a stepped diamond, then a leaf, all the way round
      const long = (way === 'x' ? w : h) - 2 * mid, n = Math.round(long / 74); for (let i = 0; i <= n; i++) for (const far of [0, 1]) {
        const t = mid + i * long / n, o = far ? (way === 'x' ? h : w) - mid : mid, [x, y] = way === 'x' ? [t, o] : [o, t]
        if (i % 2) { dia(x, y, 14, 26, RED); dia(x, y, 6, 12, ORANGE); for (const s of [-1, 1]) dia(x + (way === 'x' ? s * 22 : 0), y + (way === 'x' ? 0 : s * 22), 6, 6, NAVY) } else { dia(x, y, 34, 34, i % 4 ? NAVY : WINE); dia(x, y, 24, 24, i % 4 ? ORANGE : ROSE); flower(x, y, 18, CREAM, i % 4 ? RED : NAVY, CREAM) }
      }
    }
    frame(128, NAVY); band(132, ORANGE, CREAM); frame(144, WINE); frame(152, CREAM); frame(158, field)
    const x0 = 158, y0 = 158, fw = w - 316, fh = h - 316; g.save(); g.beginPath(); g.rect(x0, y0, fw, fh); g.clip()
    for (let j = 0; j * 58 < fh + 58; j++) for (let i = 0; i * 74 < fw + 74; i++) { const x = x0 + i * 74 + (j % 2) * 37, y = y0 + j * 58, c = dots[(i * 5 + j * 3) % dots.length]; if ((i + j) % 3) { rect(x - 2, y - 20, 4, 40, dots[(j + 1) % dots.length]); flower(x, y, 15, c, dots[(i + j + 1) % dots.length], CREAM) } else { dia(x, y, 18, 18, c); dia(x, y, 8, 8, field) } }
    for (const cx of [x0, x0 + fw]) for (const cy of [y0, y0 + fh]) { dia(cx, cy, 300, 250, NAVY, 20); dia(cx, cy, 280, 232, corner, 20); const sx = cx === x0 ? 1 : -1, sy = cy === y0 ? 1 : -1; for (const [p, q, r] of [[52, 46, 30], [140, 44, 22], [50, 128, 22], [116, 104, 18]]) flower(cx + sx * p, cy + sy * q, r, CREAM, WINE, ORANGE) }
    for (const [k, c] of rings) { dia(w / 2, h / 2, fw * .47 * k, fh * .5 * k, c, 16); if (k > .5) { const n = 28; for (let i = 0; i < n; i++) { const a = i / n * 4, s = Math.floor(a), e = a - s, [p, q] = [[1 - e, e], [-e, 1 - e], [e - 1, -e], [e, e - 1]][s], r = k - .085; flower(w / 2 + p * fw * .47 * r, h / 2 + q * fh * .5 * r, 13, c === NAVY ? ORANGE : c === CREAM ? RED : CREAM, c === NAVY ? CREAM : NAVY, ROSE) } } }
    flower(w / 2, h / 2, 46, CREAM, NAVY, ORANGE); for (const s of [-1, 1]) { flower(w / 2 + s * fw * .2, h / 2, 26, ORANGE, WINE, CREAM); flower(w / 2, h / 2 + s * fh * .22, 26, ORANGE, WINE, CREAM) }
    g.restore()
    const im = g.getImageData(0, 0, w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const k = (y % 4 === 0 ? .8 : 1) * (x % 4 === 0 ? .9 : 1) * (.86 + .22 * grid[((y >> 2) * 7 + (x >> 2) * 131) % 60000]) * (.9 + .2 * fbm(x / w, y / h, 8, 3)); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k } g.putImageData(im, 0, 0)
  })
  const rug = weave(RED, [ORANGE, NAVY, CREAM, ROSE], [[1, NAVY], [.74, CREAM], [.44, RED], [.36, ORANGE], [.27, WINE]], ORANGE)
  const rugLight = weave(CREAM, [RED, NAVY, ORANGE, ROSE], [[1, NAVY], [.76, CREAM], [.46, ROSE], [.36, NAVY], [.27, RED]], RED)
  // round umbrella cover, seen from above: panels, swirls and a dotted hem
  const umb = (a: string, b: string, line: string, dot: string) => canvas(512, 512, (g, w) => { const c = w / 2; g.translate(c, c); g.fillStyle = a; g.fillRect(-c, -c, w, w)
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * 6.2832); if (i % 2) { g.fillStyle = b; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, -.196, .196); g.fill() } g.strokeStyle = line; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(80, 0); g.bezierCurveTo(130, 6 * s, 190, 52 * s, 206, 20 * s); g.bezierCurveTo(212, 4 * s, 186, 4 * s, 184, 18 * s); g.stroke() } g.restore() }
    for (const [r, k] of [[70, 6], [222, 9], [250, 7]]) { g.strokeStyle = line; g.lineWidth = k; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke() } g.fillStyle = dot; for (let i = 0; i < 48; i++) { const q = i / 48 * 6.2832; g.beginPath(); g.arc(Math.cos(q) * 236, Math.sin(q) * 236, 5, 0, 7); g.fill() } })
  const umbBlue = umb('#3f7fc4', '#7db7e0', '#fff0d0', '#ffcf6a'), umbPink = umb('#d02a86', '#f06ab0', '#ffe9c8', '#ffcf6a')
  // the board of a neon cloud: from left to right, 0 to 12 cm away from the nearest line. It gets darker, so the light of a line fades out on it before the next line begins
  const cloudBoard = canvas(128, 8, (g, w, h) => pixels(g, w, h, x => { const k = Math.exp(-(((x + .5) / w * 12 / 2.6) ** 2)); return [52 + 148 * k, 36 + 118 * k, 34 + 86 * k] }))
  // patterned cloth for the poufs: ribs of ikat diamonds, repeated round the seat
  const ikat = (bg: string, a: string, b: string, c2: string) => canvas(512, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = (i + .5) * 32; for (let j = 0; j < 7; j++) { const y = (j + .5) * h / 7; ([[15, 18, a], [10, 12, i % 2 ? b : bg], [5, 6, c2]] as [number, number, string][]).forEach(([p, q, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - p, y); g.lineTo(x, y - q); g.lineTo(x + p, y); g.lineTo(x, y + q); g.fill() }) } g.fillStyle = 'rgba(20,5,20,.45)'; g.fillRect(i * 32 - 2, 0, 4, h) } }, { repeat: [1, 1] })
  const poufA = ikat('#7a1f3a', '#e6c9a0', '#c8562c', '#2a2344'), poufB = ikat('#4b2f78', '#d9c8e6', '#b8387a', '#e0a050')
  // the players' top plates: screen, jog wheel, lit buttons; and the mixer
  const player = canvas(256, 316, (g) => { g.fillStyle = '#17171b'; g.fillRect(0, 0, 256, 316); g.fillStyle = '#0b1a30'; g.fillRect(44, 14, 168, 82); g.fillStyle = '#3aa0ff'; for (let i = 0; i < 42; i++) { const q = 4 + 24 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * .37)); g.fillRect(48 + i * 3.9, 54 - q / 2, 2.4, q) } g.fillStyle = '#ff9a3a'; g.fillRect(48, 82, 90, 6); for (const [r, c] of [[92, '#2e2e34'], [84, '#8fc6ff'], [80, '#232328'], [34, '#5fb0ff'], [30, '#101014']] as const) { g.fillStyle = c; g.beginPath(); g.arc(128, 202, r, 0, 7); g.fill() } for (const [x, y, c] of [[24, 292, '#35e070'], [24, 264, '#ff9a2a'], [230, 40, '#ffcf4a'], [230, 70, '#ff4a4a']] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill() } })
  const mixer = canvas(256, 300, (g) => { g.fillStyle = '#141417'; g.fillRect(0, 0, 256, 300); for (let i = 0; i < 4; i++) { const x = 46 + i * 54; for (let j = 0; j < 5; j++) { g.fillStyle = '#3c3c44'; g.beginPath(); g.arc(x, 26 + j * 30, 10, 0, 7); g.fill(); g.fillStyle = '#e8e8ee'; g.fillRect(x - 1, 17 + j * 30, 3, 9) } g.fillStyle = '#08080a'; g.fillRect(x - 3, 180, 6, 80); g.fillStyle = '#d8d8de'; g.fillRect(x - 11, 196 + i * 11, 22, 11); for (let j = 0; j < 9; j++) { g.fillStyle = j > 6 ? '#ff4a3a' : j > 4 ? '#ffc23a' : '#3ae06a'; g.fillRect(x + 16, 246 - j * 8, 5, 5) } g.fillStyle = '#ff9a2a'; g.fillRect(x - 9, 164, 18, 8) } g.fillStyle = '#d8d8de'; g.fillRect(118, 274, 18, 18) })
  return { booth, boothBump, paint, parasol, rug, rugLight, umbBlue, umbPink, cloudBoard, poufA, poufB, player, mixer }
}

const cloth = ({ lit, repeat, textures: x }: MaterialTools, color: number) => lit({ color, map: repeat(x.cloth, 5, 5), roughness: 1 })
const parasol = (color: number) => ({ lit, textures: x }: MaterialTools) => lit({ map: x.parasol, color, side: T.DoubleSide, roughness: .7 }, 'petal')
const glow = ({ lit }: MaterialTools, color: number) => lit({ color, side: T.DoubleSide, roughness: .7 }, 'glow')

export const look: Look = {
  paint,
  materials: {
    booth_front: ({ lit, textures: x }) => lit({ map: x.booth, bumpMap: x.boothBump, bumpScale: 1.5, roughness: .6 }),
    container_wall: ({ lit, textures: x }) => lit({ map: x.paint, roughness: .62, metalness: .15, side: T.DoubleSide }),
    container_body: ({ lit, repeat, textures: x }) => lit({ color: 0xd4cecb, map: repeat(x.cloth, 1, 1), roughness: .7 }),
    rug: ({ lit, textures: x }) => lit({ map: x.rug, roughness: 1 }),
    rug_light: ({ lit, textures: x }) => lit({ map: x.rugLight, roughness: 1 }),
    rug_fringe: ({ lit }, color) => lit({ color, roughness: 1, side: T.DoubleSide }),
    pouf: ({ lit, textures: x }) => lit({ map: x.poufA, roughness: 1 }),
    pouf_b: ({ lit, textures: x }) => lit({ map: x.poufB, roughness: 1 }),
    umbrella_blue: ({ lit, textures: x }) => lit({ map: x.umbBlue, side: T.DoubleSide }, 'soft'),
    umbrella_pink: ({ lit, textures: x }) => lit({ map: x.umbPink, side: T.DoubleSide }, 'soft'),
    umbrella_trim: ({ lit }, color) => lit({ color, roughness: .5 }, 'soft'),
    cloud_sign: ({ lit, textures: x }) => lit({ map: x.cloudBoard, side: T.DoubleSide }, 'soft'),
    cdj_top: ({ lit, textures: x }) => lit({ map: x.player, emissiveMap: x.player, emissive: 0x9a9a9a, roughness: .4 }),
    mixer_top: ({ lit, textures: x }) => lit({ map: x.mixer, emissiveMap: x.mixer, emissive: 0x8a8a8a, roughness: .4 }),
    cushion: ({ lit, repeat, textures: x }, color) => lit({ color, map: repeat(x.cloth, 2, 2), roughness: 1 }),
    sun_fill: ({ lit }) => lit({ color: 0xe8a040, side: T.DoubleSide, roughness: .4 }, 'fill'),
    sofa: cloth, pillow_a: cloth, pillow_b: cloth, pillow_c: cloth, pillow_d: cloth,
    flower_disc: parasol(0xffffff), flower_disc2: parasol(0xb08aff), star: glow, star_red: glow,
  },
  shadows: ['container_body', 'container_wall', 'booth_front', 'pouf', 'pouf_b', 'sofa', 'pillow_a', 'pillow_b', 'pillow_c', 'pillow_d', 'umbrella_blue', 'umbrella_pink', 'flower_disc', 'flower_disc2', 'sun_back', 'triangle_frame'],
  mirrors: `c+=(uC[0]+uC[1]+uC[2]+uC[3]+uC[4])*(.1+.12*h2);
  BACK(0,.3,.6,1.,14.,2.6)BACK(0,-.6,.5,-.3,14.,2.6)BACK(1,.35,-.02,1.,40.,5.)BACK(1,-.35,-.02,1.,40.,5.)BACK(2,.2-w.x,.6,-1.6,18.,4.)BACK(2,-.2-w.x,-.8,-1.,18.,3.)BACK(3,-1.,-.2,-.1,10.,2.5)BACK(4,1.,-.2,-.1,10.,2.5)BACK(5,-1.,.1,.4,30.,3.)BACK(5,1.,.1,.4,30.,3.)BACK(6,0.,1.,.5,10.,2.)BACK(7,0.,-.7,-.7,10.,2.)`,
}
