// The animals that are about between the people, such as cats that fly and bunnies: how each of them looks, and what it can do. The page and the Unreal app both draw them from here.
// All have their joints in the same places, so one shader bends them all (Shaders/Animals.ush of the app, animal-shader.ts here), and animal-moves.ts makes them run and dance, as Animals.h does in the app.
// To add one, write another function like cat() and put it into WEARS, once for every theme. Nothing else is needed, unless it gets a step or a dance of its own.
import * as T from 'three'
import type { Stage } from '@stage/core'

type Rgb = [number, number, number]
/** What a part is made of. Top to extra are colours of the coat. LED shines in the colour of the animal's light, rainbow in that of its stripe: 0 to 5 are those of a rainbow, 6 to 8 the red, white and blue of the Thai flag, and 9 the pink of cherry blossom. */
const PAINT = { fur: 0, top: 1, bottom: 2, detail: 3, extra: 4, led: 5, dark: 6, rainbow: 7 }
type Paint = keyof typeof PAINT
/** What a part moves with. The animal looks towards -z. On its left as seen from behind is -1, on the right 1. */
const BONES = { body: () => 0, head: () => 1, front: (s: number) => s < 0 ? 2 : 3, back: (s: number) => s < 0 ? 4 : 5, ear: (s: number) => s < 0 ? 6 : 7, tail: () => 8, trail: () => 9 }
/** In metres, for an animal of size 1, as in Animals.ush: where the legs begin. The ears turn at (±.06, .55, -.26), the head at (0, .38, -.2) and the tail at (0, .36, .22). */
const LEG = { x: .085, y: .24, front: -.15, back: .17 }
/** Whoever flies has dances for the air: its feet go along with its body. The others keep them on the ground. */
export const STEPS = { trot: 0, hop: 1, fly: 2 }, DANCES = { knead: 0, beckon: 1, circle: 2, leap: 3, sit: 4, twist: 5, float: 6, swing: 7 }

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

/** A big smile, eyes, brows and cheeks on something round, for whoever has no head of its own. */
function smile({ add }: ReturnType<typeof sheet>, y: number, [wide, high, deep]: Rgb) {
  const out = (x: number, up: number) => -deep * Math.sqrt(Math.max(0, 1 - (x / wide) ** 2 - ((up - y) / high) ** 2))
  for (const side of SIDES) {
    const x = side * .072, up = y + .035
    add(ball(x, up, out(x, up), .032, .042, .016), 'body', 'dark'); add(ball(x - .009, up + .015, out(x, up) - .014, .012, .014, .007, 8), 'body', 'extra'); add(ball(x + .01, up - .014, out(x, up) - .014, .006, .007, .005, 6), 'body', 'extra')
    add(ball(side * .125, y - .03, out(side * .125, y - .03), .026, .017, .014, 10), 'body', 'detail')
  }
  // The mouth is open: a dark half moon that lies on the round face, with a tongue in it
  const mouth = new T.CircleGeometry(.062, 24, Math.PI, Math.PI).rotateY(Math.PI), tongue = new T.CircleGeometry(.031, 16).rotateY(Math.PI).scale(1, .62, 1)
  for (const [shape, down, off] of [[mouth, -.022, .007], [tongue, -.063, .011]] as const) {
    const at = shape.attributes.position; for (let i = 0; i < at.count; i++) { const px = at.getX(i), py = at.getY(i) + y + down; at.setXYZ(i, px, py, out(px, py) - off) } shape.computeVertexNormals(); add(shape, 'body', shape === mouth ? 'dark' : 'detail')
  }
}
/** Four short legs in shoes. */
function feet({ add }: ReturnType<typeof sheet>) {
  for (const side of SIDES) for (const [bone, from] of [['front', LEG.front], ['back', LEG.back]] as const) {
    const x = side * LEG.x; add(post([[.034, .03], ...dome(.038, LEG.y)], x, from), bone, 'fur', { side }); add(ball(x, .034, from - .018, .047, .034, .066), bone, 'top', { side }); add(rod(.044, .044, .05, .068, x, from), bone, 'extra', { side })
  }
}

/** A young coconut, cut white and with a point as they are sold in Thailand, with a straw and an orchid. It flies, and the flag of Thailand comes out behind it. */
function youngCoconut(): AnimalKind {
  const all = sheet(), { add, parts } = all, y = .37, wide = .2, high = .2; feet(all); smile(all, y, [wide, high, wide])
  add(ball(0, y, 0, wide, high, wide, 26), 'body', 'fur')
  add(post([[.197, y + .06], [.186, y + .115], [.066, y + .235]], 0, 0), 'body', 'fur'); add(post([[.072, y + .232], [.062, y + .244], [.05, y + .232], [.03, y + .222]], 0, 0), 'body', 'bottom') // the cut, and the green of the shell round the hole
  add(post([[.128, y - .172], [.156, y - .15], [.172, y - .118]], 0, 0), 'body', 'bottom') // a bit of the green is left below
  add(tube(Array.from({ length: 18 }, (_, i): Rgb => { const a = i / 18 * Math.PI * 2; return [Math.sin(a) * .192, y + .112, Math.cos(a) * .192] }), .0085, 40, true), 'body', 'led')
  add(tube([[.02, y + .2, -.02], [.05, y + .32, -.05], [.06, y + .4, -.06], [.12, y + .45, -.08]], .013, 14), 'body', 'top') // the straw
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(new T.SphereGeometry(1, 10, 7).scale(.03, .012, .046).translate(0, 0, .042).rotateY(a).rotateX(-.5).rotateZ(.35).translate(-.085, y + .215, -.075), 'body', 'detail') } // the orchid
  add(ball(-.088, y + .225, -.082, .017, .017, .017, 8), 'body', 'extra')
  // The flag: red, white, twice blue, white, red
  const FLAG = [6, 7, 8, 8, 7, 6]
  for (let block = 0; block < 12; block++) for (let stripe = 0; stripe < 6; stripe++) add(new T.BoxGeometry(.06, .042, 1 / 12, 1, 1, 2).translate(0, .475 - stripe * .042, (block + .5) / 12), 'trail', 'rainbow', { along: FLAG[stripe], block })
  return { name: 'flying coconut', size: .9, step: 'fly', dances: ['float', 'swing', 'circle'], speed: [1.6, 2.6], parts, coats: [
    { fur: 0xf6efdc, top: 0xd8243c, bottom: 0x7cb84a, detail: 0xff7a9a, extra: 0xffffff, light: 0xff3040 }, { fur: 0xf4ead2, top: 0x2f4bb8, bottom: 0x8cc050, detail: 0xff86a8, extra: 0xffffff, light: 0x5078ff }, { fur: 0xf8f3e6, top: 0xf6f2ea, bottom: 0x74b048, detail: 0xf070b0, extra: 0xfff4d0, light: 0xfff0e0 }] }
}

/** A ripe, brown coconut with leaves of its palm for hair and a garland that shines. It hops. */
function coconut(): AnimalKind {
  const all = sheet(), { add, parts } = all, y = .35, wide = .215, high = .205; feet(all); smile(all, y, [wide, high, wide])
  add(ball(0, y, 0, wide, high, wide, 26), 'body', 'fur')
  for (let i = 0; i < 26; i++) { // the hair of its shell, but not over the face
    const a = i * 2.39996, up = y - .1 + .24 * ((i * .618034) % 1), r = wide * Math.sqrt(Math.max(0, 1 - ((up - y) / high) ** 2)); if (Math.cos(a) < -.45) continue
    add(ball(0, 0, 0, .006, .034, .005, 5).rotateX(.5).translate(0, up, r).rotateY(a), 'body', 'dark')
  }
  /** Part of the body, because the ears of an animal that hops lay back, and the leaves would sink into the shell. A leaf that rises, bends over and hangs down, folded along its middle. way: where it points, round the upright. */
  const leaf = (way: number, long: number, side: number) => {
    const at: number[] = [], order: number[] = [], N = 9; for (let i = 0; i <= N; i++) { const k = i / N, out = long * k, rises = .5 * long * Math.sin(k * 2.5) - .1 * k * k, half = .038 * Math.sin(Math.PI * (.12 + .88 * k)) * (i % 2 ? 1 : .74); at.push(-half, rises - half * .5, out, 0, rises, out, half, rises - half * .5, out); if (i < N) for (const s of [0, 1]) { const a = i * 3 + s, b = a + 3; order.push(a, b, a + 1, a + 1, b, b + 1) } }
    const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(at, 3)); shape.setIndex(order); shape.computeVertexNormals(); add(shape.rotateY(way).translate(side * .02, y + high * .95, 0), 'body', 'bottom')
  }
  for (const [way, long] of [[.35, .2], [1.15, .24], [1.95, .22], [2.75, .17]]) for (const side of SIDES) leaf(side * way, long, side)
  for (let i = 0; i < 3; i++) add(ball(Math.sin(i * 2.1) * .034, y + high + .012, Math.cos(i * 2.1) * .034, .024, .024, .024, 10), 'body', 'detail') // little flowers between them
  // The garland, as it is given to guests: beads that shine on a string round its belly, and a red flower at the back
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, low = y - .105, r = wide * Math.sqrt(1 - (.105 / high) ** 2) + .008; add(ball(Math.sin(a) * r, low, Math.cos(a) * r, .0155, .0155, .0155, 8), 'body', i % 2 ? 'led' : 'extra') }
  add(ball(0, y - .08, .215, .04, .04, .024), 'tail', 'top', { along: 1 })
  return { name: 'coconut', size: .88, step: 'hop', dances: ['leap', 'twist', 'knead', 'sit'], speed: [1.3, 2.1], parts, coats: [
    { fur: 0x8a5a34, top: 0xd8243c, bottom: 0x5cb84a, detail: 0xff86a0, extra: 0xfff6e8, light: 0xff3040 }, { fur: 0x9c6a40, top: 0x2f4bb8, bottom: 0x4cae52, detail: 0xff90a8, extra: 0xfff6e8, light: 0x5078ff }, { fur: 0x7c5030, top: 0xf6f2ea, bottom: 0x6ac04c, detail: 0xff7a98, extra: 0xfff6e8, light: 0xfff0e0 }] }
}

/** A carp like the streamers that fly over Japanese houses in May. It flies on its own, and petals of cherry blossom come out behind it. */
function carp(): AnimalKind {
  const all = sheet(), { add, parts } = all, y = .37, SHAPE: [number, number][] = [[.001, -.34], [.07, -.325], [.125, -.28], [.158, -.2], [.168, -.1], [.16, .02], [.135, .14], [.095, .25], [.05, .33], [.001, .345]]
  add(turned(SHAPE, y), 'body', 'fur')
  const wide = (z: number) => { for (let i = 1; i < SHAPE.length; i++) if (z <= SHAPE[i][1]) { const [[r0, z0], [r1, z1]] = [SHAPE[i - 1], SHAPE[i]]; return r0 + (r1 - r0) * (z - z0) / (z1 - z0) } return 0 }
  for (let row = 0; row < 6; row++) for (let i = 0; i < 9; i++) { const z = -.13 + row * .066, a = (i + row % 2 * .5) / 9 * Math.PI * 2, r = wide(z) + .001; add(ball(0, 0, 0, .034, .008, .036, 8).rotateX(.22).translate(0, r, 0).rotateZ(a).translate(0, y, z), 'body', (row * 5 + i * 3) % 7 < 3 ? 'top' : 'extra') } // its scales
  add(new T.TorusGeometry(.16, .011, 6, 30).translate(0, y, -.185), 'body', 'led'); add(new T.TorusGeometry(.05, .018, 6, 18).scale(1, .7, 1).translate(0, y - .02, -.333), 'body', 'detail'); add(ball(0, y - .02, -.33, .045, .03, .012, 10), 'body', 'dark')
  for (const side of SIDES) {
    add(ball(side * .1, y + .052, -.262, .042, .046, .03), 'body', 'extra'); add(ball(side * .112, y + .056, -.284, .025, .029, .018), 'body', 'dark'); add(ball(side * .108, y + .068, -.3, .008, .009, .006, 6), 'body', 'extra')
    add(ball(0, 0, 0, .085, .009, .05, 10).rotateY(side * .6).rotateZ(side * -.5).translate(side * .2, y - .06, -.06), 'front', 'top', { side }); add(ball(0, 0, 0, .05, .008, .032, 10).rotateY(side * .7).rotateZ(side * -.7).translate(side * .13, y - .09, .15), 'back', 'top', { side })
    add(tube([[side * .045, y - .045, -.325], [side * .085, y - .085, -.35], [side * .1, y - .13, -.33]], .006, 8), 'body', 'detail'); add(ball(0, 0, 0, .012, .1, .06, 10).rotateX(side > 0 ? .75 : 2.4).translate(0, y + side * .075, .4), 'tail', 'top', { along: .6 })
  }
  add(ball(0, 0, 0, .011, .06, .12, 12).rotateX(-.12).translate(0, y + .175, .0), 'body', 'top')
  for (let block = 0; block < 12; block++) for (let i = 0; i < 4; i++) { const a = block * 2.4 + i * 1.7; add(new T.OctahedronGeometry(.022).scale(1, .5, 1.5).rotateY(a).translate(Math.sin(a) * .1, .37 + Math.cos(a * 1.3) * .095, (block + .5) / 12), 'trail', 'rainbow', { along: i % 3 ? 9 : 7, block }) }
  return { name: 'carp', size: .95, step: 'fly', dances: ['float', 'swing', 'circle'], speed: [1.6, 2.6], parts, coats: [
    { fur: 0xf6f2ea, top: 0xd8202c, bottom: 0xd8202c, detail: 0xff9a8a, extra: 0xffffff, light: 0xff3040 }, { fur: 0xf8b4c4, top: 0xe85a84, bottom: 0xd84a70, detail: 0xc83050, extra: 0xffffff, light: 0xff6a98 }, { fur: 0xf4f0ea, top: 0x22242e, bottom: 0x22242e, detail: 0xe05048, extra: 0xffffff, light: 0xfff0e0 }] }
}

/** The lucky cat that beckons from many shop windows, with a bell and a gold coin. It hops, and one paw is always up. */
function luckyCat(): AnimalKind {
  const all = sheet(), { add, parts } = all, y = .3; feet(all)
  add(ball(0, y, .02, .165, .17, .165, 22), 'body', 'fur'); face(all, .54, -.05, [.17, .14, .14], .024)
  for (const side of SIDES) {
    add(new T.ConeGeometry(.056, .1, 4, 1).rotateY(Math.PI / 4).scale(1, 1, .6).rotateZ(side * -.28).translate(side * .1, .68, -.04), 'head', 'fur'); add(new T.ConeGeometry(.034, .066, 4, 1).rotateY(Math.PI / 4).scale(1, 1, .5).rotateZ(side * -.28).translate(side * .1, .674, -.062), 'head', 'top')
    for (const up of [-.012, .012]) add(tube([[side * .1, .52 + up, -.165], [side * .19, .525 + up * 2.4, -.15]], .0028, 4), 'head', 'dark')
  }
  add(tube([[.14, .36, -.05], [.21, .43, -.085], [.215, .54, -.1], [.2, .6, -.12]], .036, 12), 'body', 'fur'); add(ball(.198, .615, -.128, .05, .046, .046, 12), 'body', 'fur') // the paw that beckons
  add(tube(Array.from({ length: 18 }, (_, i): Rgb => { const a = i / 18 * Math.PI * 2; return [Math.sin(a) * .125, .432, Math.cos(a) * .125 - .01] }), .016, 36, true), 'body', 'top'); add(ball(0, .405, -.142, .028, .028, .026, 12), 'body', 'led')
  add(ball(-.01, .27, -.158, .07, .095, .018, 18), 'body', 'bottom'); add(new T.BoxGeometry(.012, .1, .01).translate(-.01, .27, -.176), 'body', 'dark'); for (const up of [.03, -.03]) add(new T.BoxGeometry(.05, .009, .01).translate(-.01, .27 + up, -.175), 'body', 'dark') // its coin
  add(tube([[0, .28, .17], [0, .3, .25], [0, .38, .27]], .03, 10), 'tail', 'fur', { along: 1 })
  return { name: 'lucky cat', size: .9, step: 'hop', dances: ['beckon', 'leap', 'twist', 'sit'], speed: [1.3, 2.1], parts, coats: [
    { fur: 0xf8f5ee, top: 0xd8202c, bottom: 0xf0b428, detail: 0xff8a9a, extra: 0xffffff, light: 0xffc040 }, { fur: 0xf2b23c, top: 0xc81e2a, bottom: 0xfff0c0, detail: 0xff8a80, extra: 0xffffff, light: 0xff4040 }, { fur: 0xf8b8c8, top: 0xd83060, bottom: 0xf4c848, detail: 0xff7090, extra: 0xffffff, light: 0xff6a98 }] }
}

/** Who is about in each theme of themes.ts, by its name. The first theme is the stage as it is. All have the same number of kinds, and the step of the first, the second and so on is the same in all of them, so that each animal can change its looks where it is. */
export const WEARS: Record<string, AnimalKind[]> = { 'Why Not': [cat(), bunny()], Thai: [youngCoconut(), coconut()], Japanese: [carp(), luckyCat()] }
/** All of them, one theme after the other, and how many belong to each. */
export const ANIMALS = Object.values(WEARS).flat(), EACH = WEARS['Why Not'].length
/** The place of a theme in WEARS. One without animals of its own has those of the first. */
export const wornBy = (theme: string) => Math.max(0, Object.keys(WEARS).indexOf(theme))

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
export function joined(parts: Part[]) {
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

/** What an animal of a coat is made of, as in the cells of the table: top, bottom, fur, detail, extra, and the light of its LEDs. */
export const painted = (c: Coat): number[] => [c.top, c.bottom, c.fur, c.detail, c.extra, c.light].flatMap(linear)

/** For every cell of the walking map, which is as in crowd.ts, whether something is there above the heads of the people, up to where a cat flies: the tent, what hangs in it, a pole. */
export function covered(meshes: Stage['meshes']): Uint8Array {
  const SIDE = 420, CELL = .3, HALF = SIDE * CELL / 2, LOW = 1.95, HIGH = 4.6, out = new Uint8Array(SIDE * SIDE), [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  for (const { geo } of meshes) {
    const at = geo.attributes.position, order = geo.index
    for (let i = 0; i < (order ?? at).count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, order ? order.getX(i + k) : i + k))
      if (Math.min(a.y, b.y, c.y) > HIGH || Math.max(a.y, b.y, c.y) < LOW) continue
      const fine = Math.min(80, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / .14)) || 1
      for (let u = 0; u <= fine; u++) for (let v = 0; v <= fine - u; v++) {
        const [x, y, z] = (['x', 'y', 'z'] as const).map(k => a[k] + ((b[k] - a[k]) * u + (c[k] - a[k]) * v) / fine), I = Math.floor((x + HALF) / CELL), J = Math.floor((z - 6 + HALF) / CELL)
        if (y >= LOW && y <= HIGH && I >= 0 && J >= 0 && I < SIDE && J < SIDE) out[J * SIDE + I] = 1
      }
    }
  }
  return out
}
