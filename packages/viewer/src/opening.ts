// Plays how the stage opens: the camera arrives, or comes a little closer, while the lights come on. Any key, click or turn of the wheel ends it at once.
import type { Opening, Point3 } from '@stage/core'
import { lightsAt, openingEye, opensFor } from '@stage/core'

export interface Eye { at: Point3; look: Point3; fov: number }
export interface OpeningOptions {
  plan: Opening;
  /** Where the camera is, and putting it somewhere. */
  eye(): Eye; put(to: Eye): void;
  /** It has begun, or come to its end. */
  changed(on: boolean): void;
}

export function createOpening({ plan, eye, put, changed }: OpeningOptions) {
  let at = 0, now: { first: boolean; to: Eye } | null = null
  const end = (settle = true) => { if (!now) return; const { to } = now; now = null; if (settle) put(to); changed(false) }
  const place = () => { if (now) put(openingEye(plan, now.first, at, now.to)) }
  return {
    get on() { return !!now },
    /** Which second of the lights it is, for the picture. */
    get light() { return now && { plan, t: lightsAt(plan, now.first, at) } },
    /** Ends in the view that the camera has now. first: arrives there from the plain. */
    play(first: boolean) { end(); at = 0; now = { first, to: eye() }; place(); changed(true) },
    step(dt: number) { if (!now) return; at += dt; if (at >= opensFor(plan, now.first)) end(); else place() },
    /** settle: the camera is at once where it was going. Otherwise it stays, because somebody takes it. */
    end,
  }
}
export type OpeningPlay = ReturnType<typeof createOpening>
