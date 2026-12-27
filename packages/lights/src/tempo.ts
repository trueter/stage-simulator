// The beat of the music, counted on. Somebody taps it, or a program that hears or knows the music says it.
// The count never jumps and never runs backwards: when a tap shows that it is early or late, it runs a little slower or faster until it fits. So the lights don't twitch while somebody taps.

export const TEMPO = { min: 50, max: 200, opens: 120, bar: 4 }
/** Seconds after which a tap begins a new series; how many taps count; how much faster or slower it runs to catch up. */
const GAP = 2, TAPS = 8, CATCH = .5

/** The nearest way from one place in a circle to another. */
const nearest = (by: number, round: number) => by - Math.round(by / round) * round

export function createTempo() {
  let bpm = TEMPO.opens, beat = 0, at = -Infinity, owes = 0, taps: { t: number; n: number }[] = [], known = false
  /** Goes on to this moment, in seconds, and gives back the beats since the beginning. */
  function to(now: number) {
    if (at === -Infinity) at = now
    if (now > at) { const by = (now - at) * bpm / 60, extra = Math.max(-by * CATCH, Math.min(by * CATCH, owes)); beat += by + extra; owes -= extra; at = now }
    return beat
  }
  /** Beats a minute that are in the range, twice or half as fast if need be. */
  const fold = (v: number) => { while (v < TEMPO.min) v *= 2; while (v > TEMPO.max) v /= 2; return v }
  /** At second t the count should have been here, whole bars or beats aside. */
  const meet = (count: number, t: number, round: number) => { owes = nearest(count - (beat + (t - at) * bpm / 60), round) }
  return {
    to,
    get bpm() { return bpm },
    /** Whether somebody has said how fast the music is. */
    get known() { return known },
    /** How many taps belong to the series that goes on now. */
    get taps() { return taps.length },
    set(v: number) { if (!Number.isFinite(v)) return; bpm = Math.max(TEMPO.min, Math.min(TEMPO.max, v)); known = true; taps = [] },
    /** Twice or half as fast, if that is in the range. */
    times(k: number) { const v = bpm * k; if (v >= TEMPO.min && v <= TEMPO.max) { bpm = v; taps = [] } },
    /** Somebody taps on a beat. The first tap of a series says where the bar begins, and from the third on the speed follows. t may lie a moment back. */
    tap(t: number) {
      to(t); const last = taps[taps.length - 1] as typeof taps[number] | undefined; /* not at(-1), which Windows' JavaScript engine does not know */ if (last && t - last.t <= 0) return
      if (!last || t - last.t > GAP) { taps = [{ t, n: 0 }]; meet(0, t, TEMPO.bar); return }
      const gaps = taps.slice(1).map((p, i) => (p.t - taps[i].t) / (p.n - taps[i].n)).sort((a, b) => a - b), usual = gaps.length ? gaps[gaps.length >> 1] : t - last.t
      taps.push({ t, n: last.n + Math.max(1, Math.round((t - last.t) / usual)) }); if (taps.length > TAPS) taps.shift() // a tap that somebody left out doesn't matter
      if (taps.length < 3) return
      const n = taps.reduce((s, p) => s + p.n, 0) / taps.length, m = taps.reduce((s, p) => s + p.t, 0) / taps.length // the line that fits the taps best
      const long = taps.reduce((s, p) => s + (p.n - n) * (p.t - m), 0) / taps.reduce((s, p) => s + (p.n - n) ** 2, 0), v = 60 / long
      bpm = fold(v); known = true; meet(n + (t - m) / long, t, bpm === v ? TEMPO.bar : 1)
    },
    /** A program knows the music: its speed, and how many beats of a bar have passed at second t. any: it only knows that these are beats, not where the bar begins. */
    hear(v: number, count: number | undefined, t: number, any = false) { if (!(v > 0) || !Number.isFinite(v)) return; to(t); bpm = fold(v); known = true; taps = []; if (count !== undefined) meet(count, t, bpm === v && !any ? TEMPO.bar : 1) },
  }
}
export type Tempo = ReturnType<typeof createTempo>
