// What glitters on the stage without an address of its own: mirror balls, their spots of light, and candles.
// app.ts writes it to Content/Data/sparkle.json, and the shader code of the stage's look for Scripts/ground.py.
import * as T from 'three'
import { channelMap, lightPoints, pixelMap } from '@stage/lights'
import type { Stage } from '@stage/core'
import { lightList } from '../../bridge/light-list.ts'
import { FLAME } from '@stage/renderer/candles'
import { look } from '../../../events/afrikaburn-2027/stages/why-not/look.ts'
import { HOME } from './places.ts'
import type { Where } from './places.ts'
import { unrealCode } from './shader-code.ts'

export const ZONES = 8

/** Which channels light which zone, in runs of pixels with the same share: [first channel, pixels, zone, share]. */
export function zoneRuns(built: Stage) {
  const px = pixelMap(built), { at, size } = channelMap(built, px), runs: [number, number, number, number][] = []; lightPoints(px, built) // that gives every pixel its share
  for (const p of px) {
    const from = at[p.id], share = +(p.weight ?? 0).toPrecision(5), last = runs.at(-1); if (from < 0 || !share) continue
    if (last && last[0] + last[1] * 3 === from && last[2] === p.z8 && last[3] === share) last[1]++; else runs.push([from, 1, p.z8, share])
  }
  return { runs, size }
}

export async function sparkleData(where: Where = HOME) {
  const { built } = await lightList(where.event, where.stage), round = (v: number) => +v.toFixed(4), place = (p: { x: number; y: number; z: number }) => [p.x, p.y, p.z].map(round), marked = built.balls.filter(b => b.spots)
  const share = (what: 'mirror' | 'ambient') => Array.from({ length: ZONES }, (_, i) => built.zones[i]?.[what] ?? 0)
  const strings = built.meshes.filter(m => m.name.startsWith('disco_ball_') && m.name.endsWith('_string')).map(m => { m.geo.computeBoundingBox(); const { min, max } = m.geo.boundingBox!; return { from: place({ x: (min.x + max.x) / 2, y: min.y, z: (min.z + max.z) / 2 }), to: place({ x: (min.x + max.x) / 2, y: max.y, z: (min.z + max.z) / 2 }), thick: round(max.x - min.x) } })
  return {
    zones: zoneRuns(built).runs.flat(), throws: share('mirror').map(v => built.balls.length ? v : 0), fills: share('ambient'),
    balls: built.balls.map(b => ({ at: place(b.c), radius: b.r })), spotsFrom: (marked.length ? marked : built.balls).slice(0, 2).map(b => built.balls.indexOf(b)), strings, candles: built.lamps.map(place), flame: FLAME, string: new T.Color(built.def.paint?.rope ?? 0x808080).toArray().map(v => +v.toFixed(5)),
  }
}

/** The reflections in the mirror balls, as Shaders/Mirror.ush wants them, with names that nobody else has. */
export const mirrorCode = () => unrealCode(look.mirrors!).replaceAll('BACK(', 'MIRROR_BACK(')
