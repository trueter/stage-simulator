// A demo: one continuous camera flight, without a cut.
// Only the clock and the camera follow the table. The lights, the laser and the mirror balls keep their own pace.
import type { Point2, Point3 } from './types.ts';

/** What a part of the demo shows besides its program. Extras can read keys of their own. */
export interface Cue { laser?: Record<string, any>; [extra: string]: any }
export interface FlightPlan {
  /** How much faster the flight and the day pass than the seconds in the table. */
  pace?: number;
  /** Seconds, clock (past 24 for the next day), camera, looking at, lens. A whole day ends where it began, so it can start again without a jump. */
  way: [seconds: number, clock: number, camera: Point3, look: Point3, lens: number][];
  /** From second, program, and what goes with it. Without a laser, the laser is off. */
  cues: [from: number, program: string, cue?: Cue][];
}
/** A part of the demo: from and to in seconds, its program and what goes with it. */
export interface FlightPart { from: number; to: number; program: string; cue: Cue }
/** A value at each of the plan's points, and how fast it changes there, for each second of the table. */
export interface Curve { at: number[]; slope: number[] }
export type Flight = ReturnType<typeof createFlight>;

export function createFlight({ pace = 1, way, cues }: FlightPlan) {
  const S = way.map(w => w[0]), n = S.length;
  // A curve through all points whose speed never jumps (a cubic spline, resting at both ends).
  function spline(at: number[]): Curve {
    const a = [0], b = [1], c = [0], d = [0], slope = Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) { const h = S[i] - S[i - 1], k = S[i + 1] - S[i]; a[i] = 1 / h; b[i] = 2 / h + 2 / k; c[i] = 1 / k; d[i] = 3 * ((at[i] - at[i - 1]) / h ** 2 + (at[i + 1] - at[i]) / k ** 2); }
    for (let i = 1; i < n - 1; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
    for (let i = n - 2; i > 0; i--) slope[i] = (d[i] - c[i] * slope[i + 1]) / b[i];
    return { at, slope };
  }
  const on = ({ at: y, slope: m }: Curve, t: number) => { let i = 0; while (i < n - 2 && t >= S[i + 1]) i++; const h = S[i + 1] - S[i], u = (t - S[i]) / h, v = 1 - u; return v * v * ((1 + 2 * u) * y[i] + u * h * m[i]) + u * u * ((3 - 2 * u) * y[i + 1] - v * h * m[i + 1]); };
  // The same for the clock, but it can never run backwards.
  function onward(at: number[]): Curve {
    const s = S.slice(1).map((t, i) => (at[i + 1] - at[i]) / (t - S[i])); return { at, slope: at.map((_, i) => i === 0 ? s[0] : i === n - 1 ? s[n - 2] : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i])) };
  }
  const col = (f: (w: FlightPlan['way'][number]) => number) => way.map(f), away = way.map(([, , p, l]) => l.map((v, i) => v - p[i])), turn = away.map(v => Math.atan2(v[0], v[2])); // the way it looks is kept as a turn and a tilt, so the camera pans evenly
  for (let i = 1; i < n; i++) turn[i] = turn[i - 1] + Math.atan2(Math.sin(turn[i] - turn[i - 1]), Math.cos(turn[i] - turn[i - 1]));
  const curves = { hour: onward(col(w => w[1])), x: spline(col(w => w[2][0])), y: spline(col(w => w[2][1])), z: spline(col(w => w[2][2])), pan: spline(turn), tilt: spline(away.map(v => Math.atan2(v[1], Math.hypot(v[0], v[2])))), lens: spline(col(w => w[4])) };

  const flight = {
    /** How many seconds it takes. */
    long: S[n - 1] / pace,
    /** All that at() is made of, for the Unreal app: seconds of the table, which pass `pace` times as fast, and the curves over them. */
    seconds: S, pace, curves,
    /** Its parts, in seconds as it plays. */
    parts: cues.map(([from, program, cue], i): FlightPart => ({ from: from / pace, to: (cues[i + 1]?.[0] ?? S[n - 1]) / pace, program, cue: cue ?? {} })),
    at(sec: number) {
      const t = Math.min(S[n - 1], Math.max(0, sec * pace)), p: Point3 = [on(curves.x, t), on(curves.y, t), on(curves.z, t)], a = on(curves.pan, t), e = on(curves.tilt, t), i = Math.max(0, cues.findLastIndex(s => t >= s[0] - 1e-6)) /* the start of a part belongs to it, also after rounding */, c = cues[i], soft = Math.min(Math.max(0, t - c[0]), (cues[i + 1]?.[0] ?? S[n - 1]) - t) / pace / 1.5;
      return { hour: on(curves.hour, t), part: i, program: c[1], cue: c[2] ?? {}, laserLevel: Math.max(0, Math.min(1, soft)), /* the laser comes and goes softly between two cues */ p, look: [p[0] + 9 * Math.sin(a) * Math.cos(e), p[1] + 9 * Math.sin(e), p[2] + 9 * Math.cos(a) * Math.cos(e)] as Point3, a, e, fov: on(curves.lens, t) };
    },
    /** Points [x, z] that it passes at the height of people's heads. Nobody should stand there. */
    low: (): Point2[] => Array.from({ length: 700 }, (_, i) => flight.at(i / 699 * flight.long).p).filter(p => p[1] < 2.7).map((p): Point2 => [p[0], p[2]]),
  };
  return flight;
}
