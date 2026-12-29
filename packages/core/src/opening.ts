// How a stage opens: the lights come on one after the other, and the first time the camera arrives from the plain meanwhile.
// The Unreal app does the same sums for the camera in tools/unreal/StageSimulator/Source/StageSimulator/Opening.h, and opening.test.ts there compares the two.
import type { Point3, View } from './types.ts'

/** Between two seconds something comes up from nothing to all of it. */
export type Rise = [from: number, to: number]
export interface Opening {
  /** Seconds until all lights are on, as light() counts them. */
  long: number;
  /** How much of its light a pixel has at that second, from 0 to 1. */
  light(p: any, t: number): number;
  /** The projection on the tent, and the laser. */
  tent: Rise; laser: Rise;
  /** The first time the camera arrives at the first view: how many seconds that takes, when the lights begin, where it starts, and what pulls its way aside. */
  arrives: { seconds: number; dark: number; from: { at: Point3; look: Point3; fov: number }; by: { at: Point3; look: Point3 } };
  /** Later it only takes so many seconds, in the view that somebody had last. */
  quick: number;
}

const share = (k: number) => Math.min(1, Math.max(0, k))
/** How far a rise is at second t, from 0 to 1. It begins and ends softly. */
export const risen = ([from, to]: Rise, t: number) => { const k = share((t - from) / (to - from)); return k * k * (3 - 2 * k) }

/** Seconds that the whole opening takes. */
export const opensFor = ({ arrives, long, quick }: Opening, first: boolean) => first ? Math.max(arrives.seconds, arrives.dark + long) : quick
/** The second of the lights at second t of the opening. */
export const lightsAt = ({ arrives, long, quick }: Opening, first: boolean, t: number) => first ? Math.max(0, t - arrives.dark) : t / quick * long

const CLOSER = .1 // later, the camera comes closer by this share of its way to what it looks at
/** Where the camera is at second t on its way to a view. */
export function openingEye({ arrives, quick }: Opening, first: boolean, t: number, to: Pick<View, 'at' | 'look' | 'fov'>): { at: Point3; look: Point3; fov: number } {
  if (!first) { const far = 1 + CLOSER * (1 - share(t / quick)) ** 3; return { at: to.at.map((v, i) => to.look[i] + (v - to.look[i]) * far) as Point3, look: to.look, fov: to.fov } }
  const { from, by } = arrives, k = risen([0, arrives.seconds], t), bend = (a: Point3, b: Point3, c: Point3) => a.map((v, i) => (1 - k) ** 2 * v + 2 * k * (1 - k) * b[i] + k * k * c[i]) as Point3
  return { at: bend(from.at, by.at, to.at), look: bend(from.look, by.look, to.look), fov: from.fov + (to.fov - from.fov) * k }
}
