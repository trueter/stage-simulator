// Candles: warm, flickering light without an address. The Unreal app is compared with these numbers (tools/unreal/StageSimulator/sparkle.test.ts).

/** What the flame itself looks like. */
export const FLAME: [number, number, number] = [4, 1.9, .55]

/** Red, green and blue of every candle now. night: 0 by day, 1 at night. time: seconds. */
export function candleColour(night: number, time: number): [number, number, number] {
  const k = (.05 + .95 * night) * (.9 + .06 * Math.sin(time * 7.3) + .05 * Math.sin(time * 12.7 + 1)); return [k, .5 * k, .17 * k]
}

/** How much of a candle's light reaches a surface. dx, dy and dz: the way to the candle in metres, then the direction the surface faces. */
export function candleLight(dx: number, dy: number, dz: number, nx: number, ny: number, nz: number) {
  const d2 = dx * dx + dy * dy + dz * dz, c = dx * nx + dy * ny + dz * nz; if (d2 > 14 || c <= 0) return 0
  const s = d2 + .03; return .1 * c / (s * Math.sqrt(s))
}
