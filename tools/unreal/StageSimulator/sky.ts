// The sky for the app: sun, moon, stars, mountains and daylight, worked out once with the code of the stage page. app.ts writes it to Content/Data/sky.json.
import { createSky, daylight, frame, GALAXY, OPENS, starList } from '@stage/core'
import type { Sky } from '@stage/core'
import { galaxyTexture, noiseTexture } from '@stage/renderer/textures'
import { findStage } from '@tools/events'
import { HOME } from './places.ts'
import type { Where } from './places.ts'

/** One row for every minute of the day. */
const ROWS = 1440
/** Degrees between two points of a mountain's outline. */
const STEP = .16
/** The page puts the ranges on rings of these sizes, in metres, one behind the other. */
const RING = 345, BEHIND = 3
/** The sky of the stars is a square of CELLS x CELLS cells, folded round like an octahedron. */
export const CELLS = 96
/** A star is listed in every cell that comes this close to it, in radians: no star looks wider than that. */
const REACH = .008

/** What a row says, in the order of FStageHour in Source/StageSimulator/StageSky.h. Directions as on the page: x to the audience's right, y up, z towards the audience. */
export const HOUR = {
  SunDir: 3, MoonDir: 3, KeyDir: 3, KeyColour: 3, KeyStrength: 1, Above: 3, Below: 3, Ambient: 1, Fog: 3, Zenith: 3, Near: 3, Far: 3, Sun: 3, SunStrength: 1, Exposure: 1, Night: 1, Clear: 1, Milky: 1, Stars: 1, TurnX: 3, TurnY: 3, TurnZ: 3,
}
function row(sky: Sky, hour: number): Record<keyof typeof HOUR, number | number[]> {
  const d = daylight(sky, hour), [TurnX, TurnY, TurnZ] = sky.skyTurn(d.hour)
  return { SunDir: d.sunDir, MoonDir: d.moonDir, KeyDir: d.key.dir, KeyColour: d.key.colour, KeyStrength: d.key.strength, Above: d.above, Below: d.below, Ambient: d.ambient, Fog: d.fog, Zenith: d.zenith, Near: d.near, Far: d.far, Sun: d.sun, SunStrength: d.sunI, Exposure: d.exposure, Night: d.night, Clear: d.clear, Milky: d.milky, Stars: d.stars, TurnX, TurnY, TurnZ }
}

/** The place of a direction on the folded square, 0 to 1. As SkyFold in Shaders/Sky.ush. */
function fold([x, y, z]: number[]) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z), sign = (v: number) => v < 0 ? -1 : 1, a = x / l, b = y / l, [p, q] = z < 0 ? [(1 - Math.abs(b)) * sign(a), (1 - Math.abs(a)) * sign(b)] : [a, b]
  return [p * .5 + .5, q * .5 + .5]
}
const cellOf = (d: number[]) => { const [u, v] = fold(d).map(k => Math.min(CELLS - 1, Math.floor(k * CELLS))); return v * CELLS + u }

/** For every cell where its list begins, then where the last one ends, then all lists with the numbers of the stars. */
export function starCells(stars: number[][]) {
  const cells: Set<number>[] = Array.from({ length: CELLS * CELLS }, () => new Set())
  stars.forEach((s, n) => {
    const side = Math.abs(s[2]) < .9 ? [-s[1], s[0], 0] : [0, -s[2], s[1]], l = Math.hypot(...side), a = side.map(v => v / l), b = [s[1] * a[2] - s[2] * a[1], s[2] * a[0] - s[0] * a[2], s[0] * a[1] - s[1] * a[0]]
    cells[cellOf(s)].add(n); for (let k = 0; k < 32; k++) { const x = Math.cos(k * Math.PI / 16) * REACH, y = Math.sin(k * Math.PI / 16) * REACH; cells[cellOf(s.map((v, i) => v + a[i] * x + b[i] * y))].add(n) }
  })
  let at = cells.length + 1; return [...cells.map(c => { const from = at; at += c.size; return from }), at, ...cells.flatMap(c => [...c])]
}

const packed = (v: number[] | Float32Array | Uint32Array) => { const a = Array.isArray(v) ? new Float32Array(v) : v; return Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64') }

/** The light of every minute of the day, and the mountains. */
function skyOf(sky: Sky) {
  const names = Object.keys(HOUR) as (keyof typeof HOUR)[]
  const hours: number[] = []; for (let i = 0; i < ROWS; i++) { const r = row(sky, i / ROWS * 24); for (const n of names) { const v = [r[n]].flat(); if (v.length !== HOUR[n] || !v.every(Number.isFinite)) throw new Error(`${n} at minute ${i}: ${v}`); hours.push(...v) } }
  // Mountains, from far to near: from which compass direction, points per degree, how many, the first; then haze, distance
  const ranges: number[] = [], outline: number[] = []; let highest = 0
  sky.ranges.forEach(({ haze, from, to, at }, k) => {
    const n = Math.ceil((to - from) / STEP), away = RING - BEHIND * k; ranges.push(from, n / (to - from), n, outline.length, haze, away, 0, 0)
    for (let i = 0; i <= n; i++) { const h = Math.max(0, at(from + (to - from) * i / n)); highest = Math.max(highest, h); outline.push(h) }
  })
  return { wide: hours.length / ROWS, hours: packed(hours), ranges: packed(ranges), outline: packed(outline), highest, green: sky.green, snow: sky.snow }
}

/** places: the skies of the themes that stand somewhere else, by the name of the theme. */
export async function skyData(where: Where = HOME) {
  const { event, placement } = await findStage(where.event, where.stage), sky = createSky(event.site, placement.heading), { toStage } = frame(placement.heading)
  const places = (placement.stage.show?.themes ?? []).flatMap(({ name, place }) => place ? [{ theme: name, ...skyOf(createSky({ ...event.site, skyline: undefined, ...place.site }, placement.heading)) }] : [])
  const parts: [number, string][] = []; for (let i = 0; i < ROWS; i++) { const h = i / ROWS * 24, name = sky.partOfDay(h); if (parts.at(-1)?.[1] !== name) parts.push([h, name]) }

  // Stars: direction and width in pixels of the page, then colour
  const stars = starList().flatMap(({ size, at, colour }) => Array.from({ length: at.length / 3 }, (_, i) => [...at.slice(i * 3, i * 3 + 3), size, ...colour.slice(i * 3, i * 3 + 3), 0]))
  return {
    opens: event.site.opens ?? OPENS, rows: ROWS, ...skyOf(sky), places, parts, moments: sky.moments, galaxy: GALAXY.flat(), compass: [...toStage(1, 0), ...toStage(0, 1)], // north, then east, on x and z
    stars: packed(stars.flat()), cells: CELLS, starCells: packed(new Uint32Array(starCells(stars)))
  }
}
export type SkyData = Awaited<ReturnType<typeof skyData>>

/** The noise that clouds and rock are made of, in grey, and the Milky Way, as the page paints them. Bytes from the top left. */
export function skyPictures() {
  const noise = noiseTexture().image as { data: Uint8Array; width: number; height: number }, milky = galaxyTexture().image as typeof noise, some = (d: Uint8Array, keep: number) => d.filter((_, i) => i % 4 < keep)
  return { Noise: { wide: noise.width, high: noise.height, channels: 1 as const, pixels: some(noise.data, 1) }, Galaxy: { wide: milky.width, high: milky.height, channels: 3 as const, pixels: some(milky.data, 3) } }
}
