// Cats that fly with a rainbow behind them, and bunnies that hop, between the people, or happy coconuts with the Thai theme. The Unreal app has the same ones: how they look is in animal-shapes.ts, how they move in animal-moves.ts, and animal-shader.ts is made from its shader.
import * as T from 'three'
import { busy } from '@stage/renderer/crowd'
import type { MakeExtra } from '@stage/viewer'
import { herd as makeHerd, CELLS, LIT, MOST } from './animal-moves.ts'
import type { Beach, Herd } from './animal-moves.ts'
import { ANIMALS, covered, joined, wornBy } from './animal-shapes.ts'
import { ANIMALS_GLSL } from './animal-shader.ts'
import { themes } from '../stages/why-not/themes.ts'

const BODY = `attribute vec4 part;attribute float me;uniform sampler2D herdT;varying vec3 vCol,vLamp;vec4 aE0,aE1;vec2 aSky;float aPx=-1.;
${ANIMALS_GLSL.replaceAll('saturate(', 'clamp01(').replace(/^/, 'float clamp01(float v){return clamp(v,0.,1.);}\n')}
void person(vec3 at,vec3 faces,out vec3 p,out vec3 n){FAnimalCorner c=AnimalBody(herdT,me,at,faces,part);p=c.At;n=c.Faces;vCol=AnimalPaint(herdT,me,part.y);vLamp=AnimalLamp(herdT,me,part);aE0=AnimalCell(herdT,me,${LIT});aE1=AnimalCell(herdT,me,${LIT + 1});aSky=AnimalCell(herdT,me,${LIT + 2}).xy;}`

const own = (geometry: T.BufferGeometry) => { const g = new T.InstancedBufferGeometry(); g.setIndex(geometry.index); for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a); g.setAttribute('me', new T.InstancedBufferAttribute(new Float32Array(MOST), 1)); g.instanceCount = 0; return g }

export const animals: MakeExtra = scene => {
  const group = new T.Group(), table = new T.DataTexture(new Float32Array(CELLS * MOST * 4), CELLS, MOST, T.RGBAFormat, T.FloatType), U = { herdT: { value: table }, glow: { value: 0 } }, light = new Float32Array(10); scene.add(group)
  const shapes = ANIMALS.map(({ parts }) => { const { at, facing, part, corners } = joined(parts), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(facing, 3)); g.setAttribute('part', new T.Float32BufferAttribute(part, 4)); g.setIndex(corners); return own(g) })
  // The soft shadow under them, with a hint of the light of their LEDs, as under the people. The higher one flies, the wider and fainter it is
  const feet = own(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), dark = new T.Mesh(feet, new T.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: 'attribute float me;uniform sampler2D herdT;uniform float glow;varying vec2 q;varying vec4 c;vec4 cell(int k){return texelFetch(herdT,ivec2(k,int(me+.5)),0);}void main(){q=position.xz;vec4 here=cell(13);float high=cell(7).w,thin=1./(1.+high);c=vec4(cell(4).rgb*glow*.028*thin*thin,.62*thin);gl_Position=projectionMatrix*viewMatrix*vec4(vec3(here.x,.035,here.y)+vec3(q.x,0.,q.y)*(.62+.3*high)*here.w,1.);}',
    fragmentShader: 'varying vec2 q;varying vec4 c;void main(){float r=dot(q,q),k=max(1.-r,0.);gl_FragColor=vec4(c.rgb*k*k,c.a*exp(-r*7.)*k);}',
  }))
  dark.frustumCulled = false; dark.renderOrder = 1; group.add(dark); group.visible = false

  return ({ scene: s, $, calm }) => {
    const skin = s.moved('animals', BODY, U); for (const g of shapes) { const o = new T.Mesh(g, skin); o.frustumCulled = false; o.receiveShadow = true; group.add(o) }
    const label = document.createElement('label'); label.className = 'sl'; label.innerHTML = 'Animals <input type="range" id="animals" min="0" max="1" step=".05" value="1" data-unit="%"><output for="animals"></output>'; $('l-folk').after(label)
    const input = label.querySelector('input')!; let herd: Herd | undefined, fewer = 1, beat = 0, worn = 0, isle: Beach | null = null
    return {
      animals: { group, get herd() { return herd } },
      built(stage) { const people = s.people; if (!people) return; const { spots, focus } = people.map(); herd = makeHerd(spots, focus, people, covered(stage.meshes)); herd.wear(worn); herd.settle(isle); table.image.data = herd.table },
      update(dt) {
        const wanted = +input.value * fewer, { people, cam } = s; group.visible = !!herd && !!people && wanted > 0 && !s.high; if (!herd || !people || !group.visible) return
        const crowd: [number, number][] = s.hidden.has('Crowd') || +$('folk').value === 0 ? [] : people.folk.filter(p => p?.on).map(p => [p.x, p.z]); beat = calm ? beat : s.beat
        herd.update(calm ? 0 : dt, beat, wanted * (.4 + .6 * busy(s.hour)), crowd, cam.position) // by day fewer people come, and not quite as many fewer animals
        for (let i = 0; i < MOST; i++) if (herd.all[i].on) { people.lit(herd.all[i].x, herd.all[i].z, light); herd.table.set(light, (i * CELLS + LIT) * 4) }
        if (herd.takeChanged()) for (const [k, g] of [...shapes, feet].entries()) { const me = g.attributes.me; let n = 0; for (let i = 0; i < MOST; i++) if (herd.all[i].on && (g === feet || herd.kind(i) === k)) me.array[n++] = i; g.instanceCount = n; me.needsUpdate = true }
        U.glow.value = 1.7 * s.night; table.needsUpdate = true
      },
      theme(name) { worn = wornBy(name); isle = themes.find(t => t.name === name)?.place?.isles[0] ?? null; herd?.wear(worn); herd?.settle(isle) },
      quality(q) { fewer = q.crowd },
    }
  }
}
