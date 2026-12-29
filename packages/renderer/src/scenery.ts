// Everything round the stage: sky, stars, mountains, dry grass, dust and the view from high up.
import * as T from 'three'
import { GRASS, grass, GRASS_WIDE, growthOf, starList } from '@stage/core'
import type { Sky, Streets, Theme } from '@stage/core'
import type { Bake } from './bake.ts'
import { HAZE, hazy } from './haze.ts'
import type { Uniforms } from './materials.ts'
import { HILL_FRAG, HILL_VERT, SKY_FRAG, SKY_VERT } from './sky-shaders.ts'

export function roundDot() { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!, r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#bbb'); r.addColorStop(1, '#000'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c) }

export function skyDome(scene: T.Scene, skyU: Uniforms['skyU']) {
  const dome = new T.Mesh(new T.SphereGeometry(400, 32, 20), new T.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: hazy(SKY_FRAG, 'cameraPosition+normalize(d)*60.'), side: T.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = -2; scene.add(dome); return dome
}

export function starField(scene: T.Scene, dot: T.Texture) { // they turn with the sky
    const put = (p: number[], c: number[], size: number) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const o = new T.Points(g, new T.PointsMaterial({ size: size * Math.min(devicePixelRatio || 1, 2), sizeAttenuation: false, map: dot, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); o.renderOrder = -1; o.frustumCulled = false; return o }
    const o = new T.Group(); for (const { size, at, colour } of starList()) o.add(put(at.map(v => v * 380), colour, size))
    o.matrixAutoUpdate = false; scene.add(o); return o
}

/** The outline of the mountains. */
export function hillShape(sky: Sky) { const { pos, inf, ix } = sky.mountains(), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('inf', new T.Float32BufferAttribute(inf, 4)); g.setIndex(ix); return g }
export function hills(scene: T.Scene, skyU: Uniforms['skyU'], sky: Sky) { // the skyline, always far away
    const o = new T.Mesh(hillShape(sky), new T.ShaderMaterial({ uniforms: skyU, vertexShader: HILL_VERT, fragmentShader: hazy(HILL_FRAG, 'cameraPosition+normalize(w)*60.'), side: T.DoubleSide })); o.frustumCulled = false; scene.add(o); return o
}

export function tufts(scene: T.Scene, F: Uniforms['F'], streets: Streets | null) { // dry grass on the plain
    const { at, facing, shade, tufts } = grass(streets), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(facing, 3)); g.setAttribute('color', new T.Float32BufferAttribute(shade.flatMap(k => GRASS.map(v => v * k)), 3))
    const o = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), tufts.length), m = new T.Matrix4(), q = new T.Vector3()
    tufts.forEach(([x, z, turn, k], i) => o.setMatrixAt(i, m.makeRotationY(turn).scale(q.set(k * GRASS_WIDE, k, k * GRASS_WIDE)).setPosition(x, 0, z)))
    o.material.onBeforeCompile = s => { Object.assign(s.uniforms, F); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWt;' + HAZE).replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb+=haze(cameraPosition,vWt);') }
    o.frustumCulled = false; scene.add(o); return o
}

/** Palm trees and podiums of a theme. Those that stand far from the lights get them from further away than the rest of the stage, or they would be black at night. */
export function growth(theme: Theme, material: T.Material, bake: Bake) {
  const { at, facing, colour, sway, piece } = growthOf(theme), n = sway.length, g = new T.BufferGeometry(), E0 = new Float32Array(n * 4), E1 = new Float32Array(n * 4), S = new Float32Array(n * 2), o = new Float32Array(10), sum = new Float32Array(10)
  for (let i = 0; i < n;) { // corners of one piece follow each other
    const c = [0, 0, 0]; let j = i; for (; j < n && piece[j] === piece[i]; j++) for (let k = 0; k < 3; k++) c[k] += at[j * 3 + k]; sum.fill(0)
    for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { bake(c[0] / (j - i), c[1] / (j - i), c[2] / (j - i), x, y, z, o, true, 900); for (let k = 0; k < 10; k++) sum[k] += o[k] / 3 }
    for (let q = i; q < j; q++) { E0.set(sum.subarray(0, 4), q * 4); E1.set(sum.subarray(4, 8), q * 4); S[q * 2] = 1; S[q * 2 + 1] = sum[9] }
    i = j
  }
  for (const [name, a, size] of [['position', at, 3], ['normal', facing, 3], ['color', colour, 3], ['aSway', sway, 1], ['aE0', E0, 4], ['aE1', E1, 4], ['aSky', S, 2], ['aPx', new Float32Array(n).fill(-1), 1]] as const) g.setAttribute(name, new T.BufferAttribute(new Float32Array(a), size))
  const mesh = new T.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; return mesh
}

export function airDust(scene: T.Scene, dot: T.Texture) {
  const p = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { p[i * 3] = (Math.random() - .5) * 18; p[i * 3 + 1] = Math.random() * 4.2 + .1; p[i * 3 + 2] = Math.random() * 17 - 5 } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.PointsMaterial({ size: .02, map: dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), o = new T.Points(g, m); o.frustumCulled = false; scene.add(o)
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize*=smoothstep(.2,1.1,-mvPosition.z);\n#include <logdepthbuf_vertex>') } // a grain right in front of the camera would fill the picture with white
  return o
}

// High up over the whole site: more ground, thinner haze, a marker on the stage, and no sky, since the hills and stars stand only a few hundred metres off
export function farGround(scene: T.Scene, ground: T.Material) {
  const g = new T.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), n = 4; for (const [k, s] of [['aE0', 4], ['aE1', 4], ['aSky', 2], ['aPx', 1]] as const) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s).map((_, i) => k === 'aSky' ? 1 - i % 2 : k === 'aPx' ? -1 : 0), s)); const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * 1800, u.getY(i) * 1800); const o = new T.Mesh(g, ground); o.position.y = -.6; scene.add(o); return o
}
export function marker(scene: T.Scene, label: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!; x.font = '600 62px system-ui,sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ff7a2e'; x.beginPath(); x.roundRect(66, 20, 380, 116, 58); x.fill(); x.beginPath(); x.moveTo(222, 134); x.lineTo(290, 134); x.lineTo(256, 246); x.fill(); x.fillStyle = '#250c02'; x.fillText(label, 256, 100); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
  const o = new T.Sprite(new T.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true, fog: false, toneMapped: false })); o.center.set(.5, .04); o.scale.set(.21, .105, 1); o.renderOrder = 9; o.visible = false; scene.add(o); return o
}
/** A ring that stands round one light, in front of everything and always of the same size on the screen. */
export function ring(scene: T.Scene) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; for (const [colour, width] of [['#1a0914', 18], ['#fff', 9]] as const) { x.strokeStyle = colour; x.lineWidth = width; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke() }
  const o = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false })); o.scale.setScalar(.055); o.renderOrder = 8; o.visible = false; scene.add(o); return o
}
