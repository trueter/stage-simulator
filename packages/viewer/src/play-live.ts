// The Live panel: somebody plays the lights with the music. The buttons only pass on what is pressed; what the lights make of it is in packages/lights, which the Unreal app shares.
import type { LivePlan, Program } from '@stage/core'
import { createListener, createLivePlay, TEMPO } from '@stage/lights'
import type { LaserNow, Press } from '@stage/lights'
import { debugView, webColour } from './hears.ts'
import type { Chapter } from './hears.ts'
import { hearLink } from './link.ts'
import { askRekordbox } from './rekordbox.ts'
import { listen, SoundProblem } from './sound.ts'
import type { Listening, SoundKind } from './sound.ts'

export interface PlayLiveOptions {
  $(id: string): any;
  plan: LivePlan; programs: Program[];
  /** The name of the program that shows now, to start from. */
  showing(): string;
  /** What the lights do, for the debug view: every zone, and the share of the light that the flash limiter takes away. */
  lights(): { zones: { name: string; light: number }[]; lost: number; flashes: number; /** What the show does with the laser, or null while it is dark or not the show's. */ laser: LaserNow | null };
  /** Playing live has begun or ended. */
  changed(on: boolean): void;
}

const LEVEL = 1 // the second level: where it begins when nobody picks another
/** Keys that play while live is on. Digits are the levels, counted from 1. */
const ACCENTS = ['q', 'w', 'e', 'r']

export function playLive({ $, plan, programs, showing, lights, changed }: PlayLiveOptions) {
  const live = createLivePlay(plan, programs), seconds = (e?: Event) => (e ? e.timeStamp : performance.now()) / 1000; const story: Chapter[] = []; let on = false, told = ''
  function set(want: boolean, first?: Press) { if (want === on) return; on = want; if (on) { live.begin(showing()); if (!first || !['level', 'look', 'moment', 'drop', 'safe'].includes(first)) live.press('level', LEVEL, seconds()) } else { hush(); joinLink(false) } story.length = 0; changed(on); say() }
  /** What a button does. Every one but those for the tempo begins to play. */
  function press(what: Press, value = 1, e?: Event) { if (!['tap', 'bpm', 'times', 'auto', 'follow'].includes(what)) set(true, what); listener.press(what, value, seconds(e)); say() }

  // ---- Listening ----
  const debug = debugView($('hears')), listener = createListener(plan, live, n => debug.note(n), between => debug.hit(between)); let sound: Listening | null = null, asked: SoundKind | null = null, problem = '', begun = 0
  /** Ends listening. */
  function hush() { begun++; sound?.stop(); sound = asked = null; listener.end(); $('v-song').hidden = true }
  /** The whole song with its chapters, to jump to one: two bars before it, so that one sees how it comes. */
  function chapters() {
    const all = listener.planned, long = all[all.length - 1].until; $('v-song').hidden = false
    $('v-song').replaceChildren(...all.map(c => {
      const b = document.createElement('button'), m = plan.moods[0], name = listener.called(c); b.style.flexGrow = String((c.until - c.at) / long); b.style.setProperty('--c', webColour((c.chapter === 'Rest' || c.chapter === 'Break' ? m.rest : c.chapter === 'Peak' ? m.peak : m.play)[0])); b.dataset.at = String(c.at); b.dataset.until = String(c.until)
      b.textContent = name; b.title = `${name}, ${Math.floor(c.at / 60)}:${String(Math.floor(c.at % 60)).padStart(2, '0')}. Goes there, two bars earlier`; b.onclick = () => sound?.seek(c.at < 1 ? 0 : c.at - 480 / live.now.bpm); return b
    }))
  }
  // ---- Ableton Link: only the tempo and the beat, beside any sound ----
  let link: ReturnType<typeof hearLink> | null = null, linkProblem = ''
  function joinLink(want: boolean) {
    if (want === !!link) return; link?.stop(); link = null; linkProblem = ''; listener.takeLink(want, seconds())
    if (want) { link = hearLink({ says(n, at) { linkProblem = n.problem; listener.link(n, at) }, lost(why) { joinLink(false); linkProblem = why; say() } }); set(true) } say()
  }
  async function hear(kind: SoundKind, file?: File) {
    const again = asked === kind && kind !== 'file'; hush(); problem = ''; if (again) { say(); return } // a second press ends it
    asked = kind; const mine = begun; say(); const asks = file ? askRekordbox(file.name) : null
    try {
      const got = await listen({ kind, file, ended() { if (mine !== begun) return; hush(); problem = 'The sound has ended. Pick a source to go on.'; say() }, heard(samples, rate, at) { if (mine === begun) listener.feed(samples, rate, at) } })
      if (mine !== begun) { got.stop(); return } sound = got; set(true, 'level'); listener.begin({ computer: 'this computer', mic: 'the microphone', file: got.name, test: 'the test beat' }[kind], seconds(), kind === 'mic')
      const song = await asks; if (song && mine === begun && listener.know(song, 'rekordbox')) chapters()
    } catch (e) { if (mine !== begun) return; hush(); problem = e instanceof SoundProblem ? e.message : `That did not work: ${(e as Error).message}` } say()
  }
  /** What the person should know about the sound, in words. */
  function arrives(): [string, boolean] {
    if (problem) return [problem, true]; if (!asked) return ['The lights only follow your taps and buttons until you pick what to listen to.', false]
    if (!sound) return [asked === 'computer' ? 'Pick the whole screen, or the tab with the music, and switch on its sound.' : 'Waiting for the sound.', false]
    return listener.says(seconds(), asked === 'computer' ? 'On a Mac the browser also needs to be allowed under Privacy & Security > Screen & System Audio Recording.' : '')
  }
  for (const b of $('v-sources').children) b.onclick = () => { if (b.dataset.from === 'file') $('v-file').click(); else void hear(b.dataset.from) }
  $('v-file').onchange = () => { const file = $('v-file').files[0]; $('v-file').value = ''; if (file) void hear('file', file) }
  $('v-link').onclick = () => joinLink(!link)
  $('v-follow').onchange = () => press('follow', +$('v-follow').checked)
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
  const moods = plan.moods.map((m, i) => { const b = document.createElement('button'), dot = document.createElement('i'); dot.className = 'mood'; dot.style.background = `linear-gradient(90deg,${[m.rest[0], m.play[0], m.play[1], m.peak[0]].map((c, n) => `${webColour(c)} ${n * 25}% ${n * 25 + 25}%`).join(',')})`; b.title = m.about; b.append(dot, m.name); b.onclick = () => press('mood', i); $('v-moods').append(b); return b })
  $('v-on').onclick = () => set(!on)
  quick($('v-tap'), e => press('tap', 1, e)); $('v-half').onclick = () => press('times', .5); $('v-double').onclick = () => press('times', 2)
  $('v-bpm').onchange = () => { const v = $('v-bpm').valueAsNumber; if (v > 0) press('bpm', v); $('v-bpm').value = live.now.bpm.toFixed(1).replace('.0', '') }
  $('v-bpm').onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); $('v-bpm').blur() } } // leaving the field takes the number. Enter would do so a second time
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
    const { heard } = listener, [words, bad] = arrives(), p = $('v-hears'); if (p.textContent !== words) p.textContent = words; p.className = bad ? 'bad' : ''; $('v-meter').firstChild.style.transform = `scaleX(${heard ? Math.max(0, Math.min(1, 1 + Math.log10(heard.rms + 1e-6) / 3)) : 0})`
    const about = linkProblem || listener.linkSays(seconds()); if ($('v-link-is').textContent !== about) $('v-link-is').textContent = about; $('v-link-is').className = linkProblem ? 'bad' : ''
    const now = JSON.stringify([!!link, listener.linked, asked, n.follows, on, n.level, n.look, n.moment, n.mood, n.building, n.safe, n.auto, n.bpm, n.known, n.taps]); if (now === told) return; told = now
    pressed($('v-on'), on); pressed($('v-link'), !!link); $('v-on').textContent = on ? 'Stop playing live' : 'Play live'; levels.forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.level)); pressed(build, on && n.building); moments.forEach((b, i) => pressed(b, on && !n.safe && n.moment === i)); moods.forEach((b, i) => pressed(b, on && !n.safe && n.mood === i)); pressed(safe, on && n.safe); $('v-auto').checked = n.auto; $('v-follow').checked = n.follows; for (const b of $('v-sources').children) pressed(b, b.dataset.from === asked)
    const looks = $('v-looks'), names = plan.levels[n.level].looks; if (looks.dataset.of !== String(n.level)) { looks.dataset.of = String(n.level); looks.replaceChildren(...names.map(({ name }, i) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => press('look', i); return b })) }
    ;[...looks.children].forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.look)); if (document.activeElement !== $('v-bpm')) $('v-bpm').value = n.bpm.toFixed(1).replace('.0', '')
    $('v-hint').textContent = listener.linked ? 'Ableton Link sets the tempo. One tap says where the bar begins.' : n.taps > 0 && n.taps < 3 ? `Go on tapping: ${3 - n.taps} more.` : n.known ? 'One tap sets where the bar begins. Three or more set the speed.' : `Tap along with the music, or type its speed. Until then it runs at ${TEMPO.opens}.`
  }
  for (let i = 0; i < TEMPO.bar; i++) $('v-dots').append(document.createElement('i')); say()
  /** Which chapters came one after the other, for the debug view. */
  function remember(now: number) {
    const n = live.now, name = n.safe ? 'Safe light' : n.moment >= 0 ? plan.moments[n.moment].name : plan.levels[n.level].name, last = story.at(-1); if (last && last.name === name && last.mood === n.mood) { last.colours = n.colours.map(webColour); last.build ||= n.building; return }
    story.push({ at: now, name, mood: n.mood, colours: n.colours.map(webColour), build: false }); if (story.length > 60) story.shift()
  }
  /** Draws the debug view, if it is open. */
  function show(now: number) { if (!$('hears').hidden) debug.draw(now, { ...lights(), live: live.now, on, linked: listener.linked, known: listener.planned.length > 0, heard: listener.heard, story, next: listener.next, mood: plan.moods[live.now.mood].name }) }
  return { live, set, press, hear, get heard() { return listener.heard }, get on() { return on }, step(now: number) { if (on) { const at = sound?.position ?? null; if (at !== null) { listener.play(at, now); for (const b of $('v-song').children) b.style.setProperty('--p', String(Math.max(0, Math.min(1, (at - b.dataset.at) / (b.dataset.until - b.dataset.at))))) } live.step(now); remember(now); say() } show(now) } }
}
export type PlayLive = ReturnType<typeof playLive>
