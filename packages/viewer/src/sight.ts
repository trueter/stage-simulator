// How the drawing is seen: flat, as builders draw, where a metre is as long everywhere, or from a place on the stage, as the camera there sees it.
// The Unreal app has the same in Plan/PlanDrawing.h and PlanDrawing.cpp, and tools/unreal/StageSimulator/plan.test.ts compares the two.
import { MathUtils, Vector3 } from 'three'
import type { DrawingSheet } from '@stage/core'

type Spot = [x: number, y: number]
/** In perspective nothing nearer than this shows, in metres. */
export const CLOSEST = .1
/** Without perspective a look begins so far in front of everything. */
const BACKWARDS = 100
const { min, max, sin, cos, asin, atan2 } = Math

interface Seen {
  at: DrawingSheet;
  /** In perspective. */
  deep: boolean;
  /** Right, up and ahead. */
  R: Vector3; U: Vector3; F: Vector3;
  /** Zero without perspective. */
  eye: Vector3;
  /** Where the eye is on the screen, or the point zero. */
  middle: Spot;
  /** Pixels a metre, in perspective one metre in front of the eye. */
  k: number;
  /** The size of the screen. */
  W: number; H: number;
}
export class Sight implements Seen {
  at: DrawingSheet; deep: boolean; R: Vector3; U: Vector3; F: Vector3; eye: Vector3; middle: Spot; k: number; W: number; H: number
  constructor({ at, deep, R, U, F, eye, middle, k, W, H }: Seen) { this.at = at; this.deep = deep; this.R = R; this.U = U; this.F = F; this.eye = eye; this.middle = middle; this.k = k; this.W = W; this.H = H }

  /** Metres in front of the eye. */
  depth(p: Vector3) { return (p.x - this.eye.x) * this.F.x + (p.y - this.eye.y) * this.F.y + (p.z - this.eye.z) * this.F.z }
  shows(p: Vector3) { return !this.deep || this.depth(p) >= CLOSEST }
  /** Pixels a metre at this place. */
  fine(p: Vector3) { return this.deep ? this.k / max(this.depth(p), CLOSEST) : this.k }
  /** In perspective only for what it shows. */
  toScreen(p: Vector3): Spot { const { R, U, eye, middle: [x, y] } = this, k = this.fine(p); return [x + (p.dot(R) - eye.dot(R)) * k, y - (p.dot(U) - eye.dot(U)) * k] }
  /** What lies under a place on the screen: everything at from + way * depth. */
  through(x: number, y: number): { from: Vector3; way: Vector3 } {
    const aside = this.R.clone().multiplyScalar((x - this.middle[0]) / this.k).addScaledVector(this.U, (this.middle[1] - y) / this.k)
    return this.deep ? { from: this.eye.clone(), way: aside.add(this.F) } : { from: aside.addScaledVector(this.F, -BACKWARDS), way: this.F.clone() }
  }
  /** The part of a line that it shows, if any. */
  cut(a: Vector3, b: Vector3): [Vector3, Vector3] | null {
    const A = this.shows(a), B = this.shows(b); if (A && B) return [a, b]; if (!A && !B) return null
    const from = this.depth(a), at = a.clone().lerp(b, (CLOSEST - from) / (this.depth(b) - from)); return A ? [a, at] : [at, b]
  }
}

/** Right, up and ahead. az: turned to the right from the way the audience looks. el: how far it looks down. */
export function facing(az: number, el: number): [Vector3, Vector3, Vector3] {
  const right = new Vector3(cos(az), 0, sin(az)), ahead = new Vector3(sin(az) * cos(el), -sin(el), -cos(az) * cos(el)); return [right, right.clone().cross(ahead), ahead]
}

/** A place on the stage and where the camera there looks. */
export interface Stand {
  at: Vector3; target: Vector3;
  /** From the top to the bottom of the window, in degrees. */
  fov: number;
  /** Far above the whole city, where the camera has limits of its own. */
  high: boolean;
  /** The camera stays near this place: the stage, or the burning heart. */
  home: { x: number; z: number };
}
/** A part of the screen. */
export interface Room { left: number; top: number; right: number; bottom: number }

const FLOOR = .3, NEAREST = .6, FURTHEST = 60, ASIDE = 60, HIGH = { nearest: 60, furthest: 2600, aside: 3000, flattest: MathUtils.degToRad(43) } // metres, as in scene.ts and StageCamera.cpp

/** The 3D drawing as the camera of the stage sees the stage, every point at the same place in the window. window: all of it, seen from the drawing, which is only a part. */
export function standing({ at, target: to, fov, high, home }: Stand, window: Room) {
  const target = to.clone(), way = to.clone().sub(at), tall = () => max(1, window.bottom - window.top); let far = max(way.length(), .01), az = atan2(way.x, -way.z), el = asin(MathUtils.clamp(-way.y / far, -1, 1)), gone = false
  const sight = (W = 1, H = 1) => { const [R, U, F] = facing(az, el); return new Sight({ at: '3d', deep: true, R, U, F, eye: target.clone().addScaledVector(F, -far), middle: [(window.left + window.right) / 2, (window.top + window.bottom) / 2], k: tall() / 2 / Math.tan(MathUtils.degToRad(fov) / 2), W, H }) }
  /** Above the ground and near the stage. */
  function hold() {
    const aside = high ? HIGH.aside : ASIDE; target.set(MathUtils.clamp(target.x, home.x - aside, home.x + aside), MathUtils.clamp(target.y, FLOOR + .1, 20), MathUtils.clamp(target.z, home.z - aside, home.z + aside)); gone = true
    el = min(MathUtils.degToRad(89), high ? max(HIGH.flattest, el) : max(MathUtils.degToRad(-77), -asin(min(1, (target.y - FLOOR) / far)), el)) // looking up from the ground
  }
  return {
    sight, high,
    /** Whether a hand has moved it away from there since. */
    get gone() { return gone },
    now: (): Stand => ({ at: sight().eye, target: target.clone(), fov, high, home }),
    /** As fast as on the stage: once round for the height of the window. */
    turn(dx: number, dy: number) { const rate = Math.PI * 2 / tall(); az += dx * rate; el += dy * rate; hold() },
    move(dx: number, dy: number) { const { R, U, k } = sight(); target.addScaledVector(U, dy * far / k).addScaledVector(R, -dx * far / k); hold() },
    /** Closer to the point that it turns round, which moves so that the pointer stays where it is. */
    zoom(by: number, x: number, y: number) {
      const { R, U, F, k, middle } = sight(), was = far, wanted = was / by; if (wanted < NEAREST && !high) target.addScaledVector(F, min(1, 1.4 * Math.log(by))) // on past it, so that it never feels stuck
      far = high ? MathUtils.clamp(wanted, HIGH.nearest, HIGH.furthest) : MathUtils.clamp(wanted, NEAREST, FURTHEST)
      target.addScaledVector(R, (x - middle[0]) * (was - far) / k).addScaledVector(U, (middle[1] - y) * (was - far) / k); hold()
    },
    /** The drawing has another size now: so many times as wide and as tall. */
    resize(wide: number, tall: number) { window = { left: window.left * wide, right: window.right * wide, top: window.top * tall, bottom: window.bottom * tall } },
  }
}
export type Standing = ReturnType<typeof standing>
