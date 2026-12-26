// Between the sound and playing live: takes the sound in, lets the lights follow what the ear hears, and writes down what happened and why, for the debug view. The page and the Unreal app share it, they only bring the sound and draw what is known.
import type { LivePlan } from '@stage/core'
import { createChapters, signalOf } from './chapters.ts'
import type { Chapters } from './chapters.ts'
import { createEar, SURE } from './ear.ts'
import type { Ear, Heard, HeardWhat } from './ear.ts'
import type { createLivePlay, Press, Signal } from './live-play.ts'
import { createSpectrum } from './spectrum.ts'
import { TEMPO } from './tempo.ts'

/** Samples up to this are nothing at all: Windows puts tiny numbers in place of zeros. A real one is at least 3e-5, the smallest step of 16 bits. */
const NOTHING = 1e-6

/** Something happened. sign: a short word that marks it in the curves, or nothing. */
export interface Note { who: 'music' | 'hand'; what: string; sign: string }

/** What music programs agree on over Ableton Link. programs: how many there are. beat: beats since a bar began, or null while only the tempo is known. */
export interface LinkSays { programs: number; bpm: number; beat: number | null }

/** note(): something for the list. kick(): the bass drum, which comes too often for the list. */
export function createListener(plan: LivePlan, live: ReturnType<typeof createLivePlay>, note: (n: Note) => void, kick: () => void) {
  let ear: Ear | null = null, chapters: Chapters = createChapters(), building = false, spectrum: ReturnType<typeof createSpectrum> | null = null, rateNow = 0, heard: Heard | null = null, on = false, mic = false, since = 0, nothing = true, happened: [HeardWhat, string][] = []
  /** What the stage calls a chapter. */
  const nameOf = (s: Signal) => s.moment === undefined ? plan.levels[Math.min(s.level ?? 0, plan.levels.length - 1)].name : plan.moments[s.moment].name
  /** The level, build and drop of the ear are only its first thoughts: the chapters say what comes of them. */
  function tell(what: HeardWhat, words: string) { if (what === 'kick') kick(); else if (what === 'tempo' || what === 'quiet' || what === 'music') note({ who: 'music', what: `${what === 'tempo' ? 'Tempo: ' : ''}${words}`, sign: '' }) }
  const own = (words: string) => `${words}${!live.now.follows || live.now.safe ? '. Not followed, a hand has picked' : ''}`
  let wants = false, link: LinkSays | null = null, linkAt = 0, wantedAt = 0, noted = 0, notedAt = -Infinity, bar = 0 /* beats that somebody has moved the beginning of the bar by */
  /** Where the bar of Link is at this second, as far as Link knows. */
  const linkBeat = (at: number) => link && link.beat !== null ? link.beat + (at - linkAt) * link.bpm / 60 : null
  const tempoOf = (bpm: number) => bpm.toFixed(1).replace('.0', ''), many = (n: number) => `${n} program${n === 1 ? '' : 's'}`
  return {
    /** Sound will come from here now. The music picks the level from now on, and the look changes by itself. name: where the sound comes from, in words. microphone: whether it can be moved closer. */
    begin(name: string, at: number, microphone = false) { on = true; mic = microphone; ear = spectrum = heard = null; chapters = createChapters(); building = false; live.follow(true, at, signalOf('Rest')); if (!live.now.auto) live.press('auto', 1, at); note({ who: 'music', what: `Listening to ${name}`, sign: '' }) },
    /** No sound comes any more. The lights go on with the beat as it was. */
    end() { on = false; ear = spectrum = heard = null },
    /** The next samples, one channel. rate: samples a second. at: the second at which the last one was heard, by the clock of live.step(). */
    feed(samples: ArrayLike<number>, rate: number, at: number) {
      if (!on) return; if (!spectrum || rate !== rateNow) { spectrum = createSpectrum(rate); rateNow = rate; since = at; nothing = true; ear = createEar(spectrum.pace, (what, words) => { happened.push([what, words]) }) }
      for (let i = 0; nothing && i < samples.length; i++) if (Math.abs(samples[i]) > NOTHING) nothing = false
      spectrum.feed(samples, at, look => {
        const h = ear!.hear(look), { bpm, beat, phase, sound, drop } = h.signal, all = happened; happened = []; heard = h.heard; for (const [what, words] of all) tell(what, words)
        live.hear(link ? { sound } : { bpm, beat, phase, sound }, look.at) // Link knows the beat, the ear only guesses it
        const next = chapters.hear(heard, !!drop, live.now.bpm); if (next) { const s = signalOf(next.chapter), name = nameOf(s); building = false; note({ who: 'music', what: own(`${name}: ${next.why}`), sign: next.drop ? 'Drop' : name }); live.hear(next.drop ? { drop: true } : { ...s, build: false }, look.at) }
        const builds = heard.building && chapters.now === 'Break'; if (builds !== building) { building = builds; note({ who: 'music', what: own(builds ? 'Build: the rest rises without the bass' : 'Build called off: it falls again'), sign: builds ? 'Build' : '' }); live.hear({ build: builds }, look.at) }
      })
    },
    /** Whether the tempo and the beat should come from Ableton Link, as soon as a program there has them. */
    takeLink(on: boolean, at: number) { if (on === wants) return; wants = on; wantedAt = at; link = null; noted = bar = 0; notedAt = -Infinity },
    /** What Link says at second `at`. Tell it now and then, also when nothing is new. */
    link(says: LinkSays, at: number) {
      if (!wants) return; if (!(says.programs > 0 && says.bpm > 0)) { if (link) { link = null; wantedAt = at; noted = 0; note({ who: 'music', what: 'Link is gone. The beat goes on as it was', sign: '' }) } return }
      const first = !link; link = says; linkAt = at; live.hear(says.beat === null ? { bpm: says.bpm } : { bpm: says.bpm, beat: says.beat + bar }, at)
      if (first || (Math.abs(says.bpm - noted) > .05 && at - notedAt >= 1)) { noted = says.bpm; notedAt = at; ear?.expect(live.now.bpm); note({ who: 'music', what: first ? `Link: ${tempoOf(says.bpm)} beats a minute from ${many(says.programs)}` : `Link: tempo ${tempoOf(says.bpm)}`, sign: '' }) }
    },
    /** What people should know about Link, in words. */
    linkSays(now: number) {
      if (!wants) return 'Takes the exact beat from rekordbox, Ableton Live and other music programs.'
      if (link) return `${tempoOf(link.bpm)} beats a minute from ${many(link.programs)}. ${link.beat === null ? 'It does not say yet where the beat is.' : 'A tap on the first beat of a bar moves the bar there.'}`
      return now - wantedAt < 5 ? 'Looking for a program with Link.' : 'No program with Link found yet. In rekordbox, press LINK at the top and on the deck. Another computer must be in the same network.'
    },
    /** The tempo comes from Link just now. */
    get linked() { return link !== null },
    /** What a button does, as live.press(), and the ear and the list hear of it. */
    press(what: Press, value: number, at: number) {
      if (link && (what === 'bpm' || what === 'times')) return note({ who: 'hand', what: 'Link has the tempo. Change it in the music program', sign: '' })
      const beat = linkBeat(at); if (link && what === 'tap' && beat !== null) { bar = (-Math.round(beat) % TEMPO.bar + TEMPO.bar) % TEMPO.bar; live.hear({ bpm: link.bpm, beat: beat + bar }, at); return note({ who: 'hand', what: 'Tap, the bar begins here', sign: '' }) }
      if (what === 'follow') live.follow(value > 0, at, on && heard ? { ...signalOf(chapters.now), build: building } : undefined); else live.press(what, value, at)
      const { bpm, program } = live.now, tempo = `Tempo ${bpm.toFixed(1)}`; if (what === 'bpm' || what === 'times') ear?.expect(bpm)
      const words: Record<Press, string> = { level: `Level ${plan.levels[value]?.name}`, look: `Look ${program}`, moment: `${plan.moments[value]?.name}`, accent: `Accent ${plan.accents[value]?.name}`, build: value ? 'Build' : 'Build called off', drop: 'Drop', safe: value ? 'Safe light' : 'Safe light off', tap: `Tap, ${bpm.toFixed(1)} beats a minute`, bpm: tempo, times: tempo, auto: value ? 'Changes the look by itself' : 'Keeps the look', follow: value ? 'The music picks the level' : 'The level stays', mood: `Colours ${plan.moods[value]?.name}` }
      note({ who: 'hand', what: words[what], sign: what === 'level' ? plan.levels[value]?.name ?? '' : what === 'drop' ? 'Drop' : what === 'build' && value ? 'Build' : '' })
    },
    /** Whether nothing but silence has come for a while: not even noise, as from a source that the computer keeps shut. */
    deaf(now: number) { return !!heard && nothing && now - since > 3 },
    /** What people should know about the sound that comes in, in words, and whether something is wrong. help: what to try if only silence comes. */
    says(now: number, help = ''): [string, boolean] {
      if (!heard) return ['Waiting for the sound.', false]
      const long = now - since; if (nothing && long > 3) return [`Only silence arrives. Is the song playing?${help && ` ${help}`}`, true]
      if (heard.silent) return [long < 2 ? 'Listening.' : `Very quiet. Turn the music up${mic ? ', or go closer with the microphone' : ''}.`, long > 2]
      return [heard.follows ? `I hear music with ${heard.follows.toFixed(0)} beats a minute, ${Math.round(heard.sure * 100)} % sure.${heard.sure < SURE ? ' The lights keep the last beat.' : ''} ${nameOf(signalOf(chapters.now))} for ${chapters.bars} bar${chapters.bars === 1 ? '' : 's'}.` : 'I hear sound and look for the beat. That takes about ten seconds.', false]
    },
    get heard() { return heard },
  }
}
export type Listener = ReturnType<typeof createListener>
