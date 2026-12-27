// The guide: the three things to know when somebody opens the stage for the first time, learned by doing them, and how to find the rest.
// It waits until somebody has tried a thing or presses Next, and it comes by itself only once. The app has the same in StageGuide.cpp, and guide.test.ts compares the words.
import { read, write } from './prefs.ts'

export interface Step {
  title: string; says: string;
  /** For fingers, which have no keys. */
  touch?: string;
  /** Once somebody has done it. */
  done?: string;
}
export const STEPS: Step[] = [
  { title: 'Go anywhere', says: 'Drag the picture to turn round the stage. Press 1 to 9 to fly to a view.', touch: 'Drag the picture to turn round the stage. Two fingers bring you closer.', done: 'That is it. 0 brings you back to the first view.' },
  { title: 'One stage, three modes', says: 'Stage is for the show. Planning has every size, and many are still estimates. DMX has the channels of the lights. Open one.', done: 'Press Stage to go back to the show.' },
  { title: 'Choose who runs the lights', says: 'You, the music, a demo or MadMapper. Try another one.', done: 'What is below changes with it, so you only see what works right now.' },
  { title: 'Have a look around', says: 'H shows every key, and this guide again.', touch: 'The question mark brings this guide back.' },
]
/** Step 2, once somebody has been in another mode and is back in Stage. */
export const BACK = 'That is it. You are back at the show.'
/** In the app the buttons go away while the mouse rests, which looks like a fault if nobody says so. */
export const LAST_IN_APP = 'H shows every key, and this guide again. The buttons fade while the mouse rests. Move it and they come back.'

/** What the guide watches to see that somebody has done a thing. */
export interface Seen { eye: readonly number[]; look: readonly number[]; mode: string; runner: string }
const MOVED = .3 // metres
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
/** Whether somebody has done what step number `step` asks for. was: how things were when it began. */
export const hasDone = (step: number, was: Seen, now: Seen) => step === 0 ? far(was.eye, now.eye) > MOVED || far(was.look, now.look) > MOVED : step === 1 ? now.mode !== 'stage' : step === 2 && now.runner !== was.runner

export interface GuideHost {
  $: (id: string) => any
  storage: Parameters<typeof write>[0]
  /** Its name in the storage. */
  key: string
  seen: () => Seen
  /** Something else is in front: the opening, the help, the demo flight, the drawing. */
  hidden: (step: number) => boolean
  /** Everything to be where step number `step` points at. */
  prepare: (step: number) => void
}

export function createGuide({ $, storage, key, seen, hidden, prepare }: GuideHost) {
  const AT = ['strip', '', 'who', 'keys'], touch = matchMedia('(hover:none)')
  let step = -1, tried = false, covered = false, was = seen(), timer = 0
  const target = () => step === 1 ? document.querySelector<HTMLElement>('body>.modes') ?? document.querySelector<HTMLElement>('.modes') : $(AT[step]) as HTMLElement | null
  const words = () => { const { says, touch: finger, done } = STEPS[step]; return tried && done ? step === 1 && seen().mode === 'stage' ? BACK : done : touch.matches && finger ? finger : says }
  function place() {
    const card = $('guide') as HTMLElement, ring = $('ring') as HTMLElement, off = step < 0 || hidden(step); card.hidden = off; ring.hidden = true; if (off) return
    const view = $('view').getBoundingClientRect() as DOMRect, r = target()?.getBoundingClientRect(), there = !!r && r.width > 0 && r.bottom > 0 && r.top < innerHeight, { offsetWidth: w, offsetHeight: h } = card
    const fit = (v: number, room: number) => Math.max(12, Math.min(room - 12, v)); let x = view.left + (view.width - w) / 2, y = view.top + 70
    if (there) {
      const l = Math.max(6, r.left - 5), t = Math.max(6, r.top - 5) // the whole ring stays in the window
      Object.assign(ring.style, { left: `${l}px`, top: `${t}px`, width: `${Math.min(innerWidth - 6, r.right + 5) - l}px`, height: `${Math.min(innerHeight - 6, r.bottom + 5) - t}px` }); ring.hidden = false
      if (r.left >= view.right - 1) { x = r.left - w - 24; y = r.top - 6 } else if (view.width > 600) { x = r.left + r.width / 2 - w / 2; y = r.top - h - 20 } // beside the panel, or above what is on the picture
    }
    card.style.left = `${fit(x, innerWidth - w)}px`; card.style.top = `${fit(y, innerHeight - h)}px`
  }
  function draw() {
    if (step < 0) return
    const last = step === STEPS.length - 1; $('g-title').textContent = STEPS[step].title; $('g-says').textContent = words(); $('g-skip').hidden = last; $('g-next').textContent = last ? 'Done' : 'Next'
    ;[...$('g-dots').children].forEach((dot, i) => dot.classList.toggle('on', i <= step)); place()
  }
  function look() {
    const now = seen(), covers = hidden(step) && now.mode !== 'plan', ends = covered && !covers; covered = covers
    if (covers || ends) was = now // what moves the camera then is not somebody's hand
    else if (!tried && hasDone(step, was, now)) { tried = true; draw() } // the drawing covers the guide, but opening it is what the second step asks for
    if ($('g-says').textContent !== words()) draw(); else place()
  }
  function go(to: number) {
    step = to; tried = false; if (step >= 0) { prepare(step); was = seen(); if (!timer) timer = window.setInterval(look, 200); draw() } else { clearInterval(timer); timer = 0; place() }
  }
  /** Nobody needs it any more. It does not come back by itself. */
  function end() { if (step < 0) return; write(storage, key, { seen: true }); go(-1) }
  $('g-next').onclick = () => { if (step >= STEPS.length - 1) end(); else go(step + 1) }; $('g-skip').onclick = end; addEventListener('resize', place)
  return { get step() { return step }, get on() { return step >= 0 }, get tried() { return tried }, start: (at = 0) => go(at), end,
    /** At the start of the page. */
    first() { if (!read<{ seen: boolean }>(storage, key).seen) go(0) } }
}
