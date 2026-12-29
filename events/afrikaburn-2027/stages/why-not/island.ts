// Where Why Not stands in the themes Thai and Japanese: a small island in a warm sea, with rocks like those of Phang Nga on the horizon, and one with cherry trees in a bay below Mount Fuji. All of it is made up. The site of the festival is in site/site.ts.
import type { Crafts, Island, Point2, Point3, Range } from '@stage/core'

const { sin } = Math
/** Rocks that rise steeply out of the sea and stand close together. Each: its middle on the compass, half its width, its height, all in degrees. */
const rocks = (haze: number, all: [number, number, number][]): Range => {
  const from = Math.min(...all.map(([a, w]) => a - w)), to = Math.max(...all.map(([a, w]) => a + w)), out: Point2[] = [], STEP = .16
  const high = (d: number) => Math.max(0, ...all.map(([a, w, h]) => { const u = Math.abs(d - a) / w; return u >= 1 ? 0 : h * Math.pow(1 - u ** 5, .55) * (.86 + .1 * sin(d * 2.3 + a) + .06 * sin(d * 5.1 + a * 3)) }))
  for (let d = from; d <= to + 1e-6; d += STEP) out.push([d, high(d)]); return [haze, out]
}
/** Far to near. The stage stands in the west of its crowd, at 270 degrees. The sun comes up in the north-east and sets in the north-west, over open water. */
const skyline = (): Range[] => [
  rocks(.84, [[12, 3.4, 1], [17, 2.4, 1.7], [21.5, 2.6, .8]]), rocks(.82, [[118, 5, .9], [126, 3, 1.6], [131, 4, .7]]), rocks(.8, [[196, 4, 1.3], [203, 3.4, 2.1], [209, 3, 1.1]]), rocks(.84, [[312, 5, .8], [318, 2.6, 1.5]]),
  rocks(.62, [[150, 2, 3.1], [154, 2.4, 2.2]]), rocks(.6, [[236, 2.6, 3.9], [240.5, 2, 2.6], [245, 1.6, 1.4]]), rocks(.62, [[331, 2.2, 2.8], [335, 1.5, 3.6], [338.4, 2, 1.5]]), rocks(.58, [[44, 2, 3], [47.4, 1.7, 1.8]]),
  rocks(.34, [[222, 1.9, 6.8], [225.6, 1.6, 4.1]]), rocks(.32, [[304, 2.6, 5.4], [308.4, 1.5, 7.6], [311, 1.2, 3.2]]), rocks(.36, [[99, 2.4, 4.6], [103, 1.4, 6.2]]), rocks(.36, [[172, 1.4, 5.2]]),
]

/** The same on both sides of the stage. */
const both = <T,>(f: (side: -1 | 1) => T[]): T[] => [...f(-1), ...f(1)]
/** Places along an edge of the tent, which hangs in between its corners: from a to b, by way of the pull at c. */
const edge = (a: Point3, c: Point3, b: Point3, places: number[]): Point3[] => places.map(t => [0, 1, 2].map(i => +(a[i] * (1 - t) ** 2 + 2 * c[i] * t * (1 - t) + b[i] * t * t).toFixed(3)) as Point3)
/** In place of the umbrellas and clouds: x, z, how wide and how high the tent is there. */
const LAMPS = [[3.5, 4.4, .46, 3.95], [1.75, 2.2, .42, 4.44], [5.2, .3, .4, 4.13], [2.9, -2.6, .38, 4.32]]
const CRAFTS: Crafts = {
  // the deck in front, then where the sofas and the benches are without the theme
  chairs: [[-1.3, .55, 8.85, .5, 'ikat'], [1.36, .55, 8.57, -.5, 'reed'], ...both<NonNullable<Crafts['chairs']>[number]>(k => [[k * 4.2, .55, 8.6, -k * 1.75, k < 0 ? 'reed' : 'ikat'], [k * 4.2, .55, 9.65, -k * 1.4, k < 0 ? 'ikat' : 'reed'], [k * 6.2, 0, 2.7, -k * .9, k < 0 ? 'ikat' : 'reed']])],
  baskets: both(k => [{ at: [k * 6.85, -3.15], turned: -k * 1.043, size: [5.2, 1.3], high: 3.55, count: 32 }]), // where the containers are without the theme
  posts: both(k => [[k * 7.415, 3.97, -.05], [k * 4.43, 3.97, -5.18]]), // they hold the corners of the tent, as the containers do
  lanterns: [...edge([-2.92, 3.87, 9.25], [0, 3.61, 7.03], [2.92, 3.87, 9.25], [.27, .73]), ...both(k => edge([k * 7.445, 4.02, 0], [k * 3.935, 3.655, 3.515], [k * 2.92, 3.87, 9.25], [.14, .38, .62, .86]))],
  lamps: both(k => LAMPS.map(([x, z, wide, high]) => [k * x, +(high - .28 - .6 * wide).toFixed(3), z, wide, high] as [number, number, number, number, number])),
  sky: { count: 280, from: 22, to: 95 },
  fair: [
    { kind: 'wheel', at: [13.5, 7.2, -11.5], size: 4.6, turned: -.45 }, { kind: 'flower', at: [-13.8, 5.4, -10.5], size: 3.3, turned: .5 }, { kind: 'fan', at: [-20.5, 0, -1.5], size: 2.8, turned: 1.1 }, { kind: 'fan', at: [21, 0, 1.5], size: 3, turned: -1.25 },
    { kind: 'row', at: [-20, 0, 13], size: 2.4, turned: 1.7 }, { kind: 'row', at: [20.6, 0, 13], size: 3.2, turned: -1.8 }, { kind: 'row', at: [0, 0, -13.5], size: 7, turned: 0 },
  ],
  shop: [-18.6, 4.6, 1.25],
  boats: [[-23.6, -6.4, 1.25, 'blue'], [-24.6, 10.5, 1.6, 'red'], [25.2, -4.2, -1.3, 'green'], [-9.5, 29, 2.9, 'green'], [-6.6, 29.6, 3.05, 'blue']],
  huts: [[2.2, 26.4, 3.05], [8.2, 25.8, -2.9], [-18.3, 18.3, 2.3]], // near the water, open towards the stage
  grills: [[-15.4, 8.7, 1.5], [16.8, 10.4, -1.5]],
  cart: [15.6, 5.2, -1.35],
  dogs: [[-15.8, 0, 5.3, .4, 'sand', 'side'], [-2.1, 0, 12.4, -.5, 'black', 'side'], [3.9, 0, 12.2, 1.9, 'brown', 'curled'], [15.9, 0, 11.7, 2.4, 'white', 'curled'], [-5.9, 0, 8.3, 2.2, 'sand', 'curled']],
  inhaler: [11.7, -2.6, -.5, 5.6],
  table: { // in the lounges, instead of the candles
    towers: both(k => [[k * 3.12, .915, 9, k * 1.25]]),
    glasses: both(k => [[2.76, 8.96], [3.05, 9.36], [3.3, 9.22], [3.35, 8.9], [2.96, 8.75], [3.89, 10.4], [3.65, 10.46]].map(([x, z]): Point3 => [k * x, .915, z])),
    tissues: both(k => [[k * 2.86, .915, 9.21, k * .4, k < 0 ? 'pink' : 'blue'], [k * 3.72, .915, 10.28, k * -.3, k < 0 ? 'green' : 'pink']]),
  },
}

export const ISLAND: Island = {
  isles: [[0, 6, 27], [-391, -233, 15]], // the second one is a sandbank under the burning heart, HEART in extras/fire-shapes.ts
  palms: [[-14.5, -3.5, 8.6, 2.7], [-12.4, -6.6, 7.1, 3.6], [-6.5, -9.2, 9.6, 4.4], [5.2, -9.6, 8.2, 5], [12.8, -5.6, 9.2, 5.8], [15, -2.4, 6.9, .2], [-19.5, 9.5, 7.6, 3.2], [19.4, 7, 8.4, -.2], [-15.8, 21, 6.8, 2.2], [17.6, 20.4, 7.4, .7]],
  crafts: CRAFTS,
  site: {
    skyline, green: 1,
    tones: [ // clearer and more colourful than over the Karoo: a turquoise day, and an evening in pink and violet
      [-16, 0x061029, 0x1d2350, 0x122043, 0xffffff, 0, .8, 1.15], [-9, 0x122058, 0x8a3a72, 0x2c2f66, 0xffffff, 0, .66, 1.12], [-4, 0x24296a, 0xff5f6a, 0x5a3a78, 0xff6a48, 0, .55, 1.05],
      [-.5, 0x3a4c98, 0xff7f5a, 0xa8608c, 0xff6638, .5, .9, 1], [3, 0x4676b8, 0xffab6a, 0xc894a4, 0xff8a4a, 2.4, 1.35, 1.03], [7, 0x3f86c4, 0xffc27a, 0xa8b0be, 0xffa658, 3.2, 1.5, .95], [10, 0x3490d0, 0xf8dcaa, 0xaccad2, 0xffc684, 3.9, 1.7, .93], [25, 0x1f88d4, 0xd4ece6, 0xaee0e6, 0xffead0, 4.8, 2, .84], [60, 0x1479d0, 0xc4ecec, 0xa8e2ec, 0xfff5e4, 5.2, 2.1, .8],
    ],
  },
  high: { at: [0, 105, 135], look: [0, 0, 5], fov: 44, aerial: true },
}

/** In the main pyramid behind the DJ, high enough to be seen over the booth: x, height of the podium, z. */
export const DANCERS: Point3[] = [[-.62, .85, -2.2], [.62, .85, -2.2]]

/** Mount Fuji by the compass: its middle, half its width and its height in degrees. Its slopes get flatter towards the plain, and its top is cut off. */
const fuji = (haze: number, [middle, wide, high]: Point3): Range => {
  const out: Point2[] = []; for (let d = -wide; d <= wide + 1e-6; d += .25) { const u = Math.max(0, (Math.abs(d) - .9) / (wide - .9)); out.push([middle + d, high * Math.pow(1 - u, 2.1) * (1 - .012 * Math.max(0, 1 - Math.abs(d)))]) } return [haze, out]
}
/** Wooded hills between two directions. */
const hills = (haze: number, from: number, to: number, high: number): Range => {
  const out: Point2[] = []; for (let d = from; d <= to + 1e-6; d += .5) { const u = (d - from) / (to - from); out.push([d, high * Math.pow(sin(Math.PI * u), .6) * (.7 + .2 * sin(d * .31 + from) + .1 * sin(d * .83 + from * 2))]) } return [haze, out]
}
/** In turn round the island, so many between two directions (radians), at a distance from its middle. */
const round = (n: number, from: number, to: number, far: number): Point3[] => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * i / (n - 1); return [Math.cos(a) * far, 6 + sin(a) * far, Math.PI / 2 - a] })

export const BAY: Island = {
  isles: ISLAND.isles,
  cherries: [[-15.5, -3.5, 6.4, 3.3], [-11, -8.6, 5.6, 2.8], [6.5, -11, 6, 3], [14.6, -6.2, 6.8, 3.4], [-20.4, 8.5, 5.8, 3], [20.6, 6.5, 6.2, 3.1], [-16.5, 21, 5.2, 2.7], [18.2, 20, 5.6, 2.9]],
  gates: [[-27, -21, 9.5, .35]], // in the water, so that it stands before the mountain
  lanterns: {
    stone: round(9, .35, Math.PI - .35, 22.2),
    paper: [[-9.5, 14.5, .5], [13.8, 12, -.7], [-13.2, 5.5, 1.1], [13.2, 5.5, -1.1], [-12.5, 1, 1.4], [12.5, 1, -1.4]],
    floating: Array.from({ length: 46 }, (_, i): Point3 => { const a = i * 2.39996, far = 33 + (i * 7.3) % 21; return [Math.cos(a) * far, 6 + sin(a) * far, a * 3] }),
  },
  site: {
    skyline: () => [fuji(.4, [249, 31, 13.5]), hills(.62, 196, 236, 2.6), hills(.6, 262, 312, 2.4), hills(.7, 20, 70, 1.8), hills(.46, 214, 251, 1.7), hills(.5, 278, 330, 1.5), hills(.5, 118, 168, 2)], green: 1, snow: 7.4,
    tones: [ // milky and soft: pale blue days, evenings in peach and rose
      [-16, 0x0a1026, 0x262550, 0x181f40, 0xffffff, 0, .8, 1.15], [-9, 0x1c2658, 0x84507c, 0x3a3a6c, 0xffffff, 0, .66, 1.12], [-4, 0x343c74, 0xf08a86, 0x7a5684, 0xff7a58, 0, .55, 1.05],
      [-.5, 0x5262a0, 0xffa47c, 0xb884a0, 0xff7440, .5, .9, 1], [3, 0x6284b8, 0xffc292, 0xd2a8b0, 0xff9656, 2.3, 1.35, 1.03], [7, 0x5c90c4, 0xffd2a2, 0xbcbcca, 0xffae66, 3.1, 1.5, .95], [10, 0x5298ce, 0xf8e2c2, 0xbcd0dc, 0xffcc92, 3.8, 1.7, .93], [25, 0x4692d2, 0xe2eaec, 0xc4dcea, 0xffecd6, 4.6, 2, .84], [60, 0x3a86ce, 0xd6e8f0, 0xbcd8ea, 0xfff4e6, 5, 2.1, .8],
    ],
  },
  high: ISLAND.high,
}
