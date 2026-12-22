// The laser: beam patterns, where each beam lands, and how it shows in the dust.
import * as T from 'three';
import { hitBlock } from '@stage/core';
import type { Stage } from '@stage/core';

export const PATTERNS = ['Fan', 'Wave', 'Cone', 'Scissors', 'Cross', 'Liquid sky', 'Tunnel'];
export interface LaserSettings { on: boolean; pattern: string; color: string; beams: number; spread: number; tilt: number; speed: number; bright: number; auto: boolean }
export const laserDefaults = (): LaserSettings => ({ on: true, pattern: 'Fan', color: '#30ff60', beams: 14, spread: 70, tilt: -4, speed: .5, bright: .8, auto: true });
const MAX = 72, R = Math.PI / 180;

export function laser(scene: T.Scene) {
  const uni = { dust: { value: 0 }, t: { value: 0 }, res: { value: new T.Vector2(1, 1) } };
  const noise = 'float n3(vec3 p){return .5+.5*sin(p.x*1.3+t*.5+sin(p.y*1.9-t*.3)*1.2+sin(p.z*1.1+t*.2)*1.5)*cos(p.z*.7-t*.35+p.y*1.1);}';
  const ends = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), cols = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), from = { value: new T.Vector3() };
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('end', ends); g.setAttribute('col', cols); g.instanceCount = 0;
  const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide };
  const beams = new T.Mesh(g, new T.ShaderMaterial({ ...add, uniforms: { ...uni, from }, vertexShader: `attribute vec3 end,col;uniform vec3 from;uniform vec2 res;varying vec3 c,w;varying float s,d;varying float ph;
    void main(){vec3 p=mix(from,end,position.x);d=distance(p,from);w=p;c=col;s=position.y;vec3 v=normalize(p-cameraPosition),b=normalize(end-from);vec3 side=normalize(cross(b,v)+1e-6);
    float dist=distance(p,cameraPosition);float wide=max(.016+.0012*d,dist*1.7/res.y);ph=pow(max(dot(-v,b),0.),3.);
    gl_Position=projectionMatrix*viewMatrix*vec4(p+side*wide*position.y*1.8,1.);}`,
  fragmentShader: `uniform float dust,t;varying vec3 c,w;varying float s,d,ph;${noise}
    void main(){float g=exp(-s*s*5.);float k=(.35+.65*n3(w*1.4))*(.8+1.6*ph)/(1.+d*.035)*smoothstep(0.,2.,d+.15);gl_FragColor=vec4((c+.12*g*g)*g*k*dust,1.);}` }));
  const sp = new T.BufferAttribute(new Float32Array((MAX + 1) * 3), 3), sc = new T.BufferAttribute(new Float32Array((MAX + 1) * 3), 3), sg = new T.BufferGeometry(); sg.setAttribute('position', sp); sg.setAttribute('col', sc); sg.setIndex(Array.from({ length: MAX - 1 }, (_, i) => [0, i + 1, i + 2]).flat());
  const sheet = new T.Mesh(sg, new T.ShaderMaterial({ ...add, uniforms: { ...uni, from }, vertexShader: 'attribute vec3 col;varying vec3 c,w;void main(){c=col;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float dust,t;uniform vec3 from;varying vec3 c,w;${noise}
    void main(){float d=distance(w,from);vec3 v=normalize(w-cameraPosition);float ph=pow(max(dot(-v,normalize(w-from)),0.),2.);float a=n3(w*.9)*.6+n3(w*2.3+7.)*.4;a=smoothstep(.25,.85,a);gl_FragColor=vec4((c+.05)*a*dust*(.34+.4*ph)*min(1.,d*.8)/(1.+d*.08)*smoothstep(.3,5.,distance(w,cameraPosition)),1.);}` }));
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(MAX * 3), 3)); dg.setAttribute('color', new T.BufferAttribute(new Float32Array(MAX * 3), 3));
  const dots = new T.Points(dg, new T.PointsMaterial({ size: .16, vertexColors: true, ...add, side: T.FrontSide, map: dot() }));
  const group = new T.Group(); group.add(beams, sheet, dots); for (const o of group.children) { o.frustumCulled = false; o.renderOrder = 5; } scene.add(group);
  function dot() { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!, r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.3, '#999'); r.addColorStop(1, '#000'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); }

  let st: Stage | undefined, H: Float32Array, G = 90, box: T.Box3 | null; // roof height over a grid, for beams that end on the tent
  function stage(s: Stage) {
    st = s.laser ? s : undefined; if (!s.laser) return; from.value.copy(s.laser); const roof = s.meshes.find(m => m.roof)?.geo; box = null; if (!roof) return; roof.computeBoundingBox(); box = roof.boundingBox; H = new Float32Array(G * G).fill(99);
    const lo = box!.min, hi = box!.max, p = roof.attributes.position, fx = (G - 1) / (hi.x - lo.x), fz = (G - 1) / (hi.z - lo.z);
    for (let i = 0; i < p.count; i += 3) { const v = [0, 1, 2].map(k => [(p.getX(i + k) - lo.x) * fx, (p.getZ(i + k) - lo.z) * fz, p.getY(i + k)]), [a, b, c] = v, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-6) continue;
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(G - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) for (let z = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); z <= Math.min(G - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); z++) { const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1])) / d, w = ((b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; if (u > -.05 && w > -.05 && u + w < 1.05) H[z * G + x] = a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2]); } }
  }
  const roofAt = (x: number, z: number) => { if (!box) return 99; const i = Math.round((x - box.min.x) / (box.max.x - box.min.x) * (G - 1)), j = Math.round((z - box.min.z) / (box.max.z - box.min.z) * (G - 1)); return i < 0 || j < 0 || i >= G || j >= G ? 99 : H[j * G + i]; };
  function land(d: T.Vector3) { // how far a beam travels
    const o = from.value; let far = 70; if (d.y < -.001) far = Math.min(far, -o.y / d.y); for (const b of st!.blocks) far = Math.min(far, hitBlock(b, o.x, o.y, o.z, d.x, d.y, d.z));
    const lim = Math.min(far, 16); for (let s = .4; s < lim; s += .25) if (o.y + d.y * s > roofAt(o.x + d.x * s, o.z + d.z * s)) return s - .1;
    return far;
  }
  const dir = (a: number, e: number) => new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), col = new T.Color();
  function shape(L: LaserSettings, t: number) {
    const n = Math.round(L.beams), S = L.spread * R, e0 = L.tilt * R, s = t * L.speed, out: T.Vector3[] = [], q = (i: number, m: number) => m > 1 ? i / (m - 1) - .5 : 0;
    switch (L.pattern) {
      case 'Wave': for (let i = 0; i < n; i++) out.push(dir(q(i, n) * S, e0 + .13 * Math.sin(i * .7 + s * 3))); break;
      case 'Cone': for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + s; out.push(dir(Math.cos(a) * S / 2, e0 + Math.sin(a) * S / 2 * .6)); } break;
      case 'Scissors': for (let i = 0; i < n; i++) { const k = i % 2 ? 1 : -1, m = Math.ceil(n / 2); out.push(dir(q(i >> 1, m) * S * .45 + k * Math.sin(s * 1.6) * S * .4, e0 + k * .06 * Math.cos(s))); } break;
      case 'Cross': { const m = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const v = q(i % m, m) * S, r = s * .8 + (i < m ? 0 : Math.PI / 2); out.push(dir(Math.cos(r) * v, e0 + Math.sin(r) * v * .6)); } break; }
      case 'Liquid sky': for (let i = 0; i < MAX; i++) out.push(dir(q(i, MAX) * S * 1.25, e0 + .05 * Math.sin(s * 1.4) + .012 * Math.sin(i * .35 + s * 4))); break;
      case 'Tunnel': for (let i = 0; i < MAX; i++) { const a = i / (MAX - 1) * 6.2832; out.push(dir(Math.cos(a) * S / 3, e0 + Math.sin(a) * S / 3 * .75)); } break;
      default: for (let i = 0; i < n; i++) out.push(dir(q(i, n) * S * (.75 + .25 * Math.sin(s * 1.3)) + Math.sin(s * .7) * .18, e0)); }
    return out;
  }
  function update(L: LaserSettings, t: number, night: number, height: number, show: boolean) {
    const on = L.on && show && st; group.visible = !!on; if (!on) return; uni.t.value = t; uni.res.value.set(1, height); uni.dust.value = L.bright * (.02 + .42 * night * night);
    const isSheet = L.pattern === 'Liquid sky' || L.pattern === 'Tunnel', D = shape(L, t), P = dg.attributes.position, C = dg.attributes.color; beams.visible = !isSheet; sheet.visible = isSheet; sp.setXYZ(0, from.value.x, from.value.y, from.value.z);
    D.forEach((d, i) => { const len = land(d), e = d.multiplyScalar(len).add(from.value); if (L.color === 'rainbow') col.setHSL((i / D.length + t * L.speed * .12) % 1, 1, .5); else col.set(L.color);
      const k = isSheet ? 1 : 1.5; if (isSheet) { sp.setXYZ(i + 1, e.x, e.y, e.z); sc.setXYZ(i + 1, col.r, col.g, col.b); if (!i) sc.setXYZ(0, col.r, col.g, col.b); } else { ends.setXYZ(i, e.x, e.y, e.z); cols.setXYZ(i, col.r * k, col.g * k, col.b * k); }
      const h = len < 69 ? L.bright * (isSheet ? .5 : 3) * (.15 + night) : 0; P.setXYZ(i, e.x, e.y + .02, e.z); C.setXYZ(i, (col.r + .1) * h, (col.g + .1) * h, (col.b + .1) * h); });
    g.instanceCount = isSheet ? 0 : D.length; dg.setDrawRange(0, D.length); for (const a of [ends, cols, sp, sc, P, C]) a.needsUpdate = true;
  }
  return { stage, update };
}
