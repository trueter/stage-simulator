// Finds mistakes in stages before anyone builds or patches them: pnpm check [event] [stage]
import fs from 'node:fs'
import path from 'node:path'
import * as T from 'three'
import { buildStage, createFlight, createSky, exportFiles } from '@stage/core'
import type { DrawingRow, Fixture, FlightPlan, Stage } from '@stage/core'
import { allStages, main, stop } from '@tools/events'
import type { Found } from '@tools/events'
import '@tools/export/file-reader'

/** The camera of the demo keeps this far from everything, in metres. */
const CLEARANCE = .7

export function zoneMistakes({ fixtures, zones }: Stage) {
  const known = new Set(zones.map(z => z.id))
  return fixtures.filter(f => f.px && !known.has(f.zone)).map(f => f.zone ? `Light "${f.id}" is in the zone "${f.zone}", which this stage does not have.` : `Light "${f.id}" has no zone.`)
}

/** Words of a guess. A picture shows no size either, so what was read off one is a guess too. */
const GUESSED = /\b(?:assum\w*|guess\w*|estimat\w*|by eye|read off [^.]*(?:picture|perspective)\w*)/i
/** Sizes in the measured drawing that count as known, although their source says that they are not. A text that starts with "Measured" may tell what was assumed before. */
export function factMistakes(rows: DrawingRow[]) {
  const kinds = new Map(rows.map(([code, , kind]) => [code, kind])), problems: string[] = []
  for (const [code, name, kind, why = ''] of rows) {
    if (kind !== 'given' || why.startsWith('Measured')) continue
    const said = `Size ${code}, "${name}", counts as known ('given'), but`, guess = GUESSED.exec(why)?.[0], unsure = /worked out from ([^.]*)/i.exec(why)?.[1].match(/\b[A-Z]+\d+\b/g)?.filter(from => kinds.get(from) !== 'given') ?? []
    if (!why.trim()) problems.push(`${said} has no source.`)
    if (guess) problems.push(`${said} its source says "${guess}". Then it is 'est', or the source is an old one.`)
    if (unsure.length) problems.push(`${said} it is worked out from ${unsure.join(' and ')}, which ${unsure.length === 1 ? 'is' : 'are'} not.`)
  }
  return problems
}

/** The addresses a light takes, as [universe, first, last]. */
function addresses(f: Fixture) {
  const out: [number, number, number][] = [], perUniverse = f.kind === 'line' ? 510 : 512; let left = f.channels, universe = f.universe, first = f.address // whole pixels only: 170 to a universe
  while (left > 0) { const n = Math.min(left, perUniverse - first + 1); if (n <= 0) break; out.push([universe, first, first + n - 1]); left -= n; universe++; first = 1 }
  return { out, left }
}
export function addressMistakes({ fixtures }: Stage) {
  const problems: string[] = [], used = new Map<number, [number, number, string][]>()
  for (const f of fixtures) {
    const { out, left } = addresses(f); if (left > 0 || f.address < 1) problems.push(`Light "${f.id}" does not fit at address ${f.universe}.${f.address}.`)
    for (const [u, a, b] of out) { const there = used.get(u) ?? []; used.set(u, there); for (const [c, d, id] of there) if (a <= d && c <= b) problems.push(`Lights "${id}" and "${f.id}" share addresses in universe ${u}.`); there.push([a, b, f.id]) }
  }
  return problems
}

export function flightMistakes(plan: FlightPlan, st: Stage) {
  const flight = createFlight(plan), solid = st.meshes.filter(m => m.mat !== 'floor' && m.mat !== 'beam' && !/^rug|fringe/.test(m.name)), near = new Map<string, [number, number]>(), tri = new T.Triangle(), q = new T.Vector3(), p = new T.Vector3(), low: number[] = []
  for (const m of solid) m.geo.computeBoundingBox()
  for (let s = 0; s <= flight.long; s += .1) {
    p.set(...flight.at(s).p); if (p.y < .3) low.push(s)
    for (const m of solid) {
      if (m.geo.boundingBox!.distanceToPoint(p) > CLEARANCE) continue
      const a = m.geo.attributes.position as T.BufferAttribute, ix = m.geo.index, count = ix ? ix.count : a.count, corner = (i: number) => ix ? ix.getX(i) : i; let d = Infinity
      for (let i = 0; i < count; i += 3) { tri.a.fromBufferAttribute(a, corner(i)); tri.b.fromBufferAttribute(a, corner(i + 1)); tri.c.fromBufferAttribute(a, corner(i + 2)); tri.closestPointToPoint(p, q); d = Math.min(d, q.distanceTo(p)) }
      if (d < CLEARANCE && d < (near.get(m.name)?.[0] ?? Infinity)) near.set(m.name, [d, s])
    }
  }
  const problems = [...near].map(([name, [d, s]]) => `The demo flies ${d.toFixed(2)} m from "${name}" at ${s.toFixed(1)} s. The least is ${CLEARANCE} m.`); if (low.length) problems.push(`The demo flies too close to the ground at ${low[0].toFixed(1)} s.`)
  return problems
}

/** Are two numbers the same, but for rounding? Computers and versions of Node differ in the last digit of a sine or a power. */
const close = (x: number, y: number) => Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x))
/** Are two GLB models the same? Fractions, in the description and in the data behind it, may differ by a rounding error. Everything else has to be equal. */
export function sameModel(a: Uint8Array, b: Uint8Array) {
  const read = (x: Uint8Array) => { const n = new DataView(x.buffer, x.byteOffset).getUint32(12, true); return { json: JSON.parse(new TextDecoder().decode(x.subarray(20, 20 + n))), data: Buffer.from(x.subarray(28 + n)) } }, A = read(a), B = read(b)
  const same = (x: any, y: any): boolean => typeof x === 'number' && typeof y === 'number' ? close(x, y) : x && y && typeof x === 'object' && typeof y === 'object' ? Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => same(x[k], y[k])) : x === y
  if (A.data.length !== B.data.length || !same(A.json, B.json)) return false
  const FLOAT = 5126, fractions = new Set<number>(A.json.accessors.filter((x: any) => x.componentType === FLOAT).map((x: any) => x.bufferView))
  for (const [i, { byteOffset = 0, byteLength }] of A.json.bufferViews.entries()) {
    const x = A.data.subarray(byteOffset, byteOffset + byteLength), y = B.data.subarray(byteOffset, byteOffset + byteLength)
    if (x.equals(y)) continue
    if (!fractions.has(i)) return false
    for (let at = 0; at < byteLength; at += 4) if (!close(x.readFloatLE(at), y.readFloatLE(at))) return false
  }
  return true
}
export async function exportMistakes(st: Stage, { event, placement, exportsDir }: Found) {
  const files = await exportFiles(st), old: string[] = [], again = `Run: pnpm export ${event.id} ${placement.stage.id}`
  for (const [name, data] of Object.entries(files)) {
    const file = path.join(exportsDir, name); if (!fs.existsSync(file)) { old.push(`${name} is missing. ${again}`); continue }
    const bytes = typeof data === 'string' ? Buffer.from(data) : data, saved = fs.readFileSync(file)
    if (Buffer.compare(bytes, saved) !== 0 && !(name.endsWith('.glb') && sameModel(bytes, saved))) old.push(`${name} no longer matches the stage. ${again}`)
  }
  return old
}

export async function checkStage(found: Found) {
  const { placement, event } = found, st = buildStage(placement.stage), plan = placement.stage.show?.flight?.(createSky(event.site, placement.heading)), { drawing, wiring } = placement.stage
  return [...zoneMistakes(st), ...addressMistakes(st), ...factMistakes([drawing, wiring].flatMap(d => d ? d.measure(st, st.sizes) : [])), ...(plan ? flightMistakes(plan, st) : []), ...await exportMistakes(st, found)]
}

if (main(import.meta)) {
  const [event, stage] = process.argv.slice(2), stages = (await allStages(event)).filter(f => !stage || f.placement.stage.id === stage); let bad = 0
  if (!stages.length) stop(`${event} has no stage "${stage}".`)
  for (const found of stages) { const problems = await checkStage(found); bad += problems.length; console.log(`${found.event.id} / ${found.placement.stage.id}: ${problems.length ? problems.length + (problems.length === 1 ? ' problem' : ' problems') : 'fine'}`); for (const p of problems) console.log('  ' + p) }
  if (bad) process.exitCode = 1
}
