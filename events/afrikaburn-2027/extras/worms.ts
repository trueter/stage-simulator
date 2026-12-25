// Sandworms on the plain beside the stage. A joke layer: shown only while "Play Dune" runs, and never part of the exported files.
// One worm rears up to look at the crowd, travels under the sand and leaps; a herd of larger ones leaps far out on the plain.
import * as T from 'three';
import type { Stage } from '@stage/core';

type V3 = T.Vector3;
/** The light of the scene as the worms see it: their shader is separate from the stage's. */
export interface Surroundings { key: T.DirectionalLight; hemi: T.HemisphereLight; led: V3; fog: T.Fog; high: number; crowd: V3; night: number }

/** Points along the middle of a worm. */
export const N = 28;
const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, between = (t: number, a: number, b: number) => ease((t - a) / (b - a));

// The hide, throat and teeth share one mesh. q = distance behind the head (share of the body; metres for throat and teeth), angle, part (0 hide, 1 throat, 2 tooth), reach towards the centre
function wormShape(rows: number, A: number) {
  const q: number[] = [], ix: number[] = [], tube = (rows: number, part: number, at: (k: number) => number) => { const b = q.length / 4; for (let i = 0; i <= rows; i++) for (let j = 0; j <= A; j++) q.push(at(i / rows), j / A * 6.283185, part, i / rows); for (let i = 0; i < rows; i++) for (let j = 0; j < A; j++) { const p = b + i * (A + 1) + j, n = p + A + 1; ix.push(p, n, p + 1, p + 1, n, n + 1); } };
  tube(rows, 0, k => k ** 1.35); tube(9, 1, k => k * 1.9);
  for (let ring = 0; ring < 4; ring++) for (let j = 0, n = 30 - ring * 4; j < n; j++) { const b = q.length / 4, a = (j + ring * .5) / n * 6.283185, w = 2.2 / n, d = .1 + ring * .34; q.push(d, a - w, 2, 0, d, a + w, 2, 0, d + .2, a, 2, 0, d - .12, a, 2, .5 - ring * .05); ix.push(b, b + 1, b + 3, b + 1, b + 2, b + 3, b + 2, b, b + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('q', new T.Float32BufferAttribute(q, 4)); g.setAttribute('position', new T.BufferAttribute(new Float32Array(q.length / 4 * 3), 3)); g.setIndex(ix); return g;
}
/** The worm beside the stage, and a coarser one for those far out. */
export const wormShapes = () => [wormShape(110, 30), wormShape(56, 16)];
/** Some moonlight, so that they can be seen at night. */
export const MOON = new T.Vector3(.36, .46, .7);
// What the shaders calculate, in functions of their own: tools/unreal/StageApp has them in the words of Unreal, and its tests compare the two.
/** The skin round the middle. q is a corner of wormShape. Out come its place, where it faces, and for the paint: distance behind the head in girths, angle, part, reach. */
export const WORM_GLSL = `void worm(vec4 q,out vec3 w,out vec3 n,out vec4 k){float a=q.y,part=q.z,jaw=pow(abs(cos(a*1.5))+1e-4,.7),d=part<.5?q.x*len:q.x*R; // three jaws, folded shut or spread
        float r=part<.5?R*mix(sqrt(clamp((d+.12*R)/(2.5*R),1e-4,1.))*.97,.93+.16*exp(-d*d/(R*R*.35)),open):R*mix(.1,1.02-.36*q.x,open);
        r*=1.-tail*smoothstep(.55,1.,d/len);
        if(part>1.5)r*=1.-q.w*mix(.2,1.,open);
        float front=d-R*(.1+.95*open)*jaw*exp(-max(d,0.)/(R*.8))*(part>.5?.9:1.);r*=1.+open*.16*jaw*exp(-max(d,0.)/(R*.6));
        float x=clamp(front/len,0.,1.)*float(${N - 2}),i=min(floor(x),float(${N - 3})),t=x-i;int j=int(i);vec3 p0=sp[j],p1=sp[j+1],p2=sp[j+2];
        vec3 c=.5*((1.-t)*(1.-t)*p0+(1.+2.*t-2.*t*t)*p1+t*t*p2),dir=normalize((t-1.)*p0+(1.-2.*t)*p1+t*p2+vec3(0.,1e-5,0.));
        c-=dir*max(-front,0.);vec3 up=normalize(cross(dir,side)+vec3(0.,0.,1e-5)),s=normalize(cross(up,dir)),o=s*cos(a)+up*sin(a);
        if(part<.5)r*=1.+.035*(abs(sin(d*5.2/R))-.5);
        w=c+o*r;n=part<.5?o:-o;k=vec4(d/R,a,part,q.w);}`;
/** Hide, throat or tooth. g and g2 are two sizes of noise, m is where the place faces, which gets a little rough. */
export const HIDE_GLSL = `vec3 hide(vec4 k,float g,float g2,inout vec3 m){
        if(k.z<.5){float f=k.x*5.2/3.14159,e=abs(fract(f)-.5)*2.,groove=smoothstep(.6,1.,e),plate=smoothstep(.36,.5,abs(fract(k.y*3.8197+floor(f)*.5)-.5));
          vec3 c=mix(vec3(.30,.205,.135),vec3(.50,.36,.235),g*.7+g2*.4)*(1.-.62*groove)*(1.-.3*plate);c=mix(c,vec3(.56,.41,.27),smoothstep(.35,.95,m.y)*.55);
          m=normalize(m+.5*(g2-.5)*vec3(1.,.6,-1.));return c;}
        if(k.z<1.5)return mix(vec3(.34,.10,.06),vec3(.02,.006,.005),smoothstep(0.,.8,k.w))*(.55+.7*g2);
        return mix(vec3(.42,.29,.17),vec3(.9,.8,.62),smoothstep(0.,.5,k.w));}`;
/** A cloud of sand where it breaks the surface: its place, how dense it is and how wide, in metres. */
export const PUFF_GLSL = `void puff(vec4 seed,out vec3 w,out float o,out float wide){vec4 e=seed.w<.5?at[0]:at[1];float l=fract(t*(.28+.22*seed.x)+seed.y),a=seed.z*6.2832,fine=step(.55,seed.x),up=mix(1.1,3.2,fine)*(.5+seed.y);
        w=e.xyz+vec3(cos(a),0.,sin(a))*R*(.75+l*(1.1+seed.x))+vec3(0.,R*up*2.*l*(1.-l*mix(.55,1.,fine))+.1,0.);o=e.w*smoothstep(0.,.12,l)*(1.-l)*mix(.62,.9,fine);wide=mix(R*(1.+1.7*l),R*.16,fine);}`;
/** The same for the blow of a landing, age seconds after it. */
export const BLAST_GLSL = `void blast(vec4 seed,out vec3 w,out float o,out float wide){float a=seed.x*6.2832,clod=step(.2,seed.w),q=sqrt(R*G),up=q*mix(.25+2.9*seed.y*seed.y,1.3+2.2*seed.y*seed.y,clod)*at.w,side=q*mix((.5+2.1*seed.z)*(1.15-.7*seed.y),.25+.75*seed.z,clod)*at.w,run=mix((1.-exp(-age*1.9))/1.9,age,clod);
        float y=up*run-.5*G*age*age*clod;w=at.xyz+vec3(cos(a),0.,sin(a))*(R*.8+side*run)+vec3(0.,max(y,0.)+.05,0.);
        o=smoothstep(0.,.05,age)*mix((.24+.22*seed.z)*exp(-age*.9)*smoothstep(3.,1.8,age),.95*step(-.05,y)*smoothstep(3.,2.4,age),clod)*min(1.,at.w*1.2);wide=R*mix((.7+1.1*seed.z)*(1.+.9*age),.08+.26*seed.z*seed.z,clod);}`;
/** Sun or moon, sky and the glow of the stage on a place that faces n. */
export const LIGHT_GLSL = `vec3 light(vec3 n,vec3 w){vec3 s=vec3(0.,2.5,0.)-w;float l=length(s);return keyC*max(dot(n,keyD),0.)+mix(gndC,skyC,n.y*.5+.5)+ledC*max(dot(n,s/l)*.7+.3,0.)*40./(40.+l*l*.12);}`;
const LIGHT = `uniform vec3 keyC,keyD,skyC,gndC,ledC,fogC;uniform vec2 fogR;
${LIGHT_GLSL}
vec3 haze(vec3 c,vec3 w){return mix(c,fogC,clamp((distance(w,cameraPosition)-fogR.x)/(fogR.y-fogR.x)*.85,0.,1.));}`;

interface Pace { key: string; total: number; up: number; down: number; where(k: number): number }

export function sandworms(scene: T.Scene, noiseT: { value: T.Texture }) {
  const L = { keyC: { value: new T.Vector3() }, keyD: { value: new T.Vector3(0, 1, 0) }, skyC: { value: new T.Vector3() }, gndC: { value: new T.Vector3() }, ledC: { value: new T.Vector3() }, fogC: { value: new T.Vector3() }, fogR: { value: new T.Vector2(40, 330) }, noiseT, high: { value: 800 } };
  const group = new T.Group(), shapes = wormShapes(); group.visible = false; scene.add(group);
  const mk = (R: number, detail = 1) => {
    const u = { ...L, sp: { value: Array.from({ length: N }, () => new T.Vector3(0, -50, 0)) }, side: { value: new T.Vector3(1, 0, 0) }, len: { value: 20 }, R: { value: R }, open: { value: 0 }, tail: { value: 0 } };
    const body = new T.Mesh(shapes[detail], new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, vertexShader: `attribute vec4 q;uniform vec3 sp[${N}],side;uniform float len,R,open,tail;varying vec3 w,n;varying vec4 k;${WORM_GLSL}void main(){vec3 at,to;vec4 what;worm(q,at,to,what);w=at;n=to;k=what;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform sampler2D noiseT;varying vec3 w,n;varying vec4 k;${LIGHT}${HIDE_GLSL}
      void main(){vec3 m=normalize(n+1e-5),f=normalize(cross(dFdx(w),dFdy(w))+1e-9);if(k.z>1.5)m=f;float g=texture2D(noiseT,vec2(k.y*.32,k.x*.11)).r,g2=texture2D(noiseT,vec2(k.y*1.27,k.x*.6)).r;
        vec3 c=hide(k,g,g2,m)*light(m,w)*.318;gl_FragColor=vec4(haze(max(c,vec3(0.)),w),1.);}` }));
    body.frustumCulled = false; group.add(body);
    // sand thrown up where it breaks the surface: every grain cloud follows its own small arc
    const M = detail ? 60 : 170, seed = new Float32Array(M * 4); for (let i = 0; i < seed.length; i++) seed[i] = (Math.sin(i * 127.1 + 3) * 43758.5453 % 1 + 1) % 1;
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(M * 3), 3)); dg.setAttribute('seed', new T.BufferAttribute(seed, 4));
    const du = { ...L, R: { value: R }, t: { value: 0 }, at: { value: [new T.Vector4(), new T.Vector4()] } };
    const puff = new T.Points(dg, new T.ShaderMaterial({ uniforms: du, transparent: true, depthWrite: false, vertexShader: `attribute vec4 seed;uniform vec4 at[2];uniform float t,R,high;varying float o;varying vec3 w;${PUFF_GLSL}
      void main(){vec3 here;float dense,wide;puff(seed,here,dense,wide);w=here;o=dense;vec4 p=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*p;gl_PointSize=o<.004?0.:min(220.,wide*projectionMatrix[1][1]*high*.5/max(-p.z,.5));}`,
    fragmentShader: `varying float o;varying vec3 w;${LIGHT}void main(){float r=length(gl_PointCoord-.5)*2.,a=o*smoothstep(1.,.1,r);if(a<.004)discard;gl_FragColor=vec4(haze(vec3(.52,.38,.25)*light(vec3(0.,1.,0.),w)*.318*1.15,w),a);}` }));
    puff.frustumCulled = false; puff.renderOrder = 4; group.add(puff);
    // the blow of a landing: clods fly up and fall back, dust rolls outwards along the ground
    const K = detail ? 130 : 420, hs = new Float32Array(K * 4); for (let i = 0; i < hs.length; i++) hs[i] = (Math.sin(i * 91.7 + 5) * 24634.6345 % 1 + 1) % 1;
    const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.BufferAttribute(new Float32Array(K * 3), 3)); hg.setAttribute('seed', new T.BufferAttribute(hs, 4));
    const hu = { ...L, R: { value: R }, G: { value: 9.8 * (detail ? 1.3 : 1) }, age: { value: 0 }, at: { value: new T.Vector4() } };
    const blast = new T.Points(hg, new T.ShaderMaterial({ uniforms: hu, transparent: true, depthWrite: false, vertexShader: `attribute vec4 seed;uniform vec4 at;uniform float age,R,G,high;varying float o;varying vec3 w;${BLAST_GLSL}
      void main(){vec3 here;float dense,wide;blast(seed,here,dense,wide);w=here;o=dense;vec4 p=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*p;gl_PointSize=o<.004?0.:min(240.,wide*projectionMatrix[1][1]*high*.5/max(-p.z,.5));}`,
    fragmentShader: puff.material.fragmentShader.replace('vec3(.52,.38,.25)', 'vec3(.5,.34,.2)') }));
    blast.frustumCulled = false; blast.visible = false; blast.renderOrder = 4; group.add(blast);
    return { R, u, du, hu, body, puff, blast, mounds: [] as T.Mesh[], hit: -1, pace: null as Pace | null };
  };
  type Worm = ReturnType<typeof mk>;
  const near = mk(1.75, 0);
  // far out: from, to, girth, height of the leap, body length (both in girths; a short body in a high leap leaves the ground completely), seconds in the air, seconds between leaps, head start
  const FAR = [
    [-92, -92, -28, -112, 5, 3, 14, 6.6, 15, 9], [40, -112, 98, -128, 3.6, 4.6, 11, 5, 11, 4], [68, -66, 100, -58, 2.2, 4.4, 9.5, 3.8, 8.5, 7],
    [18, -196, -66, -204, 6, 4, 11, 6, 13, 8], [182, -160, 112, -212, 7, 3, 14, 7, 15, 3], [150, -52, 166, -112, 4.4, 4, 10, 5, 11, 1.5],
    [-122, 18, -148, 84, 5, 4, 11, 5.6, 12.5, 5], [66, 108, 6, 132, 4.6, 4.3, 10, 5.4, 11.5, 9], [-70, 150, -130, 118, 5.5, 3, 14, 6.8, 14, 2],
  ].map(([ax, az, bx, bz, R, high, body, air, every, lead]) => Object.assign(mk(R), { a: new T.Vector3(ax, 0, az), b: new T.Vector3(bx, 0, bz), high: high * R, long: body * R, air, every, lead }));
  // heaped sand, in the same material as the ground: a ring where a worm stands, a long ridge where one travels
  const heaps: Record<string, T.PlaneGeometry> = {};
  function heap(mat: T.Material, ring: boolean, n: number) {
    const known = heaps[`${ring}${n}`]; if (known) { const o = new T.Mesh(known, mat); o.visible = false; group.add(o); return o; }
    const g = heaps[`${ring}${n}`] = new T.PlaneGeometry(2, 2, n, n); g.rotateX(-Math.PI / 2); const p = g.attributes.position, c = p.count;
    for (let i = 0; i < c; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), bump = .82 + .12 * Math.sin(a * 5 + 1) + .08 * Math.sin(a * 11) + .05 * Math.sin(x * 23 + z * 17);
      const h = ring ? Math.exp(-(((r - .46) / .17) ** 2)) * bump : Math.exp(-z * z / .05) * (x > .55 ? Math.exp(-((x - .55) ** 2) / .03) : Math.exp((x - .55) * 1.5)) * (.85 + .2 * Math.sin(x * 19) * Math.sin(z * 14 + x * 5)); p.setY(i, h * Math.max(0, 1 - r ** 6) - .03); }
    g.computeVertexNormals(); const at = (k: string, s: number, f: (v: number, i: number) => number) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(c * s).map(f), s)); at('aE0', 4, () => 0); at('aE1', 4, () => 0); at('aSky', 2, (_, i) => i % 2 ? 0 : 1); at('aPx', 1, () => -1);
    const o = new T.Mesh(g, mat); o.visible = false; group.add(o); return o;
  }
  let edge = 14; const v = new T.Vector3(), H = new T.Vector3(), P = (x: number, z: number) => new T.Vector3(x, 0, z);
  const put = (o: T.Object3D, p: V3, sx: number, sy: number, sz: number, turn = 0) => { o.visible = sy > .02; o.position.copy(p); o.scale.set(sx, Math.max(sy, .001), sz); o.rotation.y = turn; };
  const flat = (m: Worm) => { for (const o of m.mounds) o.visible = false; };
  // standing up out of the sand, bent towards `to`
  function rear(m: Worm, at: V3, to: V3, t: number, rise: number, open: number) {
    const R = m.R, tall = R * 7.6 * rise, below = R * 3, len = tall + below, S = m.u.sp.value; H.subVectors(to, at).setY(0).normalize(); m.u.side.value.set(-H.z, 0, H.x);
    const bend = (1.35 + .22 * Math.sin(t * .9) + .3 * open) * rise, sway = Math.sin(t * 1.25) * R * .8 * rise; let x = 0, y = -below; const ds = len / (N - 2);
    for (let i = N - 1; i >= 0; i--) { const s = (N - 1 - i) * ds - below, k = Math.max(0, s / Math.max(tall, .1)), a = bend * k * k; S[i].copy(at).addScaledVector(H, x).addScaledVector(m.u.side.value, sway * k * k + R * 1.1 * rise * Math.sin(k * 4.4 - t * .8) * Math.min(1, k * 2)).setY(y); x += Math.sin(a) * ds; y += Math.cos(a) * ds; }
    m.u.len.value = len; m.u.open.value = open; m.u.tail.value = 0; m.body.visible = rise > .01;
  }
  // leaping from a to b: the body follows its head along an arch and dives straight down
  // It slows a little towards the top, falls faster than it rose and drives into the sand at full speed. `s` is the time since take-off, `air` the whole leap in seconds.
  function pace(m: Worm, W: number, high: number, arch: number, body: number): Pace {
    const key = [W, high, body].join(); if (m.pace?.key === key) return m.pace; const total = arch + body + m.R * 2, C = 160, at = [0];
    for (let i = 1; i <= C; i++) { const d = (i - .5) / C * total - m.R, h = d > 0 && d < arch ? Math.sin(d / arch * Math.PI) : 0; at.push(at[i - 1] + 1 / Math.sqrt(d < arch / 2 ? 1 - .72 * h : .28 + 1.9 * (1 - h))); }
    const end = at[C], when = (d: number) => { const f = (d + m.R) / total * C, i = Math.min(C - 1, Math.floor(f)); return (at[i] + (at[i + 1] - at[i]) * (f - i)) / end; };
    return m.pace = { key, total, up: when(0), down: when(arch), where: (k: number) => { let i = 1; while (i < C && at[i] < k * end) i++; return (i - 1 + (k * end - at[i - 1]) / (at[i] - at[i - 1])) / C * total - m.R; } };
  }
  function leap(m: Worm, a: V3, b: V3, high: number, s: number, air: number, body: number) {
    const k = s / air, W = a.distanceTo(b) / 2, S = m.u.sp.value, arch = Math.PI * Math.sqrt((W * W + high * high) / 2), go = pace(m, W, high, arch, body), head = go.where(Math.max(0, Math.min(1, k))); H.subVectors(b, a).normalize(); m.u.side.value.set(-H.z, 0, H.x);
    for (let i = 0; i < N; i++) { const s = head - i / (N - 2) * body; if (s < 0) S[i].copy(a).setY(s); else if (s > arch) S[i].copy(b).setY(arch - s); else { const g = s / arch * Math.PI; S[i].copy(a).addScaledVector(H, W * (1 - Math.cos(g))).setY(high * Math.sin(g)); } }
    m.u.len.value = body; m.u.open.value = .6 * between(head, 0, arch * .3) * (1 - between(head, arch * .75, arch * .97)); m.u.tail.value = 1; m.body.visible = k > 0 && k < 1;
    const out = s - go.up * air, hit = s - go.down * air; blow(m, hit > 0 ? b : a, hit > 0 ? hit : out, hit > 0 ? 1 : .55); m.hit = hit;
    return [k > 0 && head < body + m.R ? between(head, -m.R, m.R) * (1 - between(head, body - 2, body + m.R)) : 0, hit];
  }
  function blow(m: Worm, at: V3, age: number, force: number) { m.blast.visible = age > 0 && age < 3; if (m.blast.visible) { m.hu.age.value = age; m.hu.at.value.set(at.x, 0, at.z, force); } }
  // the landing: a crater rim that jumps up and settles, and a wave of sand running outwards
  function crater(m: Worm, rim: T.Mesh, wave: T.Mesh, at: V3, hit: number, gone: number) {
    if (hit <= 0) return; const R = m.R, up = between(hit, 0, .12), left = 1 - between(hit, gone - 2, gone); put(rim, at, R * (3 + 1.3 * up), R * (.5 + .75 * Math.exp(-hit * 2.2)) * up * left, R * (3 + 1.3 * up));
    if (hit < 1.6) put(wave, at, R * (4 + 9 * (1 - Math.exp(-hit * 1.6))), R * .5 * Math.exp(-hit * 1.7) * between(hit, .05, .2) * (1 - between(hit, 1.1, 1.6)), R * (4 + 9 * (1 - Math.exp(-hit * 1.6))));
  }
  const LOOP = 26; let t = 0, floorMat: T.Material | undefined;
  return {
    group, home: () => v.set(edge + 9, 4, -5), // where the near worm shows itself
    near, far: FAR, edge: () => edge, // for tools/unreal/StageApp
    stage(st: Stage, mat: T.Material) { let x = 0; for (const m of st.meshes) if (m.mat !== 'floor' && m.group !== 'Tent') { m.geo.computeBoundingBox(); x = Math.max(x, m.geo.boundingBox!.max.x); } edge = Math.max(12, x + 2); if (!floorMat) { floorMat = mat; near.mounds = [heap(mat, true, 40), heap(mat, true, 40), heap(mat, false, 40), heap(mat, true, 40)]; for (const m of FAR) m.mounds = [heap(mat, true, 20), heap(mat, true, 20), heap(mat, true, 20)]; } },
    set(on: boolean) { group.visible = on; t = 0; },
    update(dt: number, { key, hemi, led, fog, high, crowd, night }: Surroundings) {
      if (!group.visible) return; t += dt; const c = (o: V3, l: T.Color, k: number) => o.set(l.r * k, l.g * k, l.b * k);
      c(L.keyC.value, key.color, key.intensity); L.keyD.value.copy(key.position).sub(key.target.position).normalize(); c(L.skyC.value, hemi.color, hemi.intensity); c(L.gndC.value, hemi.groundColor, hemi.intensity); c(L.fogC.value, fog.color, 1); L.fogR.value.set(fog.near, fog.far); L.skyC.value.addScaledVector(MOON, night);
      L.ledC.value.copy(led); L.high.value = high;
      { const m = near, R = m.R, home = P(edge + 9, -5), start = P(edge + 27, -13), end = P(edge + 6, -13), out = P(edge + 34, -34), k = t % LOOP, [r0, r1, ridge, wave] = m.mounds, e = m.du.at.value; flat(m); m.du.t.value = t; m.body.visible = m.blast.visible = false; m.hit = -1; e[0].w = e[1].w = 0;
        const travel = (a: V3, b: V3, u: number) => { if (u <= 0 || u >= 1) return; H.lerpVectors(a, b, u); const s = between(u, 0, .15) * (1 - between(u, .88, 1)); put(ridge, H, R * 4.6, R * .75 * s, R * 2.4, -Math.atan2(b.z - a.z, b.x - a.x)); e[1].set(H.x, 0, H.z, .55 * s); };
        travel(out, home, k / 3);
        if (k > 2.6 && k < 14.6) { const rise = between(k, 2.7, 5.4) * (1 - between(k, 11.6, 14.4)), stir = Math.max(between(k, 2.5, 3.2) * (1 - between(k, 5, 7.5)), between(k, 11.4, 12) * (1 - between(k, 13.6, 14.6))); rear(m, home, crowd, k, rise, between(k, 5, 6.4) * (1 - between(k, 10.3, 11.6)) * (.86 + .14 * Math.sin(k * 5))); put(r0, home, R * 3.5, R * .62 * between(k, 2.5, 4) * (1 - between(k, 13.4, 14.6)), R * 3.5); e[0].set(home.x, 0, home.z, Math.max(stir, .16 * rise)); }
        travel(home, start, (k - 14.4) / 3);
        if (k > 17 && k < 24.6) { const [x, hit] = leap(m, start, end, R * 3.1, k - 17.2, 4.4, R * 14); put(r0, start, R * 3.3, R * .55 * between(k, 17, 17.6) * (1 - between(k, 21, 24)), R * 3.3); crater(m, r1, wave, end, hit, 4.4); e[0].set(start.x, 0, start.z, x); e[1].set(end.x, 0, end.z, hit > 0 ? 1 - between(hit, .8, 3) : 0); }
        travel(end, out, (k - 22.4) / 3.5); }
      for (const m of FAR) { const { R, a, b } = m, e = m.du.at.value; flat(m); m.du.t.value = t * .6; const [x, hit] = leap(m, a, b, m.high, (t + m.lead) % m.every, m.air, m.long), y = hit > 0 ? 1 - between(hit, .8, 3) : 0; m.puff.visible = x + y > .01; if (x > .01) put(m.mounds[0], a, R * 3.3, R * .5 * x, R * 3.3); crater(m, m.mounds[1], m.mounds[2], b, hit, 4); e[0].set(a.x, 0, a.z, x); e[1].set(b.x, 0, b.z, y); }
    },
    shake: (from: V3) => { let k = 0; if (group.visible) for (const m of [near, ...FAR]) if (m.hit > 0 && m.hit < 1.5) k += Math.exp(-m.hit * 3.2) * m.R * 9 / (m.mounds[1].position.distanceTo(from) + 6); return Math.min(1.2, k); }, // how hard the ground trembles here
    at: (s: number) => { t = s; },
  };
}
