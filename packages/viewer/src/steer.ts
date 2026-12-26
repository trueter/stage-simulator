// The camera by hand, as in the Unreal app (StageCamera.cpp): walking with keys, looking around from where you stand, and the flight to a view.
import type { Quaternion } from 'three'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { StageScene } from '@stage/renderer'
import { WALK } from './keys.ts'

const UP = new Vector3(0, 1, 0), LOWEST = .4, HIGHEST = 20, ASIDE = { near: 60, high: 3000 } // metres, for the point that the camera looks at
const FLIGHT = { short: 1.1, long: 2.6, far: 200 } // seconds, and from how many metres on a flight takes longer
/** Slow, fast, slow. */
const ease = (k: number) => k < .5 ? (2 * k) ** 2.5 / 2 : 1 - (2 * (1 - k)) ** 2.5 / 2

export interface SteerOptions {
  scene: StageScene; view: HTMLElement;
  calm: boolean;
  /** Nobody can move the camera now. */
  still(): boolean;
  /** Somebody takes the camera. */
  taken(): void;
}

export function steering({ scene, view, calm, still, taken }: SteerOptions) {
  const { cam, ctl, gl } = scene, held = new Set<string>(), pace = new Vector3(), way = new Vector3(), right = new Vector3(), ahead = new Vector3(), was = new Vector3()
  let trip: { at: number; long: number; from: Pose; to: Pose } | null = null
  interface Pose { p: Vector3; q: Quaternion; far: number; fov: number }
  const pose = (): Pose => { const eye = new PerspectiveCamera(); eye.position.copy(cam.position); eye.lookAt(ctl.target); return { p: eye.position, q: eye.quaternion, far: cam.position.distanceTo(ctl.target), fov: cam.userData.fov || 56 } }

  // ---- Alt and drag: the eye stays, what it looks at moves ----
  let last: { id: number; x: number; y: number } | null = null, altUsed = false
  view.addEventListener('pointerdown', e => {
    trip = null; if (!e.altKey || e.button !== 0 || e.pointerType === 'touch' || e.target !== gl.domElement) return
    e.stopPropagation(); if (still()) return
    altUsed = true; taken(); last = { id: e.pointerId, x: e.clientX, y: e.clientY }; gl.domElement.setPointerCapture(e.pointerId)
  }, true) // before the controls hear of it
  view.addEventListener('wheel', () => { trip = null }, { capture: true, passive: true })
  addEventListener('pointermove', e => {
    if (e.pointerId !== last?.id) return
    const turn = (cam.userData.fov || 56) * 1.5 * MathUtils.DEG2RAD / Math.max(1, view.clientHeight), dir = ctl.target.clone().sub(cam.position), far = dir.length()
    const pan = Math.atan2(dir.x, -dir.z) + (e.clientX - last.x) * turn, tilt = MathUtils.clamp(Math.asin(MathUtils.clamp(dir.y / far, -1, 1)) - (e.clientY - last.y) * turn, -89 * MathUtils.DEG2RAD, (scene.high ? -43 : 77) * MathUtils.DEG2RAD)
    dir.set(Math.sin(pan) * Math.cos(tilt), Math.sin(tilt), -Math.cos(pan) * Math.cos(tilt)); last.x = e.clientX; last.y = e.clientY
    const down = scene.high ? Infinity : (cam.position.y - LOWEST) / Math.max(1e-6, -dir.y) // to where the look meets the ground: the controls would lift a point below it, and the camera with it
    ctl.target.copy(cam.position).addScaledVector(dir, dir.y < 0 ? Math.max(ctl.minDistance, Math.min(far, down)) : far)
  })
  for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => { if (e.pointerId === last?.id) last = null })
  addEventListener('keyup', e => { held.delete(e.key.toLowerCase()); if (e.key === 'Alt' && altUsed) { altUsed = false; e.preventDefault() } }) // else Windows opens the browser's menu
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) held.clear() }) // a Mac does not tell when a key is let go meanwhile
  addEventListener('blur', () => held.clear()) // or a key that is let go in another window would walk on forever

  /** Time passes for a flight to a view, or for a walk. Returns true while a flight holds the camera. */
  function step(dt: number) {
    if (trip) {
      trip.at += dt; const { from, to } = trip, k = ease(Math.min(1, trip.at / trip.long)); if (trip.at >= trip.long) trip = null
      cam.position.lerpVectors(from.p, to.p, k); cam.quaternion.slerpQuaternions(from.q, to.q, k); cam.userData.fov = MathUtils.lerp(from.fov, to.fov, k)
      ctl.target.copy(cam.position).addScaledVector(cam.getWorldDirection(ahead), MathUtils.lerp(from.far, to.far, k)); scene.lens(); cam.lookAt(ctl.target); return true
    }
    way.set(0, 0, 0); for (const key of held) { const [x, y, z] = WALK[key]; way.x += x; way.y += y; way.z += z }
    way.set(Math.sign(way.x), Math.sign(way.y), Math.sign(way.z)); pace.lerp(way, 1 - Math.exp(-dt * 14)); if (pace.lengthSq() < 1e-5) return false
    const { high } = scene, speed = MathUtils.clamp(cam.position.distanceTo(ctl.target) * .6, 1.5, high ? 2600 : 15) * dt, aside = high ? ASIDE.high : ASIDE.near
    right.setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize(); ahead.crossVectors(UP, right); was.copy(ctl.target)
    ctl.target.addScaledVector(right, pace.x * speed).addScaledVector(ahead, pace.z * speed); ctl.target.y += pace.y * speed
    { const { x, z } = scene.home; ctl.target.set(MathUtils.clamp(ctl.target.x, x - aside, x + aside), MathUtils.clamp(ctl.target.y, Math.min(LOWEST, was.y), Math.max(HIGHEST, was.y)), MathUtils.clamp(ctl.target.z, z - aside, z + aside)) } cam.position.add(ctl.target).sub(was)
    return false
  }
  return {
    step,
    walk(key: string) { if (still()) return; trip = null; taken(); held.add(key) },
    /** Lets `go` set the camera to a view, and flies there from where it was. Between the ground and the view from high above it jumps, because they do not show the same world. */
    fly(go: () => void) {
      const from = pose(), { high } = scene; go(); trip = null; if (calm || high !== scene.high) return
      const to = pose(); trip = { at: 0, long: from.p.distanceTo(to.p) > FLIGHT.far ? FLIGHT.long : FLIGHT.short, from, to }; cam.position.copy(from.p); cam.quaternion.copy(from.q); cam.userData.fov = from.fov; ctl.target.copy(from.p).addScaledVector(cam.getWorldDirection(ahead), from.far); scene.lens()
    },
    /** Ends a flight to a view where it is. */
    halt() { trip = null },
    stop() { trip = null; held.clear(); pace.set(0, 0, 0) },
  }
}
