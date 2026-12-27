import type { Stage } from './types.ts'

/** The parts of a stage that can be hidden, by the groups of its definition. Without any, all are in one group without a name. */
export function partGroups({ def, meshes, fixtures }: Pick<Stage, 'def' | 'meshes' | 'fixtures'>): { name: string; parts: string[] }[] {
  const there = new Set([...(def.crowd ? ['Crowd'] : []), ...meshes.map(m => m.group), ...fixtures.map(f => f.group)])
  const groups = Object.entries(def.partGroups ?? {}).map(([name, parts]) => ({ name, parts: parts.filter(p => there.delete(p)) }))
  return [...groups, { name: def.partGroups ? 'Other' : '', parts: [...there] }].filter(g => g.parts.length)
}
