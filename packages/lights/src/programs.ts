// Light programs that work on any stage. They choose colours by role, place and time; a role without a rule of its own gets the general colours.
import type { Program } from '@stage/core'
import { AMBER, GOLD, PINK, RED, ROSE, TEAL, VIOLET, WARM, exp, floor, fract, hash, hue, max, mix, sat, set, sin, wave } from './colour.ts'

// name, patterns, tent projection colours, projection strength, projection speed, pixel function(p, t, out)
const all = {
  'Warm-up': { name: 'Warm-up', sign: ['Wash', 'Fill up'], poles: 'Swirl', spirals: 'Wash', tent: [0xff9a4a, 0xd86a3a, 0xffc27a], proj: .35, speed: .15, f(p, t, o) { mix(o, AMBER, WARM, wave(t * .07 + p.y * .12), p.role === 'fill' || p.role === 'outline' ? 1 : .55 + .35 * wave(t * .12 - p.x * .05 + p.z * .04)) } },
  'Golden hour': { name: 'Golden hour', sign: ['Fill up', 'Fill up'], poles: 'Grow', spirals: 'Grow', tent: [0xff8a2a, 0xff4a5a, 0xffb84a], proj: .7, speed: .2, f(p, t, o) { const w = wave(p.y * .13 - t * .09 + p.x * .03); mix(o, GOLD, ROSE, w, .75 + .25 * wave(t * .2 + p.x * .1)); if (p.role === 'outline') set(o, TEAL, 1) } },
  Rainbow: { name: 'Rainbow', sign: ['Rainbow', 'Rainbow'], poles: 'Rainbow', spirals: 'Rainbow', tent: [0xff2a6a, 0x2a7aff, 0xffc21a], proj: .6, speed: .5, f(p, t, o) { hue(o, p.role === 'garland' ? p.s * .035 - t * .18 : p.x * .05 + p.y * .09 - t * .15, p.role === 'garland' ? 1 : .9) } },
  Heartbeat: { name: 'Heartbeat', beat: .5 / .85, pulses: true, sign: ['Pulse', 'Pulse'], spirals: 'Rings', tent: [0xc0102a, 0x4a0a3a, 0xff4a2a], proj: .8, speed: .3, f(p, t, o) { const b = t * .85, d = fract(b - p.r * .055), e = exp(-d * 3.2), e2 = .55 * exp(-fract(b - p.r * .055 - .2) * 5); mix(o, RED, PINK, wave(p.r * .1), .14 + max(e, e2)); if (p.role === 'fill') set(o, AMBER, .35 + .75 * max(exp(-fract(b) * 3), .5 * exp(-fract(b - .2) * 5))) } },
  'Full power': { name: 'Full power', sign: ['Steps', 'Chase'], poles: 'All different', spirals: 'All different', tent: [0xff1a8a, 0x1ac8ff, 0xffc81a], proj: 1.2, speed: .9, f(p, t, o) {
    const bar = floor(t * .5), h = hash(bar) , sweep = wave(p.x * .09 + p.z * .05 - t * .55), spark = hash(p.id * 1.7 + floor(t * 5)) > .985 ? .8 : 0
    if (p.role === 'garland') { const d = fract(p.s * .06 - t * .8); hue(o, h + p.r * .02, .3 + 1.1 * exp(-d * 3)) }
    else hue(o, h + .12 * sweep + (p.role === 'figure' ? .45 + p.nest * .06 : p.role === 'tree' ? .1 : p.role === 'cloud' ? .55 : 0), .4 + .75 * sweep ** 2)
    for (let i = 0; i < 3; i++) o[i] += spark } },
  'Deep night': { name: 'Deep night', sign: ['Two colours', 'Chase'], poles: 'Chase', spirals: 'Swirl', tent: [0x123a8a, 0x2a1470, 0x0a6a7a], proj: .8, speed: .08, f(p, t, o) { const w = wave(p.x * .05 + p.z * .06 + t * .035) * wave(p.y * .11 - t * .05 + .3); mix(o, [.1, .12, .8], TEAL, w, .42 + .55 * w); if (p.role === 'fill') mix(o, VIOLET, AMBER, .5, .7); const tw = hash(p.id) > .93 ? max(0, sin(t * .8 + p.id)) ** 8 : 0; for (let i = 0; i < 3; i++) o[i] += tw * .8 } },
  'First light': { name: 'First light', sign: ['Fill up', 'Wash'], poles: 'Unwind', spirals: 'Unwind', tent: [0xff8a7a, 0x7a5ac0, 0xffc89a], proj: .5, speed: .12, f(p, t, o) { const w = sat(.5 + .5 * sin(t * .22 - (p.z + 6) * .22)); mix(o, [.42, .22, .95], [1, .5, .38], w, .4 + .5 * w); if (p.role === 'fill') set(o, GOLD, .9) } },
  'Pixel test': { name: 'Pixel test', plain: true, tent: [0x222222, 0x222222, 0x222222], proj: .1, speed: 0, f(p, t, o) { const k = (p.id + floor(t * 2)) % 3; o[0] = k === 0 ? 1 : .04; o[1] = k === 1 ? 1 : .04; o[2] = k === 2 ? 1 : .04 } },
  'Lights off': { name: 'Lights off', tent: [0, 0, 0], proj: 0, speed: 0, f(p, t, o) { o[0] = o[1] = o[2] = 0 } },
} satisfies Record<string, Program>
export const PROGRAMS: Record<keyof typeof all, Program> = all

/** The programs in a good order for an evening, for a stage without a show of its own. */
export const EVENING: Program[] = Object.values(PROGRAMS)
