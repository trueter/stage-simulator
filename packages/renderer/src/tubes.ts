// Neon tubes, one mesh per group: every pixel of a strip shows on its own.
import * as T from 'three'
import { outline } from '@stage/core'
import type { Stage } from '@stage/core'
import { FETCH } from './materials.ts'
import type { Uniforms } from './materials.ts'

export const tubeMaterial = (U: Uniforms['U']) => new T.ShaderMaterial({ uniforms: U, vertexShader: 'attribute vec3 rng;varying vec3 r;varying float u;varying vec3 n,v;void main(){r=rng;u=uv.x;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform sampler2D uPix;uniform vec4 uCloth;uniform float uGlow,uHit;varying vec3 r;varying float u;varying vec3 n,v;${FETCH}
  void main(){float q=clamp(u*r.y,0.,r.y-.001)-.5,i=floor(q),f=smoothstep(.3,.7,q-i);vec3 c=mix(px(r.x+max(i,0.)),px(r.x+min(i+1.,r.y-1.)),f);
  float near=abs(q-floor(q+.5)),fine=clamp(1.5-fwidth(q)*2.,0.,1.);c*=mix(1.,.12+3.4*exp(-near*near*34.),min(r.z,1.)*fine);if(r.z>1.5)c*=uCloth.x; // a dot at the middle of each pixel, as long as the dots are far enough apart on the screen
  float e=pow(max(dot(normalize(n),normalize(v)),0.),1.5),l=max(c.r,max(c.g,c.b));if(abs(uHit-r.x)<.5)c=mix(c,vec3(1.),.7)+.3;
  gl_FragColor=vec4(c*uGlow*(.55+.6*e)+l*l*uGlow*.1*e+vec3(.035,.032,.03),1.);}` })

export function addTubes(root: T.Group, st: Stage, material: T.Material) {
  const tubes: Record<string, T.BufferGeometry[]> = {}
  for (const f of st.fixtures) { const { stub, step, dots, radius = f.wrap ? .017 : f.run ? .02 : .016 } = f.tube ?? {}, list = f.kind === 'line' ? [outline(f), ...f.copy ? [outline({ pts: f.copy, closed: f.closed })] : []] : f.paths ?? (stub ? [[f.pts[0], f.pts[0].clone().add(new T.Vector3(0, .07, 0))]] : [])
    for (const q of list) { const c = new T.CurvePath<T.Vector3>(); for (let i = 1; i < q.length; i++) c.add(new T.LineCurve3(q[i - 1], q[i])); const straight = f.corners || f.closed, g = new T.TubeGeometry(c, step ? Math.ceil(f.len / step) : straight ? (q.length - 1) * (f.wrap ? 2 : 10) : Math.max(6, q.length * 2), radius, 7), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = f.first!; a[i * 3 + 1] = f.kind === 'line' ? f.px : 1; a[i * 3 + 2] = !dots ? 0 : f.role === 'flag' ? 2 : 1 /* a strip over flags goes dark when something else lights them */ } g.setAttribute('rng', new T.BufferAttribute(a, 3)); (tubes[f.group] ??= []).push(g) } }
  for (const k in tubes) { const gs = tubes[k], g = new T.BufferGeometry(), nv = gs.reduce((a, b) => a + b.attributes.position.count, 0), ix: number[] = []; for (const [a, s] of [['position', 3], ['normal', 3], ['uv', 2], ['rng', 3]] as const) { const out = new Float32Array(nv * s); let p = 0; for (const b of gs) { out.set(b.attributes[a].array, p); p += b.attributes[a].array.length } g.setAttribute(a, new T.BufferAttribute(out, s)) } let b0 = 0; for (const b of gs) { for (const i of b.index!.array) ix.push(i + b0); b0 += b.attributes.position.count } g.setIndex(ix); const o = new T.Mesh(g, material); o.userData.group = k; root.add(o) }
}
