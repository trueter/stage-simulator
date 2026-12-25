// Light data from outside, in place of a program: tools/bridge sends the channels of all lights, one light after the other in the order of the light list.
import type { Stage } from '@stage/core';
import type { Pixel } from './pixels.ts';

export interface ChannelMap {
  /** Bytes in one frame. */
  size: number;
  /** For every pixel the place of its red channel, or -1 if its channels are not colours. */
  at: Int32Array;
}
/** Lights take different numbers of channels: a strip three per pixel, a lamp three or more, the laser its own. Only the first three of a lamp are colours. */
export function channelMap(st: Pick<Stage, 'fixtures'>, px: Pixel[]): ChannelMap {
  const start: number[] = []; let size = 0; for (const f of st.fixtures) { start.push(size); size += f.channels; }
  return { size, at: Int32Array.from(px, p => p.role === 'laser' || st.fixtures[p.f].channels < 3 ? -1 : start[p.f] + p.i * 3) };
}

/** Does what run() does, with a frame of light data: fills buf (RGBA bytes) and spill (linear light per zone), so that the LEDs and the light round them come from the same frame. */
export function receive(px: Pixel[], { at }: ChannelMap, frame: Uint8Array, buf: Uint8Array, spill: Float32Array) {
  spill.fill(0);
  for (let i = 0; i < px.length; i++) { const from = at[i], p = px[i]; for (let c = 0; c < 3; c++) { const v = from < 0 ? 0 : frame[from + c]; buf[i * 4 + c] = v; spill[p.z8 * 3 + c] += (v / 255) ** 2 * (p.weight || 0); } }
}
