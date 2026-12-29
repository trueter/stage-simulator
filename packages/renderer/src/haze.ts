// Haze: the light that dust in the air throws towards the eye, worked out with a formula for eight lights. No extra pass and no stepping through the air.
import * as T from 'three'

/** Each light zone becomes one or two points that glow in the dust and in the sea. points: x, y, z, share and zone of every light, as from lightPoints. w: how much light it is. */
export interface HazeLight { zone: number; w: number; x: number; y: number; z: number }
export function hazeLights(points: number[][], zones: { haze?: unknown }[]): HazeLight[] {
  const by: Record<string, HazeLight> = {}; for (const [x, y, z, w, zone] of points) { const { haze } = zones[zone]; if (!haze) continue; const c = by[zone + (haze === 'split' ? x < 0 ? 'l' : 'r' : '')] ??= { zone, w: 0, x: 0, y: 0, z: 0 }; c.w += w; c.x += x * w; c.y += y * w; c.z += z * w }
  return Object.values(by).slice(0, 7).map(({ zone, w, x, y, z }) => ({ zone, w, x: x / w, y: y / w, z: z / w }))
}

const eight = () => Array.from({ length: 8 }, () => new T.Vector3())
/** Strength, places and colours of the eight lights, the drifting time and the noise. */
export const hazeUniforms = () => ({ uHz: { value: 0 }, uHp: { value: eight() }, uHc: { value: eight() }, uWT: { value: 0 }, hazeN: { value: null as T.Texture | null } })
export const HAZE = `uniform float uHz,uWT;uniform vec3 uHp[8],uHc[8];uniform sampler2D hazeN;
vec3 haze(vec3 eye,vec3 at){if(uHz<1e-5)return vec3(0.);vec3 d=at-eye;float L=max(length(d),1e-3);d/=L;L=min(L,40.);vec3 s=vec3(0.);
  for(int i=0;i<8;i++){vec3 q=eye-uHp[i];float b=dot(d,q),h=sqrt(max(dot(q,q)-b*b,0.)+.25);s+=uHc[i]*atan(L*h,h*h+b*(L+b))/(h*(1.+.45*h));}
  vec3 a=eye+d*min(L,3.5),c=eye+d*min(L,9.);float n=texture2D(hazeN,vec2(a.x+a.z*.6,a.y*1.5+a.z*.3)*.045+vec2(uWT*.008,uWT*.002)).r*.5+texture2D(hazeN,vec2(c.x+c.z*.5,c.y*1.6-c.z*.4)*.03-vec2(uWT*.005,0.)).r*.5;
  return s*uHz*(.35+2.1*n*n);}` // the noise makes the dust drift in clouds
/** Adds haze to a shader that ends with clean(c). at: the point the eye looks at. */
export const hazy = (f: string, at: string) => { const a = 'gl_FragColor=vec4(clean(c),1.);'; if (!f.includes(a)) console.error('sky shader has changed: check the haze'); return f.replace('void main()', HAZE + '\nvoid main()').replace(a, `c+=haze(cameraPosition,${at});${a}`) }
