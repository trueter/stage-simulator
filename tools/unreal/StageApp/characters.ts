// Characters who mix with the people around the stage in the app, such as cats and bunnies. Each is drawn here from simple shapes. The page doesn't have them.
// A character has its joints where people have them, so it can do all of their dances. Crowd.h says who comes as one, and Shaders/Crowd.ush bends it.
// To add one, write another function like cat() and put it into CHARACTERS. Nothing else is needed, unless it gets a dance of its own (CrowdMoves in Crowd.h).
import { WEAR } from '@stage/renderer/crowd';
import * as T from 'three';

type Rgb = [number, number, number];
/** What a part is made of. The first five are the colours of the character's coat, in this order. LED shines in the colours of its guest, RAINBOW in that of its place in the rainbow. */
const PAINT = { fur: 0, top: 1, bottom: 2, detail: 3, extra: 6, dark: 7, led: 5, rainbow: 10 };
type Paint = keyof typeof PAINT;
/** What a part moves with. On the left as the character sees it is -1, on the right 1. */
const BONES = { body: () => 0, head: () => 1, arm: (s: number) => s < 0 ? 2 : 4, hand: (s: number) => s < 0 ? 3 : 5, thigh: (s: number) => s < 0 ? 6 : 8, foot: (s: number) => s < 0 ? 7 : 9, ear: (s: number) => s < 0 ? 10 : 11, tail: () => 12, trail: () => 13 };
/** Dances that only characters have, by their numbers in CrowdMoves. */
const DANCES = { paws: 10, hop: 11 };

interface Part { shape: T.BufferGeometry; bone: number; paint: Paint; wear: number; along: number }
export interface Character {
  name: string;
  /** Of all guests, how many. */
  share: number;
  /** Beside a person. */
  size: number;
  dance: keyof typeof DANCES;
  /** How far the arms stay away from the body, in radians. */
  arms: number;
  /** Which things with LEDs light it, by where people wear them. See CrowdGlow in Crowd.ush. */
  lit: (keyof typeof WEAR)[];
  /** One of these for each guest: fur, top, bottom, detail, extra. */
  coats: number[][];
  parts: Part[];
}

const SKIRT = WEAR.skirt; // whatever is worn like a skirt gives way to the legs
function sheet() {
  const parts: Part[] = [];
  const add = (shape: T.BufferGeometry, bone: keyof typeof BONES, paint: Paint, { side = 0, wear = -1, along = 0 } = {}) => { parts.push({ shape, bone: BONES[bone](side), paint, wear, along }); };
  return { parts, add };
}
const ball = (x: number, y: number, z: number, wide: number, high = wide, deep = wide, fine = 12) => new T.SphereGeometry(1, fine, Math.ceil(fine * .7)).scale(wide, high, deep).translate(x, y, z);
const rod = (top: number, bottom: number, from: number, to: number, x = 0, z = 0) => new T.CylinderGeometry(top, bottom, to - from, 10, 1, true).translate(x, (from + to) / 2, z);
const turned = (points: [number, number][], fine = 18) => new T.LatheGeometry(points.map(p => new T.Vector2(...p)), fine);
const ring = (round: number, thick: number, y: number) => new T.TorusGeometry(round, thick, 4, 22).rotateX(Math.PI / 2).translate(0, y, 0);
const SIDES = [-1, 1];

/** A big round head, short thick limbs and paws, which all of them share. The face looks towards -z. Gives back how far out the face is at a height and a distance from its middle. */
function plush({ add }: ReturnType<typeof sheet>, sleeves: Paint, legs: Paint) {
  const wide = .3, high = .255, deep = .27, middle = 1.755;
  add(ball(0, middle, 0, wide, high, deep, 18), 'head', 'fur');
  add(turned([[.001, .66], [.16, .68], [.225, .8], [.235, .95], [.205, 1.2], [.17, 1.4], [.1, 1.5], [.001, 1.53]]), 'body', 'fur');
  for (const side of SIDES) {
    const arm = side * .195, leg = side * .1;
    add(ball(arm, 1.4, 0, .075), 'arm', sleeves, { side }); add(rod(.072, .066, 1.12, 1.4, arm), 'arm', sleeves, { side });
    add(ball(arm, 1.12, 0, .067), 'hand', sleeves, { side }); add(rod(.066, .07, .95, 1.12, arm), 'hand', sleeves, { side }); add(ball(arm, .9, 0, .085, .09, .085), 'hand', 'fur', { side });
    add(ball(leg, .88, 0, .11), 'thigh', legs, { side }); add(rod(.108, .1, .48, .88, leg), 'thigh', legs, { side });
    add(ball(leg, .48, 0, .1), 'foot', legs, { side }); add(rod(.1, .092, .1, .48, leg), 'foot', legs, { side }); add(ball(leg, .075, -.045, .1, .075, .15), 'foot', 'fur', { side });
  }
  return (x: number, y: number) => -deep * Math.sqrt(Math.max(0, 1 - (x / wide) ** 2 - ((y - middle) / high) ** 2));
}

/** A cat with a doughnut round its middle and a rainbow behind it, in the spirit of the cat that everybody knows from 2011. That one belongs to its artist, so this is another one. */
function cat(): Character {
  const all = sheet(), { add, parts } = all, face = plush(all, 'fur', 'fur');
  for (const side of SIDES) {
    add(new T.ConeGeometry(.1, .19, 4).rotateY(Math.PI / 4).scale(1, 1, .55).rotateZ(-side * .32).translate(side * .18, 2.02, 0), 'head', 'fur');
    add(new T.ConeGeometry(.058, .12, 4).rotateY(Math.PI / 4).scale(1, 1, .4).rotateZ(-side * .32).translate(side * .178, 2.005, -.04), 'head', 'detail');
    add(ball(side * .115, 1.79, face(.115, 1.79), .032, .045, .014), 'head', 'dark'); add(ball(side * .105, 1.806, face(.105, 1.806) - .012, .011, .013, .008, 6), 'head', 'extra');
    add(ball(side * .185, 1.7, face(.185, 1.7), .042, .026, .016, 8), 'head', 'detail');
    add(new T.TorusGeometry(.024, .0065, 4, 8, Math.PI).rotateZ(Math.PI).translate(side * .024, 1.712, face(.024, 1.7) - .004), 'head', 'dark');
    for (const up of [-1, 1]) add(new T.BoxGeometry(.15, .008, .008).rotateZ(side * up * .14).translate(side * .3, 1.735 + up * .022, -.13), 'head', 'dark');
  }
  add(ball(0, 1.738, face(0, 1.738), .02, .014, .014, 8), 'head', 'detail');
  add(ball(0, 1.2, -.085, .145, .22, .15, 18), 'body', 'extra'); // the belly

  // The doughnut: dough, icing on top of it, and sprinkles that shine
  const round = .27, thick = .115, high = .9, slice = (from: number, to: number, r: number) => Array.from({ length: 10 }, (_, i): [number, number] => { const a = (from + (to - from) * i / 9) * Math.PI; return [round + r * Math.cos(a), high + r * Math.sin(a)]; });
  add(turned(slice(-1, 1, thick), 26), 'body', 'bottom'); add(turned(slice(-.02, 1.02, thick * 1.07), 26), 'body', 'top');
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, up = (.2 + .6 * ((i * .618034) % 1)) * Math.PI, out = round + thick * 1.1 * Math.cos(up);
    add(new T.BoxGeometry(.055, .016, .016).rotateY(i * 1.7).translate(out * Math.cos(a), high + thick * 1.1 * Math.sin(up), out * Math.sin(a)), 'body', 'rainbow', { along: i % 6 });
  }
  add(new T.TubeGeometry(new T.CatmullRomCurve3([[.96, .2], [.98, .46], [1.16, .62], [1.4, .6], [1.52, .5]].map(([y, z]) => new T.Vector3(0, y, z))), 12, .038, 7).translate(0, .1, 0), 'tail', 'fur'); add(ball(0, 1.62, .5, .04), 'tail', 'fur');
  // The rainbow: blocks of six stripes, which hop up and down in turns
  for (let block = 0; block < 9; block++) for (let stripe = 0; stripe < 6; stripe++) add(new T.BoxGeometry(.13, .046, .125).translate(0, 1.015 - stripe * .046, .43 + block * .125), 'trail', 'rainbow', { wear: 100 + block, along: stripe });
  return { name: 'cat', share: .065, size: .84, dance: 'paws', arms: .42, lit: ['belt', 'neck'], parts,
    coats: [[0x9a9aa2, 0xff8ac8, 0xe0a868, 0xff8fa8, 0xf4f0ea], [0xf2ece2, 0xffa0d0, 0xd89a58, 0xff9ab0, 0xffffff], [0xe08a3a, 0x8ad8f0, 0xe0a868, 0xff8fa0, 0xfff0dc], [0x3a363e, 0xc79aff, 0xd89a58, 0xff8fb0, 0xd8d4de]] };
}

/** A bunny in a hanbok, with a light stick as fans have them at concerts in Korea. Its long ears flip up and down in time, like those of the hats that are sold there. */
function bunny(): Character {
  const all = sheet(), { add, parts } = all, face = plush(all, 'top', 'fur');
  for (const side of SIDES) {
    add(ball(side * .1, 2.17, 0, .066, .215, .04), 'ear', 'fur', { side }); add(ball(side * .1, 2.17, -.022, .038, .16, .028), 'ear', 'detail', { side });
    add(ball(side * .125, 1.765, face(.125, 1.765), .026, .03, .013), 'head', 'dark'); add(ball(side * .118, 1.776, face(.118, 1.776) - .011, .009, .01, .007, 6), 'head', 'extra');
    add(ball(side * .195, 1.695, face(.195, 1.695), .045, .028, .016, 8), 'head', 'detail');
    add(new T.TorusGeometry(.021, .0055, 4, 8, Math.PI).rotateZ(Math.PI).translate(side * .021, 1.7, face(.021, 1.69) - .004), 'head', 'dark');
    add(new T.BoxGeometry(.05, .25, .014).rotateZ(-side * .42).rotateX(.24).translate(side * .055, 1.36, -.205), 'body', 'extra'); // the collar
    add(rod(.076, .08, .945, .99, side * .195), 'hand', 'extra', { side }); // the cuffs
  }
  add(ball(0, 1.735, face(0, 1.735), .018, .013, .012, 8), 'head', 'detail');
  // A short jacket with a ribbon, over a wide skirt
  add(turned([[.268, 1.09], [.245, 1.2], [.2, 1.38], [.11, 1.5]], 22), 'body', 'top'); add(turned([[.4, .34], [.375, .55], [.31, .85], [.215, 1.18]], 22), 'body', 'bottom', { wear: SKIRT });
  add(ring(.402, .014, .34), 'body', 'led', { wear: SKIRT });
  add(new T.BoxGeometry(.038, .36, .012).rotateZ(.08).translate(.045, 1.05, -.282), 'body', 'extra'); add(new T.BoxGeometry(.038, .27, .012).rotateZ(-.12).translate(.1, 1.09, -.275), 'body', 'extra'); add(ball(.05, 1.23, -.248, .055, .028, .025, 8), 'body', 'extra');
  add(ball(0, .86, .34, .085), 'body', 'extra', { wear: SKIRT }); // the tail looks out behind
  add(rod(.02, .024, .6, .86, .195), 'hand', 'extra', { side: 1 }); add(ball(.195, .52, 0, .085), 'hand', 'led', { side: 1 }); add(ring(.055, .02, .605).translate(.195, 0, 0), 'hand', 'detail', { side: 1 });
  return { name: 'bunny', share: .065, size: .82, dance: 'hop', arms: .3, lit: ['hems', 'wrists', 'neck'], parts,
    coats: [[0xf6f1ea, 0xf28ab0, 0x6a4ac0, 0xff9ab4, 0xffffff], [0xf6f1ea, 0xf6d860, 0xd83a58, 0xff9ab4, 0xffffff], [0xf4c8d0, 0x7ad0c8, 0xf6f0e0, 0xff7a9a, 0xe84a78], [0xb08a68, 0xf4f0e6, 0x3a7ac8, 0xf09aa0, 0xe8485a]] };
}

export const CHARACTERS = [cat(), bunny()];

const linear = (hex: number): Rgb => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
/** A shape for StageCrowd.cpp, as bodyShapes() has them: place and direction of each corner, then the bone, what it is made of, what is worn and how far along the rainbow it is. */
function joined(parts: Part[]) {
  const at: number[] = [], facing: number[] = [], part: number[] = [], corners: number[] = [];
  for (const { shape, bone, paint, wear, along } of parts) {
    const first = at.length / 3, { position, normal } = shape.attributes; at.push(...position.array); facing.push(...normal.array);
    for (let i = 0; i < position.count; i++) part.push(bone, PAINT[paint], wear, along);
    if (shape.index) for (const i of shape.index.array) corners.push(first + i); else for (let i = 0; i < position.count; i++) corners.push(first + i);
  }
  return { at, facing, part, corners };
}

export const charactersData = () => CHARACTERS.map(({ name, share, size, dance, arms, lit, coats, parts }) => ({ name, share, size, dance: DANCES[dance], arms, lit: lit.reduce((bits, what) => bits | 1 << WEAR[what], 0), coats: coats.map(coat => coat.flatMap(linear)), shape: joined(parts) }));
