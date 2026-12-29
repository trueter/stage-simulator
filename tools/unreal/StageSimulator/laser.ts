// What the app needs to know for the laser: where it stands, what stops its beams, and what the page offers to choose.
// app.ts writes it to Content/Data/laser.json.
import * as T from 'three'
import { LASER_COLORS, LASER_PATTERNS, LASER_RANGES } from '@stage/lights'
import type { Stage } from '@stage/core'
import { GRID, isSheet, laserDefaults, laserRoom, turnOf } from '@stage/renderer/laser-beams'
import { lightList } from '../../bridge/light-list.ts'

/** Everything that a beam can hit, in plain numbers. The heights of the roof as 32-bit numbers in a line of text. */
export function roomData(built: Stage) {
  const room = laserRoom(built)!, { box } = room, column = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14] // of a matrix with four rows, without the last one
  return {
    from: room.from.toArray(), blocks: room.blocks.map(b => { const back = b.m.clone().invert().elements; return [...column.map(i => back[i]), b.x0, b.x1, b.y0, b.y1, b.z0, b.z1] }),
    grid: box ? GRID : 0, roof: box ? [box.min.x, box.min.z, box.max.x, box.max.z] : [0, 0, 1, 1], heights: Buffer.from(room.heights.buffer).toString('base64'),
  }
}

/** A colour of the page as light, which is what the app wants. Nothing means the rainbow. */
export const lightOf = (web: string) => web === 'rainbow' ? [] : new T.Color(web).toArray().map(v => +v.toFixed(5))

export async function laserData() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), { on, auto, color, ...opens } = laserDefaults(), turn = (pattern: string) => turnOf({ ...laserDefaults(), pattern })
  return {
    ...roomData(built), parts: built.blocks.map(b => b.group ?? ''), patterns: LASER_PATTERNS.map(name => ({ name, sheet: isSheet(name), turn: turn(name) })), ranges: LASER_RANGES, opens: { ...opens, on, turn: turn(opens.pattern), color: LASER_COLORS.findIndex(([c]) => c === color) },
    colors: LASER_COLORS.map(([web, name]) => ({ name, web, light: lightOf(web) })),
  }
}
