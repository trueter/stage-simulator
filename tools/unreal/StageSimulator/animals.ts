// The animals for the app: app.ts writes this to Content/Data/animals.json. How they look is in animal-shapes.ts, which the page uses too, and how they move in Source/StageSimulator/Animals.h.
import { ANIMALS, covered, DANCES, EACH, joined, painted, STEPS, wornBy } from '../../../events/afrikaburn-2027/extras/animal-shapes.ts'
import { lightList } from '../../bridge/light-list.ts'
import { crowdData } from './crowd.ts'

/** kinds: one theme after the other, each of them has as many. worn: for every theme of looks.json, whose animals it has. */
export async function animalsData() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), { spots, focus } = await crowdData(), bits = new Uint8Array(420 * 420 / 8); covered(built.meshes).forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7) })
  return {
    covered: Buffer.from(bits).toString('base64'), focus, spots: spots.flatMap((v, i) => i % 5 < 2 ? [v] : []),
    each: EACH, worn: (built.def.show!.themes ?? []).map(t => wornBy(t.name)), kinds: ANIMALS.map(({ name, size, step, dances, speed, coats, parts }) => {
      const { at, facing, part, corners } = joined(parts), packed = (v: number[]) => Buffer.from(new Float32Array(v).buffer).toString('base64')
      return { name, size, step: STEPS[step], dances: dances.map(d => DANCES[d]), speed, coats: coats.map(painted), at: packed(at), facing: packed(facing), part: packed(part), corners }
    }),
  }
}
