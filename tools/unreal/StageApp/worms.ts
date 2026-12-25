// The sandworms of "Play Dune" for the app: their shapes, the heaps and clouds of sand, and where they leap. How they move is in Source/StageApp/Worms.h.
// app.ts writes it to Content/Data/worms.json.
import * as T from 'three';
import { CROWD, VIEW } from '../../../events/afrikaburn-2027/extras/dune.ts';
import { MOON, sandworms } from '../../../events/afrikaburn-2027/extras/worms.ts';
import { lightList } from '../../bridge/light-list.ts';

/** The worms as on the page, beside the stage. */
export async function theWorms() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), worms = sandworms(new T.Scene(), { value: new T.Texture() });
  worms.stage(built, new T.MeshBasicMaterial()); return worms;
}

const packed = (v: ArrayLike<number>) => Buffer.from(new Float32Array(v).buffer).toString('base64'), order = (g: T.BufferGeometry) => Array.from(g.index!.array);

export async function wormsData() {
  const { near, far, edge } = await theWorms(), kinds = [near, far[0]];
  return {
    edge: edge(), crowd: [CROWD.x, CROWD.z], view: [...VIEW.at, ...VIEW.look, VIEW.fov], moon: MOON.toArray(),
    far: far.flatMap(m => [m.a.x, m.a.z, m.b.x, m.b.z, m.R, m.high, m.long, m.air, m.every, m.lead]),
    /** The one beside the stage, then one of those far out: the corners of a worm, and four numbers from 0 to 1 for each cloud of sand, where it comes out and where it lands. */
    kinds: kinds.map(m => ({ corners: packed(m.body.geometry.attributes.q.array), order: order(m.body.geometry), puffs: packed(m.puff.geometry.attributes.seed.array), clods: packed(m.blast.geometry.attributes.seed.array) })),
    /** Heaped sand, two metres wide and one high: a ring and a ridge beside the stage, and a ring far out. */
    heaps: [near.mounds[0], near.mounds[2], far[0].mounds[0]].map(({ geometry: g }) => ({ at: packed(g.attributes.position.array), facing: packed(g.attributes.normal.array), order: order(g) })),
  };
}
