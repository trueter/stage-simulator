// Carpets for the Thai theme in the manner of Isan, the north-east of Thailand: a red cloth with woven-in patterns (khit) and a reed mat (suea kok).
// Our own drawings of patterns that many weavers use: rows of elephants, the naga as a winding line, diamonds with hooks. Nothing here needs a browser, so that the page and the Unreal app get the same pictures.
import type { Carpet } from '@stage/core'

type Colour = [number, number, number]
const LAC: Colour = [158, 26, 38], WINE: Colour = [84, 14, 34], INDIGO: Colour = [30, 34, 84], GOLD: Colour = [232, 172, 48], CREAM: Colour = [240, 220, 176], GREEN: Colour = [28, 104, 74], PINK: Colour = [214, 62, 116], REED: Colour = [214, 184, 116], PALE: Colour = [230, 206, 146], PURPLE: Colour = [96, 40, 116]

/** So many knots along and across, and so many points of the picture for each. Both sides are powers of two, or Unreal could not make smaller copies of it for the distance. */
const ACROSS = 512, DOWN = 256, KNOT = 4

/** An elephant in steps, as khit shows it. It looks to the left. */
const ELEPHANT = [
  '......######..............',
  '....##########............',
  '...############.#######...',
  '..####.##################.',
  '..#######################.',
  '.#########################',
  '.####.####################',
  '.###..###################.#',
  '.##...###################.#',
  '.##...###################..',
  '.##....##################..',
  '.##....##################..',
  '.##....#####......#######..',
  '.##....####........#####...',
  '.###...####........#####...',
  '..##...####........#####...',
  '.......####........#####...',
  '.......#####.......######..',
]
/** From 0 to half of `long` and back. */
const fold = (v: number, long: number) => { const k = ((v % long) + long) % long; return Math.min(k, long - k) }

/** A diamond with a row of hooks on its edge. a and b: how far a knot is from its middle; size: half its height. Nothing where the ground shows. */
function hooked(a: number, b: number, size: number, dye: Colour): Colour | undefined {
  const d = a + b, along = (((a - b) % 12) + 12) % 12, out = d - size
  if (d < 4) return GOLD
  if (d < 8) return WINE
  if (d < 14) return a < 2 || b < 2 ? GOLD : dye
  if (d < 17) return CREAM
  if (out < -5) return fold(a - b, 8) < 2 ? GOLD : dye
  if (out < -2) return WINE
  if (out < 0) return GOLD
  if (out < 9 && along < 2 || out >= 7 && out < 9 && along < 6) return GOLD // the stem of a hook, and its head
  return undefined
}

/** The naga: a winding line in steps, with scales on its back and an eye in every bend. i along the band, j from its upper edge, 24 high. */
function naga(i: number, j: number): Colour | undefined {
  const wave = 4 + Math.round(fold(i, 32) / 16 * 15 / 2) * 2 - 1, off = Math.abs(j - wave - 1)
  if (off < 2) return GOLD
  if (off < 4) return i % 4 < 2 ? CREAM : undefined
  const k = fold(i, 32), eye = Math.min(Math.abs(k - 16) + Math.abs(j - 5), k + Math.abs(j - 18)); return eye < 2 ? CREAM : eye < 4 ? PINK : undefined
}

/** The red cloth, for the large carpet in front of the DJ and those of the lounges. */
function cloth(i: number, j: number): Colour {
  const x = fold(i, 2 * ACROSS), left = Math.min(i, ACROSS - 1 - i), edge = Math.min(j, DOWN - 1 - j)
  if (Math.min(left, edge) < 4) return INDIGO
  if (Math.min(left, edge) < 6) return GOLD
  if (left < 14) return j % 8 < 4 === left < 10 ? GREEN : WINE
  if (left < 16) return GOLD
  const mirrored = Math.min(x, ACROSS - 1 - x) - 16 // both ends begin with the same piece of a pattern
  if (edge < 30) return naga(mirrored + 1, j < DOWN / 2 ? edge - 6 : 29 - edge) ?? WINE
  if (edge < 32) return GOLD
  if (edge < 35) return GREEN
  if (edge < 37) return CREAM
  if (edge < 63 && Math.abs(i - (ACROSS - 1) / 2) < 22) return hooked(Math.floor(Math.abs(i - (ACROSS - 1) / 2)), Math.floor(Math.abs(edge - 49.5)), 9, PINK) ?? INDIGO // they meet at a flower
  if (edge < 63) { // both rows of elephants stand upright for who looks from the front, and walk towards the middle
    const row = (j < DOWN / 2 ? j - 41 : j - (DOWN - 59)), at = mirrored - 8, step = ((at % 36) + 36) % 36, last = at >= 216
    if (row >= 0 && row < ELEPHANT.length && !last && ELEPHANT[row][26 - step] === '#') return CREAM
    const up = j < DOWN / 2 ? j - 37 : DOWN - 38 - j; return fold(at + 5, 36) + Math.abs(up - 13) < 3 ? GOLD : INDIGO
  }
  if (edge < 65) return CREAM
  if (edge < 68) return GREEN
  if (edge < 70) return GOLD
  const cx = Math.abs(i - (ACROSS - 1) / 2), cy = Math.abs(j - (DOWN - 1) / 2), size = 40, wide = 95, n = Math.round(cx / wide), a = Math.floor(Math.abs(cx - n * wide)), b = Math.floor(cy)
  const large = hooked(a, b, size, n % 2 ? GREEN : INDIGO); if (large) return large
  const between = hooked(Math.floor(Math.abs(fold(cx, wide) - wide / 2)), Math.floor(Math.abs(cy - 56)), 12, PINK); if (between) return between
  return fold(i + j, 12) < 1 && fold(i - j, 12) < 1 ? GOLD : LAC
}

/** The reed mat, for the three carpets round the DJ: undyed reeds, with a few dyed ones. */
function mat(i: number, j: number): Colour {
  const left = Math.min(i, ACROSS - 1 - i), edge = Math.min(j, DOWN - 1 - j), cx = Math.floor(Math.abs(i - (ACROSS - 1) / 2)), cy = Math.floor(Math.abs(j - (DOWN - 1) / 2)), reed = i % 2 ? REED : PALE
  if (edge < 5) return LAC // sewn in with cloth
  for (const [at, wide, dye] of [[14, 8, GREEN], [26, 4, LAC], [34, 14, PURPLE], [52, 4, LAC]] as [number, number, Colour][]) if (left >= at && left < at + wide) return dye === PURPLE && fold(j, 16) + Math.abs(left - 41) < 6 ? PALE : dye
  if (left < 60) return reed
  if (edge < 22) return edge < 9 ? reed : Math.abs(edge - 15) + fold(cx, 16) < 7 ? fold(cx, 32) < 8 ? LAC : GREEN : reed
  const wide = 76, n = Math.round(cx / wide), a = Math.abs(cx - n * wide), d = a + Math.floor(cy * .55), dye = n % 2 ? PURPLE : LAC
  if (d < 40) return d < 5 ? LAC : d < 10 ? PALE : d < 18 ? GREEN : d < 22 ? PALE : d < 32 ? dye : d < 35 ? PALE : dye
  const e = Math.abs(fold(cx, wide) - wide / 2) + Math.abs(cy - 62); return e < 20 ? e < 5 ? GREEN : e < 9 ? PALE : e < 16 ? LAC : e < 18 ? PALE : GREEN : reed
}

/** The picture of a pattern. thread: how bright a point of a knot is, from its place in it. */
function woven(pattern: (i: number, j: number) => Colour, thread: (x: number, y: number) => number): Carpet {
  return { wide: ACROSS * KNOT, high: DOWN * KNOT, pixels() {
    const wide = ACROSS * KNOT, out = new Uint8Array(wide * DOWN * KNOT * 3)
    for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) {
      const dye = pattern(i, j), worn = .88 + .2 * Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453 % 1) // no two knots are equally bright
      for (let y = 0; y < KNOT; y++) for (let x = 0; x < KNOT; x++) { const k = worn * thread(x, y), at = ((j * KNOT + y) * wide + i * KNOT + x) * 3; for (let c = 0; c < 3; c++) out[at + c] = Math.min(255, Math.round(dye[c] * k)) }
    }
    return out
  } }
}

/** By the material that a carpet has without a theme. */
export const ISAN: Record<string, Carpet> = {
  rug: woven(cloth, (x, y) => (y === 3 ? .8 : 1) * (x === 3 ? .92 : 1)),
  rug_light: woven(mat, x => [.86, 1.04, 1, .74][x]), // reeds lie side by side
}
