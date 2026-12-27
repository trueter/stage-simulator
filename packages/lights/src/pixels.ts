// Every pixel of a stage with what the programs want to know about it.
import type { Vector3 } from 'three'
import { outline } from '@stage/core'
import type { Role, Stage } from '@stage/core'

export interface Pixel {
  id: number;
  /** Number of its fixture, and its place in it. */
  f: number; i: number; count: number;
  role: Role;
  /** Name and number of its light zone. */
  zone: string; z8: number;
  x: number; y: number; z: number;
  /** Way along the fixture, 0 to 1; metres along the whole strip; metres from the stage's focus. */
  u: number; s: number; r: number;
  /** Colour of the fixture, 0 to 1. */
  base: number[];
  /** Metres of strip that it stands for (0 for a single light), and the size of a single light. */
  len: number; size: number;
  /** How much light it throws, compared with what is usual for its role. */
  strength: number;
  nest: number;
  /** Which spiral or pole it is on, or -1; turns of the strip, or the parts that patterns divide a straight one into; on a spiral the distance from the centre and the angle round it, 0 to 1. */
  spiral: number; pole: number; turns: number; rad: number; ang: number;
  /** On a round sign: its part (or -1), the way round clockwise from the top, and the distance from the centre. */
  sign: number; round: number; out: number;
  /** What the stage said about the fixture. */
  data: Record<string, any>;
  /** Share of its zone's light; filled in with lightPoints(). */
  weight?: number;
}

/** A strip straight down a pole has no turns. Patterns that run from turn to turn divide it into this many parts instead. */
const STRAIGHT = 12

export function pixelMap(st: Stage): Pixel[] {
  const px: Pixel[] = [], zones = st.zones.map(z => z.id), none = {}; let runS = 0, run: string | undefined, spirals = 0, poles = 0
  st.fixtures.forEach((f, number) => {
    if (!f.px) return // a machine gives no light
    f.first = px.length; const z8 = zones.indexOf(f.zone); if (z8 < 0) throw new Error(`The light "${f.id}" is in the zone "${f.zone}", which ${st.def.id} does not have.`)
    const p = outline(f), n = f.px; let k = 0, done = 0
    if (f.run !== run) { runS = 0; run = f.run }
    const spiral = f.spiral ? spirals++ : -1, pole = f.role === 'pole' ? poles++ : -1
    const col = (c: number) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], a = col(f.color), b = col(f.color2)
    for (let i = 0; i < n; i++) {
      const want = (i + .5) / n * f.len, q = (i + .5) / n; let v: Vector3 = p[0]
      if (f.kind === 'line') {
        while (k < p.length - 2 && done + p[k].distanceTo(p[k + 1]) < want) done += p[k].distanceTo(p[++k])
        v = p[k].clone().lerp(p[k + 1], Math.min(1, (want - done) / (p[k].distanceTo(p[k + 1]) || 1)))
      }
      const s1 = f.spiral && v.clone().applyMatrix4(f.spiral.inv), dx = f.sign ? v.x - f.sign.centre.x : 0, dy = f.sign ? v.y - f.sign.centre.y : 0
      px.push({
        id: px.length, f: number, i, count: n, role: f.role, zone: f.zone, z8, x: v.x, y: v.y, z: v.z, u: q, s: runS + want, r: v.distanceTo(st.focus),
        base: a.map((c, j) => c + (b[j] - c) * q), len: f.kind === 'line' ? f.len / n : 0, size: f.size || 0, strength: f.strength ?? 1, nest: f.nest ?? 0,
        spiral, pole, turns: f.wrap || (pole < 0 ? 1 : STRAIGHT), rad: s1 ? Math.min(1, Math.hypot(s1.x, s1.y) / f.spiral!.r) : 0, ang: s1 ? (Math.atan2(s1.y, s1.x) / 6.28318 + 1) % 1 : 0,
        sign: f.sign ? f.sign.part : -1, round: f.sign ? (Math.atan2(dx, dy) / 6.28318 + 1) % 1 : 0, out: f.sign ? Math.hypot(dx, dy) / f.sign.R : 0, data: f.data ?? none,
      })
    }
    if (f.run) runS += f.len
  })
  return px
}

// How much light a role gives: a strip per metre, a single light by its size. A role that is not listed counts as a plain strip or lamp.
const STRIP: Record<string, number> = { garland: .55, pole: .72, under: .7, tree: .3, flower: .03, outline: .06 }
const SINGLE: Record<string, number> = { flower: .3, cloud: .75, ornament: .08, uplight: .3, umbrella: .45, neon: .5, fill: .9, outline: .5 }, SPREAD: Record<string, number> = { fill: 2.4, uplight: 20 }

/** Pixels gathered into short pieces, weighted by how much light they give: x, y, z, weight and zone. Also gives every pixel its share. */
export function lightPoints(px: Pixel[], st: Stage): number[][] {
  const out: { x: number; y: number; z: number; w: number; len: number; f: number; zone: number }[] = [], total = new Float32Array(8); let cur: typeof out[number] | null = null
  for (const p of px) {
    if (p.role === 'laser') { p.weight = 0; continue }
    const w = p.strength * (p.len ? p.len * (STRIP[p.role] ?? .5) : (SINGLE[p.role] ?? .3) * Math.max(.4, p.size * (SPREAD[p.role] ?? 1.6))); p.weight = w; total[p.z8] += w
    const step = p.role === 'flower' || p.role === 'outline' ? 99 : p.role === 'pole' ? .8 : st.zones[p.z8].fine ? .17 : .4
    if (cur && p.len && cur.f === p.f && cur.len + p.len <= step) { const k = w / (cur.w + w); cur.x += (p.x - cur.x) * k; cur.y += (p.y - cur.y) * k; cur.z += (p.z - cur.z) * k; cur.w += w; cur.len += p.len }
    else { cur = { x: p.x, y: p.y, z: p.z, w, len: p.len, f: p.f, zone: p.z8 }; out.push(cur) }
  }
  for (const p of px) p.weight! /= total[p.z8] || 1
  return out.map(o => [o.x, o.y, o.z, o.w, o.zone])
}
