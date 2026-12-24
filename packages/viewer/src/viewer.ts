// The page: panels, views, the demo and the files, for any stage of any event.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { buildStage, clock, createFlight, createSky, defaults, exportFiles, outline } from '@stage/core';
import type { EventDefinition, Fixture, Point2, View } from '@stage/core';
import { byName, EVENING, LASER_PATTERNS, PATTERN_MODES, SIGN_AUTO, SIGN_MODES } from '@stage/lights';
import { createScene, laserDefaults } from '@stage/renderer';
import type { LaserSettings, Look } from '@stage/renderer';
import { drawingPage } from './drawing.ts';
import type { Extra, MakeExtra } from './extras.ts';
import { fullScreen } from './full.ts';
import { esc, page, wordsOf } from './page.ts';
import './page.css';

export interface MountOptions {
  /** How each stage looks, by its id. */
  looks?: Record<string, Look>;
  extras?: MakeExtra[];
}

/** Fills the page with one stage of the event: the one named in ?stage=, or the first. */
export function mount(event: EventDefinition, options?: MountOptions) {
  open(event, options).catch(e => { console.error(e); const wait = document.getElementById('wait'); if (!wait) return; wait.className = 'failed'; document.getElementById('doing')!.textContent = document.createElement('canvas').getContext('webgl2') ? 'The stage could not be opened. Reload the page to try again.' : 'This browser cannot show 3D pictures. Try another browser or device.'; });
}
/** Lets the browser draw and react before the work goes on. */
const pause = () => new Promise<void>(r => setTimeout(r));

async function open(event: EventDefinition, { looks = {}, extras: makers = [] }: MountOptions = {}) {
  const placement = event.stages.find(p => p.stage.id === new URLSearchParams(location.search).get('stage')) ?? event.stages[0], def = placement.stage;
  const words = wordsOf(def), root = document.documentElement;
  if (def.drawing && /^#plan(-|$)/.test(location.hash)) root.classList.add('planning');
  document.title = event.title; if (document.body.dataset.stage !== `${event.id}/${def.id}`) { document.body.innerHTML = page(event, def); document.body.classList.add('loading'); } // else index.html brought the page along
  const $ = (id: string) => document.getElementById(id) as any;
  if (event.stages.length > 1) $('stages').innerHTML = event.stages.map(p => `<a href="?stage=${encodeURIComponent(p.stage.id)}"${p === placement ? ' aria-current="page"' : ''}>${esc(p.stage.title)}</a>`).join('');
  if (def.drawing) drawingPage(def, event.title, `${event.id}/${def.id}/corrections`);

  const planning = () => root.classList.contains('planning');
  if (planning()) await new Promise(r => addEventListener('stage-shown', r, { once: true })); // opened on the drawing: the show waits until someone asks for it
  const progress = (k: number, doing?: string) => { $('wait').className = 'here'; $('view').style.setProperty('--done', k.toFixed(3)); if (doing) $('doing').textContent = doing; };
  progress(.35, 'Building the stage…'); await pause();

  // Sizes that someone changed stay in this browser
  const KEY = def.storage?.sizes ?? `${event.id}/${def.id}/sizes`, original = defaults(def); let sizes = { ...original };
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in original) if (Number.isFinite(o[k])) sizes[k] = o[k]; } catch {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(sizes).filter(([k, v]) => v !== original[k])))); } catch {} };

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, still = matchMedia('(min-width:900px)'), sky = createSky(event.site, placement.heading), programs = def.show?.programs ?? EVENING, plan = def.show?.flight?.(sky), flight = plan && createFlight(plan);
  const views: Record<string, View> = def.views ?? { Front: { at: [0, 1.7, 12], look: [0, 2, 0], fov: 50 } }, first = Object.keys(views)[0];
  const route = flight ? Array.from({ length: 700 }, (_, i) => flight.at(i / 699 * flight.long).p).filter(p => p[1] < 2.7).map((p): Point2 => [p[0], p[2]]) : [];
  let joins: ReturnType<MakeExtra>[] = []; const extras: Extra[] = [];
  const scene = createScene({ canvas: $('c'), view: $('view'), site: event.site, sky, placement, look: looks[def.id], route, calm, extras: (s, noise) => { joins = makers.map(make => make(s, noise)); } }), { gl, cam, ctl } = scene;
  const built = () => { for (const x of extras) x.built?.(scene.stage); store(); }, rebuild = () => { scene.rebuild(sizes); built(); };
  progress(.5); await pause();

  // ---- Time, programs and views ----
  function setHour(h: number) { scene.setHour(h); const { hour } = scene; $('clock').textContent = clock(hour); $('part').textContent = sky.partOfDay(hour); if (document.activeElement !== $('hour') || demo.on) $('hour').value = hour < 12 ? hour + 24 : hour; }
  let progA = 0, progB = 0, fade = 1;
  function setProgram(i: number, quick = false) { if (i === progB || i < 0) return; progA = progB; progB = i; fade = quick ? 1 : 0; press('programs', programs[i].name); }
  function look(view: View, name = '') { for (const x of extras) x.cameraTaken?.(); scene.lookFrom(view); if (scene.stage) groups(); press('views', name); }
  const go = (name: string) => look(views[name], name);

  // ---- The frame round the picture ----
  const full = fullScreen($('view'), $('full'));
  /** A button that plays something, at the bottom right. Gives back a function that says whether it is playing. */
  function playButton(id: string, label: string, press: () => void) {
    const b = document.createElement('button'), text = document.createElement('span'), show = (on: boolean) => { text.textContent = on ? 'Stop' : label; b.setAttribute('aria-pressed', String(on)); };
    b.id = id; b.className = 'go'; b.append(document.createElement('i'), text); b.onclick = press; show(false); $('plays').append(b); return show;
  }

  // ---- Demo: one whole day ----
  const demo = { on: false, t: 0, cam: true, laser: {} as Partial<LaserSettings>, part: -1, from: null as null | { t: number; long: number; turn: number; p: Vector3; q: Quaternion; fov: number } }, ease = (k: number) => k * k * (3 - 2 * k);
  const playing = playButton('play', 'Play demo', () => play(!demo.on)), ahead = new Vector3();
  function play(on: boolean) { if (!flight) return; if (on) for (const x of extras) x.demoStarts?.(); demo.on = on; demo.cam = !calm; if (on) { if (scene.high) go(first); if (demo.t >= flight.long - .1) demo.t = 0; const at = flight.at(demo.t), away = cam.position.distanceTo(new Vector3(...at.p)), h = at.hour % 24; demo.from = { t: demo.t, long: MathUtils.clamp(away / 4, 2.5, 5), turn: (scene.hour - h + 36) % 24 - 12, p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.userData.fov }; if (!still.matches) tab(null); scene.reveal(); groups(); press('views', ''); } else { demo.laser = {}; demo.part = -1; for (const x of extras) x.demoEnds?.(); } document.body.classList.toggle('demo', on); playing(on); $('seekwrap').hidden = !on; if (!on) { cam.userData.fov = cam.userData.fov || 56; laserUi(); } }
  function demoStep(dt: number) {
    demo.t += dt; if (demo.t >= flight!.long) { demo.t = flight!.long; play(false); return; } const f = flight!.at(demo.t), o = demo.from, k = o ? Math.min(1, (demo.t - o.t) / o.long) : 1, e = ease(k); if (k === 1) demo.from = null;
    setHour(f.hour + (1 - e) * (o?.turn ?? 0)); setProgram(byName(programs, f.program)); const { laser } = f.cue; demo.laser = laser ? { ...laser, on: true, bright: LASER.bright * f.laserLevel } : { on: false }; $('seek').value = demo.t;
    if (demo.part !== f.part) { demo.part = f.part; $('scene').textContent = [f.program, laser && `Laser: ${laser.pattern}`, ...extras.map(x => x.demoCue?.(f.cue))].filter(Boolean).join(' · '); } // it glides in from wherever the clock and the camera are
    if (demo.cam) { cam.position.set(...f.p); ctl.target.set(...f.look); let v = f.fov; if (o && k < 1) { cam.lookAt(ctl.target); cam.quaternion.slerp(o.q, 1 - e); cam.position.lerp(o.p, 1 - e); ctl.target.copy(cam.position).addScaledVector(cam.getWorldDirection(ahead), 9); v += (o.fov - v) * (1 - e); } cam.userData.fov = v; scene.lens(); cam.lookAt(ctl.target); }
  }
  ctl.addEventListener('start', () => { demo.cam = false; for (const x of extras) x.cameraTaken?.(); });

  // ---- Panels ----
  const press = (id: string, name: string) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.k === name); };
  const btns = (id: string, names: (string | [string | number, string])[], fn: (k: any, b: HTMLButtonElement) => void) => { $(id).replaceChildren(...names.map(n => { const [k, text] = Array.isArray(n) ? n : [n, n], b = document.createElement('button'); b.textContent = text; b.dataset.k = String(k); b.onclick = () => fn(k, b); return b; })); };
  const chips = (id: string, names: string[], pick: (name: string) => void) => { btns(id, names, n => { press(id, n); pick(n); }); press(id, names[0]); return (n: string) => press(id, n); };
  const tabs = [...$('tabs').querySelectorAll('button')]; let open: string | null = 'p-time';
  function tab(id: string | null) { open = id === open && !still.matches ? null : id; for (const b of tabs) { const p = b.getAttribute('aria-controls'), on = p === open; b.setAttribute('aria-expanded', on); $(p).hidden = !on; } }
  for (const b of tabs) b.onclick = () => tab(b.getAttribute('aria-controls'));
  let gliding: any; const glide = (to: number) => { if (calm) return setHour(to); clearInterval(gliding); let d = ((to - scene.hour) % 24 + 24) % 24; if (d > 12) d -= 24; const a = scene.hour, t0 = performance.now(); gliding = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 1600); setHour(a + d * ease(k)); if (k === 1) clearInterval(gliding); }, 16); };
  btns('times', [[15.8, 'Afternoon'], [sky.sundown - .12, 'Sunset'], [sky.evening(-6.4), 'Dusk'], [Math.max(22, sky.evening(-12)), 'Night'], [sky.sunup - .75, 'Dawn'], [sky.sunup + .1, 'Sunrise'], [12.6, 'Midday']], h => { play(false); glide(+h); });
  $('clouds').oninput = (e: any) => { scene.setClouds(+e.target.value); };
  $('hour').oninput = (e: any) => { play(false); clearInterval(gliding); setHour(+e.target.value); };
  btns('programs', programs.map(p => p.name), n => { if (demo.on) play(false); setProgram(byName(programs, n)); }); press('programs', programs[0].name);
  btns('views', Object.keys(views), n => { demo.cam = false; go(n); const { hour } = views[n]; if (hour !== undefined && !demo.on && scene.night < .98) glide(hour); });
  $('seek').max = flight?.long ?? 0; $('seek').oninput = (e: any) => { demo.t = +e.target.value; demo.from = null; demo.cam = !calm; };
  // spirals and poles
  const BOTH = 'both', petals = { mode: PATTERN_MODES[0], legs: PATTERN_MODES[0], t: 0, on: BOTH };
  const pressed = () => press('flowers', petals.on === 'poles' ? petals.legs : petals.on === 'spirals' || petals.mode === petals.legs ? petals.mode : '');
  const setPetals = (n: string) => { if (petals.on !== 'poles') petals.mode = n; if (petals.on !== 'spirals') petals.legs = n; pressed(); };
  btns('target', [[BOTH, words.both], ['spirals', words.spirals], ['poles', words.poles]], n => { petals.on = n; press('target', n); pressed(); }); press('target', BOTH);
  btns('flowers', PATTERN_MODES, n => { if (demo.on) play(false); setPetals(n); }); setPetals(PATTERN_MODES[0]);
  // a round sign: the logo in the middle and the edge each have their own pattern and direction
  const sign = { at: 0, t: 0, parts: SIGN_AUTO.map(p => ({ ...p })) };
  const signUi = () => { const p = sign.parts[sign.at]; press('s-part', String(sign.at)); press('s-fx', p.mode); press('s-dir', String(p.dir)); };
  btns('s-part', words.signParts.map((name, i): [number, string] => [i, name]), k => { sign.at = +k; signUi(); });
  btns('s-fx', SIGN_MODES, n => { if (demo.on) play(false); sign.parts[sign.at].mode = n; signUi(); });
  btns('s-dir', [['1', 'Clockwise'], ['-1', 'Counterclockwise']], k => { if (demo.on) play(false); sign.parts[sign.at].dir = +k; signUi(); }); signUi();
  // laser
  const LASER: LaserSettings = laserDefaults();
  const COLORS: [string, string][] = [['#30ff60', 'Green'], ['#ff2030', 'Red'], ['#2a5aff', 'Blue'], ['#ff2ad0', 'Pink'], ['#20e0d0', 'Turquoise'], ['#ffb020', 'Amber'], ['#ffffff', 'White'], ['rainbow', 'Rainbow']];
  btns('l-pattern', LASER_PATTERNS, n => { LASER.pattern = n; laserUi(); }); btns('l-color', COLORS, c => { LASER.color = c; laserUi(); });
  for (const b of $('l-color').children) { b.setAttribute('aria-label', b.textContent); b.title = b.textContent; b.textContent = ''; b.style.background = b.dataset.k === 'rainbow' ? 'conic-gradient(#f33,#fc3,#3f6,#3cf,#63f,#f3c,#f33)' : b.dataset.k; }
  for (const k of ['beams', 'spread', 'tilt', 'speed', 'bright'] as const) $('l-' + k).oninput = (e: any) => { LASER[k] = +e.target.value; laserUi(); };
  $('l-on').onchange = (e: any) => { LASER.on = e.target.checked; }; $('l-auto').onchange = (e: any) => { LASER.auto = e.target.checked; };
  function laserUi() { press('l-pattern', LASER.pattern); press('l-color', LASER.color); $('l-on').checked = LASER.on; for (const [k, f] of [['beams', (v: number) => v], ['spread', (v: number) => v + '°'], ['tilt', (v: number) => (v > 0 ? '+' : '') + v + '°'], ['speed', (v: number) => v.toFixed(1) + '×'], ['bright', (v: number) => Math.round(v * 100) + '%']] as const) { $('l-' + k).value = LASER[k]; $('o-' + k).textContent = f(LASER[k]); } $('l-beams').disabled = ['Liquid sky', 'Tunnel'].includes(LASER.pattern); }
  // setup
  btns('setup', [['s-size', 'Sizes'], ['s-show', 'Show and hide'], ['s-file', 'Files']], k => { for (const i of ['s-size', 's-show', 's-file']) $(i).hidden = i !== k; press('setup', k); }); press('setup', 's-size');
  function groups() { const g = [...new Set([...(def.crowd ? ['Crowd'] : []), ...scene.stage.meshes.map(m => m.group), ...scene.stage.fixtures.map(f => f.group)])]; $('groups').replaceChildren(...g.map(n => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = !scene.hidden.has(n); i.onchange = () => { i.checked ? scene.hidden.delete(n) : scene.hidden.add(n); scene.show(); }; l.append(i, n); return l; })); }
  function sizeInputs() { $('sizes').replaceChildren(...def.sizes.map(([k, name, , min, max, step, src]) => { const l = document.createElement('label'), s = document.createElement('span'), m = document.createElement('small'), i = document.createElement('input'); s.textContent = name; m.textContent = src; s.append(m); Object.assign(i, { type: 'number', id: 'size-' + k, min, max, step, value: sizes[k], inputMode: 'decimal' }); i.onchange = () => { const v = i.valueAsNumber; sizes[k] = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : original[k]; i.value = String(sizes[k]); rebuild(); }; l.append(s, i); return l; })); }
  $('reset').onclick = () => { sizes = { ...original }; sizeInputs(); rebuild(); };
  /** Hides the controls for things this stage does not have. */
  function fit() {
    const { fixtures, meshes, laser } = scene.stage, spirals = fixtures.some(f => f.spiral), poles = fixtures.some(f => f.role === 'pole'), hide = (id: string, gone: boolean) => { $(id).hidden = gone; };
    hide('play', !flight); hide('l-folk', !def.crowd); hide('l-proj', !meshes.some(m => m.mat === 'tent')); hide('wire', !spirals && !poles); hide('target', !spirals || !poles); hide('sign', !fixtures.some(f => f.sign)); tabs.find(b => b.getAttribute('aria-controls') === 'p-laser')!.hidden = !def.laser || !laser;
  }

  // ---- Tap a light ----
  let down: number[] | undefined;
  gl.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  gl.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = full.box(), v = new Vector3(); let best = 26, f0: Fixture | null = null;
    const scr = (p: Vector3) => { v.copy(p).project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; };
    for (const f of scene.stage.fixtures) { if (scene.hidden.has(f.group)) continue; const p = outline(f);
      for (let i = 0; i < Math.max(1, p.length - 1); i++) { const a = scr(p[i]), b = scr(p[Math.min(i + 1, p.length - 1)]); if (!a || !b) continue; const dx = b[0] - a[0], dy = b[1] - a[1], k = MathUtils.clamp(((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(a[0] + dx * k - e.clientX, a[1] + dy * k - e.clientY); if (d < best) { best = d; f0 = f; } } }
    scene.mark(f0); $('tag').hidden = !f0; if (!f0) return; const hit: Fixture = f0, b = document.createElement('b'); b.textContent = hit.label;
    $('tag').replaceChildren(b, (hit.kind === 'line' ? `${hit.spiral ? 'LED spiral, centre to rim. ' : hit.wrap ? `LED strip, ${hit.wrap} turns${hit.note ? '' : ' round the leg'}. ` : ''}${hit.len.toFixed(1)} m, ${hit.px} pixels. ` : hit.kind === 'laser' ? 'Its controls are in the Laser tab. ' : `One light, ${hit.channels} channels. `) + `Suggested address: universe ${hit.universe}, channel ${hit.address}.`);
  });

  // ---- Files ----
  const zipAll = async () => { const { zipSync, strToU8 } = await import('three/addons/libs/fflate.module.js'), files = await exportFiles(scene.stage); return zipSync(Object.fromEntries(Object.entries(files).map(([name, data]) => [name, typeof data === 'string' ? strToU8(data) : data]))); };
  const saveAs = async (filename: string, data: Blob) => { // inside Claude the page asks for a place to save; anywhere else it is an ordinary download
    const d = await (window as any).claude?.use?.('downloads'); if (d) return d.save({ filename, data });
    const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  $('save').onclick = async () => { const say = (t: string) => { $('filenote').textContent = t; }; say('Preparing the files…'); try { const data = new Blob([await zipAll() as Uint8Array<ArrayBuffer>]); await saveAs(`${def.id}-files.zip`, data); say('Saved. The files use the sizes set on this page.'); } catch (e: any) { say(e?.code === 'declined' ? 'Not saved.' : 'The files could not be saved from here.'); } };

  // ---- Run ----
  let last = 0, time = 0;
  function frame(now: number, step?: number) {
    const raw = (now - last) / 1000, dt = step ?? Math.min(.1, raw); last = now; const speed = +$('speed').value; time += dt * (demo.on ? 1 : speed); if (demo.on) demoStep(dt);
    if (fade < 1) fade = Math.min(1, fade + dt / 2);
    const pace = demo.on ? 1 : speed, own = (id: string) => demo.on ? 1 : +$(id).value * (speed > 0 ? 1 : 0), auto = PATTERN_MODES[0]; petals.t += dt * own('f-speed'); sign.t += dt * own('s-speed');
    scene.light({
      dt, time, from: programs[progA], to: programs[progB], m: ease(fade), level: +$('master').value, pace, projection: +$('proj').value, haze: +$('haze').value, people: +$('folk').value,
      patterns: { spirals: demo.on ? auto : petals.mode, poles: demo.on ? auto : petals.legs, t: petals.t, spread: demo.on ? .5 : +$('f-spread').value, sign: demo.on ? SIGN_AUTO : sign.parts, signT: sign.t },
      laser: demo.on && LASER.auto ? { ...LASER, tilt: -4, ...demo.laser, on: LASER.on && !!demo.laser.on } : LASER,
    });
    for (const x of extras) x.update?.(dt);
    if (!extras.some(x => x.camera?.(dt)) && !(demo.on && demo.cam)) ctl.update();
    for (const x of extras) x.shake?.(now);
    scene.draw(step === undefined ? raw : 0);
  }
  async function start() {
    extras.push(...joins.map(join => join({ scene, sky, $, playButton, chips, box: full.box, css: text => { document.head.append(Object.assign(document.createElement('style'), { textContent: text })); }, look: v => look(v), stopDemo: () => { if (demo.on) play(false); }, closePanel: () => { if (!still.matches) tab(null); }, calm })));
    await scene.open(sizes, pause, k => progress(.5 + .47 * k, k < .7 ? undefined : 'Switching on the lights…')); built();
    setHour(scene.hour); sizeInputs(); laserUi(); if (still.matches) document.body.classList.add('wide'); tab(null); tab('p-time'); go(first); groups(); fit(); if (calm) $('speed').value = 0;
    progress(1); await pause(); frame(0, 0); await pause(); // the first frame takes longest, so it is drawn behind the picture
    $('wait').remove(); for (const e of document.querySelectorAll<HTMLElement>('[inert]')) e.inert = false; document.body.classList.remove('loading');
    last = performance.now(); gl.setAnimationLoop(n => { if (!planning()) frame(n); });
    $('poster').className = 'gone'; setTimeout(() => $('poster').remove(), 1000);
    void scene.compile(scene.scene); // what is not in sight yet, so that it does not make the picture stutter later
  }
  // For the browser's console, and for tests
  Object.assign(window, { stage: { scene, extras, ctl, sign, signUi, frame, setPetals, PATTERN_MODES, govern: scene.govern, pixels: () => ({ leds: scene.pixels.length, room: scene.room }), sharp: () => scene.sharpness, gl, cam, LONG: flight?.long, go, tab, setHour, setProgram, byName: (n: string) => byName(programs, n), play, demo, flight, full, LASER, laserUi, zipAll, programs, stop: () => gl.setAnimationLoop(null), info: () => { gl.info.autoReset = false; gl.info.reset(); frame(performance.now(), .01); gl.info.autoReset = true; return { calls: gl.info.render.calls, tris: gl.info.render.triangles, dpr: scene.sharpness }; } } });
  await start();
}
