// The keys of the page. They do the same as in the Unreal app: tools/unreal/StageApp/keys.test.ts compares the two.

/** Pressed once. */
export const KEYS = {
  0: 'home', home: 'home', f: 'full', n: 'next', b: 'previous', p: 'pause', ' ': 'demo', g: 'plan', t: 'time', l: 'laser', m: 'live', h: 'help', ',': 'earlier', '.': 'later',
} as const
/** Only while the Live panel is open or somebody plays. */
export const LIVE_KEYS = { j: 'tap', u: 'build', i: 'drop', x: 'debug' } as const
/** With Shift, at the same times. Shift and a digit is a level, counted from 1, or with 0 the safe light. */
export const ACCENTS = ['q', 'w', 'e', 'r']
/** Held down: to the right, up, ahead. */
export const WALK: Record<string, [number, number, number]> = {
  w: [0, 0, 1], arrowup: [0, 0, 1], s: [0, 0, -1], arrowdown: [0, 0, -1], d: [1, 0, 0], arrowright: [1, 0, 0], a: [-1, 0, 0], arrowleft: [-1, 0, 0],
  e: [0, 1, 0], pageup: [0, 1, 0], q: [0, -1, 0], pagedown: [0, -1, 0],
}

export type Action =
  | { do: (typeof KEYS)[keyof typeof KEYS] } | { do: (typeof LIVE_KEYS)[keyof typeof LIVE_KEYS] } | { do: 'safe' }
  /** Number of the view, the level or the accent, counted from 0. */
  | { do: 'view' | 'level' | 'accent'; n: number }
  | { do: 'walk'; key: string }
type Press = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>

const has = <T extends object>(o: T, k: PropertyKey): k is keyof T => Object.hasOwn(o, k)
/** The digit on the key, also when Shift makes another sign of it. */
const digitOf = ({ key, code }: Press) => { const d = /^Digit(\d)$/.exec(code)?.[1] ?? (/^\d$/.test(key) ? key : undefined); return d === undefined ? undefined : +d }

/** What a key means. playing: the keys for playing live count. */
export function actionOf(e: Press, playing: boolean): Action | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null // these belong to the browser
  const key = e.key.toLowerCase(), digit = digitOf(e)
  if (playing && e.shiftKey) {
    if (digit !== undefined) return digit ? { do: 'level', n: digit - 1 } : { do: 'safe' }
    if (ACCENTS.includes(key)) return { do: 'accent', n: ACCENTS.indexOf(key) }
  }
  if (digit) return { do: 'view', n: digit - 1 }
  if (digit === 0) return { do: 'home' }
  if (has(WALK, key)) return { do: 'walk', key }
  if (playing && has(LIVE_KEYS, key)) return { do: LIVE_KEYS[key] }
  return has(KEYS, key) ? { do: KEYS[key] } : null
}

const TYPING = 'input:not([type=range],[type=checkbox],[type=radio],[type=button],[type=file]),textarea,select,[contenteditable]'
/** Somebody writes in a field, which needs all keys itself. */
export const isTyping = (e: Event) => !!(e.target as Element | null)?.matches?.(TYPING)
/** Whoever goes through the page with the Tab key presses its buttons with the space bar and moves its sliders with the arrows. After a click with the mouse these keys belong to the stage again. */
export function watchTabs() {
  let tabbed = false
  addEventListener('pointerdown', () => { tabbed = false }, true); addEventListener('keydown', e => { if (e.key === 'Tab') tabbed = true }, true)
  return (e: KeyboardEvent) => { const at = e.target as Element | null; if (!at?.matches) return false; return /^(Arrow|Page|Home$|End$)/.test(e.key) ? at.matches('input[type=range]') : e.key === ' ' && tabbed && at.matches('button,summary,input,a') }
}

export interface Has { views: number; flight: boolean; live: { levels: number; accents: number } | null; laser: boolean; plan: boolean; more: [string, string][] }
/** What the help says, for what this stage has. */
export function helpRows({ views, flight, live, laser, plan, more }: Has, mac: boolean): [string, string][] {
  const rows: ([string, string] | false | null)[] = [
    ['Drag', 'Turn round the stage'], ['Two fingers up or down, pinch, or the mouse wheel', 'Closer or further away'], ['Shift and drag, or drag with the right button', 'Move sideways, up and down'],
    [mac ? 'Option and drag' : 'Alt and drag', 'Look around from where you stand'], ['Arrow keys or W A S D, and Q E', 'Walk, and go down or up'],
    views > 0 && [`1 to ${views}`, 'Fly to a view, as with the cards under Views'], ['0 or a double-click', 'Back to the first view'], ['F', 'Full screen and back'],
    ['N and B', 'Next light program, and the one before'], live && ['M, then J, U, I and X', 'Play the lights live or let them listen: tap the beat, build, drop, debug view'],
    live && [`Shift and 1 to ${live.levels}, 0, ${ACCENTS.slice(0, live.accents).join(' ').toUpperCase()}`, 'While playing live: levels, safe light, accents'],
    flight && ['Space', 'The demo flight through a whole day. Again: it stands still, or goes on'], laser && ['L', 'The laser: patterns, colours, on and off'],
    ['T, comma and full stop', 'Time of day, a little earlier, a little later'], plan && ['G', 'Plan mode: the measured drawing, where you can measure too'], ...more,
    ['P', 'Pause the scene to save resources, and go on'], ['H', 'Show or hide this help'],
  ]
  return rows.filter(r => !!r)
}
