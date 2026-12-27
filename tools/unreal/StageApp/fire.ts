// The fire for the app. Its shapes are those of the page, in events/afrikaburn-2027/extras/fire-shapes.ts.
// app.ts writes the shapes of the symbols as a picture to Saved/Sky, and everything else to Content/Data/fire.json. How it burns is in Shaders/Fire.ush.
import { beams, HEART, HEART_LONG, SHAPES, shapesByStrips, symbols } from '../../../events/afrikaburn-2027/extras/fire-shapes.ts'

export function shapesPicture() {
  const wide = SHAPES.pixels * 2, out = new Uint8Array(wide * wide)
  for (const _ of shapesByStrips(out));
  return { wide, high: wide, channels: 1 as const, pixels: out }
}

export function fireData() {
  const packed = (v: number[]) => Buffer.from(new Float32Array(v).buffer).toString('base64')
  return {
    symbols: symbols().flat(), shapes: [SHAPES.pixels, SHAPES.REACH, SHAPES.NEAREST, SHAPES.FAR], at: HEART.at, high: HEART.high, size: HEART.long / HEART_LONG,
    /** 13 numbers for each beam. */
    beams: packed(beams().flatMap(b => [...b.at, ...b.along, ...b.across, ...b.half, b.shade])),
  }
}
