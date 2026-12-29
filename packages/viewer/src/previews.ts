// The small pictures on the cards, made one at a time between two frames, so that the stage keeps moving. A camera's picture is the stage as it is lit now; a program's picture is only its LEDs, seen from the front, which takes no 3D at all.
import { PerspectiveCamera, Vector3 } from 'three'
import type { Program, Theme, View } from '@stage/core'
import { plainLook, run } from '@stage/lights'
import type { Pixel } from '@stage/lights'
import type { StageScene } from '@stage/renderer'
import type { Card } from './shelf.ts'

const MOMENT = 21 // seconds into the show at which a program has its picture taken
const EVERY = 4 // frames between two pictures

/** theme: what the stage wears now. */
export function previews(scene: StageScene, theme: () => Theme | undefined) {
  const queue = new Map<HTMLCanvasElement, () => unknown>(); let frame = 0, idle = 0, dots: { x: number; y: number; z: number; size: number }[] | undefined, order: number[] = []
  /** Where each LED lies on the picture: seen from the audience, and as large as fits. */
  function places(pixels: Pixel[], w: number, h: number) {
    const middle = (v: number[], share: number) => v.toSorted((a, b) => a - b)[Math.round((v.length - 1) * share)], lit = pixels.filter(p => p.role !== 'laser'), eye = new PerspectiveCamera(36, 1, .1, 500), v = new Vector3()
    const wide = middle(lit.map(p => p.x), .99) - middle(lit.map(p => p.x), .01); eye.position.set(middle(lit.map(p => p.x), .5), middle(lit.map(p => p.y), .5), middle(lit.map(p => p.z), .99) + Math.max(4, wide)); eye.updateMatrixWorld()
    const at = pixels.map(p => { v.set(p.x, p.y, p.z).project(eye); return { x: v.x, y: -v.y, z: p.z, size: p.len ? 1.7 : 6 } }), seen = at.filter((_, i) => pixels[i].role !== 'laser'), [x0, x1, y0, y1] = [middle(seen.map(p => p.x), .01), middle(seen.map(p => p.x), .99), middle(seen.map(p => p.y), .005), middle(seen.map(p => p.y), .995)]
    const scale = Math.min(w * .9 / (x1 - x0 || 1), h * .84 / (y1 - y0 || 1)); for (const p of at) { p.x = w / 2 + (p.x - (x0 + x1) / 2) * scale; p.y = h / 2 + (p.y - (y0 + y1) / 2) * scale } return at
  }
  function drawProgram(canvas: HTMLCanvasElement, program: Program) {
    const { width: w, height: h } = canvas, g = canvas.getContext('2d')!, { pixels } = scene, buf = new Uint8Array(pixels.length * 4); if (!dots) { dots = places(pixels, w, h); order = dots.map((_, i) => i).sort((a, b) => dots![a].z - dots![b].z) }
    run(pixels, program, program, 1, MOMENT, 1, buf, new Float32Array(24), plainLook(MOMENT, theme()?.paint)); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#12060d'; g.fillRect(0, 0, w, h)
    const paint = (size: number, alpha: number) => { for (const i of order) { const r = buf[i * 4], green = buf[i * 4 + 1], b = buf[i * 4 + 2]; if (r + green + b < 9) continue; const d = dots![i], s = d.size * size; g.fillStyle = `rgba(${r},${green},${b},${alpha})`; g.fillRect(d.x - s / 2, d.y - s / 2, s, s) } }
    g.globalCompositeOperation = 'lighter'; paint(5, .035); g.globalCompositeOperation = 'source-over'; paint(1, .9) // a glow round everything, then the LEDs, the nearest last
  }
  /** Several programs share one picture, each with a strip of it. */
  function drawPrograms(canvas: HTMLCanvasElement, programs: Program[]) {
    const strip = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }), g = canvas.getContext('2d')!, wide = canvas.width / programs.length
    programs.forEach((program, i) => { drawProgram(strip, program); g.drawImage(strip, i * wide, 0, wide, canvas.height, i * wide, 0, wide, canvas.height) })
  }
  return {
    program: ({ picture }: Card, programs: Program[]) => { queue.set(picture, () => drawPrograms(picture, programs)) },
    view: ({ picture }: Card, view: View) => { queue.set(picture, () => scene.snapshot(view, picture.width, picture.height).then(data => picture.getContext('2d')!.putImageData(data, 0, 0)).catch(console.error)) },
    /** The stage has been built again. */
    rebuilt() { dots = undefined },
    /** Call it before each frame. */
    step() {
      if (!queue.size) { if (idle && ++idle > 240) { idle = 0; scene.snapshotsDone() } return }
      if (++frame % EVERY) return; const [canvas, make] = queue.entries().next().value!; queue.delete(canvas); idle = 1; make()
    },
    get waiting() { return queue.size },
  }
}
