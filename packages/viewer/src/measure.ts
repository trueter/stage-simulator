// Measuring by hand in the drawing: click two points. Points snap to the stage's corners, the middles of its edges, and a grid.
// Alt takes any point. Shift keeps the line straight, and in the 3D drawing goes straight up from a spot. The panel at the top right says so, and its keys are buttons for screens without a keyboard.
import type { Mesh } from 'three'
import { Raycaster, Vector3 } from 'three'
import type { DrawingSheet } from '@stage/core'
import type { Sight } from './sight.ts'
import { CLOSEST } from './sight.ts'
import { faceAxes, gridStep, heightAt, onGrid, straight } from './snap.ts'

type SnapKind = 'corner' | 'middle' | 'mark' | 'grid' | 'free' | 'height'
export interface SnapPoint { p: Vector3; kind: 'corner' | 'middle' | 'mark' }
export interface Measured { id: number; at: DrawingSheet; a: Vector3; b: Vector3 }
interface Aim { p: Vector3; kind: SnapKind; grid?: Vector3[]; foot?: Vector3 }
type Seen = SnapPoint & { X: number; Y: number; d: number; shown?: boolean }

interface Options {
  /** The picture that people click on. */
  el: SVGElement;
  /** Where to keep the measurements in this browser. */
  key: string;
  /** What can be seen on a sheet: its solids, and points worth snapping to. */
  solids(at: DrawingSheet): Mesh[];
  points(at: DrawingSheet): SnapPoint[];
  redraw(): void;
}

const NAMES: Record<SnapKind, string> = { corner: 'Corner', middle: 'Middle of the edge', mark: 'End of a measurement', grid: 'Grid', free: 'Any point', height: 'Height' }
const REACH = 13, GROUND = 40, UPWARD = new Vector3(0, 1, 0)

/** The end of a finger or mouse move as a point of the stage, and the measurements made that way. */
export function measuring({ el, key, solids, points, redraw }: Options) {
  const $ = (id: string) => document.getElementById(id) as any, over = $('pml'), tip = $('ptip'), root = document.documentElement
  const mac = /Mac|iP(hone|ad)/.test(navigator.platform), mouse = matchMedia('(hover:hover) and (pointer:fine)').matches
  const made: Measured[] = [], ray = new Raycaster(), held = { free: false, line: false }, stuck = { free: false, line: false }
  let on = mouse, look: Sight | null = null, seen: Seen[] | null = null, start: Vector3 | null = null, foot: Vector3 | null = null, aim: Aim | null = null, pointer: [number, number] | null = null, waiting = 0, next = 1
  try { for (const m of JSON.parse(localStorage.getItem(key) || '[]')) made.push({ id: next++, at: m.at, a: new Vector3(...m.a), b: new Vector3(...m.b) }) } catch {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(made.map(({ at, a, b }) => ({ at, a: a.toArray(), b: b.toArray() })))) } catch {} }
  const free = () => held.free || stuck.free, line = () => held.line || stuck.line

  // ---- From the screen to the stage ----
  const toScreen = (p: Vector3, L: Sight) => L.toScreen(p)
  const flat = (p: Vector3, L: Sight) => L.at === '3d' ? p.clone() : L.R.clone().multiplyScalar(p.dot(L.R)).addScaledVector(L.U, p.dot(L.U)) // plan, front and side measure on the paper, as builders do
  /** What a look along this way meets first, and how far away that is, counted in ways. */
  const cast = ({ from, way }: { from: Vector3; way: Vector3 }, L: Sight) => { const long = way.length(); ray.set(from, way.clone().divideScalar(long)); ray.near = L.deep ? CLOSEST * long : 0; const hit = ray.intersectObjects(solids(L.at), false)[0]; return hit && { ...hit, far: hit.distance / long } }

  /** The stage's points as they lie on the screen. Of several in one place, the one in front counts. */
  function layOut(L: Sight) {
    const spots = new Map<string, Seen>()
    for (const s of points(L.at)) {
      if (!L.shows(s.p)) continue; const [X, Y] = toScreen(s.p, L); if (X < -REACH || Y < -REACH || X > L.W + REACH || Y > L.H + REACH) continue
      const id = `${Math.round(X)} ${Math.round(Y)}`, d = L.depth(s.p), old = spots.get(id)
      if (!old || s.kind === 'mark' && old.kind !== 'mark' || (s.kind === 'mark') === (old.kind === 'mark') && d < old.d) spots.set(id, { ...s, X, Y, d, shown: s.kind === 'mark' || undefined })
    }
    return [...spots.values()]
  }
  const inSight = (s: Seen, L: Sight) => { if (s.shown === undefined) { const along = L.through(s.X, s.Y); s.shown = !((cast(along, L)?.far ?? Infinity) < s.p.clone().sub(along.from).dot(L.F) - .03) } return s.shown }
  function closest(x: number, y: number, L: Sight): Aim | null {
    if (start && L.shows(start)) { const [X, Y] = toScreen(start, L); if (Math.hypot(X - x, Y - y) < REACH) return { p: start.clone(), kind: 'mark' } }
    const far = (s: Seen) => Math.hypot(s.X - x, s.Y - y) + (s.kind === 'middle' ? 3 : s.kind === 'mark' ? -6 : 0)
    const near = (seen ??= layOut(L)).filter(s => far(s) < REACH).sort((a, b) => far(a) - far(b)).find(s => inSight(s, L))
    return near ? { p: flat(near.p, L), kind: near.kind } : null
  }
  function find(x: number, y: number, L: Sight): Aim | null {
    const along = L.through(x, y), near = free() ? null : closest(x, y, L)
    if (L.at !== '3d') {
      const here = flat(along.from, L), step = gridStep(L.k), grid = [L.R, L.U], a: Aim = near ?? (free() ? { p: here, kind: 'free' } : { p: onGrid(here, grid, step), kind: 'grid', grid })
      return line() && start ? { ...a, p: straight(start, a.p, grid) } : a
    }
    if (line() && foot) {
      const h = heightAt(foot, y, L), top = h !== null && new Vector3(foot.x, h, foot.z); if (!top || !L.shows(top)) return null
      const fine = L.fine(top), step = gridStep(fine)
      const level = near && Math.abs(near.p.y - h) * L.U.y * fine < REACH // level with a corner, if that is where the pointer is
      return { p: new Vector3(foot.x, level ? near.p.y : free() ? h : Math.round(h / step) * step, foot.z), kind: 'height', foot }
    }
    if (near) return near
    // the surface under the pointer, or else the ground
    const { from, way } = along, hit = cast(along, L), ground = way.y < -1e-6, t = -from.y / way.y, onSolid = hit && (!ground || hit.far < t + .001); if (!onSolid && !ground) return null // in perspective there is a sky too
    const p = onSolid ? hit.point : from.clone().addScaledVector(way, t); if (!onSolid && (Math.abs(p.x) > GROUND || Math.abs(p.z) > GROUND)) return null
    if (free()) return { p, kind: 'free' }
    const grid = faceAxes(onSolid ? hit.face!.normal : UPWARD); return { p: onGrid(p, grid, gridStep(L.fine(p))), kind: 'grid', grid }
  }

  // ---- What shows at the pointer ----
  const f = (v: number) => v.toFixed(1), path = (d: string, c = '') => `<path class="${c}" d="${d}"/>`
  const SHAPES: Record<SnapKind, (x: number, y: number) => string> = {
    corner: (x, y) => `M${f(x - 5.5)} ${f(y - 5.5)}h11v11h-11z`, middle: (x, y) => `M${f(x)} ${f(y - 6.5)}l6.5 11.500h-13z`, mark: (x, y) => `M${f(x - 6)} ${f(y)}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0`,
    grid: (x, y) => `M${f(x - 7)} ${f(y)}h14M${f(x)} ${f(y - 7)}v14`, free: (x, y) => `M${f(x - 5)} ${f(y - 5)}l10 10M${f(x + 5)} ${f(y - 5)}l-10 10`, height: (x, y) => `M${f(x - 7)} ${f(y)}h14`,
  }
  /** The parts of a distance: sideways, up, and so on. */
  function split(a: Vector3, b: Vector3, L: Sight) {
    const d = b.clone().sub(a), m = (v: number) => Math.abs(v).toFixed(2)
    if (L.at === '3d') return `${m(Math.hypot(d.x, d.z))} along the ground, ${m(d.y)} in height`
    return `${m(d.dot(L.R))} ${L.at === 'side' ? 'deep' : 'across'}, ${m(d.dot(L.U))} ${L.at === 'plan' ? 'deep' : 'in height'}`
  }
  function show() {
    const L = look; say(); if (!L) return
    aim = on && pointer ? find(...pointer, L) : null; if (aim && !L.shows(aim.p)) aim = null; const fine = aim ? L.fine(aim.p) : L.k; let out = ''
    if (aim?.grid) {
      const [X, Y] = toScreen(aim.p, L), step = gridStep(fine), n = Math.min(6, Math.floor(84 / (step * fine)))
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const p = aim.p.clone().addScaledVector(aim.grid[0], i * step).addScaledVector(aim.grid[1], j * step); if (!L.shows(p)) continue; const [x, y] = toScreen(p, L), far = Math.hypot(x - X, y - Y); if (far < 84) out += `<circle cx="${f(x)}" cy="${f(y)}" r="1.500" opacity="${(1 - far / 90).toFixed(2)}"/>` }
    }
    const to = (a: Vector3, b: Vector3) => { const seen = L.cut(a, b); return seen ? `M${toScreen(seen[0], L).map(f).join(' ')}L${toScreen(seen[1], L).map(f).join(' ')}` : '' }
    if (foot && L.at === '3d' && L.shows(foot)) out += path(SHAPES.grid(...toScreen(foot, L)))
    if (aim?.foot) out += path(to(aim.foot, aim.p), 'up')
    if (start) out += (aim ? path(to(start, aim.p), 'run') : '') + (L.shows(start) ? path(SHAPES.mark(...toScreen(start, L)), 'first') : '')
    if (aim) out += path(SHAPES[aim.kind](...toScreen(aim.p, L)), 'aim')
    over.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`); over.innerHTML = out; tip.hidden = !aim; if (!aim) return
    const kind = aim.kind === 'height' ? `${aim.p.y.toFixed(2)} m above the ground` : aim.kind === 'grid' ? `Grid, every ${gridStep(fine)} m` : NAMES[aim.kind]
    tip.innerHTML = start ? `<b>${start.distanceTo(aim.p).toFixed(2)} m</b>${split(start, aim.p, L)}<br>${kind}` : kind
    const [x, y] = toScreen(aim.p, L), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = `translate(${f(x + 18 + w > L.W ? Math.max(0, x - 18 - w) : x + 18)}px,${f(y + 18 + h > L.H ? Math.max(0, y - 18 - h) : y + 18)}px)`
  }
  const soon = () => { waiting ||= requestAnimationFrame(() => { waiting = 0; show() }) }

  // ---- The panel ----
  function say() {
    const deep = look?.at === '3d', click = mouse ? 'Click' : 'Tap', steep = deep && line() && foot && look!.U.y < .2
    $('pm').classList.toggle('on', on); $('pdraw').classList.toggle('measuring', on); $('pm-on').setAttribute('aria-pressed', on)
    for (const k of ['free', 'line'] as const) $('pm-' + k).setAttribute('aria-pressed', k === 'free' ? free() : line())
    $('pm-say').textContent = steep ? 'Drag to look from lower down first. Heights cannot be set from above.' : deep && line() && !foot ? `${click} the spot to go up from.` : deep && line() ? `${mouse ? 'Move up, then click' : 'Tap how high'} to set the ${start ? 'second' : 'first'} point.` : `${click} the ${start ? 'second' : 'first'} point.`
    $('pm-line-t').textContent = deep ? 'Straight up from a spot' : 'Straight line'; $('pm-drag').textContent = deep ? 'Turn the drawing' : 'Move the drawing'
    const n = made.length; $('pm-own').hidden = !n; $('pm-clear').hidden = !n; $('pm-clear').textContent = n === 1 ? 'Remove my measurement' : `Remove all ${n} of mine`
  }
  /** Returns whether there was something to start again. */
  const restart = () => { const had = !!(start || foot); start = foot = null; if (held.line) foot = aim?.p.clone() ?? null; return had }
  const turnOn = (v: boolean) => { on = v; restart(); if (!on) { stuck.free = stuck.line = false; pointer = null } show(); redraw() }
  function hold(k: 'free' | 'line', v: boolean) { if (held[k] === v) return; if (k === 'line' && !stuck.line) foot = v && aim ? aim.p.clone() : null; held[k] = v; soon() }
  const stick = (k: 'free' | 'line') => { stuck[k] = !stuck[k]; if (k === 'line') foot = null; show() }
  function remove(id?: number) { const i = id === undefined ? made.length - 1 : made.findIndex(m => m.id === id); if (i >= 0) made.splice(i, 1); save(); say(); redraw() }
  $('pm-on').onclick = () => turnOn(!on); $('pm-free').onclick = () => stick('free'); $('pm-line').onclick = () => stick('line')
  $('pm-clear').onclick = () => { made.length = 0; save(); say(); redraw() }
  if (mac) $('pm-free').querySelector('kbd').textContent = '⌥ Option'

  // The explanation can be put away, and stays away in this browser
  const help = (v: boolean) => { $('pm').classList.toggle('quiet', !v); $('pm-help').setAttribute('aria-expanded', v) }
  let helping = true; try { helping = localStorage.getItem(key + '-help') !== 'no' } catch {} help(helping)
  const toggleHelp = () => { help(helping = !helping); try { localStorage.setItem(key + '-help', helping ? 'yes' : 'no') } catch {} redraw() }; $('pm-help').onclick = toggleHelp

  const typing = (e: Event) => !!(e.target as Element).closest?.('input,textarea')
  addEventListener('keydown', e => {
    if (!root.classList.contains('planning') || typing(e)) return
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) return turnOn(!on)
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); if (start) { restart(); show() } else remove(); return }
    if (!on) return
    if (e.key === 'Alt') { e.preventDefault(); hold('free', true) } // else Windows opens the browser's menu
    else if (e.key === 'Shift') hold('line', true)
  })
  addEventListener('keyup', e => { if (e.key === 'Alt') { if (held.free) e.preventDefault(); hold('free', false) } else if (e.key === 'Shift') hold('line', false) })
  addEventListener('blur', () => { hold('free', false); hold('line', false) })

  const follow = (e: PointerEvent) => { const r = el.getBoundingClientRect(); pointer = [e.clientX - r.left, e.clientY - r.top]; if (on) { hold('free', e.altKey); hold('line', e.shiftKey) } }
  return {
    made, show, toggleHelp, showHelp: () => { if (!helping) toggleHelp() },
    /** Forgets a measurement that has only begun. False: there was none. */
    restart() { if (!on || !restart()) return false; show(); return true },
    /** The drawing was painted, maybe from another side. */
    seen(L: Sight) { if (look && look.at !== L.at) { restart(); foot = null } look = L; seen = null; show() },
    move(e: PointerEvent) { if (!on) return; const label = !start && !free() && !line() && (e.target as Element).closest?.('.dim'); follow(e); if (label) pointer = null; soon() },
    leave() { if (pointer) { pointer = null; soon() } },
    /** A click or tap without a drag. False: it was not meant for measuring. */
    tap(e: PointerEvent, target: Element | null) {
      const cross = target?.closest<SVGElement>('[data-x]'); if (cross && !start) { remove(+cross.dataset.x!); return true }
      if (!on || !look || !start && !free() && !line() && target?.closest('.dim')) return false
      follow(e); aim = find(...pointer!, look); if (!aim) { say(); return true }
      if (line() && look.at === '3d' && !foot) foot = aim.p.clone()
      else {
        if (!start) start = aim.p.clone()
        else if (start.distanceTo(aim.p) > .01) { made.push({ id: next++, at: look.at, a: start, b: aim.p.clone() }); start = null; save(); redraw() }
        if (!held.line) foot = null
      }
      if (e.pointerType !== 'mouse') pointer = null
      show(); return true
    },
  }
}
