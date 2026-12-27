// The smoke ring cannon at work: a button in the Lights panel shoots one ring across the dance floor. How fast and how far a real one flies is not known; this only shows the idea.
import type { MakeExtra } from '@stage/viewer'
import * as T from 'three'
import { CANNON } from '../stages/main-stage/pieces.ts'

const RINGS = 5, LIFE = 6.5, REST = .35 // how many at once, how long one lasts, and the least time between two, in seconds

export const smokeRings: MakeExtra = (scene, noise) => {
  const group = new T.Group(), aim = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), CANNON.to), colour = { value: new T.Color() }; scene.add(group)
  const rings = Array.from({ length: RINGS }, () => {
    const u = { light: colour, noise, age: { value: LIFE }, fat: { value: .1 }, size: { value: .3 }, chance: { value: 0 } }
    const o = new T.Mesh(new T.TorusGeometry(1, 1, 14, 72), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.FrontSide,
      vertexShader: 'uniform float fat,size,age;varying vec3 n,v;varying vec2 q;void main(){q=uv;float a=uv.x*6.283185,b=uv.y*6.283185;vec3 d=vec3(cos(a),sin(a),0.),k=d*cos(b)+vec3(0.,0.,sin(b));float w=1.+.12*sin(a*3.+age*1.4)*age*.2;vec3 p=d*size*w+k*fat;n=normalMatrix*k;vec4 e=modelViewMatrix*vec4(p,1.);v=-e.xyz;gl_Position=projectionMatrix*e;}',
      fragmentShader: `uniform vec3 light;uniform sampler2D noise;uniform float age,chance;varying vec3 n,v;varying vec2 q;void main(){float e=max(dot(normalize(n),normalize(v)),0.),s=texture2D(noise,vec2(q.x*2.+chance,q.y*.5-age*.22)).r,a=pow(e,1.6)*smoothstep(.12,.75,s+.28)*smoothstep(0.,.25,age)*(1.-smoothstep(${(LIFE * .45).toFixed(2)},${LIFE.toFixed(2)},age))*.72;gl_FragColor=vec4(light*(.6+.6*s),a);}` }))
    o.visible = false; o.frustumCulled = false; o.quaternion.copy(aim); o.renderOrder = 2; group.add(o); return { o, u }
  })
  return ({ scene: page, $, css }) => {
    let next = 0, since = REST, every = 0, wait = 0
    const shoot = () => { if (since < REST || page.hidden.has('Smoke ring cannon')) return; since = 0; const { o, u } = rings[next++ % RINGS]; u.age.value = 0; u.chance.value = Math.random(); o.visible = true }
    css('#smoke{display:grid;padding-bottom:4px}#smoke button{min-height:44px;border-radius:12px;font-weight:700}')
    $('quick').insertAdjacentHTML('beforeend', '<div id="smoke"><button type="button" title="Shoots a ring of smoke across the dance floor">Smoke ring</button></div>'); $('smoke').firstChild.onclick = shoot
    return {
      shoot, demoCue(cue) { every = cue.smoke ? 3.2 : 0; wait = .8; return cue.smoke ? 'smoke rings' : undefined }, demoEnds() { every = 0 },
      update(dt) {
        since += dt; if (every && (wait -= dt) <= 0) { wait = every; shoot() }
        const { hemi, key, zoneLight } = page; colour.value.copy(hemi.color).multiplyScalar(hemi.intensity * .32).add(new T.Color(key.color).multiplyScalar(key.intensity * .1)); for (const z of zoneLight) { colour.value.r += z.x * .5; colour.value.g += z.y * .5; colour.value.b += z.z * .5 }
        for (const { o, u } of rings) { if (!o.visible) continue; const t = u.age.value += dt; if (t > LIFE) { o.visible = false; continue } o.position.copy(CANNON.from).addScaledVector(CANNON.to, 10.5 * (1 - Math.exp(-t * .42))); u.size.value = .2 + .75 * (1 - Math.exp(-t * .45)); u.fat.value = .05 + .16 * (1 - Math.exp(-t * .4)) }
      },
    }
  }
}
