// Full screen: the picture alone, without panels. On a phone held upright it lies on its side, which invites people to turn the phone.
/** left: the browser has ended it, which it does for the Escape key without telling the page about the key. */
export function fullScreen(view: HTMLElement, button: HTMLButtonElement, left: () => void) {
  const root = document.documentElement, upright = matchMedia('(orientation:portrait) and (max-width:600px) and (pointer:coarse)'); let on = false
  const turned = () => on && upright.matches
  function show() { root.classList.toggle('full', on); root.classList.toggle('turned', turned()); button.setAttribute('aria-pressed', String(on)) }
  async function set(v: boolean) {
    if (v === on) return; on = v; show(); const leave = async () => { if (document.fullscreenElement) await document.exitFullscreen() }
    if (!on) return leave()
    // An iPhone, or a page inside another page, may refuse either of these. The picture then fills the page instead of the screen.
    try { await root.requestFullscreen({ navigationUI: 'hide' }); if (!on) return await leave(); /* it took a while, and someone went back already */ await (screen.orientation as any).lock('landscape') } catch { /* it stays as it is */ }
  }
  button.onclick = () => void set(!on); upright.addEventListener('change', show) // once the phone turns the page itself, the picture must not be turned as well
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) return; if (on) left(); void set(false) }); addEventListener('keydown', e => { if (e.key === 'Escape') void set(false) })
  // Fingers move on the screen, not on the turned picture: everything below the view gets their place on the picture.
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) view.addEventListener(type, e => {
    if (!turned()) return; const x = { value: e.clientY }, y = { value: root.clientWidth - e.clientX }; Object.defineProperties(e, { clientX: x, clientY: y, pageX: x, pageY: y })
    const slider = e.target as HTMLInputElement; if (slider.type !== 'range' || type === 'pointerup' || type === 'pointercancel' || !e.buttons) return // browsers follow only a finger that moves across the screen, so a slider on its side is moved here
    const r = slider.getBoundingClientRect(), k = Math.min(1, Math.max(0, (x.value - r.top - 8) / (r.height - 16))); slider.setPointerCapture(e.pointerId); slider.value = String(+slider.min + k * (+slider.max - +slider.min)); slider.dispatchEvent(new Event('input'))
  }, { capture: true })
  return {
    set, turned,
    get on() { return on },
    /** The edges of the picture, in the same units as the pointer events it gets. */
    box: () => turned() ? new DOMRect(0, 0, view.clientWidth, view.clientHeight) : view.getBoundingClientRect(),
  }
}
