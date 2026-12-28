// The light programs of the Playground.
import type { FlightPlan, Program, Show } from '@stage/core'
import { AMBER, BLUE, ICE, PINK, PROGRAMS, RED, TEAL, VIOLET, WARM, exp, floor, fract, hash, max, min, mix, set, wave } from '@stage/lights'
import type { Colour, Pixel } from '@stage/lights'

const NO_TENT = { tent: [0, 0, 0] as [number, number, number], proj: 0, speed: 0 }
/** The lights that were there last year, in last year's colours: red on the bougainvillea, blue in the window, warm walls, and the inflatable in amber with pink at the sides. */
function lastYear(p: Pixel, o: Colour, t: number) {
  switch (p.role) {
    case 'flowers': return set(o, RED, .95)
    case 'window': return set(o, BLUE, 1)
    case 'wash': case 'belfry': return set(o, WARM, .8)
    case 'inflatable': return mix(o, [1, .62, .3], [1, .22, .3], .5 + .5 * Math.sin(p.x * 2.4 + p.y * 1.1 + t * .12), .95)
    case 'spot': return set(o, [1, .95, .9], .7)
    case 'edge': return set(o, AMBER, .6)
    default: return set(o, ICE, .8)
  }
}
/** Distance from the middle of a parachute to its rim, 0 to 1, and which of the three it is. */
const CLOTH: Record<string, [number, Colour, Colour]> = { blue: [0, [.12, .35, 1], [.1, .8, 1]], green: [1, [.05, .9, .45], [.3, 1, .75]], olive: [2, [1, .72, .16], [1, .4, .1]] }
const add = (o: Colour, c: Colour, k: number) => { for (let i = 0; i < 3; i++) o[i] += c[i] * k }

const OWN: Record<string, Program> = {
  'Under the parachutes': { name: 'Under the parachutes', ...NO_TENT, f(p, t, o) { // every cloth in its own colour, breathing from the middle to the rim, one after the other
    lastYear(p, o, t); if (p.role === 'ring') return set(o, ICE, .35 + .3 * wave(t * .08)); if (p.role !== 'canopy') { for (let i = 0; i < 3; i++) o[i] *= .75; return }
    const [n, a, b] = CLOTH[p.data.canopy], breath = wave(t * .09 - p.u * .45 - n / 3); mix(o, a, b, p.u, .28 + .72 * breath * breath)
  } },
  'Like last year': { name: 'Like last year', ...NO_TENT, f(p, t, o) { lastYear(p, o, t); if (p.role === 'canopy') mix(o, [.25, .3, 1], [.8, .25, .9], wave(p.x * .08 + t * .04), .5); if (p.role === 'ring') set(o, ICE, .5) } },
  'From the DJ outwards': { name: 'From the DJ outwards', ...NO_TENT, f(p, t, o) { // rings of light start at the table and run through the inflatable, the ring, the parachutes and up the tower
    const beat = t * 1.9, at = beat - p.r * .34, n = floor(at), d = fract(at), c = [PINK, VIOLET, [.1, .5, 1], AMBER][((n % 4) + 4) % 4]; mix(o, [.12, .05, .5], [.4, .05, .4], wave(p.x * .07 + p.z * .05 + t * .05), .22); add(o, c, 1.05 * exp(-d * 3.4)); if (p.role === 'spot') set(o, [1, 1, 1], .35 + .65 * exp(-fract(beat) * 3))
  } },
  'Round the courtyard': { name: 'Round the courtyard', ...NO_TENT, f(p, t, o) { // one light travels along the strips, from cloth to cloth
    mix(o, [.06, .1, .55], [.02, .35, .5], wave(p.r * .05 + t * .04), .35); if (p.role === 'canopy') { const [n, , b] = CLOTH[p.data.canopy], way = fract(t * .07) * 3 - n, d = way - p.u; if (d > 0 && d < 1.4) add(o, b, min(1, exp(-d * 3.2) * 1.3)); return }
    if (p.role === 'flowers') set(o, PINK, .5); if (p.role === 'ring') { const d = fract(t * .21 - p.u); set(o, TEAL, .12 + 1.1 * exp(-d * 5)) } if (p.role === 'spot') set(o, ICE, .8)
  } },
  'Disco shark': { name: 'Disco shark', ...NO_TENT, f(p, t, o) { // nearly dark, so that the spots of the mirrors swim over the walls
    const swell = wave(t * .06 + p.x * .05); if (p.role === 'spot') return set(o, [1, .97, .92], 1); mix(o, [.02, .06, .5], [.02, .3, .55], swell, .16 + .1 * swell); if (p.role === 'canopy' && fract(hash(p.id) + t * .06) > .985) add(o, ICE, .6); if (p.role === 'edge') set(o, TEAL, .4)
  } },
}
/** The spots on the shark keep some white, so that it glitters in every program. */
const glitter = (program: Program): Program => program.plain || program.name === 'Lights off' ? program : { ...program, f(p: Pixel, t, o) { program.f(p, t, o); if (p.role === 'spot') { const k = max(o[0], o[1], o[2]); for (let i = 0; i < 3; i++) o[i] = o[i] * .5 + (.25 + .25 * k) } } }

// One whole day without a cut, from sunset to sunset: down from the terrace, under the parachutes, to the DJ and the shark, past the textiles and the fountain, round behind the table into the morning, and back over the roofs. Every program has its hour.
const flight = (): FlightPlan => ({
  pace: 1.05,
  way: [ // seconds, clock, camera, looking at, lens
    [0, 17.87, [6.6, 4.3, 12.2], [-.8, 2.7, -1.5], 48],
    [10, 18.5, [3.7, 3.2, 10.5], [-.7, 2.8, -1.5], 52],
    [19, 18.9, [1.2, 2.2, 7.4], [-.6, 3, -2], 60],
    [28, 19.6, [-.6, 1.9, 5.6], [0, 3.6, 0], 70], // under the parachutes
    [37, 20.5, [-1.3, 1.7, 3.6], [-1.8, 5, .8], 78],
    [46, 21.2, [.3, 1.7, 2.3], [-.1, 2.7, -1.8], 64], // the DJ and the shark
    [55, 21.8, [.5, 1.75, 1.3], [-.1, 2.9, -1.6], 62],
    [64, 22.5, [-2.6, 1.8, 2.4], [-3.7, 4.9, -3.2], 66], // the tower and its textiles
    [73, 23.3, [-5.2, 1.8, 4.5], [-1.5, 3.2, -1], 64], // from the fountain
    [82, 24.1, [-2.4, 2.1, 5.1], [0, 3.1, -1], 62],
    [91, 25, [1, 2.1, 5.3], [-.2, 2.8, -2], 60],
    [100, 26.1, [5.2, 2, 3.6], [0, 2.8, -1.4], 60], // on the other side of the basin
    [109, 27.5, [6, 1.8, -.6], [-1.5, 3.2, -2], 60],
    [118, 29.4, [5.3, 2, -3.6], [-2, 4.4, -3.4], 60],
    [127, 31, [3.8, 2.2, -4.7], [-.5, 2.5, 4], 64], // behind the DJ, as it gets light
    [138, 32.6, [5.6, 5.6, -5.6], [-1, 3.2, 2], 60],
    [150, 35, [7.6, 10.2, -1], [-1.2, 2.6, 1.5], 56], // over the roofs
    [162, 37.6, [8.8, 11, 6], [-1.5, 2, 0], 52],
    [174, 39.9, [7.6, 8, 11.2], [-1.2, 2.5, -1], 50],
    [190, 41.87, [6.6, 4.3, 12.2], [-.8, 2.7, -1.5], 48],
  ],
  cues: [ // from second, program, what goes with it
    [0, 'Golden hour'],
    [11, 'Like last year'],
    [24, 'Under the parachutes'],
    [42, 'Disco shark'],
    [56, 'Warm-up'],
    [66, 'Round the courtyard'],
    [76, 'From the DJ outwards', { smoke: true }],
    [86, 'Rainbow'],
    [95.6, 'Heartbeat'],
    [105.2, 'Full power'],
    [114.8, 'Deep night'],
    [124.4, 'First light'],
    [142, 'Lights off'],
    [157, 'Pixel test'],
    [172, 'Golden hour'],
  ],
})

const { 'Warm-up': warmUp, 'Golden hour': golden, Rainbow: rainbow, Heartbeat: heartbeat, 'Full power': full, 'Deep night': deep, 'First light': first, 'Pixel test': test, 'Lights off': off } = PROGRAMS
export const show: Show = { programs: [...Object.values(OWN), ...[warmUp, golden, rainbow, heartbeat, full, deep, first, test, off].map(glitter)], flight }
