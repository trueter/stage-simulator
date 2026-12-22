import { V } from './geometry.ts';
import { createKit } from './kit.ts';
import { patch } from './patch.ts';
import type { Sizes, Stage, StageDefinition } from './types.ts';

export const MAX_ZONES = 8;
export const defaults = (def: StageDefinition): Sizes => Object.fromEntries(def.sizes.map(s => [s[0], s[2]]));

/** Builds a stage. The page, the file exports, the checks and the bridge all start from the result. */
export function buildStage<P = any>(def: StageDefinition<P>, sizes: Sizes = defaults(def)): Stage<P> {
  if (def.zones.length > MAX_ZONES) throw new Error(`${def.id} has ${def.zones.length} light zones; ${MAX_ZONES} is the limit.`);
  const kit = createKit(), built = def.build(kit, sizes) ?? {}, { parts } = kit, density = def.pixelsPerMetre ?? 60;
  const universes = patch(parts.fixtures, typeof density === 'function' ? density(sizes) : density);
  return { def, sizes, ...parts, universes, zones: def.zones, focus: built.focus ?? V(0, 3, 0), shades: built.shades ?? [], plan: built.plan ?? {} };
}
