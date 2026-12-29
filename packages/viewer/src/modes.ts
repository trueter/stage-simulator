// What the page is for just now, and who runs the lights. The Unreal app has the same modes, tabs and four choices: tools/unreal/StageSimulator/modes.test.ts compares them.

/** Each shows only what it needs. Command and its number opens it in the app (Control on Windows), Option or Alt and its number on the page, because the browser needs the others for its tabs. */
export const MODES = [{ id: 'stage', name: 'Stage' }, { id: 'plan', name: 'Planning' }, { id: 'wiring', name: 'Wiring' }, { id: 'dmx', name: 'DMX' }] as const
export type Mode = (typeof MODES)[number]['id']
/** The modes of a stage. Wiring is only there if somebody has drawn it. The numbers of the others stay the same without it. */
export const modesOf = (def: { wiring?: unknown }) => MODES.filter(m => m.id !== 'wiring' || def.wiring)
/** Only Stage has tabs. */
export const TABS = [{ id: 'lights', name: 'Lights' }, { id: 'scene', name: 'Scene' }, { id: 'views', name: 'Views' }] as const
/** live: somebody plays by hand. auto: the lights follow the music. demo: built-in programs. mad: light data from outside, for example from MadMapper. */
export const RUNNERS = [{ id: 'live', name: 'Live' }, { id: 'auto', name: 'Autopilot' }, { id: 'demo', name: 'Demo' }, { id: 'mad', name: 'MadMapper' }] as const
export type Runner = (typeof RUNNERS)[number]['id']

/** After somebody has refused light data, it has to stay away for so many seconds before new data may take the lights by itself again. */
export const AWAY = 60

/** Always exactly one runs the lights. changed(): another one does now, or a message about it came or went. */
export function createRunner(changed: (now: Runner, was: Runner) => void) {
  let now: Runner = 'demo', before: Runner = 'demo', takes = true, took = false, refused = false, arrives = false, gone = -Infinity
  const go = (to: Runner) => { const was = now; if (to !== now) { before = now; now = to } changed(now, was) }
  return {
    get now() { return now },
    /** Who ran the lights before MadMapper. */
    get before() { return before },
    /** Light data took the lights by itself, and nobody has said yet whether that is fine. */
    get took() { return took },
    /** Whether light data may take the lights by itself. */
    get takes() { return takes }, set takes(on: boolean) { takes = on; if (on) refused = false },
    /** Somebody chooses. A hand always wins: data that arrives just now does not take the lights back. */
    pick(to: Runner) { took = false; refused = to !== 'mad' && arrives; go(to) },
    /** Gives the lights back to who had them before the data came. */
    takeBack() { this.pick(before) },
    /** Whether light data arrives, at second `at`. ended: it is over for good, not only quiet, so that there is no last light to keep. */
    data(comes: boolean, at: number, ended = !comes) {
      if (arrives && !comes) gone = at; if (comes && !arrives && at - gone >= AWAY) refused = false; arrives = comes
      if (comes && takes && !refused && now !== 'mad') { took = true; go('mad') } else if (ended && took) { took = false; go(before) }
    },
  }
}
export type RunnerState = ReturnType<typeof createRunner>
