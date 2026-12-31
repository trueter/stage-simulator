// The page: panels, views, the demo and the files, for any stage of any event.
import type { Quaternion } from 'three'
import { MathUtils, Vector3 } from 'three'
import { lettering } from './icons.ts'
import { clock, createFlight, createSky, defaults, exportFiles, outline, partGroups, patchKey, wordsOf } from '@stage/core'
import type { EventDefinition, Fixture, Letters, Theme, View } from '@stage/core'
import { ALL_IN_TURN, byName, EVENING, FLASHES, inTurn, LASER_COLORS, LASER_PATTERNS, paintWeb, PATTERN_MODES, SIGN_AUTO, SIGN_MODES, TURN, turnAt } from '@stage/lights'
import { createScene, laserDefaults, QUALITIES, turnOf } from '@stage/renderer'
import type { LaserSettings, Look, QualityName } from '@stage/renderer'
import { drawingPage } from './drawing.ts'
import type { Extra, MakeExtra } from './extras.ts'
import { developer } from './dev.ts'
import { fixturesPanel } from './fixtures.ts'
import { inputView } from './input-view.ts'
import { fullScreen } from './full.ts'
import { TAP, watchGrip } from './grip.ts'
import { actionOf, helpRows, isTyping, watchTabs } from './keys.ts'
import { createRunner, MODES, modesOf } from './modes.ts'
import type { Mode, Runner } from './modes.ts'
import { createGuide } from './guide.ts'
import { createOpening } from './opening.ts'
import { esc, page } from './page.ts'
import { playLive } from './play-live.ts'
import type { PlayLive } from './play-live.ts'
import { createPlayback } from './playback.ts'
import { browserStorage, createPrefs, read, write } from './prefs.ts'
import { previews } from './previews.ts'
import { shelf } from './shelf.ts'
import { steering } from './steer.ts'
import './page.css'

export interface MountOptions {
  /** How each stage looks, by its id. */
  looks?: Record<string, Look>;
  extras?: MakeExtra[];
  /** Other events that this page can go to, under Fun. */
  places?: Place[];
}
/** An event with all that its page needs. */
export interface EventPage extends Omit<MountOptions, 'places'> { event: EventDefinition }
/** Another event under Fun. It is loaded only when somebody goes there, with ?place= and its id. about: what is there, in a sentence without a full stop. */
export interface Place { id: string; name: string; letters: Letters; about: string; load(): Promise<EventPage> }
/** Where the page is, if it can go to other events. home: the title of the event it belongs to. here: the other event it shows. */
interface Trip { home: string; places: Place[]; here?: Place }

/** Fills the page with one stage of the event: the one named in ?stage=, or the first. With ?place= it is a stage of one of the other events. */
export function mount(event: EventDefinition, { places = [], ...options }: MountOptions = {}) {
  const id = new URLSearchParams(location.search).get('place'), here = places.find(p => p.id === id), trip = { home: event.title, places, here }, opened = here ? here.load().then(its => open(its.event, its, trip)) : open(event, options, trip)
  opened.catch((e: unknown) => { console.error(e); const wait = document.getElementById('wait'); if (!wait) return; wait.className = 'failed'; document.getElementById('doing')!.textContent = document.createElement('canvas').getContext('webgl2') ? 'The stage could not be opened. Reload the page to try again.' : 'This browser cannot show 3D pictures. Try another browser or device.' })
}
/** Lets the browser draw and react before the work goes on. */
const pause = () => new Promise<void>(r => setTimeout(r))

async function open(event: EventDefinition, { looks = {}, extras: makers = [] }: Omit<MountOptions, 'places'>, { home: from, places, here }: Trip) {
  const placement = event.stages.find(p => p.stage.id === new URLSearchParams(location.search).get('stage')) ?? event.stages[0], def = placement.stage
  const words = wordsOf(def), root = document.documentElement
  root.classList.remove('away')
  if (def.drawing && (def.wiring ? /^#(plan|wiring)(-|$)/ : /^#plan(-|$)/).test(location.hash)) root.classList.add('planning')
  document.title = event.title; if (document.body.dataset.stage !== `${event.id}/${def.id}`) { document.body.innerHTML = page(event, def); document.body.classList.add('loading') } // else index.html brought the page along
  const $ = (id: string) => document.getElementById(id) as any
  if (event.stages.length > 1) $('stages').innerHTML = event.stages.map(p => `<a href="?stage=${encodeURIComponent(p.stage.id)}"${p === placement ? ' aria-current="page"' : ''}>${esc(p.stage.title)}</a>`).join('')
  /** The address of another event of this page, or without one of the event it belongs to. */
  const wayTo = (place?: Place) => place ? `?place=${encodeURIComponent(place.id)}` : location.pathname
  if (here) $('stages').insertAdjacentHTML('afterbegin', `<a href="${esc(wayTo())}">‹ Back to ${esc(from)}</a>`)
  const drawing = def.drawing && drawingPage(def, event.title, `${event.id}/${def.id}/corrections`)

  const planning = () => root.classList.contains('planning')
  if (drawing && planning()) { // opened on the drawing: the show waits until someone asks for it, but the way there is open
    for (const b of document.querySelectorAll<HTMLElement>('#phead .modes button')) { b.inert = false; b.onclick = () => { const to = b.dataset.mode as Mode; if (to === 'plan' || to === 'wiring') drawing.turnTo(to); else location.hash = to } }
    await new Promise(r => addEventListener('stage-shown', r, { once: true }))
  }
  const progress = (k: number, doing?: string) => { $('wait').className = 'here'; $('view').style.setProperty('--done', k.toFixed(3)); if (doing) $('doing').textContent = doing }
  progress(.35, 'Building the stage…'); await pause()

  // Sizes that someone changed stay in this browser
  const KEY = def.storage?.sizes ?? `${event.id}/${def.id}/sizes`, original = defaults(def); let sizes = { ...original }
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in original) if (Number.isFinite(o[k])) sizes[k] = o[k] } catch {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(sizes).filter(([k, v]) => v !== original[k])))) } catch {} }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, roomy = matchMedia('(min-width:900px) and (min-height:521px)') /* the panel can stay open while something plays */, sky = createSky(event.site, placement.heading), programs = def.show?.programs ?? EVENING, plan = def.show?.flight?.(sky), flight = plan && createFlight(plan), playback = flight && createPlayback(flight)
  const views: Record<string, View> = def.views ?? { Front: { at: [0, 1.7, 12], look: [0, 2, 0], fov: 50 } }, first = Object.keys(views)[0], names = { views: Object.keys(views), programs: [ALL_IN_TURN, ...programs.map(p => p.name)] }, storage = browserStorage(), prefs = createPrefs(storage, `${event.id}/${def.id}/choices`, names)
  const route = flight?.low() ?? []
  let joins: ReturnType<MakeExtra>[] = []; const extras: Extra[] = []
  const scene = createScene({ canvas: $('c'), view: $('view'), site: event.site, sky, placement, look: looks[def.id], route, calm, extras: (s, noise) => { joins = makers.map(make => make(s, noise)) } }), { gl, cam, ctl } = scene
  const built = () => { for (const x of extras) x.built?.(scene.stage); store(); fixtures.built(scene.stage); pictures.rebuilt(); shelves.views.stale(); shelves.programs.stale() }, rebuild = () => { scene.rebuild(sizes); built() }
  progress(.5); await pause()

  // ---- Time, programs and views ----
  function setHour(h: number) { scene.setHour(h); const { hour } = scene; $('clock').textContent = clock(hour); $('part').textContent = sky.partOfDay(hour); if (document.activeElement !== $('hour') || playback?.on) $('hour').value = hour < 12 ? hour + 24 : hour }
  let progA = 0, progB = 0, fade = 1
  /** All programs one after the other, until somebody picks one. shown: the seconds since the first of them began. */
  let inOrder = false, shown = 0; const order = inTurn(programs), begin = () => { shown = Math.max(0, order.indexOf(progB)) * TURN }, markProgram = () => { shelves.programs.mark(inOrder && !playback?.on && !live?.on ? ALL_IN_TURN : programs[progB].name); stateUi() }
  function setProgram(i: number, quick = false) { if (i === progB || i < 0) return; progA = progB; progB = i; fade = quick ? 1 : 0; markProgram() }
  function look(view: View, name = '') { opening?.end(false); steer.stop(); for (const x of extras) x.cameraTaken?.(); scene.lookFrom(view); if (scene.stage) groups(); markView(name) }
  const go = (name: string) => look(views[name], name)
  /** Someone picks a camera. Some views belong to an hour of the night. */
  function pickView(n: string, at: (hour: number) => void = glide, fly = true) { goOn(); listViews(false); prefs.picked('views', n); playback?.follow(false); playUi(); if (fly) steer.fly(() => go(n)); else go(n); const { hour } = views[n]; if (hour !== undefined && !playback?.on && scene.night < .98) at(hour) }
  function pickProgram(n: string) { goOn(); prefs.picked('programs', n); play(false); if (runner.now !== 'demo') runner.pick('demo'); inOrder = n === ALL_IN_TURN; if (inOrder) begin(); else setProgram(byName(programs, n)); markProgram() }

  // ---- The frame round the picture ----
  const full = fullScreen($('view'), $('full'), () => setBare(false))
  /** Nothing but the picture: no buttons, no panels, no words. */
  let bare = false
  function setBare(on: boolean) { if (on === bare) return; if (on) { help(false); listViews(false) } bare = on; document.body.classList.toggle('bare', on); scene.mark(on ? null : fixtures.selected) }
  /** A button that plays something, at the bottom right. Gives back a function that says whether it is playing. */
  function playButton(id: string, label: string, press: () => void) {
    const b = document.createElement('button'), text = document.createElement('span'), show = (on: boolean) => { text.textContent = on ? 'Stop' : label; b.setAttribute('aria-pressed', String(on)) }
    b.id = id; b.className = 'go'; b.append(document.createElement('i'), text); b.onclick = press; show(false); $('plays').append(b); return show
  }

  // ---- Demo: one whole day ----
  /** The way from wherever the camera and the clock are into the flight. waits: it goes on while the demo stands still. */
  let joining: null | { at: number; long: number; waits: boolean; p: Vector3; q: Quaternion; fov: number } = null, turning: null | { from: number; long: number; by: number } = null, demoLaser: Partial<LaserSettings> = {}, told = -1, placed = -1, cueSays = () => ''
  const ease = (k: number) => k * k * (3 - 2 * k), playing = playButton('play', 'Play demo', () => play(!playback!.on)), ahead = new Vector3()
  const join = (long: number) => { placed = -1; joining = calm ? null : { at: 0, long, waits: playback!.paused, p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.userData.fov || 56 } }
  function play(on: boolean) {
    if (!playback || on === playback.on) return; opening?.end()
    if (on) {
      if (runner.now !== 'demo') runner.pick('demo'); clearInterval(gliding); for (const x of extras) x.demoStarts?.(); if (scene.high) go(first); playback.start(!calm); told = -1; const at = flight.at(playback.t), long = MathUtils.clamp(cam.position.distanceTo(new Vector3(...at.p)) / 4, 2.5, 5)
      join(long); turning = { from: playback.t, long, by: (scene.hour - at.hour % 24 + 36) % 24 - 12 }; if (!roomy.matches) panel(null); scene.reveal(); groups(); markView('')
    } else { playback.stop(); demoLaser = {}; joining = turning = null; for (const x of extras) x.demoEnds?.(); cam.userData.fov ||= 56; laserUi(); begin(); markProgram() }
    playing(on); playUi()
  }
  function demoStep(dt: number) {
    if (playback!.step(dt)) return play(false); const { t, paused, following } = playback!, f = flight!.at(t), k = turning ? MathUtils.clamp((t - turning.from) / turning.long, 0, 1) : 1; if (k === 1) turning = null // the clock glides in from where it was
    setHour(f.hour + (1 - ease(k)) * (turning?.by ?? 0)); setProgram(byName(programs, f.program), paused); const { laser } = f.cue; demoLaser = laser ? { ...laser, ...laser.color && { color: paintWeb(laser.color, theme) }, on: true, bright: LASER.bright * f.laserLevel } : { on: false }; $('seek').value = t
    if (told !== f.part) { told = f.part; const more = extras.map(x => x.demoCue?.(f.cue)), text = [f.program, laser && `Laser: ${laser.pattern}`, ...more].filter(Boolean).join(' · '); cueSays = () => { const beams = !LASER.on ? '' : laserLed() ? laser?.pattern : LASER.pattern; return [f.program, beams && `Laser: ${beams}`, ...more].filter(Boolean).join(' · ') }; stateUi(); $('seek').setAttribute('aria-valuetext', `Part ${f.part + 1} of ${playback!.parts.length}: ${text}`); $('d-next').disabled = playback!.last }
    if (!following) return
    if (calm) { if (placed === f.part) return; placed = f.part; const { from, to } = playback!.parts[f.part]; pose(flight!.at((from + to) / 2)); return } // less motion: one picture for each part instead of a flight
    pose(f); if (!joining) return; if (!paused || joining.waits) joining.at += dt; const e = ease(Math.min(1, joining.at / joining.long)), { p, q, fov } = joining; if (e === 1) { joining = null; return }
    cam.quaternion.slerp(q, 1 - e); cam.position.lerp(p, 1 - e); ctl.target.copy(cam.position).addScaledVector(cam.getWorldDirection(ahead), 9); cam.userData.fov += (fov - cam.userData.fov) * (1 - e); scene.lens(); cam.lookAt(ctl.target)
  }
  const pose = (f: { p: number[]; look: number[]; fov: number }) => { cam.position.set(f.p[0], f.p[1], f.p[2]); ctl.target.set(f.look[0], f.look[1], f.look[2]); cam.userData.fov = f.fov; scene.lens(); cam.lookAt(ctl.target) }
  /** The light data from outside that has the lights now, or null. Its last light stays while the sender is quiet. */
  const received = () => runner.now === 'mad' ? fixtures.live.frame : null
  let lit = false
  /** The buttons and notes that say what the demo, or light data from outside, is doing. */
  function playUi() {
    const on = !!playback?.on, paused = !!playback?.paused, data = received() !== null, played = !!live?.on; if (!on && !played) laserTaken = false; $('l-auto').checked = laserLed(); $('l-auto').closest('label').hidden = !on && !played; { const home = $(runner.now === 'live' ? 'laser-live' : 'laser-demo'); if ($('laser').parentElement !== home) home.append($('laser')) } // one laser, wherever it is needed
    if (data !== lit) { lit = data; for (const x of extras) x.live?.(data) }
    document.body.classList.toggle('demo', on); for (const id of ['transport', 'seekwrap', 'follow']) $(id).hidden = !on
    $('d-pause').classList.toggle('held', paused); for (const a of ['aria-label', 'title']) $('d-pause').setAttribute(a, paused ? 'Go on' : 'Pause'); $('follow').setAttribute('aria-pressed', String(!!playback?.following)); $('now').classList.toggle('held', paused)
    const say = (id: string, text: string) => { $(id).hidden = !text; if ($(id).textContent !== text) $(id).textContent = text }; say('over', on ? 'The demo flight runs what is dimmed here. Pick a program or a pattern to take over.' : '')
    const led = (on || played) && laserLed(); say('over-laser', led && on ? 'The demo flight runs the laser now. Pick a pattern to take over.' : ''); $('laser').classList.toggle('led', led); stateUi()
  }

  // ---- Who runs the lights ----
  const TELLS = 20_000; let tookAt = -Infinity, up = false
  const runner = createRunner((now, was) => {
    if (runner.took && now !== was) { tookAt = performance.now(); setTimeout(stateUi, TELLS + 50) }
    if (now === 'mad') { if (fixtures.live.state === 'off') fixtures.listen() } else if (live) {
      if (now !== 'demo') { play(false); live.set(now) } else if (live.on) { live.set(null); const i = byName(programs, live.live.now.program); if (i >= 0) progB = i; progA = progB; fade = 1; begin(); markProgram() }
    }
    for (const b of $('who').children) b.setAttribute('aria-pressed', String(b.dataset.who === now)); document.body.dataset.who = now; playUi()
  })
  /** The line at the top left that always says who runs the lights. Yellow: something waits for a person, or explains why it may be dark. */
  function stateUi() {
    if (!up) return; const { now } = runner, { state } = fixtures.live, WAS: Record<Runner, string> = { live: 'You were playing live.', auto: 'The autopilot had them before.', demo: 'The demo had them before.', mad: '' }; let text: string, more = '', waits = false, back = false
    if (now === 'live') text = 'You play the lights'
    else if (now === 'auto') text = live!.source ? `Autopilot: follows ${live!.source}` : 'Autopilot: pick what to listen to'
    else if (now === 'demo') text = playback?.on ? `Demo flight: ${cueSays()}` : `Demo: ${inOrder ? ALL_IN_TURN : programs[progB].name}`
    else if (runner.took && performance.now() - tookAt < TELLS) { text = 'MadMapper runs the lights now'; more = `Its data has just arrived. ${WAS[runner.before]}`; waits = back = true }
    else if (state === 'live') text = 'MadMapper runs the lights'
    else if (state === 'dark') { text = 'All light data is at zero'; more = 'MadMapper\'s demo does this by itself, for up to 20 seconds at a time. If you have a license, it is your show.'; waits = true }
    else { text = state === 'quiet' ? 'No new light data' : 'Waiting for MadMapper'; more = fixtures.live.text(); waits = true }
    const box = $('state'), [b, span] = box.firstElementChild.children; box.hidden = false; box.classList.toggle('waits', waits); if (b.textContent !== text) b.textContent = text; if (span.textContent !== more) span.textContent = more; box.lastElementChild.hidden = !back; $('mad-is').textContent = state === 'live' ? `Light arrives: ${fixtures.live.text()}` : fixtures.live.text(); $('mad-is').classList.toggle('good', state === 'live')
  }
  /** Whether light from outside arrives. It takes the lights by itself, unless somebody does not want that. */
  function dataUi() { const { state } = fixtures.live; runner.data(state === 'live' || state === 'dark', performance.now() / 1000, fixtures.live.frame === null); playUi() }
  for (const b of $('who').children) { b.hidden = !def.show?.live && (b.dataset.who === 'live' || b.dataset.who === 'auto'); b.onclick = () => { goOn(); if (b.dataset.who !== 'demo') play(false); runner.pick(b.dataset.who) } }
  $('state').lastElementChild.onclick = () => runner.takeBack(); $('mad-takes').onchange = () => { runner.takes = $('mad-takes').checked }; $('mad-look').onclick = () => setMode('dmx')
  /** Goes to another place in the demo. The camera flies there if it follows, and stays where it is if it does not. */
  function jump(move: () => void) { move(); turning = null; if (playback!.following) join(1.6) }
  $('d-prev').onclick = () => jump(playback!.previous); $('d-next').onclick = () => jump(playback!.next); $('d-pause').onclick = () => { playback!.pause(); playUi() }
  $('follow').onclick = () => { playback!.follow(); if (playback!.following) { if (scene.high) go(first); for (const x of extras) x.cameraTaken?.(); join(2.2) } playUi() }
  const release = () => { joining = null; steer.halt(); if (playback?.following) { playback.follow(false); playUi() } for (const x of extras) x.cameraTaken?.() }
  watchGrip(gl.domElement, release)
  const steer = steering({ scene, view: $('view'), calm, still: () => still, taken: release })

  // ---- How the stage opens ----
  const OPENED = `${event.id}/${def.id}/opened`, opening = def.show?.opening && createOpening({
    plan: def.show.opening, eye: () => ({ at: cam.position.toArray(), look: ctl.target.toArray(), fov: cam.userData.fov || 56 }), put: e => pose({ p: e.at, look: e.look, fov: e.fov }),
    changed: on => { document.body.classList.toggle('opening', on); if (!on) write(storage, OPENED, { arrived: true }) },
  })
  /** first: as when somebody opens the page for the first time. Not from high above the city, where no light shows. */
  function openStage(first: boolean) { if (!opening || calm || received() !== null || live?.on) return; if (first) go(names.views[0]); if (!scene.high) opening.play(first) }
  for (const type of ['pointerdown', 'wheel', 'keydown'] as const) addEventListener(type, e => {
    if (!opening?.on) return; opening.end(); const key = e as KeyboardEvent, free = e.target === document.body || (e.target as Element).closest?.('#view'); if (!free || key.metaKey || key.ctrlKey || key.altKey || key.key === 'Tab') return
    e.stopImmediatePropagation(); if (type !== 'wheel') e.preventDefault() // it only skips, and does not also choose a light or a view
  }, { capture: true, passive: type === 'wheel' })

  // ---- Play live ----
  const plays = def.show?.live, live: PlayLive | undefined = plays && playLive({ $, plan: plays, programs, showing: () => programs[progB].name, lights: () => ({ zones: scene.stage.zones.map((z, i) => ({ name: z.id, light: scene.spill[i * 3] + scene.spill[i * 3 + 1] + scene.spill[i * 3 + 2] })), lost: scene.lost, flashes, laser: LASER.on && laserLed() ? live!.live.laser(flashes) : null }), wants: who => { if (runner.now !== who) runner.pick(who) }, changed: () => stateUi() })

  // ---- Panels ----
  const press = (id: string, name: string) => { for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.dataset.k === name)) }
  const btns = (id: string, names: (string | [string | number, string])[], fn: (k: any, b: HTMLButtonElement) => void) => { $(id).replaceChildren(...names.map(n => { const [k, text] = Array.isArray(n) ? n : [n, n], b = document.createElement('button'); b.textContent = text; b.dataset.k = String(k); b.onclick = () => fn(k, b); return b })) }
  const chips = (id: string, names: string[], pick: (name: string) => void) => { btns(id, names, n => { press(id, n); pick(n) }); press(id, names[0]); return (n: string) => press(id, n) }
  const tabs = [...$('tabs').querySelectorAll('button')]; let open: string | null = null, last = 'p-lights', mode: Mode = 'stage'
  /** The panel of the mode. Only Stage has several. */
  const panelOf = (m: Mode) => m === 'stage' ? last : `p-${m}`
  /** Opens a panel, or closes it if it is open already. Without a panel the picture has all the room. */
  function panel(id: string | null) {
    if (id) { setBare(false); if (full.on) void full.set(false) } // which show the picture alone
    open = id === open ? null : id; if (open) { if (mode === 'stage') last = open; help(false) } else tall(false); for (const x of document.querySelectorAll<HTMLElement>('section')) x.hidden = x.id !== open; for (const b of tabs) b.setAttribute('aria-expanded', String(b.getAttribute('aria-controls') === open))
    document.body.classList.toggle('folded', !open); $('fold').setAttribute('aria-expanded', String(!!open)); $('fold').setAttribute('aria-label', open ? 'Hide the panel' : 'Show the panel'); if (open === 'p-lights') { shelves.programs.sort(); shelves.programs.reveal() }
  }
  /** Opens a panel of Stage, whatever the mode was. */
  function tab(id: string) { setBare(false); if (mode !== 'stage' || planning()) { last = id; setMode('stage') } else if (open !== id) panel(id) }
  const markMode = (m: Mode) => { mode = m; document.body.dataset.mode = m; for (const b of document.querySelectorAll<HTMLElement>('.modes button')) b.setAttribute('aria-pressed', String(b.dataset.mode === m)); if (m !== 'dmx') $('hears').hidden = !$('v-debug').checked; else $('hears').hidden = true; inputUi() }
  /** Stage, Planning, Wiring or DMX. Planning is the drawing, if the stage has one, and otherwise the sizes. */
  function setMode(m: Mode, sizes = false) {
    goOn(); setBare(false); help(false); if (drawing && (m === 'wiring' || m === 'plan' && !sizes)) { if (planning()) drawing.turnTo(m); else void toPlan(m); return } const drawn = planning(); markMode(m); if (drawn) location.hash = m === 'plan' ? 'sizes' : m; else if (location.hash) history.replaceState(null, '', `#${m === 'plan' ? 'sizes' : m}`); if (open !== panelOf(m)) panel(panelOf(m))
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('.modes button')) b.onclick = () => { const m = b.dataset.mode as Mode; if (m === mode && !planning() && !roomy.matches && open === panelOf(m)) panel(null); else setMode(m) }
  /** On an upright screen a panel is a sheet at the bottom that can be pulled up, which turns the row of cards into a grid. */
  function tall(on: boolean) { document.body.classList.toggle('tall', on); $('more').setAttribute('aria-expanded', String(on)); $('more').setAttribute('aria-label', on ? 'Show less of the panel' : 'Show more of the panel') }
  for (const b of tabs) b.onclick = () => { if (!roomy.matches || open !== b.getAttribute('aria-controls')) panel(b.getAttribute('aria-controls')) }; $('fold').onclick = () => panel(open ?? panelOf(mode)); $('shut').onclick = () => panel(null)
  { let from: number | null = null, pulled = false; const bar = $('grab'), more = $('more') // a tap on the handle, or a pull up or down
    more.onclick = () => { if (!pulled) tall(more.getAttribute('aria-expanded') !== 'true'); pulled = false }
    bar.addEventListener('pointerdown', (e: PointerEvent) => { from = e.clientY; pulled = false }); addEventListener('pointerup', e => { if (from === null) return; const way = e.clientY - from, up = document.body.classList.contains('tall'); from = null; if (Math.abs(way) < 24) return; pulled = true; setTimeout(() => { pulled = false }); if (way < 0) tall(true); else if (up) tall(false); else panel(null) }); addEventListener('pointercancel', () => { from = null }) }
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('tall')) tall(false) })
  /** What the stage wears: the first theme is the stage as it is. */
  const themes = def.show?.themes ?? []; let theme: Theme | undefined = themes.find(t => t.name === prefs.theme()) ?? themes[0]
  const pictures = previews(scene, () => theme), shelves = {
    views: shelf({ box: $('views'), key: n => { const i = (def.viewKeys ?? []).indexOf(n); return i < 0 ? '' : String(i + 1) }, order: () => prefs.order('views'), starred: n => prefs.starred('views', n), star: n => prefs.star('views', n), pick: n => pickView(n), wanted: c => pictures.view(c, views[c.name]) }),
    programs: shelf({ box: $('programs'), order: () => prefs.order('programs'), starred: n => prefs.starred('programs', n), star: n => prefs.star('programs', n), pick: pickProgram, wanted: c => pictures.program(c, c.name === ALL_IN_TURN ? order.slice(0, 4).map(i => programs[i]) : [programs[byName(programs, c.name)]]) }),
  }
  /** The list of all views, over the picture and above the buttons at the bottom. It stays in whatever mode one is. */
  function listViews(on: boolean) { if ($('viewlist').hidden === !on) return; if (on) { help(false); hideBar(false); goOn() } $('viewlist').hidden = !on; for (const b of [allViews, $('allviews')]) b.setAttribute('aria-expanded', String(on)); if (on) { shelves.views.sort(); shelves.views.reveal() } }
  // The views with a key, always in sight where there is room
  const strip = (def.viewKeys ?? []).map((n, i) => { const b = document.createElement('button'); b.textContent = String(i + 1); b.title = n; b.onclick = () => pickView(n); return b }), stripName = document.createElement('span'), allViews = document.createElement('button')
  allViews.textContent = 'All views'; allViews.setAttribute('aria-controls', 'viewlist'); allViews.onclick = $('allviews').onclick = () => listViews($('viewlist').hidden); document.body.classList.toggle('strips', strip.length > 0); $('strip').append(...strip, stripName, allViews); $('strip').hidden = !strip.length
  function markView(name: string) { shelves.views.mark(name); strip.forEach(b => { b.setAttribute('aria-pressed', String(b.title === name)) }); stripName.textContent = name || 'On your way' }
  let gliding: any; const glide = (to: number) => { if (calm) return setHour(to); clearInterval(gliding); let d = ((to - scene.hour) % 24 + 24) % 24; if (d > 12) d -= 24; const a = scene.hour, t0 = performance.now(); gliding = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 1600); setHour(a + d * ease(k)); if (k === 1) clearInterval(gliding) }, 16) }
  // Fun: jokes of the event, the themes other than the first and other events, each written in its own letters. One at a time, and pressed again it ends.
  const jokes: { name: string; letters: Letters; about: string; press: () => void; on: boolean }[] = []
  const pickTheme = (n: string) => { prefs.wear(n); wear(n) }, endJokes = (but?: object) => { for (const j of jokes) if (j.on && j !== but) j.press() }
  function funUi() {
    const its = [...jokes, ...themes.slice(1).map(t => ({ ...t, on: t === theme, press: () => pickTheme(t === theme ? themes[0].name : t.name) })), ...places.map(p => ({ ...p, on: p === here, press: () => travel(p === here ? undefined : p) }))]; $('funbox').hidden = !its.length
    if ($('fun').children.length !== its.length) $('fun').replaceChildren(...its.map(({ name, letters }) => { const b = document.createElement('button'); if (letters) b.innerHTML = lettering(letters); else b.textContent = name; b.title = name; b.setAttribute('aria-label', name); return b }))
    its.forEach((one, i) => { const b = $('fun').children[i]; b.onclick = one.press; b.setAttribute('aria-pressed', String(one.on)) })
    const now = its.find(one => one.on); $('fun-is').textContent = now ? `${now.about}. Press it again to come back.` : 'For another place. The planned stage comes back when you press it again.'
  }
  function fun(name: string, letters: Letters, about: string, press: () => void) {
    const its = { name, letters, about, press, on: false }; jokes.push(its); funUi()
    return (on: boolean) => { if (on === its.on) return; its.on = on; if (on) { endJokes(its); if (theme && theme !== themes[0]) pickTheme(themes[0].name) } funUi() }
  }
  if (places.length) funUi()
  /** Goes to another event, or back. The stage there is another one, so the page opens again. */
  function travel(place?: Place) { if (themes.length) prefs.wear(themes[0].name); location.assign(wayTo(place)) }
  /** Dresses the lights and whoever is about. The laser keeps a colour that somebody has picked. */
  let dyed = laserDefaults().color
  /** Brings the boxes under Show and hide up to date. */
  let tick = () => {}
  function wear(name: string) {
    theme = themes.find(t => t.name === name); if (!theme) return; if (theme !== themes[0]) endJokes(); funUi(); scene.wear(theme); tick()
    live?.wear(theme); const dye = theme.laser ?? laserDefaults().color; if (LASER.color === dyed) LASER.color = dye; dyed = dye; laserUi(); shelves.programs.stale(); shelves.views.stale(); for (const x of extras) x.theme?.(name)
  }
  btns('times', sky.moments, h => { play(false); glide(+h) })
  $('clouds').oninput = (e: any) => { scene.setClouds(+e.target.value) }
  $('hour').oninput = (e: any) => { play(false); clearInterval(gliding); setHour(+e.target.value) }
  markProgram()
  $('seek').max = flight?.long ?? 0; $('seek').oninput = (e: any) => { playback!.seek(+e.target.value); joining = turning = null }
  // spirals and poles
  const BOTH = 'both', petals = { mode: PATTERN_MODES[0], legs: PATTERN_MODES[0], t: 0, on: BOTH }
  const pressed = () => { const one = petals.on === 'poles' ? petals.legs : petals.on === 'spirals' || petals.mode === petals.legs ? petals.mode : ''; press('flowers', one); $('wire-is').textContent = one || `${petals.mode}, ${petals.legs}` }
  const setPetals = (n: string) => { if (petals.on !== 'poles') petals.mode = n; if (petals.on !== 'spirals') petals.legs = n; pressed() }
  btns('target', [[BOTH, words.both], ['spirals', words.spirals], ['poles', words.poles]], n => { petals.on = n; press('target', n); pressed() }); press('target', BOTH)
  btns('flowers', PATTERN_MODES, n => { play(false); setPetals(n) }); setPetals(PATTERN_MODES[0])
  // a round sign: the logo in the middle and the edge each have their own pattern and direction
  const sign = { at: 0, t: 0, parts: SIGN_AUTO.map(p => ({ ...p })) }
  const signUi = () => { const p = sign.parts[sign.at]; press('s-part', String(sign.at)); press('s-fx', p.mode); press('s-dir', String(p.dir)); $('sign-is').textContent = sign.parts.some((p, i) => p.mode !== SIGN_AUTO[i].mode) ? [...new Set(sign.parts.map(p => p.mode))].join(', ') : SIGN_AUTO[0].mode }
  btns('s-part', words.signParts.map((name, i): [number, string] => [i, name]), k => { sign.at = +k; signUi() })
  btns('s-fx', SIGN_MODES, n => { play(false); sign.parts[sign.at].mode = n; signUi() })
  btns('s-dir', [['1', 'Clockwise'], ['-1', 'Counterclockwise']], k => { play(false); sign.parts[sign.at].dir = +k; signUi() }); signUi()
  // flashes: one choice for every stage in this browser
  const FLASH = 'stage/flashes', limits = Array.from({ length: FLASHES.max - FLASHES.min + 1 }, (_, i) => FLASHES.min + i), saved = Number(read<{ most: number }>(storage, FLASH).most); let flashes = limits.includes(saved) ? saved : calm ? FLASHES.min : FLASHES.opens
  /** Fills a dropdown. */
  const choices = (id: string, all: [value: string | number, text: string][], pick: (value: string) => void) => { $(id).replaceChildren(...all.map(([v, text]) => new Option(text, String(v)))); $(id).onchange = () => pick($(id).value) }
  choices('flashes', limits.map(n => [n, `${n} a second`]), v => { flashes = +v; write(storage, FLASH, { most: flashes }) }); $('flashes').value = String(flashes)
  // laser
  const LASER: LaserSettings = laserDefaults()
  /** Somebody has picked something for the laser while the demo or the live show ran it. It stays with the hand until they end, as in the app. */
  let laserTaken = false
  const laserLed = () => !laserTaken, takeLaser = () => { if (!laserLed() || !(playback?.on || live?.on)) return; laserTaken = true; playUi() }
  choices('l-pattern', LASER_PATTERNS.map(n => [n, n]), n => { LASER.pattern = n; takeLaser(); laserUi() }); choices('l-color', LASER_COLORS.map(([c, name]) => [c, name]), c => { LASER.color = c; takeLaser(); laserUi() })
  for (const k of ['beams', 'spread', 'tilt', 'speed', 'bright'] as const) $('l-' + k).oninput = (e: any) => { LASER[k] = +e.target.value; if (k !== 'bright' && (k !== 'speed' || !playback?.on)) takeLaser(); laserUi() } // the demo goes on with another speed, but the live show has its own
  $('l-turn').oninput = (e: any) => { const v = +e.target.value; LASER.turn = Math.abs(v) < 8 ? 0 : v; takeLaser(); laserUi() } // off is easy to hit
  $('l-on').onchange = (e: any) => { LASER.on = e.target.checked; stateUi() }; $('l-auto').onchange = (e: any) => { laserTaken = !e.target.checked; playUi() }
  function laserUi() { stateUi(); $('l-pattern').value = LASER.pattern; $('l-color').value = LASER.color; $('l-on').checked = LASER.on; for (const [k, f] of [['beams', (v: number) => v], ['spread', (v: number) => v + '°'], ['tilt', (v: number) => (v > 0 ? '+' : '') + v + '°'], ['speed', (v: number) => v.toFixed(1) + '×'], ['bright', (v: number) => Math.round(v * 100) + '%']] as const) { $('l-' + k).value = LASER[k]; $('l-' + k).nextElementSibling.textContent = f(LASER[k]) } const turn = turnOf(LASER); $('l-turn').value = turn; $('l-turn').nextElementSibling.textContent = turn ? `${turn > 0 ? '+' : ''}${turn}°/s` : 'Off'; $('l-beams').disabled = ['Liquid sky', 'Tunnel'].includes(LASER.pattern) }
  /** What extras can hide, such as the fire: the names in each group, and what shows one or hides it. */
  const extraGroups: { name: string; parts: string[] }[] = [], showExtra = new Map<string, (shown: boolean) => void>()
  function canHide(group: string, parts: Record<string, (shown: boolean) => void>) { extraGroups.push({ name: group, parts: Object.keys(parts) }); for (const [name, show] of Object.entries(parts)) { showExtra.set(name, show); if (prefs.hides(name)) show(false) } }
  /** Two levels: the box of a group shows or hides all that is in it. */
  function groups() {
    $(roomy.matches ? 'hidebar' : 'hidehere').append($('groups'))
    const isHidden = (n: string) => showExtra.has(n) ? prefs.hides(n) : scene.hidden.has(n), marks: (() => void)[] = [], mark = () => { for (const m of marks) m() }
    const hide = (n: string, on: boolean) => { prefs.hide(n, on); const extra = showExtra.get(n); if (extra) extra(!on); else scene.hide(n, on) }
    const check = (text: string, parts: string[]) => {
      const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; l.append(i, text)
      marks.push(() => { const gone = parts.filter(isHidden).length; i.checked = !gone; i.indeterminate = gone > 0 && gone < parts.length; i.disabled = parts.every(n => scene.gone.has(n)) /* the theme does without them */ }); i.onchange = () => { const { checked } = i; for (const n of parts) hide(n, !checked); mark() }; return l
    }
    $('groups').replaceChildren(...[...partGroups(scene.stage), ...extraGroups].map(({ name, parts }) => {
      const box = document.createElement('div'), list = document.createElement('div'); list.className = 'checks'; list.append(...parts.map(n => check(n, [n]))); if (name) { box.role = 'group'; box.ariaLabel = name; box.append(check(name, parts)) } box.append(list); return box
    })); mark(); tick = mark
  }
  function hideBar(on: boolean) { if (on) listViews(false); $('hidebar').hidden = !on; $('eye').setAttribute('aria-pressed', String(on)) }
  $('eye').onclick = () => hideBar($('hidebar').hidden); roomy.addEventListener('change', groups)
  function sizeInputs() { $('sizes').replaceChildren(...def.sizes.map(([k, name, , min, max, step, src]) => { const l = document.createElement('label'), s = document.createElement('span'), m = document.createElement('small'), i = document.createElement('input'); s.textContent = name; m.textContent = src; s.append(m); Object.assign(i, { type: 'number', id: 'size-' + k, min, max, step, value: sizes[k], inputMode: 'decimal' }); i.onchange = () => { const v = i.valueAsNumber; sizes[k] = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : original[k]; i.value = String(sizes[k]); rebuild() }; l.append(s, i); return l })) }
  // graphics: one choice for every stage in this browser
  const GFX = 'stage/graphics', ABOUT: Record<QualityName, string> = { Auto: 'Everything is drawn. When the picture gets slow it becomes a little less sharp, and sharp again once there is room.', 'Battery saver': 'Fewer people, less grass and leaves, a softer picture and at most 30 frames a second.', Balanced: 'Somewhat fewer people and a slightly softer picture. It stays like this.', Ultra: 'As sharp as the screen allows, with finer shadows. For a fast computer.' }
  function setGraphics(n: QualityName) { scene.setQuality(n); press('gfx', n); $('gfx-is').textContent = ABOUT[n]; for (const x of extras) x.quality?.(scene.quality) }
  btns('gfx', [...QUALITIES], (n: QualityName) => { write(storage, GFX, { name: n }); setGraphics(n) })
  setInterval(() => { if (open !== 'p-scene') return; $('gfx-now').textContent = `Now: ${scene.sharpness.toFixed(2).replace(/\.?0+$/, '')} pixels of the screen for each point${scene.pace ? `, ${Math.round(1 / scene.pace)} frames a second` : ''}.` }, 1000)
  $('reset').onclick = () => { sizes = { ...original }; sizeInputs(); rebuild() }
  /** Every slider says its value beside it. */
  function values() { for (const i of document.querySelectorAll<HTMLInputElement>('input[type=range][data-unit]')) { const o = i.parentElement!.querySelector('output')!, say = () => { const { unit } = i.dataset; o.textContent = unit === '%' ? Math.round(+i.value * 100) + '%' : unit === '×' ? (+i.value).toFixed(2).replace(/0$/, '') + '×' : i.value + unit }; i.addEventListener('input', say); say() } }
  /** Adds a part to the Lights panel that opens and closes, such as the prayer flags. Gives back the place for its controls and a function that says in a few words how it is set. */
  function group(id: string, title: string, by = '') { const d = document.createElement('details'), top = document.createElement('summary'), now = document.createElement('small'); d.id = id; if (by) d.dataset.by = by; top.append(title, now); d.append(top); $('parts').prepend(d); return { box: d, say: (text: string) => { now.textContent = text } } }
  /** Hides the controls for things this stage does not have. */
  function fit() {
    const { fixtures, meshes, laser } = scene.stage, spirals = fixtures.some(f => f.spiral), poles = fixtures.some(f => f.role === 'pole'), hide = (id: string, gone: boolean) => { $(id).hidden = gone }
    if (flight) hide('play', false); else $('play').remove(); hide('l-folk', !def.crowd); hide('l-proj', !meshes.some(m => m.mat === 'tent')); hide('wire', !spirals && !poles); hide('target', !spirals || !poles); hide('sign', !fixtures.some(f => f.sign)); hide('laser', !def.laser || !laser); $('fine-is').textContent = ['Speed', def.laser && laser && 'laser', 'patterns'].filter(Boolean).join(', ')
  }

  // ---- Tap a light ----
  let down: number[] | undefined
  gl.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] })
  gl.domElement.addEventListener('pointerup', e => {
    if (bare || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > TAP) return
    const r = full.box(), v = new Vector3(); let best = 26, f0: Fixture | null = null
    const scr = (p: Vector3) => { v.copy(p).project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top] }
    for (const f of scene.stage.fixtures) { if (scene.hidden.has(f.group)) continue; const p = outline(f)
      for (let i = 0; i < Math.max(1, p.length - 1); i++) { const a = scr(p[i]), b = scr(p[Math.min(i + 1, p.length - 1)]); if (!a || !b) continue; const dx = b[0] - a[0], dy = b[1] - a[1], k = MathUtils.clamp(((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(a[0] + dx * k - e.clientX, a[1] + dy * k - e.clientY); if (d < best) { best = d; f0 = f } } }
    fixtures.select(f0 && f0.id)
  })

  // ---- Fixtures and live light data ----
  const fixtures = fixturesPanel({ $, scene, event: event.id, stage: def.id, storage, takeCamera: release, open: () => { setMode('dmx') }, isOpen: () => mode === 'dmx', picked: () => inputUi(), changed: () => { dataUi(); inputUi() } })
  /** The data that arrives, in DMX: over the picture where there is room, otherwise below the list of lights. The page listens only while it can be seen. */
  const incoming = inputView({ box: $('input'), lights: () => scene.stage?.fixtures ?? [], key: () => patchKey(scene.stage), chosen: () => fixtures.selected, choose: id => fixtures.select(id) })
  function inputUi() { $('input').hidden = !$('in-on').checked; if (roomy.matches) document.querySelector('header')!.append($('input')); else $('input-here').append($('input')); if (!scene.stage) return; const seen = mode === 'dmx' && $('in-on').checked && fixtures.live.state !== 'off'; incoming.listen(seen ? fixtures.live.port : null); incoming.draw() }
  $('in-on').onchange = inputUi; roomy.addEventListener('change', inputUi)

  // ---- Pause ----
  /** The whole scene stands still, in grey, and the graphics chip has nothing to do. Whatever changes the picture goes on again. */
  let still = false
  function pauseScene(on: boolean) { if (on === still) return; still = on; ctl.enabled = !on; steer.stop(); document.body.classList.toggle('still', on); $('still').hidden = !on; if (on) help(false); else then = performance.now() }
  const goOn = () => { pauseScene(false) }
  $('still').onclick = goOn; for (const type of ['click', 'input']) document.addEventListener(type, e => { if (still && (e.target as Element).closest?.('section,#plays,#transport,#seekwrap,#follow,#tag')) goOn() }, true)

  // ---- The guide ----
  const GUIDE = `${event.id}/${def.id}/guide`, guide = createGuide({
    $, storage, key: GUIDE, seen: () => ({ eye: cam.position.toArray(), look: ctl.target.toArray(), mode: planning() ? 'plan' : mode, runner: runner.now }),
    hidden: at => (at !== 2 && received() !== null) || document.body.classList.contains('loading') || planning() || still || !!opening?.on || !!playback?.on || !$('help').hidden || full.on || bare,
    prepare: at => { if (mode !== 'stage' || planning()) setMode('stage'); if (at === 2) tab('p-lights') },
  }), showGuide = () => { goOn(); play(false); help(false); guide.start() }
  $('h-guide').onclick = showGuide

  // ---- Developer mode ----
  const dev = developer({
    $, storage, open: opening && (arrive => { goOn(); play(false); help(false); openStage(arrive) }), forgets: [`${event.id}/${def.id}/choices`, OPENED, FLASH, GFX, GUIDE],
    changed: on => { if (!on && $('v-debug').checked) live?.toggleDebug() }, about: () => `${event.title}, ${def.id}, sharpness ${scene.sharpness}`,
  }); if (!live) $('v-debug').closest('label').hidden = true

  // ---- Keys, as in the Unreal app ----
  function help(on: boolean) { if (on) { setBare(false); listViews(false) } $('help').hidden = !on; $('keys').setAttribute('aria-expanded', String(on)) }
  const viewKeys = def.viewKeys ?? [], home = viewKeys[0] ?? first, step = (by: number) => { const all = names.programs; pickProgram(all[((inOrder ? 0 : progB + 1) + by + all.length) % all.length]) }
  const later = (hours: number) => { goOn(); play(false); clearInterval(gliding); setHour((scene.hour + hours + 24) % 24) }
  /** The demo flight begins, stands still or goes on. */
  function demoKey() { if (!playback) return; const only = still; goOn(); help(false); if (!playback.on) play(true); else if (!only) $('d-pause').onclick() }
  function keys() {
    const mac = /Mac|iP(hone|ad)/.test(navigator.platform), own = watchTabs(), playing = () => mode === 'stage' && (runner.now === 'live' || runner.now === 'auto')
    const rows = helpRows({ views: viewKeys.length, flight: !!flight, live: plays ? { levels: plays.levels.length, accents: plays.accents.length } : null, laser: !$('laser').hidden, wiring: !!def.wiring, more: extras.flatMap(x => x.keys ?? []) }, mac)
    $('help').querySelector('dl').innerHTML = rows.map(([key, what]) => `<dt>${esc(key)}</dt><dd>${esc(what)}</dd>`).join(''); $('keys').onclick = () => help($('help').hidden); document.querySelectorAll<HTMLElement>('.modes button').forEach(b => { const n = MODES.findIndex(m => m.id === b.dataset.mode); b.title = `${MODES[n].name} (${mac ? 'Option' : 'Alt'} ${n + 1})` }); $('help').onclick = (e: MouseEvent) => { if (!(e.target as Element).closest('#settings')) help(false) }
    for (const type of ['pointerdown', 'wheel']) gl.domElement.addEventListener(type, () => { help(false); listViews(false) }, { passive: true })
    let mouse = false; $('view').addEventListener('pointerdown', (e: PointerEvent) => { mouse = e.pointerType === 'mouse' }, true); $('view').addEventListener('dblclick', (e: MouseEvent) => { if (mouse && e.target === gl.domElement) { fixtures.select(null); pickView(home) } })
    document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (isTyping(e)) (e.target as HTMLElement).blur(); else if (bare && !planning()) { setBare(false); e.stopPropagation() } else if (!$('viewlist').hidden) { listViews(false); e.stopPropagation() } else if (!$('help').hidden) { help(false); e.stopPropagation() } else if (guide.on && !planning() && !full.on) guide.end(); else if (mode !== 'stage' && !planning() && !full.on) setMode('stage') }) // before the page leaves full screen
    addEventListener('keydown', e => {
      const a = e.defaultPrevented ? null : actionOf(e, playing()); if (a?.do === 'mode') { const to = MODES[a.n]; if (!modesOf(def).includes(to)) return; e.preventDefault(); setBare(false); if (!e.repeat && (to.id !== mode || planning() !== (mode === 'plan' || mode === 'wiring'))) setMode(to.id); return }
      if (!a || planning() || isTyping(e) || own(e)) return
      if (a.do === 'view' && !viewKeys[a.n]) return // an extra may use these
      e.preventDefault(); if (a.do === 'earlier') return later(-.1); if (a.do === 'later') return later(.1); if (e.repeat) return // the time runs on while its key is held
      switch (a.do) {
        case 'walk': help(false); steer.walk(a.key); break
        case 'view': help(false); pickView(viewKeys[a.n]); break
        case 'home': help(false); pickView(home); break
        case 'full': void full.set(!full.on); break
        case 'next': step(1); break
        case 'previous': step(-1); break
        case 'pause': pauseScene(!still); break
        case 'demo': demoKey(); break
        case 'time': tab('p-scene'); break
        case 'laser': tab('p-lights'); if (runner.now === 'demo') $('fine').open = true; $('laser').scrollIntoView({ block: 'nearest' }); break
        case 'live': tab('p-lights'); $('p-lights').scrollTop = 0; break
        case 'help': help($('help').hidden); break
        case 'bare': setBare(!bare); break
        case 'debug': if (runner.now === 'auto' && dev.on) live!.toggleDebug(); if ($('v-debug').checked) help(false); break
        case 'tap': goOn(); live!.press('tap', 1, e); break
        case 'build': goOn(); live!.press('build', +!live!.live.now.building, e); break
        case 'drop': goOn(); live!.press('drop', 1, e); break
        case 'safe': goOn(); live!.press('safe', +!live!.live.now.safe, e); break
        case 'level': if (a.n < plays!.levels.length) { goOn(); live!.press('level', a.n, e) } break
        case 'accent': if (a.n < plays!.accents.length) { goOn(); live!.press('accent', a.n, e) } break
      }
    })
  }

  // ---- Files ----
  const zipAll = async () => { const { zipSync, strToU8 } = await import('three/addons/libs/fflate.module.js'), files = await exportFiles(scene.stage); return zipSync(Object.fromEntries(Object.entries(files).map(([name, data]) => [name, typeof data === 'string' ? strToU8(data) : data]))) }
  const saveAs = async (filename: string, data: Blob) => { // inside Claude the page asks for a place to save; anywhere else it is an ordinary download
    const d = await (window as any).claude?.use?.('downloads'); if (d) return d.save({ filename, data })
    const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }
  $('save').onclick = async () => { const say = (t: string) => { $('filenote').textContent = t }; say('Preparing the files…'); try { const data = new Blob([await zipAll()]); await saveAs(`${def.id}-files.zip`, data); say('Saved. The files use the sizes set on this page.') } catch (e: any) { say(e?.code === 'declined' ? 'Not saved.' : 'The files could not be saved from here.') } }

  // ---- The plan: it opens in 3D from where one stands, and the stage shows it from where a hand has turned it to meanwhile ----
  async function toPlan(to: 'plan' | 'wiring' = 'plan') {
    if (!drawing) return; await full.set(false)
    drawing.from({ at: cam.position, target: ctl.target, fov: cam.fov, high: scene.high, home: scene.home }, $('view').getBoundingClientRect(), to)
  }
  $('to-drawing').onclick = (e: MouseEvent) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); void toPlan() } }
  const place = () => { if (planning()) markMode(drawing ? drawing.which : 'plan'); else if (location.hash === '#sizes') { if (mode !== 'plan' || open !== 'p-plan') setMode('plan', true) } else if (location.hash === '#dmx') { if (mode !== 'dmx') setMode('dmx') } else if (mode !== 'stage' && location.hash === '#stage') setMode('stage') }
  addEventListener('hashchange', place)
  addEventListener('stage-shown', () => { const to = drawing?.moved(); if (!to) return; steer.stop(); release(); cam.position.copy(to.at); ctl.target.copy(to.target); ctl.update() })

  // ---- Run ----
  let then = 0, time = 0
  function frame(now: number, step?: number) {
    const raw = (now - then) / 1000, real = step ?? Math.min(.1, raw), dt = playback?.paused ? 0 : real, played = !!live?.on && !playback?.on, speed = played ? live.live.now.bpm / 120 : +$('speed').value; then = now; if (step === undefined) live?.step(now / 1000, raw, scene.sharpness); if (playback?.on) demoStep(real); if (opening?.on) { if (received() !== null || live?.on) opening.end(); else opening.step(real) } const on = !!playback?.on; time += dt * (on ? 1 : speed) // while the demo stands still, so do the lights, the laser and the people
    if (inOrder && !on && !played) { shown += real; setProgram(turnAt(order, shown)) }
    if (fade < 1) fade = Math.min(1, fade + dt / 2); pictures.step()
    const pace = on ? 1 : speed, own = (id: string) => on ? 1 : +$(id).value * (speed > 0 ? 1 : 0), auto = PATTERN_MODES[0], taken = received(), check = fixtures.check(real), beam = scene.stage.fixtures.findIndex(f => f.kind === 'laser'), alone = !!check?.only, dark = !!taken || (played && (live.live.now.safe || live.live.now.dark)) || (alone && !check.only!.has(beam)); const beams = played && laserLed() ? live.live.laser(flashes) : null; petals.t += dt * own('f-speed'); sign.t += dt * own('s-speed')
    scene.light({
      dt, time, from: programs[progA], to: programs[progB], m: ease(fade), level: +$('master').value, pace, now: now / 1000, flashes, played: played ? (px, buf, spill) => live.live.draw(px, +$('master').value, buf, spill) : null, projection: taken || alone ? 0 : +$('proj').value, haze: +$('haze').value, people: +$('folk').value,
      patterns: { spirals: on ? auto : petals.mode, poles: on ? auto : petals.legs, t: petals.t, spread: on ? .5 : +$('f-spread').value, sign: on ? SIGN_AUTO : sign.parts, signT: sign.t, paint: theme?.paint },
      laser: dark ? { ...LASER, on: false } : on && laserLed() ? { ...LASER, tilt: -4, turn: undefined, ...demoLaser, on: LASER.on && !!demoLaser.on } : played && laserLed() ? beams ? { ...LASER, ...beams, color: '#' + beams.colour.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''), bright: LASER.bright * beams.bright } : { ...LASER, on: false } : LASER, received: taken, check, opening: opening?.light,
    })
    for (const x of extras) x.update?.(dt)
    if (playback?.following || opening?.on) steer.stop(); else if (!extras.some(x => x.camera?.(dt)) && !steer.step(real)) ctl.update()
    for (const x of extras) x.shake?.(now)
    scene.draw(step === undefined ? raw : 0)
  }
  async function start() {
    extras.push(...joins.map(join => join({ scene, sky, $, playButton, fun, chips, box: full.box, css: text => { document.head.append(Object.assign(document.createElement('style'), { textContent: text })) }, look: v => look(v), stopDemo: () => { play(false) }, closePanel: () => { if (!roomy.matches) panel(null) }, group, canHide, calm })))
    values(); await scene.open(sizes, pause, k => progress(.5 + .47 * k, k < .7 ? undefined : 'Switching on the lights…')); built()
    setHour(scene.hour); sizeInputs(); laserUi(); markMode(mode); document.body.dataset.who = runner.now; panel(last); if (theme) wear(theme.name); setGraphics(QUALITIES.find(q => q === read<{ name: string }>(storage, GFX).name) ?? 'Auto'); fit(); if (calm) { $('speed').value = 0; $('speed').dispatchEvent(new Event('input')) }
    for (const n of prefs.hidden()) scene.hide(n, true)
    const mine = prefs.last('views'), arrives = !!opening && !calm && !read<{ arrived: boolean }>(storage, OPENED).arrived; if (mine && !arrives) pickView(mine, setHour, false); else go(first); { const last = prefs.last('programs'); inOrder = last === ALL_IN_TURN; if (last && !inOrder) setProgram(byName(programs, last), true); markProgram() } groups(); up = true; playUi(); keys(); place() // what was picked last time
    openStage(arrives); if (received() === null && !location.hash) guide.first()
    progress(1); await pause(); frame(0, 0); await pause() // the first frame takes longest, so it is drawn behind the picture
    $('wait').remove(); for (const e of document.querySelectorAll<HTMLElement>('[inert]')) e.inert = false; document.body.classList.remove('loading')
    then = performance.now(); gl.setAnimationLoop(n => { const { fps } = scene.quality; if (!planning() && !still && (!fps || n - then > 1000 / fps - 4)) frame(n) })
    $('poster').className = 'gone'; setTimeout(() => $('poster').remove(), 1000)
    void scene.compile(scene.scene) // what is not in sight yet, so that it does not make the picture stutter later
  }
  // For the browser's console, and for tests
  Object.assign(window, { stage: { scene, extras, ctl, sign, signUi, frame, setPetals, PATTERN_MODES, govern: scene.govern, pixels: () => ({ leds: scene.pixels.length, room: scene.room }), sharp: () => scene.sharpness, gl, cam, LONG: flight?.long, go, tab, panel, setMode, runner, setHour, setProgram, wear, byName: (n: string) => byName(programs, n), play, playback, prefs, fixtures, pictures, setGraphics, flight, full, opening, openStage, guide, LASER, laserUi, zipAll, programs, live, stop: () => gl.setAnimationLoop(null), info: () => { gl.info.autoReset = false; gl.info.reset(); frame(performance.now(), .01); gl.info.autoReset = true; return { calls: gl.info.render.calls, tris: gl.info.render.triangles, dpr: scene.sharpness } } } })
  await start()
}
