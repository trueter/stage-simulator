/** A button that counts for as long as it is held, with a finger, the mouse or a key. It lets go by itself whenever nobody can hold it any more, so that nothing stays on by accident. Gives back a way to let go. */
export function hold(b: HTMLElement, does: (on: boolean, e?: Event) => void) {
  let on = false; const set = (to: boolean, e?: Event) => { if (to === on) return; on = to; does(to, e); if (on) watch() }
  const watch = () => requestAnimationFrame(() => { if (!on) return; if (b.checkVisibility({ visibilityProperty: true })) watch(); else set(false) }) // another mode or tab has taken it away, by a key
  b.style.touchAction = 'none'
  b.addEventListener('pointerdown', e => { if (e.button !== 0) return; b.setPointerCapture(e.pointerId); set(true, e) })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(type, e => { set(false, e); b.blur() }) // or the space bar would press it later, instead of the demo
  b.addEventListener('contextmenu', e => e.preventDefault()) // a long press on a phone
  b.addEventListener('keydown', e => { if ((e.key !== ' ' && e.key !== 'Enter') || !b.matches(':focus-visible')) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) set(true, e) }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') set(false, e) })
  b.addEventListener('blur', () => set(false)); addEventListener('blur', () => set(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) set(false) })
  return { release: () => set(false) }
}
