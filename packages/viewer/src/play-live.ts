// Live and Autopilot: somebody plays the lights with the music. The buttons only pass on what is pressed; what the lights make of it is in packages/lights, which the Unreal app shares.
import type { LivePlan, Program, Theme } from '@stage/core'
import { createListener, createLivePlay, TEMPO } from '@stage/lights'
import type { LaserNow, Press } from '@stage/lights'
import { debugView, webColour } from './hears.ts'
import type { Chapter } from './hears.ts'
import { icon } from './icons.ts'
import type { Icon } from './icons.ts'
import { ACCENTS } from './keys.ts'
import { hold } from './hold.ts'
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
  /** Something here needs the lights: a button of Live, or a source of music. */
  wants(who: 'live' | 'auto'): void;
  /** Another source of music, or none. */
  changed(): void;
}

const LEVEL = 1 // the second level: where it begins when nobody picks another
/** The sign for Shift on a key. The keys themselves are in keys.ts and viewer.ts. */
const SHIFT = '⇧', ACCENT_ICONS: Record<string, Icon> = { Pulse: 'pulse', Star: 'star', Sign: 'sign', Flowers: 'flower' }

export function playLive({ $, plan, programs, showing, lights, wants, changed }: PlayLiveOptions) {
  const live = createLivePlay(plan, programs), seconds = (e?: Event) => (e ? e.timeStamp : performance.now()) / 1000; const story: Chapter[] = []; let on = false, role: 'live' | 'auto' | null = null, told = '', source = ''
  /** live: a hand plays, and no sound leads. auto: the music picks level, build and drop, and a level that a hand presses holds until the music comes to its next part. null: something else runs the lights. */
  function set(want: 'live' | 'auto' | null) {
    if (want === role) return; role = want; dark.release(); if (want !== 'auto') { hush(); joinLink(false) }
    if (!want) on = false; else { if (!on) { on = true; story.length = 0; live.begin(showing()); live.press('level', LEVEL, seconds()) } live.press('auto', +(want === 'auto'), seconds()); live.follow(want === 'auto', seconds()) } say()
  }
  /** What a button does. Every one but those for the tempo needs the lights. */
  function press(what: Press, value = 1, e?: Event) { if (!on && !['tap', 'bpm', 'times', 'auto', 'follow'].includes(what)) wants('live'); listener.press(what, value, seconds(e)); say() }

  // ---- Listening ----
  const debug = debugView($('hears')), listener = createListener(plan, live, n => debug.note(n), between => debug.hit(between)); let sound: Listening | null = null, asked: SoundKind | null = null, problem = '', begun = 0
  /** Ends listening. */
  function hush() { begun++; sound?.stop(); sound = asked = null; source = ''; listener.end(); $('v-song').hidden = true; changed() }
  /** The whole song with its chapters, to jump to one: two bars before it, so that one sees how it comes. */
  function chapters() {
    const all = listener.planned, long = all[all.length - 1].until; $('v-song').hidden = false
    $('v-song').replaceChildren(...all.map(c => {
      const b = document.createElement('button'), m = live.moods[0], name = listener.called(c); b.style.flexGrow = String((c.until - c.at) / long); b.style.setProperty('--c', webColour((c.chapter === 'Rest' || c.chapter === 'Break' ? m.rest : c.chapter === 'Peak' ? m.peak : m.play)[0])); b.dataset.at = String(c.at); b.dataset.until = String(c.until)
      b.textContent = name; b.title = `${name}, ${Math.floor(c.at / 60)}:${String(Math.floor(c.at % 60)).padStart(2, '0')}. Goes there, two bars earlier`; b.onclick = () => sound?.seek(c.at < 1 ? 0 : c.at - 480 / live.now.bpm); return b
    }))
  }
  // ---- Ableton Link: only the tempo and the beat, beside any sound ----
  let link: ReturnType<typeof hearLink> | null = null, linkProblem = ''
  function joinLink(want: boolean) {
    if (want === !!link) return; link?.stop(); link = null; linkProblem = ''; listener.takeLink(want, seconds())
    if (want) { link = hearLink({ says(n, at) { linkProblem = n.problem; listener.link(n, at) }, lost(why) { joinLink(false); linkProblem = why; say() } }); wants('auto') } say()
  }
  async function hear(kind: SoundKind, file?: File) {
    const again = asked === kind && kind !== 'file'; hush(); problem = ''; if (again) { say(); return } wants('auto') // a second press ends it
    asked = kind; const mine = begun; say(); const asks = file ? askRekordbox(file.name) : null
    try {
      const got = await listen({ kind, file, ended() { if (mine !== begun) return; hush(); problem = 'The sound has ended. Pick a source to go on.'; say() }, heard(samples, rate, at) { if (mine === begun) listener.feed(samples, rate, at) } })
      if (mine !== begun) { got.stop(); return } sound = got; source = { computer: 'this computer', mic: 'the microphone', file: got.name, test: 'the test beat' }[kind]; changed(); listener.begin(source, seconds(), kind === 'mic')
      const song = await asks; if (song && mine === begun && listener.know(song, 'rekordbox')) chapters()
    } catch (e) { if (mine !== begun) return; hush(); problem = e instanceof SoundProblem ? e.message : `That did not work: ${(e as Error).message}` } say()
  }
  /** What the person should know about the sound, in words. */
  function arrives(): [string, boolean] {
    if (problem) return [problem, true]; if (!asked) return ['The lights keep their level and their beat until you pick what to listen to.', false]
    if (!sound) return [asked === 'computer' ? 'Pick the whole screen, or the tab with the music, and switch on its sound.' : 'Waiting for the sound.', false]
    return listener.says(seconds(), asked === 'computer' ? 'On a Mac the browser also needs to be allowed under Privacy & Security > Screen & System Audio Recording.' : '')
  }
  for (const b of $('v-sources').children) b.onclick = () => { if (b.dataset.from === 'file') $('v-file').click(); else void hear(b.dataset.from) }
  $('v-file').onchange = () => { const file = $('v-file').files[0]; $('v-file').value = ''; if (file) void hear('file', file) }
  $('v-link').onchange = () => joinLink($('v-link').checked)
  $('v-debug').onchange = () => { $('hears').hidden = !$('v-debug').checked; debug.clear() }

  /** Buttons that count at the moment when the finger comes down, not when it lifts. */
  const quick = (b: HTMLElement, does: (e: Event) => void) => { b.addEventListener('pointerdown', e => { if (e.button === 0) does(e) }); b.addEventListener('click', e => { if (e.detail === 0) does(e) }) }
  const named = (b: HTMLElement, text: string, about: string, key: string) => { const name = document.createElement('span'); name.textContent = text; b.title = about + (key && ` (${key.replace(SHIFT, 'Shift ').toUpperCase().replace('SHIFT', 'Shift')})`); b.append(name); if (key) b.setAttribute('aria-keyshortcuts', key.replace(SHIFT, 'Shift+')) }
  /** One of a few choices. */
  const choice = (box: string, text: string, about: string, key: string, does: (e: Event) => void) => { const b = document.createElement('button'); named(b, text, about, key); quick(b, does); $(box).append(b); return b }
  /** Does something once. */
  const act = (box: string, of: Icon, text: string, about: string, key: string, does: (e: Event) => void) => { const b = document.createElement('button'); b.className = 'act'; b.innerHTML = icon(of); named(b, text, about, key); quick(b, does); $(box).append(b); return b }
  const pressed = (b: HTMLElement, is: boolean) => { b.setAttribute('aria-pressed', String(is)) }

  const levels = plan.levels.map((l, i) => choice('v-levels', l.name, l.about, SHIFT + (i + 1), e => press('level', i, e)))
  const build = act('v-moves', 'build', 'Build', 'The light gathers and waits for the drop. Press again to call it off', 'u', e => press('build', +!live.now.building, e)), fill = document.createElement('i'); build.prepend(fill)
  act('v-moves', 'drop', 'Drop', 'Lets go: all lights at once', 'i', e => press('drop', 1, e))
  plan.accents.forEach((a, i) => { for (const box of ['v-ones', 'v-accents']) act(box, ACCENT_ICONS[a.name] ?? 'star', a.name, a.about, ACCENTS[i] ? SHIFT + ACCENTS[i] : '', e => press('accent', i, e)) }) // in Live beside the blackout, in Autopilot with build and drop
  const moments = plan.moments.map((m, i) => choice('v-moments', m.name, m.about, '', e => press('moment', i, e))), safe = act('v-hands', 'safe', 'Safe light', 'Steady light to walk and work by, and nothing else', SHIFT + '0', e => press('safe', +!live.now.safe, e))
  const dark = hold($('v-dark'), (on, e) => press('blackout', +on, e))
  const moods = plan.moods.map((m, i) => { const b = document.createElement('button'), dots = document.createElement('i'); dots.className = 'mood'; b.append(m.name, dots); b.onclick = () => press('mood', i); $('v-moods').append(b); return b })
  /** The buttons show the colours that they give, which are other ones with another theme. */
  const colourMoods = () => { live.moods.forEach((m, i) => { moods[i].title = m.about; (moods[i].lastChild as HTMLElement).style.background = `linear-gradient(90deg,${[m.rest[0], m.play[0], m.play[1], m.peak[0]].map((c, n) => `${webColour(c)} ${n * 25}% ${n * 25 + 25}%`).join(',')})` }) }; colourMoods()
  quick($('v-tap'), e => press('tap', 1, e)); $('v-half').onclick = () => press('times', .5); $('v-double').onclick = () => press('times', 2)
  $('v-bpm').onchange = () => { const v = $('v-bpm').valueAsNumber; if (v > 0) press('bpm', v); $('v-bpm').value = live.now.bpm.toFixed(1).replace('.0', '') }
  $('v-bpm').onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); $('v-bpm').blur() } } // leaving the field takes the number. Enter would do so a second time
  $('v-look').onchange = () => press('look', +$('v-look').value)

  const dots = [...document.querySelectorAll('.dots')]
  /** Writes on the panel what is on now. */
  function say() {
    const n = live.now, bar = Math.floor(n.beat); for (const row of dots) for (let i = 0; i < row.children.length; i++) row.children[i].className = on && i === bar ? 'on' : ''
    fill.style.transform = `scaleX(${n.build})`
    const { heard } = listener, [words, bad] = arrives(), p = $('v-hears'); if (p.textContent !== words) p.textContent = words; p.className = bad ? 'bad' : ''; $('v-meter').firstChild.style.transform = `scaleX(${heard ? Math.max(0, Math.min(1, 1 + Math.log10(heard.rms + 1e-6) / 3)) : 0})`
    const about = linkProblem || listener.linkSays(seconds()); if ($('v-link-is').textContent !== about) $('v-link-is').textContent = about; $('v-link-is').className = linkProblem ? 'bad' : ''
    const bars = Math.floor(n.since / TEMPO.bar), long = `for ${bars} bar${bars === 1 ? '' : 's'}${n.building ? ', building up' : ''}`; if ($('v-for').textContent !== long) $('v-for').textContent = long
    const now = JSON.stringify([!!link, listener.linked, asked, n.follows, on, n.level, n.look, n.moment, n.mood, n.building, n.safe, n.dark, n.auto, n.bpm, n.known, n.taps]); if (now === told) return; told = now
    $('v-link').checked = !!link; $('v-now').firstChild.textContent = n.safe ? 'Safe light' : n.moment >= 0 ? plan.moments[n.moment].name : plan.levels[n.level].name; levels.forEach((b, i) => pressed(b, on && !n.safe && n.moment < 0 && i === n.level)); pressed(build, on && n.building); moments.forEach((b, i) => pressed(b, on && !n.safe && n.moment === i)); moods.forEach((b, i) => pressed(b, on && !n.safe && n.mood === i)); pressed(safe, on && n.safe); pressed($('v-dark'), on && n.dark); for (const b of $('v-sources').children) pressed(b, b.dataset.from === asked)
    const looks = $('v-look'); if (looks.dataset.of !== String(n.level)) { looks.dataset.of = String(n.level); looks.replaceChildren(...plan.levels[n.level].looks.map(({ name }, i) => new Option(name, String(i)))) }
    looks.value = n.moment < 0 && !n.safe ? String(n.look) : ''; if (document.activeElement !== $('v-bpm')) $('v-bpm').value = n.bpm.toFixed(1).replace('.0', '')
    $('v-bpm-is').textContent = `${n.bpm.toFixed(1).replace('.0', '')} a minute`; $('v-hint').textContent = n.taps > 0 && n.taps < 3 ? `Go on tapping: ${3 - n.taps} more.` : n.known ? 'One tap sets where the bar begins. Three or more set the speed.' : `Tap along with the music, or type its speed. Until then it runs at ${TEMPO.opens}.`
  }
  for (const row of dots) for (let i = 0; i < TEMPO.bar; i++) row.append(document.createElement('i')); say()
  /** Which chapters came one after the other, for the debug view. */
  function remember(now: number) {
    const n = live.now, name = n.safe ? 'Safe light' : n.moment >= 0 ? plan.moments[n.moment].name : plan.levels[n.level].name, look = n.safe || n.moment >= 0 ? -1 : n.look, last = story.at(-1); if (last && last.name === name && last.look === look && last.mood === n.mood && n.since >= last.beats) { last.beats = n.since; last.colours = n.colours.map(webColour); last.build ||= n.building; return }
    story.push({ at: now, name, look, mood: n.mood, beats: n.since, colours: n.colours.map(webColour), build: false }); if (story.length > 60) story.shift()
  }
  /** Draws the debug view, if it is open. */
  function show(now: number) { if (!$('hears').hidden) debug.draw(now, { ...lights(), live: live.now, on, linked: listener.linked, known: listener.planned.length > 0, heard: listener.heard, story, next: listener.next, mood: plan.moods[live.now.mood].name }) }
  /** The stage wears another theme. */
  function wear(theme: Theme | undefined) { live.wear(theme); colourMoods(); if (listener.planned.length) chapters() }
  return { live, set, press, hear, wear, toggleDebug() { $('v-debug').checked = !$('v-debug').checked; $('v-debug').onchange() }, get heard() { return listener.heard }, get on() { return on },
    /** Where the music comes from, in words, or nothing. */
    get source() { return source || (listener.linked ? 'the beat from Ableton Link' : '') },
    /** raw: seconds since the last frame. sharp: pixels of the screen for each point. */
    step(now: number, raw: number, sharp: number) { if (raw < 1) debug.frame(now, raw, sharp); if (on) { const at = sound?.position ?? null; if (at !== null) { listener.play(at, now); for (const b of $('v-song').children) b.style.setProperty('--p', String(Math.max(0, Math.min(1, (at - b.dataset.at) / (b.dataset.until - b.dataset.at))))) } live.step(now); remember(now); say() } show(now) } }
}
export type PlayLive = ReturnType<typeof playLive>
