// What Why Not adds to the general light programs, the order of all programs on the page, and the demo flight.
import type { Cue, FlightPlan, LivePlan, Program, Show, Sky } from '@stage/core'
import { AMBER, BLUE, GOLD, ICE, PINK, ROSE, TEAL, VIOLET, WARM, abs, comet, drift, drift3, exp, floor, fract, hash, mix, set, sin, smooth, wave, PROGRAMS } from '@stage/lights'

// name, patterns for the sign and the flowers, tent projection colours, projection strength, projection speed, pixel function(p, t, out)
const OWN: Record<string, Program> = {
  'Like the picture': { name: 'Like the picture', sign: ['Chase', 'Chase'], spirals: 'Bloom', tent: [0xff6a1e, 0x8a2a9a, 0xe8306a], proj: 1, speed: .25, f(p, t, o) { set(o, p.base, .86 + .14 * sin(t * .9 + p.x + p.y * 2))
    if (p.data.front && p.role === 'pole') { const d = (fract(p.u - t * .06 + p.f * .37) - .5) * 9; mix(o, o, [.12, .45, 1], exp(-d * d)) } } }, // a blue glint wanders along the magenta poles, as in the picture from the DJ
  'Slow drift': { name: 'Slow drift', sign: ['Two colours', 'Two colours'], spirals: 'Ripple', tent: [0xff6a1e, 0xe0208a, 0x6a30e0], proj: 1.1, speed: .22, tentAt: (t, i) => drift(t * .1 - i * .07, 1), f(p, t, o) { // your two animations: amber turns magenta, then violet and blue, and back
    const c = t * .1; if (p.role === 'tree' || p.role === 'edge') mix(o, AMBER, WARM, .35 + .2 * sin(t * .5 + p.y), .95)
    else if (p.role === 'fill') set(o, GOLD, .9); else if (p.role === 'outline') mix(o, AMBER, PINK, wave(c), 1)
    else if (p.role === 'pole') drift3(o, c - p.u * .12 - (p.data.front ? .2 : 0), .72); else if (p.role === 'figure') { if (p.nest === 3) { const w = hash(p.f) > .45 ? wave(c - .3) ** 2 : 0; mix(o, AMBER, ICE, w, .95) } else drift3(o, c + p.nest * .05, .72) }
    else if (p.role === 'cloud' || p.role === 'ornament' || p.role === 'neon') { const w = wave(c - .3 - .2 * hash(p.f * 3.1)); mix(o, [1, .45, .5], hash(p.f) > .4 ? [.35, .5, 1] : [.95, .3, .95], w * w, .95) }
    else if (p.role === 'under') mix(o, PINK, BLUE, wave(p.x * .08 + c) ** 2 * .8, 1); else if (p.role === 'garland') drift3(o, c - p.s * .012, 1, .8); else drift3(o, c - p.x * .02, .8) } },
  'Star wakes up': { name: 'Star wakes up', beat: 1 / .33 / 8, sign: ['Chase', 'Steps'], spirals: 'Chase', tent: [0x3a1a7a, 0x7a1f8a, 0x1a1a5a], proj: .6, speed: .15, f(p, t, o) {
    if (p.role === 'garland') { const L = p.data.second ? 56 : 48, d = fract(t * .11) * (L + 14) - p.s; mix(o, VIOLET, GOLD, comet(d, 5), .32 + 1.1 * comet(d, 5)) }
    else if (p.role === 'pole') { const d = fract(t * .33) * 7 - (5 - p.u * 5); mix(o, PINK, WARM, comet(d, 1), .2 + comet(d, 1)) }
    else if (p.role === 'fill') set(o, AMBER, .9); else if (p.role === 'outline') set(o, TEAL, 1)
    else mix(o, VIOLET, ROSE, wave(p.x * .06 + t * .05), .62) } },
  'Triangles': { name: 'Triangles', beat: 1 / .28 / 8, sign: ['Steps', 'Chase'], spirals: 'Pinwheel', tent: [0xff5a1a, 0x5a1aa0, 0xff1a7a], proj: .9, speed: .45, f(p, t, o) {
    if (p.role === 'figure') { const step = fract(t * .28 + (p.zone === 'right' ? .5 : 0)) * 5, on = p.nest === 3 ? smooth(3, 3.4, step) : smooth(p.nest, p.nest + .4, step); mix(o, GOLD, PINK, p.nest / 3, .08 + 1.05 * on * (1 - smooth(4.5, 5, step))) }
    else if (p.role === 'edge') { const d = fract(t * .28 + (p.zone === 'right' ? .5 : 0)) * 1.4 - p.u; mix(o, AMBER, WARM, .4, .15 + comet(d, .25)) }
    else if (p.role === 'pole') mix(o, PINK, AMBER, p.u, .35 + .65 * wave(p.u * 2 + t * .56))
    else if (p.role === 'fill') set(o, GOLD, .9); else if (p.role === 'outline') set(o, PINK, 1); else mix(o, VIOLET, ROSE, wave(p.x * .07 - t * .06), .6) } },
  'Desert storm': { name: 'Desert storm', beat: .5 / .9, sign: ['Twinkle', 'Twinkle'], poles: 'Twinkle', spirals: 'Twinkle', tent: [0x142a8a, 0x3a62d0, 0x2a1470], proj: .9, speed: .6, f(p, t, o) { // soft lightning, one cloud at a time and never faster than about once a second
    const beat = floor(t * .9), age = fract(t * .9), who = floor(hash(beat) * 14), flash = exp(-age * 5) + .5 * exp(-abs(age - .28) * 14)
    if (p.role === 'cloud') { const mine = floor(hash(p.f) * 14) === who || p.f % 14 === who; mix(o, BLUE, ICE, mine ? flash : 0, .5 + (mine ? .6 * flash : 0)) }
    else if (p.role === 'garland') { const rain = fract(p.s * .09 + t * .5 + hash(floor(p.s * .5)) * .3); mix(o, BLUE, ICE, rain ** 6, .34 + .75 * rain ** 6) }
    else if (p.role === 'tree') mix(o, VIOLET, ICE, .2 + .3 * flash, .55 + .35 * flash); else if (p.role === 'fill') set(o, ICE, .5 + .4 * flash); else mix(o, BLUE, VIOLET, wave(p.y * .2 + t * .1), .62) } },
}

// Play live. How strong each part shines on which level, how long the accents last and what gathers before a drop is our own choice, to be tried with music.
const STEADY: Record<string, number> = { under: .7, uplight: .8, umbrella: .8, fill: .7, tree: .22, edge: .22 }
const live: LivePlan = {
  levels: [
    { name: 'Rest', about: 'Arriving, talking, a break', looks: ['Deep night', 'Warm-up'], strength: 1, light: { garland: .35, flower: .5, figure: .3, edge: .35, neon: .3, pole: .6, cloud: .8 }, tent: .7 },
    { name: 'Groove', about: 'People dance, nothing pushes', looks: ['Golden hour', 'Slow drift', 'Like the picture'], strength: .78, light: { garland: .5, figure: .6, edge: .6, pole: .85, flower: .8 }, tent: 1, pulse: { fill: .3 } },
    { name: 'Lift', about: 'More of everything, the star wakes up', looks: ['Star wakes up', 'Triangles'], strength: 1.2, light: { cloud: .8 }, tent: 1, pulse: { pole: .3, fill: .4 } },
    { name: 'Peak', about: 'All lights, for a few minutes', looks: ['Full power', 'Rainbow', 'Heartbeat'], strength: 1.1, light: {}, tent: 1.2, pulse: { pole: .35, under: .35, fill: .5 } },
  ],
  moments: [
    { name: 'Breakdown', about: 'Desert storm, dark and slow', look: 'Desert storm', level: 0 },
    { name: 'Sunrise', about: 'First light, soft and warm', look: 'First light', level: 1 },
  ],
  accents: [ // the first one also goes with a drop
    { name: 'Pulse', about: 'A ring of light from the middle outwards', beats: 5, f(p, age, o) { const k = .9 * comet(age * 5 - p.r, 2) * (1 - smooth(3, 5, age)); for (let i = 0; i < 3; i++) o[i] += WARM[i] * k } },
    { name: 'Star', about: 'A comet runs round the star', beats: 6, f(p, age, o) { if (p.role !== 'garland') return; const k = 1.2 * comet(age * 12 - p.s, 4); for (let i = 0; i < 3; i++) o[i] += GOLD[i] * k } },
    { name: 'Sign', about: 'The sign lights up and fades', beats: 4, f(p, age, o) { if (p.role !== 'outline' && p.role !== 'fill') return; const k = exp(-age * 1.3) * (1 - smooth(3, 4, age)); for (let i = 0; i < 3; i++) o[i] += WARM[i] * k } },
    { name: 'Flowers', about: 'All flowers open at once', beats: 5, f(p, age, o) { if (p.role !== 'flower' && p.role !== 'tree') return; const k = (p.role === 'tree' ? .4 : p.rad < smooth(0, 1.5, age) ? 1 : 0) * smooth(0, .3, age) * (1 - smooth(1.5, 5, age)); for (let i = 0; i < 3; i++) o[i] += ROSE[i] * k } },
  ],
  sound(p, s, t, o) { // bass: star, sign and flowers. Middle: the clouds, and the legs of the pyramid and the triangles like the needle of a meter. Treble: sparks in the star and the trees
    const { bass, mid, high } = s, upTo = (at: number, has: number, soft: number) => 1 - smooth(has, has + soft, at); let k = .55 + .5 * bass
    if (p.role === 'pole') k = .1 + 1.3 * upTo(1 - p.u, .06 + .94 * mid, .08); else if (p.role === 'figure') k = .15 + 1.15 * upTo(p.nest / 4, mid, .2); else if (p.role === 'edge') k = .3 + .8 * mid
    else if (p.role === 'flower') k = .16 + 1.2 * upTo(p.rad, .12 + .9 * bass, .12); else if (p.role === 'garland') k = .25 + 1.05 * bass; else if (p.role === 'cloud' || p.role === 'ornament') k = .35 + .8 * mid; else if (p.role !== 'uplight' && p.role !== 'umbrella' && p.role !== 'tree') k = .25 + 1.05 * bass
    for (let i = 0; i < 3; i++) o[i] *= k
    if ((p.role === 'garland' || p.role === 'tree') && hash(p.id * 1.7 + floor(t * 9) * 13.1) > 1 - .22 * high) for (let i = 0; i < 3; i++) o[i] += ICE[i] * .9 * high
  },
  build(p, k) { // the light climbs up the legs of the pyramid, and all else steps back
    const rest = p.role === 'pole' ? 1 - p.u <= k ? 1.9 : .12 : STEADY[p.role] ? 1 - .5 * k : 1 - .94 * k; return 1 + (rest - 1) * smooth(0, .12, k)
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

export const show: Show = {
  programs: [OWN['Like the picture'], OWN['Slow drift'], PROGRAMS['Warm-up'], PROGRAMS['Golden hour'], OWN['Star wakes up'], PROGRAMS.Rainbow, PROGRAMS.Heartbeat, OWN['Triangles'], OWN['Desert storm'], PROGRAMS['Full power'], PROGRAMS['Deep night'], PROGRAMS['First light'], PROGRAMS['Pixel test'], PROGRAMS['Lights off']],
  live, flight,
}
