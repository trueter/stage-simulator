// What Why Not adds to the general light programs, the order of all programs on the page, and the demo flight.
import type { Cue, Feel, FlightPlan, LiveLook, LiveMood, LivePlan, Opening, Program, Show, Sky } from '@stage/core'
import { AMBER, BLUE, GOLD, ICE, PINK, ROSE, TEAL, VIOLET, WARM, abs, comet, drift, drift3, exp, floor, fract, hash, mix, set, sin, smooth, wave, PROGRAMS } from '@stage/lights'

// name, patterns for the sign and the flowers, tent projection colours, projection strength, projection speed, pixel function(p, t, out)
const OWN: Record<string, Program> = {
  'Like the picture': { name: 'Like the picture', sign: ['Chase', 'Chase'], spirals: 'Bloom', tent: [0xff6a1e, 0x8a2a9a, 0xe8306a], proj: 1, speed: .25, f(p, t, o) { set(o, p.base, .86 + .14 * sin(t * .9 + p.x + p.y * 2))
    if (p.data.front && p.role === 'pole') { const d = (fract(p.u - t * .06 + p.f * .37) - .5) * 9; mix(o, o, [.12, .45, 1], exp(-d * d)) } // a blue glint wanders along the magenta poles, as in the picture from the DJ
    else if (p.role === 'neon') { const d = (fract(p.u - t * .09 - p.f * .37) - .5) * 7; mix(o, o, [1, .2, .7], exp(-d * d)) } } }, // and a pink one along every line of the neon clouds
  'Slow drift': { name: 'Slow drift', sign: ['Two colours', 'Two colours'], spirals: 'Ripple', tent: [0xff6a1e, 0xe0208a, 0x6a30e0], proj: 1.1, speed: .22, tentAt: (t, i) => drift(t * .1 - i * .07, 1), f(p, t, o) { // your two animations: amber turns magenta, then violet and blue, and back
    const c = t * .1; if (p.role === 'tree' || p.role === 'edge') mix(o, AMBER, WARM, .35 + .2 * sin(t * .5 + p.y), .95)
    else if (p.role === 'fill') set(o, GOLD, .9); else if (p.role === 'outline') mix(o, AMBER, PINK, wave(c), 1)
    else if (p.role === 'pole') drift3(o, c - p.u * .12 - (p.data.front ? .2 : 0), .72); else if (p.role === 'figure') { if (p.nest === 3) { const w = hash(p.f) > .45 ? wave(c - .3) ** 2 : 0; mix(o, AMBER, ICE, w, .95) } else drift3(o, c + p.nest * .05, .72) }
    else if (p.role === 'cloud' || p.role === 'ornament' || p.role === 'neon') { const w = wave(c - .3 - .2 * hash(p.f * 3.1) - (p.role === 'neon' ? p.u * .5 : 0)); mix(o, [1, .45, .5], hash(p.f) > .4 ? [.35, .5, 1] : [.95, .3, .95], w * w, .95) }
    else if (p.role === 'under') mix(o, PINK, BLUE, wave(p.x * .08 + c) ** 2 * .8, 1); else if (p.role === 'garland') drift3(o, c - p.s * .012, 1, .8); else drift3(o, c - p.x * .02, .8) } },
  'Star wakes up': { name: 'Star wakes up', sign: ['Chase', 'Steps'], spirals: 'Chase', tent: [0x3a1a7a, 0x7a1f8a, 0x1a1a5a], proj: .6, speed: .15, f(p, t, o) {
    if (p.role === 'garland') { const L = p.data.second ? 56 : 48, d = fract(t * .11) * (L + 14) - p.s; mix(o, VIOLET, GOLD, comet(d, 5), .32 + 1.1 * comet(d, 5)) }
    else if (p.role === 'pole') { const d = fract(t * .33) * 7 - (5 - p.u * 5); mix(o, PINK, WARM, comet(d, 1), .2 + comet(d, 1)) }
    else if (p.role === 'neon') { const d = fract(t * .2 - p.data.cloud * .5) * 1.6 - p.u; mix(o, ROSE, GOLD, comet(d, .3), .15 + comet(d, .3)) }
    else if (p.role === 'fill') set(o, AMBER, .9); else if (p.role === 'outline') set(o, TEAL, 1)
    else mix(o, VIOLET, ROSE, wave(p.x * .06 + t * .05), .62) } },
  'Triangles': { name: 'Triangles', sign: ['Steps', 'Chase'], spirals: 'Pinwheel', tent: [0xff5a1a, 0x5a1aa0, 0xff1a7a], proj: .9, speed: .45, f(p, t, o) {
    if (p.role === 'figure') { const step = fract(t * .28 + (p.zone === 'right' ? .5 : 0)) * 5, on = p.nest === 3 ? smooth(3, 3.4, step) : smooth(p.nest, p.nest + .4, step); mix(o, GOLD, PINK, p.nest / 3, .08 + 1.05 * on * (1 - smooth(4.5, 5, step))) }
    else if (p.role === 'edge') { const d = fract(t * .28 + (p.zone === 'right' ? .5 : 0)) * 1.4 - p.u; mix(o, AMBER, WARM, .4, .15 + comet(d, .25)) }
    else if (p.role === 'pole') mix(o, PINK, AMBER, p.u, .35 + .65 * wave(p.u * 2 + t * .56))
    else if (p.role === 'fill') set(o, GOLD, .9); else if (p.role === 'outline') set(o, PINK, 1); else mix(o, VIOLET, ROSE, wave(p.x * .07 - t * .06), .6) } },
  'Desert storm': { name: 'Desert storm', sign: ['Twinkle', 'Twinkle'], poles: 'Twinkle', spirals: 'Twinkle', tent: [0x142a8a, 0x3a62d0, 0x2a1470], proj: .9, speed: .6, f(p, t, o) { // soft lightning, one cloud at a time and never faster than about once a second
    const beat = floor(t * .9), age = fract(t * .9), who = floor(hash(beat) * 14), flash = exp(-age * 5) + .5 * exp(-abs(age - .28) * 14)
    if (p.role === 'cloud') { const mine = floor(hash(p.f) * 14) === who || p.f % 14 === who; mix(o, BLUE, ICE, mine ? flash : 0, .5 + (mine ? .6 * flash : 0)) }
    else if (p.role === 'garland') { const rain = fract(p.s * .09 + t * .5 + hash(floor(p.s * .5)) * .3); mix(o, BLUE, ICE, rain ** 6, .34 + .75 * rain ** 6) }
    else if (p.role === 'tree') mix(o, VIOLET, ICE, .2 + .3 * flash, .55 + .35 * flash); else if (p.role === 'fill') set(o, ICE, .5 + .4 * flash); else mix(o, BLUE, VIOLET, wave(p.y * .2 + t * .1), .62) } },
}

// ---- Play live ----
// Moods, looks and what moves in them are our own choice, to be tried with music. What they follow: few things move at a time, each kind of light has its own job, and more joins in as the music gets stronger.
// The legs of the pyramid keep the beat. The star, the flowers and the triangles move over whole bars. The rest glows and gives the room its colour.

const DEEP = [.1, .1, .85], SEA = [0, .5, .62], INDIGO = [.26, .1, .95], ORCHID = [.6, .07, 1], EMBER = [1, .4, .05], CORAL = [1, .2, .2], SUN = [1, .52, .1], MAGENTA = [1, .06, .5], CREAM = [1, .78, .5], MINT = [.2, 1, .5], SKY = [.1, .3, 1], PALM = [0, .8, .35]
/** Always the main colour, the second one, which the laser has too, and the highlights. */
const MOODS: LiveMood[] = [
  { name: 'Ember', about: 'Fire: violet in the breaks, amber and purple to dance, magenta and gold at the peak', rest: [INDIGO, MAGENTA, SUN], play: [EMBER, ORCHID, SUN], peak: [MAGENTA, SUN, CREAM] },
  { name: 'Ocean', about: 'Water: deep blue in the breaks, turquoise and blue to dance, blue and mint at the peak', rest: [DEEP, SEA, ICE], play: [SEA, SKY, ICE], peak: [SKY, MINT, ICE] },
  { name: 'Dusk', about: 'Evening sky: blue and violet in the breaks, violet and coral to dance, coral and purple at the peak', rest: [DEEP, VIOLET, ROSE], play: [VIOLET, CORAL, SUN], peak: [CORAL, ORCHID, CREAM] },
  { name: 'Oasis', about: 'Palms at night: turquoise in the breaks, gold and green to dance, gold and turquoise at the peak', rest: [SEA, DEEP, SUN], play: [SUN, PALM, CREAM], peak: [SUN, TEAL, CREAM] },
]

/** How much every kind of light has in a look: 1 is the calm glow below, and what a look leaves out stays at its rest. */
type Parts = Partial<Record<string, number>>
/** The glow that all looks are built on: which kind of light wears which colour. It never moves. */
function glow(p: any, k: number, o: number[]) {
  const put = (main: number, second: number, light = 0) => { o[0] = main * k; o[1] = second * k; o[2] = light * k }
  switch (p.role) {
    case 'pole': return put(.2 + .5 * p.u, 0, .1) // brightest at the foot
    case 'garland': return put(.5, 0)
    case 'flower': return put(.55 * (1 - p.rad), .6 * p.rad) // from the main colour in the middle to the second at the rim
    case 'tree': return put(0, .2); case 'edge': return put(.25, 0); case 'under': return put(.6, 0)
    case 'figure': return put(0, .45); case 'neon': return put(0, .5)
    case 'cloud': return put(.35, .2); case 'ornament': return put(0, .15, .3)
    case 'outline': return p.sign ? put(.5, 0) : put(0, 0, .6); case 'fill': return put(0, 0, .5)
    default: return put(.6, 0) // the uplights and umbrellas
  }
}
/** A look: how much each kind of light has, and what moves, as a number that its light is multiplied by. */
const look = (name: string, all: number, parts: Parts, moves: (p: any, beat: number, feel: Feel) => number, tent: number, laser?: LiveLook['laser']): LiveLook => ({ name, tent, laser, f(p, beat, feel, o) { glow(p, all * (parts[p.role] ?? 1) * moves(p, beat, feel), o) } })
/** Between low and 1, once in so many beats, as soft as breath. */
const breath = (beat: number, beats: number, low: number, at = 0) => low + (1 - low) * wave(beat / beats - at)
const STAR = 56 // metres of wire round the longer ring of the star

const EMBERS = look('Embers', .55, { garland: .35, figure: .3, neon: .3, edge: .5, pole: .6, cloud: 1.2 }, (p, beat) => p.role === 'flower' ? breath(beat, 32, .6, p.spiral * .13) : p.role === 'cloud' ? breath(beat, 64, .6, p.x * .05) : 1, .5)
const OPEN_SKY = look('Open sky', .5, { cloud: 2, ornament: 1.6, garland: 1.1, figure: .2, neon: .2, edge: .4, pole: .5, flower: .7 }, (p, beat, { swell }) => p.role === 'garland' ? .3 + .9 * breath(beat, 32, 0, p.x * .04) ** 2 : p.role === 'cloud' ? (.6 + .6 * swell) * breath(beat, 32, .5, p.x * .04) : 1, .8, { pattern: 'Liquid sky', beams: 14, spread: 100, tilt: -2, rate: .1, bright: 1.1 })
const LANTERNS = look('Lanterns', .85, { garland: .6, figure: .5, neon: .5, flower: 1.3, cloud: .8 }, (p, beat, { pulse }) => p.role === 'pole' ? .6 + .5 * pulse : p.role === 'flower' ? breath(beat, 16, .55, -p.ang) : 1, .8, { pattern: 'Fan', beams: 5, spread: 55, tilt: -4, rate: .08, bright: .35 })
const TIDE = look('Slow tide', .9, { garland: .5, figure: .8, neon: .8, flower: 1.2, cloud: 1.1 }, (p, beat, { pulse }) => p.role === 'pole' ? .6 + .5 * pulse : p.role === 'flower' || p.role === 'cloud' || p.role === 'figure' ? breath(beat, 32, .45, p.x * .06) : 1, .9, { pattern: 'Wave', beams: 7, spread: 70, tilt: -4, rate: .07, bright: .35 })
const STAR_RISES = look('The star rises', 1.15, { flower: 1.15, figure: .8 }, (p, beat, { pulse }) => p.role === 'pole' ? .5 + .75 * pulse : p.role === 'garland' ? .55 + 1.2 * comet(fract(beat / 32 + (p.data.second ? .5 : 0)) * STAR - p.s % STAR, 9) : p.role === 'flower' ? breath(beat, 16, .7, -p.ang) : 1, 1, { pattern: 'Fan', beams: 11, spread: 90, tilt: -4, rate: .15, bright: .6, pulse: .3 })
const TRIANGLES = look('Triangles', 1.15, { garland: .9, flower: 1.1, figure: 1.5 }, (p, beat, { pulse }) => { if (p.role === 'pole') return .5 + .75 * pulse; if (p.role !== 'figure') return 1; const at = beat % 16; return .3 + .9 * smooth(p.nest, p.nest + 1, at) * (1 - smooth(11 + p.nest, 12 + p.nest, at)) } /* one after the other they light up, stay, and go in the same order */, 1, { pattern: 'Wave', beams: 13, spread: 95, tilt: -4, rate: .12, bright: .6, pulse: .3 })
const FULL_STAGE = look('Full stage', 1.7, { flower: 1.05, tree: 1.6 }, (p, beat, { pulse }) => p.role === 'pole' || p.role === 'garland' || p.role === 'figure' || p.role === 'under' ? .5 + .6 * pulse : p.role === 'flower' ? breath(beat, 8, .7, -p.ang) : 1, 1.3, { pattern: 'Cone', beams: 20, spread: 85, tilt: -4, rate: .2, turn: 6, bright: 1, pulse: .4 })
const GREAT_STAR = look('Great star', 1.65, { garland: 1.35, cloud: 1.1, tree: 1.4 }, (p, beat, { pulse }) => p.role === 'garland' ? .5 + .7 * breath(beat, 8, 0, p.r * .06) : p.role === 'pole' || p.role === 'under' || p.role === 'figure' ? .5 + .6 * pulse : p.role === 'flower' ? breath(beat, 8, .7, p.rad * .5) : 1, 1.2, { pattern: 'Scissors', beams: 18, spread: 105, tilt: -4, rate: .16, bright: 1, pulse: .4 })
const FIRST_LIGHT: LiveLook = { ...look('First light', .9, { garland: .7, cloud: 1.6 }, (p, beat) => breath(beat, 64, .5, p.z * .035), .7), colours: [[.5, .24, .9], [1, .42, .3], GOLD] }

const add = (o: number[], main: number, second: number, light: number) => { o[0] += main; o[1] += second; o[2] += light }
const STEADY: Record<string, number> = { under: .7, uplight: .8, umbrella: .8, fill: .7, tree: .22, edge: .22 }
const live: LivePlan = {
  levels: [
    { name: 'Rest', about: 'Arriving, talking, the end of a song. No beat in the light, no laser', looks: [EMBERS] },
    { name: 'Groove', about: 'People dance. The legs of the pyramid keep the beat, the rest drifts', looks: [LANTERNS, TIDE] },
    { name: 'Lift', about: 'More light. The star or the triangles join in, over whole bars', looks: [STAR_RISES, TRIANGLES] },
    { name: 'Peak', about: 'The whole stage on one beat, for a few minutes', looks: [FULL_STAGE, GREAT_STAR] },
  ],
  moments: [ // the first one also comes with a break in the music
    { name: 'Break', about: 'The beat is gone: clouds, star and a wide sheet of laser light, slow', look: OPEN_SKY, level: 0 },
    { name: 'Sunrise', about: 'First light, soft and warm, with colours of its own', look: FIRST_LIGHT, level: 1 },
  ],
  moods: MOODS,
  accents: [ // the first one also goes with a drop
    { name: 'Pulse', about: 'A ring of light from the middle outwards', beats: 5, f(p, age, o) { add(o, 0, 0, .9 * comet(age * 5 - p.r, 2) * (1 - smooth(3, 5, age))) } },
    { name: 'Star', about: 'A comet runs round the star', beats: 6, f(p, age, o) { if (p.role === 'garland') add(o, 0, 0, 1.2 * comet(age * 12 - p.s, 4)) } },
    { name: 'Sign', about: 'The sign lights up and fades', beats: 4, f(p, age, o) { if (p.role === 'outline' || p.role === 'fill') add(o, 0, 0, exp(-age * 1.3) * (1 - smooth(3, 4, age))) } },
    { name: 'Flowers', about: 'All flowers open at once', beats: 5, f(p, age, o) { if (p.role === 'flower' || p.role === 'tree') add(o, 0, (p.role === 'tree' ? .4 : p.rad < smooth(0, 1.5, age) ? 1 : 0) * smooth(0, .3, age) * (1 - smooth(1.5, 5, age)), 0) } },
  ],
  build(p, k) { // the light climbs up the legs of the pyramid, and all else steps back
    const rest = p.role === 'pole' ? 1 - p.u <= k ? 3.5 : .12 : STEADY[p.role] ? 1 - .5 * k : 1 - .94 * k; return 1 + (rest - 1) * smooth(0, .12, k)
  },
  safe: { name: 'Safe light', plain: true, tent: [0xffb870, 0xffb870, 0xffb870], proj: .12, speed: 0, f(p, t, o) { set(o, WARM, STEADY[p.role] ?? 0) } },
}

const laser = (pattern: string, color: string, beams: number, spread: number): Cue => ({ laser: { pattern, color, beams, spread } })
// One whole day without a cut, from sunset to sunset. The night gets a little more time than the day. Every program and every laser pattern has its hour.
const flight = (sky: Sky): FlightPlan => {
  const UP = sky.sunup + 24, DOWN = sky.sundown - .12
  return {
    pace: 1.12,
    way: [ // seconds, clock, camera, looking at, lens
      [0, DOWN, [3.2, 1.7, 16], [0, 2.6, 0], 56], // the sun sets behind the stage
      [11, 18.25, [.4, 1.75, 10.8], [0, 3, 0], 60], // in through the front
      [22, 18.68, [-.7, 1.55, 7], [.1, 3.4, -1], 62],
      [33, 19.45, [.2, 1.7, 5.4], [0, 3.8, -1], 62],
      [42, 20.2, [1.3, 1.9, 4.7], [-.3, 3.6, -1.2], 64],
      [52, 21.05, [.6, 2, 3.9], [-2.2, 3.1, -1.6], 64],
      [62, 21.95, [-.9, 2.05, 3.3], [-5.6, 2, -2.4], 60], // the left container
      [71, 22.75, [-1.5, 1.95, 4.6], [-.6, 3.2, -1.6], 62],
      [80, 23.5, [-.6, 1.95, 5.3], [3, 3, -1.8], 62], // the flowers on the right
      [88, 24.2, [.7, 1.95, 4.4], [.5, 3.4, -1.5], 62],
      [97, 25, [0, 1.95, 3.6], [0, 3.6, -1.4], 64],
      [106, 25.85, [1.9, 1.8, 5.8], [0, 3, -1], 62],
      [114, 26.7, [0, 1.75, 9.4], [0, 3.1, -1], 60], // the clouds
      [123, 27.7, [1, 1.7, 13.8], [0, 3.4, 0], 60], // out through the front
      [131, 28.8, [6.2, 1.6, 17], [0, 4.8, 0], 62],
      [138.5, 30, [12.5, 1.4, 20], [0, 15, 0], 68], // up to the Milky Way
      [145, 30.7, [11.5, 1.6, 13.5], [0, 4.5, 2], 64],
      [150, 31.25, [7.2, 1.8, 6.4], [0, 3, 2], 60],
      [155, UP - .2, [2.6, 1.75, 2.8], [-1.5, 2.4, 8], 58],
      [159.5, UP + .1, [-1.2, 1.7, 1.6], [-.2, 2.35, 9], 58], // the sun comes up along the mountain's edge
      [165, UP + .8, [-1.5, 1.7, 3.2], [.4, 2.5, 10], 56],
      [171, UP + 2.4, [-.3, 1.75, 8.2], [-.2, 3, 20], 56],
      [177, UP + 4.4, [-2.2, 2.4, 15.5], [-10, 3, 16], 56],
      [183, UP + 6.2, [-3.6, 2.7, 18.6], [0, 2.4, 0], 54], // round on the plain and back to the stage
      [189, 39.2, [-.4, 2.1, 13.8], [0, 2.4, -1], 56],
      [194.5, 39.8, [0, 1.6, 8.2], [0, 2.35, -2], 58],
      [199.5, 40.2, [-1.2, 1.7, 5.2], [.6, 2.5, -2], 58],
      [204.5, 40.55, [2.6, 1.7, 4.6], [5.5, 2.4, -2], 58],
      [209.5, 40.9, [7.2, 1.9, 7.2], [8.6, 2.7, -4], 56], // out between the right container and the small pyramid
      [215.5, 41.3, [10.4, 1.8, 13.5], [10.2, 3.1, 0], 54],
      [221.5, 41.6, [9.6, 1.8, 18.5], [8.6, 3.2, 0], 54],
      [229, DOWN + 24, [3.2, 1.7, 16], [0, 2.6, 0], 56],
    ],
    cues: [ // from second, program, laser
      [0, 'Golden hour'], [11, 'Warm-up'], [22, 'Like the picture'],
      [34, 'Star wakes up', laser('Fan', '#ffb020', 7, 50)],
      [46, 'Slow drift', laser('Cross', '#2a5aff', 10, 80)],
      [58, 'Triangles', laser('Fan', '#ff2a6a', 11, 60)],
      [70, 'Rainbow', laser('Cone', 'rainbow', 16, 60)],
      [82, 'Heartbeat', laser('Scissors', '#ff2030', 14, 80)],
      [94, 'Full power', laser('Wave', 'rainbow', 20, 95)],
      [107, 'Desert storm', laser('Liquid sky', '#ffffff', 14, 95)], // the sheets of light need a dark program and the view from the front
      [120, 'Deep night', laser('Tunnel', '#30ff60', 14, 60)],
      [130.5, 'Deep night', laser('Cone', '#20d8c0', 18, 44)],
      [142, 'First light'], [169, 'Lights off'], [185, 'Pixel test'], [199, 'Golden hour'],
    ],
  }
}

/** The Why Not sign first, then the pyramids, the star, the flowers and containers, the clouds, and at last the tent and the laser. In each of them the light spreads from the middle. */
const opening: Opening = {
  long: 3.7, tent: [2.3, 3.6], laser: [3, 3.7], quick: 2,
  light({ role, zone, sign, round, r }, t) {
    const from = (start: number, by: number, takes: number) => smooth(start + by, start + by + takes, t)
    if (role === 'fill' || (role === 'outline' && sign === 0)) return from(.25, 0, .65)
    if (role === 'outline') return from(.5, round * .6, .25)
    if (role === 'pole') return from(1, r * .09, .35)
    if (zone === 'star') return from(1.5, r * .09, .4)
    if (zone === 'clouds') return from(2, r * .06, .5)
    if (zone === 'left' || zone === 'right') return from(1.9, r * .08, .4)
    return from(1.6, r * .09, .6)
  },
  arrives: { seconds: 6, dark: .5, from: { at: [22, 9, 58], look: [0, 7, 0], fov: 46 }, by: { at: [1, 3.6, 26], look: [0, 3.5, 0] } },
}

export const show: Show = {
  programs: [OWN['Like the picture'], OWN['Slow drift'], PROGRAMS['Warm-up'], PROGRAMS['Golden hour'], OWN['Star wakes up'], PROGRAMS.Rainbow, PROGRAMS.Heartbeat, OWN['Triangles'], OWN['Desert storm'], PROGRAMS['Full power'], PROGRAMS['Deep night'], PROGRAMS['First light'], PROGRAMS['Pixel test'], PROGRAMS['Lights off']],
  live, flight, opening,
}
