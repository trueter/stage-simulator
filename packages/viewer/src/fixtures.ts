// The Fixtures panel, for whoever patches the lights: finds a light in the list or in the picture, shows it alone, runs a pixel along it, and shows live light data.
// All of it lies on top of the show and changes only this page. When it is over, the show is as it was.
import { Vector3 } from 'three'
import { channelText, outline, patchKey, pixelAddress, findFixtures } from '@stage/core'
import type { Fixture, Stage } from '@stage/core'
import { chased } from '@stage/lights'
import type { Check } from '@stage/lights'
import type { StageScene } from '@stage/renderer'
import { createLive, PORT } from './live.ts'
import type { LiveState } from './live.ts'
import { esc } from './page.ts'
import { read, write } from './prefs.ts'

export interface FixturesOptions {
  $(id: string): any;
  scene: StageScene;
  event: string; stage: string;
  storage: Parameters<typeof read>[0];
  /** Somebody else takes the camera: the demo and the extras let go of it. */
  takeCamera(): void;
  /** Opens this panel. */
  open(): void;
  /** Live light data has begun or ended. */
  live(on: boolean): void;
  /** It has stopped for now, goes on, or something else about it is new. */
  liveState(): void;
}
const SHORT: Record<LiveState, string> = { off: 'Off', connecting: 'Connecting…', waiting: 'Waiting for light', live: 'Live', dark: 'Dark: MadMapper demo?', quiet: 'No new light', mismatch: 'Another patch', lost: 'No bridge' }
const KEY = 'stage/bridge'

/** What a light is, in words. */
export function describe(f: Fixture) {
  if (f.kind === 'line') return `${f.spiral ? 'LED spiral, centre to rim' : f.wrap ? `LED strip, ${f.wrap} turns${f.note ? '' : ' round the leg'}` : 'LED strip'}, ${f.len.toFixed(1)} m, ${f.px} pixels`
  return f.kind === 'laser' ? `Laser, ${f.channels} channels. Its controls are in the Laser tab` : `One light, ${f.channels} channels`
}

export function fixturesPanel({ $, scene, event, stage, storage, takeCamera, open, live: liveChanged, liveState }: FixturesOptions) {
  let selected: string | null = null, solo: 'light' | 'group' | null = null, chase = false, step = 0, shown = '', isLive = false, was: LiveState = 'off', camera: { at: Vector3; look: Vector3; fov: number } | null = null, found: Fixture[] = []
  const at = (id: string | null) => id === null ? -1 : scene.stage.fixtures.findIndex(f => f.id === id), chosen = (): Fixture | null => scene.stage.fixtures[at(selected)] ?? null, press = (id: string, on: boolean) => $(id).setAttribute('aria-pressed', String(on))

  // ---- The list ----
  function list() {
    found = findFixtures(scene.stage.fixtures, $('q').value); const groups = new Map<string, Fixture[]>(); for (const f of found) groups.set(f.group, [...groups.get(f.group) ?? [], f])
    $('found').textContent = found.length ? `${found.length} of ${scene.stage.fixtures.length}` : 'None'
    $('rows').innerHTML = [...groups].map(([g, all]) => `<h3>${esc(g)}</h3>` + all.map(f => `<button class="row" data-id="${esc(f.id)}" aria-pressed="${f.id === selected}"><span>${esc(f.label)}</span><small>${channelText(f)}</small></button>`).join('')).join('') || '<p>No light has this name, universe or channel. Try “u12” for a universe, “ch 100” for a channel, or “12.100” for both.</p>'
  }
  const row = () => selected === null ? null : $('rows').querySelector(`[data-id="${CSS.escape(selected)}"]`) as HTMLElement | null
  $('q').oninput = list; $('rows').onclick = (e: MouseEvent) => { const id = (e.target as Element).closest<HTMLElement>('.row')?.dataset.id; if (id !== undefined) select(id === selected ? null : id) }
  const next = (by: number) => { const i = found.findIndex(f => f.id === selected); if (found.length) select(found[i < 0 ? 0 : (i + by + found.length) % found.length].id) }
  $('rows').onkeydown = (e: KeyboardEvent) => { const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!by) return; e.preventDefault(); next(by); row()?.focus() }; $('pk-prev').onclick = () => next(-1); $('pk-next').onclick = () => next(1)

  // ---- One light ----
  /** Chooses a light in the list, in the picture and in the details, or none. */
  function select(id: string | null) {
    if (id !== selected) step = 0; selected = at(id) < 0 ? null : id; if (selected === null) { solo = null; chase = false } draw()
    const r = row(); if (r && !$('p-patch').hidden) r.scrollIntoView({ block: 'nearest' })
  }
  function draw() {
    const f = chosen(); scene.mark(f); for (const r of $('rows').querySelectorAll('.row')) r.setAttribute('aria-pressed', String(r.dataset.id === selected)); $('pick').hidden = !f; shown = ''
    $('tag').hidden = !f; if (f) {
      const b = document.createElement('b'), more = document.createElement('button'); b.textContent = f.label; more.textContent = 'Check this light'; more.onclick = open; $('tag').replaceChildren(b, `${describe(f)}. Suggested address: universe ${f.universe}, channel ${f.address}. `, more)
      $('pk-name').textContent = f.label; $('pk-facts').innerHTML = ([['Is', describe(f)], ['Channels', channelText(f)], ['Group', f.group], ...(f.run ? [['Strip', f.run]] : [])]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join(''); $('pk-group').textContent = `Only ${f.group}`; $('pk-chase').disabled = f.kind === 'laser'
    }
    press('pk-one', solo === 'light'); press('pk-group', solo === 'group'); press('pk-chase', chase); $('pk-run').hidden = !chase; pills()
  }
  $('pk-x').onclick = () => select(null)
  $('pk-one').onclick = () => { solo = solo === 'light' ? null : 'light'; step = 0; draw() }; $('pk-group').onclick = () => { solo = solo === 'group' ? null : 'group'; step = 0; draw() }; $('pk-chase').onclick = () => { chase = !chase; step = 0; draw() }
  $('pk-look').onclick = () => { // turns the camera towards the light, from where it stands
    const f = chosen(); if (!f) return; const { cam, ctl } = scene; camera ??= { at: cam.position.clone(), look: ctl.target.clone(), fov: cam.userData.fov }; takeCamera(); const p = outline(f), middle = p.reduce((a, b) => a.add(b), new Vector3()).divideScalar(p.length), away = Math.max(1.2, ...p.map(q => q.distanceTo(middle) * 1.5)); ctl.target.copy(middle)
    const d = cam.position.distanceTo(middle); if (d < away) cam.position.sub(middle).multiplyScalar(away / Math.max(.01, d)).add(middle); ctl.update()
  }
  /** Ends every check, and puts the camera back where it was before the first look at a light. */
  function end() { if (camera) { takeCamera(); scene.cam.position.copy(camera.at); scene.ctl.target.copy(camera.look); scene.cam.userData.fov = camera.fov; scene.lens(); scene.ctl.update(); camera = null } select(null) }

  // ---- Live light data ----
  const patch = (st: Stage) => ({ event, stage, key: patchKey(st), size: st.fixtures.reduce((n, f) => n + f.channels, 0) })
  const live = createLive({ patch: { event, stage, key: '', size: 0 } /* until the stage is built */, changed() {
    const { state } = live, on = live.frame !== null; $('live-text').textContent = live.text(); if ($('live-is').textContent !== SHORT[state]) $('live-is').textContent = SHORT[state]; $('live-on').checked = state !== 'off'; $('livebox').dataset.state = state; if (on !== isLive) { isLive = on; liveChanged(on) } if (state !== was) { was = state; liveState() } pills()
  } })
  const port = $('live-port'), saved = read<{ port: number }>(storage, KEY).port; port.value = Number.isInteger(saved) && saved! > 0 && saved! < 65536 ? saved : PORT
  const start = () => { if (!port.checkValidity() || !port.value) port.value = PORT; write(storage, KEY, { port: +port.value }); live.start(+port.value) }
  $('live-on').onchange = () => { if ($('live-on').checked) start(); else live.stop() }; port.onchange = () => { if (live.state !== 'off') start() }; $('live-is').textContent = SHORT.off; $('live-text').textContent = live.text()

  // ---- On the picture: what is not as the show wants it ----
  function pills() {
    const f = chosen(), out: HTMLElement[] = [], pill = (text: string, label: string, press: () => void, kind = '') => { const b = document.createElement('button'); b.className = 'pill ' + kind; b.textContent = text; b.setAttribute('aria-label', label); b.onclick = press; out.push(b) }
    if (f && (solo || chase)) { const what = `${chase ? 'Pixel chase' : 'Only'}: ${solo === 'group' ? f.group : f.label}`; pill(what + '  ✕', `${what}. End it`, () => { solo = null; chase = false; draw() }) }
    if (live.state !== 'off') pill(live.state === 'live' ? 'Live light' : SHORT[live.state], `Live light data: ${live.text()}`, () => { open(); $('livebox').open = true }, live.state); $('pills').replaceChildren(...out)
  }

  return {
    select, end, live,
    get selected() { return chosen() },
    /** The stage has been built, or built again with other sizes. */
    built(st: Stage) { list(); live.setPatch(patch(st)); if (selected !== null) select(selected); else scene.mark(null) },
    /** Before each frame: what to change in the light. */
    check(dt: number): Check | null {
      const f = chosen(); if (!f || (!solo && !chase)) return null; const { fixtures } = scene.stage, group = solo === 'group', set = new Set(group ? fixtures.flatMap((g, i) => g.group === f.group ? [i] : []) : [at(selected)])
      if (chase) {
        step += dt * +$('pk-pace').value; const way = chased(scene.pixels, set), p = way[Math.floor(step) % way.length]
        if (p) { const g = fixtures[p.f], { universe, address } = pixelAddress(g, p.i), text = `${group ? g.label + ', p' : 'P'}ixel ${p.i + 1} of ${p.count}: universe ${universe}, channels ${address} to ${address + 2}`; if (text !== shown) $('pk-at').textContent = shown = text }
      }
      return { only: solo ? set : null, chase: chase ? set : null, step }
    },
  }
}
