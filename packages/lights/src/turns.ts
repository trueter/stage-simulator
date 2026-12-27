// Light programs that play one after the other by themselves. The page and the Unreal app both use this.
import type { Program } from '@stage/core'

/** What the choice is called, before the names of the programs. */
export const ALL_IN_TURN = 'All in turn'
/** Seconds that each of them plays. */
export const TURN = 24
const NOT_A_SHOW = new Set(['Pixel test', 'Lights off']) // these only play when somebody picks them, or in the demo flight

/** The numbers of the programs that take part. */
export const inTurn = (programs: readonly Program[]) => programs.map((_, i) => i).filter(i => !NOT_A_SHOW.has(programs[i].name))
/** Which program it is after so many seconds. */
export const turnAt = (order: readonly number[], seconds: number) => order[Math.floor(seconds / TURN) % order.length]
