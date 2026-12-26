// The Live panel: somebody plays the lights with the music. The buttons only pass on what is pressed; what the lights make of it is in packages/lights, which the Unreal app shares.
import type { LivePlan, Program } from '@stage/core'
import { createLivePlay, TEMPO } from '@stage/lights'
import type { Press } from '@stage/lights'

export interface PlayLiveOptions {
  $(id: string): any;
  plan: LivePlan; programs: Program[];
  /** The name of the program that shows now, to start from. */
  showing(): string;
  /** Playing live has begun or ended. */
  changed(on: boolean): void;
}

const LEVEL = 1 // the second level: where it begins when nobody picks another
/** Keys that play while live is on. Digits are the levels, counted from 1. */
const ACCENTS = ['q', 'w', 'e', 'r']

export function playLive({ $, plan, programs, showing, changed }: PlayLiveOptions) {
  const live = createLivePlay(plan, programs), seconds = (e?: Event) => (e ? e.timeStamp : performance.now()) / 1000; let on = false, told = ''
  function set(want: boolean, first?: Press) { if (want === on) return; on = want; if (on) { live.begin(showing()); if (!first || !['level', 'look', 'moment', 'drop', 'safe'].includes(first)) live.press('level', LEVEL, seconds()) } changed(on); say() }
  /** What a button does. Every one but those for the tempo begins to play. */
  function press(what: Press, value = 1, e?: Event) { if (!['tap', 'bpm', 'times', 'auto'].includes(what)) set(true, what); live.press(what, value, seconds(e)); say() }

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
    if (key === 't') press('tap', 1, e); else if (key === 'b') press('build', +!live.now.building, e); else if (key === 'd') press('drop', 1, e); else if (digit === 0) press('safe', +!live.now.safe, e)
    else if (digit > 0 && digit <= levels.length) press('level', digit - 1, e); else if (accent >= 0 && accent < plan.accents.length) press('accent', accent, e); else return
    e.preventDefault()
  })

  /** Writes on the panel what is on now. */
  function say() {
    const n = live.now, dots = $('v-dots').children, bar = Math.floor(n.beat); for (let i = 0; i < dots.length; i++) dots[i].className = on && i === bar ? 'on' : ''
    fill.style.transform = `scaleX(${n.build})`
    const now = JSON.stringify([on, n.level, n.look, n.moment, n.building, n.safe, n.auto, n.bpm, n.known, n.taps]); if (now === told) return; told = now
    pressed($('v-on'), on); $('v-on').textContent = on ? 'Stop playing live' : 'Play live'; levels.forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.level)); pressed(build, on && n.building); moments.forEach((b, i) => pressed(b, on && !n.safe && n.moment === i)); pressed(safe, on && n.safe); $('v-auto').checked = n.auto
    const looks = $('v-looks'), names = plan.levels[n.level].looks; if (looks.dataset.of !== String(n.level)) { looks.dataset.of = String(n.level); looks.replaceChildren(...names.map((name, i) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => press('look', i); return b })) }
    ;[...looks.children].forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.look)); if (document.activeElement !== $('v-bpm')) $('v-bpm').value = n.bpm.toFixed(1).replace('.0', '')
    $('v-hint').textContent = n.taps > 0 && n.taps < 3 ? `Go on tapping: ${3 - n.taps} more.` : n.known ? 'One tap sets where the bar begins. Three or more set the speed.' : `Tap along with the music, or type its speed. Until then it runs at ${TEMPO.opens}.`
  }
  for (let i = 0; i < TEMPO.bar; i++) $('v-dots').append(document.createElement('i')); say()
  return { live, set, press, get on() { return on }, step(now: number) { if (!on) return; live.step(now); say() } }
}
export type PlayLive = ReturnType<typeof playLive>
