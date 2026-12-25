// The light demos without the app: asks the script for a frame as Source/StageApp/DemoPlayer does.
import vm from 'node:vm';
import { demoScript } from '../app.ts';

export const TENT_BYTES = 44, CHOICE_BYTES = 88; // Tent and Choices in DemoScript.h
/** In the order of Choices in DemoScript.h. */
export interface Choices { level: number; spirals: number; poles: number; wireTime: number; turn: number; logo: number; logoWay: number; edge: number; edgeWay: number; signTime: number; clock: number }

/** old: takes away what JavaScript has learnt since 2017, because the engine of Windows does not know it. */
export async function demoPlayer(size: number, windows = false, old = '') {
  const demos = vm.runInNewContext(`${old}${await demoScript(windows)};demos`);
  /** Nothing is chosen but for what is in more, and all clocks are alike. */
  return (choice: number, t: number, more: Partial<Choices> = {}) => {
    const frame = new Uint8Array(size + TENT_BYTES + CHOICE_BYTES), c: Choices = { level: 1, spirals: 0, poles: 0, wireTime: t, turn: .5, logo: 0, logoWay: 1, edge: 0, edgeWay: -1, signTime: t, clock: t, ...more };
    frame.set(new Uint8Array(new Float64Array([c.level, c.spirals, c.poles, c.wireTime, c.turn, c.logo, c.logoWay, c.edge, c.edgeWay, c.signTime, c.clock]).buffer), size + TENT_BYTES);
    const shows: number = demos.draw(choice, t, frame); return { shows, lights: frame.slice(0, size), tent: new Float32Array(frame.slice(size, size + TENT_BYTES).buffer) };
  };
}
