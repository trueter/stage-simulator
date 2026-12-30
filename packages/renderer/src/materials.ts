// Materials: standard surfaces that also receive the LED light worked out in bake.ts.
import * as T from 'three'
import { RISE, SPIRAL_START } from '@stage/core'
import type { Textile } from '@stage/core'
import { FLAME } from './candles.ts'
import { BODY_GLSL } from './crowd.ts'
import { HAZE, hazeUniforms } from './haze.ts'
import { SPOTS } from './mirror-shader.ts'
import { GROUND_FLAT, GROUND_HEAD, GROUND_PAINT, NO_ROAD_GLSL, ROAD_GLSL } from './ground-shader.ts'
import { SEA_GLSL } from './sea-shader.ts'
import { CLEAN } from './sky-shaders.ts'
import { TENT_CLOTH, TENT_PAINT, TENT_VIDEO } from './tent-shader.ts'
import { brushes, galaxyTexture, noiseTexture } from './textures.ts'
import type { Brushes, Textures } from './textures.ts'

/**
 * How a surface shows light: '' only receives it. glow, soft and fill shine in the colour of their own light, petal shows an LED spiral
 * through the cloth, cloud glows from below, tent takes the projection. flag is thin cloth that hangs from its own LED; ink shines in its
 * own colours wherever black light falls on it. ground, sea, growth and crowd belong to the page itself.
 */
export type Kind = '' | 'glow' | 'soft' | 'fill' | 'petal' | 'cloud' | 'tent' | 'flag' | 'ink' | 'ground' | 'sea' | 'growth' | 'crowd'
export interface MaterialTools {
  lit(options: T.MeshStandardMaterialParameters, kind?: Kind): T.Material;
  /** A copy of a texture, repeated x by y times. */
  repeat(texture: T.Texture, x: number, y: number): T.Texture;
  /** The general textures (wood, planks, cloth, sand, sandBump) and those the stage painted. */
  textures: Textures;
}
/** What only the page knows about a stage: textures, materials and reflections. */
export interface Look {
  paint?(brushes: Brushes): Textures;
  materials?: Record<string, (tools: MaterialTools, color: number) => T.Material>;
  /** Materials that throw a shadow, besides the general ones. */
  shadows?: string[];
  /** What a mirror ball shows of the light zones uC[0] to uC[7]. BACK(zone, x, y, z, sharpness, strength) adds one reflection in that direction. Read as GLSL here and as HLSL by the Unreal app, so only what both know: numbers, c, uC, h2 and w, the place on the stage. */
  mirrors?: string;
}

export function createUniforms() {
  const F = hazeUniforms()
  const skyU = { ...F, zen: { value: new T.Vector3() }, nearC: { value: new T.Vector3() }, farC: { value: new T.Vector3() }, sunC: { value: new T.Vector3() }, sunD: { value: new T.Vector3(0, 1, 0) }, moonD: { value: new T.Vector3(0, 1, 0) }, sunI: { value: 0 }, night: { value: 0 }, clouds: { value: .55 }, drift: { value: 0 }, toGal: { value: new T.Matrix3() }, milky: { value: 0 }, galT: { value: galaxyTexture() }, clear: { value: 1 }, green: { value: 0 }, snow: { value: 0 }, noiseT: { value: noiseTexture() } }
  F.hazeN.value = skyU.noiseT.value
  const U = { ...F, uFolk: { value: null as T.Texture | null }, uShow: { value: 0 }, uC: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uPix: { value: null as T.Texture | null }, uGlow: { value: 1 }, uUnder: { value: new T.Color() }, uProj: { value: 0 }, uP: { value: [new T.Color(), new T.Color(), new T.Color()] }, uT: { value: 0 }, uHit: { value: -1 }, uCloth: { value: new T.Vector4(1, 0, 0, 0) }, uCan: { value: new T.Vector3() }, uTurns: { value: 5 }, uBall: { value: [new T.Vector3(), new T.Vector3()] }, uBallC: { value: new T.Vector3() }, uSpin: { value: 0 } }
  /** The sea round an island: the two islands, sun or moon, its light, and what burns in the sky: where, how wide and how bright, see SeaFire. */
  const sea = { isles: { value: [new T.Vector3(0, 0, -1e6), new T.Vector3(0, 0, -1e6)] }, keyC: { value: new T.Vector3() }, keyD: { value: new T.Vector3(0, 1, 0) }, fires: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 1, 0, 1)) }, burns: { value: [0, 1, 2, 3].map(() => new T.Vector2()) } }
  return { F, skyU, U, sea }
}
export type Uniforms = ReturnType<typeof createUniforms>

export const FETCH = 'vec3 px(float i){return i<0.?vec3(0.):pow(texelFetch(uPix,ivec2(int(i+.5)%64,int(i+.5)/64),0).rgb,vec3(2.2));}'

export function createMaterials({ skyU, U, sea }: Uniforms, streets: { uniforms: Record<string, T.IUniform> } | null, look: Look, paint: Record<string, number>, textures: () => Textures) {
  function lit(o: T.MeshStandardMaterialParameters & { side?: T.Side }, kind: Kind = '', bends = { name: 'people', glsl: BODY_GLSL, uniforms: {} as Record<string, T.IUniform> }) {
    const m = new T.MeshStandardMaterial({ roughness: .85, ...o })
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, bends.uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${kind === 'crowd' ? '' : 'attribute vec4 aE0,aE1;attribute vec2 aSky;attribute float aPx;'}uniform vec3 uCan;uniform vec3 uC[8];uniform sampler2D uPix;varying vec3 vLed,vGlow,vW;varying float vSky;${kind === 'petal' ? 'attribute float aSp;varying vec2 vSp;' : ''}${FETCH}${kind === 'crowd' ? bends.glsl : ''}`)
      .replace('#include <beginnormal_vertex>', kind === 'crowd' ? 'vec3 pp,pn;person(position,normal,pp,pn);vec3 objectNormal=pn;' : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLed=uC[0]*aE0.x+uC[1]*aE0.y+uC[2]*aE0.z+uC[3]*aE0.w+uC[4]*aE1.x+uC[5]*aE1.y+uC[6]*aE1.z+uC[7]*aE1.w+uCan*aSky.y;${kind === 'flag' ? 'vLed*=.25;' : ''}vSky=aSky.x;vGlow=px(aPx);${kind === 'petal' ? 'vSp=vec2(aPx,aSp);' : ''}
      ${kind === 'crowd' ? 'transformed=pp;{vec3 on=pn;on/=length(on)+1e-4;vLed*=.16+1.5*pow(max(dot(on,vec3(0.,.33,-.944)),0.),1.4)+.3*max(on.y,0.);}' : ''}
      vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvW=(modelMatrix*wp).xyz;`)
      if (kind === 'ground') { s.uniforms.noiseT = skyU.noiseT; if (streets) Object.assign(s.uniforms, streets.uniforms); s.fragmentShader = GROUND_HEAD + (streets ? ROAD_GLSL : NO_ROAD_GLSL) + s.fragmentShader.replace('#include <map_fragment>', GROUND_PAINT).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + GROUND_FLAT) }
      if (kind === 'crowd') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=vCol;')
      if (kind === 'growth') s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway;uniform float uWT;varying float vShines;').replace('vec4 wp=vec4(transformed,1.);', `float turn=-aSway-2.,air=aSway-2.,k=fract(air+uWT/${RISE.seconds}.);vShines=air>-.5?smoothstep(0.,.03,k)*(1.-smoothstep(.75,1.,k)):turn>-.5?.14+.86*pow(.5+.5*cos(6.28318*(turn-uWT*.3)),3.):max(-aSway,0.);if(air>-.5)transformed+=vec3(1.5*sin(uWT*.11+air*40.),(k-air)*${RISE.high}.,1.5*cos(uWT*.09+air*70.));else transformed+=max(aSway,0.)*vec3(.16*sin(uWT*.9+position.x*.5+position.z*.3),.07*sin(uWT*2.3+position.x*3.),.12*sin(uWT*.7+position.z*.6));vec4 wp=vec4(transformed,1.);`)
      if (kind === 'growth') s.fragmentShader = `varying float vShines;\n${s.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vShines*2.2;') // lanterns
      if (kind === 'sea') { // what Shaders/Sea.ush paints and mirrors
        const { noiseT, zen, nearC, farC, sunD } = skyU; Object.assign(s.uniforms, sea, { noiseT, zen, nearC, farC, sunD })
        s.fragmentShader = `#define saturate(a) clamp(a,0.,1.)\nuniform sampler2D noiseT;uniform vec3 zen,nearC,farC,sunD,isles[2],keyC,keyD;uniform vec4 fires[4];uniform vec2 burns[4];\n${SEA_GLSL}\n${s.fragmentShader}`
          .replace('#include <map_fragment>', 'float away=length(vViewPosition);vec4 sea=SeaPaint(noiseT,texture2D(map,vMapUv).rgb,max(SeaLand(vW.xz,isles[0]),SeaLand(vW.xz,isles[1])),vW.xz,uWT,away);vec3 seaWay=normalize(vW-cameraPosition),seaUp=SeaWaves(noiseT,vW.xz,uWT,away);float mirrors=SeaMirrors(seaWay,seaUp)*sea.a;diffuseColor.rgb=sea.rgb*(1.-mirrors);')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,max(sea.a,smoothstep(7.,34.,away))));')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(mirrors>0.){vec3 up=SeaBounce(seaWay,seaUp),c=SeaSky(up,zen,nearC,farC,sunD,keyD,keyC);for(int i=0;i<8;i++)c+=SeaGlint(vW,up,uHp[i],uHc[i]);for(int i=0;i<4;i++)c+=SeaFire(up,fires[i],burns[i].x,burns[i].y);totalEmissiveRadiance+=c*mirrors;}')
      }
      s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb=min(clean(gl_FragColor.rgb+haze(cameraPosition,vW)),24.);' /* a bump map can give no number or an endless one at the edge of a triangle, and the glow would make a white flash of that one pixel */).replace('#include <common>', `#include <common>
      ${CLEAN}${HAZE}${kind === 'crowd' ? 'varying vec3 vCol,vLamp;' : ''}
      uniform vec4 uCloth;uniform vec3 uUnder,uP[3];uniform float uGlow,uProj,uT;varying vec3 vLed,vGlow,vW;varying float vSky;
      ${kind === 'petal' ? `varying vec2 vSp;uniform sampler2D uPix;uniform float uTurns,uHit;${FETCH}
      vec3 spiral(vec2 q){float first=floor(vSp.x+.5),n=floor(vSp.y+.5),th=fract(atan(q.y,q.x+1e-5)/6.283185+1.),ro=length(q)*cos((fract(th*8.)-.5)*.785398)/.92388,r0=${SPIRAL_START.toFixed(3)},nf=(ro/.97-r0)/(1.-r0)*uTurns-th;vec3 c=vec3(0.);
        for(int i=-1;i<3;i++){float k=floor(nf)+float(i);float u=(k+th)/uTurns;if(u<0.||u>1.)continue;float d=nf-k,s=(r0*u+(1.-r0)*u*u*.5)/(r0+(1.-r0)*.5)*n-.5,j=floor(s),e=smoothstep(.25,.75,s-j);
          c+=mix(px(first+clamp(j,0.,n-1.)),px(first+clamp(j+1.,0.,n-1.)),e)*(exp(-d*d*13.)*1.5+exp(-d*d*1.6)*.2);}
        return abs(uHit-first)<.5?c+.5:c;}` : ''}
      ${SPOTS}
      float nn(vec3 p){return sin(p.x+sin(p.y*1.7+1.3))*sin(p.y*1.1+sin(p.z*1.3))*sin(p.z+sin(p.x*1.9));}`)
      .replace('#include <lights_fragment_end>', `irradiance=irradiance*vSky+vLed+uUnder*(1.-vSky);
      ${kind === 'tent' ? `irradiance+=directionalLights[0].color*max(dot(-normal,directionalLights[0].direction),0.)*${TENT_CLOTH};` : ''}
      ${kind === 'cloud' ? 'irradiance+=directionalLights[0].color*.12;' : ''}
      #include <lights_fragment_end>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(uBallC.x+uBallC.y+uBallC.z>.004)totalEmissiveRadiance+=dots(vW,inverseTransformDirection(normal,viewMatrix))*(diffuseColor.rgb+.03);
      ${kind === 'crowd' ? 'totalEmissiveRadiance+=vLamp*uGlow*.95;' : ''}
      ${kind === 'glow' ? 'totalEmissiveRadiance+=mix(vec3(dot(vGlow,vec3(.4))),vGlow,.55)*(diffuseColor.rgb+.04)*uGlow;' : ''}
      ${kind === 'petal' ? 'vec3 sg=spiral(vMapUv*2.-1.);totalEmissiveRadiance+=sg*(diffuseColor.rgb*.8+.2)*uGlow*(gl_FrontFacing?.85:.6);' : ''}
      ${kind === 'soft' ? 'totalEmissiveRadiance+=mix(vec3(dot(vGlow,vec3(.4))),vGlow,.6)*pow(diffuseColor.rgb,vec3(1.3))*uGlow*.3;' : ''}
      ${kind === 'fill' ? 'totalEmissiveRadiance+=vGlow*uGlow*.6;' : ''}
      ${kind === 'flag' ? `{float d=1.-vMapUv.y;vec3 g=vGlow*uGlow*.36;totalEmissiveRadiance+=g*(diffuseColor.rgb+.02)*(uCloth.x*(.3+1.1*exp(-d*2.4))+uCloth.y+uCloth.z*(.25+1.1*exp((d-1.)*2.4)));
        if(uCloth.w>0.){float ink=clamp(1.-dot(diffuseColor.rgb,vec3(.4)),0.,1.);totalEmissiveRadiance+=uCloth.w*(g*ink*3.2+vec3(.1,.04,.5)*max(vGlow.r,max(vGlow.g,vGlow.b))*uGlow*(1.-ink)*.22);}}` : ''}
      ${kind === 'ink' ? 'totalEmissiveRadiance+=pow(diffuseColor.rgb,vec3(1.25))*max(vGlow.r,max(vGlow.g,vGlow.b))*uGlow*.5;' : ''}
      ${kind === 'cloud' ? `vec3 cn=normalize(cross(dFdx(vW),dFdy(vW)));vec3 wn=inverseTransformDirection(normal,viewMatrix);float low=smoothstep(.75,-.9,wn.y),k=.5+.5*nn(vW*9.);
        totalEmissiveRadiance+=vGlow*uGlow*(.04+1.9*low*low)*(.35+.9*k*k)+dot(vGlow,vec3(.4))*uGlow*vec3(.16,.09,.24)*(1.-low)*(.6+.4*k);diffuseColor.rgb*=.86+.14*nn(vW*21.);` : ''}
      ${kind === 'tent' ? `if(uProj>.001&&gl_FrontFacing){${TENT_VIDEO}totalEmissiveRadiance+=c*uProj*diffuseColor.rgb;}` : ''}`)
    }
    m.customProgramCacheKey = () => `stage-${kind}${kind === 'crowd' ? `-${bends.name}` : ''}`; m.userData.kind = kind; return m
  }
  let X: Textures; const made: Record<string, T.Material> = {}
  const repeat = (tex: T.Texture, x: number, y: number) => { const k = tex.clone(); k.repeat.set(x, y); k.needsUpdate = true; return k }
  function create(name: string): T.Material {
    const c = paint[name] ?? 0xffffff; if (name === 'crowd') return lit({ roughness: .9, side: T.DoubleSide }, 'crowd')
    if (!X) { X = textures(); Object.assign(X, look.paint?.(brushes)) }
    const own = look.materials?.[name]; if (own) return own({ lit, repeat, textures: X }, c)
    switch (name) {
      case 'wood': return lit({ color: 0xffffff, map: X.wood, bumpMap: X.wood, bumpScale: 1.2, roughness: .72 })
      case 'wood_dark': return lit({ color: 0x8a6a58, map: X.wood, bumpMap: X.wood, bumpScale: 1.2, roughness: .8 })
      case 'tent': return lit({ color: TENT_PAINT, map: X.cloth, side: T.DoubleSide, roughness: .95 }, 'tent')
      case 'floor': return lit({ map: X.sand, bumpMap: X.sandBump, bumpScale: .4, roughness: 1 }, 'ground')
      case 'sea': return lit({ map: X.sand, bumpMap: X.sandBump, bumpScale: .4, roughness: 1 }, 'sea')
      case 'growth': return lit({ vertexColors: true, side: T.DoubleSide, roughness: .8 }, 'growth')
      case 'deck': return lit({ map: X.planks, bumpMap: X.planks, bumpScale: 1.5, roughness: .75 })
      case 'flame': return new T.MeshBasicMaterial({ color: new T.Color(...FLAME), fog: false })
      case 'cloud': return lit({ color: 0xf3ecf4, roughness: 1 }, 'cloud')
      case 'speaker': return lit({ color: 0x4a4346, map: repeat(X.sandBump, 2, 2), roughness: .75 })
      case 'grille': return lit({ color: 0x3a3538, map: repeat(X.cloth, 3, 3), roughness: .6, metalness: .3 })
      case 'person': return lit({ color: 0x3a2f38, roughness: 1 })
      case 'gear': case 'steel': case 'laser_glass': return lit({ color: name === 'laser_glass' ? c : 0x3c383c, roughness: .42, metalness: .4 })
      default: return lit({ color: c })
    }
  }
  /** For others who move like the people, many from one shape. glsl: what BODY_GLSL has, a function person() that says where a corner is and which way it faces, and that fills aE0, aE1, aSky, aPx, vCol and vLamp. */
  const moved = (name: string, glsl: string, uniforms: Record<string, T.IUniform>) => lit({ roughness: .9, side: T.DoubleSide }, 'crowd', { name, glsl, uniforms })
  const textiles = new Map<Textile, T.Material>()
  /** The carpet of a theme. */
  function textile(its: Textile): T.Material {
    const known = textiles.get(its); if (known) return known
    const from = its.pixels(), map = brushes.canvas(its.wide, its.high, (g, w, h) => brushes.pixels(g, w, h, (x, y) => { const i = (y * w + x) * 3; return [from[i], from[i + 1], from[i + 2]] })), made = lit({ map, roughness: 1 }); textiles.set(its, made); return made
  }
  return { lit, moved, textile, get: (name: string) => made[name] ??= create(name) }
}
export type Materials = ReturnType<typeof createMaterials>
