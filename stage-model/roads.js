// The festival streets on the ground round the stage, drawn into two pictures the ground reads: a sharp one close by and a wide one for the whole city.
// Red says how much a spot is road, green where wheels have worn it.
import * as T from 'three';
import { PHOTO } from './roads-data.js';

const NEAR = 340, WIDE = 3000, MID = [-380, -380]; // metres across; where the wide picture is centred

export function roads(sharp) {
  const mk = n => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: n === 1024 }), t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = sharp; return { c, x, t }; };
  const near = mk(1024), wide = mk(2048);
  const draw = (o, size, cx, cz) => {
    const { c, x, t } = o, k = c.width / size; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.width); x.setTransform(k, 0, 0, k, c.width / 2 - cx * k, c.width / 2 - cz * k); x.lineJoin = x.lineCap = 'round';
    const line = l => { x.beginPath(); x.moveTo(l[1], l[2]); const n = (l.length - 1) / 2, X = i => l[1 + 2 * Math.max(0, Math.min(n - 1, i))], Z = i => l[2 + 2 * Math.max(0, Math.min(n - 1, i))];
      for (let i = 0; i < n - 1; i++) x.bezierCurveTo(X(i) + (X(i + 1) - X(i - 1)) / 6, Z(i) + (Z(i + 1) - Z(i - 1)) / 6, X(i + 1) - (X(i + 2) - X(i)) / 6, Z(i + 1) - (Z(i + 2) - Z(i)) / 6, X(i + 1), Z(i + 1)); x.stroke(); };
    const pass = (mode, style, width) => { x.globalCompositeOperation = mode; x.strokeStyle = style; for (const l of PHOTO) { x.lineWidth = width(l[0]); line(l); } };
    const least = 2.6 / k, wider = o === wide ? 1.35 : 1; // never thinner than the picture can show
    for (const f of [1.25, 1.08, .92, .76]) pass('lighten', `rgb(${{ 1.25: 60, 1.08: 125, .92: 190, .76: 255 }[f]},0,0)`, w => Math.max(least, w * f * wider));
    if (o === near) { pass('lighter', '#0f0', w => w * .66); pass('multiply', '#f0f', w => w * .38); } // two worn tracks with a ridge between
    t.needsUpdate = true;
  };
  draw(near, NEAR, 0, 0); draw(wide, WIDE, ...MID); const seen = near.x.getImageData(0, 0, 1024, 1024).data;
  return {
    uniforms: { roadN: { value: near.t }, roadW: { value: wide.t } },
    on: (x, z) => { const i = Math.floor((x / NEAR + .5) * 1024), j = Math.floor((z / NEAR + .5) * 1024); return i >= 0 && j >= 0 && i < 1024 && j < 1024 && seen[(j * 1024 + i) * 4] > 40; },
  };
}
// For the ground's shader: how much road, and how worn, at a spot in metres
export const ROAD_GLSL = `uniform sampler2D roadN,roadW;
vec2 roadAt(vec2 p){vec2 a=p/${NEAR.toFixed(1)}+.5,b=(p-vec2(${MID.map(v => v.toFixed(1))}))/${WIDE.toFixed(1)}+.5;float k=smoothstep(.5,.46,max(abs(a.x-.5),abs(a.y-.5))),e=smoothstep(.5,.47,max(abs(b.x-.5),abs(b.y-.5)));return mix(vec2(texture2D(roadW,b).r*e,0.),texture2D(roadN,a).rg,k);}
`;
