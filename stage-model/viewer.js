import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { build, DEFAULTS, SIZES, PAINT, csv, svg, surfacesObj, atlasSvg, layout, SPIRAL_START } from './stage.js';
import { PROGRAMS, FLOWER_MODES, SIGN_MODES, SIGN_AUTO, byName, pixelMap, run } from './programs.js';
import { flight, LONG } from './flight.js';
import { sunAt, moonAt, skyAt, clock, partOfDay, clearance, skyTurn, starDir, GALAXY, BRIGHT, mountains, SUNUP, SUNDOWN, SKY_VERT, SKY_FRAG, HILL_VERT, HILL_FRAG, CLEAN } from './world.js';
import { textures, lightPoints, baker, noiseTexture, galaxyTexture } from './surfaces.js';
import { laser, LASER, PATTERNS } from './laser.js';
import { sandworms } from './worms.js';
import { crowd, bodyShapes, BODY_GLSL, PEOPLE } from './crowd.js';
import { roads, ROAD_GLSL } from './roads.js';

const $ = id => document.getElementById(id), KEY = 'stage-sizes-1';
let sizes = { ...DEFAULTS };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEFAULTS) if (Number.isFinite(o[k])) sizes[k] = o[k]; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(sizes).filter(([k, v]) => v !== DEFAULTS[k])))); } catch {} };

// Haze: the light that dust in the air throws towards the eye, worked out with a formula for eight lights. No extra pass and no stepping through the air.
const F = { uHz: { value: 0 }, uHp: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uHc: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uWT: { value: 0 }, hazeN: { value: null } }; let hazeOf = [];
const HAZE = `uniform float uHz,uWT;uniform vec3 uHp[8],uHc[8];uniform sampler2D hazeN;
vec3 haze(vec3 eye,vec3 at){if(uHz<1e-5)return vec3(0.);vec3 d=at-eye;float L=max(length(d),1e-3);d/=L;L=min(L,40.);vec3 s=vec3(0.);
  for(int i=0;i<8;i++){vec3 q=eye-uHp[i];float b=dot(d,q),h=sqrt(max(dot(q,q)-b*b,0.)+.25);s+=uHc[i]*atan(L*h,h*h+b*(L+b))/(h*(1.+.45*h));}
  vec3 a=eye+d*min(L,3.5),c=eye+d*min(L,9.);float n=texture2D(hazeN,vec2(a.x+a.z*.6,a.y*1.5+a.z*.3)*.045+vec2(uWT*.008,uWT*.002)).r*.5+texture2D(hazeN,vec2(c.x+c.z*.5,c.y*1.6-c.z*.4)*.03-vec2(uWT*.005,0.)).r*.5;
  return s*uHz*(.35+2.1*n*n);}`; // the noise makes the dust drift in clouds
const hazy = (f, at) => { const a = 'gl_FragColor=vec4(clean(c),1.);'; if (!f.includes(a)) console.error('sky shader has changed: check the haze'); return f.replace('void main()', HAZE + '\nvoid main()').replace(a, `c+=haze(cameraPosition,${at});${a}`); };
// ---- Renderer ----
const gl = new T.WebGLRenderer({ canvas: $('c'), powerPreference: 'high-performance' });
gl.toneMapping = T.ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
const scene = new T.Scene(); scene.fog = new T.Fog(0, 40, 330);
const cam = new T.PerspectiveCamera(50, 1, .1, 700), ctl = new OrbitControls(cam, gl.domElement);
// The camera stays above the ground. The controls keep their own idea of where it is, so looking up from low down slides it closer to what it looks at and keeps the angle.
const FLOOR = .3, free = new T.Vector3(), shown = new T.Vector3(0, -1, 0), steer = ctl.update.bind(ctl);
ctl.update = dt => {
  if (cam.position.equals(shown)) cam.position.copy(free); const r = steer(dt), up = FLOOR + .1 - ctl.target.y; if (up > 0) { ctl.target.y += up; cam.position.y += up; }
  free.copy(cam.position); if (free.y < FLOOR) { cam.position.sub(ctl.target).multiplyScalar((ctl.target.y - FLOOR) / (ctl.target.y - free.y)).add(ctl.target); cam.position.y = FLOOR; } shown.copy(cam.position); return r;
};
ctl.enableDamping = true; ctl.maxDistance = 60; ctl.minDistance = .6; ctl.maxPolarAngle = Math.PI * .93;
const comp = new EffectComposer(gl, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new T.Vector2(4, 4), .3, .6, 1);
// The glow blurs the picture across the whole screen, so a single invalid pixel would black out the frame: clean what goes into it.
{ const m = bloom.materialHighPassFilter, a = 'vec4 texel = texture2D( tDiffuse, vUv );'; if (!m.fragmentShader.includes(a)) console.error('glow filter has changed: check the pixel guard'); m.fragmentShader = m.fragmentShader.replace('void main()', CLEAN + '\nvoid main()').replace(a, a + ' texel = vec4( clean( texel.rgb ), 1.0 );'); m.needsUpdate = true; }
comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());

const hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1), key = new T.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .035; key.shadow.radius = 3;
Object.assign(key.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 90 }); key.target.position.set(0, 1.5, 1); scene.add(hemi, key, key.target);

const roundDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#bbb'); r.addColorStop(1, '#000'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); })();
const skyU = { ...F, zen: { value: new T.Vector3() }, nearC: { value: new T.Vector3() }, farC: { value: new T.Vector3() }, sunC: { value: new T.Vector3() }, sunD: { value: new T.Vector3(0, 1, 0) }, moonD: { value: new T.Vector3(0, 1, 0) }, sunI: { value: 0 }, night: { value: 0 }, clouds: { value: .55 }, drift: { value: 0 }, toGal: { value: new T.Matrix3() }, milky: { value: 0 }, galT: { value: galaxyTexture() }, clear: { value: 1 }, noiseT: { value: noiseTexture() } }; F.hazeN.value = skyU.noiseT.value;
const dome = new T.Mesh(new T.SphereGeometry(400, 32, 20), new T.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: hazy(SKY_FRAG, 'cameraPosition+normalize(d)*60.'), side: T.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = -2; scene.add(dome);
const starField = (() => { // faint stars crowd towards the Milky Way; the bright ones are real, and all turn with the sky
  const p = [], c = [], v = new T.Vector3(), gz = new T.Vector3(...GALAXY[2]), gx = new T.Vector3(...GALAXY[0]); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  while (p.length < 21000) { v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); const l = v.length(); if (l > 1 || l < .1) continue; v.divideScalar(l); const b = Math.asin(v.dot(gz)); if (r() > .16 + (.45 + .4 * Math.max(0, v.dot(gx))) * Math.exp(-((b / .2) ** 2))) continue; p.push(v.x * 380, v.y * 380, v.z * 380); const k = .1 + .8 * r() ** 5, w = r(); c.push(k * (.8 + .2 * w), k * .9, k * (1.1 - .2 * w)); }
  const put = (p, c, size) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const o = new T.Points(g, new T.PointsMaterial({ size: size * Math.min(devicePixelRatio || 1, 2), sizeAttenuation: false, map: roundDot, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); o.renderOrder = -1; o.frustumCulled = false; return o; };
  const o = new T.Group(); o.add(put(p, c, 1.6)); for (const [size, lo, hi] of [[5.6, -9, .7], [4.2, .7, 1.7], [3.1, 1.7, 9]]) { const p = [], c = []; for (const [ra, dec, m, w] of BRIGHT) if (m >= lo && m < hi) { p.push(...starDir(ra, dec).map(x => x * 380)); const k = 1.5 * Math.pow(.75, Math.max(0, m)); c.push(k * (.72 + .5 * w), k * (.85 - .12 * w), k * (1.2 - .75 * w)); } o.add(put(p, c, size)); }
  o.matrixAutoUpdate = false; scene.add(o); return o;
})();
function turnSky() { // stars and Milky Way to where they stand at this hour
  const M = skyTurn(hour); starField.matrix.set(...M[0], 0, ...M[1], 0, ...M[2], 0, 0, 0, 0, 1); starField.matrixWorldNeedsUpdate = true;
  skyU.toGal.value.set(...GALAXY.flatMap(g => M.map(row => row[0] * g[0] + row[1] * g[1] + row[2] * g[2])));
}
const hills = (() => { // the Tankwa mountains, always far away
  const { pos, inf, ix } = mountains(), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('inf', new T.Float32BufferAttribute(inf, 4)); g.setIndex(ix);
  const o = new T.Mesh(g, new T.ShaderMaterial({ uniforms: skyU, vertexShader: HILL_VERT, fragmentShader: hazy(HILL_FRAG, 'cameraPosition+normalize(w)*60.'), side: T.DoubleSide })); o.frustumCulled = false; scene.add(o); return o;
})();
const streets = roads(Math.min(8, gl.capabilities.getMaxAnisotropy()));
const tufts = (() => { // dry grass on the plain
  const p = [], n = [], c = [], N = 16; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const a = r() * 6.2832, l = .5 + r() * .5, e = .35 + r() * .9, x = Math.cos(a), z = Math.sin(a), b = .05, k = .75 + r() * .35; p.push(-z * b, 0, x * b, z * b, 0, -x * b, x * l * Math.cos(e), l * Math.sin(e), z * l * Math.cos(e)); for (let j = 0; j < 3; j++) { n.push(x * .4, .9, z * .4); const q = j < 2 ? .5 : k; c.push(.95 * q, .78 * q, .5 * q); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  const o = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), 1500), m = new T.Matrix4(), q = new T.Vector3(), s0 = s;
  o.plant = () => { s = s0; for (let i = 0; i < 1500;) { const d = 14 + 105 * r() ** 1.7, a = r() * 6.2832, x = Math.cos(a) * d, z = Math.sin(a) * d + 2; if (Math.abs(x) < 12 && z > -8 && z < 19 || streets.on(x, z)) continue; const k = .1 + .24 * r() ** 2; o.setMatrixAt(i++, m.makeRotationY(r() * 6).scale(q.set(k * 1.3, k, k * 1.3)).setPosition(x, 0, z)); } o.instanceMatrix.needsUpdate = true; };
  o.material.onBeforeCompile = s => { Object.assign(s.uniforms, F); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWt;' + HAZE).replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb+=haze(cameraPosition,vWt);'); };
  o.plant(); o.frustumCulled = false; scene.add(o); return o;
})();

// ---- Materials: standard surfaces that also receive the LED light worked out in surfaces.js ----
let pixBuf, pixTex; // one texel per LED pixel, 64 to a row, always with enough rows for the whole patch
function pixelRoom(count) {
  const rows = Math.max(1, Math.ceil(count / 64)); if (pixTex?.image.height === rows) return;
  pixTex?.dispose(); pixBuf = new Uint8Array(64 * rows * 4); pixTex = new T.DataTexture(pixBuf, 64, rows); pixTex.magFilter = pixTex.minFilter = T.NearestFilter; U.uPix.value = pixTex;
}
const U = { ...F, uFolk: { value: null }, uShow: { value: 0 }, uC: { value: Array.from({ length: 8 }, () => new T.Vector3()) }, uPix: { value: null }, uGlow: { value: 1 }, uUnder: { value: new T.Color() }, uProj: { value: 0 }, uP: { value: [new T.Color(), new T.Color(), new T.Color()] }, uT: { value: 0 }, uHit: { value: -1 }, uCan: { value: new T.Vector3() }, uTurns: { value: 5 }, uBall: { value: [new T.Vector3(), new T.Vector3()] }, uBallC: { value: new T.Vector3() }, uSpin: { value: 0 } };
const FETCH = 'vec3 px(float i){return i<0.?vec3(0.):pow(texelFetch(uPix,ivec2(int(i+.5)%64,int(i+.5)/64),0).rgb,vec3(2.2));}';
function lit(o, kind = '') {
  const m = new T.MeshStandardMaterial({ roughness: .85, ...o });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${kind === 'crowd' ? '' : 'attribute vec4 aE0,aE1;attribute vec2 aSky;attribute float aPx;'}uniform vec3 uCan;uniform vec3 uC[8];uniform sampler2D uPix;varying vec3 vLed,vGlow,vW;varying float vSky;${kind === 'petal' ? 'attribute float aSp;varying vec2 vSp;' : ''}${FETCH}${kind === 'crowd' ? BODY_GLSL : ''}`)
      .replace('#include <beginnormal_vertex>', kind === 'crowd' ? 'vec3 pp,pn;person(position,normal,pp,pn);vec3 objectNormal=pn;' : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLed=uC[0]*aE0.x+uC[1]*aE0.y+uC[2]*aE0.z+uC[3]*aE0.w+uC[4]*aE1.x+uC[5]*aE1.y+uC[6]*aE1.z+uC[7]*aE1.w+uCan*aSky.y;vSky=aSky.x;vGlow=px(aPx);${kind === 'petal' ? 'vSp=vec2(aPx,aSp);' : ''}
      ${kind === 'crowd' ? 'transformed=pp;{vec3 on=pn;on/=length(on)+1e-4;vLed*=.16+1.5*pow(max(dot(on,vec3(0.,.33,-.944)),0.),1.4)+.3*max(on.y,0.);}' : ''}
      vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvW=(modelMatrix*wp).xyz;`);
    if (kind === 'ground') { s.uniforms.noiseT = skyU.noiseT; Object.assign(s.uniforms, streets.uniforms); s.fragmentShader = 'uniform sampler2D noiseT;\n' + ROAD_GLSL + s.fragmentShader.replace('#include <map_fragment>', `float gd=smoothstep(7.,34.,length(vViewPosition)),g1=texture2D(noiseT,vW.xz*.0062).r,g2=texture2D(noiseT,vW.xz*.037+.3).r,g3=texture2D(noiseT,vW.xz*.31).r;
      vec3 gc=mix(texture2D(map,vMapUv).rgb,vec3(.262,.182,.122),gd),dust=vec3(1.35,1.17,.95);diffuseColor.rgb*=gc*mix(vec3(.62,.6,.6),dust,smoothstep(.3,.72,mix(g1*.6+g2*.4,texture2D(noiseT,mat2(.8,.6,-.6,.8)*vW.xz*.0008+.17).r*.4+texture2D(noiseT,mat2(.39,.92,-.92,.39)*vW.xz*.0027).r*.35+g1*.25,smoothstep(150.,600.,length(vViewPosition)))))*(.8+.4*g3);diffuseColor.rgb*=1.-.22*smoothstep(300.,900.,length(vViewPosition));
      vec2 rd=roadAt(vW.xz+vec2(g2,g3)*1.6-.8);float close=1.-smoothstep(25.,90.,length(vViewPosition)),way=smoothstep(.2,.75,rd.x+(g3-.5)*.5*close);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.455,.315,.205),gc*1.7,.35*(1.-gd))*(.84+.32*g3)*(1.-.2*smoothstep(.25,.75,rd.y+(g3-.5)*.4)*close),way*mix(.8,1.,smoothstep(300.,900.,length(vViewPosition))));`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,max(gd,way*.6)));'); }
    if (kind === 'crowd') s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=vCol;');
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb+=haze(cameraPosition,vW);').replace('#include <common>', `#include <common>
      ${HAZE}${kind === 'crowd' ? 'varying vec3 vCol,vLamp;' : ''}
      uniform vec3 uUnder,uP[3];uniform float uGlow,uProj,uT;varying vec3 vLed,vGlow,vW;varying float vSky;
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
      ${kind === 'cloud' ? `vec3 cn=normalize(cross(dFdx(vW),dFdy(vW)));vec3 wn=inverseTransformDirection(normal,viewMatrix);float low=smoothstep(.75,-.9,wn.y),k=.5+.5*nn(vW*9.);
        totalEmissiveRadiance+=vGlow*uGlow*(.04+1.9*low*low)*(.35+.9*k*k)+dot(vGlow,vec3(.4))*uGlow*vec3(.16,.09,.24)*(1.-low)*(.6+.4*k);diffuseColor.rgb*=.86+.14*nn(vW*21.);` : ''}
      ${kind === 'tent' ? `if(uProj>.001&&gl_FrontFacing){vec3 w=vW*.9;float s=w.z*.62-abs(w.x)*.34+w.y*.5+.5*sin(w.x*.6+uT*.4)+.35*sin(w.z*.9-uT*.3+w.x*.4);float f=fract(s*.42+uT*.05)*3.;
        vec3 c=f<1.?mix(uP[0],uP[1],smoothstep(.55,1.,f)):f<2.?mix(uP[1],uP[2],smoothstep(.55,1.,f-1.)):mix(uP[2],uP[0],smoothstep(.55,1.,f-2.));float g=.72+.28*sin(s*21.+3.*nn(w*1.7));totalEmissiveRadiance+=c*g*uProj*diffuseColor.rgb;}` : ''}`);
  };
  m.customProgramCacheKey = () => 'stage-' + kind; return m;
}
let X, mats;
function material(name) {
  const c = PAINT[name] ?? 0xffffff, glow = n => lit({ color: c, side: T.DoubleSide, roughness: .7, ...n }, 'glow'), t = (tex, x, y) => { const k = tex.clone(); k.repeat.set(x, y); k.needsUpdate = true; return k; };
  switch (name) {
    case 'wood': return lit({ color: 0xffffff, map: X.wood, bumpMap: X.wood, bumpScale: 1.2, roughness: .72 });
    case 'wood_dark': return lit({ color: 0x8a6a58, map: X.wood, bumpMap: X.wood, bumpScale: 1.2, roughness: .8 });
    case 'booth_front': return lit({ map: X.booth, bumpMap: X.boothBump, bumpScale: 3, roughness: .6 });
    case 'container_wall': return lit({ map: X.paint, roughness: .62, metalness: .15, side: T.DoubleSide });
    case 'container_body': return lit({ color: 0xd4cecb, map: t(X.cloth, 1, 1), roughness: .7 });
    case 'tent': return lit({ color: 0xd8bfa2, map: X.cloth, side: T.DoubleSide, roughness: .95 }, 'tent');
    case 'floor': return lit({ map: X.sand, bumpMap: X.sandBump, bumpScale: .4, roughness: 1 }, 'ground');
    case 'rug': return lit({ map: X.rug, roughness: 1 });
    case 'deck': return lit({ map: X.planks, bumpMap: X.planks, bumpScale: 1.5, roughness: .75 });
    case 'pouf': return lit({ map: X.poufA, roughness: 1 }); case 'pouf_b': return lit({ map: X.poufB, roughness: 1 });
    case 'sofa': case 'pillow_a': case 'pillow_b': case 'pillow_c': case 'pillow_d': return lit({ color: c, map: t(X.cloth, 5, 5), roughness: 1 });
    case 'umbrella_blue': return lit({ map: X.umbBlue, side: T.DoubleSide }, 'soft'); case 'umbrella_pink': return lit({ map: X.umbPink, side: T.DoubleSide }, 'soft'); case 'umbrella_trim': return lit({ color: c, roughness: .5 }, 'soft');
    case 'cloud_sign': return lit({ color: 0xc89a78, side: T.DoubleSide }, 'soft');
    case 'cdj_top': return lit({ map: X.player, emissiveMap: X.player, emissive: 0x9a9a9a, roughness: .4 }); case 'mixer_top': return lit({ map: X.mixer, emissiveMap: X.mixer, emissive: 0x8a8a8a, roughness: .4 });
    case 'flame': return new T.MeshBasicMaterial({ color: new T.Color(4, 1.9, .55), fog: false });
    case 'cushion': return lit({ color: c, map: t(X.cloth, 2, 2), roughness: 1 });
    case 'flower_disc': case 'flower_disc2': return lit({ map: X.parasol, color: name === 'flower_disc' ? 0xffffff : 0xb08aff, side: T.DoubleSide, roughness: .7 }, 'petal');
    case 'flower_fringe': case 'star': case 'star_red': return glow({});
    case 'sun_fill': return lit({ color: 0xe8a040, side: T.DoubleSide, roughness: .4 }, 'fill');
    case 'cloud': return lit({ color: 0xf3ecf4, roughness: 1 }, 'cloud');
    case 'speaker': return lit({ color: 0x4a4346, map: t(X.sandBump, 2, 2), roughness: .75 });
    case 'grille': return lit({ color: 0x3a3538, map: t(X.cloth, 3, 3), roughness: .6, metalness: .3 });
    case 'crowd': return lit({ roughness: .9, side: T.DoubleSide }, 'crowd');
    case 'person': return lit({ color: 0x3a2f38, roughness: 1 });
    case 'gear': case 'steel': case 'laser_glass': return lit({ color: name === 'laser_glass' ? c : 0x3c383c, roughness: .42, metalness: .4 });
    default: return lit({ color: c });
  }
}

// ---- Build the scene ----
const rimPixel = (f, p) => { const { turns } = f.spiral, a = (Math.atan2(p.y, p.x) / 6.28318 + 1) % 1, u = (Math.floor(turns - a) + a) / turns, r = SPIRAL_START; return Math.min(f.px - 1, Math.floor((r * u + (1 - r) * u * u / 2) / (r + (1 - r) / 2) * f.px)); }; // the outermost LED next to a point on the rim
let st, root, px, hidden = new Set(), bake, laserFx;
const casts = new Set(['tent', 'wood', 'wood_dark', 'container_body', 'container_wall', 'booth_front', 'speaker', 'person', 'skin', 'pouf', 'pouf_b', 'sofa', 'pillow_a', 'pillow_b', 'pillow_c', 'pillow_d', 'deck', 'umbrella_blue', 'umbrella_pink', 'flower_disc', 'flower_disc2', 'cloud', 'steel', 'sun_back', 'triangle_frame', 'gear']);
function rebuild() {
  X ??= textures(); mats ??= {}; const M = n => mats[n] ??= material(n);
  if (root) { scene.remove(root); root.traverse(o => o.geometry?.dispose()); }
  st = build(T, sizes); root = new T.Group(); px = pixelMap(st); pixelRoom(px.length); U.uTurns.value = sizes.flTurns; bake = baker(st, lightPoints(px));
  const by = Object.fromEntries(st.fixtures.map(f => [f.id, f])), parts = {}, o = new Float32Array(10), v = new T.Vector3();
  for (const m of st.meshes) {
    if (m.mat === 'floor' || m.mat === 'cloud' || m.mat === 'mirror_ball') continue; let mat = m.mat, geo = m.geo;
    if (m.group === 'Flowers' && m.fixture) { if (/_centre$|_pattern$/.test(m.name)) continue; if (m.name.endsWith('_disc')) mat = mat === 'flower_violet' ? 'flower_disc2' : 'flower_disc'; }
    if (m.name.startsWith('rug_')) { if (!m.name.endsWith('_1')) continue; const s = m.geo; s.computeBoundingBox(); const b = s.boundingBox, w = b.max.x - b.min.x, d = b.max.z - b.min.z, long = w > d; geo = new T.PlaneGeometry(long ? w : d, long ? d : w, 14, 9); if (!long) geo.rotateZ(Math.PI / 2); geo.rotateX(-Math.PI / 2); geo.translate((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2); geo = geo.toNonIndexed(); mat = 'rug'; }
    (parts[m.group + '|' + mat] ??= []).push({ ...m, geo });
  }
  for (const k in parts) {
    const list = parts[k], [group, mat] = k.split('|'), n = list.reduce((a, m) => a + m.geo.attributes.position.count, 0), g = new T.BufferGeometry(), A = { position: 3, normal: 3, uv: 2, aE0: 4, aE1: 4, aSky: 2, aPx: 1, ...(mat.startsWith('flower_disc') ? { aSp: 1 } : {}) };
    for (const a in A) A[a] = new T.BufferAttribute(new Float32Array(n * A[a]), A[a]); let i = 0;
    for (const m of list) {
      const { position: p, normal: q, uv: u } = m.geo.attributes, fx = by[m.fixture], f = fx ? fx.first : -1, rim = fx?.spiral && mat === 'flower_fringe', small = m.fixture || mat === 'sun_back', wood = mat === 'wood';
      if (small) { m.geo.computeBoundingSphere(); const c = m.geo.boundingSphere.center; bake(c.x, c.y, c.z + .15, 0, 0, 1, o); }
      for (let j = 0; j < p.count; j++, i++) {
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j), a = q.getX(j), b = q.getY(j), c = q.getZ(j);
        A.position.setXYZ(i, x, y, z); A.normal.setXYZ(i, a, b, c); A.uv.setXY(i, wood ? u.getX(j) * .3 + (i / 36 | 0) * .13 : u.getX(j), u.getY(j));
        if (!small) bake(x, y, z, a, b, c, o, mat === 'tent');
        A.aE0.setXYZW(i, o[0], o[1], o[2], o[3]); A.aE1.setXYZW(i, o[4], o[5], o[6], o[7]); A.aSky.setXY(i, o[8], o[9]); A.aPx.setX(i, rim ? f + rimPixel(fx, v.set(x, y, z).applyMatrix4(fx.spiral.inv)) : f); if (A.aSp) A.aSp.setX(i, fx.px);
      }
    }
    for (const a in A) g.setAttribute(a, A[a]); const mesh = new T.Mesh(g, M(mat)); mesh.castShadow = casts.has(mat); mesh.receiveShadow = true; mesh.userData.group = group; root.add(mesh);
  }
  // ground: fine near the stage, coarse out to the hills
  { const n = 150, g = new T.PlaneGeometry(2, 2, n, n), p = g.attributes.position, u = g.attributes.uv, E0 = new Float32Array(p.count * 4), E1 = new Float32Array(p.count * 4), S = new Float32Array(p.count * 2), Q = new Float32Array(p.count).fill(-1), w = t => { const a = Math.abs(t); return Math.sign(t) * (a < .86 ? a / .86 * 15 : 15 + ((a - .86) / .14) ** 3 * 330); };
    for (let i = 0; i < p.count; i++) { const x = w(p.getX(i)), z = w(p.getY(i)) + 2, far = Math.hypot(x, z) > 24; p.setXYZ(i, x, 0, z); u.setXY(i, x / 5, z / 5); if (far) { o.fill(0); o[8] = 1; } else bake(x, 0, z, 0, 1, 0, o); E0.set(o.subarray(0, 4), i * 4); E1.set(o.subarray(4, 8), i * 4); S[i * 2] = o[8]; S[i * 2 + 1] = o[9]; }
    { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } } g.computeVertexNormals(); g.setAttribute('aE0', new T.BufferAttribute(E0, 4)); g.setAttribute('aE1', new T.BufferAttribute(E1, 4)); g.setAttribute('aSky', new T.BufferAttribute(S, 2)); g.setAttribute('aPx', new T.BufferAttribute(Q, 1)); g.computeBoundingSphere();
    const mesh = new T.Mesh(g, M('floor')); mesh.receiveShadow = true; mesh.userData.group = 'Floor'; root.add(mesh); }
  // clouds: soft puffs
  { const cl = st.meshes.filter(m => m.mat === 'cloud'), n = cl.reduce((a, m) => a + m.balls.length, 0), g = new T.IcosahedronGeometry(1, 1), c = new T.InstancedMesh(g, M('cloud'), n), E0 = [], E1 = [], S = [], Q = [], mm = new T.Matrix4(); let i = 0;
    const p = g.attributes.position; for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); const k = 1 + .09 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6 + 2) + .06 * Math.sin(v.z * 9 + v.x * 7); p.setXYZ(j, v.x * k, v.y * k, v.z * k); }
    for (const m of cl) { bake(m.centre.x, m.centre.y - .3, m.centre.z, 0, -.5, .86, o); for (const [x, y, z, r] of m.balls) { c.setMatrixAt(i++, mm.makeRotationY(i * 1.7).scale(v.set(r, r * .92, r)).setPosition(m.centre.x + x, m.centre.y + y, m.centre.z + z)); E0.push(...o.subarray(0, 4)); E1.push(...o.subarray(4, 8)); S.push(.55, 0); Q.push(by[m.fixture].first); } }
    for (const [k, a, s] of [['aE0', E0, 4], ['aE1', E1, 4], ['aSky', S, 2], ['aPx', Q, 1]]) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(a), s)); c.castShadow = true; c.userData.group = 'Clouds'; root.add(c); }
  { const c = new T.InstancedMesh(new T.SphereGeometry(1, 40, 28), ballMat, st.balls.length), mm = new T.Matrix4(), q = new T.Quaternion(); st.balls.forEach((b, i) => c.setMatrixAt(i, mm.compose(b.c, q, v.setScalar(b.r)))); c.castShadow = true; c.userData.group = 'Disco balls'; root.add(c); U.uBall.value[0].copy(st.balls[0].c); U.uBall.value[1].copy(st.balls[4].c); }
  // neon tubes, one mesh per group
  const tubes = {};
  for (const f of st.fixtures) { const list = f.kind === 'line' ? [f.closed ? [...f.pts, f.pts[0]] : f.pts] : f.paths ?? (f.kind === 'point' && (f.group === 'Uplights' || f.id.startsWith('front_foot')) ? [[f.pts[0], f.pts[0].clone().add(new T.Vector3(0, .07, 0))]] : []);
    for (const q of list) { const c = new T.CurvePath(); for (let i = 1; i < q.length; i++) c.add(new T.LineCurve3(q[i - 1], q[i])); const straight = f.corners || f.closed; const g = new T.TubeGeometry(c, f.sign ? Math.ceil(f.len / .011) : straight ? (q.length - 1) * (f.wrap ? 2 : 10) : Math.max(6, q.length * 2), f.group === 'Umbrellas' ? .011 : f.sign ? .009 * Math.max(1, sizes.signD) : f.wrap ? .017 : f.paths ? .009 * Math.max(1, sizes.signD) : f.run ? .02 : f.group === 'Uplights' || f.id.startsWith('front_foot') ? .045 : .016, 7), n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = f.first; a[i * 2 + 1] = f.kind === 'line' ? f.px : 1; } g.setAttribute('rng', new T.BufferAttribute(a, 2)); (tubes[f.group] ??= []).push(g); } }
  for (const k in tubes) { const gs = tubes[k], g = new T.BufferGeometry(), nv = gs.reduce((a, b) => a + b.attributes.position.count, 0), ix = []; for (const [a, s] of [['position', 3], ['normal', 3], ['uv', 2], ['rng', 2]]) { const out = new Float32Array(nv * s); let p = 0; for (const b of gs) { out.set(b.attributes[a].array, p); p += b.attributes[a].array.length; } g.setAttribute(a, new T.BufferAttribute(out, s)); } let b0 = 0; for (const b of gs) { for (const i of b.index.array) ix.push(i + b0); b0 += b.attributes.position.count; } g.setIndex(ix); const o = new T.Mesh(g, tubeMat); o.userData.group = k; root.add(o); }
  scene.add(root); laserFx ??= laser(scene); laserFx.stage(st); worms.stage(st, M('floor')); people.stage(st, bake); gatherHaze(); show(); store();
}
const tubeMat = new T.ShaderMaterial({ uniforms: U, vertexShader: 'attribute vec2 rng;varying vec2 r;varying float u;varying vec3 n,v;void main(){r=rng;u=uv.x;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform sampler2D uPix;uniform float uGlow,uHit;varying vec2 r;varying float u;varying vec3 n,v;${FETCH}
  void main(){float q=clamp(u*r.y,0.,r.y-.001)-.5,i=floor(q),f=smoothstep(.3,.7,q-i);vec3 c=mix(px(r.x+max(i,0.)),px(r.x+min(i+1.,r.y-1.)),f);
  float e=pow(max(dot(normalize(n),normalize(v)),0.),1.5),l=max(c.r,max(c.g,c.b));if(abs(uHit-r.x)<.5)c=mix(c,vec3(1.),.7)+.3;
  gl_FragColor=vec4(c*uGlow*(.55+.6*e)+l*l*uGlow*.1*e+vec3(.035,.032,.03),1.);}` });
// Disco balls: small flat mirrors that show the sky, the ground and the stage lights around them.
const ballU = { ...U, uSkyC: { value: new T.Color() }, uGndC: { value: new T.Color() }, uKeyD: { value: new T.Vector3(0, 1, 0) }, uKeyC: { value: new T.Color() } };
const ballMat = new T.ShaderMaterial({ uniforms: ballU, vertexShader: 'varying vec3 n,w;varying float id;void main(){n=position;id=float(gl_InstanceID);vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `uniform vec3 uC[8],uUnder,uSkyC,uGndC,uKeyD,uKeyC;uniform float uSpin;varying vec3 n,w;varying float id;
  void main(){vec3 p=normalize(n);float s=uSpin*(mod(id,2.)<.5?5.:-4.)+id*.17,la=asin(clamp(p.y,-1.,1.))*6.4+.5,r=floor(la),t=(r)/6.4,m=max(4.,floor(cos(clamp(t,-1.5,1.5))*40.)),lo=fract(atan(p.z,p.x+1e-5)/6.283185+s+2.)*m,k=floor(lo),h=fract(sin(r*12.9+k*78.2+id*3.7)*43758.5),h2=fract(h*91.7);
  float a=((k+.5)/m-s)*6.283185+(h-.5)*.12,b=t+(h2-.5)*.12;vec3 f=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a)),v=normalize(w-cameraPosition),R=reflect(v,f);
  vec2 q=abs(vec2(fract(lo),fract(la))-.5);float gap=1.-smoothstep(.4,.47,max(q.x,q.y));
  vec3 c=mix(uGndC*.5,uSkyC*.55+uUnder*.4,smoothstep(-.25,.35,R.y))*(.45+.9*h);
  c+=(uC[0]+uC[1]+uC[2]+uC[3]+uC[4])*(.1+.12*h2);c+=uKeyC*smoothstep(.985,.998,dot(R,uKeyD))*6.;
  #define L(i,d,e,k) c+=uC[i]*pow(max(dot(R,normalize(d)),0.),e)*k;
  L(0,vec3(.3,.6,1.),14.,2.6)L(0,vec3(-.6,.5,-.3),14.,2.6)L(1,vec3(.35,-.02,1.),40.,5.)L(1,vec3(-.35,-.02,1.),40.,5.)L(2,vec3(.2-w.x,.6,-1.6),18.,4.)L(2,vec3(-.2-w.x,-.8,-1.),18.,3.)L(3,vec3(-1.,-.2,-.1),10.,2.5)L(4,vec3(1.,-.2,-.1),10.,2.5)L(5,vec3(-1.,.1,.4),30.,3.)L(5,vec3(1.,.1,.4),30.,3.)L(6,vec3(0.,1.,.5),10.,2.)L(7,vec3(0.,-.7,-.7),10.,2.)
  gl_FragColor=vec4(max(c,vec3(0.))*mix(.12,1.,gap)+.004,1.);}` });
// The crowd: one mesh for everybody, and a soft shadow with a hint of their LED colour under each. Not part of the plan or of the exported files.
const people = crowd(Array.from({ length: 700 }, (_, i) => flight(i / 699 * LONG).p).filter(p => p[1] < 2.7).map(p => [p[0], p[2]]), [[0, 8.2], [2.2, 7], [9.5, 15.5], [9, 19], [13, 21], [0, 15.6], [5.4, 12.6], [-10, 9], [-6.3, 5], [-1.4, 2.6], [1.4, 2.6], [1.1, 3.2]]); U.uFolk.value = people.tex;
const folkShapes = bodyShapes(), folkMat = material('crowd');
const feet = (() => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = PEOPLE; g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(PEOPLE * 4), 4));
  const o = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: 'attribute vec4 spot;uniform sampler2D uFolk;uniform float uGlow;varying vec2 q;varying vec3 c;void main(){q=position.xz;c=texelFetch(uFolk,ivec2(4,int(spot.w+.5)),0).rgb*max(uGlow-1.,0.)*spot.z;gl_Position=projectionMatrix*viewMatrix*vec4(spot.x+q.x*.62*spot.z,.035,spot.y+q.y*.62*spot.z,1.);}',
    fragmentShader: 'varying vec2 q;varying vec3 c;void main(){float r=dot(q,q),k=max(1.-r,0.);gl_FragColor=vec4(c*k*k*.028,.62*exp(-r*7.)*k);}' })); o.frustumCulled = false; o.renderOrder = 1; return o; })();
const crowdFx = new T.Group(); crowdFx.add(feet, ...folkShapes.map(([, g]) => { const o = new T.Mesh(g, folkMat); o.frustumCulled = false; o.receiveShadow = true; return o; })); scene.add(crowdFx);
function gatherHaze() { // each light zone becomes one or two points that glow in the dust; the laser is the last
  const by = {}; for (const [x, y, z, w, zone] of lightPoints(px)) { if (zone === 7 || zone === 5) continue; const c = by[zone + (zone ? '' : x < 0 ? 'l' : 'r')] ??= { zone, w: 0, x: 0, y: 0, z: 0 }; c.w += w; c.x += x * w; c.y += y * w; c.z += z * w; }
  hazeOf = Object.values(by).slice(0, 7); hazeOf.forEach((c, i) => F.uHp.value[i].set(c.x / c.w, c.y / c.w, c.z / c.w)); F.uHp.value[7].copy(st.laser);
}
function show() { root.children.forEach(o => { o.visible = !hidden.has(o.userData.group); }); gl.shadowMap.needsUpdate = true; }

const worms = sandworms(scene, skyU.noiseT), wormLed = new T.Vector3();

// dust in the air
const dust = (() => { const p = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { p[i * 3] = (Math.random() - .5) * 18; p[i * 3 + 1] = Math.random() * 4.2 + .1; p[i * 3 + 2] = Math.random() * 17 - 5; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const o = new T.Points(g, new T.PointsMaterial({ size: .02, map: roundDot, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); o.frustumCulled = false; scene.add(o); return o; })();

// ---- Time of day ----
let hour = 18.55, lastKey = new T.Vector3(), sky;
function setHour(h) {
  hour = ((h % 24) + 24) % 24; const s = sunAt(hour), moon = moonAt(hour), sun = s.alt > -1.2; sky = skyAt(s.alt); const up = clearance(hour), clear = Math.max(0, Math.min(1, up / .5 + .5)); skyU.clear.value = clear;
  skyU.zen.value.set(...sky.zenith); skyU.nearC.value.set(...sky.near); skyU.farC.value.set(...sky.far); skyU.sunC.value.set(...sky.sun); skyU.sunD.value.set(...s.dir); skyU.moonD.value.set(...moon); skyU.sunI.value = sky.sunI; skyU.night.value = sky.night;
  const d = new T.Vector3(...(sun ? s.dir : moon)); if (d.y < .015) d.y = .015; d.normalize(); key.position.copy(key.target.position).addScaledVector(d, 45);
  if (sun) { key.color.setRGB(...sky.sun); key.intensity = sky.sunI * clear; } else { key.color.setRGB(.55, .68, 1); key.intensity = .3 * Math.max(0, Math.min(1, (-1.2 - s.alt) / 8)) * Math.min(1, moon[1] * 4); }
  hemi.color.setRGB(...sky.zenith.map((v, i) => (v * .6 + sky.far[i] * .55) * 1.15)); hemi.groundColor.setRGB(...sky.far.map((v, i) => v * [.6, .46, .34][i])); hemi.intensity = sky.skyI * 2.5; if (high) { const l = .1 * sky.night / Math.max(1e-3, hemi.intensity); hemi.color.r += l; hemi.color.g += l; hemi.color.b += l * 1.25; }
  const f = sky.far.map((v, i) => v * .75 + sky.near[i] * .25); scene.fog.color.setRGB(...f); turnSky(); skyU.milky.value = .62 * Math.max(0, Math.min(1, (-8 - s.alt) / 9)); for (const p of starField.children) p.material.opacity = Math.max(0, sky.night * 1.3 - .3); starField.visible = !high && sky.night > .25;
  gl.toneMappingExposure = sky.exposure * (high ? 1 + 5 * sky.night : 1); marker.material.color.setScalar(.68 / gl.toneMappingExposure); /* from high up there is little else to see by */ if (lastKey.distanceTo(d) > .012) { lastKey.copy(d); gl.shadowMap.needsUpdate = true; }
  $('clock').textContent = clock(hour); $('part').textContent = partOfDay(hour); if (document.activeElement !== $('hour') || demo.on) $('hour').value = hour < 12 ? hour + 24 : hour;
}

// ---- Programs ----
let progA = 0, progB = 0, fade = 1, level = 1; const spill = new Float32Array(24), projNow = { p: [0, 1, 2].map(() => new T.Color()), k: 0 }, tc = new T.Color(), grey = new T.Vector3(), avg = [0, 0, 0];
function setProgram(i, quick) { if (i === progB) return; progA = progB; progB = i; fade = quick ? 1 : 0; press('programs', PROGRAMS[i].name); }

// ---- Views ----
const VIEWS = { Crowd: [[0, 1.6, 8.2], [0, 2.35, -2], 58], Streets: [[-330, 1500, -1500], [-330, 0, -470], 44], Logo: [[1.1, 2.1, 3.2], [0, 3.95, -1.3], 42], 'Under the star': [[2.2, 1.5, 7], [-.6, 3.1, -2], 62], Flowers: [[-6.3, 1.75, 5], [-6.95, 2.35, .6], 46], 'Left container': [[-1.4, 1.7, 2.6], [-6.1, 1.8, -2.6], 62], 'Right container': [[1.4, 1.7, 2.6], [6.1, 1.8, -2.6], 62], 'DJ view': [[0, 1.85, -.38], [0, 1.9, 6], 74], Lounge: [[.7, 1.75, 9.6], [-3.3, 1.0, 8.3], 62], 'Through the front': [[0, 1.8, 15.6], [0, 2.3, 0], 50], Sunrise: [[-1.95, 1.7, .9], [-.25, 2.35, 8.8], 56], 'Runners\' mountain': [[-10, 1.7, 9], [-18.4, 3, 14.4], 62], 'Open plain': [[5.4, 1.7, 12.6], [9.6, 3.1, 24], 56], 'Night sky': [[13, 1.3, 21], [-2, 14.5, 0], 78], Sunset: [[9, 1.7, 19], [10.4, 3.2, 0], 52], Outside: [[9.5, 2.2, 15.5], [-.4, 2.4, .5], 46], 'From above': [[0, 26, 15], [0, 0, 1.6], 42] };
const WORM_VIEW = [[4.5, 2, 26], [12.5, 4.6, -4], 56];
// High up over the whole city: more ground, thinner haze, a marker on the stage, and no sky, since the hills and stars stand only a few hundred metres off
let plain; const farGround = () => { const g = new T.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), n = 4; for (const [k, s] of [['aE0', 4], ['aE1', 4], ['aSky', 2], ['aPx', 1]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s).map((_, i) => k === 'aSky' ? 1 - i % 2 : k === 'aPx' ? -1 : 0), s)); const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * 1800, u.getY(i) * 1800); const o = new T.Mesh(g, mats.floor); o.position.y = -.6; scene.add(o); return o; };
const marker = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.font = '600 62px system-ui,sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ff7a2e'; x.beginPath(); x.roundRect(66, 20, 380, 116, 58); x.fill(); x.beginPath(); x.moveTo(222, 134); x.lineTo(290, 134); x.lineTo(256, 246); x.fill(); x.fillStyle = '#250c02'; x.fillText('Our stage', 256, 100); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const o = new T.Sprite(new T.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true, fog: false, toneMapped: false })); o.center.set(.5, .04); o.scale.set(.21, .105, 1); o.renderOrder = 9; o.visible = false; scene.add(o); return o; })();
// Compass: the top is where the camera looks. North is +x and east +z; the camera's right-hand side stays level even when it looks straight down.
const COURSE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], dial = [...$('compass').querySelectorAll('text')]; let facing;
function compass() {
  const m = cam.matrixWorld.elements, h = Math.atan2(m[2], m[0]) - Math.PI / 2, deg = Math.round(h * 180 / Math.PI * 2) / 2; if (deg === facing) return; facing = deg;
  for (const id of ['needle', 'needle2']) $(id).setAttribute('transform', `rotate(${-deg})`);
  dial.forEach((t, i) => { const a = i * Math.PI / 2 - h; t.setAttribute('x', (Math.sin(a) * 20).toFixed(1)); t.setAttribute('y', (-Math.cos(a) * 20).toFixed(1)); });
  $('compass').setAttribute('aria-label', 'Looking ' + COURSE[(Math.round(deg / 45) % 8 + 8) % 8]);
}
let high = false;
function aerial(on) {
  if (on === high) return; high = on; plain ??= farGround(); plain.visible = marker.visible = on; hills.visible = dome.visible = tufts.visible = dust.visible = !on; starField.visible = !on && sky.night > .25;
  scene.fog.near = on ? 1800 : 40; scene.fog.far = on ? 7000 : 330; cam.near = on ? 5 : .1; cam.far = on ? 8000 : 700; ctl.maxDistance = on ? 2600 : 60; ctl.minDistance = on ? 60 : .6; ctl.maxPolarAngle = on ? .82 : Math.PI * .93; cam.updateProjectionMatrix(); setHour(hour);
}
function go(name, view = VIEWS[name]) { dune.cam = false; aerial(name === 'Streets'); const [p, t, fov] = view; cam.userData.fov = fov; cam.position.set(...p); ctl.target.set(...t); size(); if (cam.aspect < 1 && name === 'From above') cam.position.sub(ctl.target).multiplyScalar(1.35).add(ctl.target);
  if (name === 'From above') hidden.add('Tent'); else hidden.delete('Tent'); if (root) { show(); groups(); } press('views', name); }
let dpr = Math.min(devicePixelRatio || 1, 2);
function size() { const r = $('view').getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height); gl.setPixelRatio(dpr); gl.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); bloom.resolution.set(w, h); cam.aspect = w / h; lens(); }
function lens() { const w = cam.aspect, h = 1, v = T.MathUtils.degToRad(cam.userData.fov || 50); cam.fov = w < h ? T.MathUtils.radToDeg(Math.min(1.62, 2 * Math.atan(Math.tan(v / 2) * Math.min(1.6, h / w)))) : cam.userData.fov || 50; cam.updateProjectionMatrix(); }
new ResizeObserver(() => { size(); if (st) comp.render(); }).observe($('view'));

// ---- Demo: one evening, night and morning ----
const V = (...a) => new T.Vector3(...a);
const demo = { on: false, t: 0, cam: true, laser: {}, from: null }, ease = k => k * k * (3 - 2 * k), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const still = matchMedia('(min-width:900px)');
// Dune: sandworms on the plain. Dune and the demo never run together.
const dune = { on: false, cam: false, t: 0 };
function playDune(on) {
  if (on && demo.on) play(false); if (on === dune.on) return; dune.on = on; worms.set(on); $('dune').lastElementChild.textContent = on ? 'Stop' : 'Play Dune'; $('dune').setAttribute('aria-pressed', on); if (!on) { dune.cam = false; return; }
  if (!still.matches) tab(null); go('', WORM_VIEW); dune.t = 0; dune.cam = !calm;
}
function duneStep(dt) { // a slow drift past the worms, until someone takes over the camera
  dune.t += dt; const [p, l] = WORM_VIEW, a = Math.sin(dune.t * .09); cam.position.set(p[0] + a * 7, p[1] + .8 * (1 - Math.cos(dune.t * .13)), p[2] - Math.abs(a) * 2); ctl.target.set(l[0] + a * 4, l[1], l[2]); cam.lookAt(ctl.target);
}
function play(on) { if (on) playDune(false); demo.on = on; demo.cam = !calm; if (on) { if (high) go('Crowd'); if (demo.t >= LONG - .1) demo.t = 0; const at = flight(demo.t), away = cam.position.distanceTo(V(...at.p)), h = at.hour % 24; demo.from = { t: demo.t, turn: (hour - h + 36) % 24 - 12, p: cam.position.clone(), l: ctl.target.clone(), fov: cam.userData.fov, cam: away < 2.5 }; if (!still.matches) tab(null); hidden.delete('Tent'); show(); groups(); press('views', ''); } else demo.laser = {}; document.body.classList.toggle('demo', on); $('play').lastElementChild.textContent = on ? 'Stop' : 'Play demo'; $('play').setAttribute('aria-pressed', on); $('seekwrap').hidden = !on; if (!on) { cam.userData.fov = cam.userData.fov || 56; laserUi(); } }
function demoStep(dt) {
  demo.t += dt; if (demo.t >= LONG) { demo.t = LONG; play(false); return; } const f = flight(demo.t), o = demo.from, k = o ? Math.min(1, Math.abs(demo.t - o.t) / 2.5) : 1, e = ease(k); if (k === 1) demo.from = null;
  setHour(f.hour + (1 - e) * (o?.turn ?? 0)); setProgram(byName(f.program)); demo.laser = f.laser ? { ...f.laser, on: true } : { on: false }; $('seek').value = demo.t; $('scene').textContent = f.program; // it eases in from wherever the clock and the camera are, if the camera is near
  if (demo.cam) { cam.position.set(...f.p); ctl.target.set(...f.look); let v = f.fov; if (o?.cam && k < 1) { cam.position.lerp(o.p, 1 - e); ctl.target.lerp(o.l, 1 - e); v += (o.fov - v) * (1 - e); } cam.userData.fov = v; lens(); cam.lookAt(ctl.target); }
}
ctl.addEventListener('start', () => { demo.cam = dune.cam = false; });

// ---- Panels ----
const press = (id, name) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.k === name); };
const btns = (id, names, fn) => { $(id).replaceChildren(...names.map(n => { const [k, text] = Array.isArray(n) ? n : [n, n], b = document.createElement('button'); b.textContent = text; b.dataset.k = k; b.onclick = () => fn(k, b); return b; })); };
const tabs = [...$('tabs').querySelectorAll('button')]; let open = 'p-time';
function tab(id) { open = id === open && !still.matches ? null : id; for (const b of tabs) { const p = b.getAttribute('aria-controls'), on = p === open; b.setAttribute('aria-expanded', on); $(p).hidden = !on; } }
for (const b of tabs) b.onclick = () => tab(b.getAttribute('aria-controls'));
const glide = to => { if (calm) return setHour(to); clearInterval(glide.i); let d = ((to - hour) % 24 + 24) % 24; if (d > 12) d -= 24; const a = hour, t0 = performance.now(); glide.i = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 1600); setHour(a + d * ease(k)); if (k === 1) clearInterval(glide.i); }, 16); };
btns('times', [[15.8, 'Afternoon'], [SUNDOWN - .12, 'Sunset'], [18.55, 'Dusk'], [22, 'Night'], [SUNUP - .75, 'Dawn'], [SUNUP + .1, 'Sunrise'], [12.6, 'Midday']], h => { play(false); glide(+h); });
$('clouds').oninput = e => { skyU.clouds.value = +e.target.value; };
// Moop level is a joke: Clean is the only value it accepts. Anything else is refused and snaps back.
const moopSay = ok => { $('o-moop').textContent = ok ? 'Clean' : 'Invalid value'; $('moop').setAttribute('aria-valuetext', ok ? 'Clean' : 'Invalid value'); $('moopline').classList.toggle('no', !ok); };
const moopClean = () => { $('moop').value = 0; moopSay(true); };
$('moop').oninput = e => { clearTimeout(moopSay.t); const ok = +e.target.value === 0; moopSay(ok); if (!ok) moopSay.t = setTimeout(moopClean, 1800); };
$('moop').onchange = e => { e.target.value = 0; };
$('hour').oninput = e => { play(false); clearInterval(glide.i); setHour(+e.target.value); };
btns('programs', PROGRAMS.map(p => p.name), n => { if (demo.on) play(false); setProgram(byName(n)); }); press('programs', PROGRAMS[0].name);
btns('views', Object.keys(VIEWS), n => { demo.cam = false; go(n); if (n === 'Night sky' && !demo.on && sky.night < .98) glide(28); });
$('play').onclick = () => play(!demo.on); $('dune').onclick = () => playDune(!dune.on); $('seek').max = LONG; $('seek').oninput = e => { demo.t = +e.target.value; demo.from = null; demo.cam = !calm; };
// flowers
const BOTH = 'Flowers and pyramids', petals = { mode: FLOWER_MODES[0], legs: FLOWER_MODES[0], t: 0, on: BOTH };
const pressed = () => press('flowers', petals.on === 'Pyramids' ? petals.legs : petals.on === 'Flowers' || petals.mode === petals.legs ? petals.mode : '');
const setPetals = n => { if (petals.on !== 'Pyramids') petals.mode = n; if (petals.on !== 'Flowers') petals.legs = n; pressed(); };
btns('target', [BOTH, 'Flowers', 'Pyramids'], n => { petals.on = n; press('target', n); pressed(); }); press('target', BOTH);
btns('flowers', FLOWER_MODES, n => { if (demo.on) play(false); setPetals(n); }); setPetals(FLOWER_MODES[0]);
// the Why Not sign: the logo in the middle and the edge each have their own pattern and direction
const sign = { at: 0, t: 0, parts: SIGN_AUTO.map(p => ({ ...p })) };
const signUi = () => { const p = sign.parts[sign.at]; press('s-part', String(sign.at)); press('s-fx', p.mode); press('s-dir', String(p.dir)); };
btns('s-part', [['0', 'Inner logo'], ['1', 'Outer edge']], k => { sign.at = +k; signUi(); });
btns('s-fx', SIGN_MODES, n => { if (demo.on) play(false); sign.parts[sign.at].mode = n; signUi(); });
btns('s-dir', [['1', 'Clockwise'], ['-1', 'Counterclockwise']], k => { if (demo.on) play(false); sign.parts[sign.at].dir = +k; signUi(); }); signUi();
// laser
const COLORS = [['#30ff60', 'Green'], ['#ff2030', 'Red'], ['#2a5aff', 'Blue'], ['#ff2ad0', 'Pink'], ['#20e0d0', 'Turquoise'], ['#ffb020', 'Amber'], ['#ffffff', 'White'], ['rainbow', 'Rainbow']];
btns('l-pattern', PATTERNS, n => { LASER.pattern = n; laserUi(); }); btns('l-color', COLORS, c => { LASER.color = c; laserUi(); });
for (const b of $('l-color').children) { b.setAttribute('aria-label', b.textContent); b.title = b.textContent; b.textContent = ''; b.style.background = b.dataset.k === 'rainbow' ? 'conic-gradient(#f33,#fc3,#3f6,#3cf,#63f,#f3c,#f33)' : b.dataset.k; }
for (const k of ['beams', 'spread', 'tilt', 'speed', 'bright']) $('l-' + k).oninput = e => { LASER[k] = +e.target.value; laserUi(); };
$('l-on').onchange = e => { LASER.on = e.target.checked; }; $('l-auto').onchange = e => { LASER.auto = e.target.checked; };
function laserUi() { press('l-pattern', LASER.pattern); press('l-color', LASER.color); $('l-on').checked = LASER.on; for (const [k, f] of [['beams', v => v], ['spread', v => v + '°'], ['tilt', v => (v > 0 ? '+' : '') + v + '°'], ['speed', v => v.toFixed(1) + '×'], ['bright', v => Math.round(v * 100) + '%']]) { $('l-' + k).value = LASER[k]; $('o-' + k).textContent = f(LASER[k]); } $('l-beams').disabled = ['Liquid sky', 'Tunnel'].includes(LASER.pattern); }
// setup
btns('setup', [['s-size', 'Sizes'], ['s-show', 'Show and hide'], ['s-file', 'Files']], k => { for (const i of ['s-size', 's-show', 's-file']) $(i).hidden = i !== k; press('setup', k); }); press('setup', 's-size');
function groups() { const g = [...new Set(['Crowd', ...st.meshes.map(m => m.group), ...st.fixtures.map(f => f.group)])]; $('groups').replaceChildren(...g.map(n => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = !hidden.has(n); i.onchange = () => { i.checked ? hidden.delete(n) : hidden.add(n); show(); }; l.append(i, n); return l; })); }
function sizeInputs() { $('sizes').replaceChildren(...SIZES.map(([k, name, , min, max, step, src]) => { const l = document.createElement('label'), s = document.createElement('span'), m = document.createElement('small'), i = document.createElement('input'); s.textContent = name; m.textContent = { plan: 'from your SketchUp plan', notes: 'from your notes' }[src] || src; s.append(m); Object.assign(i, { type: 'number', id: 'size-' + k, min, max, step, value: sizes[k], inputMode: 'decimal' }); i.onchange = () => { const v = i.valueAsNumber; sizes[k] = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : DEFAULTS[k]; i.value = sizes[k]; rebuild(); }; l.append(s, i); return l; })); }
$('reset').onclick = () => { sizes = { ...DEFAULTS }; sizeInputs(); rebuild(); };

// ---- Tap a light ----
let down, picked = null;
gl.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
gl.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = gl.domElement.getBoundingClientRect(), v = new T.Vector3(); let best = 26, f0 = null;
  const scr = p => { v.copy(p).project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; };
  for (const f of st.fixtures) { if (hidden.has(f.group)) continue; const p = f.closed ? [...f.pts, f.pts[0]] : f.pts;
    for (let i = 0; i < Math.max(1, p.length - 1); i++) { const a = scr(p[i]), b = scr(p[Math.min(i + 1, p.length - 1)]); if (!a || !b) continue; const dx = b[0] - a[0], dy = b[1] - a[1], k = T.MathUtils.clamp(((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(a[0] + dx * k - e.clientX, a[1] + dy * k - e.clientY); if (d < best) { best = d; f0 = f; } } }
  picked = f0; U.uHit.value = f0 ? f0.first : -1; $('tag').hidden = !f0; if (!f0) return; const b = document.createElement('b'); b.textContent = f0.label;
  $('tag').replaceChildren(b, (f0.kind === 'line' ? `${f0.spiral ? 'LED spiral, centre to rim. ' : f0.wrap ? `LED strip, ${f0.wrap} turns round the leg. ` : ''}${f0.len.toFixed(1)} m, ${f0.px} pixels. ` : f0.kind === 'laser' ? 'Its controls are in the Laser tab. ' : `One light, ${f0.channels} channels. `) + `Suggested address: universe ${f0.universe}, channel ${f0.address}.`);
});

// ---- Files ----
const glb = async () => { const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'); const g = new T.Group(), ms = {}; g.name = 'stage'; for (const m of st.meshes) { const o = new T.Mesh(m.geo, ms[m.mat] ??= new T.MeshStandardMaterial({ name: m.mat, color: PAINT[m.mat] ?? 0xe8d0e8, side: m.surface ? T.DoubleSide : T.FrontSide })); o.name = m.name; g.add(o); } return new GLTFExporter().parseAsync(g, { binary: true }); };
const zipAll = async () => { const { zipSync, strToU8 } = await import('three/addons/libs/fflate.module.js'); return zipSync({ 'stage.glb': new Uint8Array(await glb()), 'mapping-surfaces.obj': strToU8(surfacesObj(st)), 'mapping-texture-guide.svg': strToU8(atlasSvg()), 'light-lines.svg': strToU8(svg(st)), 'light-list.csv': strToU8(csv(st)), 'pixel-positions.json': strToU8(layout(st)) }); };
const dl = window.claude?.use?.('downloads');
$('save').onclick = async () => { const say = t => { $('filenote').textContent = t; }; say('Preparing the files…'); try { const d = await dl; if (!d) throw 0; const data = new Blob([await zipAll()]); await d.save({ filename: 'stage-files.zip', data }); say('Saved. The files use the sizes set on this page.'); } catch (e) { say(e?.code === 'declined' ? 'Not saved.' : 'The files could not be saved from here.'); } };

// ---- Run ----
const CROWD = new T.Vector3(3, 0, 24); let last = 0, time = 0, slow = 0, frames = 0, prevShadow = 0;
function frame(now, step) {
  const raw = (now - last) / 1000, dt = step ?? Math.min(.1, raw); last = now; const sp = +$('speed').value; time += dt * (demo.on ? 1 : sp); if (demo.on) demoStep(dt);
  if (fade < 1) fade = Math.min(1, fade + dt / 2);
  petals.t += dt * (demo.on ? 1 : +$('f-speed').value * (sp > 0 ? 1 : 0)); run(px, progA, progB, ease(fade), time, +$('master').value, pixBuf, spill, { mode: demo.on ? FLOWER_MODES[0] : petals.mode, legs: demo.on ? FLOWER_MODES[0] : petals.legs, t: petals.t, spread: demo.on ? .5 : +$('f-spread').value, sign: demo.on ? SIGN_AUTO : sign.parts, signT: sign.t += dt * (demo.on ? 1 : +$('s-speed').value * (sp > 0 ? 1 : 0)) }); pixTex.needsUpdate = true;
  const night = sky.night, led = 1 + 1.7 * night; U.uGlow.value = led; skyU.drift.value = time * .0016; for (let i = 0; i < 8; i++) U.uC.value[i].fromArray(spill, i * 3).lerp(grey.setScalar((spill[i * 3] + spill[i * 3 + 1] + spill[i * 3 + 2]) / 3), .2).multiplyScalar(1.25 * (.22 + .78 * night));
  const A = PROGRAMS[progA], B = PROGRAMS[progB], e = ease(fade), dark = Math.max(0, night - .15) / .85, pk = (A.proj + (B.proj - A.proj) * e) * dark * +$('proj').value; U.uProj.value = pk * .5; U.uT.value += dt * (demo.on ? 1 : sp) * 4 * B.speed;
  U.uUnder.value.setRGB(0, 0, 0); for (let i = 0; i < 3; i++) { tentOf(A, i, U.uP.value[i]).lerp(tentOf(B, i, tc), e); U.uUnder.value.add(tc.copy(U.uP.value[i]).multiplyScalar(pk * .24)); } U.uUnder.value.add(tc.copy(key.color).multiplyScalar(sun() * .055)); for (let i = 0; i < 3; i++) avg[i] = (spill[i] + spill[3 + i] * .5 + spill[15 + i] + spill[18 + i]) * .03 * night; U.uUnder.value.add(tc.setRGB(...avg)); 
  { const c = U.uC.value, on = hidden.has('Disco balls') ? 0 : 1.5 * night * night; U.uSpin.value = time * .012 % 100; U.uBallC.value.copy(c[2]).add(c[1]).add(c[0]).addScaledVector(c[6], .5).multiplyScalar(on * .55); // the balls throw the stage light back as moving spots
    ballU.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity * .4); ballU.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity * .4); ballU.uKeyD.value.copy(key.position).sub(key.target.position).normalize(); ballU.uKeyC.value.copy(key.color).multiplyScalar(key.intensity); }
  { const k = (.05 + .95 * night) * (.9 + .06 * Math.sin(time * 7.3) + .05 * Math.sin(time * 12.7 + 1)); U.uCan.value.set(1 * k, .5 * k, .17 * k); }
  dust.rotation.y = Math.sin(time * .02) * .3; dust.position.y = Math.sin(time * .1) * .15; dust.material.color.setRGB(.25 + spill[6] * .4 + key.color.r * .4, .2 + spill[7] * .3 + key.color.g * .3, .2 + spill[8] * .4 + key.color.b * .25); dust.material.opacity = .4;
  const beamOf = demo.on && LASER.auto ? { ...LASER, tilt: -4, ...demo.laser, on: LASER.on && !!demo.laser.on } : LASER;
  F.uWT.value = time % 5000; F.uHz.value = high ? 0 : .0026 * +$('haze').value * night * night; hazeOf.forEach((c, i) => F.uHc.value[i].copy(U.uC.value[c.zone]).multiplyScalar(c.w));
  if (beamOf.on && !hidden.has('Laser')) { if (beamOf.color === 'rainbow') tc.setHSL(time * .1 % 1, 1, .5); else tc.set(beamOf.color); F.uHc.value[7].set(tc.r, tc.g, tc.b).multiplyScalar(1.1 * beamOf.bright); } else F.uHc.value[7].set(0, 0, 0);
  crowdFx.visible = !high && !hidden.has('Crowd') && +$('folk').value > 0; if (crowdFx.visible) { U.uShow.value = time % 3600; people.update(calm ? 0 : dt, time * 2.03, hour, +$('folk').value, cam.position, folkShapes, feet.geometry.attributes.spot); }
  laserFx.update(beamOf, time, night, $('view').clientHeight, !hidden.has('Laser'));
  if (worms.group.visible) { wormLed.set(0, 0, 0); for (let i = 0; i < 7; i++) wormLed.add(U.uC.value[i]); worms.update(dt, { key, hemi, led: wormLed.multiplyScalar(.9), fog: scene.fog, night, high: $('view').clientHeight * dpr, crowd: CROWD }); }
  if (dune.cam) duneStep(dt); else if (!(demo.on && demo.cam)) ctl.update(); if (cam.position.y < FLOOR) cam.position.y = FLOOR;
  if (dune.on && !calm) { const k = worms.shake(cam.position) * .011; if (k > 1e-5) { cam.rotateX(k * Math.sin(now * .071)); cam.rotateZ(k * .8 * Math.sin(now * .053 + 1)); } } // the ground trembles when a worm lands
  comp.render(); compass();
  if (step === undefined && raw > 0 && raw < .5) { slow += raw; if (++frames === 50) { govern(slow / 50); slow = frames = 0; } }
}
// Lowers the sharpness when frames are slow, but takes a step back if it bought no speed (a phone in Low Power Mode is held at 30 frames a second).
let before = 0, floorAt = 0;
function govern(avg) {
  if (before) { if (avg > before * .92) { dpr = Math.min(devicePixelRatio || 1, 2, dpr / .82); floorAt = avg; size(); } before = 0; }
  else if (avg > .027 && dpr > 1 && avg > floorAt * 1.25) { before = avg; dpr = Math.max(1, dpr * .82); size(); }
}
const tentOf = (P, i, c) => P.tentAt ? c.setRGB(...P.tentAt(time, i).map(v => v ** 1.6)) : c.set(P.tent[i]);
const sun = () => key.intensity * Math.max(0, key.position.y - 1.5) / 45;
function start() { rebuild(); setHour(hour); sizeInputs(); laserUi(); if (still.matches) document.body.classList.add('wide'); tab(null); tab('p-time'); go('Crowd'); groups(); if (calm) $('speed').value = 0; $('wait').remove(); gl.setAnimationLoop(n => { if (!planning()) frame(n); }); }
window.stage = { people, ctl, sign, signUi, frame, worms, playDune, dune, setPetals, FLOWER_MODES, govern, pixels: () => ({ leds: px.length, room: pixBuf.length / 4 }), sharp: () => dpr, gl, scene, cam, T, LONG, go, tab, setHour, setProgram, byName, play, demo, LASER, laserUi, zipAll, PROGRAMS, stop: () => gl.setAnimationLoop(null), info: () => { gl.info.autoReset = false; gl.info.reset(); frame(performance.now(), .01); gl.info.autoReset = true; return { calls: gl.info.render.calls, tris: gl.info.render.triangles, dpr }; } };
const planning = () => document.documentElement.classList.contains('planning'), begin = () => requestAnimationFrame(() => setTimeout(start, 30));
if (/^#plan(-|$)/.test(location.hash)) addEventListener('stage-shown', begin, { once: true }); else begin(); // opened on the drawing: the show waits until someone asks for it
