// What the light programs project on the tent: three colours that flow into each other.
import type { Program, Theme } from '@stage/core'

/** colours: red, green and blue of all three as light, not as on a screen. speed: how fast they flow, 1 being fast. */
export interface TentVideo { colours: number[]; strength: number; speed: number }

/** A value of a screen or a pixel, 0 to 1, as light. */
export const asLight = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
const coloursOf = (p: Program, t: number, paint?: Theme['paint']) => ([] as number[]).concat(...[0, 1, 2].map(i => {
  const o = p.tentAt ? p.tentAt(t, i).slice() : [16, 8, 0].map(by => (p.tent[i] >> by & 255) / 255); if (paint && !p.plain) paint(o)
  return o.map(p.tentAt ? v => v ** 1.6 : asLight)
})) // not flatMap, which Windows' JavaScript engine does not know, see demos.ts of the Unreal app

/** Fades from program a to b by m, as run() does. t: seconds. paint: the colours of a theme. */
export function tentVideo(a: Program, b: Program, m: number, t: number, paint?: Theme['paint']): TentVideo {
  const to = coloursOf(b, t, paint); return { colours: coloursOf(a, t, paint).map((v, i) => v + (to[i] - v) * m), strength: a.proj + (b.proj - a.proj) * m, speed: b.speed }
}

/** dusk: how much night there has to be before it shows, as the sun is stronger than any projector. most: how bright it is then. pace: how far the colours flow in a second at speed 1. under: how much of it the rest of the tent gets. */
export const TENT = { dusk: .15, most: .5, pace: 4, under: .48 }
/** How bright the video is for a program that gives it 1. night: 0 by day, 1 at night. */
export const tentStrength = (night: number) => Math.max(0, (night - TENT.dusk) / (1 - TENT.dusk)) * TENT.most
/** What the slider for its brightness allows. */
export const TENT_RANGE = { min: 0, max: 1.5, step: .05 }
