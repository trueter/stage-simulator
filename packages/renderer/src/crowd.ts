// The people around the stage. Each one has an own body, outfit, LEDs, way of dancing and plan for the night: they walk in from the plain, find a spot, dance, and leave again.
// The code here moves the joints and writes them into a small table; the shader bends one shared body by it. Each kind of hat, cloth or LED is its own little mesh, drawn only for those who wear it.
import * as T from 'three'
import { DANCERS } from '@stage/core'
import type { CrowdPlan, Island, Point2, Point3, Stage } from '@stage/core'
import type { Bake } from './bake.ts'

export const PEOPLE = 110, ROWS = PEOPLE + DANCERS, ROW = 15, BEATS = 2.03 // ROWS: the dancers of a theme come after the people. ROW: how many texels describe one person. BEATS: so many a second they dance to
/** Things that somebody can wear, by their number. HIDE is the body itself. */
export const HIDE = -1, WEAR = { brim: 0, beanie: 1, hair: 2, afro: 3, mohawk: 4, ears: 5, skirt: 6, coat: 7, scarf: 8, beard: 9, shades: 10, pack: 11, neck: 12, belt: 13, wrists: 14, ankles: 15, band: 16, hems: 17, halo: 18, specs: 19, staff: 20, spine: 21, tutu: 22, bun: 23, bikini: 24 } // the bits of 24 and more fit into a texel only without the brim, bit 0
const SKIN = 0, TOP = 1, LEGS = 2, HAIR = 3, SHOE = 4, LED = 5, SECOND = 6, DARK = 7, ARM = 8, SHIN = 9
const BODY = 0, HEAD = 1, UARM = 2, FARM = 3, THIGH = 6, CALF = 7 // left side; the right side adds 2

interface Part { g: T.BufferGeometry; bone: number; mat: number; wear: number; u: ((x: number, y: number) => number) | null }
/** Somebody in the crowd: what they are like, where they are and how they move. */
type Person = Record<string, any>
type Spot = [x: number, z: number]
export function bodyShapes() { // [what it is, its shape]: first the body, then everything that can be worn
  const list: Part[] = [], add = (g: any, bone: number, mat: number, wear: number = HIDE, u: Part['u'] = null) => { if (!g.index) { const n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)) } list.push({ g, bone, mat, wear, u }) }
  const lathe = (pts: number[][], n = 9) => new T.LatheGeometry(pts.map((p: any) => new T.Vector2(...p)), n), ring = (r: number, tube: number, n = 12) => new T.TorusGeometry(r, tube, 3, n).rotateX(Math.PI / 2), rod = (a: number, b: number, l: number, y: number, x: number, n = 6) => new T.CylinderGeometry(a, b, l, n, 1, true).translate(x, y, 0)
  const joint = (r: number, n: number, m: number) => new T.SphereGeometry(r, n, m).rotateY(Math.PI / 2) // its corners stand where those of a rod do. So it stays hidden inside a wider rod, and the edge between two colours is clean
  const top = lathe([[.001, .885], [.168, .885], [.158, .95], [.13, 1.09], [.165, 1.27], [.175, 1.37], [.125, 1.45], [.052, 1.485]], 12).scale(1.1, 1, .68), at = top.attributes.position
  for (let i = 0; i < at.count; i++) if (at.getY(i) < .9) at.setZ(i, at.getZ(i) * 1.15) // the hem has room for a leg that swings forward
  add(top, BODY, TOP); add(lathe([[.001, .79], [.1, .8], [.15, .86], [.155, .89]], 12).scale(1.1, 1, .68), BODY, LEGS)
  add(rod(.05, .055, .12, 1.5, 0), BODY, SKIN)
  add(new T.SphereGeometry(.1, 10, 8).scale(.86, 1.18, 1).translate(0, 1.645, 0), HEAD, SKIN)
  add(new T.ConeGeometry(.017, .05, 4).rotateX(-1.9).translate(0, 1.635, -.105), HEAD, SKIN)
  for (const s of [-1, 1]) {
    const r = s < 0 ? 0 : 2; add(new T.SphereGeometry(.012, 5, 4).translate(s * .034, 1.665, -.089), HEAD, DARK)
    add(rod(.052, .043, .29, 1.265, s * .195), UARM + r, TOP); add(new T.SphereGeometry(.057, 7, 5).translate(s * .19, 1.405, 0), UARM + r, TOP)
    add(rod(.041, .034, .26, .99, s * .195), FARM + r, ARM); add(joint(.042, 6, 4).translate(s * .195, 1.12, 0), FARM + r, ARM); add(joint(.041, 6, 4).scale(.75, 1.25, 1).translate(s * .195, .824, 0), FARM + r, SKIN)
    add(lathe([[.062, .48], [.08, .8], [.068, .9]], 7).translate(s * .09, 0, 0), THIGH + r, LEGS); add(joint(.072, 7, 5).translate(s * .088, .885, 0), THIGH + r, LEGS)
    add(rod(.062, .046, .42, .27, s * .09, 7), CALF + r, SHIN); add(joint(.061, 7, 4).translate(s * .09, .48, 0), CALF + r, SHIN)
    add(new T.BoxGeometry(.1, .085, .25).translate(s * .09, .0425, -.045), CALF + r, SHOE)
    add(ring(.043, .013, 9).translate(s * .195, .9, 0), FARM + r, LED, WEAR.wrists); add(ring(.066, .014, 9).translate(s * .09, .13, 0), CALF + r, LED, WEAR.ankles)
    add(new T.ConeGeometry(.032, .15, 5).translate(s * .055, 1.82, 0), HEAD, LED, WEAR.ears)
    add(new T.TorusGeometry(.03, .008, 4, 9).translate(s * .037, 1.665, -.1), HEAD, LED, WEAR.specs)
    add(new T.BoxGeometry(.062, .034, .012).translate(s * .036, 1.667, -.098), HEAD, DARK, WEAR.shades)
    add(rod(.066, .06, .3, 1.262, s * .195), UARM + r, SECOND, WEAR.coat); add(new T.SphereGeometry(.068, 7, 5).translate(s * .19, 1.405, 0), UARM + r, SECOND, WEAR.coat)
    add(rod(.012, .012, .46, 1.2, s * .1, 4).rotateX(0).translate(0, 0, -.118), BODY, LED, WEAR.hems, (x: number, y: number) => y)
  }
  // hats and hair
  add(lathe([[.21, 1.7], [.2, 1.712], [.098, 1.72], [.09, 1.81], [.001, 1.82]], 12), HEAD, SECOND, WEAR.brim); add(ring(.101, .011).translate(0, 1.732, 0), HEAD, LED, WEAR.band)
  add(new T.SphereGeometry(.108, 9, 5, 0, 6.2832, 0, 1.5).scale(.92, 1.2, 1.04).translate(0, 1.67, .004), HEAD, SECOND, WEAR.beanie)
  add(new T.SphereGeometry(.112, 9, 6, 0, 6.2832, 0, 1.45).scale(.9, 1.15, 1).translate(0, 1.66, .016), HEAD, HAIR, WEAR.hair); add(lathe([[.075, 1.33], [.1, 1.45], [.1, 1.68]], 8).scale(.95, 1, .5).translate(0, 0, .075), HEAD, HAIR, WEAR.hair)
  add(new T.SphereGeometry(.17, 9, 7).translate(0, 1.72, .03), HEAD, HAIR, WEAR.afro); add(new T.SphereGeometry(.112, 9, 6, 0, 6.2832, 0, 1.45).scale(.9, 1.15, 1).translate(0, 1.66, .016), HEAD, HAIR, WEAR.bun); add(new T.SphereGeometry(.055, 7, 5).translate(0, 1.82, .05), HEAD, HAIR, WEAR.bun)
  for (let i = 0; i < 5; i++) add(new T.ConeGeometry(.026, .15, 4).rotateX(-.75 + i * .42).translate(0, 1.8 - Math.abs(i - 1.6) * .024, -.06 + i * .042), HEAD, LED, WEAR.mohawk, () => i / 5)
  add(new T.SphereGeometry(.068, 7, 5).scale(1, 1.1, .7).translate(0, 1.575, -.058), HEAD, HAIR, WEAR.beard)
  // clothes
  add(lathe([[.25, .62], [.2, .885], [.185, .945], [.1, 1.0]], 12).scale(1, 1, .82), BODY, LEGS, WEAR.skirt); for (const [a, y] of [[.27, .74], [.25, .81], [.21, .87]]) add(lathe([[a, y], [.19, y + .08], [.1, .99]], 13), BODY, SECOND, WEAR.tutu); add(ring(.268, .009, 18).translate(0, .742, 0), BODY, LED, WEAR.tutu)
  add(lathe([[.27, .5], [.22, .8], [.18, 1.05], [.2, 1.3], [.17, 1.42], [.08, 1.48]], 10).scale(1.08, 1, .78), BODY, SECOND, WEAR.coat); add(ring(.27, .013, 16).scale(1.08, 1, .78).translate(0, .5, 0), BODY, LED, WEAR.hems)
  add(new T.TorusGeometry(.082, .034, 5, 10).rotateX(1.5).translate(0, 1.485, 0), BODY, SECOND, WEAR.scarf)
  add(new T.BoxGeometry(.25, .34, .13).translate(0, 1.25, .17), BODY, DARK, WEAR.pack); add(new T.TorusGeometry(.085, .011, 4, 14).translate(0, 1.27, .24), BODY, LED, WEAR.pack)
  add(ring(.095, .012).rotateX(-.25).translate(0, 1.455, -.012), BODY, LED, WEAR.neck); add(ring(.158, .013, 16).scale(1.1, 1, .7).translate(0, .955, 0), BODY, LED, WEAR.belt)
  for (let i = 0; i < 6; i++) add(new T.TorusGeometry(.055 - i * .004, .01, 3, 5, Math.PI).translate(0, 1.38 - i * .075, .128), BODY, LED, WEAR.spine, () => i / 6)
  add(new T.TorusGeometry(.17, .011, 4, 18).rotateX(1.25).translate(0, 1.83, .06), HEAD, LED, WEAR.halo)
  add(rod(.012, .012, 1.75, 1.0, .235, 5), FARM + 2, DARK, WEAR.staff); add(new T.IcosahedronGeometry(.1, 1).translate(.235, 1.92, 0), FARM + 2, LED, WEAR.staff); add(new T.TorusGeometry(.15, .01, 4, 14).translate(.235, 1.92, 0), FARM + 2, LED, WEAR.staff)
  add(lathe([[.15, 1.262], [.172, 1.3], [.178, 1.345], [.166, 1.372]], 12).scale(1.1, 1, .68), BODY, SECOND, WEAR.bikini); add(lathe([[.03, .787], [.107, .797], [.158, .86], [.166, .892], [.172, .915]], 12).scale(1.1, 1, .7), BODY, SECOND, WEAR.bikini); for (const s of [-1, 1]) add(rod(.009, .009, .13, 1.4, s * .07, 4).translate(0, 0, -.1), BODY, SECOND, WEAR.bikini)
  const merge = (part: any[]) => { const nv = part.reduce((a: number, o: any) => a + o.g.attributes.position.count, 0), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Q = new Float32Array(nv * 4), ix = []; let i = 0
    for (const { g, bone, mat, wear, u } of part) { const p = g.attributes.position, q = g.attributes.normal, uv = g.attributes.uv; for (const k of g.index.array) ix.push(k + i); P.set(p.array, i * 3); N.set(q.array, i * 3); for (let j = 0; j < p.count; j++) Q.set([bone, mat, wear, u ? u(p.getX(j), p.getY(j)) : uv ? uv.getX(j) : 0], (i + j) * 4); i += p.count }
    const out = new T.InstancedBufferGeometry(); out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); out.setAttribute('part', new T.BufferAttribute(Q, 4)); out.setIndex(ix); out.setAttribute('me', new T.InstancedBufferAttribute(new Float32Array(ROWS), 1)); out.instanceCount = 0; return out }
  return [HIDE, ...Object.values(WEAR)].map(w => [w, merge(list.filter(o => o.wear === w))])
}

// Row of texels per person: 0-3 joints, 4 LED colour and pattern, 5 second LED colour and pace, 6 top, 7 legs, 8 skin, 9 hair, 10 second cloth, 11 what they wear (one bit for each) and what is bare, 12 build, then place (x, z, turn, size) and how the lights reach them (13 and 14; the last numbers of 8, 9 sky and candles)
export const BODY_GLSL = `attribute vec4 part;attribute float me;vec4 aE0,aE1;vec2 aSky;float aPx=-1.;uniform sampler2D uFolk;uniform float uShow;varying vec3 vCol,vLamp;
vec4 folk(int k){return texelFetch(uFolk,ivec2(k,int(me+.5)),0);}
void rx(inout vec3 p,float a){float c=cos(a),s=sin(a);p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);}
void rz(inout vec3 p,float a){float c=cos(a),s=sin(a);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
void ry(inout vec3 p,float a){float c=cos(a),s=sin(a);p.xz=vec2(p.x*c+p.z*s,p.z*c-p.x*s);}
void bend(inout vec3 p,inout vec3 n,vec3 o,float x,float z){p-=o;rx(p,x);rx(n,x);rz(p,z);rz(n,z);p+=o;}
bool on(int k){return ((int(folk(11).y+.5)>>k)&1)==1;}
float near(float a,float b){return 1./(1.+30.*(a*a+b*b));}
/* What the LEDs that somebody wears throw on their own clothes and skin. The app has the same in Crowd.ush, and a test compares the two. p: where a corner was made. */
vec3 worn(vec3 p,int bone){
  float r=length(p.xz),b=abs(p.x),k=0.;
  if(bone<6){
    if(on(12))k+=near(r-.095,p.y-1.455);
    if(on(16))k+=near(r-.101,p.y-1.732);
    if(on(18))k+=near(r-.17,p.y-1.83);
    if(on(19))k+=near(p.y-1.665,p.z+.1);
    if(on(4)||on(5))k+=near(r,p.y-1.8);
    if(on(11))k+=near(length(vec2(p.x,p.y-1.27))-.085,p.z-.24);
    if(on(21))k+=near(length(vec2(p.x,p.y-clamp(p.y,1.,1.38))),p.z-.128);
  }
  if(bone<2||bone>=6){
    if(on(13))k+=near(r-.16,p.y-.955);
    if(on(17))k+=near(r-.27,p.y-.5);
    if(on(22))k+=near(r-.268,p.y-.742);
  }
  if((bone==3||bone==5)&&on(14))k+=near(length(vec2(b-.195,p.z))-.043,p.y-.9);
  if((bone==7||bone==9)&&on(15))k+=near(length(vec2(b-.09,p.z))-.066,p.y-.13);
  vec4 l=folk(4);return (l.w<.01?l.rgb:(l.rgb+folk(5).rgb)*.39)*(k/(1.+.4*k))*(vCol*.07+.0085);
}
void person(vec3 p0,vec3 n0,out vec3 p,out vec3 n){
  p=p0;n=n0;vCol=vec3(0.);vLamp=vec3(0.);int bone=int(part.x+.5),mat=int(part.y+.5),wear=int(floor(part.z+.5));vec4 w=folk(11),b=folk(12);
  vec4 body=folk(0),aL=folk(1),aR=folk(2),leg=folk(3);
  if(bone==0){float k=smoothstep(1.,1.38,p.y);p.x*=mix(b.y,b.x,k);p.z*=mix(b.z,1.,k*.7);}
  else if(bone>=6){float s=bone<8?-1.:1.;float cx=s*.09;p.x=cx+(p.x-cx)*b.w+s*(b.y-1.)*.07;p.z*=mat==4?1.:b.w;}
  else if(bone>=2){float s=bone<4?-1.:1.;p.x+=s*(b.x-1.)*.17;}
  float side=bone==2||bone==3||bone==6||bone==7?-1.:1.;
  if(bone>=6){vec2 l=side<0.?leg.xy:leg.zw;float hx=side*(.09+(b.y-1.)*.07);if(bone==7||bone==9)bend(p,n,vec3(hx,.48,0.),-l.y,0.);bend(p,n,vec3(hx,.9,0.),l.x,side*.035);}
  else{
    if(bone>=2){vec4 a=side<0.?aL:aR;float sx=side*(.19+(b.x-1.)*.17);if(bone==3||bone==5)bend(p,n,vec3(sx,1.12,0.),a.z,0.);vec3 so=vec3(sx,1.405,0.);p-=so;rz(p,side*a.y);rz(n,side*a.y);rx(p,a.x);rx(n,a.x);p+=so;}
    if(bone==1){vec3 o=vec3(0.,1.5,0.);p-=o;ry(p,aR.w);ry(n,aR.w);p+=o;bend(p,n,o,aL.w,0.);}
    vec3 o=vec3(0.,.92,0.);p-=o;ry(p,body.w);ry(n,body.w);p+=o;bend(p,n,o,body.y,body.x);
    if(wear==6||wear==22||wear==7||wear==17){float k=smoothstep(1.,.5,p0.y);p.z*=1.+k*abs(sin(leg.x)-sin(leg.z))*.8;p.z-=k*(sin(leg.x)+sin(leg.z))*.2;}
  }
  if(wear==20){vec3 hand=vec3(.195+(b.x-1.)*.17,.85,0.),q=n;bend(hand,q,vec3(.19,1.12,0.),aR.z,0.);vec3 so=vec3(.19+(b.x-1.)*.17,1.405,0.);hand-=so;rz(hand,aR.y);rx(hand,aR.x);hand+=so;p=p0-vec3(.235,.95,0.);rz(p,-.12+.1*body.x);rx(p,.2*sin(aR.x*3.));p+=hand;n=n0;} // a staff stays upright in the hand
  p.y+=body.z;vec4 here=folk(13);ry(p,here.z);ry(n,here.z);p=p*here.w+vec3(here.x,here.w>0.?.015:-50.,here.y);aE0=folk(14);aE1=vec4(folk(6).w,folk(7).w,folk(10).w,b.x>0.?folk(11).x:0.);aSky=vec2(folk(8).w,folk(9).w);
  vec4 l1=folk(4),l2=folk(5);
  if(mat==5){float t=part.w*l2.w+uShow*l1.w,k=.5+.5*sin(6.2832*t);vLamp=l1.w<.01?l1.rgb:mix(l1.rgb,l2.rgb,k)*(.55+.45*k);vCol=vec3(.1);}
  else vCol=mat==1?folk(6).rgb:mat==2?folk(7).rgb:mat==3?folk(9).rgb:mat==4?vec3(.035,.028,.025):mat==6?folk(10).rgb:mat==7?vec3(.018):mat==8?(w.z>.5?folk(8).rgb:folk(6).rgb):mat==9?(w.w>.5?folk(8).rgb:folk(7).rgb):folk(8).rgb;
  if(mat!=5)vLamp=worn(p0,bone);
}`

// ---- Who they are ----
const hex = (h: number) => { const c = new T.Color(h); return [c.r, c.g, c.b] }
export const SKINS = [0xf0c8a4, 0xe0ac80, 0xc68a5c, 0x9a6238, 0x74452a, 0x4c2c1c, 0x38201a].map(hex), HAIRS = [0x15100e, 0x2a1a12, 0x4a2c18, 0x8a5a2c, 0xc89a50, 0xb04a24, 0xd8d0c8, 0xe0409a, 0x3a9ad0, 0x7a4ac8].map(hex)
export const TOPS = [0x181418, 0x2a2430, 0xe8ddcc, 0xb23a48, 0xd0762a, 0xe0b040, 0x3a7a72, 0x2c4a8a, 0x6a3a80, 0xc85a90, 0x8a9a5a, 0x7a5236, 0xa8c4c8, 0xf0e6d8].map(hex), PANTS = [0x141216, 0x22263a, 0x3a3230, 0x6a5238, 0x8a7a60, 0x4a2a50, 0x2a4a48, 0x9a3a4a, 0xb8a888, 0x505a3a].map(hex), COATS = [0xe8dcc8, 0x5a3a26, 0x7a2a5a, 0x2a2a3a, 0xc8862a, 0x3a6a78, 0xa83a30, 0xd8a8c0, 0x4a3a7a].map(hex)
export const LEDS = [0xff2a7a, 0xff7a1a, 0xffc030, 0x40ff70, 0x20e0e0, 0x3070ff, 0x9a40ff, 0xff40e0, 0xfff0d8, 0xff3030].map(hex)

// Ways of moving: t counts beats, k and q are the person's own numbers (0 to 1), e is how much energy they put in.
// Each fills j: 0 lean sideways, 1 lean back, 2 jump, 3 twist, 4-6 left arm (forward, out, elbow), 7 nod, 8-10 right arm, 11 head turn, 12-13 left hip and knee, 14-15 right hip and knee
const { sin, cos, abs, max, min, PI } = Math, up = (v: number) => max(0, v)
type Joints = number[] | Float32Array
const arms = (j: Joints, a: number, b: number, c: number, d: number, e: number, f: number) => { j[4] = a; j[5] = b; j[6] = c; j[8] = d; j[9] = e; j[10] = f }, knees = (j: Joints, l: number, r: number, spread = 0) => { j[12] = l * .5 + spread; j[13] = l; j[14] = r * .5 - spread; j[15] = r }
const MOVES: Record<string, (j: Joints, t: number, k: number, q: number, e: number) => void> = {
  sway(j: Joints, t: number, k: number, q: number, e: number) { const s = sin(t * PI * .5), c = cos(t * PI * .5); j[0] = .1 * s * e; j[3] = .16 * c; j[1] = -.04; j[7] = -.06 + .05 * sin(t * PI); j[11] = .3 * sin(t * .4 + k * 6); arms(j, .25 + .2 * s, .18, .7 + .5 * q, .25 - .2 * s, .18, .7 + .4 * k); knees(j, .16 + .14 * s * e, .16 - .14 * s * e) },
  hands(j: Joints, t: number, k: number, q: number, e: number) { const b = abs(sin(t * PI)); j[2] = .07 * b * e; j[1] = .05; j[7] = .22; j[0] = .05 * sin(t * PI * .5); arms(j, 2.6 + .25 * sin(t * PI * 2), .25 + .2 * q, .3 + .3 * b, 2.7 + .25 * sin(t * PI * 2 + .6), .2 + .25 * k, .25 + .3 * b); knees(j, .3 * (1 - b), .3 * (1 - b)) },
  pump(j: Joints, t: number, k: number, q: number, e: number) { const b = .5 + .5 * sin(t * PI * 2), s = sin(t * PI); j[0] = .06 * s; j[3] = .22 * s * e; j[7] = -.12 * b; arms(j, .5, .12, 1.5, 2.2 + .55 * b * e, .12, .9 - .7 * b); if (q > .5) { const a = j.slice(4, 7); arms(j, j[8], j[9], j[10], a[0], a[1], a[2]) } knees(j, .2 + .2 * b, .2 + .1 * b, .05) },
  shuffle(j: Joints, t: number, k: number, q: number, e: number) { const a = sin(t * PI), l = up(a), r = up(-a); j[2] = .025 * abs(cos(t * PI)); j[1] = -.12; j[3] = .15 * a; arms(j, .5 - .7 * a * e, .15, 1.5, .5 + .7 * a * e, .15, 1.5); j[12] = .75 * l * e - .25 * r; j[13] = 1.1 * l * e + .1; j[14] = .75 * r * e - .25 * l; j[15] = 1.1 * r * e + .1; j[7] = .05 },
  flow(j: Joints, t: number, k: number, q: number, e: number) { const u = t * .5 * PI; j[0] = .16 * sin(u * .5) * e; j[1] = .08 * sin(u * .37 + 1); j[3] = .4 * sin(u * .5 + .7) * e; j[7] = .18; j[11] = .4 * sin(u * .5); arms(j, 1.4 + .9 * sin(u * .5), .55 + .4 * sin(u * .5 + 1), .5 + .4 * sin(u + .5), 1.4 + .9 * sin(u * .5 + 2 + k), .55 + .4 * sin(u * .5 + 3), .5 + .4 * sin(u + 2)); knees(j, .2 + .18 * sin(u * .5), .2 - .18 * sin(u * .5)) },
  nod(j: Joints, t: number, k: number, q: number) { const b = .5 + .5 * cos(t * PI * 2); j[7] = -.2 * b; j[1] = -.03 * b; j[3] = .1 * sin(t * .3 + k * 6); arms(j, .12, .1, q > .5 ? 1.9 : .3, .9 * k > .4 ? .55 : .1, .08, .9 * k > .4 ? 1.5 : .3); knees(j, .1 * b, .04 + .1 * b) },
  stomp(j: Joints, t: number, k: number, q: number, e: number) { const a = sin(t * PI), l = up(a), r = up(-a); j[1] = -.3 * e; j[7] = -.15 - .15 * abs(cos(t * PI)); j[0] = .08 * a; arms(j, .9 + .5 * r, .3, 1.3, .9 + .5 * l, .3, 1.3); j[12] = .95 * l * e + .15; j[13] = 1.2 * l * e + .25; j[14] = .95 * r * e + .15; j[15] = 1.2 * r * e + .25 },
  wave(j: Joints, t: number, k: number, q: number, e: number) { const s = sin(t * PI * .5); j[0] = .13 * s * e; j[7] = .15; arms(j, 2.95, .1 + .3 * s, .15, q > .4 ? 2.95 : .3, q > .4 ? .1 - .3 * s : .15, q > .4 ? .15 : 1); knees(j, .1 + .1 * s, .1 - .1 * s) },
  twist(j: Joints, t: number, k: number, q: number, e: number) { const s = sin(t * PI); j[3] = .5 * s * e; j[1] = -.08; j[11] = -.35 * s * e; arms(j, .7 + .5 * s, .35, 1.3, .7 - .5 * s, .35, 1.3); const d = .45 + .25 * sin(t * PI * .25 + k * 6); knees(j, d, d) },
  chat(j: Joints, t: number, k: number, q: number) { const s = sin(t * .9 + k * 9); j[0] = .04 * sin(t * .35 + k * 7); j[7] = .06 * sin(t * 1.3 + q * 5); j[11] = .35 * sin(t * .28 + q * 9); arms(j, .3 + .25 * up(s), .12, 1.1 + .5 * up(s), .12, .1, q > .5 ? 1.5 : .25); knees(j, .04, .14) },
}
/** What the dancers of a theme do, both at the same time and the second one as in a mirror: a dance for 16 beats, then the next. */
const SHOW = ['flow', 'hands', 'twist', 'wave']
/** They are not made up by chance as the people are: skin, hair, bikini and LEDs of each. */
const STARS = [{ skin: 0xc68a5c, hair: 0x15100e, cloth: 0xe01030, glow: 0xffc030 }, { skin: 0xb0764a, hair: 0x2a1a12, cloth: 0x1c4ae0, glow: 0xffc030 }]
const STAR_WEARS: number[] = [WEAR.hair, WEAR.neck, WEAR.wrists, WEAR.ankles, WEAR.bikini]
const walk = (j: Joints, ph: number, v: number, k: number) => { const s = sin(ph), a = min(.55, .36 * v); j.fill(0); j[1] = -.05; j[3] = .1 * s; j[7] = .03; j[12] = a * s; j[14] = -a * s; j[13] = .12 + .75 * a * 1.6 * up(cos(ph)); j[15] = .12 + .75 * a * 1.6 * up(-cos(ph)); arms(j, -a * .9 * s, .07, .3 + .3 * k, a * .9 * s, .07, .3 + .3 * (1 - k)) }

// How many of them are out at each hour
export const BUSY = [[0, 1], [3, .95], [5.5, .72], [7.8, .8], [9.5, .45], [12.5, .2], [15, .3], [17.5, .6], [19, .72], [21.5, .95], [24, 1]]
export const busy = (h: number) => { let i = 1; while (h > BUSY[i][0]) i++; const [a, b] = [BUSY[i - 1], BUSY[i]]; return a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]) }

const CELL = .3, G = 420, HALF = CELL * G / 2, MIDZ = 6 // the walking map: 126 m square
/** route: points [x, z] of the demo flight at head height, kept free of standing people, except in areas with onRoute. */
export function crowd(route: Point2[]) {
  let s = 20270427; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = <A,>(a: readonly A[]): A => a[Math.floor(r() * a.length)], chance = (p: any) => r() < p
  const data = new Float32Array(ROWS * ROW * 4), tex = new T.DataTexture(data, ROW, ROWS, T.RGBAFormat, T.FloatType); tex.magFilter = tex.minFilter = T.NearestFilter
  const names = Object.keys(MOVES).filter(k => k !== 'chat'), folk: Person[] = [], solid = new Uint8Array(G * G), bare = new Uint8Array(G * G) /* without what a theme puts there */, wide = new Uint8Array(G * G)
  const at = (x: number, z: number) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z - MIDZ + HALF) / CELL); return i < 0 || j < 0 || i >= G || j >= G ? -1 : j * G + i }, X = (c: number) => (c % G + .5) * CELL - HALF, Z = (c: number) => (Math.floor(c / G) + .5) * CELL - HALF + MIDZ
  let beach: Island['isles'][number] | null = null, stars: Point3[] = [], most = PEOPLE, spots: any[] = [], light: any = null, changed = true, focus: Point2 = [0, 0]

  function dress(i: number) { // a new person: nobody gets the same mix twice
    const mask: string[] = []; const wear = (...k: string[]) => mask.push(...k), glow = pick(LEDS); let other = pick(LEDS); if (other === glow) other = LEDS[(LEDS.indexOf(glow) + 4) % LEDS.length]
    const head = pick(['hair', 'hair', 'bun', 'afro', 'beanie', 'brim', 'brim', 'mohawk', 'none', 'hair']); if (head !== 'none') wear(head); if (head === 'brim' && chance(.6)) wear('band'); if ((head === 'hair' || head === 'bun') && chance(.3)) wear('ears')
    const outfit = pick(['plain', 'plain', 'skirt', 'tutu', 'coat', 'coat', 'shorts', 'shorts', 'plain']), bare = outfit !== 'coat' && chance(.55), legs = outfit === 'shorts' || outfit === 'tutu' || (outfit === 'skirt' && chance(.7)); if (['skirt', 'tutu', 'coat'].includes(outfit)) wear(outfit); if (outfit === 'coat' && chance(.65)) wear('hems')
    if (chance(.18)) wear('scarf'); if (chance(.22) && !['tutu', 'skirt'].includes(outfit)) wear('beard'); if (chance(.2)) wear(chance(.5) ? 'specs' : 'shades'); if (outfit !== 'coat' && chance(.2)) wear('pack')
    let n = 0; for (const [k, p] of [['neck', .34], ['belt', .24], ['wrists', .4], ['ankles', .3], ['halo', .1], ['spine', outfit === 'coat' ? 0 : .16]] as [string, number][]) if (chance(p) && n < 3) { wear(k); n++ } if (!n && !mask.some(k => ['band', 'ears', 'hems', 'mohawk', 'tutu', 'pack'].includes(k)) && chance(.85)) wear(pick(['neck', 'wrists', 'ankles', 'belt'])); if (chance(.05)) wear('staff')
    const fat = r(), build = [.88 + .26 * r(), .88 + .3 * r() + .14 * fat, .92 + .5 * fat * r(), .86 + .3 * r()], o = i * ROW * 4, put = (k: number, v: number[]) => data.set(v, o + k * 4), dim = (c: number[], v: number) => c.map(x => x * v), mode = r()
    const pace = mode < .4 ? 0 : mode < .7 ? .25 + .3 * r() : .6 + .5 * r(), shade = .7 + .5 * r()
    put(4, [...glow, pace]); put(5, [...other, pick([1, 1, 2, 3])]); put(6, dim(pick(TOPS), shade)); put(7, dim(pick(PANTS), .7 + .5 * r())); put(8, pick(SKINS)); put(9, pick(HAIRS)); put(10, dim(pick(COATS), shade)); put(11, [0, mask.reduce((bits, k) => bits | 1 << WEAR[k as keyof typeof WEAR], 0), bare ? 1 : 0, legs ? 1 : 0]); changed = true; put(12, build)
    return { wears: mask.map(k => (WEAR as Record<string, number>)[k]), size: .89 + .2 * r(), glow, k: r(), q: r(), lag: (r() - .5) * .22, half: chance(.38) ? .5 : 1, energy: .55 + .6 * r(), pace: 1.05 + .55 * r(), staff: mask.includes('staff'), moves: [pick(names), pick(names), pick(names)] }
  }

  /** Marks where nobody can walk: the stage, and what a theme has put there. */
  function lay(stands: Point3[]) {
    solid.set(bare); for (const [x, z, far] of stands) for (let j = Math.floor((z - far - MIDZ + HALF) / CELL); j <= Math.floor((z + far - MIDZ + HALF) / CELL); j++) for (let i = Math.floor((x - far + HALF) / CELL); i <= Math.floor((x + far + HALF) / CELL); i++) if (i >= 0 && j >= 0 && i < G && j < G && Math.hypot(X(j * G + i) - x, Z(j * G + i) - z) <= far) solid[j * G + i] = 1
    wide.fill(0); for (let k = 0; k < G * G; k++) if (solid[k]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = k + i + j * G; if (c >= 0 && c < G * G) wide[c] = 1 }
  }
  let standing: Point3[] = []

  function stage(st: Stage, plan: CrowdPlan, bake: Bake) { // where nobody can walk, where people like to stand, and how the lights reach each spot
    solid.fill(0); const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
    for (const m of st.meshes) { if (m.walkable) continue; m.geo.computeBoundingBox(); if (m.geo.boundingBox!.min.y > 1.95) continue; const p = m.geo.attributes.position, ix = m.geo.index, n = ix ? ix.count : p.count
      for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, ix ? ix.getX(i) : i); b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1); c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2); if (min(a.y, b.y, c.y) > 1.95) continue; const q = min(60, Math.ceil(max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / .14))
        for (let u = 0; u <= q; u++) for (let v = 0; v <= q - u; v++) { const f = u / q || 0, g = v / q || 0, y = a.y + (b.y - a.y) * f + (c.y - a.y) * g; if (y < .1 || y > 1.95) continue; const k = at(a.x + (b.x - a.x) * f + (c.x - a.x) * g, a.z + (b.z - a.z) * f + (c.z - a.z) * g); if (k >= 0) solid[k] = 1 } } }
    if (plan.staffOnly) { const { x: [x0, x1], z: [z0, z1] } = plan.staffOnly; for (let x = x0; x < x1; x += .2) for (let z = z0; z < z1; z += .2) { const c = at(x, z); if (c >= 0) solid[c] = 1 } }
    bare.set(solid); lay([])
    spots = []; focus = plan.focus; most = Math.min(PEOPLE, plan.max ?? PEOPLE); const free = (x: number, z: number) => { const c = at(x, z); return c >= 0 && !wide[c] }, clear = (x: number, z: number, d: number) => route.every(p => Math.hypot(p[0] - x, p[1] - z) > d) && (plan.keepClear ?? []).every(p => Math.hypot(p[0] - x, p[1] - z) > 1.5)
    const zone = ({ count: n, gap, kind, x: [x0, x1], z: [z0, z1], ok = () => true, onRoute }: CrowdPlan['areas'][number]) => { for (let t = 0, k = 0; k < n && t < 9000; t++) { const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r(); if (!free(x, z) || !ok(x, z) || !clear(x, z, onRoute ? -1 : kind === 'far' ? .9 : .35) || spots.some(p => Math.hypot(p.x - x, p.z - z) < gap)) continue; spots.push({ x, z, kind, who: null }); k++ } }
    plan.areas.forEach(zone)
    if (plan.chat) { const { count, x: [x0, x1], z: [z0, z1], ok = () => true } = plan.chat; for (let k = 0, t = 0; k < count && t < 900; t++) { const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r(); if (!ok(x, z) || !free(x, z) || !clear(x, z, 1.6) || spots.some(p => Math.hypot(p.x - x, p.z - z) < 1.5)) continue; const n = 2 + (chance(.6) ? 1 : 0), a0 = r() * 6; const ring = Array.from({ length: n }, (_, i): Spot => [x + .48 * cos(a0 + i / n * 6.283), z + .48 * sin(a0 + i / n * 6.283)]); if (!ring.every(p => free(...p))) continue; for (const p of ring) spots.push({ x: p[0], z: p[1], kind: 'chat', cx: x, cz: z, who: null }); k++ } } // friends standing together
    // light on a one-metre raster, blended in between, so walking people pass through the colours
    const W = 40, o = new Float32Array(10); light = { W, x0: -20, z0: -10, v: new Float32Array(W * W * 10) }; for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = light.x0 + i, z = light.z0 + j; bake(x, 1.35, z, 0, .3, -.95, o); if (solid[at(x, z)]) o[8] = -1; light.v.set(o, (j * W + i) * 10) }
    for (let k = 0; k < W * W; k++) if (light.v[k * 10 + 8] < 0) { o.fill(0); let n = 0; for (const d of [-W - 1, -W, 1 - W, -1, 1, W - 1, W, W + 1]) { const c = k + d; if (c < 0 || c >= W * W || light.v[c * 10 + 8] < 0) continue; for (let q = 0; q < 10; q++) o[q] += light.v[c * 10 + q]; n++ } for (let q = 0; q < 10; q++) o[q] = n ? o[q] / n : q === 8 ? .3 : 0; light.v.set(o.map(v => max(0, v)), k * 10) } // spots inside a speaker or a table take the light from around them
    lay(standing); for (const p of folk) { p.spot = null; p.path = null }
  }
  /** How the lights reach a place: ten numbers, those of the eight zones, then sky and candles. */
  const lit = (x: number, z: number, out: any) => { const L = light, u = max(0, min(L.W - 1.001, x - L.x0)), v = max(0, min(L.W - 1.001, z - L.z0)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = (j * L.W + i) * 10, w = L.W * 10; for (let k = 0; k < 10; k++) out[k] = (L.v[p + k] * (1 - a) + L.v[p + 10 + k] * a) * (1 - b) + (L.v[p + w + k] * (1 - a) + L.v[p + w + 10 + k] * a) * b }

  // Shortest way round the obstacles, then straightened
  const cost = new Float32Array(G * G), came = new Int32Array(G * G)
  const sees = (ax: number, az: number, bx: number, bz: number) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .15); for (let i = 0; i <= n; i++) { const c = at(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (c < 0 || wide[c]) return false } return true }
  function way(ax: number, az: number, bx: number, bz: number): Spot[] {
    if (sees(ax, az, bx, bz)) return [[bx, bz]]; const from = at(ax, az), to = at(bx, bz); if (from < 0 || to < 0) return [[bx, bz]]; cost.fill(1e9); cost[from] = 0; came[from] = -1; const heap = [[0, from]], tx = to % G, tz = Math.floor(to / G), h = (c: number) => 1.5 * Math.hypot(c % G - tx, Math.floor(c / G) - tz)
    const push = (e: number[]) => { let i = heap.length; heap.push(e); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p } heap[i] = e }, pop = () => { const t = heap[0], e = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c } heap[i] = e } return t }
    // oxlint-disable-next-line oxc/approx-constant -- Crowd.h uses the same 1.414, and a test compares the two
    let ok = false; for (let n = 0; heap.length && n < 60000; n++) { const [f, c] = pop(); if (c === to) { ok = true; break } if (f > cost[c] + h(c) + .01) continue; for (const d of [1, -1, G, -G, G + 1, G - 1, 1 - G, -1 - G]) { const e = c + d; if (e < 0 || e >= G * G || abs(e % G - c % G) > 1 || (wide[e] && e !== to && !wide[c])) continue; const g = cost[c] + (abs(d) === 1 || abs(d) === G ? 1 : 1.414) * (wide[e] ? 6 : 1); if (g < cost[e]) { cost[e] = g; came[e] = c; push([g + h(e), e]) } } }
    if (!ok) return [[bx, bz]]; const pts: Spot[] = [[bx, bz]]; for (let c = came[to]; c >= 0; c = came[c]) pts.push([X(c), Z(c)]); pts.reverse(); const out: Spot[] = []; let x = ax, z = az, i = 0; while (i < pts.length - 1) { let j = min(pts.length - 1, i + 60); while (j > i + 1 && !sees(x, z, ...pts[j])) j--; out.push(pts[j]); [x, z] = pts[j]; i = j } if (!out.length) out.push([bx, bz]); return out
  }
  const gate = (): Spot => { const a = pick([.15, .5, .9, 1.35, 1.8, 2.25, 2.65, 3.0, -2.2, -.9]) + (r() - .5) * .25, d = 48 + 8 * r(); return ashore(cos(a) * d, MIDZ + sin(a) * d) } // the edges of the plain they come from, or the beach
  const ashore = (x: number, z: number): Spot => { if (!beach) return [x, z]; const dx = x - beach[0], dz = z - beach[1], far = Math.hypot(dx, dz), edge = min(1, (beach[2] * .9 - 1) / max(far, 1e-6)); let k = edge; while (k > .1 && standing.some(([sx, sz, reach]) => Math.hypot(beach![0] + dx * k - sx, beach![1] + dz * k - sz) < reach + .3)) k -= edge * .01; return [beach[0] + dx * k, beach[1] + dz * k] } // whoever would stand in a hut stands in front of it
  const choose = (kinds: string[], near?: any) => { const f = spots.filter(p => !p.who && kinds.includes(p.kind)); if (!f.length) return null; if (near) return f.reduce((a, b) => Math.hypot(a.x - near.x, a.z - near.z) < Math.hypot(b.x - near.x, b.z - near.z) ? a : b); return pick(f) }
  const v0 = (p: any) => Math.hypot(p.vx, p.vz), settle = (p: any) => { p.stay = 70 + 190 * r(); p.next = 5 + 9 * r() }
  function join(i: number, near?: any): Person | null { // someone new arrives, or on opening the page is simply there
    const spot = choose(near?.spot ? [near.spot.kind] : [pick(['floor', 'floor', 'floor', 'floor', 'far', 'chat'])], near?.spot) || choose(['floor', 'far', 'chat']); if (!spot) return null
    const p: Person = folk[i] = { ...dress(i), i, on: true, spot, leave: false, vx: 0, vz: 0, yaw: 0, w: 0, ph: r() * 6, dist: 0, grow: 0, move: 0, was: 0, mix: 1, j: new Float32Array(16), out: false }; spot.who = p; settle(p); [p.x, p.z] = near ? [near.x + .7 - 1.4 * r(), near.z + .7 - 1.4 * r()] : gate(); return p
  }
  const facing = (p: any) => p.spot?.kind === 'chat' ? Math.atan2(p.x - p.spot.cx, p.z - p.spot.cz) : Math.atan2((p.x - focus[0]) * .55, p.z - focus[1]) + (p.k - .5) * .7 // towards the booth, or towards their friends
  function depart(p: any) { p.leave = true; if (p.spot) p.spot.who = null; p.spot = null; [p.gx, p.gz] = gate(); p.path = null }

  let wait = 0, plans = 0; const A = new Float32Array(16), B = new Float32Array(16), L = new Float32Array(10)
  function fill(want: number) { for (let i = 0; i < PEOPLE; i++) { const p = folk[i]; if (i < want && !p?.on) { const n = join(i); if (n) { n.x = n.spot.x; n.z = n.spot.z; n.yaw = facing(n); n.grow = 1; n.stay *= r(); n.sit = true } } } }
  // dt: real seconds. beat: beats danced so far. eye: the camera, which people make way for.
  function update(dt: number, beat: number, hour: number, amount: number, eye: T.Vector3, shapes: any, blobs: any) {
    const want = Math.round(most * amount * busy(hour)); let here = 0, going = 0; for (const p of folk) if (p?.on) p.leave ? going++ : here++
    if (!folk.length) { fill(want); for (let k = 0; k < most * .1; k++) { const p = pick(folk.filter(p => p?.on)); if (p) { depart(p); if (chance(.5)) { p.leave = false; p.spot = choose(['floor', 'far', 'chat']); if (p.spot) p.spot.who = p; else depart(p) } const g = gate(), f = .25 + .5 * r(); p.x += (g[0] - p.x) * f; p.z += (g[1] - p.z) * f; p.sit = false } } }
    wait -= dt; if (wait <= 0) { const gap = want - here; if (gap > 0) { const n = min(gap, chance(.45) ? 1 : chance(.6) ? 2 : 3); let first = null; for (let i = 0, k = 0; i < PEOPLE && k < n; i++) if (!folk[i]?.on) { const q = join(i, first); if (q) first ??= q; k++ } } else if (gap < -2) { const q = pick(folk.filter(p => p?.on && !p.leave && p.sit)); if (q) depart(q) } wait = max(.25, 5 - abs(gap) * .16) * (.6 + .8 * r()) }
    plans = 0; let n = 0
    for (let i = 0; i < PEOPLE; i++) {
      const p = folk[i]; if (!p?.on) { data.fill(0, (i * ROW + 13) * 4, (i * ROW + 14) * 4); blobs.array.fill(0, i * 4, i * 4 + 4); continue } n++
      p.grow = min(1, p.grow + dt / 1.5); if (!p.spot && !p.leave) { p.spot = choose(['floor', 'far', 'chat']); if (p.spot) { p.spot.who = p; p.sit = false; p.path = null } else depart(p) }
      const gx = p.leave ? p.gx : p.spot.x, gz = p.leave ? p.gz : p.spot.z, far = Math.hypot(gx - p.x, gz - p.z); let vx = 0, vz = 0, fx = 0, fz = 0
      if (p.leave && far < 1.5) { p.grow -= dt * 3; if (p.grow <= 0) { p.on = false; changed = true } }
      if (!p.sit || p.leave || far > 1.6) { // on the way
        if (!p.path && plans < 1) { plans++; p.path = way(p.x, p.z, gx, gz) } if (p.path) { while (p.path.length > 1 && Math.hypot(p.path[0][0] - p.x, p.path[0][1] - p.z) < .35) p.path.shift(); const [tx, tz] = p.path[0], d = Math.hypot(tx - p.x, tz - p.z) || 1, v = p.pace * min(1, far / .5 + .25); vx = (tx - p.x) / d * v; vz = (tz - p.z) / d * v }
        p.slow = v0(p) < .25 ? (p.slow || 0) + dt : 0; if (p.slow > 2.5) { p.path = null; p.slow = 0; if (!p.leave && far < 1.2) { p.spot.x = p.x; p.spot.z = p.z } } // held up: near enough is good enough, otherwise look for another way
        if (!p.leave && far < .25) { p.sit = true; p.path = null; settle(p) } else if (p.sit && !p.leave) p.sit = false
      } else { // dancing on the spot; pushed aside, they drift back
        vx = (gx - p.x) * .8; vz = (gz - p.z) * .8; p.stay -= dt; if (p.stay < 0) { if (chance(.5)) depart(p); else { const q = choose(['floor', 'chat', 'far']); if (q) { p.spot.who = null; p.spot = q; q.who = p; p.sit = false; p.path = null } settle(p) } }
      }
      const moving = !p.sit || p.leave
      for (let k = 0; k < PEOPLE; k++) { const q = folk[k]; if (k === i || !q?.on) continue; const dx = p.x - q.x, dz = p.z - q.z; if (abs(dx) > .6 || abs(dz) > .6) continue; const d = Math.hypot(dx, dz) + 1e-3; if (d < .55) { const f = (.55 - d) * (moving && q.sit ? 3.2 : 1.6) / d; fx += dx * f; fz += dz * f; if (moving) { fx += -dz * f * .6; fz += dx * f * .6 } } }
      { const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz) + 1e-3; if (eye.y < 2.6 && d < 1.25) { const f = (1.25 - d) * 5 / d, g = p.k < .5 ? .7 : -.7; fx += (dx - dz * g) * f; fz += (dz + dx * g) * f } }
      p.vx += (vx + fx - p.vx) * min(1, dt * 6); p.vz += (vz + fz - p.vz) * min(1, dt * 6); const sp = Math.hypot(p.vx, p.vz), lim = min(1, 2.2 / (sp + 1e-3)); let nx = p.x + p.vx * lim * dt, nz = p.z + p.vz * lim * dt
      { const c = at(nx, nz), o = at(p.x, p.z); if (c >= 0 && solid[c] && !(o >= 0 && solid[o])) { if (!solid[at(nx, p.z)]) nz = p.z; else if (!solid[at(p.x, nz)]) nx = p.x; else { nx = p.x; nz = p.z } } }
      const v = dt > 0 ? Math.hypot(nx - p.x, nz - p.z) / dt : 0; p.x = nx; p.z = nz; p.dist += v * dt; p.ph += v * dt * 4.1 / p.size
      const stepping = min(1, max(0, (v - .12) / .4)); p.w += (stepping - p.w) * min(1, dt * 5); { const face = p.w > .5 && moving ? Math.atan2(-p.vx, -p.vz) : facing(p) + (p.sit ? .35 * sin(beat * .07 + p.k * 20) : 0), d = Math.atan2(sin(face - p.yaw), cos(face - p.yaw)); p.yaw += d * min(1, dt * 4) }
      // joints: the way they dance now, blended with the last one and with walking
      if (p.sit) { p.next -= dt; if (p.next < 0) { p.was = p.move; p.move = (p.move + 1 + Math.floor(r() * 2)) % 3; p.mix = 0; p.next = 6 + 12 * r() } } p.mix = min(1, p.mix + dt / 1.2)
      const t = beat * p.half + p.lag, chat = p.spot?.kind === 'chat', e = p.energy; A.fill(0); if (chat) MOVES.chat(A, t, p.k, p.q, e); else { MOVES[p.moves[p.move]](A, t, p.k, p.q, e); if (p.mix < 1) { B.fill(0); MOVES[p.moves[p.was]](B, t, p.k, p.q, e); const f = p.mix * p.mix * (3 - 2 * p.mix); for (let k = 0; k < 16; k++) A[k] = B[k] + (A[k] - B[k]) * f } }
      if (p.w > .001) { walk(B, p.ph, v, p.k); for (let k = 0; k < 16; k++) A[k] += (B[k] - A[k]) * p.w } if (p.staff) { A[8] = .5 + .2 * sin(t * PI); A[9] = .25; A[10] = 1.0 - .2 * sin(t * PI) - .0 }
      const leg = (h: number, k: number) => .42 * cos(h) + .48 * cos(h - k), y = max(leg(A[12], A[13]), leg(A[14], A[15])) - .9 + A[2] * (1 - p.w), o = i * ROW * 4 // the lower foot stays on the ground
      data[o] = A[0]; data[o + 1] = A[1]; data[o + 2] = y; data[o + 3] = A[3]; for (let k = 4; k < 16; k++) data[o + k] = A[k]
      const near = eye.y < 2.3 ? min(1, max(0, (Math.hypot(p.x - eye.x, p.z - eye.z) - .42) / .2)) : 1, g = p.size * p.grow * p.grow * (3 - 2 * p.grow) * (near > 0 ? 1 : 0)
      data[o + 52] = p.x; data[o + 53] = p.z; data[o + 54] = p.yaw; data[o + 55] = g; lit(p.x, p.z, L); for (let k = 0; k < 4; k++) data[o + 56 + k] = L[k]; data[o + 27] = L[4]; data[o + 31] = L[5]; data[o + 43] = L[6]; data[o + 44] = L[7]; data[o + 35] = L[8]; data[o + 39] = L[9]
      blobs.array[i * 4] = p.x; blobs.array[i * 4 + 1] = p.z; blobs.array[i * 4 + 2] = g; blobs.array[i * 4 + 3] = i
    }
    for (let i = 0; i < stars.length; i++) perform(i, beat)
    if (changed) { changed = false; for (const [wear, g] of shapes) { const a = g.attributes.me; let k = 0; for (let i = 0; i < PEOPLE; i++) if (folk[i]?.on && (wear === HIDE || folk[i].wears.includes(wear))) a.array[k++] = i; if (wear === HIDE || STAR_WEARS.includes(wear)) for (let i = 0; i < stars.length; i++) a.array[k++] = PEOPLE + i; g.instanceCount = k; a.needsUpdate = true } }
    blobs.needsUpdate = tex.needsUpdate = true; return n
  }
  /** One of the dancers of a theme, on a podium. */
  function perform(i: number, beat: number) {
    const [x, y, z] = stars[i], o = (PEOPLE + i) * ROW * 4, n = Math.floor(beat / 16), k = min(1, (beat - n * 16) / 2), f = k * k * (3 - 2 * k); A.fill(0); B.fill(0)
    MOVES[SHOW[(n % 4 + 4) % 4]](A, beat, .3, .7, .9); MOVES[SHOW[((n + 3) % 4 + 4) % 4]](B, beat, .3, .7, .9); for (let k = 0; k < 16; k++) A[k] = B[k] + (A[k] - B[k]) * f
    if (i % 2) { for (const [a, b] of [[4, 8], [5, 9], [6, 10], [12, 14], [13, 15]]) { const t = A[a]; A[a] = A[b]; A[b] = t } for (const a of [0, 3, 11]) A[a] = -A[a] }
    const leg = (h: number, k: number) => .42 * cos(h) + .48 * cos(h - k); A[2] += max(leg(A[12], A[13]), leg(A[14], A[15])) - .9 + y - .015; data.set(A, o)
    data.set([x, z, (i % 2 ? -1 : 1) * .3 * sin(beat * PI / 16) + PI, 1], o + 52); lit(x, z, L); for (let k = 0; k < 4; k++) data[o + 56 + k] = L[k]; [27, 31, 43, 44, 35, 39].forEach((to, k) => { data[o + to] = L[4 + k] })
  }
  /** Where the people come from and go to, who dances on a podium, and what else they have to walk round: x, z and how far it reaches. Nobody is left standing in the sea. */
  function settleOn(isle: Island['isles'][number] | null, dancers: Point3[], stands: Point3[] = []) {
    beach = isle; standing = stands; lay(stands); stars = dancers.slice(0, DANCERS); changed = true; data.fill(0, PEOPLE * ROW * 4)
    stars.forEach((_, i) => { const { skin, hair, cloth, glow } = STARS[i], o = (PEOPLE + i) * ROW * 4; [[4, [...hex(glow), 0]], [5, [...hex(glow), 1]], [6, hex(skin)], [7, hex(skin)], [8, hex(skin)], [9, hex(hair)], [10, hex(cloth)], [11, [0, STAR_WEARS.reduce((bits, k) => bits + 2 ** k, 0), 1, 1]], [12, [.88, 1.02, .84, .92]]].forEach(([k, v]) => { data.set(v as number[], o + (k as number) * 4) }) })
    for (const p of folk) if (p?.on) { [p.x, p.z] = ashore(p.x, p.z); if (p.leave) [p.gx, p.gz] = ashore(p.gx, p.gz); p.path = null }
  }
  /** What stage() has worked out: 1 on the walking map where nobody can walk, the spots to stand on, what people face, how many there can be, where the dice stand, and what the dancers of a theme look like and do. For the Unreal app. */
  const map = () => ({ stars: STARS.flatMap(({ skin, hair, cloth, glow }) => [skin, hair, cloth, glow].flatMap(hex)), starsWear: STAR_WEARS, show: SHOW.map(k => Object.keys(MOVES).indexOf(k)), solid, spots, focus, most, seed: s })
  return { tex, stage, update, settleOn, folk, map, way, lit, spots: () => spots, fill, blocked: (x: number, z: number) => !!solid[at(x, z)] }
}
