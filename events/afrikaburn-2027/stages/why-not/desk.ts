// What every pad and fader of the Akai APC mini mk2 does. The virtual Akai (pnpm akai) plays the stage by this list, and MadMapper has to be set up to match it.
// Torsten approved this layout on 31 December 2026, and nobody has played it with music yet. The rows are those of MadMapper's own module for the Akai: scenes at the top, then one line of cues after the other. Pads count from 0 at the bottom left to 63 at the top right, eight in a row. Faders are 48 to 56, the last one is the master.
import type { Desk, DeskKey } from '@stage/core'

/** Pads from this one to the right. Not with Object.fromEntries: the app carries this file along, and its script engine on Windows does not know that yet. */
const row = (first: number, keys: DeskKey[]) => { const out: Record<number, DeskKey> = {}; keys.forEach((k, i) => { out[first + i] = k }); return out }
const looks = (level: number, many: number) => Array.from({ length: many }, (_, look): DeskKey => ({ does: 'look', level, look }))
/** Colours to play in, or the calm ones of the same mood for breaks. */
const colours = (mood: number, of: 'rest' | 'play', lamp: number): DeskKey => ({ does: 'colours', mood, of, lamp })

export const desk: Desk = {
  keys: {
    0: { does: 'blackout' }, // in the corner, where a finger finds it in the dark
    // 1 to 3 stay empty, so that nobody hits something else beside the blackout
    ...row(4, [0, 1, 2, 3].map(accent => ({ does: 'accent', accent }))),
    10: { does: 'last' }, // alone: whoever hits it by mistake fires a drop
    // the others from 8 to 15 are free, for the laser once we know which one it is
    ...row(16, [colours(0, 'play', 9), colours(1, 'play', 37), colours(2, 'play', 49), colours(3, 'play', 109), colours(0, 'rest', 80), colours(1, 'rest', 41), colours(2, 'rest', 69), colours(3, 'rest', 68)]),
    // One row for each level, the strongest at the top
    ...row(24, [...looks(0, 2), { does: 'moment', moment: 0 }, { does: 'moment', moment: 0, look: 1 }, { does: 'moment', moment: 1 }]),
    ...row(32, looks(1, 5)), ...row(40, looks(2, 5)), ...row(48, looks(3, 3)),
    56: { does: 'start' }, 63: { does: 'safe' }, // the other corner to find in the dark
    112: { does: 'tap' }, // the top one of the small buttons at the right
  },
  faders: {
    48: { name: 'Main pyramid', does: 'lights', groups: ['Main pyramid'] },
    49: { name: 'Star', does: 'lights', groups: ['Star garland'] },
    50: { name: 'Flowers', does: 'lights', groups: ['Flowers', 'Umbrellas'] },
    51: { name: 'Containers', does: 'lights', groups: ['Container left', 'Container right', 'Container lights'] },
    52: { name: 'Trees', does: 'lights', groups: ['Trees', 'Uplights'] },
    53: { name: 'Front, clouds', does: 'lights', groups: ['Front stage', 'Clouds', 'Stars'], roles: ['neon'] },
    54: { name: 'Sign', does: 'lights', groups: ['Why Not sign'] },
    55: { name: 'Movement', does: 'movement' },
    56: { name: 'Master', does: 'master' },
  },
}
