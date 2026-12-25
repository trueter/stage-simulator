// The people around the stage, for the app: where they can walk and stand, what they are made of, and their colours. How they move is in Source/StageApp/Crowd.h.
// app.ts writes it to Content/Data/crowd.json.
import { bodyShapes, BUSY, COATS, crowd, HAIRS, LEDS, PANTS, SKINS, TOPS } from '@stage/renderer/crowd';
import type { BufferGeometry } from 'three';
import { charactersData } from './characters.ts';
import { lightList } from '../../bridge/light-list.ts';
import { theFlight } from './flight.ts';

const KINDS = ['floor', 'far', 'chat'];

/** A crowd as on the page, before anybody has come. */
export async function thePeople() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), people = crowd((await theFlight()).low());
  people.stage(built, built.def.crowd!(built), () => {}); return people; // Unreal lights them by itself
}

export async function crowdData() {
  const { solid, spots, focus, most, seed } = (await thePeople()).map(), packed = (v: ArrayLike<number>) => Buffer.from(new Float32Array(v).buffer).toString('base64');
  const bits = new Uint8Array(Math.ceil(solid.length / 8)); solid.forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7); });
  return {
    solid: Buffer.from(bits).toString('base64'), focus, most, seed, busy: BUSY.flat(),
    spots: spots.flatMap(s => [s.x, s.z, KINDS.indexOf(s.kind), s.cx ?? 0, s.cz ?? 0]),
    skins: SKINS.flat(), hairs: HAIRS.flat(), tops: TOPS.flat(), trousers: PANTS.flat(), coats: COATS.flat(), leds: LEDS.flat(),
    characters: charactersData().map(({ shape, ...about }) => about),
    /** The body, then one for every number of CrowdWear, then one for each character. part: the bone, what it is made of, what is worn, and how far along it a pattern is. */
    shapes: [
      ...(bodyShapes() as [number, BufferGeometry][]).map(([, g]) => ({ at: g.attributes.position.array, facing: g.attributes.normal.array, part: g.attributes.part.array, corners: Array.from(g.index!.array) })),
      ...charactersData().map(c => c.shape),
    ].map(({ at, facing, part, corners }) => ({ at: packed(at), facing: packed(facing), part: packed(part), corners })),
  };
}
