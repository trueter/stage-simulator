// The Live panel: somebody plays the lights with the music. The buttons only pass on what is pressed; what the lights make of it is in packages/lights, which the Unreal app shares.
import type { LivePlan, Program } from '@stage/core'
import { createEar, createLivePlay, createSpectrum, TEMPO } from '@stage/lights'
import type { Ear, Heard, Press } from '@stage/lights'
import { debugView } from './hears.ts'
import { listen, SoundProblem } from './sound.ts'
import type { Listening, SoundKind } from './sound.ts'

export interface PlayLiveOptions {
  $(id: string): any;
  plan: LivePlan; programs: Program[];
  /** The name of the program that shows now, to start from. */
  showing(): string;
  /** What the lights do, for the debug view: every zone, and the share of the light that the flash limiter takes away. */
  lights(): { zones: { name: string; light: number }[]; lost: number; flashes: number };
  /** Playing live has begun or ended. */
  changed(on: boolean): void;
}

const LEVEL = 1 // the second level: where it begins when nobody picks another
/** Keys that play while live is on. Digits are the levels, counted from 1. */
const ACCENTS = ['q', 'w', 'e', 'r']

export function playLive({ $, plan, programs, showing, lights, changed }: PlayLiveOptions) {
  const live = createLivePlay(plan, programs), seconds = (e?: Event) => (e ? e.timeStamp : performance.now()) / 1000; let on = false, told = ''
  function set(want: boolean, first?: Press) { if (want === on) return; on = want; if (on) { live.begin(showing()); if (!first || !['level', 'look', 'moment', 'drop', 'safe'].includes(first)) live.press('level', LEVEL, seconds()) } else hush(); changed(on); say() }
  /** What a button does. Every one but those for the tempo begins to play. */
  function press(what: Press, value = 1, e?: Event) { if (!['tap', 'bpm', 'times', 'auto'].includes(what)) set(true, what); live.press(what, value, seconds(e)); if (what === 'bpm' || what === 'times') ear?.expect(live.now.bpm); note(what, value); say() }

  // ---- Listening ----
  const debug = debugView($('hears')); let ear: Ear | null = null, heard: Heard | null = null, sound: Listening | null = null, asked: SoundKind | null = null, problem = '', since = 0, nothing = true, begun = 0
  function note(what: Press, value: number) {
    const words: Record<Press, string> = { level: `Level ${plan.levels[value]?.name}`, look: `Look ${live.now.program}`, moment: `${plan.moments[value]?.name}`, accent: `Accent ${plan.accents[value]?.name}`, build: value ? 'Build' : 'Build called off', drop: 'Drop', safe: value ? 'Safe light' : 'Safe light off', tap: `Tap, ${live.now.bpm.toFixed(1)} beats a minute`, bpm: `Tempo ${live.now.bpm.toFixed(1)}`, times: `Tempo ${live.now.bpm.toFixed(1)}`, auto: value ? 'Changes the look by itself' : 'Keeps the look' }
    debug.note('hand', words[what], what === 'level' ? plan.levels[value]?.name : what === 'drop' ? 'Drop' : what === 'build' && value ? 'Build' : '')
  }
  /** Ends listening. The lights go on with the beat as it was. */
  function hush() { begun++; sound?.stop(); sound = ear = heard = null; asked = null }
  async function hear(kind: SoundKind, file?: File) {
    const again = asked === kind && kind !== 'file'; hush(); problem = ''; if (again) { say(); return } // a second press ends it
    asked = kind; const mine = begun; say(); let took: ReturnType<typeof createSpectrum> | null = null
    try {
      const got = await listen({ kind, file, ended() { if (mine !== begun) return; hush(); problem = 'The sound has ended. Pick a source to go on.'; say() }, heard(samples, rate, at) {
        if (mine !== begun) return
        if (!took) { took = createSpectrum(rate); since = at; nothing = true; ear = createEar(took.pace, happened) } if (nothing && samples.some(v => v !== 0)) nothing = false
        took.feed(samples, at, look => { const h = ear!.hear(look); heard = h.heard; if (on) live.hear(h.signal, look.at) })
      } })
      if (mine !== begun) { got.stop(); return } sound = got; set(true, 'level'); live.follow(true, seconds(), 0); if (!live.now.auto) live.press('auto', 1, seconds()); debug.note('music', `Listening to ${{ computer: 'this computer', mic: 'the microphone', file: got.name, test: 'the test beat' }[kind]}`)
    } catch (e) { if (mine !== begun) return; hush(); problem = e instanceof SoundProblem ? e.message : `That did not work: ${(e as Error).message}` } say()
  }
  function happened(what: string, words: string) {
    if (what === 'kick') { debug.kick(); return } const picks = what === 'level' || what === 'build' || what === 'drop', ignored = picks && (!live.now.follows || live.now.safe), level = ear?.level ?? 0
    queueMicrotask(() => debug.note('music', `${{ level: `Level ${plan.levels[Math.min(ear?.level ?? level, plan.levels.length - 1)].name}: `, build: 'Build: ', drop: 'Drop: ', tempo: 'Tempo: ' }[what] ?? ''}${words}${ignored ? '. Not followed, a hand has picked' : ''}`, what === 'drop' ? 'Drop' : what === 'level' ? plan.levels[Math.min(ear?.level ?? 0, plan.levels.length - 1)].name : '')) // when the ear has made up its mind
  }
  /** What the person should know about the sound, in words. */
  function arrives(): [string, boolean] {
    if (problem) return [problem, true]; if (!asked) return ['The lights only follow your taps and buttons until you pick what to listen to.', false]
    if (!heard) return [asked === 'computer' ? 'Pick the whole screen, or the tab with the music, and switch on its sound.' : 'Waiting for the sound.', false]
    const long = seconds() - since; if (nothing && long > 3) return [`Only silence arrives. Is the song playing?${asked === 'computer' ? ' On a Mac the browser also needs to be allowed under Privacy & Security > Screen & System Audio Recording.' : ''}`, true]
    if (heard.silent) return [long < 2 ? 'Listening.' : 'Very quiet. Turn the music up, or go closer with the microphone.', long > 2]
    return [heard.follows ? `I hear music with ${heard.follows.toFixed(0)} beats a minute, ${Math.round(heard.sure * 100)} % sure.` : 'I hear sound and look for the beat. That takes about ten seconds.', false]
  }
  for (const b of $('v-sources').children) b.onclick = () => { if (b.dataset.from === 'file') $('v-file').click(); else void hear(b.dataset.from) }
  $('v-file').onchange = () => { const file = $('v-file').files[0]; $('v-file').value = ''; if (file) void hear('file', file) }
  $('v-follow').onchange = () => { live.follow($('v-follow').checked, seconds(), ear?.level); debug.note('hand', $('v-follow').checked ? 'The music picks the level' : 'The level stays'); say() }
  $('v-debug').onchange = () => { $('hears').hidden = !$('v-debug').checked }

  /** Buttons that count at the moment when the finger comes down, not when it lifts. */
  const quick = (b: HTMLElement, does: (e: Event) => void) => { b.addEventListener('pointerdown', e => { if (e.button === 0) does(e) }); b.addEventListener('click', e => { if (e.detail === 0) does(e) }) }
  const button = (box: string, text: string, about: string, key: string, does: (e: Event) => void) => { const b = document.createElement('button'), name = document.createElement('b'); name.textContent = text; b.title = about; b.append(name); if (key) { const k = document.createElement('kbd'); k.textContent = key.toUpperCase(); k.setAttribute('aria-hidden', 'true'); b.append(k); b.setAttribute('aria-keyshortcuts', key) } quick(b, does); $(box).append(b); return b }
  const pressed = (b: HTMLElement, is: boolean) => { b.setAttribute('aria-pressed', String(is)) }

  const levels = plan.levels.map((l, i) => { const b = button('v-levels', l.name, l.about, String(i + 1), e => press('level', i, e)); b.style.setProperty('--n', String((i + 1) / plan.levels.length)); return b })
  const build = button('v-moves', 'Build', 'The light gathers and waits for the drop. Press again to call it off', 'b', e => press('build', +!live.now.building, e)), fill = document.createElement('i'); build.prepend(fill)
  button('v-moves', 'Drop', 'Lets go: all lights at once', 'd', e => press('drop', 1, e)).className = 'drop'
  plan.accents.forEach((a, i) => button('v-accents', a.name, a.about, ACCENTS[i] ?? '', e => press('accent', i, e)))
  const moments = plan.moments.map((m, i) => button('v-moments', m.name, m.about, '', e => press('moment', i, e))), safe = button('v-moments', 'Safe light', 'Steady light to walk and work by, and nothing else', '0', e => press('safe', +!live.now.safe, e))
  $('v-on').onclick = () => set(!on)
  quick($('v-tap'), e => press('tap', 1, e)); $('v-half').onclick = () => press('times', .5); $('v-double').onclick = () => press('times', 2)
  $('v-bpm').onchange = () => { const v = $('v-bpm').valueAsNumber; if (v > 0) press('bpm', v); $('v-bpm').value = live.now.bpm.toFixed(1).replace('.0', '') }
  $('v-bpm').onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') $('v-bpm').blur() }
  $('v-auto').onchange = () => press('auto', +$('v-auto').checked)

  addEventListener('keydown', e => {
    if (!on || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.documentElement.classList.contains('planning') || (e.target as Element).matches?.('input:not([type=range],[type=checkbox]),textarea')) return
    const key = e.key.toLowerCase(), digit = key.length === 1 && key >= '0' && key <= '9' ? +key : -1, accent = ACCENTS.indexOf(key)
    if (key === 'x') { $('v-debug').checked = !$('v-debug').checked; $('v-debug').onchange() } else if (key === 't') press('tap', 1, e); else if (key === 'b') press('build', +!live.now.building, e); else if (key === 'd') press('drop', 1, e); else if (digit === 0) press('safe', +!live.now.safe, e)
    else if (digit > 0 && digit <= levels.length) press('level', digit - 1, e); else if (accent >= 0 && accent < plan.accents.length) press('accent', accent, e); else return
    e.preventDefault()
  })

  /** Writes on the panel what is on now. */
  function say() {
    const n = live.now, dots = $('v-dots').children, bar = Math.floor(n.beat); for (let i = 0; i < dots.length; i++) dots[i].className = on && i === bar ? 'on' : ''
    fill.style.transform = `scaleX(${n.build})`
    const [words, bad] = arrives(), p = $('v-hears'); if (p.textContent !== words) p.textContent = words; p.className = bad ? 'bad' : ''; $('v-meter').firstChild.style.transform = `scaleX(${heard ? Math.max(0, Math.min(1, 1 + Math.log10(heard.rms + 1e-6) / 3)) : 0})`
    const now = JSON.stringify([asked, n.follows, on, n.level, n.look, n.moment, n.building, n.safe, n.auto, n.bpm, n.known, n.taps]); if (now === told) return; told = now
    pressed($('v-on'), on); $('v-on').textContent = on ? 'Stop playing live' : 'Play live'; levels.forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.level)); pressed(build, on && n.building); moments.forEach((b, i) => pressed(b, on && !n.safe && n.moment === i)); pressed(safe, on && n.safe); $('v-auto').checked = n.auto; $('v-follow').checked = n.follows; for (const b of $('v-sources').children) pressed(b, b.dataset.from === asked)
    const looks = $('v-looks'), names = plan.levels[n.level].looks; if (looks.dataset.of !== String(n.level)) { looks.dataset.of = String(n.level); looks.replaceChildren(...names.map((name, i) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => press('look', i); return b })) }
    ;[...looks.children].forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.look)); if (document.activeElement !== $('v-bpm')) $('v-bpm').value = n.bpm.toFixed(1).replace('.0', '')
    $('v-hint').textContent = n.taps > 0 && n.taps < 3 ? `Go on tapping: ${3 - n.taps} more.` : n.known ? 'One tap sets where the bar begins. Three or more set the speed.' : `Tap along with the music, or type its speed. Until then it runs at ${TEMPO.opens}.`
  }
  for (let i = 0; i < TEMPO.bar; i++) $('v-dots').append(document.createElement('i')); say()
  /** Draws the debug view, if it is open. */
  function show(now: number) { if (!$('hears').hidden) debug.draw(now, { ...lights(), live: live.now, on, heard, levels: plan.levels.map(l => l.name) }) }
  return { live, set, press, hear, get heard() { return heard }, get on() { return on }, step(now: number) { if (on) { live.step(now); say() } show(now) } }
}
export type PlayLive = ReturnType<typeof playLive>
