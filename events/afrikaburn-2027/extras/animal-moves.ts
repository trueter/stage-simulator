// How the animals between the people run, fly and dance. The Unreal app has the same in Source/StageSimulator/Animals.h, number by number, and a test compares the two.
// Places are in metres, x to the audience's right, y up, z towards the audience. An animal looks towards -z until it turns.
import { ANIMALS, EACH, painted } from './animal-shapes.ts'
import type { DANCES } from './animal-shapes.ts'

type Point = [x: number, z: number]
type Dance = keyof typeof DANCES
type Step = 'trot' | 'hop' | 'fly'
/** Where nobody can walk, and the way round it: from crowd.ts. */
export interface Ways {
  blocked(x: number, z: number): boolean;
  way(ax: number, az: number, bx: number, bz: number): Point[];
}
export interface Eye { x: number; y: number; z: number }

/** So many can be there at once, and so many cells of four numbers describe one of them: 0 to 3 the joints from PITCH to the last foot, 4 the light of their LEDs, 5 ears and tail, 6 to 10 their colours, 11, 12, 14 and 15 the way of the rainbow, 13 place, turn and size, 16 and 17 how high the rainbow is. The page adds how the lights reach them. */
export const MOST = 16, CELLS = 21, LIT = 18
const TRAIL = 8

/** Angles in radians, lengths in metres for an animal of size 1. The feet are front left, front right, back left and back right, and stay where they are told to, whatever the body does. Only those of an animal that flies go along with it. */
const PITCH = 0, ROLL = 1, LIFT = 2, SQUASH = 3, NOD = 4, TURN = 5, TILT = 6, EARS_BACK = 7, FOOT = 8, EAR_LEFT = 16, EAR_RIGHT = 17, TAIL_UP = 18, TAIL_SWING = 19, SPIN = 20, JOINTS = 21
type Pose = Float64Array
const { sin, cos, abs, min, max, floor, hypot, atan2, PI } = Math, up = (v: number) => max(0, v), part = (v: number) => v - floor(v)
const foot = (j: Pose, i: number, z: number, high: number) => { j[FOOT + i * 2] = z; j[FOOT + i * 2 + 1] = high }
const blend = (j: Pose, other: Pose, to: number) => { for (let i = 0; i < JOINTS; i++) j[i] += (other[i] - j[i]) * to }
/** The short legs of one that flies: front and back against each other, and left a little after right. phase: 1 for each time. */
const tread = (j: Pose, i: number, phase: number) => { const way = (phase + (i < 2 ? 0 : .5) + (i % 2 ? 0 : .12)) * PI * 2; foot(j, i, (i < 2 ? -.045 : .045) + .075 * sin(way), .055 + .03 * cos(way)) }
/** An ear stands up for one beat and hangs down for the next. */
const flips = (s: number) => 2.1 * (1 - min(1, max(0, .5 + 1.4 * s)))

/** t counts beats. k is the animal's own number from 0 to 1. */
function dance(what: Dance, t: number, k: number): Pose {
  const s = sin(t * PI), slow = sin(t * PI * .5), bob = cos(t * PI * 2), hop = abs(s), j = new Float64Array(JOINTS)
  j[TAIL_SWING] = .7 * slow
  switch (what) {
    case 'beckon': { // sits, and one paw waves
      const paw = k < .5 ? 0 : 1
      j[PITCH] = .72; j[LIFT] = -.11; j[NOD] = -.6 + .07 * bob; j[TILT] = .17 * slow; j[TAIL_UP] = -.9
      foot(j, paw, -.12, .43 + .08 * sin(t * PI * 2)); foot(j, 1 - paw, .05, 0); foot(j, 2, -.07, 0); foot(j, 3, -.07, 0); break
    }
    case 'leap': { // up with all four feet, on every beat
      const high = .19 * hop, low = .05 * (1 - hop) * (1 - hop)
      j[LIFT] = high - low; j[SQUASH] = -3 * low; j[PITCH] = .28 * sin(t * PI * 2); j[NOD] = -.12 * sin(t * PI * 2); j[TURN] = .3 * slow; j[EARS_BACK] = .5 * hop; j[TAIL_UP] = .3 - .5 * hop
      for (let i = 0; i < 4; i++) foot(j, i, (i < 2 ? -.07 : .08) * hop, high)
      j[EAR_LEFT] = j[EAR_RIGHT] = .45 * (1 - hop); break
    }
    case 'sit': // sits up, boxes with its paws, and the ears flip in turns
      j[PITCH] = .78; j[LIFT] = -.075; j[ROLL] = .07 * s; j[NOD] = -.62 + .08 * bob; j[TILT] = .1 * slow; j[TURN] = .25 * slow
      foot(j, 0, .01, .2 + .07 * s); foot(j, 1, .01, .2 - .07 * s); foot(j, 2, -.05, 0); foot(j, 3, -.05, 0)
      j[EAR_LEFT] = flips(s); j[EAR_RIGHT] = flips(-s); break
    case 'twist': { // jumps with a twist, as happy rabbits do
      const high = .27 * hop
      j[LIFT] = high - .04 * (1 - hop); j[ROLL] = .32 * s; j[SPIN] = .75 * s; j[TURN] = -.4 * s; j[PITCH] = .3 * sin(t * PI * 2); j[EARS_BACK] = .3 + .4 * hop
      for (let i = 0; i < 4; i++) foot(j, i, (i < 2 ? -.04 : .1) * hop, high)
      j[EAR_LEFT] = .3 + .5 * up(s); j[EAR_RIGHT] = .3 + .5 * up(-s); break
    }
    case 'float': // treads the air, up on every beat, and its head comes after
      j[LIFT] = .045 * bob; j[PITCH] = .05 * sin(t * PI * 2); j[ROLL] = .1 * slow; j[NOD] = -.1 * cos(t * PI * 2 - .9); j[TILT] = .12 * s; j[EARS_BACK] = .1; j[TAIL_UP] = -.2 + .1 * bob
      for (let i = 0; i < 4; i++) tread(j, i, t)
      break
    case 'swing': // rocks like a boat
      j[LIFT] = .1 * abs(slow) - .05; j[PITCH] = .34 * sin(t * PI * .5 + .8); j[ROLL] = .16 * s; j[NOD] = -.6 * j[PITCH]; j[TURN] = .2 * s; j[EARS_BACK] = .15; j[TAIL_UP] = -.2 - j[PITCH]
      for (let i = 0; i < 4; i++) tread(j, i, t * .5)
      break
    default: // kneads the ground with its front paws
      j[LIFT] = -.015 + .015 * bob; j[ROLL] = .07 * s; j[NOD] = .1 * bob; j[TILT] = .17 * s; j[TURN] = .3 * sin(t * .5 + k * 6); j[TAIL_UP] = .15
      foot(j, 0, -.05 * up(s), .11 * up(s)); foot(j, 1, -.05 * up(-s), .11 * up(-s))
      j[EAR_LEFT] = .3 * up(s); j[EAR_RIGHT] = .3 * up(-s)
  }
  return j
}

/** Metres from one step with a foot to the next one with the same. v: metres a second. In the air it only says how fast the feet go. */
const stride = (step: Step, v: number) => step === 'trot' ? .32 + .16 * v : .5 + .22 * v

/** phase: of the step, 1 for each. long: the stride, for an animal of size 1. A foot on the ground goes back as fast as the animal goes ahead, so it does not slide. */
function walk(step: Step, phase: number, long: number): Pose {
  const j = new Float64Array(JOINTS), trots = step === 'trot'
  if (step === 'fly') {
    const goes = sin(phase * PI * 2); for (let i = 0; i < 4; i++) tread(j, i, phase)
    j[LIFT] = .018 * goes; j[PITCH] = .03 * cos(phase * PI * 2); j[NOD] = -.05 * goes; j[EARS_BACK] = .45; j[TAIL_UP] = -.45; j[TAIL_SWING] = .25 * sin(phase * PI); return j
  }
  const down = trots ? .5 : .35, after = trots ? [0, .5, .5, 0] : [.2, .24, 0, .02] // down: so much of a step a foot is on the ground
  for (let i = 0; i < 4; i++) {
    const at = part(phase + after[i]), k = (at - down) / (1 - down)
    if (at < down) foot(j, i, (at / down - .5) * down * long, 0); else foot(j, i, (.5 - k * k * (3 - 2 * k)) * down * long, (trots ? .08 : .15) * sin(k * PI))
  }
  const round = phase * PI * 2
  if (trots) { j[LIFT] = .014 * sin(round * 2); j[ROLL] = .05 * sin(round); j[PITCH] = .03 * cos(round * 2); j[NOD] = .06 * sin(round * 2); j[EARS_BACK] = .3; j[TAIL_UP] = -.35; j[TAIL_SWING] = .35 * sin(round); return j }
  // Pushed off by the back feet at .35, it flies until the front feet land at .8
  const at = part(phase - .35), fly = min(1, at / .45), land = max(0, (at - .45) / .55), rises = sin(fly * PI)
  j[LIFT] = .15 * rises - .03 * sin(land * PI); j[PITCH] = .32 * cos(fly * PI) + .64 * land * land * (3 - 2 * land); j[NOD] = -.7 * j[PITCH]; j[EARS_BACK] = .85 - .35 * rises; j[EAR_LEFT] = j[EAR_RIGHT] = .25 * rises; return j
}

const CELL = .3, SIDE = 420, HALF = CELL * SIDE / 2, MIDDLE_Z = 6 // the walking map, as in crowd.ts
// oxlint-disable-next-line oxc/approx-constant -- Animals.h uses the same, and a test compares the two
const SLANTED = 1.414
const cellAt = (x: number, z: number) => { const i = floor((x + HALF) / CELL), j = floor((z - MIDDLE_Z + HALF) / CELL); return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i }
/** Seconds of its way that the rainbow is long, metres that are added to it, and how many there are when the animal stays where it is and nothing is behind it. */
const REMEMBERS = .9, BEHIND = .4, STREAMS = 1.5
/** Metres: so high it may fly below the tent and other things, at OVER nobody is in its way, and RISES says how much higher it may be with every metre from the tent. */
const UNDER = 1, OVER = 1.95, RISES = .4

const somebody = () => ({
  on: false, leaves: false, stays: false, // stays: is where it wanted to go
  x: 0, z: 0, goesX: 0, goesZ: 0, vx: 0, vz: 0, speed: 0, yaw: 0, walks: 0, phase: 0, grown: 0, stay: 0, next: 0, mix: 1, slow: 0,
  size: 1, k: 0, pace: 1, lag: 0, room: 0, // room: metres to the nearest person when it came here
  y: 0, goesY: 0, vy: 0, bank: 0, long: STREAMS, // how high it flies, how far it leans into a turn, and how long its rainbow can be where it stays
  middleX: 0, middleZ: 0, round: 0, angle: 0, // the circle that it runs in, 0 metres wide if it doesn't
  now: 'knead' as Dance, was: 'knead' as Dance,
  path: [] as Point[], // empty: none yet
  ways: [] as { time: number; x: number; y: number; z: number }[], // where its back has just been
})
type Animal = ReturnType<typeof somebody>

/** How far it is from each cell of the walking map to the next one that is covered, in cells: once from the top left, once back. */
function distances(covered: Uint8Array): Float32Array {
  const above = Float32Array.from(covered, v => v ? 0 : 1e3)
  for (const way of [-1, 1]) for (let n = 0; n < SIDE * SIDE; n++) {
    const c = way < 0 ? n : SIDE * SIDE - 1 - n, i = c % SIDE, j = floor(c / SIDE), beside = i + way >= 0 && i + way < SIDE, across = i - way >= 0 && i - way < SIDE, next = j + way >= 0 && j + way < SIDE
    if (beside) above[c] = min(above[c], above[c + way] + 1)
    if (next) above[c] = min(above[c], above[c + way * SIDE] + 1)
    if (beside && next) above[c] = min(above[c], above[c + way * SIDE + way] + SLANTED)
    if (across && next) above[c] = min(above[c], above[c + way * SIDE - way] + SLANTED)
  }
  return above
}

/** An island: x, z and radius, as in Island. */
export type Beach = readonly [x: number, z: number, radius: number]

/** covered: not 0 for every cell of the walking map where something hangs or stands above the heads of the people, such as the tent. */
export function herd(spots: readonly { x: number; z: number }[], [focusX, focusZ]: Point, ways: Ways, covered: Uint8Array) {
  const above = distances(covered), all: Animal[] = Array.from({ length: MOST }, somebody), table = new Float32Array(MOST * CELLS * 4)
  let seed = 20262027, time = 0, wait = 0, began = false, changed = true, planned = false // planned: one has looked for its way in this frame
  const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647
  let worn = 0, beach: Beach | null = null // the theme, see WEARS, and the island that it stands on
  /** On an island: not further out than its beach. As for the people. */
  const ashore = (x: number, z: number): Point => { if (!beach) return [x, z]; const [mx, mz, r] = beach, k = (r * .9 - 1) / max(hypot(x - mx, z - mz), 1e-6); return k >= 1 ? [x, z] : [mx + (x - mx) * k, mz + (z - mz) * k] }
  const kind = (i: number) => i % EACH + worn * EACH, flies = (i: number) => ANIMALS[kind(i)].step === 'fly', solid = (x: number, z: number) => cellAt(x, z) >= 0 && ways.blocked(x, z)
  /** How high it may fly there. Things that hang begin above 1.95 m, and a cat is not .9 m tall. */
  const ceiling = (x: number, z: number) => { const c = cellAt(x, z); return c < 0 ? 4 : UNDER + RISES * max(0, above[c] * CELL - .9) }
  /** Low between the people, or over their heads. Below the tent it can only be low. */
  const height = () => chance() < .45 ? .4 + .55 * chance() : 2.1 + 1.1 * chance()
  const isFree = (x: number, z: number) => { if (beach && hypot(x - beach[0], z - beach[1]) > beach[2] * .9 - 1) return false; for (const dx of [-.3, 0, .3]) for (const dz of [-.3, 0, .3]) if (cellAt(x + dx, z + dz) < 0 || ways.blocked(x + dx, z + dz)) return false; return true }

  /** Somewhere among the people, or on the open plain around them, with as much room as can be found. */
  function choose(a: Animal, people: readonly Point[]) {
    const open = chance() < .45; let best = -1
    for (let n = 0; n < 14; n++) {
      const s = spots[floor(chance() * (spots.length - 1))], way = chance() * 2 * PI, far = open ? 2 + 5 * chance() : .7 * chance(), x = s.x + sin(way) * far, z = s.z + cos(way) * far
      if (!isFree(x, z)) continue
      let room = 3; for (const [px, pz] of people) room = min(room, hypot(px - x, pz - z))
      for (const other of all) if (other !== a && other.on) room = min(room, hypot(other.goesX - x, other.goesZ - z) - .4)
      if (room <= best) continue
      best = a.room = room; a.goesX = x; a.goesZ = z; if (!open && room > .8) break
    }
    a.stays = false; a.path = []; a.round = 0
  }
  function elsewhere(a: Animal, i: number, people: readonly Point[]) { choose(a, people); if (flies(i)) a.goesY = height() }
  const gate = (): Point => { const way = .15 + 2.8 * chance(), far = 46 + 8 * chance(); return ashore(cos(way) * far, MIDDLE_Z + sin(way) * far) }
  /** Half towards the booth, so that the audience sees it from the side. */
  const facing = (a: Animal) => atan2((a.x - focusX) * .55, a.z - focusZ) + (a.k < .5 ? -1 : 1) * (.5 + .9 * abs(a.k - .5) * 2)

  /** Its colours. */
  function dress(i: number) {
    const { coats } = ANIMALS[kind(i)], paint = painted(coats[floor(i / EACH) % coats.length]);
    [6, 7, 8, 9, 10, 4].forEach((cell, c) => { for (let k = 0; k < 3; k++) table[(i * CELLS + cell) * 4 + k] = paint[c * 3 + k] })
  }
  function come(i: number, people: readonly Point[]) {
    const { size, speed: [slowest, fastest] } = ANIMALS[kind(i)], a = all[i] = somebody()
    a.on = true; a.k = chance(); a.size = size * (.9 + .2 * chance()); a.pace = slowest + (fastest - slowest) * chance(); a.lag = (chance() - .5) * .16; a.phase = chance(); a.goesX = a.goesZ = 1e6 // not in the way of itself
    elsewhere(a, i, people)
    if (a.goesX > 1e5) { a.goesX = spots[0].x; a.goesZ = spots[0].z }
    if (began) { [a.x, a.z] = gate(); a.yaw = atan2(a.x - a.goesX, a.z - a.goesZ); a.y = a.goesY } else { // at the start they are simply there
      a.x = a.goesX; a.z = a.goesZ; a.yaw = facing(a); a.grown = 1; a.y = min(a.goesY, ceiling(a.x, a.z)); arrive(a, i); a.stay *= chance()
    }
    dress(i); wait = .4 + 1.6 * chance(); changed = true
  }
  function leave(a: Animal) { a.leaves = true; a.stays = false; [a.goesX, a.goesZ] = gate(); a.path = []; a.round = 0 }
  function arrive(a: Animal, i: number) {
    a.stays = true; a.path = []; a.stay = 7 + 14 * chance(); if (flies(i)) a.stay *= .55 // it is there to fly
    perform(a, i); a.was = a.now
  }
  /** Goes on with another dance. */
  function perform(a: Animal, i: number) {
    const { dances } = ANIMALS[kind(i)]; a.was = a.now
    for (let n = 0; n < 4 && (a.now === a.was || !n); n++) a.now = dances[floor(chance() * (dances.length - 1) + .5)]
    a.mix = 0; a.next = 4 + 6 * chance(); a.round = 0; if (a.now !== 'circle') return
    // It runs round a place beside it, if there is room
    const wide = min(flies(i) ? 1.3 : .8, (a.room - .35) / 2), side = a.k < .5 ? 1 : -1; a.middleX = a.x + cos(a.yaw) * wide * side; a.middleZ = a.z - sin(a.yaw) * wide * side
    let free = wide > .4; for (let n = 0; n < 8; n++) free = free && isFree(a.middleX + sin(n * .7854) * wide, a.middleZ + cos(n * .7854) * wide)
    if (!free) a.now = dances[0]; else { a.round = wide * side; a.angle = atan2(a.x - a.middleX, a.z - a.middleZ) }
  }

  function move(i: number, dt: number, beat: number, people: readonly Point[], eye: Eye) {
    const a = all[i], { step } = ANIMALS[kind(i)]; a.grown = min(1, a.grown + dt)
    let vx = 0, vz = 0, pushX = 0, pushZ = 0; const far = hypot(a.goesX - a.x, a.goesZ - a.z)
    if (a.leaves && far < 1.5) { a.grown -= dt * 3; if (a.grown <= 0) { a.on = false; changed = true } }
    if (!a.stays) { // on the way
      if (!a.path.length && !planned) { planned = true; a.path = ways.way(a.x, a.z, a.goesX, a.goesZ) }
      if (a.path.length) {
        while (a.path.length > 1 && hypot(a.path[0][0] - a.x, a.path[0][1] - a.z) < .4) a.path.shift()
        const [x, z] = a.path[0], d = hypot(x - a.x, z - a.z) + 1e-3, v = a.pace * min(1, far / .7 + .2); vx = (x - a.x) / d * v; vz = (z - a.z) / d * v
      }
      a.slow = hypot(a.vx, a.vz) < .3 ? a.slow + dt : 0
      if (!a.leaves && (far < .3 || (a.slow > 1.5 && far < 1.2))) arrive(a, i) // near enough is good enough
      else if (a.slow > 1.5) { a.slow = 0; if (a.leaves) a.path = []; else elsewhere(a, i, people) } // held up: somewhere else, or another way
    } else {
      let x = a.goesX, z = a.goesZ, pull = .8
      if (a.round) {
        const v = min(1.5, a.pace), way = a.round > 0 ? 1 : -1; a.angle += v / a.round * dt
        x = a.middleX + sin(a.angle) * abs(a.round); z = a.middleZ + cos(a.angle) * abs(a.round); vx = cos(a.angle) * v * way; vz = -sin(a.angle) * v * way; pull = 2
      }
      vx += (x - a.x) * pull; vz += (z - a.z) * pull; a.stay -= dt; if (a.stay < 0) elsewhere(a, i, people)
    }

    // Round the people, each other and the camera, and never through a wall
    const avoid = (x: number, z: number, near: number, strong: number) => {
      const dx = a.x - x, dz = a.z - z; if (abs(dx) >= near || abs(dz) >= near) return
      const d = hypot(dx, dz) + 1e-3; if (d >= near) return
      const f = (near - d) * strong / d, aside = a.stays ? 0 : -dz * vx + dx * vz > 0 ? .8 : -.8 // on the way it goes past on the side where it already is
      pushX += (dx - dz * aside) * f; pushZ += (dz + dx * aside) * f
    }
    if (a.y < OVER) for (const [x, z] of people) avoid(x, z, .62, a.stays ? 2.5 : 6)
    for (const other of all) if (other !== a && other.on && abs(other.y - a.y) < .9) avoid(other.x, other.z, .8, 3)
    if (eye.y < a.y + 1.8 && eye.y > a.y - 1) avoid(eye.x, eye.z, 1.1, 5)
    a.vx += (vx + pushX - a.vx) * min(1, dt * 7); a.vz += (vz + pushZ - a.vz) * min(1, dt * 7)
    const limit = min(1, 3 / (hypot(a.vx, a.vz) + 1e-3)); let x = a.x + a.vx * limit * dt, z = a.z + a.vz * limit * dt
    if (solid(x, z) && !solid(a.x, a.z)) { if (!solid(x, a.z)) z = a.z; else if (!solid(a.x, z)) x = a.x; else { x = a.x; z = a.z } }
    if (dt > 0) { const v = hypot(x - a.x, z - a.z) / dt; a.speed += (v - a.speed) * min(1, dt * 10); a.walks += (min(1, max(0, (v - .15) / .35)) - a.walks) * min(1, dt * 8); a.phase += v * dt / stride(step, a.speed) }
    a.x = x; a.z = z
    if (flies(i)) { // up and down, a little like on waves. It looks ahead, to be low enough when it comes to the tent
      const wave = .09 * sin(time * 1.3 + a.k * 40), to = min(a.goesY, ceiling(x, z), ceiling(x + a.vx * .5, z + a.vz * .5)) + wave
      a.vy += (min(1.2, max(-1.2, (to - a.y) * 2)) - a.vy) * min(1, dt * 5); a.y += a.vy * dt
    }
    const wish = a.walks > .5 ? atan2(-a.vx, -a.vz) : facing(a), off = atan2(sin(wish - a.yaw), cos(wish - a.yaw))
    a.yaw += off * min(1, dt * (a.walks > .5 ? 8 : 3)); a.bank += (min(1, max(-1, off * 1.6)) * a.walks - a.bank) * min(1, dt * 5)

    // The dance, blended with the last one and with running
    if (a.stays && (a.next -= dt) < 0) perform(a, i)
    a.mix = min(1, a.mix + dt / .5); const t = beat + a.lag, j = dance(a.now, t, a.k)
    if (a.mix < 1) blend(j, dance(a.was, t, a.k), 1 - a.mix * a.mix * (3 - 2 * a.mix))
    if (a.walks > .001) blend(j, walk(step, a.phase, stride(step, a.speed) / a.size), a.walks)
    if (flies(i)) { j[PITCH] += .8 * atan2(a.vy, max(a.speed, 1)); j[ROLL] += a.bank } // its nose goes where it flies, and it leans into a turn

    const turned = a.yaw + j[SPIN], size = a.size * a.grown * a.grown * (3 - 2 * a.grown), backX = sin(turned), backZ = cos(turned), at = i * CELLS * 4
    for (let n = 0; n < 16; n++) table[at + n] = j[n]
    for (let n = 0; n < 4; n++) table[at + 20 + n] = j[EAR_LEFT + n]
    table[at + 27] = sin(t * PI); table[at + 31] = a.y; table[at + 35] = flies(i) ? 1 : 0; table[at + 52] = a.x; table[at + 53] = a.z; table[at + 54] = turned; table[at + 55] = size

    // The way of the rainbow. It streams out behind an animal that stays in one place, as far as nobody is there
    if (flies(i)) {
      let free = STREAMS
      if (a.y < OVER) {
        for (const [px, pz] of people) { const dx = px - a.x, dz = pz - a.z, along = dx * backX + dz * backZ; if (along > .2 && abs(dx * backZ - dz * backX) < .35) free = min(free, along - .4) }
        for (let d = .4; d < free + .2; d += .2) if (solid(a.x + backX * d, a.z + backZ * d)) free = d - .3
      }
      a.long += (max(.5, free) - a.long) * min(1, dt * 3)
    }
    const trails = (flies(i) ? a.long + (BEHIND - a.long) * a.walks : BEHIND) * size, { ways: been } = a
    if (dt > 0 || !been.length) been.push({ time, x: a.x + backX * .17 * size, y: a.y + j[LIFT] * .5 * size, z: a.z + backZ * .17 * size })
    let old = 0; while (old + 1 < been.length && been[old + 1].time < time - REMEMBERS) old++
    been.splice(0, old); let from = been.length - 1
    for (let n = 0; n < TRAIL; n++) {
      const share = n / (TRAIL - 1), when = time - share * REMEMBERS; while (from > 0 && been[from].time > when) from--
      const one = been[from], two = been[min(from + 1, been.length - 1)], k = two.time > one.time ? min(1, max(0, (when - one.time) / (two.time - one.time))) : 0, to = at + [11, 12, 14, 15][n >> 1] * 4 + n % 2 * 2
      table[to] = one.x + (two.x - one.x) * k + backX * share * trails; table[to + 1] = one.z + (two.z - one.z) * k + backZ * share * trails; table[at + 64 + n] = one.y + (two.y - one.y) * k
    }
  }

  return {
    /** A row for each animal, CELLS times four numbers. */
    table, all, kind,
    /** dt: seconds, 0 while time stands still. beat: how many beats they have danced. share: how many of them are out, from 0 to 1. people: where they are, whom they run round. eye: the camera, which they make way for. */
    update(dt: number, beat: number, share: number, people: readonly Point[], eye: Eye) {
      const want = floor(MOST * min(1, max(0, share)) + .5); time += dt; wait -= dt; planned = false
      for (let i = 0; i < MOST; i++) {
        if (i < want && !all[i].on && (!began || wait <= 0)) come(i, people)
        const a = all[i]; if (a.on && !a.leaves && i >= want) leave(a)
        if (a.on) move(i, dt, beat, people, eye); else table.fill(0, (i * CELLS + 13) * 4, (i * CELLS + 14) * 4)
      }
      began ||= want > 0
    },
    /** Another theme: each of them turns into its counterpart where it is, and goes on with what it does. */
    wear(theme: number) {
      if (theme === worn || theme < 0 || (theme + 1) * EACH > ANIMALS.length) return; const was = all.map((_, i) => ANIMALS[kind(i)].size); worn = theme
      all.forEach((a, i) => { if (a.on) { a.size *= ANIMALS[kind(i)].size / was[i]; dress(i) } }); changed = true
    },
    /** An island, or null for the plain. Nobody is left in the sea, or flies above it. */
    settle(isle: Beach | null) {
      if (isle === beach) return; beach = isle
      for (const a of all) {
        if (!a.on) continue; const [x, z] = ashore(a.x, a.z); if (x !== a.x || z !== a.z) { a.x = x; a.z = z; a.ways = [] }
        const to = ashore(a.goesX, a.goesZ); if (to[0] !== a.goesX || to[1] !== a.goesZ) { [a.goesX, a.goesZ] = to; a.round = 0 } if (!a.stays) a.path = []
      }
    },
    /** Whether one has come or gone since the last call, or all look different. */
    takeChanged() { const was = changed; changed = false; return was },
  }
}
export type Herd = ReturnType<typeof herd>
