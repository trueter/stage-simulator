// To check the patch by eye: shows some lights alone, or sends a single pixel along them. It changes only the picture, on top of a program or of received light data.
import type { Pixel } from './pixels.ts'

export interface Check {
  /** Numbers of the lights that stay on; all others go dark. */
  only?: ReadonlySet<number> | null;
  /** Numbers of the lights that a white pixel runs along, one after the other. */
  chase?: ReadonlySet<number> | null;
  /** How many pixels it has gone. */
  step?: number;
}
/** Pixels a second that a chase can run. */
export const CHASE = { min: 1, max: 60, usual: 8 }
const REST = 12 // how bright the other pixels of a chased light are, of 255

/** The pixels that a chase runs along, in the order of the light list. */
export const chased = (px: Pixel[], chase: ReadonlySet<number>) => px.filter(p => chase.has(p.f) && p.role !== 'laser')

/** Changes what run() or receive() wrote, and works out the light of the zones again. */
export function applyCheck(px: Pixel[], { only, chase, step = 0 }: Check, buf: Uint8Array, spill: Float32Array) {
  const way = chase?.size ? chased(px, chase) : [], head = way.length ? way[Math.floor(step) % way.length].id : -1; spill.fill(0)
  for (let i = 0; i < px.length; i++) {
    const p = px[i], mine = way.length > 0 && chase!.has(p.f), dark = !mine && !!only && !only.has(p.f)
    for (let c = 0; c < 3; c++) { if (mine) buf[i * 4 + c] = p.id === head ? 255 : REST; else if (dark) buf[i * 4 + c] = 0; spill[p.z8 * 3 + c] += (buf[i * 4 + c] / 255) ** 2 * (p.weight || 0) }
  }
}
