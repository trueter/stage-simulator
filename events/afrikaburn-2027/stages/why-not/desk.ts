// What every pad and fader of the Akai APC mini mk2 does. The virtual Akai (pnpm akai) plays the stage by this list, and MadMapper has to be set up to match it.
// It is a proposal of 29 December 2026, to be tried. Pads count from 0 at the bottom left to 63 at the top right, eight in a row. Faders are 48 to 56, the last one is the master.
import type { Desk, DeskKey } from '@stage/core'

/** Pads from this one to the right. Not with Object.fromEntries: the app carries this file along, and its script engine on Windows does not know that yet. */
const row = (first: number, keys: DeskKey[]) => { const out: Record<number, DeskKey> = {}; keys.forEach((k, i) => { out[first + i] = k }); return out }
const looks = (level: number, many: number) => Array.from({ length: many }, (_, look): DeskKey => ({ does: 'look', level, look }))

export const desk: Desk = {
  keys: {
    0: { does: 'blackout' }, // in the corner, where a finger finds it in the dark
    ...row(1, [0, 1, 2, 3].map(accent => ({ does: 'accent', accent }))),
    7: { does: 'safe' },
    // One row for each level, the strongest at the top
    ...row(8, [...looks(0, 2), { does: 'moment', moment: 0 }, { does: 'moment', moment: 1 }]),
    ...row(16, looks(1, 4)), ...row(24, looks(2, 4)), ...row(32, looks(3, 3)),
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
    55: { name: 'Accents', does: 'accents' },
    56: { name: 'Master', does: 'master' },
  },
}
