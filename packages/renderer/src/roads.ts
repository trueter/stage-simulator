// The festival streets on the ground round the stage, drawn into two pictures the ground reads: a sharp one close by and a wide one for the whole city.
// Red says how much a spot is road, green where wheels have worn it.
import * as T from 'three';
import { STREET_EDGE, STREET_LEAST, STREET_NEAR, STREET_RIDGE, STREET_WIDE, STREET_WIDER, STREET_WORN } from '@stage/core';
import type { Streets } from '@stage/core';

export function roads({ lines, middle }: Streets, sharp: number) {
  const mk = ({ pixels, size }: typeof STREET_NEAR, [cx, cz]: number[]) => {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, k = pixels / size; c.width = c.height = pixels; x.fillStyle = '#000'; x.fillRect(0, 0, pixels, pixels); x.setTransform(k, 0, 0, k, pixels / 2 - cx * k, pixels / 2 - cz * k); x.lineJoin = x.lineCap = 'round';
    const pass = (mode: GlobalCompositeOperation, style: string, width: (metres: number) => number) => { x.globalCompositeOperation = mode; x.strokeStyle = style; for (const { width: w, curves } of lines) { x.lineWidth = width(w); x.beginPath(); x.moveTo(curves[0][0], curves[0][1]); for (const [, , a, b, c, d, e, f] of curves) x.bezierCurveTo(a, b, c, d, e, f); x.stroke(); } };
    const wide = size === STREET_WIDE.size;
    for (const [f, red] of STREET_EDGE) pass('lighten', `rgb(${red},0,0)`, w => Math.max(STREET_LEAST / k, w * f * (wide ? STREET_WIDER : 1)));
    if (!wide) { pass('lighter', '#0f0', w => w * STREET_WORN); pass('multiply', '#f0f', w => w * STREET_RIDGE); } // two worn tracks with a ridge between
    const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = sharp; return t;
  };
  return { uniforms: { roadN: { value: mk(STREET_NEAR, [0, 0]) }, roadW: { value: mk(STREET_WIDE, middle) }, roadMid: { value: new T.Vector2(...middle) } } };
}
