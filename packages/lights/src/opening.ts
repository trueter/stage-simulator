// While a stage opens, its lights come on one after the other. Changes only the picture, on top of whatever program plays.
import type { Opening } from '@stage/core'
import type { Pixel } from './pixels.ts'

/** Dims what run() wrote to how far the opening is at second t of its lights, and works out the light of the zones again. */
export function applyOpening(px: Pixel[], opening: Pick<Opening, 'light'>, t: number, buf: Uint8Array, spill: Float32Array) {
  spill.fill(0)
  for (let i = 0; i < px.length; i++) {
    const p = px[i]; if (p.role === 'laser') continue
    const k = opening.light(p, t)
    for (let c = 0; c < 3; c++) { const v = buf[i * 4 + c] * k; buf[i * 4 + c] = v + .5 | 0; spill[p.z8 * 3 + c] += (v / 255) ** 2 * (p.weight || 0) }
  }
}
