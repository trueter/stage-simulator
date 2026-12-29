// How the main lights of Why Not could be wired: which strip follows which, where data, network and power run, and what nobody knows yet.
// A proposal of 30 December 2026. Only the strip numbers that say so are documented, everything else is assumed. facts.md and lighting-setup.md say more.
// The ways are worked out from the stage, so they move with its sizes. Codes begin with W and a second letter, so that none is also a code of the measured drawing.
import * as T from 'three'
import type { Vector3 } from 'three'
import { V } from '@stage/core'
import type { Drawing, DrawingLine, DrawingNames, DrawingRow as Row, DrawingSheet, DrawingSolid, Sizes, Stage } from '@stage/core'
import { drawing } from './drawing.ts'

/** How many pixels one output of the controller takes, says the stage lead, 30 December 2026. The Falcon's spec sheet says the same, at 20 pictures a second. A pixel can be many LEDs: 36 on the pyramids. */
export const PORT = 1024
const LINE_A = 0xe07a00, LINE_B = 0xc2187a, DATA = 0x0b7a6b, NETWORK = 0x1463d6, MAINS = 0xc62828
/** The strips of the two lines in the order in which the data runs through them. A pyramid stands for its four legs: down one, along the base, up the next, and the same again. */
const LEGS = { main: ['front_left', 'front_right', 'rear_right', 'rear_left'].map(l => `pyramid_${l}`), left: small('left'), right: small('right') }
function small(side: string) { return ['crowd_left', 'crowd_right', 'dj_right', 'dj_left'].map(l => `small_pyramid_${side}_${l}`) }
type Pyramid = keyof typeof LEGS
export const LINES: Record<'A' | 'B', (string | { legs: Pyramid })[]> = {
  A: ['star_01', { legs: 'main' }, 'star_02', 'star_03', 'star_04', 'star_05', 'star_06', 'star_07'],
  B: ['star_11', { legs: 'left' }, 'star_12', 'star_13', { legs: 'right' }, 'star_14', 'star_15', 'star_16'],
}

const long = (way: Vector3[]) => way.slice(1).reduce((sum, p, i) => sum + p.distanceTo(way[i]), 0)
/** The longest straight piece of a way, where its number stands. */
const piece = (way: Vector3[]): [Vector3, Vector3] => { const i = way.slice(1).reduce((best, p, i, all) => p.distanceTo(way[i]) > all[best].distanceTo(way[best]) ? i : best, 0); return [way[i], way[i + 1]] }
const pairs = (way: Vector3[]) => way.slice(1).flatMap((p, i) => [...way[i].toArray(), ...p.toArray()])

/** Every way and place of the plan. */
export function wires(st: Stage, S: Sizes) {
  const p = st.plan, strip = (id: string) => { const f = st.fixtures.find(f => f.id === id); if (!f) throw new Error(`The wiring needs the light ${id}, which the stage does not have.`); return { top: f.pts[0], end: f.pts.at(-1)!, pixels: f.px } }
  /** A place on the roof of a container: how far from its rear to its front corner, and how many metres in from the wall. */
  const n = V(Math.cos(p.th), 0, -Math.sin(p.th)), roof = (side: number, along: number, inwards: number) => { const rear = V(S.gapB / 2, S.cH, -p.dz), at = rear.lerp(V(S.gapF / 2, S.cH, 0), along).addScaledVector(n, inwards); at.x *= side; return at }
  const post = (side: number, front: boolean) => V(side * (front ? S.gapF : S.gapB) / 2, S.postH, front ? 0 : -p.dz), low = (v: Vector3, y = .03) => V(v.x, y, v.z)
  const legs = (which: Pyramid) => { const s = LEGS[which].map(strip); return { ways: s.map(l => [l.top, l.end]), hops: [[s[0].end, s[1].end], [s[2].end, s[3].end]], pixels: s.reduce((sum, l) => sum + l.pixels, 0) } }
  const pixels = (line: 'A' | 'B') => LINES[line].reduce((sum, one) => sum + (typeof one === 'string' ? strip(one).pixels : legs(one.legs).pixels), 0)
  const controller = roof(-1, .5, .73), a = S.aW / 2, front = p.deck1 + .35, desk = V(p.sx0 + .45, S.deckH, p.sz + .55)
  const supplies = [roof(-1, .12, 1.2), V(-a - .3, 0, p.az - a - .3), roof(1, .12, 1.2), V(p.sx0 - .9, 0, front), V(-p.sx0 + .9, 0, front)]
  const [rear, side] = [post(-1, false), post(-1, true)], up = (at: Vector3) => [V(controller.x, S.cH + .05, controller.z), V(at.x, S.cH + .05, at.z), at]
  return {
    strip, legs, pixels, controller, desk, supplies, rear, side, entry: V(-S.gapB / 2 + 1, .03, -p.dz - 2.2),
    data: [up(rear), up(side)],
    // beside the star, so that both can be seen
    network: [V(controller.x - .3, S.cH + .05, controller.z), V(side.x - .3, S.cH + .05, side.z - .3), V(side.x - .3, side.y - .08, side.z + .25), V(-p.sx0 - .25, S.sH - .1, p.sz - .3), V(desk.x, S.sH - .1, p.sz - .3), V(desk.x, S.deckH + .8, desk.z)],
    mains: [
      [low(supplies[1]), V(-1.2, .03, -p.dz - .4), V(S.gapB / 2 - .4, .03, -p.dz - .6), V(S.gapB / 2 - .4, S.cH, -p.dz - .6), supplies[2]],
      [supplies[2], roof(1, 1, 1.2), low(roof(1, 1, 1.2).add(V(.2, 0, .4))), V(p.hw + .5, .03, p.deck0 + .5), V(p.hw + .5, .03, front), low(supplies[3])],
      [low(supplies[3]), low(supplies[4])],
    ],
  }
}

function measure(st: Stage, S: Sizes): Row[] {
  const w = wires(st, S), O = V(0, 0, 0), flat = (a: Vector3, b: Vector3, only?: DrawingSheet[]): Row[4] => Object.fromEntries((only ?? ['plan', '3d']).map(s => [s, [a, b, O]]))
  const HEIGHTS = 'Measured in the model along a straight line. Real strips sag, and the heights C6, M2 and S3 in Planning are estimates.'
  const line = (key: 'A' | 'B'): Row[] => {
    let nr = 0; const rows: Row[] = [], code = () => `W${key}${++nr}`
    for (const one of LINES[key]) {
      if (typeof one === 'string') { const { top, end, pixels } = w.strip(one), label = st.fixtures.find(f => f.id === one)!.label.replace(/^Star (\d+): /, 'Star $1, '); rows.push([code(), label, 'est', `${pixels} pixels at 5 a metre. ${HEIGHTS}`, flat(top, end)]); continue }
      const { ways, hops, pixels } = w.legs(one.legs), main = one.legs === 'main', name = main ? 'Main pyramid' : `${one.legs === 'left' ? 'Left' : 'Right'} small pyramid`
      rows.push([code(), `${name}, each of four legs`, main ? 'given' : 'est', main ? `The notes plan four strips of 5 m with 20 pixels a metre, ${pixels} pixels together. A pixel is a group of 36 LEDs that show one colour, says the stage lead. Nobody has measured a leg yet, see M5 in Planning.` : `${pixels} pixels together, at 20 a metre. The length comes from the estimates S3 and D4 in Planning.`, flat(ways[1][0], ways[1][1], ['3d', 'front'])])
      rows.push([code(), `${name}, cable along the base from leg to leg, twice`, 'est', 'Down one leg, along the base, up the next leg, and the same again. No LEDs on this piece. Whether the data gets across it has to be tried, see Q6.', flat(hops[0][0], hops[0][1])])
    }
    return rows
  }
  const [toRear, toSide] = w.data.map(long), climb = S.postH - S.cH, whole = long(w.network), [m1, m2, m3] = w.mains.map(long), star = Math.max(...['star_12', 'star_13'].map(id => { const { top, end } = w.strip(id); return top.distanceTo(end) }))
  return [
    ['WA', `Line A, ${w.pixels('A')} of at most ${PORT.toLocaleString('en')} pixels, in this order`], ...line('A'),
    ['WB', `Line B, ${w.pixels('B')} of at most ${PORT.toLocaleString('en')} pixels, in this order`], ...line('B'),
    ['WD', 'Data wire, from the controller to the first LED'],
    ['WD1', 'To line A, at the left rear post', 'est', `Over the roof and ${climb.toFixed(2)} m up the post, where the star begins. Longer than both limits in WD3. LED strip that already begins at the foot of the post would leave ${(toRear - climb).toFixed(2)} m of data wire. A receiver at the post would solve it too.`, flat(w.controller, w.rear), toRear],
    ['WD2', 'To line B, at the left front post', 'est', `Over the roof and ${climb.toFixed(2)} m up the post. The same problem as WD1.`, flat(w.controller, w.side), toSide],
    ['WD3', 'Longest data wire that works', 'clash', 'ENTTEC advises 3 m at most. The stage lead plans with up to 4 m, from experience. Neither was tried with our strip and controller, see Q7.', {}, 3, '3.00 or 4.00'],
    ['WN', 'Network cable, from the light desk to the controller'],
    ['WN1', 'The whole way', 'est', `Up at the right small pyramid, along the star on the left side, and onto the container. ${HEIGHTS}`, flat(...piece(w.network)), whole],
    ['WN2', 'Length to buy, two pieces', 'est', `Our proposal: the whole way with about ${(35 - whole).toFixed(0)} m to spare, and a second cable beside it, because a cable that broke is hard to change up there. Black, not yellow.`, {}, 35],
    ['WP', 'Power, 24 V from five places'],
    ['WP1', 'Longest strip of the star, fed from both ends', 'est', `No LED is further than ${(star / 2).toFixed(1)} m from power then. ENTTEC says about 10 m for 24 V strip in general. Check the data sheet of ours, and measure it, see Q3.`, {}, star],
    ['WP2', 'Mains, from place 2 to place 3', 'est', 'Behind the booth and up onto the right container. Our proposal. The electrician decides about cable, protection and way.', flat(...piece(w.mains[0])), m1],
    ['WP3', 'Mains, from place 3 to place 4', 'est', 'Down from the container and along the right side. It crosses the way of the audience once, so it needs a cable ramp there or has to be buried. The electrician decides.', flat(...piece(w.mains[1])), m2],
    ['WP4', 'Mains, from place 4 to place 5', 'est', 'Under the front of the deck. The drawing shows it in front, or nobody would see it.', flat(w.supplies[3], w.supplies[4]), m3],
  ]
}

const box = (at: Vector3, wide: number, high: number, deep: number) => new T.BoxGeometry(wide, high, deep).translate(at.x, at.y + high / 2, at.z)
function solids(st: Stage, S: Sizes): DrawingSolid[] {
  const w = wires(st, S)
  return [...drawing.solids!(st, S), { geo: box(w.controller, .5, .3, .4), tone: 'controller' }, { geo: box(w.desk, .9, .8, .5), tone: 'desk' }, ...w.supplies.map(at => ({ geo: box(at, .4, .25, .3), tone: 'supply' }))]
}

function lines(st: Stage, S: Sizes): DrawingLine[] {
  const w = wires(st, S), strips = (key: 'A' | 'B') => LINES[key].flatMap(one => typeof one === 'string' ? pairs([w.strip(one).top, w.strip(one).end]) : w.legs(one.legs).ways.flatMap(pairs)), hops = (key: 'A' | 'B') => LINES[key].flatMap(one => typeof one === 'string' ? [] : w.legs(one.legs).hops.flatMap(pairs))
  return [
    { points: strips('A'), width: 3.4, color: LINE_A }, { points: hops('A'), width: 2, color: LINE_A, dash: .16 }, { points: strips('B'), width: 3.4, color: LINE_B }, { points: hops('B'), width: 2, color: LINE_B, dash: .16 },
    { points: w.data.flatMap(pairs), width: 2.4, color: DATA }, { points: pairs(w.network), width: 2.6, color: NETWORK }, { points: [w.entry, w.supplies[1]].flatMap(v => [v.x, .03, v.z]), width: 2.2, color: MAINS, dash: .3 }, { points: pairs([w.entry, V(w.entry.x - 1, .03, w.entry.z + .8), V(w.supplies[0].x, .03, w.supplies[0].z - 1.2), V(w.supplies[0].x, S.cH, w.supplies[0].z - 1.2), w.supplies[0]]), width: 2.2, color: MAINS, dash: .3 },
    { points: w.mains.flatMap(pairs), width: 2.2, color: MAINS, dash: .3 },
  ]
}

function names(st: Stage, S: Sizes): DrawingNames {
  const w = wires(st, S), at = (text: string, p: Vector3, y = 0, z = 0): [string, number, number, number] => [text, p.x, p.y + y, p.z + z]
  const all = (y: number, z: number) => [y ? at('Controller', w.controller, y) : at('Controller', w.controller.clone().add(V(-.95, 0, -.4))), at('Light desk', w.desk, y && y + .7, z && z + .15), ...w.supplies.map((p, i) => at(`24 V, place ${i + 1}`, p, y && y - .1, z)), at('Mains, place not known', w.entry, y && .2, -.35)]
  return { plan: [...all(0, .5), ['Audience', 0, 0, 5]], front: [at('Controller', w.controller, .55), at('Light desk', w.desk, 1.05)], side: [at('Light desk', w.desk, 1.05), ['Audience', 0, 1, 4.6]], '3d': [...all(.5, 0), ['Audience', 0, 0, 4.6]] }
}

export const wiring: Drawing = {
  called: 'wiring plan', date: '30 Dec 2026', measure, solids, lines, names,
  first: ['WD3', 'WD1', 'WD2', 'WP1', 'WN1'],
  tones: { ...drawing.tones, controller: 0x9fb4c6, desk: 0xa9c6f5, supply: 0xf0b0b0 }, parts: drawing.parts, box: drawing.box,
  legend: [{ name: 'Line A', color: LINE_A }, { name: 'Line B', color: LINE_B }, { name: 'From leg to leg, no LEDs', color: 0x5c6873, dash: true }, { name: 'Data wire', color: DATA }, { name: 'Network cable', color: NETWORK }, { name: 'Mains', color: MAINS, dash: true }],
  questions: [
    { code: 'Q1', ask: 'Do the strips of the star and of the pyramids have the same LED chip and the same voltage?', assumed: 'Yes, both 24 V, so that they can share one line. The notes say 24 V and do not name the chip. The plan for new lights is WS2811 at 24 V, which says nothing about strips we have.', how: 'Photograph the label on the reel or the print on both strips.' },
    { code: 'Q2', ask: 'Which controller do we use, and does it work?', assumed: 'One Falcon F16V5 with two outputs in use. It does 680 pixels on an output at 40 pictures a second, or 1,024 at 20.', how: 'Photograph its label, switch it on, and send it light data from MadMapper.' },
    { code: 'Q3', ask: 'How many watts does a metre of each strip draw at full white?', assumed: 'Nothing. Without it nobody can choose power supplies, fuses or cables.', how: 'Volts and amps at the start and at the end of the strip, as facts.md describes under "Measure a strip".' },
    { code: 'Q4', ask: 'Where does the mains power arrive, and how many volts and amps are there for the lights?', assumed: 'Behind the left container. No number is assumed.', how: 'Ask whoever organises power for the camp, and the electrician.' },
    { code: 'Q5', ask: 'How high are the container posts (C6), the main pyramid (M2) and the small pyramids (S3)?', assumed: '3.90, 5.10 and 3.75 m, read off a picture. Almost every length here depends on them.', how: 'Tape or laser measure from the ground to the top. If they are not built yet, the height that the builder plans.' },
    { code: 'Q6', ask: 'Does line B run without flicker, with all its pixels and the pieces of cable between the legs?', assumed: 'Yes, at about 20 pictures a second. The stage lead expects no trouble up to 1,024 pixels on one output.', how: 'Lay the strips out on the floor with cables as long as the real ones, and run a fast program for ten minutes. Write down the lengths.' },
    { code: 'Q7', ask: 'How long can the data wire from the controller to the first LED be?', assumed: '3 or 4 m, two opinions. The way in the model is longer than both.', how: 'Try 3, 4 and 5 m with the real controller and strip, and write down the cable and what the strip did.' },
    { code: 'Q8', ask: 'Does the computer with MadMapper stand at the light desk or on the container?', assumed: 'At the light desk, in the right small pyramid.', how: 'Whoever runs the lights decides. It changes what the network cable carries.' },
  ],
}
