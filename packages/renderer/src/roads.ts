// The festival streets on the ground round the stage, drawn into two pictures the ground reads: a sharp one close by and a wide one for the whole city.
// Red says how much a spot is road, green where wheels have worn it.
import * as T from 'three';

const NEAR = 340, WIDE = 3000; // metres across

/** lines: width, then x and z of every point. middle: where the wide picture is centred. */

export function roads(lines: number[][], middle: number[], sharp: number) {
  const mk = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: n === 1024 })!, t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = sharp; return { c, x, t }; };
  const near = mk(1024), wide = mk(2048);
  const draw = (o: ReturnType<typeof mk>, size: number, cx: number, cz: number) => {
    const { c, x, t } = o, k = c.width / size; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.width); x.setTransform(k, 0, 0, k, c.width / 2 - cx * k, c.width / 2 - cz * k); x.lineJoin = x.lineCap = 'round';
    const line = (l: number[]) => { x.beginPath(); x.moveTo(l[1], l[2]); const n = (l.length - 1) / 2, X = (i: number) => l[1 + 2 * Math.max(0, Math.min(n - 1, i))], Z = (i: number) => l[2 + 2 * Math.max(0, Math.min(n - 1, i))];
      for (let i = 0; i < n - 1; i++) x.bezierCurveTo(X(i) + (X(i + 1) - X(i - 1)) / 6, Z(i) + (Z(i + 1) - Z(i - 1)) / 6, X(i + 1) - (X(i + 2) - X(i)) / 6, Z(i + 1) - (Z(i + 2) - Z(i)) / 6, X(i + 1), Z(i + 1)); x.stroke(); };
    const pass = (mode: GlobalCompositeOperation, style: string, width: (metres: number) => number) => { x.globalCompositeOperation = mode; x.strokeStyle = style; for (const l of lines) { x.lineWidth = width(l[0]); line(l); } };
    const least = 2.6 / k, wider = o === wide ? 1.35 : 1; // never thinner than the picture can show
    for (const [f, red] of [[1.25, 60], [1.08, 125], [.92, 190], [.76, 255]]) pass('lighten', `rgb(${red},0,0)`, w => Math.max(least, w * f * wider));
    if (o === near) { pass('lighter', '#0f0', w => w * .66); pass('multiply', '#f0f', w => w * .38); } // two worn tracks with a ridge between
    t.needsUpdate = true;
  };
  draw(near, NEAR, 0, 0); draw(wide, WIDE, middle[0], middle[1]); const seen = near.x.getImageData(0, 0, 1024, 1024).data;
  return {
    uniforms: { roadN: { value: near.t }, roadW: { value: wide.t }, roadMid: { value: new T.Vector2(middle[0], middle[1]) } },
    /** Is there road at this spot? */
    on: (x: number, z: number) => { const i = Math.floor((x / NEAR + .5) * 1024), j = Math.floor((z / NEAR + .5) * 1024); return i >= 0 && j >= 0 && i < 1024 && j < 1024 && seen[(j * 1024 + i) * 4] > 40; },
  };
}
// For the ground's shader: how much road, and how worn, at a spot in metres
export const ROAD_GLSL = `uniform sampler2D roadN,roadW;uniform vec2 roadMid;
vec2 roadAt(vec2 p){vec2 a=p/${NEAR.toFixed(1)}+.5,b=(p-roadMid)/${WIDE.toFixed(1)}+.5;float k=smoothstep(.5,.46,max(abs(a.x-.5),abs(a.y-.5))),e=smoothstep(.5,.47,max(abs(b.x-.5),abs(b.y-.5)));return mix(vec2(texture2D(roadW,b).r*e,0.),texture2D(roadN,a).rg,k);}
`;
