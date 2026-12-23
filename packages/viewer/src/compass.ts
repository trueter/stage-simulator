// A compass in the free corner of the frame, for a stage whose direction on its site is known.
import type { MakeExtra } from './extras.ts';

const COURSE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export const compass: MakeExtra = () => ({ scene: { cam }, $, css, sky }) => {
  css('#compass{width:64px;height:64px;display:block;fill:var(--ink)}#compass circle{fill:#1a0914a6;stroke:#ffeadb59}#compass text{font-size:11px;font-weight:700;text-anchor:middle;dominant-baseline:central}#compass text:first-of-type,#needle{fill:var(--hot)}#needle2{fill:var(--soft)}');
  $('corner').insertAdjacentHTML('beforeend', '<svg id="compass" viewBox="-32 -32 64 64" role="img" aria-label="Compass"><circle r="27"/><path id="needle" d="M0-14 4 0H-4Z"/><path id="needle2" d="M0 14 4 0H-4Z"/><text>N</text><text>E</text><text>S</text><text>W</text><path d="M-4-31.500H4L0-26Z"/></svg>');
  const dial: Element[] = [...$('compass').querySelectorAll('text')]; let facing: number;
  return {
    shake() { // the top is where the camera looks; its right-hand side stays level even when it looks straight down
      const m = cam.matrixWorld.elements, h = sky.compass(m[0], m[2]) * Math.PI / 180 - Math.PI / 2, deg = Math.round(h * 180 / Math.PI * 2) / 2; if (deg === facing) return; facing = deg;
      for (const id of ['needle', 'needle2']) $(id).setAttribute('transform', `rotate(${-deg})`);
      dial.forEach((t, i) => { const a = i * Math.PI / 2 - h; t.setAttribute('x', (Math.sin(a) * 20).toFixed(1)); t.setAttribute('y', (-Math.cos(a) * 20).toFixed(1)); });
      $('compass').setAttribute('aria-label', 'Looking ' + COURSE[(Math.round(deg / 45) % 8 + 8) % 8]);
    },
  };
};
