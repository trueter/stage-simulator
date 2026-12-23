// Materials: standard surfaces that also receive the LED light worked out in bake.ts.
import * as T from 'three';
import { SPIRAL_START } from '@stage/core';
import { BODY_GLSL } from './crowd.ts';
import { HAZE, hazeUniforms } from './haze.ts';
import { ROAD_GLSL } from './roads.ts';
import { CLEAN } from './sky-shaders.ts';
import { brushes, galaxyTexture, noiseTexture } from './textures.ts';
import type { Brushes, Textures } from './textures.ts';

/**
 * How a surface shows light: '' only receives it. glow, soft and fill shine in the colour of their own light, petal shows an LED spiral
 * through the cloth, cloud glows from below, tent takes the projection. flag is thin cloth that hangs from its own LED; ink shines in its
 * own colours wherever black light falls on it. ground and crowd belong to the page itself.
 */
export type Kind = '' | 'glow' | 'soft' | 'fill' | 'petal' | 'cloud' | 'tent' | 'flag' | 'ink' | 'ground' | 'crowd';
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
  /** GLSL: what a mirror ball shows of the light zones uC[0] to uC[7]. L(zone, direction, sharpness, strength) adds one reflection. */
  mirrors?: string;
}

export function createUniforms() {
  const F = hazeUniforms();
  const skyU = { ...F, zen: { value: new T.Vector3() }, nearC: { value: new T.Vector3() }, farC: { value: new T.Vector3() }, sunC: { value: new T.Vector3() }, sunD: { value: new T.Vector3(0, 1, 0) }, moonD: { value: new T.Vector3(0, 1, 0) }, sunI: { value: 0 }, night: { value: 0 }, clouds: { value: .55 }, drift: { value: 0 }, toGal: { value: new T.Matrix3() }, milky: { value: 0 }, galT: { value: galaxyTexture() }, clear: { value: 1 }, noiseT: { value: noiseTexture() } };
  F.hazeN.value = skyU.noiseT.value;
  const U = { ...F, uFolk: { value: null as T.Texture | null }, uShow: { value: 0 }, uC: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uPix: { value: null as T.Texture | null }, uGlow: { value: 1 }, uUnder: { value: new T.Color() }, uProj: { value: 0 }, uP: { value: [new T.Color(), new T.Color(), new T.Color()] }, uT: { value: 0 }, uHit: { value: -1 }, uCloth: { value: new T.Vector4(1, 0, 0, 0) }, uCan: { value: new T.Vector3() }, uTurns: { value: 5 }, uBall: { value: [new T.Vector3(), new T.Vector3()] }, uBallC: { value: new T.Vector3() }, uSpin: { value: 0 } };
  return { F, skyU, U };
}
export type Uniforms = ReturnType<typeof createUniforms>;

export const FETCH = 'vec3 px(float i){return i<0.?vec3(0.):pow(texelFetch(uPix,ivec2(int(i+.5)%64,int(i+.5)/64),0).rgb,vec3(2.2));}';

export function createMaterials({ F, skyU, U }: Uniforms, streets: { uniforms: Record<string, T.IUniform> } | null, look: Look, paint: Record<string, number>, textures: () => Textures) {
  function lit(o: T.MeshStandardMaterialParameters & { side?: T.Side }, kind: Kind = '') {
    const m = new T.MeshStandardMaterial({ roughness: .85, ...o });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${kind === 'crowd' ? '' : 'attribute vec4 aE0,aE1;attribute vec2 aSky;attribute float aPx;'}uniform vec3 uCan;uniform vec3 uC[8];uniform sampler2D uPix;varying vec3 vLed,vGlow,vW;varying float vSky;${kind === 'petal' ? 'attribute float aSp;varying vec2 vSp;' : ''}${FETCH}${kind === 'crowd' ? BODY_GLSL : ''}`)
      .replace('#include <beginnormal_vertex>', kind === 'crowd' ? 'vec3 pp,pn;person(position,normal,pp,pn);vec3 objectNormal=pn;' : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLed=uC[0]*aE0.x+uC[1]*aE0.y+uC[2]*aE0.z+uC[3]*aE0.w+uC[4]*aE1.x+uC[5]*aE1.y+uC[6]*aE1.z+uC[7]*aE1.w+uCan*aSky.y;${kind === 'flag' ? 'vLed*=.25;' : ''}vSky=aSky.x;vGlow=px(aPx);${kind === 'petal' ? 'vSp=vec2(aPx,aSp);' : ''}
      ${kind === 'crowd' ? 'transformed=pp;{vec3 on=pn;on/=length(on)+1e-4;vLed*=.16+1.5*pow(max(dot(on,vec3(0.,.33,-.944)),0.),1.4)+.3*max(on.y,0.);}' : ''}
      vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvW=(modelMatrix*wp).xyz;`);
      if (kind === 'ground') { s.uniforms.noiseT = skyU.noiseT; if (streets) Object.assign(s.uniforms, streets.uniforms); s.fragmentShader = 'uniform sampler2D noiseT;\n' + (streets ? ROAD_GLSL : 'vec2 roadAt(vec2 p){return vec2(0.);}\n') + s.fragmentShader.replace('#include <map_fragment>', `float gd=smoothstep(7.,34.,length(vViewPosition)),g1=texture2D(noiseT,vW.xz*.0062).r,g2=texture2D(noiseT,vW.xz*.037+.3).r,g3=texture2D(noiseT,vW.xz*.31).r;
      vec3 gc=mix(texture2D(map,vMapUv).rgb,vec3(.262,.182,.122),gd),dust=vec3(1.35,1.17,.95);diffuseColor.rgb*=gc*mix(vec3(.62,.6,.6),dust,smoothstep(.3,.72,mix(g1*.6+g2*.4,texture2D(noiseT,mat2(.8,.6,-.6,.8)*vW.xz*.0008+.17).r*.4+texture2D(noiseT,mat2(.39,.92,-.92,.39)*vW.xz*.0027).r*.35+g1*.25,smoothstep(150.,600.,length(vViewPosition)))))*(.8+.4*g3);diffuseColor.rgb*=1.-.22*smoothstep(300.,900.,length(vViewPosition));
      vec2 rd=roadAt(vW.xz+vec2(g2,g3)*1.6-.8);float close=1.-smoothstep(25.,90.,length(vViewPosition)),way=smoothstep(.2,.75,rd.x+(g3-.5)*.5*close);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.455,.315,.205),gc*1.7,.35*(1.-gd))*(.84+.32*g3)*(1.-.2*smoothstep(.25,.75,rd.y+(g3-.5)*.4)*close),way*mix(.8,1.,smoothstep(300.,900.,length(vViewPosition))));`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,max(gd,way*.6)));'); }
      if (kind === 'crowd') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=vCol;');
      s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb=min(clean(gl_FragColor.rgb+haze(cameraPosition,vW)),24.);' /* a bump map can give no number or an endless one at the edge of a triangle, and the glow would make a white flash of that one pixel */).replace('#include <common>', `#include <common>
      ${CLEAN}${HAZE}${kind === 'crowd' ? 'varying vec3 vCol,vLamp;' : ''}
      uniform vec4 uCloth;uniform vec3 uUnder,uP[3];uniform float uGlow,uProj,uT;varying vec3 vLed,vGlow,vW;varying float vSky;
      ${kind === 'petal' ? `varying vec2 vSp;uniform sampler2D uPix;uniform float uTurns,uHit;${FETCH}
      vec3 spiral(vec2 q){float first=floor(vSp.x+.5),n=floor(vSp.y+.5),th=fract(atan(q.y,q.x+1e-5)/6.283185+1.),ro=length(q)*cos((fract(th*8.)-.5)*.785398)/.92388,r0=${SPIRAL_START.toFixed(3)},nf=(ro/.97-r0)/(1.-r0)*uTurns-th;vec3 c=vec3(0.);
        for(int i=-1;i<3;i++){float k=floor(nf)+float(i);float u=(k+th)/uTurns;if(u<0.||u>1.)continue;float d=nf-k,s=(r0*u+(1.-r0)*u*u*.5)/(r0+(1.-r0)*.5)*n-.5,j=floor(s),e=smoothstep(.25,.75,s-j);
          c+=mix(px(first+clamp(j,0.,n-1.)),px(first+clamp(j+1.,0.,n-1.)),e)*(exp(-d*d*13.)*1.5+exp(-d*d*1.6)*.2);}
        return abs(uHit-first)<.5?c+.5:c;}` : ''}
      uniform vec3 uBall[2],uBallC;uniform float uSpin;
      vec3 dots(vec3 w,vec3 n){vec3 c=vec3(0.);for(int i=0;i<2;i++){vec3 d=w-uBall[i];float l=dot(d,d)+.01;vec3 u=d/sqrt(l);float f=-dot(n,u);if(f<=0.||l>200.)continue;
        float la=asin(clamp(u.y,-1.,1.))*9.+float(i)*.4,r=floor(la),m=max(5.,floor(cos((r+.5)/9.)*38.)),lo=fract(atan(u.z,u.x+1e-5)/6.283185+uSpin*(i==0?1.:-1.)+1.)*m,h=fract(sin(r*41.3+floor(lo)*17.7+float(i)*9.1)*43758.5);
        vec2 q=vec2((fract(lo)-.5)*1.35,fract(la)-.5)+(h-.5)*.3;c+=uBallC*smoothstep(.24,.1,length(q))*step(.5,h)*h*min(1.,f*2.)/(1.+.045*l);}return c;}
      float nn(vec3 p){return sin(p.x+sin(p.y*1.7+1.3))*sin(p.y*1.1+sin(p.z*1.3))*sin(p.z+sin(p.x*1.9));}`)
      .replace('#include <lights_fragment_end>', `irradiance=irradiance*vSky+vLed+uUnder*(1.-vSky);
      ${kind === 'tent' ? 'irradiance+=directionalLights[0].color*max(dot(-normal,directionalLights[0].direction),0.)*.16;' : ''}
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
      ${kind === 'tent' ? `if(uProj>.001&&gl_FrontFacing){vec3 w=vW*.9;float s=w.z*.62-abs(w.x)*.34+w.y*.5+.5*sin(w.x*.6+uT*.4)+.35*sin(w.z*.9-uT*.3+w.x*.4);float f=fract(s*.42+uT*.05)*3.;
        vec3 c=f<1.?mix(uP[0],uP[1],smoothstep(.55,1.,f)):f<2.?mix(uP[1],uP[2],smoothstep(.55,1.,f-1.)):mix(uP[2],uP[0],smoothstep(.55,1.,f-2.));float g=.72+.28*sin(s*21.+3.*nn(w*1.7));totalEmissiveRadiance+=c*g*uProj*diffuseColor.rgb;}` : ''}`);
    };
    m.customProgramCacheKey = () => 'stage-' + kind; m.userData.kind = kind; return m;
  }
  let X: Textures; const made: Record<string, T.Material> = {};
  const repeat = (tex: T.Texture, x: number, y: number) => { const k = tex.clone(); k.repeat.set(x, y); k.needsUpdate = true; return k; };
  function create(name: string): T.Material {
    const c = paint[name] ?? 0xffffff; if (name === 'crowd') return lit({ roughness: .9, side: T.DoubleSide }, 'crowd');
    if (!X) { X = textures(); Object.assign(X, look.paint?.(brushes)); }
    const own = look.materials?.[name]; if (own) return own({ lit, repeat, textures: X }, c);
    switch (name) {
      case 'wood': return lit({ color: 0xffffff, map: X.wood, bumpMap: X.wood, bumpScale: 1.2, roughness: .72 });
      case 'wood_dark': return lit({ color: 0x8a6a58, map: X.wood, bumpMap: X.wood, bumpScale: 1.2, roughness: .8 });
      case 'tent': return lit({ color: 0xd8bfa2, map: X.cloth, side: T.DoubleSide, roughness: .95 }, 'tent');
      case 'floor': return lit({ map: X.sand, bumpMap: X.sandBump, bumpScale: .4, roughness: 1 }, 'ground');
      case 'deck': return lit({ map: X.planks, bumpMap: X.planks, bumpScale: 1.5, roughness: .75 });
      case 'flame': return new T.MeshBasicMaterial({ color: new T.Color(4, 1.9, .55), fog: false });
      case 'cloud': return lit({ color: 0xf3ecf4, roughness: 1 }, 'cloud');
      case 'speaker': return lit({ color: 0x4a4346, map: repeat(X.sandBump, 2, 2), roughness: .75 });
      case 'grille': return lit({ color: 0x3a3538, map: repeat(X.cloth, 3, 3), roughness: .6, metalness: .3 });
      case 'person': return lit({ color: 0x3a2f38, roughness: 1 });
      case 'gear': case 'steel': case 'laser_glass': return lit({ color: name === 'laser_glass' ? c : 0x3c383c, roughness: .42, metalness: .4 });
      default: return lit({ color: c });
    }
  }
  return { lit, get: (name: string) => made[name] ??= create(name) };
}
export type Materials = ReturnType<typeof createMaterials>;
