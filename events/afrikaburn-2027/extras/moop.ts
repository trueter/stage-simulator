// Moop level is a joke: Clean is the only value it accepts. Anything else is refused and snaps back.
import type { MakeExtra } from '@stage/viewer';

export const moop: MakeExtra = () => ({ $, css }) => {
  css('#moopline{grid-template-columns:92px minmax(0,1fr) 102px}#moopline output{white-space:nowrap}#moopline.no output{color:var(--hot);font-weight:700}');
  $('l-folk').insertAdjacentHTML('afterend', '<label class="sl" id="moopline">Moop level <input type="range" id="moop" min="0" max="10" step="1" value="0" aria-valuetext="Clean" autocomplete="off"><output id="o-moop" for="moop">Clean</output></label>');
  const slider = $('moop') as HTMLInputElement; let timer: ReturnType<typeof setTimeout>;
  const say = (ok: boolean) => { const text = ok ? 'Clean' : 'Invalid value'; $('o-moop').textContent = text; slider.setAttribute('aria-valuetext', text); $('moopline').classList.toggle('no', !ok); };
  slider.oninput = () => { clearTimeout(timer); const ok = +slider.value === 0; say(ok); if (!ok) timer = setTimeout(() => { slider.value = '0'; say(true); }, 1800); };
  slider.onchange = () => { slider.value = '0'; };
  return {};
};
