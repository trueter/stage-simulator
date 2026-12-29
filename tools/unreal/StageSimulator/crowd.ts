// The people around the stage, for the app: where they can walk and stand, what they are made of, and their colours. How they move is in Source/StageSimulator/Crowd.h.
// app.ts writes it to Content/Data/crowd.json.
import { bodyShapes, BUSY, COATS, crowd, HAIRS, LEDS, PANTS, SKINS, TOPS } from '@stage/renderer/crowd'
import type { BufferGeometry } from 'three'
import { lightList } from '../../bridge/light-list.ts'
import { theFlight } from './flight.ts'
import { HOME } from './places.ts'
import type { Where } from './places.ts'

const KINDS = ['floor', 'far', 'chat']

/** A crowd as on the page, before anybody has come. */
export async function thePeople(where: Where = HOME) {
  const { built } = await lightList(where.event, where.stage), people = crowd((await theFlight(where)).low())
  people.stage(built, built.def.crowd!(built), () => {}); return people // Unreal lights them by itself
}

export async function crowdData(where: Where = HOME) {
  const { solid, spots, focus, most, seed, stars, starsWear, show } = (await thePeople(where)).map(), packed = (v: ArrayLike<number>) => Buffer.from(new Float32Array(v).buffer).toString('base64')
  const bits = new Uint8Array(Math.ceil(solid.length / 8)); solid.forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7) })
  return {
    solid: Buffer.from(bits).toString('base64'), focus, most, seed, busy: BUSY.flat(),
    spots: spots.flatMap(s => [s.x, s.z, KINDS.indexOf(s.kind), s.cx ?? 0, s.cz ?? 0]),
    skins: SKINS.flat(), hairs: HAIRS.flat(), tops: TOPS.flat(), trousers: PANTS.flat(), coats: COATS.flat(), leds: LEDS.flat(),
    /** The dancers of a theme: skin, hair, cloth and LEDs of each, the numbers of what they wear, and their dances in the order of CrowdMoves. */
    stars, starsWear, show,
    /** The body, then one for every number of CrowdWear. part: the bone, what it is made of, what is worn, and how far along it a pattern is. */
    shapes: (bodyShapes() as [number, BufferGeometry][]).map(([, g]) => ({ at: packed(g.attributes.position.array), facing: packed(g.attributes.normal.array), part: packed(g.attributes.part.array), corners: Array.from(g.index!.array) })),
  }
}
