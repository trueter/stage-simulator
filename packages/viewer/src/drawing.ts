// The planning drawing: the bare structure with its measurements, for the people who build it.
// It opens at #plan (also #plan-front, #plan-side, #plan-3d, #plan-list). The mode Wiring is the same page with the cables, at #wiring and so on, for a stage that has them drawn. A place, a card's correction and what was measured by hand are the same in both. It always shows the shared sizes, whatever the Setup sliders say.
import * as T from 'three'
import type { Vector3 } from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { buildStage, defaults, drawnParts, namesOf, readings, taskText, SHEETS as VIEWS, V } from '@stage/core'
import type { DrawingNames, DrawingSheet, Reading, StageDefinition } from '@stage/core'
import { measuring } from './measure.ts'
import type { SnapPoint } from './measure.ts'
import { CLOSEST, facing, Sight, standing } from './sight.ts'
import type { Stand, Standing } from './sight.ts'
import { isTyping } from './keys.ts'
import { MODES } from './modes.ts'
import { esc } from './page.ts'

const SHEETS = { ...VIEWS, list: { name: 'List', hint: '' } }, KIND = { given: 'Known', est: 'Estimate', clash: 'Sources differ' }
type Sheet = keyof typeof SHEETS
/** The measured drawing, or the wiring. */
export type Which = 'plan' | 'wiring'
type Part = { o: T.Object3D; x?: number; only?: Sheet[]; points?: SnapPoint[] }
type Spot = [x: number, y: number]
interface Place { k: number; x: number; y: number; moved?: boolean }
interface Dim extends Omit<Reading, 'kind' | 'at'> { kind: Reading['kind'] | 'own'; at: Partial<Record<Sheet, [Vector3, Vector3, Vector3]>>; id?: number }

/** Fills the drawing pages of one stage. */
export function drawingPage(def: StageDefinition, title: string, key: string) {
  const KEY = def.storage?.fixes ?? key, $ = (id: string) => document.getElementById(id) as any, root = document.documentElement
  let which: Which = 'plan', plan = def.drawing!, sheet: Sheet = 'plan', ready = false
  /** What has been built of each. */
  const built: Partial<Record<Which, { scene: T.Scene; dims: Dim[]; parts: Part[]; names: DrawingNames }>> = {}

  // ---- The drawing ----
  const DIRS: Partial<Record<Sheet, [Vector3, Vector3]>> = { plan: [V(1, 0, 0), V(0, 0, -1)], front: [V(1, 0, 0), V(0, 1, 0)], side: [V(0, 0, 1), V(0, 1, 0)] }
  const view: Partial<Record<Sheet, Place>> = {}, turn = { az: -.62, el: .5 }; let shifted: [Place, number] | null = null, stand: Standing | null = null, fits = [1, 1], gl: T.WebGLRenderer, scene: T.Scene, cam: T.OrthographicCamera, eye: T.PerspectiveCamera, dims: Dim[], parts: Part[], names: DrawingNames, size = [1, 1], drawn = 0, open: Dim | null = null, fixes: Record<string, number> = {}, tool: ReturnType<typeof measuring>
  try { fixes = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch {}
  const axes = (): [Vector3, Vector3] => { const flat = DIRS[sheet]; if (flat) return flat; const [r, u] = facing(turn.az, turn.el); return [r, u] }
  /** Only the drawing with its numbers: no sheets, no list, no buttons. A card that is open comes back with the rest. */
  let bare = false, leaving = false; const setBare = (on: boolean) => { if (on === bare) return; bare = on; $('plan').classList.toggle('alone', on); draw() }
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) return; if (!leaving) setBare(false); leaving = false }) // Escape, which the browser keeps for itself
  /** What the 3D drawing is seen from, if someone came from the stage. */
  const stands = () => sheet === '3d' ? stand : null
  /** Builds the drawing that is open now, the first time. */
  function make() {
    const S = defaults(def), st = buildStage(def, S); dims = readings(plan.measure(st, S)); names = namesOf(plan, st, S); scene = new T.Scene(); scene.background = new T.Color(0xffffff); parts = []; built[which] = { scene, dims, parts, names }; cam ??= new T.OrthographicCamera(-1, 1, 1, -1, .1, 300); eye ??= new T.PerspectiveCamera(); gl ??= new T.WebGLRenderer({ canvas: $('pc'), antialias: true })
    const tint = (n: string, c: number) => { const m = new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, toneMapped: false }); m.name = n; return m }
    const mats = Object.fromEntries(Object.entries(plan.tones).map(([name, color]) => [name, tint(name, color)]))
    const line = (pts: ArrayLike<number>, width: number, color: number, dash?: number) => { const g = new LineSegmentsGeometry(); g.setPositions(pts as Float32Array); const o = new LineSegments2(g, new LineMaterial({ color, linewidth: width, dashed: !!dash, dashSize: dash || 1, gapSize: dash ? dash * .7 : 1, toneMapped: false })); if (dash) o.computeLineDistances(); o.frustumCulled = false; scene.add(o); return o }
    // where a measurement by hand can snap to: the ends of every edge, and the middle of the longer ones
    const ends = (pts: ArrayLike<number>) => { const out: SnapPoint[] = []; for (let i = 0; i < pts.length; i += 6) { const a = V(pts[i], pts[i + 1], pts[i + 2]), b = V(pts[i + 3], pts[i + 4], pts[i + 5]); out.push({ p: a, kind: 'corner' }, { p: b, kind: 'corner' }); if (a.distanceTo(b) > .3) out.push({ p: a.clone().lerp(b, .5), kind: 'middle' }) } return out }
    const all = drawnParts(def, st, S, plan)
    for (const { geo, tone, side: x, width, edges } of all.solids) { const m = new T.Mesh(geo, mats[tone]); m.frustumCulled = false; scene.add(m); parts.push({ o: m, x }, { o: line(edges, width, 0x20262c), x, points: ends(edges) }) }
    for (const { points, width, color, dash, only, snaps } of all.lines) parts.push({ o: line(points, width, color, dash), only, points: snaps ? ends(points) : undefined })
    if (ready) return; const shown = (at: Sheet) => parts.filter(p => inSheet(p, at))
    tool = measuring({ el: $('ps'), key: KEY + '-measured', redraw: draw, solids: at => shown(at).flatMap(p => p.o instanceof T.Mesh && !(p.o instanceof LineSegments2) ? [p.o] : []), points: at => [...shown(at).flatMap(p => p.points ?? []), ...dims.flatMap(d => d.at[at]?.slice(0, 2).map((p): SnapPoint => ({ p, kind: 'mark' })) ?? [])] })
    gestures(); ready = true
  }
  const inSheet = (p: { x?: number; only?: Sheet[] }, at: Sheet) => (!p.only || p.only.includes(at)) && !(at === 'side' && p.x === -1) // the side view is cut down the middle
  const place = (): Place => { const b = plan.box[sheet === 'list' ? 'plan' : sheet], [w, h] = size; return view[sheet] ??= { k: Math.min(w / (b[1] - b[0]), h / (b[3] - b[2])), x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2 } }
  const draw = () => { if (!drawn) drawn = requestAnimationFrame(() => { drawn = 0; paint() }) }
  function paint() {
    if (!ready || !root.classList.contains('planning') || sheet === 'list' && innerWidth < 900) return; const r = $('pc').parentElement!.getBoundingClientRect(), W = r.width, H = r.height; if (W < 2 || H < 2) return
    if (W !== size[0] || H !== size[1]) { size = [W, H]; for (const k of Object.keys(view) as Sheet[]) if (!view[k]!.moved) delete view[k]; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 3)); gl.setSize(W, H, false) }
    if (stand && (W !== fits[0] || H !== fits[1])) { stand.resize(W / fits[0], H / fits[1]); fits = [W, H] }
    const at: Sheet = sheet === 'list' ? 'plan' : sheet, L = seen(at, W, H), from = L.deep ? eye : cam
    from.up.copy(L.U)
    if (L.deep) { // the drawing is a part of the window that the stage's camera has
      const near = stand!.high ? 5 : CLOSEST, [x, y] = L.middle; eye.near = near; eye.far = stand!.high ? 8000 : 700; eye.position.copy(L.eye); eye.lookAt(L.eye.clone().add(L.F)); eye.projectionMatrix.makePerspective(-x / L.k * near, (W - x) / L.k * near, y / L.k * near, (y - H) / L.k * near, near, eye.far); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    } else { const { x, y, k } = view[at]!, hw = W / 2 / k, hh = H / 2 / k; cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.position.copy(L.R).multiplyScalar(x).addScaledVector(L.U, y).addScaledVector(L.F, -120); cam.lookAt(cam.position.clone().add(L.F)); cam.updateProjectionMatrix() }
    for (const p of parts) p.o.visible = inSheet(p, at)
    gl.render(scene, from); $('phint').textContent = L.deep ? 'As you saw it on the stage. Drag to turn, Fit shows all of it' : SHEETS[sheet].hint; notes(L); tool.seen(L)
  }
  function seen(at: Sheet, W: number, H: number): Sight {
    const keep = sheet; sheet = at; const v = place(), [R, U] = axes(), deep = stands(); sheet = keep
    return deep ? deep.sight(W, H) : new Sight({ at: at as DrawingSheet, deep: false, R, U, F: U.clone().cross(R), eye: V(0, 0, 0), middle: [W / 2 - v.x * v.k, H / 2 + v.y * v.k], k: v.k, W, H })
  }
  const f1 = (v: number) => v.toFixed(1)
  function notes(L: Sight) { // dimension lines and their labels, always the same size on the screen
    const { at, W, H, k } = L, P = (p: Vector3) => L.toScreen(p)
    const z = $('pzoom').getBoundingClientRect(), c0 = $('ps').getBoundingClientRect(), zx = bare ? W : z.left - c0.left - 8, zy = z.top - c0.top - 8, m0 = $('pm').getBoundingClientRect(), mx = bare ? W : m0.left - c0.left - 8, my = m0.bottom - c0.top + 8, inside = (c: Spot[]) => c.every(([x, y]) => x > 9 && x < W - 9 && y > (x < 260 && !bare ? 48 : 9) && y < H - 9 && !(x > zx && y > zy) && !(x > mx && y < my) && !(x < 110 && y > H - 40 && !bare))
    const taken: Spot[] = [], out: string[] = [], tags: string[] = [], hits = (x: number, y: number, ux: number, uy: number, w: number) => { const c: Spot[] = []; for (let t = -w / 2 + 7; t <= w / 2 - 7 + .1; t += Math.max(6, (w - 14) / 5)) c.push([x + ux * t, y + uy * t]); return c }, free = (c: Spot[]) => c.every(([x, y]) => taken.every(q => Math.hypot(q[0] - x, q[1] - y) > 15))
    const own = tool.made.map(({ id, at: sheet, a, b }): Dim => ({ id, code: '', name: '', part: '', why: '', kind: 'own', at: { [sheet]: [a, b, V(0, 0, 0)] }, v: 0, text: a.distanceTo(b).toFixed(2) }))
    const list = [...own, ...dims].filter(d => d.at[at]).flatMap(d => { // in perspective an end may be behind the eye
      const [a, b, o] = d.at[at]!, ends = [a, b].map(p => p.clone().add(o)), all = ends.map(p => L.shows(p)), part = L.cut(ends[0], ends[1]); if (!part) return []
      const [A, B] = part.map(P), [A0, B0] = [a, b].map((p, i) => all[i] && L.shows(p) ? P(p) : [A, B][i]); return [{ d, A0, B0, A, B, all, len: Math.hypot(B[0] - A[0], B[1] - A[1]) }]
    }).sort((x, y) => +(y.d === open) - +(x.d === open) || +(y.d.kind === 'own') - +(x.d.kind === 'own') || x.len - y.len)
    // in perspective a line can be endless, so only the part near the window counts
    const near = (a: number, b: number, wide: number, [from, to]: Spot): Spot => { if (Math.abs(b - a) < 1e-9) return a < -20 || a > wide + 20 ? [1, 0] : [from, to]; const s = (-20 - a) / (b - a), t = (wide + 20 - a) / (b - a); return [Math.max(from, Math.min(s, t)), Math.min(to, Math.max(s, t))] }
    let hidden = 0; const lines = list.flatMap(({ d, A, B, len }) => { const [from, to] = L.deep ? near(A[1], B[1], H, near(A[0], B[0], W, [0, 1])) : [0, 1]; if (from > to) return []; const n = Math.ceil(Math.min(len * (to - from), 20000) / 7) || 1; return Array.from({ length: n + 1 }, (_, i): [number, number, Dim] => { const t = from + (to - from) * i / n; return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, d] }) })
    const clear = (c: Spot[], d: Dim) => c.every(([x, y]) => lines.every(q => q[2] === d || Math.hypot(q[0] - x, q[1] - y) > 9)) // a label never sits on another measurement's line
    for (const { d, A0, B0, A, B, len, all } of list) {
      if (len < 3) continue; const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, fix = fixes[d.code], txt = fix ? '→ ' + (+fix).toFixed(2) : d.text, w = 15 + d.code.length * 7 + txt.length * 6.6 + (d.id ? 20 : 0)
      let tx = ux, ty = uy; if (tx < -.02 || Math.abs(tx) <= .02 && ty > 0) { tx = -tx; ty = -ty }
      const tries = len > w + 14 ? [.5, .35, .65, .22, .78].map(t => t * len).filter(t => t > w / 2 + 5 && t < len - w / 2 - 5) : [len + w / 2 + 7, -w / 2 - 7]; let best: [number, number, Spot[], number] | undefined
      // on the line first, then beside it
      if (len <= w + 14) tries.unshift(len / 2, len * .15, len * .85); const short = len <= w + 14
      const o = (A[0] - A0[0]) * -uy + (A[1] - A0[1]) * ux < -1 ? -14 : 14; for (const q of short ? [o, -o, 0] : [0, o, -o]) { for (const t of tries) { if (short && !q === (t >= 0 && t <= len)) continue; const x = A[0] + ux * t - uy * q, y = A[1] + uy * t + ux * q, c = hits(x, y, tx, ty, w); if (free(c) && inside(c) && clear(c, d)) { best = [x, y, c, t]; break } } if (best) break }
      if (!best && d.id) best = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, hits((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, tx, ty, w), len / 2] // what someone just measured always shows its number
      const cls = `${d.kind}${d === open ? ' on' : ''}${fix ? ' fix' : ''}`, tick = ([x, y]: Spot) => `M${f1(x - 4 * (ux - uy) * .8)} ${f1(y - 4 * (uy + ux) * .8)}L${f1(x + 4 * (ux - uy) * .8)} ${f1(y + 4 * (uy + ux) * .8)}`
      const ext = (a: Spot, b: Spot) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l < 8 ? '' : `M${f1(a[0] + (b[0] - a[0]) * 4 / l)} ${f1(a[1] + (b[1] - a[1]) * 4 / l)}L${f1(b[0] + (b[0] - a[0]) * 5 / l)} ${f1(b[1] + (b[1] - a[1]) * 5 / l)}` }
      const E = best && best[3] > len ? [B[0] + ux * 7, B[1] + uy * 7] : B, S0 = best && best[3] < 0 ? [A[0] - ux * 7, A[1] - uy * 7] : A
      const g = `<g class="dim ${cls}" data-c="${d.code}"><path class="e" d="${ext(A0, A)}${ext(B0, B)}"/><path class="l" d="M${S0.map(f1).join(' ')}L${E.map(f1).join(' ')}"/><path class="t" d="${all[0] ? tick(A) : ''}${all[1] ? tick(B) : ''}"/><path class="h" d="M${A.map(f1).join(' ')}L${B.map(f1).join(' ')}"/>`
      if (best) { taken.push(...best[2]); tags.push(`<g class="dim ${cls}" data-c="${d.code}"><g transform="translate(${f1(best[0])} ${f1(best[1])}) rotate(${f1(Math.atan2(ty, tx) * 57.2958)})"><rect x="${-w / 2}" y="-8.500" width="${w}" height="17" rx="2"/>${d.id ? `<text x="-10" y="4.500">${txt} m</text><path class="t" d="M${w / 2 - 17} -3.500l7 7m0 -7l-7 7"/><rect class="x" data-x="${d.id}" x="${w / 2 - 26}" y="-14" width="28" height="28"><title>Remove this measurement</title></rect>` : `<text y="4.500"><tspan class="c">${d.code}</tspan> ${txt}</text>`}</g></g>`) }
      else if (A[0] + B[0] > 0 && A[0] + B[0] < 2 * W && A[1] + B[1] > 0 && A[1] + B[1] < 2 * H) hidden++; out.push(g + '</g>')
    }
    for (const [t, x, y, z] of names[at] ?? []) { if (!L.shows(V(x, y, z))) continue; const [X, Y] = P(V(x, y, z)), c = hits(X, Y, 1, 0, t.length * 7 + 10); if (free(c)) { taken.push(...c); out.unshift(`<text class="n" x="${f1(X)}" y="${f1(Y + 4)}">${esc(t)}</text>`) } }
    $('ps').setAttribute('viewBox', `0 0 ${W} ${H}`); $('ps').innerHTML = out.join('') + tags.join('')
    $('pbar').hidden = L.deep; const m = [1, 2, 5, 10].find(m => m * k > 44) ?? 10; $('pbar').style.width = m * k + 'px'; $('pbar').textContent = m + ' m'; $('pmore').hidden = !hidden; $('pmore').textContent = `Zoom in for ${hidden} more`
  }
  function gestures() {
    const el = $('ps'), on = new Map<number, Spot>(); let last: [number, number[]] | null, moved = 0
    const zoom = (f: number, x: number, y: number) => { const v = place(), r = el.getBoundingClientRect(), deep = stands(); if (deep) { deep.zoom(f, x - r.left, y - r.top); return draw() } const dx = x - r.left - r.width / 2, dy = r.height / 2 - (y - r.top), k = Math.min(400, Math.max(8, v.k * f)); v.x += dx / v.k - dx / k; v.y += dy / v.k - dy / k; v.k = k; v.moved = true; draw() }
    el.addEventListener('pointerdown', (e: PointerEvent) => { el.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); last = null; if (on.size === 1) moved = 0 })
    el.addEventListener('pointermove', (e: PointerEvent) => { const p = on.get(e.pointerId); if (!p) return tool.move(e); const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); on.set(e.pointerId, [e.clientX, e.clientY]); const v = place()
      if (on.size === 1) { if (moved < 5) return; tool.leave(); if (stands()) stand!.turn(dx, dy); else if (sheet === '3d') { turn.az += dx * .008; turn.el = Math.max(.05, Math.min(1.5, turn.el + dy * .008)) } else { v.x -= dx / v.k; v.y += dy / v.k; v.moved = true } draw() }
      else { const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (last) { const mx = m[0] - last[1][0], my = m[1] - last[1][1]; if (stands()) stand!.move(mx, my); else { v.x -= mx / v.k; v.y += my / v.k } zoom(d / last[0], m[0], m[1]) } last = [d, m] } })
    const up = (e: PointerEvent) => { if (on.delete(e.pointerId) && !on.size && moved < 6 && e.type === 'pointerup') { const hit = document.elementFromPoint(e.clientX, e.clientY), g = hit?.closest?.<SVGElement>('.dim'), measured = tool.tap(e, hit); if (!measured || open) show(g && !measured ? g.dataset.c! : null) } last = null }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => tool.leave()); el.addEventListener('wheel', (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY) }, { passive: false })
    $('pin').onclick = $('pout').onclick = (e: any) => { const r = el.getBoundingClientRect(); zoom(e.currentTarget.id === 'pin' ? 1.5 : 1 / 1.5, r.left + r.width / 2, r.top + r.height / 2) }; $('pfit').onclick = () => { delete view[sheet]; if (sheet === '3d') { stand = null; Object.assign(turn, { az: -.62, el: .5 }) } draw() }
    // Keys, as in the Unreal app. Those for measuring are in measure.ts
    const middle = (f: number) => { const r = el.getBoundingClientRect(); zoom(f, r.left + r.width / 2, r.top + r.height / 2) }, back = () => { location.hash = 'stage' }
    addEventListener('keydown', e => {
      if (!root.classList.contains('planning')) return; if (isTyping(e)) { if (e.key === 'Escape') show(null); return }
      const key = e.key.toLowerCase(), n = /^Digit(\d)$/.exec(e.code)?.[1] ?? key; if (e.altKey && MODES[+n - 1]?.id === which) setBare(false) // the mode that is on already
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (key === '+' || key === '=') return middle(1.25); if (key === '-') return middle(1 / 1.25); if (e.repeat) return
      const at = (Object.keys(VIEWS) as Sheet[])[+n - 1]
      if (at) location.hash = name(at); else if (n === '0' || key === 'home') $('pfit').onclick(); else if (key === 'z') setBare(!bare); else if (key === 'h') { if (bare) { setBare(false); tool.showHelp() } else tool.toggleHelp() } else if (key === 'f') void (document.fullscreenElement ? (leaving = true, document.exitFullscreen()) : root.requestFullscreen()).catch(() => { /* the browser may refuse */ })
      else if (key === 'escape' && bare) setBare(false)
      else if (key === 'escape' && !tool.restart()) { if (open) show(null); else back() }
    })
    new ResizeObserver(draw).observe(el)
  }

  // ---- One measurement, and what people found on site ----
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(fixes)) } catch {} }
  function show(code: string | null) {
    open = dims.find(d => d.code === code) ?? null; $('pcard').hidden = !open; for (const b of $('plist').querySelectorAll('button[data-c]')) b.setAttribute('aria-pressed', b.dataset.c === code); if (shifted) { shifted[0].y = shifted[1]; shifted = null } draw(); if (!open) return
    $('pc-t').textContent = `${open.code} · ${open.part}: ${open.name.toLowerCase().replace('dj', 'DJ')}`; $('pc-v').textContent = open.text + ' m'; $('pc-k').textContent = KIND[open.kind as keyof typeof KIND]; $('pc-k').className = 'tagk ' + open.kind; $('pc-w').textContent = open.why; $('pc-i').value = fixes[open.code] ?? ''
    const at = open.at[sheet]; if (!at || innerWidth >= 900 || stands()) return // the card covers the bottom of a phone screen, so slide the drawing up to keep this line in sight
    const v = place(), U = axes()[1], y = Math.min(...[at[0], at[1]].map(p => p.clone().add(at[2]).dot(U))), H = $('ps').getBoundingClientRect().height, lift = H / 2 - (y - v.y) * v.k + 24 - (H - $('pcard').offsetHeight); if (lift > 0) { shifted = [v, v.y]; v.y -= lift / v.k; draw() }
  }
  function fixed() { const n = dims.filter(d => fixes[d.code]).length; $('pcopy').hidden = !n; $('pcopy').textContent = n === 1 ? 'Copy 1 correction' : `Copy ${n} corrections`; for (const e of $('plist').querySelectorAll('[data-f]')) { const v = fixes[e.dataset.f]; e.textContent = v ? '→ ' + (+v).toFixed(2) : '' } draw() }
  function list() {
    const row = (d: Dim, first?: unknown) => `<li><button data-c="${d.code}"><b>${d.code}</b><span>${esc(first === true ? `${d.part}: ${d.name.toLowerCase()}` : d.name)}</span><span class="v ${d.kind}"><span>${d.text}</span><i data-f="${d.code}"></i></span></button></li>`, parts = [...new Set(dims.map(d => d.part))], questions = plan.questions ?? []
    const asks = questions.length ? `<h2>Nobody knows yet</h2><p>If you can answer one of these, you help the most.</p><ul class="asks">${questions.map(q => `<li><details><summary><b>${q.code}</b><span>${esc(q.ask)}</span></summary><p>Assumed until then: ${esc(q.assumed)}</p><p>How to find out: ${esc(q.how)}</p></details></li>`).join('')}</ul><button id="ptask">Copy as a task for your agent</button>` : ''
    $('plist').innerHTML = asks + `<h2>Please check these first</h2><p>They are estimates that decide the most, or sources that differ.</p><ul>${plan.first.map(c => row(dims.find(d => d.code === c)!, true)).join('')}</ul>` + parts.map(p => `<h2>${esc(p)}</h2><ul>${dims.filter(d => d.part === p).map(row).join('')}</ul>`).join('')
    $('plist').onclick = (e: any) => { const b = e.target.closest('button'); if (b?.id === 'ptask') return void copyTask(b); if (!b) return; const d = dims.find(q => q.code === b.dataset.c)!, other = Object.keys(d.at)[0] as Sheet | undefined; if (innerWidth >= 900 && !d.at[sheet] && other) location.hash = name(other); show(b.dataset.c) }
  }
  const copyTask = async (b: HTMLElement) => { const text = taskText(plan, title); let ok = true; try { await navigator.clipboard.writeText(text) } catch { ok = false } $('ptext').hidden = ok; $('ptext').value = text; if (!ok) $('ptext').select(); const was = b.textContent; b.textContent = ok ? 'Copied, paste it to your agent' : 'Copy the text at the bottom'; setTimeout(() => { b.textContent = was; if (ok) $('ptext').value = '' }, 3000) }
  $('pc-x').onclick = () => show(null)
  $('pc-i').oninput = (e: any) => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0 && v < 100) fixes[open!.code] = v; else delete fixes[open!.code]; save(); fixed() }
  $('pc-i').onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') show(null) }
  $('pcopy').onclick = async () => { const text = `Corrections to the ${title} ${plan.called ?? 'stage drawing'} of ${plan.date}\n` + dims.filter(d => fixes[d.code]).map(d => `${d.code} (${d.part}: ${d.name.toLowerCase().replace('dj', 'DJ')}) is ${(+fixes[d.code]).toFixed(2)} m. The drawing says ${d.text} m.`).join('\n'); let ok = true; try { await navigator.clipboard.writeText(text) } catch { ok = false } $('ptext').hidden = ok; $('ptext').value = text; if (!ok) $('ptext').select(); $('pcopy').textContent = ok ? 'Copied, paste it in a message' : 'Select the text above and copy it'; setTimeout(fixed, 3000) }

  // ---- Opening and closing ----
  const name = (s: string, of = which) => s === 'plan' ? of : `${of}-${s}`
  /** What the frame says about the drawing that is open. */
  function frame() {
    for (const b of document.querySelectorAll<HTMLElement>('#phead .modes button')) b.setAttribute('aria-pressed', String(b.dataset.mode === which))
    $('psheets').innerHTML = Object.entries(SHEETS).map(([k, t]) => `<a href="#${name(k)}" data-s="${k}">${t.name}</a>`).join('') + (which === 'plan' ? '<a href="#sizes" data-s="sizes">Sizes</a>' : ''); $('pdate').textContent = plan.date; $('pwhat').textContent = `${title}, ${which === 'plan' ? 'stage' : 'wiring'}`
    $('plegend').innerHTML = (plan.legend ?? []).map(l => `<span><svg><line x2="26" y1="5" y2="5" stroke="#${l.color.toString(16).padStart(6, '0')}"${l.dash ? ' stroke-dasharray="5 3"' : ''}/></svg>${esc(l.name)}</span>`).join('')
  }
  function route() {
    const [, of, part = 'plan'] = /^#(plan|wiring)(?:-(\w+))?$/.exec(location.hash) ?? [], s = (of && part in SHEETS && (of === 'plan' || def.wiring) ? part : null) as Sheet | null, was = root.classList.contains('planning'); root.classList.toggle('planning', !!s)
    if (!s) { setBare(false); if (was) dispatchEvent(new Event('stage-shown')); return }
    if (of !== which) { which = of as Which; plan = which === 'plan' ? def.drawing! : def.wiring!; open = null; $('pcard').hidden = true; frame(); const old = built[which]; if (old) { ({ scene, dims, parts, names } = old); list(); fixed() } }
    sheet = s; root.dataset.sheet = s; for (const a of $('psheets').children) a.setAttribute('aria-current', a.dataset.s === s ? 'page' : 'false')
    $('phint').textContent = SHEETS[s].hint
    if (!built[which]) { try { make(); list(); fixed() } catch (e) { console.error(e); $('phint').textContent = 'The drawing could not start on this device.'; return } } if (open && !open.at[s] && s !== 'list') show(null); draw()
  }
  frame()
  addEventListener('hashchange', route); route(); void document.fonts?.ready.then(draw)
  Object.assign(window, { drawing: { paint, show, dims: () => dims, view, turn, measured: () => tool?.made, standing: () => stand } })
  return {
    /** Opens the 3D drawing as the camera of the stage sees the stage. window: where its picture is on the screen. */
    from(place: Stand, window: DOMRect, to: Which) {
      root.classList.add('planning'); root.dataset.sheet = '3d'; const r = $('pc').parentElement!.getBoundingClientRect(); fits = [r.width, r.height]
      stand = standing(place, { left: window.left - r.left, right: window.right - r.left, top: window.top - r.top, bottom: window.bottom - r.top }); location.hash = name('3d', to)
    },
    /** Which one is open, or was the last time. */
    get which() { return which },
    /** From one to the other, on the same sheet and at the same place. */
    turnTo(to: Which) { if (to !== which) location.hash = name(sheet, to) },
    /** Where the 3D drawing is seen from by now, if a hand has moved it since. */
    moved: () => stand?.gone ? stand.now() : null,
  }
}
