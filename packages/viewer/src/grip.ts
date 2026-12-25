// Tells a hand that takes the camera from one that only taps a light: a drag, a pinch or a turn of the wheel counts, a tap that shakes a little does not.
export const TAP = 6; // how far a finger may move in a tap, in CSS pixels
const WHEEL = 24, PAUSE = 250; // how far a wheel or two fingers on a touchpad have to go, and how long they may rest in between, in milliseconds

export function createGrip(taken: () => void) {
  const fingers = new Map<number, { x: number; y: number; far: boolean }>(); let rolled = 0, last = -Infinity, done = false;
  const take = () => { if (!done) { done = true; taken(); } };
  return {
    down(id: number, x: number, y: number) { if (!fingers.size) done = false; fingers.set(id, { x, y, far: false }); },
    move(id: number, x: number, y: number) { const f = fingers.get(id); if (f && Math.hypot(x - f.x, y - f.y) > TAP) { f.far = true; take(); } },
    up(id: number) { fingers.delete(id); },
    /** delta as the browser gives it; lines: it counts lines of text instead of pixels; pinch: two fingers that move apart on a touchpad, which gives small numbers. */
    wheel(delta: number, now: number, { lines = false, pinch = false } = {}) {
      if (now - last > PAUSE) { rolled = 0; done = false; } last = now; rolled += Math.abs(delta) * (lines ? 16 : 1) * (pinch ? 8 : 1); if (rolled >= WHEEL) take();
    },
  };
}

/** Watches the picture. taken: somebody has taken the camera. */
export function watchGrip(picture: HTMLElement, taken: () => void) {
  const grip = createGrip(taken);
  picture.addEventListener('pointerdown', e => grip.down(e.pointerId, e.clientX, e.clientY)); picture.addEventListener('pointermove', e => grip.move(e.pointerId, e.clientX, e.clientY));
  for (const end of ['pointerup', 'pointercancel'] as const) picture.addEventListener(end, e => grip.up(e.pointerId));
  picture.addEventListener('wheel', e => grip.wheel(e.deltaY, e.timeStamp, { lines: e.deltaMode === 1, pinch: e.ctrlKey }), { passive: true });
}
