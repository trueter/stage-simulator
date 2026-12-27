// The two patched banners for the tower, 1 m wide. The maker's design is not in this repo: shapes, places and cloth here are a loose stand-in,
// with the kinds of patches it has (hands, waves, stars, dancers, a snail, circles), so that the size and the colours can be judged.
import { sheet, V } from '@stage/core'
import type { Kit, Vec } from '@stage/core'
import type { Brushes } from '@stage/renderer'
import type { Matrix4, Texture } from 'three'

/** Length of the painted cloth, in metres. */
export const TEMPLATE = 5
type Kind = 'splat' | 'wave' | 'circle' | 'star' | 'dancer' | 'snail' | 'branch'
type Patch = [kind: Kind, top: number, left: number, w: number, h: number, color: string]
const LIGHT = '#cfe2fb', PALE = '#ececec', PEACH = '#f0c596', BUTTER = '#fdf3ae', FIGURE = '#cfe0ec', LILAC = '#c3ccf5'
const row = (top: number, lefts: number[], d: number, color: string): Patch[] => lefts.map(l => ['circle', top, l, d, d, color])
const A: Patch[] = [['splat', 10, 50, 45, 50, LILAC], ['wave', 80, 0, 100, 60, '#ece2c6'], ['star', 95, 12, 30, 30, '#5a68b8'], ['dancer', 140, 40, 52, 58, FIGURE], ['dancer', 200, 8, 52, 58, PEACH], ...row(262, [3, 17, 31], 11, LIGHT), ...row(275, [3, 17], 11, LIGHT), ['snail', 265, 38, 55, 58, BUTTER], ['wave', 330, 0, 100, 90, '#cbdcf2'], ['star', 300, 4, 34, 34, LIGHT], ...row(342, [70, 82], 9, PALE), ['branch', 350, 22, 68, 40, '#2c2c30'], ['circle', 400, 60, 24, 24, PALE], ['splat', 435, 10, 42, 46, '#f2d0b2']]
const B: Patch[] = [...row(5, [8, 22, 36], 12, LIGHT), ...row(19, [8, 22], 12, LIGHT), ['branch', 8, 14, 80, 58, '#dcb8b0'], ['wave', 85, 0, 100, 70, '#dfe6ee'], ['splat', 80, 60, 30, 34, '#b9bdea'], ['star', 160, 28, 42, 42, LIGHT], ['dancer', 205, 2, 50, 58, PEACH], ['dancer', 205, 48, 50, 58, FIGURE], ['snail', 285, 24, 54, 58, BUTTER]]
/** The cloth behind the patches: down to which centimetre, its colour, and the colours of its print. */
const CLOTH_A: [number, string, string[]][] = [[64, '#5d6f96', ['#c9b7a0', '#d8d2c4', '#8d6a78']], [116, '#4a5b88', ['#d7d3cc', '#2b3052']], [192, '#8f2233', ['#c04a58', '#5a1220', '#d8a0a0']], [243, '#8f949c', ['#d9d2c4', '#5c7290']], [337, '#27559c', ['#7fa6d8', '#1a356e']], [385, '#8a3a62', ['#c884a4', '#5e2142']], [450, '#dcd8c8', []], [500, '#cfc8b8', ['#8a92b4', '#a8a08a', '#7fa08c']]]
const CLOTH_B: [number, string, string[]][] = [[78, '#3a2a6e', ['#d8b45a', '#c86a7a', '#e8e0d0', '#5a3f9c']], [194, '#1f3f7a', ['#d9dce4', '#c8a86a', '#c86a7a']], [295, '#4556b4', ['#e0c0d0', '#8fa0e0', '#e6d080']], [360, '#2c4c9a', ['#d8e2f0', '#86a4da']], [500, '#b8b4ac', []]]

/** Draws one patch into a box that is 1 wide and 1 high. */
const SHAPES: Record<Kind, (g: CanvasRenderingContext2D) => void> = {
  circle(g) { g.beginPath(); g.arc(.5, .5, .5, 0, 7); g.fill() },
  star(g) { g.beginPath(); for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * Math.PI + .1, r = i % 2 ? .24 : .5 * (.84 + .16 * Math.sin(i * 2.3)); g.lineTo(.5 + r * Math.cos(a), .5 + r * Math.sin(a)) } g.fill() },
  wave(g) { g.beginPath(); g.moveTo(0, .52); g.bezierCurveTo(.2, .5, .3, .12, .5, .16); g.bezierCurveTo(.75, .2, .7, .02, 1, 0); g.lineTo(1, .42); g.bezierCurveTo(.8, .42, .8, .62, .58, .58); g.bezierCurveTo(.4, .54, .3, .95, 0, 1); g.fill() },
  splat(g) { for (const [x, y] of [[.07, .47], [.3, .07], [.62, .06], [.92, .3], [.93, .62]]) { g.lineWidth = .1; g.beginPath(); g.moveTo(.5, .6); g.quadraticCurveTo((x + .5) / 2 + .04, (y + .6) / 2, x, y); g.stroke(); g.beginPath(); g.arc(x, y, .07, 0, 7); g.fill() } g.beginPath(); g.ellipse(.52, .6, .23, .22, 0, 0, 7); g.fill(); g.lineWidth = .22; g.beginPath(); g.moveTo(.5, .62); g.lineTo(.36, .88); g.stroke() },
  branch(g) { for (const [w, ...p] of [[.2, .06, .94, .2, .5, .52, .5], [.16, .45, .52, .7, .4, .95, .08], [.15, .5, .5, .4, .3, .22, .1], [.13, .5, .55, .75, .75, .97, .5]]) { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke() } },
  dancer(g) { g.beginPath(); g.ellipse(.45, .16, .075, .065, 0, 0, 7); g.fill(); for (const [w, ...p] of [[.17, .08, .1, .16, .42, .45, .38], [.17, .45, .38, .75, .42, .9, .08], [.26, .46, .36, .5, .5, .52, .62], [.17, .5, .62, .3, .62, .08, .78], [.18, .54, .62, .86, .66, .82, .95]]) { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke() } },
  snail(g) { let last = [0, 0]; for (let i = 0; i <= 90; i++) { const k = i / 90, a = 2.6 + k * 4.4 * Math.PI, r = .03 + .33 * k ** 1.15, x = .5 + r * Math.cos(a), y = .55 + r * Math.sin(a); if (i) { g.lineWidth = .035 + .2 * k ** 1.6; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke() } last = [x, y] } g.beginPath(); g.moveTo(.06, .02); g.lineTo(.5, .02); g.lineTo(.8, .3); g.lineTo(.3, .46); g.lineTo(.02, .42); g.fill() },
}

/** Both banners as pictures, 1 m wide and as long as the template. */
export function paintTextiles({ canvas, fbm, grid, rnd }: Brushes): Record<string, Texture> {
  const banner = (cloth: typeof CLOTH_A, patches: Patch[]) => canvas(512, 2560, (g, w, h) => {
    const cm = w / 100; g.lineCap = 'round'; g.lineJoin = 'round'; let from = 0
    for (const [to, base, print] of cloth) {
      g.save(); g.beginPath(); g.rect(0, from * cm, w, (to - from) * cm); g.clip(); g.fillStyle = base; g.fillRect(0, from * cm, w, h)
      if (!print.length) for (let x = 0; x < w; x += 34) { g.fillStyle = ['#5f8f52', '#f2efe6', '#6a5a4c', '#a9c08c', '#e6e0ce', '#3c5a44'][(x / 34) % 6]; g.fillRect(x, from * cm, 10 + 16 * grid[x], h) } // stripes
      else for (let i = 0; i < (to - from) * 3.2; i++) { const x = rnd() * w, y = (from + rnd() * (to - from)) * cm, r = 5 + 20 * rnd(), n = 4 + Math.floor(rnd() * 4), turn = rnd() * 6; g.fillStyle = print[Math.floor(rnd() * print.length)]; g.globalAlpha = .35 + .5 * rnd(); for (let k = 0; k < n; k++) { const a = turn + k / n * 2 * Math.PI; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .22, a, 0, 7); g.fill() } g.globalAlpha = 1 }
      g.fillStyle = 'rgba(10,10,25,.4)'; g.fillRect(0, to * cm - 3, w, 3); g.restore(); from = to
    }
    for (const [kind, top, left, pw, ph, color] of patches) { g.save(); g.translate(left * cm, top * cm); g.scale(pw * cm, ph * cm); g.fillStyle = g.strokeStyle = color; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 5; g.globalAlpha = kind === 'wave' ? .88 : 1; SHAPES[kind](g); g.restore() }
    const im = g.getImageData(0, 0, w, h), d = im.data; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const k = .86 + .26 * fbm(x / w, y / w, 6, 3) + (((x ^ y) & 3) ? 0 : -.05); d[i] *= k; d[i + 1] *= k; d[i + 2] *= k } g.putImageData(im, 0, 0) // folds and threads
  })
  return { textileA: banner(CLOTH_A, A), textileB: banner(CLOTH_B, B) }
}

/** A banner that hangs from a rod against a wall. m puts the middle of the rod in its place; the wall lies behind it. */
export function banner({ prop }: Kit, which: 'a' | 'b', m: Matrix4, length: number) {
  const across = 12, down = Math.max(4, Math.round(length * 7)), at = (i: number, j: number): [Vec, number, number] => { const u = i / across, v = j / down, sway = .012 + .05 * v; return [V(u - .5, -v * length, .05 + sway * Math.sin(u * 14 + v * 3) + .05 * v * Math.sin(v * 5 + u)), u, 1 - v * length / TEMPLATE] }, out: [Vec, number, number][] = []
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) out.push(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i + 1, j))
  prop('textile_' + which, { group: 'Textiles', material: 'textile_' + which, shape: sheet(out), at: m, thin: true })
}
