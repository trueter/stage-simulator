// Everything round the stage: sky, stars, mountains, dry grass, dust and the view from high up.
import * as T from 'three';
import { BRIGHT, GALAXY, starDir } from '@stage/core';
import type { Sky } from '@stage/core';
import { HAZE, hazy } from './haze.ts';
import type { Uniforms } from './materials.ts';
import type { roads } from './roads.ts';
import { HILL_FRAG, HILL_VERT, SKY_FRAG, SKY_VERT } from './sky-shaders.ts';

export function roundDot() { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!, r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#bbb'); r.addColorStop(1, '#000'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); }

export function skyDome(scene: T.Scene, skyU: Uniforms['skyU']) {
  const dome = new T.Mesh(new T.SphereGeometry(400, 32, 20), new T.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: hazy(SKY_FRAG, 'cameraPosition+normalize(d)*60.'), side: T.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = -2; scene.add(dome); return dome;
}

export function starField(scene: T.Scene, dot: T.Texture) { // faint stars crowd towards the Milky Way; the bright ones are real, and all turn with the sky
    const p: number[] = [], c: number[] = [], v = new T.Vector3(), gz = new T.Vector3().fromArray(GALAXY[2]), gx = new T.Vector3().fromArray(GALAXY[0]); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    while (p.length < 21000) { v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); const l = v.length(); if (l > 1 || l < .1) continue; v.divideScalar(l); const b = Math.asin(v.dot(gz)); if (r() > .16 + (.45 + .4 * Math.max(0, v.dot(gx))) * Math.exp(-((b / .2) ** 2))) continue; p.push(v.x * 380, v.y * 380, v.z * 380); const k = .1 + .8 * r() ** 5, w = r(); c.push(k * (.8 + .2 * w), k * .9, k * (1.1 - .2 * w)); }
    const put = (p: number[], c: number[], size: number) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const o = new T.Points(g, new T.PointsMaterial({ size: size * Math.min(devicePixelRatio || 1, 2), sizeAttenuation: false, map: dot, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); o.renderOrder = -1; o.frustumCulled = false; return o; };
    const o = new T.Group(); o.add(put(p, c, 1.6)); for (const [size, lo, hi] of [[5.6, -9, .7], [4.2, .7, 1.7], [3.1, 1.7, 9]]) { const p: number[] = [], c: number[] = []; for (const [ra, dec, m, w] of BRIGHT) if (m >= lo && m < hi) { p.push(...starDir(ra, dec).map(x => x * 380)); const k = 1.5 * Math.pow(.75, Math.max(0, m)); c.push(k * (.72 + .5 * w), k * (.85 - .12 * w), k * (1.2 - .75 * w)); } o.add(put(p, c, size)); }
    o.matrixAutoUpdate = false; scene.add(o); return o;
}

export function hills(scene: T.Scene, skyU: Uniforms['skyU'], sky: Sky) { // the skyline, always far away
    const { pos, inf, ix } = sky.mountains(), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('inf', new T.Float32BufferAttribute(inf, 4)); g.setIndex(ix);
    const o = new T.Mesh(g, new T.ShaderMaterial({ uniforms: skyU, vertexShader: HILL_VERT, fragmentShader: hazy(HILL_FRAG, 'cameraPosition+normalize(w)*60.'), side: T.DoubleSide })); o.frustumCulled = false; scene.add(o); return o;
}

export function tufts(scene: T.Scene, F: Uniforms['F'], streets: ReturnType<typeof roads> | null) { // dry grass on the plain
    const p: number[] = [], n: number[] = [], c: number[] = [], N = 16; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { const a = r() * 6.2832, l = .5 + r() * .5, e = .35 + r() * .9, x = Math.cos(a), z = Math.sin(a), b = .05, k = .75 + r() * .35; p.push(-z * b, 0, x * b, z * b, 0, -x * b, x * l * Math.cos(e), l * Math.sin(e), z * l * Math.cos(e)); for (let j = 0; j < 3; j++) { n.push(x * .4, .9, z * .4); const q = j < 2 ? .5 : k; c.push(.95 * q, .78 * q, .5 * q); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    const o = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), 1500), m = new T.Matrix4(), q = new T.Vector3(), s0 = s;
    const plant = () => { s = s0; for (let i = 0; i < 1500;) { const d = 14 + 105 * r() ** 1.7, a = r() * 6.2832, x = Math.cos(a) * d, z = Math.sin(a) * d + 2; if (Math.abs(x) < 12 && z > -8 && z < 19 || streets?.on(x, z)) continue; const k = .1 + .24 * r() ** 2; o.setMatrixAt(i++, m.makeRotationY(r() * 6).scale(q.set(k * 1.3, k, k * 1.3)).setPosition(x, 0, z)); } o.instanceMatrix.needsUpdate = true; };
    o.material.onBeforeCompile = s => { Object.assign(s.uniforms, F); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWt;' + HAZE).replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb+=haze(cameraPosition,vWt);'); };
    plant(); o.frustumCulled = false; scene.add(o); return o;
}

export function airDust(scene: T.Scene, dot: T.Texture) {
  const p = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { p[i * 3] = (Math.random() - .5) * 18; p[i * 3 + 1] = Math.random() * 4.2 + .1; p[i * 3 + 2] = Math.random() * 17 - 5; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.PointsMaterial({ size: .02, map: dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), o = new T.Points(g, m); o.frustumCulled = false; scene.add(o);
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize*=smoothstep(.2,1.1,-mvPosition.z);\n#include <logdepthbuf_vertex>'); }; // a grain right in front of the camera would fill the picture with white
  return o;
}

// High up over the whole site: more ground, thinner haze, a marker on the stage, and no sky, since the hills and stars stand only a few hundred metres off
export function farGround(scene: T.Scene, ground: T.Material) {
  const g = new T.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), n = 4; for (const [k, s] of [['aE0', 4], ['aE1', 4], ['aSky', 2], ['aPx', 1]] as const) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s).map((_, i) => k === 'aSky' ? 1 - i % 2 : k === 'aPx' ? -1 : 0), s)); const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * 1800, u.getY(i) * 1800); const o = new T.Mesh(g, ground); o.position.y = -.6; scene.add(o); return o;
}
export function marker(scene: T.Scene, label: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!; x.font = '600 62px system-ui,sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ff7a2e'; x.beginPath(); x.roundRect(66, 20, 380, 116, 58); x.fill(); x.beginPath(); x.moveTo(222, 134); x.lineTo(290, 134); x.lineTo(256, 246); x.fill(); x.fillStyle = '#250c02'; x.fillText(label, 256, 100); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const o = new T.Sprite(new T.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true, fog: false, toneMapped: false })); o.center.set(.5, .04); o.scale.set(.21, .105, 1); o.renderOrder = 9; o.visible = false; scene.add(o); return o;
}
/** A ring that stands round one light, in front of everything and always of the same size on the screen. */
export function ring(scene: T.Scene) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; for (const [colour, width] of [['#1a0914', 18], ['#fff', 9]] as const) { x.strokeStyle = colour; x.lineWidth = width; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke(); }
  const o = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false })); o.scale.setScalar(.055); o.renderOrder = 8; o.visible = false; scene.add(o); return o;
}
