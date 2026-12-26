// The animals that are about between the people in the app, such as cats that fly and bunnies: how each of them looks, and what it can do. The page doesn't have them.
// All have their joints in the same places, so one shader bends them all (Shaders/Animals.ush), and Source/StageApp/Animals.h makes them run and dance.
// To add one, write another function like cat() and put it into ANIMALS. Nothing else is needed, unless it gets a step or a dance of its own.
import * as T from 'three'
import { lightList } from '../../bridge/light-list.ts'
import { crowdData } from './crowd.ts'

type Rgb = [number, number, number]
/** What a part is made of. Top to extra are colours of the coat. LED shines in the colour of the animal's light, rainbow in that of its stripe. */
const PAINT = { fur: 0, top: 1, bottom: 2, detail: 3, extra: 4, led: 5, dark: 6, rainbow: 7 }
type Paint = keyof typeof PAINT
/** What a part moves with. The animal looks towards -z. On its left as seen from behind is -1, on the right 1. */
const BONES = { body: () => 0, head: () => 1, front: (s: number) => s < 0 ? 2 : 3, back: (s: number) => s < 0 ? 4 : 5, ear: (s: number) => s < 0 ? 6 : 7, tail: () => 8, trail: () => 9 }
/** In metres, for an animal of size 1, as in Animals.ush: where the legs begin. The ears turn at (±.06, .55, -.26), the head at (0, .38, -.2) and the tail at (0, .36, .22). */
const LEG = { x: .085, y: .24, front: -.15, back: .17 }
/** Whoever flies has dances for the air: its feet go along with its body. The others keep them on the ground. */
const STEPS = { trot: 0, hop: 1, fly: 2 }, DANCES = { knead: 0, beckon: 1, circle: 2, leap: 3, sit: 4, twist: 5, float: 6, swing: 7 }

interface Part { shape: T.BufferGeometry; bone: number; paint: Paint; along: number | ((x: number, y: number, z: number) => number); block: number }
interface Coat { top: number; bottom: number; fur: number; detail: number; extra: number; light: number }
export interface AnimalKind {
  name: string;
  size: number;
  step: keyof typeof STEPS;
  dances: (keyof typeof DANCES)[];
  /** Metres a second, the slowest and the fastest of them. */
  speed: [number, number];
  coats: Coat[];
  parts: Part[];
}

function sheet() {
  const parts: Part[] = []
  const add = (shape: T.BufferGeometry, bone: keyof typeof BONES, paint: Paint, { side = 0, along = 0, block = 0 }: { side?: number; along?: Part['along']; block?: number } = {}) => { parts.push({ shape, bone: BONES[bone](side), paint, along, block }) }
  return { parts, add }
}
const ball = (x: number, y: number, z: number, wide: number, high = wide, deep = wide, fine = 14) => new T.SphereGeometry(1, fine, Math.ceil(fine * .7)).scale(wide, high, deep).translate(x, y, z)
const rod = (top: number, bottom: number, from: number, to: number, x: number, z: number) => new T.CylinderGeometry(top, bottom, to - from, 14, 1, true).translate(x, (from + to) / 2, z)
/** Upright and round, with its corners where those of a rod are, so that the edge between the two is clean. points: how far out, and how high. */
const post = (points: [number, number][], x: number, z: number) => new T.LatheGeometry(points.map(p => new T.Vector2(...p)), 14).translate(x, 0, z)
/** The round top of a leg, for post(). */
const dome = (r: number, y: number) => Array.from({ length: 6 }, (_, i): [number, number] => [r * Math.cos(i * Math.PI / 10), y + r * Math.sin(i * Math.PI / 10)])
const tube = (points: Rgb[], thick: number, fine = 14, closed = false) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed), fine, thick, 6, closed)
/** Turned round the line from nose to tail. points: how far out, and where along it. */
const turned = (points: [number, number][], y: number, fine = 22) => new T.LatheGeometry(points.map(p => new T.Vector2(...p)), fine).rotateX(Math.PI / 2).translate(0, y, 0)
const SIDES = [-1, 1]

/** Eyes, cheeks, nose and mouth. Gives back how far out the face is at a height and a distance from its middle. */
function face({ add }: ReturnType<typeof sheet>, y: number, z: number, [wide, high, deep]: Rgb, eye: number) {
  const out = (x: number, up: number) => z - deep * Math.sqrt(Math.max(0, 1 - (x / wide) ** 2 - ((up - y) / high) ** 2))
  add(ball(0, y, z, wide, high, deep, 18), 'head', 'fur')
  for (const side of SIDES) {
    const x = side * wide * .46, low = side * wide * .68
    add(ball(x, y + .012, out(x, y + .012), eye, eye * 1.3, eye * .5), 'head', 'dark'); add(ball(x * .92, y + .024, out(x * .92, y + .024) - eye * .42, eye * .36, eye * .42, eye * .25, 6), 'head', 'extra')
    add(ball(low, y - .035, out(low, y - .035), .024, .015, .01, 8), 'head', 'detail')
    add(new T.TorusGeometry(.0135, .0036, 4, 8, Math.PI).rotateZ(Math.PI).translate(side * .0135, y - .037, out(.0135, y - .043) - .003), 'head', 'dark')
  }
  add(ball(0, y - .021, out(0, y - .021), .012, .0085, .009, 8), 'head', 'detail'); return out
}

/** The cat flies. Its body is a doughnut, and a rainbow comes out behind it, in the spirit of the cat that everybody knows from 2011. That one belongs to its artist, so this is another one. */
function cat(): AnimalKind {
  const all = sheet(), { add, parts } = all, y = .475, z = -.31, out = face(all, y, z, [.165, .138, .145], .021)
  for (const side of SIDES) {
    add(new T.ConeGeometry(.062, .125, 4).rotateY(Math.PI / 4).scale(1, 1, .5).rotateZ(-side * .3).translate(side * .1, .628, -.28), 'ear', 'fur', { side })
    add(new T.ConeGeometry(.036, .08, 4).rotateY(Math.PI / 4).scale(1, 1, .4).rotateZ(-side * .3).translate(side * .099, .617, -.306), 'ear', 'detail', { side })
    for (const up of [-1, 1]) add(new T.BoxGeometry(.085, .0045, .0045).rotateZ(side * up * .15).translate(side * .165, y - .02 + up * .013, out(side * .11, y - .02) - .004), 'head', 'dark')
    for (const [bone, from] of [['front', LEG.front], ['back', LEG.back]] as const) {
      const x = side * LEG.x; add(post([[.043, .03], ...dome(.05, LEG.y)], x, from), bone, 'fur', { side }); add(ball(x, .034, from - .018, .05, .034, .064), bone, 'extra', { side })
      add(post([[.05, .03], [.05, .066], [.04, .074]], x, from), bone, 'extra', { side }) // a short sock, for a clean edge
    }
  }
  add(ball(0, .36, .01, .098, .115, .24, 16), 'body', 'fur'); add(ball(0, .4, -.17, .1, .1, .1), 'body', 'fur')
  add(new T.TorusGeometry(.098, .0095, 6, 24).rotateX(.49).translate(0, .413, -.198), 'body', 'led') // a collar that shines, or a dark cat would have no face at night

  // The doughnut stands upright round it, with icing on both sides, and sprinkles that shine
  const round = .142, thick = .082, high = .37, middle = .045
  const ring = (from: number, to: number, r: number) => new T.LatheGeometry(Array.from({ length: 13 }, (_, i) => { const a = (from + (to - from) * i / 12) * Math.PI; return new T.Vector2(round + r * Math.cos(a), r * Math.sin(a)) }), 28).rotateZ(-Math.PI / 2).scale(1, 1, 1.12).translate(0, high, middle)
  add(ring(-1, 1, thick), 'body', 'bottom')
  for (const side of SIDES) {
    add(side > 0 ? ring(.09, .91, thick * 1.08) : ring(-.91, -.09, thick * 1.08), 'body', 'top')
    for (let i = 0; i < 17; i++) {
      const a = i * 2.39996 + side, up = (.24 + .52 * ((i * .618034) % 1)) * Math.PI, far = round + thick * 1.1 * Math.cos(up)
      add(new T.BoxGeometry(.012, .036, .012).rotateX(i * 1.7).translate(side * thick * 1.1 * Math.sin(up), high + far * Math.cos(a), middle + far * Math.sin(a) * 1.12), 'body', 'rainbow', { along: i % 6 })
    }
  }
  const tail: Rgb[] = [[0, .43, .19], [0, .52, .3], [0, .64, .345], [0, .76, .3], [0, .82, .32]], grows = (_x: number, up: number) => Math.max(0, (up - .43) / .39)
  add(tube(tail, .026), 'tail', 'fur', { along: grows }); add(ball(0, .82, .32, .031), 'tail', 'extra', { along: 1 })
  // The rainbow: blocks of six stripes. It is 1 long here, and the shader lays it along the way that the cat has come
  for (let block = 0; block < 12; block++) for (let stripe = 0; stripe < 6; stripe++) add(new T.BoxGeometry(.06, .042, 1 / 12, 1, 1, 2).translate(0, .475 - stripe * .042, (block + .5) / 12), 'trail', 'rainbow', { along: stripe, block })
  return { name: 'cat', size: .86, step: 'fly', dances: ['float', 'swing', 'circle'], speed: [1.6, 2.6], parts, coats: [
    { fur: 0x8f949e, top: 0x7ad8c8, bottom: 0xd89a58, detail: 0xff8fa8, extra: 0xf4f0ea, light: 0xff7a9a }, { fur: 0xf2ece2, top: 0xff8ac8, bottom: 0xd89a58, detail: 0xff9ab0, extra: 0xffffff, light: 0xff8a70 },
    { fur: 0xe08a3a, top: 0x8ac8ff, bottom: 0xe0a868, detail: 0xff8fa0, extra: 0xfff0dc, light: 0xffa060 }, { fur: 0x6a6080, top: 0xc79aff, bottom: 0xc88a48, detail: 0xff8fb0, extra: 0xe8e2ee, light: 0xb080ff }] }
}

/** A bunny in the jacket and the wide skirt of a hanbok, with lights along its ears, which flip up and down in time like those of the hats that are sold in Korea. */
function bunny(): AnimalKind {
  const all = sheet(), { add, parts } = all, y = .45, z = -.29; face(all, y, z, [.122, .112, .13], .017)
  for (const side of SIDES) {
    const x = side * .062, tip = (a: number, r: number): Rgb => [x + Math.sin(a) * .041 * r, .7 + Math.cos(a) * .165 * r, -.262]
    add(ball(x, .7, -.25, .041, .165, .022), 'ear', 'fur', { side }); add(ball(x, .7, -.263, .024, .125, .014), 'ear', 'detail', { side })
    add(tube(Array.from({ length: 14 }, (_, i) => tip(i / 14 * Math.PI * 2, 1.02)), .0065, 28, true), 'ear', 'led', { side })
    const fore = side * LEG.x, sleeves: [Paint, number, number][] = [['detail', .155, .185], ['bottom', .125, .155], ['extra', .1, .125]] // the sleeves have stripes, as those of children do
    add(post([[.04825, .185], ...dome(.051, LEG.y)], fore, LEG.front), 'front', 'top', { side }); for (const [paint, from, to] of sleeves) add(rod(.044 + (to - .1) * .05, .044 + (from - .1) * .05, from, to, fore, LEG.front), 'front', paint, { side })
    add(rod(.034, .032, .02, .11, fore, LEG.front), 'front', 'fur', { side }); add(ball(fore, .027, LEG.front - .015, .038, .027, .05), 'front', 'fur', { side })
    add(ball(side * .1, .19, .14, .062, .115, .125), 'body', 'fur'); add(rod(.045, .036, .03, LEG.y, fore, LEG.back), 'back', 'fur', { side }); add(ball(fore * 1.12, .028, LEG.back - .045, .042, .028, .115), 'back', 'fur', { side })
    add(new T.BoxGeometry(.024, .115, .008).rotateZ(-side * .5).rotateX(.55).translate(side * .03, .315, -.262), 'body', 'extra') // the collar
    add(new T.BoxGeometry(.02, .13, .007).rotateZ(side * .1 - .04).rotateX(-.12).translate(.012 + side * .015, .2, -.262), 'body', 'extra') // the ribbon
  }
  add(ball(0, .27, .08, .15, .165, .2, 18), 'body', 'fur'); add(ball(0, .275, -.12, .118, .132, .15, 18), 'body', 'top'); add(ball(.012, .262, -.272, .034, .018, .016, 8), 'body', 'extra')
  // The skirt opens towards the back, like a short bell
  add(turned([[.126, -.06], [.164, -.02], [.2, .03], [.224, .075]], .275), 'body', 'bottom'); add(turned([[.118, -.085], [.135, -.06], [.135, -.045]], .275), 'body', 'extra')
  add(new T.TorusGeometry(.225, .0085, 5, 30).translate(0, .275, .075), 'body', 'led')
  add(ball(0, .3, .285, .062), 'tail', 'extra', { along: 1 })
  return { name: 'bunny', size: .84, step: 'hop', dances: ['leap', 'twist', 'knead', 'sit'], speed: [1.3, 2.1], parts, coats: [
    { fur: 0xf6f1ea, top: 0xf6d860, bottom: 0xd83a58, detail: 0xff9ab4, extra: 0xffffff, light: 0xff5a8a }, { fur: 0xb08a68, top: 0xf4f0e6, bottom: 0x3a7ac8, detail: 0xf09aa0, extra: 0xe8485a, light: 0x60b0ff },
    { fur: 0xf4c8d0, top: 0x7ad0c8, bottom: 0xf0a0c0, detail: 0xff7a9a, extra: 0xfff4f0, light: 0x60ffd0 }, { fur: 0xa8a4a8, top: 0xf28ab0, bottom: 0x6a4ac0, detail: 0xff9ab4, extra: 0xffffff, light: 0xc080ff }] }
}

export const ANIMALS = [cat(), bunny()]

/** Where the LEDs of an animal are, to light its fur. */
function lamps(parts: Part[]) {
  const all: Rgb[] = []
  for (const { shape, paint, bone, block } of parts) if (paint === 'led' || (paint === 'rainbow' && !block)) {
    const { array, count } = shape.attributes.position, trail = bone === BONES.trail() // the rainbow begins at the back of the body
    for (let i = 0; i < count; i += trail ? 6 : 12) all.push([array[i * 3], array[i * 3 + 1], trail ? .28 : array[i * 3 + 2]])
  }
  return all
}
/** All parts as one shape: place and direction of each corner, then the bone, what it is made of, how much of its own LEDs' light it gets (or the number of a block of the rainbow), and how far along something it is. */
function joined(parts: Part[]) {
  const at: number[] = [], facing: number[] = [], part: number[] = [], corners: number[] = [], lights = lamps(parts)
  for (const { shape, bone, paint, along, block } of parts) {
    const first = at.length / 3, { position, normal } = shape.attributes; at.push(...position.array); facing.push(...normal.array)
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = Array.from(position.array.slice(i * 3, i * 3 + 3)), near = Math.min(...lights.map(([a, b, c]) => (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2))
      part.push(bone, PAINT[paint], bone === BONES.trail() ? block : 1 / (1 + 40 * near), typeof along === 'number' ? along : along(x, y, z))
    }
    if (shape.index) for (const i of shape.index.array) corners.push(first + i); else for (let i = 0; i < position.count; i++) corners.push(first + i)
  }
  return { at, facing, part, corners }
}
const linear = (hex: number): Rgb => { const c = new T.Color(hex); return [c.r, c.g, c.b] }

/** For every cell of the walking map, which is as in CrowdMap in Crowd.h, whether something is there above the heads of the people, up to where a cat flies: the tent, what hangs in it, a pole. */
async function covered() {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), SIDE = 420, CELL = .3, HALF = SIDE * CELL / 2, out = new Uint8Array(SIDE * SIDE), [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  for (const { geo } of built.meshes) {
    const at = geo.attributes.position, order = geo.index
    for (let i = 0; i < (order ?? at).count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, order ? order.getX(i + k) : i + k))
      if (Math.min(a.y, b.y, c.y) > 4.6 || Math.max(a.y, b.y, c.y) < 1.95) continue
      const fine = Math.min(80, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / .14)) || 1
      for (let u = 0; u <= fine; u++) for (let v = 0; v <= fine - u; v++) {
        const [x, y, z] = (['x', 'y', 'z'] as const).map(k => a[k] + ((b[k] - a[k]) * u + (c[k] - a[k]) * v) / fine), I = Math.floor((x + HALF) / CELL), J = Math.floor((z - 6 + HALF) / CELL)
        if (y >= 1.95 && y <= 4.6 && I >= 0 && J >= 0 && I < SIDE && J < SIDE) out[J * SIDE + I] = 1
      }
    }
  }
  return out
}

/** What the app has to know, for Content/Data/animals.json. Colours are as in the cells of Animals.h. */
export async function animalsData() {
  const { spots, focus } = await crowdData(), bits = new Uint8Array(420 * 420 / 8); (await covered()).forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7) })
  return {
    covered: Buffer.from(bits).toString('base64'), focus, spots: spots.flatMap((v, i) => i % 5 < 2 ? [v] : []),
    kinds: ANIMALS.map(({ name, size, step, dances, speed, coats, parts }) => {
      const { at, facing, part, corners } = joined(parts), packed = (v: number[]) => Buffer.from(new Float32Array(v).buffer).toString('base64')
      return { name, size, step: STEPS[step], dances: dances.map(d => DANCES[d]), speed, coats: coats.map(c => [c.top, c.bottom, c.fur, c.detail, c.extra, c.light].flatMap(linear)), at: packed(at), facing: packed(facing), part: packed(part), corners }
    }),
  }
}
