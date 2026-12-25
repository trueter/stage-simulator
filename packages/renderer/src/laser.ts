// The laser: single beams or a sheet of light in the dust, and a spot wherever a beam lands.
import * as T from 'three';
import type { Stage } from '@stage/core';
import { beamsNow, isSheet, laserLight, laserRoom, MAX, turnOf, turnFurther } from './laser-beams.ts';
import type { LaserRoom, LaserSettings } from './laser-beams.ts';
import { BEAM_FRAG, BEAM_VERT, SHEET_FRAG, SHEET_VERT, SPOT } from './laser-shader.ts';

export function laser(scene: T.Scene) {
  const uni = { dust: { value: 0 }, t: { value: 0 }, res: { value: new T.Vector2(1, 1) } };
  const ends = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), cols = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), from = { value: new T.Vector3() };
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('end', ends); g.setAttribute('col', cols); g.instanceCount = 0;
  const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide };
  const beams = new T.Mesh(g, new T.ShaderMaterial({ ...add, uniforms: { ...uni, from }, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG }));
  const sp = new T.BufferAttribute(new Float32Array((MAX + 1) * 3), 3), sc = new T.BufferAttribute(new Float32Array((MAX + 1) * 3), 3), sg = new T.BufferGeometry(); sg.setAttribute('position', sp); sg.setAttribute('col', sc); sg.setIndex(Array.from({ length: MAX - 1 }, (_, i) => [0, i + 1, i + 2]).flat());
  const sheet = new T.Mesh(sg, new T.ShaderMaterial({ ...add, uniforms: { ...uni, from }, vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG }));
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(MAX * 3), 3)); dg.setAttribute('color', new T.BufferAttribute(new Float32Array(MAX * 3), 3));
  const dots = new T.Points(dg, new T.PointsMaterial({ size: SPOT.size, vertexColors: true, ...add, side: T.FrontSide, map: dot() }));
  const group = new T.Group(); group.add(beams, sheet, dots); for (const o of group.children) { o.frustumCulled = false; o.renderOrder = 5; } scene.add(group);
  function dot() { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!, r = x.createRadialGradient(16, 16, 0, 16, 16, 16); for (const [at, grey] of SPOT.stops) r.addColorStop(at, grey); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); }

  let room: LaserRoom | undefined, turned = 0, then = 0, last = '';
  function stage(s: Stage) { room = laserRoom(s); if (room) from.value.copy(room.from); }
  function update(L: LaserSettings, t: number, night: number, height: number, show: boolean) {
    turned = turnFurther(last === L.pattern ? turned : 0, turnOf(L), t - then); then = t; last = L.pattern; // it adds up, so nothing jumps when somebody moves the slider
    const on = L.on && show && room; group.visible = !!on; if (!on) return; const light = laserLight(L, night), flat = isSheet(L.pattern), now = beamsNow(L, t, room!, turned), P = dg.attributes.position, C = dg.attributes.color, k = flat ? 1 : 1.5;
    uni.t.value = t; uni.res.value.set(1, height); uni.dust.value = light.dust; beams.visible = !flat; sheet.visible = flat; sp.setXYZ(0, from.value.x, from.value.y, from.value.z);
    now.forEach(({ end: e, stops, color: c }, i) => {
      if (flat) { sp.setXYZ(i + 1, e.x, e.y, e.z); sc.setXYZ(i + 1, c.r, c.g, c.b); if (!i) sc.setXYZ(0, c.r, c.g, c.b); } else { ends.setXYZ(i, e.x, e.y, e.z); cols.setXYZ(i, c.r * k, c.g * k, c.b * k); }
      const h = stops ? light.spots : 0; P.setXYZ(i, e.x, e.y + .02, e.z); C.setXYZ(i, (c.r + .1) * h, (c.g + .1) * h, (c.b + .1) * h); });
    g.instanceCount = flat ? 0 : now.length; dg.setDrawRange(0, now.length); for (const a of [ends, cols, sp, sc, P, C]) a.needsUpdate = true;
  }
  return { stage, update };
}
