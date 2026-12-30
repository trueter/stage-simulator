// The plain round the stage for the app: its streets as two pictures, and its dry grass. app.ts writes them to Saved/Sky and Content/Data/plain.json.
import { growthOf, awayFrom, GRASS, grass, GRASS_WIDE, STREET_EDGE, STREET_LEAST, STREET_NEAR, STREET_RIDGE, STREET_WIDE, STREET_WIDER, STREET_WORN, streetPoints, streetsOf } from '@stage/core'
import type { Streets } from '@stage/core'
import { lightPoints, pixelMap } from '@stage/lights'
import { hazeLights } from '@stage/renderer/haze'
import { themes } from '../../../events/afrikaburn-2027/stages/why-not/themes.ts'
import { lightList } from '../../bridge/light-list.ts'
import { findStage } from '@tools/events'
import { HOME } from './places.ts'
import type { Where } from './places.ts'

/** Paints the streets as packages/renderer/src/roads.ts does it in a browser. Red: how much of a spot is street. Green, only in the sharp picture: how worn it is. */
function paint({ lines, middle }: Streets, wide: boolean) {
  const { size, pixels } = wide ? STREET_WIDE : STREET_NEAR, k = pixels / size, [cx, cz] = wide ? middle : [0, 0], red = new Float32Array(pixels * pixels), green = new Float32Array(pixels * pixels)
  // How far the pixels beside each street are from its middle, in pixels
  const beside = lines.map(({ width, curves }) => {
    const reach = Math.max(STREET_LEAST, width * STREET_EDGE[0][0] * k * (wide ? STREET_WIDER : 1)) / 2 + 1, away = new Map<number, number>()
    for (const piece of streetPoints(curves)) {
      const [ax, ay, bx, by] = piece.map((v, i) => (v - [cx, cz][i % 2]) * k + pixels / 2), x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach)), x1 = Math.min(pixels - 1, Math.ceil(Math.max(ax, bx) + reach)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach)), y1 = Math.min(pixels - 1, Math.ceil(Math.max(ay, by) + reach))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = awayFrom([ax, ay, bx, by], x + .5, y + .5), i = y * pixels + x; if (d < reach && d < (away.get(i) ?? Infinity)) away.set(i, d) }
    }
    return { width: width * k, away }
  })
  const pass = (width: (pixels: number) => number, put: (i: number, covered: number) => void) => { for (const s of beside) { const half = width(s.width) / 2; for (const [i, d] of s.away) { const covered = Math.min(1, half - d + .5); if (covered > 0) put(i, covered) } } }
  for (const [f, much] of STREET_EDGE) pass(w => Math.max(STREET_LEAST, w * f * (wide ? STREET_WIDER : 1)), (i, c) => { red[i] += (Math.max(red[i], much) - red[i]) * c })
  if (!wide) { pass(w => w * STREET_WORN, (i, c) => { green[i] = Math.min(255, green[i] + 255 * c) }); pass(w => w * STREET_RIDGE, (i, c) => { green[i] *= 1 - c }) }
  const out = new Uint8Array(pixels * pixels * (wide ? 1 : 3)); for (let i = 0; i < red.length; i++) if (wide) out[i] = Math.round(red[i]); else { out[i * 3] = Math.round(red[i]); out[i * 3 + 1] = Math.round(green[i]) }
  return { wide: pixels, high: pixels, channels: wide ? 1 as const : 3 as const, pixels: out }
}

/** What grows on the island of a theme, and the podiums of its dancers, by the name of the theme. at: metres as on the page, three corners for each triangle. paint: colour, and how far a corner goes with the wind. */
export function growthData() {
  const packed = (v: number[]) => Buffer.from(new Float32Array(v).buffer).toString('base64')
  return Object.fromEntries(themes.flatMap(t => { const { at, facing, colour, sway } = growthOf(t); return sway.length ? [[t.name, { at: packed(at), facing: packed(facing), paint: packed(sway.flatMap((s, i) => [...colour.slice(i * 3, i * 3 + 3), s])) }]] : [] }))
}

/** The carpets of the themes. list: which picture the meshes get with a theme. pictures: the first row is the front of a carpet, because glTF counts from there. */
export async function textilesData() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), pictures: Record<string, { wide: number; high: number; channels: 3; pixels: Uint8Array }> = {}, list: { theme: string; picture: string; meshes: string[] }[] = []
  for (const { name, textiles = {} } of themes) for (const [material, carpet] of Object.entries(textiles)) {
    const { wide, high } = carpet, from = carpet.pixels(), pixels = new Uint8Array(from.length), row = wide * 3, picture = `Textile_${name.replace(/\W+/g, '')}_${material}`; for (let y = 0; y < high; y++) pixels.set(from.subarray(y * row, (y + 1) * row), (high - 1 - y) * row)
    pictures[picture] = { wide, high, channels: 3, pixels }; list.push({ theme: name, picture, meshes: [...new Set(built.meshes.filter(m => !m.exportOnly && (m.draw?.material ?? m.mat) === material).map(m => m.name))] })
  }
  return { pictures, list }
}

/** What stands for the streets at a stage without any: nothing, but in the same form, so that the same material works. */
export const NO_STREETS = { NoStreetsNear: { wide: 16, high: 16, channels: 3 as const, pixels: new Uint8Array(16 * 16 * 3) }, NoStreetsWide: { wide: 16, high: 16, channels: 1 as const, pixels: new Uint8Array(16 * 16) } }

export async function plainData(where: Where = HOME) {
  const { built } = await lightList(where.event, where.stage)
  const { event, placement } = await findStage(where.event, where.stage), streets = streetsOf(event.site, placement)
  const { at, facing, shade, tufts } = event.site.grass ? grass(streets) : { at: [], facing: [], shade: [], tufts: [] }, short = (v: number[]) => v.map(n => +n.toFixed(4))
  return {
    pictures: streets ? { StreetsNear: paint(streets, false), StreetsWide: paint(streets, true) } : {} as Record<string, never>,
    /** near and wide: how many metres a picture shows. middle: of the wide one, x and z. */
    streets: { near: STREET_NEAR.size, wide: STREET_WIDE.size, middle: streets?.middle ?? [0, 0] },
    /** Whose light the sea mirrors: zone, x, y and z, and how much of the zone it is. */
    lamps: hazeLights(lightPoints(pixelMap(built), built), built.zones).flatMap(l => short([l.zone, l.x, l.y, l.z, l.w])),
    /** One tuft: corners, the direction they face and their shade. Then where every tuft stands: x, z, how far it is turned, its width and its height. */
    grass: { colour: GRASS, at: short(at), facing: short(facing), shade: short(shade), tufts: tufts.flatMap(([x, z, turn, size]) => short([x, z, turn, size * GRASS_WIDE, size])) },
  }
}
