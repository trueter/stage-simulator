// Carpets and cloth for the seats of the Thai theme in the manner of Isan, the north-east of Thailand: stepped diamonds and rows of tall points as in khit and mudmee, a mat of black and natural reed, and blue ikat.
// Our own drawings after what these patterns have in common, none of them copies a piece. Nothing here needs a browser, so that the page and the Unreal app get the same pictures.
import type { Textile } from '@stage/core'

type Colour = [number, number, number]
const LAC: Colour = [140, 14, 40], WINE: Colour = [78, 8, 30], NAVY: Colour = [16, 20, 66], GOLD: Colour = [226, 166, 60], CREAM: Colour = [244, 230, 196], GREEN: Colour = [40, 122, 88], PINK: Colour = [222, 96, 140], REED: Colour = [222, 200, 144], BLACK: Colour = [26, 22, 22], TEAL: Colour = [30, 96, 122], DEEP: Colour = [14, 44, 64], FUCHSIA: Colour = [196, 24, 130]

/** So many knots along and across. Both sides of a picture are powers of two, or Unreal could not make smaller copies of it for the distance. */
const ACROSS = 512, DOWN = 256
const { abs, floor, min, max } = Math
/** From 0 to half of `long` and back. */
const fold = (v: number, long: number) => { const k = ((v % long) + long) % long; return min(k, long - k) }
/** From the middle of the picture, in whole knots. */
const beside = (i: number, all: number) => floor(abs(i - (all - 1) / 2))

/** Tall points in a row, large and small in turn, as at the hem of a skirt. h: knots above the row, 26 high. */
function points(i: number, h: number): Colour | undefined {
  const x = fold(i, 32), y = 16 - x, saw = h % 3 === 0 ? .1 : 0, big = x / 10 + h / 21 + saw, small = y / 6 + h / 13 + saw
  if (big < 1) return big > .8 ? CREAM : big > .58 ? NAVY : big > .42 ? CREAM : big > .24 ? NAVY : PINK
  if (small < 1) return small > .72 ? CREAM : small > .38 ? NAVY : GREEN
  return x === 0 && h % 2 === 0 || y === 0 && h < 22 && h % 2 === 0 ? CREAM : undefined
}
/** A row of small diamonds with a dark heart, 9 high. */
const beads = (i: number, h: number, on: Colour, under: Colour): Colour => { const d = fold(i, 10) + abs(h - 4); return d < 1 ? under : d < 3 ? on : d === 4 ? under : fold(i, 10) === 5 && h % 8 === 0 ? on : d === 3 ? on : under }
/** The large diamond, whose edge burns in steps. a and b: how far a knot is from its middle. */
function diamond(a: number, b: number): Colour | undefined {
  const saw = (b % 6) / 6 * .13, d = a / 37 + b / 76, e = d + saw
  if (a === 0 && b < 13 || b === 0 && a < 8 || a < 3 && b < 9 && (a + b) % 2 === 0 || a + abs(b - 9) < 2 || abs(a - 6) + b < 2) return CREAM
  if (e < .4) return WINE
  if (d < .46) return GOLD
  if (e < .64) return b % 6 < 2 ? GOLD : LAC
  if (e < 1.02) return CREAM
  return e < 1.1 ? WINE : undefined
}

/** The red cloth, for the large carpet in front of the DJ and those of the lounges. */
function cloth(i: number, j: number): Colour {
  const left = min(i, ACROSS - 1 - i), edge = min(j, DOWN - 1 - j), x = beside(i, ACROSS), y = beside(j, DOWN)
  if (min(left, edge) < 3) return WINE
  if (min(left, edge) < 5) return GOLD
  if (left < 14) return beads(y, left - 5, CREAM, WINE)
  if (left < 16) return GOLD
  if (edge < 32) return points(x, 31 - edge) ?? NAVY // towards both long sides
  if (edge < 34) return GOLD
  if (edge < 36) return GREEN
  if (edge < 45) return beads(x, edge - 36, CREAM, WINE)
  if (edge < 47) return CREAM
  const a = fold(x, 80), large = diamond(a, y); if (large) return large
  const c = 40 - a, k = 80 - y, t = c / 24 + k / 46 + (k % 6) / 6 * .1; if (t < 1) return t < .22 ? CREAM : t < .42 ? WINE : t < .56 ? GOLD : t < .78 ? LAC : CREAM // half diamonds between them
  return LAC
}

/** The reed mat, for the three carpets round the DJ: bands of black and natural reed, and one red line. */
function mat(i: number, j: number): Colour {
  const x = beside(i, ACROSS), y = beside(j, DOWN), left = min(i, ACROSS - 1 - i)
  if (min(left, DOWN / 2 - 1 - y) < 5) return BLACK
  if (y < 34) { const a = fold(x, 40), d = a / 20 + y / 32, e = d + (y % 4) / 4 * .1; return e < .16 ? LAC : e < .34 ? REED : e < .56 ? BLACK : e < .7 ? REED : e < .84 ? BLACK : e < 1 ? REED : (y + a) % 3 ? BLACK : REED }
  if (y < 40) return y < 36 || y > 37 ? BLACK : LAC
  if (y < 56) return y % 4 < 2 ? REED : BLACK
  if (y < 62) return (floor(x / 2) + floor(y / 2)) % 2 ? BLACK : REED
  if (y < 80) { const d = abs(y - 70.5) + fold(x, 16) * 1.1; return d < 2.5 ? BLACK : d < 5 ? REED : d < 8 ? BLACK : REED }
  if (y < 86) return (floor(x / 2) + floor(y / 2)) % 2 ? BLACK : REED
  if (y < 112) return y % 5 < 2 ? BLACK : REED
  return (x + y) % 4 < 2 ? BLACK : REED
}

/** Dyed thread is never quite where it should be, which gives ikat its soft edges. */
const slip = (i: number) => abs(Math.sin(i * 91.7) * 9341.7 % 1) * 5
/** Blue ikat, for round seats: long diamonds with a light heart. */
function ikat(i: number, j: number): Colour {
  const y = j + slip(i), d = fold(i, 32) / 16 + fold(y, 52) / 26; return d < .2 ? DEEP : d < .52 ? CREAM : d < .82 ? TEAL : d < 1.06 ? DEEP : d < 1.3 ? CREAM : TEAL
}
/** Bright pink with a chain of diamonds and light points on both sides of it. */
function pink(i: number, j: number): Colour {
  const a = fold(i, 32), y = fold(j, 86), d = a + y * .9; if (y < 22) return d < 3 ? GOLD : d < 6 ? NAVY : d < 9 ? GOLD : d < 12 ? FUCHSIA : d < 15 ? CREAM : d < 17 ? GREEN : d < 19 ? CREAM : 16 - a + y < 5 ? GOLD : FUCHSIA
  return y < 38 && a % 4 === 0 && y - 20 < 18 - a ? CREAM : y > 39 ? (i + j) % 6 < 3 ? GOLD : GREEN : FUCHSIA
}

/** The picture of a pattern. knot: so many points of the picture for each. thread: how bright a point of a knot is, from its place in it. */
function woven(pattern: (i: number, j: number) => Colour, knot: number, thread: (x: number, y: number) => number): Textile {
  return { wide: ACROSS * knot, high: DOWN * knot, pixels() {
    const wide = ACROSS * knot, out = new Uint8Array(wide * DOWN * knot * 3)
    for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
      const dye = pattern(i, j), worn = .88 + .2 * abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453 % 1) // no two knots are equally bright
      for (let y = 0; y < knot; y++) for (let x = 0; x < knot; x++) { const k = worn * thread(x, y), at = ((j * knot + y) * wide + i * knot + x) * 3; for (let c = 0; c < 3; c++) out[at + c] = max(0, min(255, Math.round(dye[c] * k))) }
    }
    return out
  } }
}

const wool = (x: number, y: number) => (y === 3 ? .8 : 1) * (x === 3 ? .92 : 1)
/** By the material that a carpet or a seat has without a theme. */
export const ISAN: Record<string, Textile> = {
  rug: woven(cloth, 4, wool), rug_light: woven(mat, 4, x => [.86, 1.04, 1, .74][x]), // reeds lie side by side
  pouf: woven(ikat, 2, wool), pouf_b: woven(pink, 2, wool),
}
