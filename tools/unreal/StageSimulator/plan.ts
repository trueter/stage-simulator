// The measured drawing for the app's plan mode, and the wiring, from the same source as on the stage page. app.ts writes them to Content/Data/plan.txt and wiring.txt.
// Plain lines of text, one thing each, so that Source/StageSimulator/Plan can read them without Unreal: a word that says what it is, then its values.
import type { Vector3 } from 'three'
import { drawnParts, namesOf, readings, SHEETS, taskText } from '@stage/core'
import type { Drawing, DrawingSheet, Stage } from '@stage/core'

/** Tenths of a millimetre are plenty. */
const list = (n: ArrayLike<number>) => Array.from(n, v => String(+v.toFixed(4) || 0)).join(' ')
const color = (c: number) => c.toString(16).padStart(6, '0')

export function planText(title: string, st: Stage, plan: Drawing | undefined = st.def.drawing) {
  const { def, sizes } = st; if (!plan) throw new Error(`${def.id} has no drawing.`)
  const out = [`title ${title}`, `date ${plan.date}`, `called ${plan.called ?? 'stage drawing'}`, `first ${plan.first.join(' ')}`], { solids, lines } = drawnParts(def, st, sizes, plan)
  for (const [id, { name, hint }] of Object.entries(SHEETS)) out.push(`sheet ${id} ${list(plan.box[id as DrawingSheet])} ${name}`, `hint ${hint}`)
  for (const [id, words] of Object.entries(namesOf(plan, st))) for (const [text, ...at] of words) out.push(`word ${id} ${list(at)} ${text}`)
  let part = ''
  for (const d of readings(plan.measure(st, sizes))) {
    if (d.part !== part) out.push(`part ${part = d.part}`)
    out.push(`reading ${d.code} ${d.kind} ${d.name}`, `says ${d.text}`, `why ${d.why}`)
    for (const [id, points] of Object.entries(d.at)) out.push(`at ${id} ${list(points.flatMap((p: Vector3) => p.toArray()))}`)
  }
  for (const { geo, tone, side, width, edges } of solids) out.push(`solid ${color(plan.tones[tone])} ${side} ${width}`, `faces ${list((geo.index ? geo.toNonIndexed() : geo).attributes.position.array)}`, `edges ${list(edges)}`)
  for (const l of lines) out.push(`lines ${color(l.color)} ${l.width} ${l.dash ?? 0} ${l.snaps ? 1 : 0} ${l.only?.join(',') ?? 'all'}`, `through ${list(l.points)}`)
  for (const l of plan.legend ?? []) out.push(`legend ${color(l.color)} ${l.dash ? 1 : 0} ${l.name}`)
  for (const q of plan.questions ?? []) out.push(`question ${q.code} ${q.ask}`, `assumed ${q.assumed}`, `how ${q.how}`)
  if (plan.questions) out.push(...taskText(plan, title).split('\n').map(line => `task ${line}`.trimEnd()))
  return out.join('\n') + '\n'
}
