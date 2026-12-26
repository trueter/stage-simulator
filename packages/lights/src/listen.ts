// Between the sound and playing live: takes the sound in, lets the lights follow what the ear hears, and writes down what happened and why, for the debug view. The page and the Unreal app share it, they only bring the sound and draw what is known.
import type { LivePlan } from '@stage/core'
import { createEar, SURE } from './ear.ts'
import type { Ear, Heard, HeardWhat } from './ear.ts'
import type { createLivePlay, Press } from './live-play.ts'
import { createSpectrum } from './spectrum.ts'

/** Something happened. sign: a short word that marks it in the curves, or nothing. */
export interface Note { who: 'music' | 'hand'; what: string; sign: string }

/** note(): something for the list. kick(): the bass drum, which comes too often for the list. */
export function createListener(plan: LivePlan, live: ReturnType<typeof createLivePlay>, note: (n: Note) => void, kick: () => void) {
  let ear: Ear | null = null, spectrum: ReturnType<typeof createSpectrum> | null = null, rateNow = 0, heard: Heard | null = null, on = false, since = 0, nothing = true, happened: [HeardWhat, string][] = []
  const level = () => plan.levels[Math.min(ear?.level ?? 0, plan.levels.length - 1)].name
  function tell(what: HeardWhat, words: string, held: boolean) {
    if (what === 'kick') { kick(); return } const picks = what === 'level' || what === 'build' || what === 'drop'
    note({ who: 'music', what: `${{ level: `Level ${level()}: `, build: 'Build: ', drop: 'Drop: ', tempo: 'Tempo: ', quiet: '', music: '' }[what]}${words}${held && picks ? '. Not followed, a hand has picked' : ''}`, sign: what === 'drop' ? 'Drop' : what === 'level' ? level() : '' })
  }
  return {
    /** Sound will come from here now. The music picks the level from now on, and the look changes by itself. name: where the sound comes from, in words. */
    begin(name: string, at: number) { on = true; ear = spectrum = heard = null; live.follow(true, at, 0); if (!live.now.auto) live.press('auto', 1, at); note({ who: 'music', what: `Listening to ${name}`, sign: '' }) },
    /** No sound comes any more. The lights go on with the beat as it was. */
    end() { on = false; ear = spectrum = heard = null },
    /** The next samples, one channel. rate: samples a second. at: the second at which the last one was heard, by the clock of live.step(). */
    feed(samples: ArrayLike<number>, rate: number, at: number) {
      if (!on) return; if (!spectrum || rate !== rateNow) { spectrum = createSpectrum(rate); rateNow = rate; since = at; nothing = true; ear = createEar(spectrum.pace, (what, words) => { happened.push([what, words]) }) }
      for (let i = 0; nothing && i < samples.length; i++) if (samples[i] !== 0) nothing = false
      spectrum.feed(samples, at, look => { const h = ear!.hear(look), held = !live.now.follows || live.now.safe; heard = h.heard; live.hear(h.signal, look.at); const all = happened; happened = []; for (const [what, words] of all) tell(what, words, held) })
    },
    /** What a button does, as live.press(), and the ear and the list hear of it. */
    press(what: Press, value: number, at: number) {
      if (what === 'follow') live.follow(value > 0, at, ear?.level); else live.press(what, value, at)
      const { bpm, program } = live.now, tempo = `Tempo ${bpm.toFixed(1)}`; if (what === 'bpm' || what === 'times') ear?.expect(bpm)
      const words: Record<Press, string> = { level: `Level ${plan.levels[value]?.name}`, look: `Look ${program}`, moment: `${plan.moments[value]?.name}`, accent: `Accent ${plan.accents[value]?.name}`, build: value ? 'Build' : 'Build called off', drop: 'Drop', safe: value ? 'Safe light' : 'Safe light off', tap: `Tap, ${bpm.toFixed(1)} beats a minute`, bpm: tempo, times: tempo, auto: value ? 'Changes the look by itself' : 'Keeps the look', follow: value ? 'The music picks the level' : 'The level stays' }
      note({ who: 'hand', what: words[what], sign: what === 'level' ? plan.levels[value]?.name ?? '' : what === 'drop' ? 'Drop' : what === 'build' && value ? 'Build' : '' })
    },
    /** Whether nothing but silence has come for a while: not even noise, as from a source that the computer keeps shut. */
    deaf(now: number) { return !!heard && nothing && now - since > 3 },
    /** What people should know about the sound that comes in, in words, and whether something is wrong. help: what to try if only silence comes. */
    says(now: number, help = ''): [string, boolean] {
      if (!heard) return ['Waiting for the sound.', false]
      const long = now - since; if (nothing && long > 3) return [`Only silence arrives. Is the song playing?${help && ` ${help}`}`, true]
      if (heard.silent) return [long < 2 ? 'Listening.' : 'Very quiet. Turn the music up, or go closer with the microphone.', long > 2]
      return [heard.follows ? `I hear music with ${heard.follows.toFixed(0)} beats a minute, ${Math.round(heard.sure * 100)} % sure.${heard.sure < SURE ? ' The lights keep the last beat.' : ''}` : 'I hear sound and look for the beat. That takes about ten seconds.', false]
    },
    get heard() { return heard },
  }
}
export type Listener = ReturnType<typeof createListener>
