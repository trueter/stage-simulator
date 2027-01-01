// What Why Not adds to the general light programs, the order of all programs on the page, and the demo flight.
import type { Cue, Feel, FlightPlan, LiveLook, LiveMood, LivePlan, Opening, Program, Show, Sky } from '@stage/core'
import { AMBER, BLUE, GOLD, ICE, PINK, ROSE, TEAL, VIOLET, WARM, abs, comet, drift, drift3, exp, floor, fract, hash, mix, set, sin, smooth, wave, PROGRAMS } from '@stage/lights'
import { desk } from './desk.ts'
import { themes } from './themes.ts'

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
// Each look has one movement across the stage, over whole bars. Only the legs of the pyramid keep the beat, and softly. The rest glows and gives the room its colour.

const DEEP = [.1, .1, .85], SEA = [0, .5, .62], INDIGO = [.26, .1, .95], ORCHID = [.6, .07, 1], EMBER = [1, .4, .05], CORAL = [1, .2, .2], SUN = [1, .52, .1], MAGENTA = [1, .06, .5], CREAM = [1, .78, .5], MINT = [.2, 1, .5], SKY = [.1, .3, 1], PALM = [0, .8, .35]
/** Always the main colour, the second one, which the laser has too, and the highlights. */
const MOODS: LiveMood[] = [
  { name: 'Ember', about: 'Fire: violet in the breaks, amber and purple to dance, magenta and gold at the peak', rest: [INDIGO, MAGENTA, SUN], play: [EMBER, ORCHID, SUN], peak: [MAGENTA, SUN, CREAM] },
  { name: 'Ocean', about: 'Water: deep blue in the breaks, turquoise and blue to dance, blue and mint at the peak', rest: [DEEP, SEA, ICE], play: [SEA, SKY, ICE], peak: [SKY, MINT, ICE] },
  { name: 'Dusk', about: 'Evening sky: blue and violet in the breaks, violet and coral to dance, coral and purple at the peak', rest: [DEEP, VIOLET, ROSE], play: [VIOLET, CORAL, SUN], peak: [CORAL, ORCHID, CREAM] },
  { name: 'Oasis', about: 'Palms at night: turquoise and green in the breaks, gold and green to dance, gold and turquoise at the peak', rest: [SEA, PALM, SUN], play: [SUN, PALM, CREAM], peak: [SUN, TEAL, CREAM] },
]

/** How much every kind of light has in a look: 1 is the calm glow below. Every kind that a look does not name gets `rest`. */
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
/** A look: how much each kind of light has, and what moves, as a number that its light is multiplied by. One thing leads, and the rest is dark or still, so that a look is known by what moves. The sign and the light at the DJ stay, so that the stage can always be found. */
const look = (name: string, about: string, all: number, its: Parts, moves: (p: any, beat: number, feel: Feel) => number, tent: number, laser?: LiveLook['laser']): LiveLook => { const parts = { under: .35, umbrella: .35, outline: 1, fill: 1, ...its } as Parts; return { name, about, tent, laser, f(p, beat, feel, o) { const m = moves(p, beat, feel); glow(p, all * (parts[p.role] ?? parts.rest ?? 1) * (p.role === 'outline' || p.role === 'fill' ? .5 + .5 * m : m), o) } } }
/** Between low and 1, once in so many beats, as soft as breath. */
const breath = (beat: number, beats: number, low: number, at = 0) => low + (1 - low) * wave(beat / beats - at)
/** A soft band of light that travels: at says where a pixel lies on its way, 0 to 1, and it takes so many beats. The narrower, the clearer it can be seen to move. */
const band = (beat: number, beats: number, at: number, wide: number) => { const d = abs(fract(beat / beats - at + .5) - .5) / wide; return exp(-d * d) }
const STAR = 56 // metres of wire round the longer ring of the star
/** Where a pixel lies, 0 to 1: from the left to the right, from the middle to both sides, from the ground to the roof, once round the stage, and from the sign outwards. */
const ACROSS = (p: any) => (p.x + 8.2) / 16.4, ASIDE = (p: any) => abs(p.x) / 8.2, UP = (p: any) => p.y / 5, ROUND = (p: any) => Math.atan2(p.x, p.z) / (2 * Math.PI) + .5, OUT = (p: any) => p.r / 14.5
/** Only the legs of the pyramid keep the beat, and softly: with the whole stage blinking the movement would not be seen. */
const legs = (pulse: number, by: number) => 1 - by * (1 - pulse)

// Every look is known by the one thing that moves in it: one kind of light, or one shape that crosses the dark stage. So a pad, or a new chapter of the song, can be seen from far away, in the same colours too.
const still = (p: any) => p.role === 'under' || p.role === 'umbrella'
const EMBERS = look('Embers', 'The calmest look. Only the legs of the pyramids glow, brightest at the foot, and breathe once in 16 beats. The rest is nearly dark.', .7, { rest: .25, pole: 2.3 }, (p, beat) => p.role === 'pole' ? breath(beat, 16, .35, p.pole * .13) : 1, .5)
const FIREFLIES = look('Fireflies', 'Single spots light up and fade all over the star, the flowers and the trees, each once in 24 beats. Between them it is nearly dark.', .9, { rest: .2, garland: 1.2, flower: 1.2, tree: 2.4 }, (p, beat) => p.role === 'garland' || p.role === 'flower' || p.role === 'tree' ? .1 + 1.8 * wave(beat / 24 + hash(floor(p.s * (p.role === 'garland' ? 1.5 : 3)) + p.f * 7)) ** 6 : 1, .5)
const OPEN_SKY = look('Open sky', 'Only the clouds and the small stars under the roof shine, and swell once in 32 beats. Flowers, star and containers are nearly dark.', .65, { rest: .2, cloud: 2.6, ornament: 2.4 }, (p, beat, { swell }) => p.role === 'cloud' || p.role === 'ornament' ? (.6 + .6 * swell) * breath(beat, 32, .4, p.x * .04) : 1, .8, { pattern: 'Liquid sky', beams: 14, spread: 100, tilt: -2, rate: .1, bright: 1.1 })
const DEEP_WATER = look('Deep water', 'A wide band of light climbs through the trees and flowers, once in 32 beats. The rest is nearly dark.', .9, { rest: .2, flower: 1.6, tree: 3.4 }, (p, beat) => p.role === 'flower' || p.role === 'tree' ? .1 + 1.1 * band(beat, 32, .8 * UP(p), .22) : 1, .9, { pattern: 'Tunnel', beams: 14, spread: 60, tilt: 2, rate: .08, bright: .9 })
// Groove: one slow movement, and the legs of the pyramid keep the beat
const LANTERNS = look('Lanterns', 'Whole flowers light up and go out like lanterns, a few at a time, here and there, each once in 16 beats. Trees and star are nearly dark.', 1.15, { rest: .25, uplight: .5, cloud: .4, pole: .45, flower: 1.9 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .3) : p.role === 'flower' ? .06 + 1.4 * band(beat, 16, fract(p.spiral * .382), .13) : 1, .65, { pattern: 'Fan', beams: 5, spread: 55, tilt: -4, rate: .08, bright: .35 })
const TIDE = look('Slow tide', 'One band of light drifts across the dark stage from left to right, once in 16 beats.', 1.1, { pole: .4, tree: 1.6 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .3) : still(p) ? 1 : .05 + 1.5 * band(beat, 16, ACROSS(p) * .7, .2), .7, { pattern: 'Wave', beams: 7, spread: 70, tilt: -4, rate: .07, bright: .35 })
const SAP = look('Sap rises', 'Light climbs the trees, from the ground to the tips of the branches, once in 8 beats. Flowers and star are nearly dark.', 1.1, { rest: .25, uplight: .5, cloud: .4, tree: 4, pole: .4 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .3) : p.role === 'tree' ? .05 + 1.5 * band(beat, 8, .1 + .75 * UP(p), .2) : 1, .65, { pattern: 'Fan', beams: 4, spread: 40, tilt: 2, rate: .06, bright: .35 })
const CAROUSEL = look('Carousel', 'Two bright sides, opposite each other, walk round the dark stage: half a round in 16 beats.', 1.1, { pole: .4, tree: 1.6 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .3) : still(p) ? 1 : .05 + 1.5 * band(beat, 16, ROUND(p) * 2, .2), .7, { pattern: 'Fan', beams: 6, spread: 60, tilt: -4, rate: .07, bright: .35 })
/** Every second flower turns or winds the other way. */
const other = (p: any) => p.spiral % 2 === 1
// u runs along the LED strip of a flower, ten turns from the middle to the rim. So a light on it winds outwards or inwards
const SPIRALS = look('Spirals', 'In every flower a light winds along the spiral, once in 8 beats: in one flower from the middle out to the rim, in the next from the rim in. Trees and star are nearly dark.', 1.2, { rest: .25, uplight: .5, cloud: .4, pole: .45, flower: 2.2 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .3) : p.role === 'flower' ? .04 + 1.5 * exp(-4.5 * fract(beat / 8 - (other(p) ? 1 - p.u : p.u) + .37 * p.spiral)) : 1, .65, { pattern: 'Tunnel', beams: 8, spread: 40, tilt: -4, rate: .07, bright: .35 })
// Lift: another kind of light leads, or a faster shape goes through everything
const STAR_RISES = look('The star rises', 'Comets run along the star, one round in 16 beats. The rest glows low and holds still.', 1.45, { rest: .45, pole: .45, garland: 2 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : p.role === 'garland' ? .2 + 2 * comet(fract(beat / 16 + (p.data.second ? .5 : 0)) * STAR - p.s % STAR, 14) : 1, .8, { pattern: 'Fan', beams: 11, spread: 90, tilt: -4, rate: .15, bright: .6, pulse: .15 })
const TRIANGLES = look('Triangles', 'The triangles on the containers light up one after the other, stay, and go out in the same order, all in 16 beats. The rest glows low and holds still.', 1.3, { rest: .45, pole: .45, figure: 2.2, edge: 1.2 }, (p, beat, { pulse }) => { if (p.role === 'pole') return legs(pulse, .4); if (p.role !== 'figure') return 1; const at = beat % 16; return .05 + 1.2 * smooth(p.nest, p.nest + 1, at) * (1 - smooth(11 + p.nest, 12 + p.nest, at)) }, .8, { pattern: 'Scissors', beams: 9, spread: 80, tilt: -4, rate: .1, bright: .6, pulse: .15 })
const WINGS = look('Wings', 'Light opens from the middle of the dark stage to both sides, once in 8 beats.', 1.4, { pole: .45, tree: 1.8, garland: 1.2, figure: 1.2 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : still(p) ? 1 : .06 + 1.6 * band(beat, 8, ASIDE(p) * .8, .19), .8, { pattern: 'Wave', beams: 13, spread: 95, tilt: -4, rate: .12, bright: .6, pulse: .15 })
const RAIN = look('Rain of light', 'Light falls from the roof through star, flowers, trees and triangles, once in 8 beats. The rest glows low and holds still.', 1.3, { rest: .45, pole: .45, garland: 1.3, tree: 3, flower: 1.2, figure: 1.3 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : p.role === 'garland' || p.role === 'tree' || p.role === 'flower' || p.role === 'figure' ? .06 + 1.6 * band(beat, 8, .8 * (1 - UP(p)) + hash(p.zone === 'left' ? 1 : p.spiral + 2) * .2, .18) : 1, .8, { pattern: 'Cross', beams: 10, spread: 85, tilt: -6, rate: .1, bright: .6, pulse: .15 })
const PINWHEELS = look('Pinwheels', 'In every flower three curved arms turn like a pinwheel, once round in 16 beats, and each flower turns against the next. The rest glows low and holds still.', 1.5, { rest: .45, pole: .5, flower: 2.4 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : p.role === 'flower' ? .04 + 1.2 * smooth(.45, .85, wave(3 * ((other(p) ? 1 - p.ang : p.ang) - beat / 16) + 1.1 * p.rad)) : 1, .8, { pattern: 'Fan', beams: 9, spread: 80, tilt: -4, rate: .12, bright: .6, pulse: .15 })
// Peak: the whole stage moves as one
const FULL_STAGE = look('Full stage', 'The brightest look. Rings of light spread from the sign over the whole stage, once in 8 beats.', 1.9, { flower: 1.05, tree: 1.8 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : still(p) ? 1 : .2 + 1.3 * band(beat, 8, OUT(p) * 1.2 + (p.role === 'flower' ? .45 * p.rad : 0) /* so that the ring can be seen to open in every flower */, .22), 1.1, { pattern: 'Cone', beams: 20, spread: 85, tilt: -4, rate: .2, turn: 6, bright: 1, pulse: .2 })
const GREAT_STAR = look('Great star', 'Two bright lights run along the star, once in 8 beats. The rest steps back and holds still.', 2, { rest: .6, garland: 1.5, flower: .6 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : p.role === 'garland' ? .1 + 2 * band(beat, 8, p.s / STAR * 2, .2) : 1, 1.05, { pattern: 'Scissors', beams: 18, spread: 105, tilt: -4, rate: .16, bright: 1, pulse: .2 })
const CROSSING = look('Crossing', 'Two bands of light, one from each side, cross in the middle of the stage, once in 8 beats.', 2, { garland: 1.2, figure: 1.3, tree: 1.8 }, (p, beat, { pulse }) => p.role === 'pole' ? legs(pulse, .4) : still(p) ? 1 : .12 + 1.1 * band(beat, 8, ACROSS(p), .15) + 1.1 * band(beat, 8, 1 - ACROSS(p), .15), 1.1, { pattern: 'Cross', beams: 18, spread: 100, tilt: -4, rate: .18, bright: 1, pulse: .2 })
const FIRST_LIGHT: LiveLook = { ...look('First light', 'A sunrise. The whole stage swells very slowly, once in 64 beats, in violet, coral and gold of its own until you pick other colours.', .9, { garland: .7, cloud: 1.6 }, (p, beat) => breath(beat, 64, .5, p.z * .035), .7), colours: [[.5, .24, .9], [1, .42, .3], GOLD] }

const add = (o: number[], main: number, second: number, light: number) => { o[0] += main; o[1] += second; o[2] += light }
const STEADY: Record<string, number> = { under: .7, uplight: .8, umbrella: .8, fill: .7, tree: .22, edge: .22 }
/** While an accent plays, what does not belong to it falls to a third, which is about an eighth of its light. The sign and the light at the DJ stay. Our own guess, to be tried on the real stage. */
const only = (...roles: string[]) => (p: any) => roles.includes(p.role) || p.role === 'outline' || p.role === 'fill' || still(p) ? 1 : .33
const live: LivePlan = {
  levels: [
    { name: 'Rest', about: 'Arriving, talking, the end of a song. No beat in the light, no laser', looks: [EMBERS, FIREFLIES] },
    { name: 'Groove', about: 'People dance. The legs of the pyramid keep the beat, and one slow movement leads', looks: [LANTERNS, TIDE, SAP, CAROUSEL, SPIRALS] },
    { name: 'Lift', about: 'More light. The star or the triangles lead, or light goes through the whole stage', looks: [STAR_RISES, WINGS, TRIANGLES, RAIN, PINWHEELS] },
    { name: 'Peak', about: 'The whole stage moves as one, for a few minutes', looks: [FULL_STAGE, GREAT_STAR, CROSSING] },
  ],
  moments: [ // the first one also comes with a break in the music
    { name: 'Break', about: 'The beat is gone: clouds, star and a wide sheet of laser light, slow', look: OPEN_SKY, more: [DEEP_WATER], level: 0 },
    { name: 'Sunrise', about: 'First light, soft and warm, with colours of its own', look: FIRST_LIGHT, level: 1 },
  ],
  moods: MOODS,
  wears: 'The first colour is on the legs of the pyramid, the star, the sign and the middle of the flowers, the second on the rims of the flowers, the trees and the triangles, the third in a few highlights.',
  accents: [ // the first one also goes with a drop
    { name: 'Pulse', about: 'A ring of light from the middle outwards', beats: 5, f(p, age, o) { add(o, 0, 0, .9 * comet(age * 5 - p.r, 2) * (1 - smooth(3, 5, age))) } },
    { name: 'Star', about: 'The whole star lights up and fades, and a comet runs round it. The rest steps back', beats: 6, rest: only('garland'), f(p, age, o) { if (p.role === 'garland') add(o, 0, 0, .8 * smooth(0, .2, age) * (1 - smooth(1, 6, age)) + 1.2 * comet(age * 12 - p.s, 4)) } },
    { name: 'Sign', about: 'The sign lights up and fades, and the rest steps back', beats: 4, rest: only(), f(p, age, o) { if (p.role === 'outline' || p.role === 'fill') add(o, 0, 0, exp(-age * 1.3) * (1 - smooth(3, 4, age))) } },
    { name: 'Flowers', about: 'In all flowers eight petals of light burst open from the middle, and the rest steps back', beats: 5, rest: only('flower', 'tree'), f(p, age, o) { if (p.role === 'flower' || p.role === 'tree') add(o, 0, (p.role === 'tree' ? .4 : p.rad < 1.4 * smooth(0, 1.5, age) * (.75 + .25 * Math.cos(16 * Math.PI * p.ang)) ? 1 : 0) * smooth(0, .3, age) * (1 - smooth(1.5, 5, age)), 0) } },
  ],
  build(p, k) { // the light climbs up the legs of the pyramid, and all else steps back
    const rest = p.role === 'pole' ? 1 - p.u <= k ? 3.5 : .12 : STEADY[p.role] ? 1 - .5 * k : 1 - .94 * k; return 1 + (rest - 1) * smooth(0, .12, k)
  },
  last(p, o) { // only the sign and the tips of the pyramids
    o[0] = o[1] = o[2] = 0; if (p.role === 'outline' || p.role === 'fill') o[0] = .8; else if (p.role === 'pole') o[2] = 1 - smooth(.08, .2, p.u)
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
  themes, live, desk, flight, opening,
}
