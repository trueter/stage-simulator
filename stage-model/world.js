// Sun, moon and sky for the Tankwa Karoo in late April. The DJ looks east into the sunrise: +z is east, -z west, +x north, -x south.
const rad = Math.PI / 180, LAT = -32.51 * rad, LON = 19.96, DEC = 13.8 * rad, NOON = 12.63; // solar noon on South African time
const mixN = (a, b, k) => a + (b - a) * k;

function trueSun(hour) { // unit vector towards the sun, and its height in degrees
  const H = (hour - NOON) * 15 * rad, up = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H);
  const east = -Math.cos(DEC) * Math.sin(H), north = Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H);
  return { dir: [north, up, east], alt: Math.asin(up) / rad };
}
let from = null; // compass direction, as an angle, where the sun clears the mountain
export function sunAt(hour) { // By request the sun climbs more steeply than in reality (about 57 degrees): in the morning it drifts sideways less at first and catches up by noon; height and time stay true
  const s = trueSun(hour), h = ((hour % 24) + 24) % 24; if (from === null || h > NOON || h < NOON - 12) return s;
  const a = Math.atan2(s.dir[2], s.dir[0]), k = Math.max(0, Math.min(1, (s.alt - 10) / 32)), g = .3 + .7 * k * k * (3 - 2 * k), b = a > from ? from + (a - from) * .3 : from + (a - from) * g, c = Math.hypot(s.dir[0], s.dir[2]);
  return { dir: [Math.cos(b) * c, s.dir[1], Math.sin(b) * c], alt: s.alt };
}
// The night sky turns with the real sidereal time for the spot, for a night in late April
export function skyTurn(hour) { // rows of the matrix from star coordinates (right ascension, declination) to north, up, east
  const h = hour < 12 ? hour + 24 : hour, t = (14.42 + (h - 2) * 1.00274 + LON / 15) * 15 * rad, c = Math.cos(t), s = Math.sin(t), a = Math.sin(LAT), b = Math.cos(LAT);
  return [[-a * c, -a * s, b], [b * c, b * s, a], [-s, c, 0]];
}
export const starDir = (ra, dec) => { const a = ra * 15 * rad, d = dec * rad; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const GALAXY = (() => { const x = starDir(266.405 / 15, -28.936), z = starDir(192.859 / 15, 27.128); return [x, cross(z, x), z]; })(); // towards its centre, sideways, and its pole
// bright stars: right ascension in hours, declination, magnitude, warmth (0 blue, 1 orange)
export const BRIGHT = [[6.752, -16.72, -1.46, .1], [6.399, -52.7, -.74, .3], [14.66, -60.83, -.27, .5], [14.261, 19.18, -.05, .8], [5.242, -8.2, .13, .05], [7.655, 5.22, .34, .4], [1.629, -57.24, .46, 0], [5.919, 7.41, .5, 1], [14.064, -60.37, .61, 0], [19.846, 8.87, .77, .2], [12.443, -63.1, .77, 0], [4.599, 16.51, .85, .9], [16.49, -26.43, .96, 1], [13.42, -11.16, .97, 0], [7.755, 28.03, 1.14, .7], [22.961, -29.62, 1.16, .2], [12.795, -59.69, 1.25, 0], [10.139, 11.97, 1.4, .1], [6.977, -28.97, 1.5, 0], [12.519, -57.11, 1.63, .95], [17.56, -37.1, 1.62, 0], [5.418, 6.35, 1.64, 0], [9.22, -69.72, 1.68, .2], [5.604, -1.2, 1.69, 0], [5.679, -1.94, 1.77, 0], [22.137, -46.96, 1.74, .05], [8.159, -47.34, 1.8, 0], [18.403, -34.38, 1.85, .1], [7.14, -26.39, 1.84, .4], [8.375, -59.51, 1.86, .8], [17.622, -43, 1.87, .4], [16.811, -69.03, 1.91, .8], [20.427, -56.74, 1.94, 0], [8.745, -54.71, 1.96, .1], [6.378, -17.96, 1.98, 0], [9.46, -8.66, 1.98, .8], [18.921, -26.3, 2.05, 0], [14.111, -36.37, 2.06, .7], [5.533, -.3, 2.23, 0], [5.796, -9.67, 2.09, 0], [9.133, -43.43, 2.21, .9], [8.06, -40, 2.25, 0], [9.285, -59.28, 2.25, .3], [16.836, -34.29, 2.29, .8], [16.006, -22.62, 2.32, 0], [14.592, -42.16, 2.31, 0], [14.699, -47.39, 2.3, 0], [13.665, -53.47, 2.3, 0], [17.708, -39.03, 2.41, 0], [7.402, -29.3, 2.45, 0], [9.369, -55.01, 2.5, 0], [12.139, -50.72, 2.52, 0], [13.926, -47.29, 2.55, 0], [16.091, -19.81, 2.62, 0], [15.981, -26.11, 2.89, 0], [17.531, -37.3, 2.7, 0], [18.35, -29.83, 2.7, .7], [18.466, -25.42, 2.81, .7], [19.043, -29.88, 2.6, .1], [18.097, -30.42, 2.98, .7], [12.252, -58.75, 2.8, 0], [12.356, -60.4, 3.59, .8], [16.353, -25.59, 2.89, 0], [16.598, -28.22, 2.82, 0], [17.202, -43.24, 3.33, .2], [16.864, -38.05, 3.04, 0], [16.91, -42.36, 3.6, .7], [17.793, -40.13, 3.03, .3], [12.62, -69.14, 2.69, 0], [12.26, -17.54, 2.59, 0], [12.573, -23.4, 2.65, .5], [12.169, -22.62, 3.02, .7], [12.498, -16.52, 2.95, 0], [20.691, 45.28, 1.25, .1], [18.616, 38.78, .03, .1]];

export function moonAt(hour) { // a waning moon that climbs over the plain in the north-east after dark
  const h = ((hour - 12 + 24) % 24), a = (h - 6) / 12 * Math.PI, up = Math.sin(a) * .8 + .12;
  const v = [.55, up, Math.cos(a) * .8], l = Math.hypot(...v); return v.map(c => c / l);
}

const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => Math.pow(v / 255, 2.2));
// sun height: zenith, horizon towards the sun, horizon away from it, sun colour, sun strength, sky light strength, exposure
const KEYS = [
  [-16, 0x070b20, 0x1a1f3a, 0x161a34, 0xffffff, 0, .75, 1.15], [-9, 0x101a44, 0x5a3452, 0x282a50, 0xffffff, 0, .6, 1.12], [-4, 0x182452, 0xd0603a, 0x3a3058, 0xff7030, 0, .5, 1.05],
  [-.5, 0x33487e, 0xff8a3c, 0x7a5a78, 0xff6a28, .5, .85, 1], [3, 0x4a6a9e, 0xffb060, 0xa88a94, 0xff8a3e, 2.5, 1.3, 1.05], [7, 0x4a74aa, 0xfbb562, 0x9c9094, 0xffa04e, 3.2, 1.4, .95], [10, 0x4f82bd, 0xf6d3a0, 0xb8bcc4, 0xffc07a, 3.9, 1.6, .95], [25, 0x3f7cc4, 0xdfe0d8, 0xc4d2dc, 0xffe6c4, 4.8, 1.9, .85], [60, 0x2f70c0, 0xd2dde2, 0xc8d8e2, 0xfff3e0, 5.2, 2, .8],
].map(k => [k[0], hex(k[1]), hex(k[2]), hex(k[3]), hex(k[4]), k[5], k[6], k[7]]);
export function skyAt(alt) {
  let i = 0; while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0]))), m = n => Array.isArray(a[n]) ? a[n].map((v, j) => mixN(v, b[n][j], k)) : mixN(a[n], b[n], k);
  return { zenith: m(1), near: m(2), far: m(3), sun: m(4), sunI: m(5), skyI: m(6), exposure: m(7), night: 1 - Math.max(0, Math.min(1, (alt + 7) / 13)) };
}

// ---- Mountains: outlines traced from two photos of the Tankwa plain, as [compass degrees, degrees above the horizon] ----
// Photo widths are estimated (69 degrees for the sunrise, 104 for the wide one). The sunrise photo is turned so that its sun sits on the
// real late-April sun path; that path comes up behind the sloping edge. The wide photo's direction (136 degrees at its centre) comes from matching three of its landmarks to terrain data.
const compass = d => (Math.atan2(d[2], d[0]) / rad + 360) % 360; // north = +x, east = +z
const trace = (pts, f, hor, y0, ky, az0, x0) => pts.map(([x, y]) => [az0 + (Math.atan((x * 1.008 - 1008) / f) - Math.atan((x0 - 1008) / f)) / rad, Math.atan((hor - y0 - y * ky) / f * Math.cos(Math.atan((x * 1.008 - 1008) / f))) / rad]);
const sunPhoto = (() => { let h = 6; while (sunAt(h).alt < 17.7) h += .01; return compass(sunAt(h).dir); })();
const rise = p => trace(p, 1467, 1032, 780, .504, sunPhoto, 1085), wide = p => trace(p, 787, 823, 740, .336, 136, 1008);
export const RANGES = [ // far to near: haze, outline
  [.86, rise([[660, 330], [700, 303], [800, 282], [870, 286], [930, 300], [1000, 330]])],
  [.72, [...rise([[-500, 440], [-200, 330], [60, 285], [150, 272], [240, 267], [290, 278], [350, 285], [420, 270], [480, 275], [570, 285], [640, 290], [700, 303], [780, 305], [900, 305], [1040, 293], [1150, 292], [1250, 287], [1350, 300], [1500, 400]])]],
  [.5, rise([[-900, 470], [-620, 400], [-420, 330], [-200, 300], [0, 283], [60, 290], [230, 290], [290, 310], [370, 335], [440, 337], [480, 345], [540, 342], [570, 365], [610, 395], [650, 440], [690, 455], [760, 500]])],
  [.6, wide([[-260, 200], [-120, 110], [0, 80], [60, 95], [120, 120], [200, 128], [260, 132], [310, 143], [370, 140], [410, 162], [460, 185], [480, 215], [540, 247]])],
  [.78, wide([[440, 200], [480, 185], [560, 192], [590, 175], [640, 180], [720, 185], [800, 247]])],
  [.3, [...rise([[560, 500], [790, 445], [815, 425], [850, 415], [970, 413], [1010, 395], [1075, 396], [1130, 382], [1180, 365], [1215, 315], [1245, 288], [1290, 245], [1320, 205], [1340, 200], [1356, 158], [1364, 152], [1375, 156], [1400, 145], [1465, 132], [1478, 90], [1600, 85], [1700, 83], [1760, 72], [1880, 53], [2000, 53]]), [97, 7.2], [100, 6], [103, 4.6], [107, 4.2], [111, 2.6], [119, 2.2], [127, 2.1], [131, 1.2], [135, 0]]],
  [.74, [[222, 0], [229, 1.1], [237, 1.5], [245, 1.4], [250, 2.1], [258, 2.2], [262, 1.3], [271, 1.1], [283, .5], [300, .7], [312, 0]]],
  [.34, wide([[530, 247], [560, 225], [590, 200], [640, 190], [700, 191], [870, 188], [895, 192], [920, 173], [945, 190], [955, 200], [975, 178], [1010, 175], [1050, 158], [1085, 150], [1105, 122], [1180, 120], [1230, 110], [1280, 105], [1290, 92], [1313, 75], [1340, 85], [1360, 104], [1385, 100], [1410, 122], [1450, 120], [1470, 132], [1525, 132], [1555, 148], [1600, 145], [1680, 141], [1725, 152], [1760, 190], [1800, 232], [1850, 247]])],
  [.82, [[318, 0], [326, .9], [338, 1.3], [345, 1.2], [352, 1.8], [364, 1.7], [371, 1], [382, 1.2], [392, 0]]],
];
const wob = a => .05 * Math.sin(a * 1.9) + .035 * Math.sin(a * 4.7 + 1) + .02 * Math.sin(a * 9.1 + 2);
const height = (pts, a) => { for (let i = 1; i < pts.length; i++) if (a >= pts[i - 1][0] && a <= pts[i][0]) { const [p, q] = [pts[i - 1], pts[i]]; return Math.max(0, p[1] + (q[1] - p[1]) * (a - p[0]) / (q[0] - p[0] || 1)); } return 0; };
export const ridge = az => { let m = 0; for (const [, p] of RANGES) for (const a of [az, az + 360]) m = Math.max(m, height(p, a)); return m; }; // height of the skyline in a direction, in degrees
export const clearance = h => { const s = sunAt(h); return s.alt - ridge(compass(s.dir)); }; // how far the sun stands above the skyline
const meet = (a, b) => { for (let h = a; h < b; h += .005) if ((clearance(h) > .1) !== (clearance(a) > .1)) return h; return b; };
export const SUNUP = meet(5.5, 10); { const d = trueSun(SUNUP).dir; from = Math.atan2(d[2], d[0]); }
export const SUNDOWN = meet(15, 19.5);
export function mountains() { // one strip per range: positions on a far ring, plus [compass degrees, share of the height, range height, haze]
  const pos = [], inf = [], ix = [], R = 345, ROW = 6;
  RANGES.forEach(([haze, pts], k) => { const a0 = pts[0][0], a1 = pts.at(-1)[0], as = new Set(pts.map(p => p[0])); for (let a = a0; a < a1; a += .16) as.add(a); const list = [...as].sort((x, y) => x - y), r = R - k * 3, base = pos.length / 3;
    list.forEach((a, i) => { const el = height(pts, a) + (i && i < list.length - 1 ? wob(a) : 0), c = Math.cos(a * rad), s = Math.sin(a * rad), top = Math.tan(Math.max(0, el) * rad) * r;
      for (let j = 0; j <= ROW; j++) { const v = j / ROW; pos.push(c * r, -2.5 + (top + 2.5) * v, s * r); inf.push(a, v, el, haze); }
      if (i) for (let j = 0; j < ROW; j++) { const p = base + (i - 1) * (ROW + 1) + j, q = p + ROW + 1; ix.push(p, q, p + 1, p + 1, q, q + 1); } }); });
  return { pos, inf, ix };
}

// Turns invalid or endless values into black and caps the rest. It tests the bits, because a phone's shader compiler may drop ordinary checks.
export const CLEAN = 'float ok(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u?0.:clamp(x,0.,500.);}vec3 clean(vec3 c){return vec3(ok(c.r),ok(c.g),ok(c.b));}';
// colours shared by the sky and the mountains
const AIR = `${CLEAN}
uniform vec3 zen,nearC,farC,sunC,sunD,moonD;uniform float sunI,night,clouds,drift,clear;uniform sampler2D noiseT;
vec3 air(vec3 v){float y=max(v.y,0.),az=clamp(dot(normalize(v.xz+1e-5),normalize(sunD.xz+1e-5))*.5+.5,0.,1.); // clamped: rounding just below zero makes pow() invalid straight opposite the sun
return mix(mix(farC,nearC,pow(az,2.2)),zen,1.-exp(-y*4.2));}
float low(){return smoothstep(-.05,.06,sunD.y)*(1.-smoothstep(.25,.5,sunD.y));}
float rays(vec3 v){vec3 r=normalize(cross(sunD,vec3(0.,1.,0.))),u=cross(r,sunD);vec2 q=vec2(dot(v,r),dot(v,u));float a=atan(q.x,-q.y),l=length(q);
  float n=texture2D(noiseT,vec2(a*.55+drift*.3,.37)).r*.6+texture2D(noiseT,vec2(a*1.7,.71)).r*.4;return step(0.,dot(v,sunD))*smoothstep(.42,.72,n)*exp(-l*3.2)*smoothstep(.02,.1,l)*smoothstep(1.7,.5,abs(a));}`;
export const SKY_VERT = 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}';
export const SKY_FRAG = `varying vec3 d;uniform mat3 toGal;uniform float milky;uniform sampler2D galT;${AIR}
vec3 galaxy(vec3 v){vec3 g=toGal*v;float l=atan(g.y,g.x),b=asin(clamp(g.z,-1.,1.));vec3 c=vec3(0.);
  if(abs(b)<.6){vec4 t=textureLod(galT,vec2(l/6.283185+.5,b/1.2+.5),0.);c=t.rgb*t.rgb*smoothstep(.6,.45,abs(b));}
  float n=texture2D(noiseT,g.xy*3.+g.z).r;
  c+=vec3(.8,.86,1.)*(exp(-pow(distance(g,vec3(.1526,-.8258,-.5430))/.05,2.))*.3+exp(-pow(distance(g,vec3(.3877,-.6016,-.6984))/.028,2.))*.2)*(.3+n);return c;}
float dens(vec2 p){float a=texture2D(noiseT,p*.12).r,b=texture2D(noiseT,p*vec2(.38,.3)+.3).r,c=texture2D(noiseT,p*vec2(1.15,.95)+.6).r,e=texture2D(noiseT,p*3.1+.1).r;return a*.4+b*.31+c*.19+e*.1;}
void main(){vec3 v=normalize(d),c=air(v);float s=max(dot(v,sunD),0.),on=min(1.,sunI*.6+.05*step(-.09,sunD.y));
c+=sunC*(pow(s,60.)*.35+pow(s,8.)*.12)*on;
float m=max(dot(v,moonD),0.);c+=night*vec3(.75,.82,1.)*(smoothstep(.99988,.99993,m)*2.2+pow(m,900.)*.25+pow(m,40.)*.012);
if(milky>.004&&v.y>0.)c+=galaxy(v)*milky*smoothstep(0.,.3,v.y);
float k=0.;if(v.y>0.){vec2 p=v.xz/(v.y+.13)*vec2(.62,.8)+vec2(drift,drift*.4);float cut=mix(.7,.34,clouds*(1.-.72*night)),n=dens(p);k=smoothstep(cut,cut+.085,n)*smoothstep(.0,.05,v.y)*step(.01,clouds);
  vec2 to=normalize(sunD.xz+1e-4)*.16;float n2=dens(p+to),thick=smoothstep(cut+.02,cut+.2,n),edge=clamp(.45+(n-n2)*5.5,0.,1.);
  vec3 dark=mix(zen,farC,.55)*mix(.85,.3,thick),sun=sunC*min(1.,sunI*.45+.12*low());
  vec3 col=dark+sun*(.08+.72*edge)*(1.-.62*thick)+sunC*on*(pow(s,6.)*.55+pow(s,40.)*1.6)*(1.-thick)*(1.-.45*k);
  c=mix(c,col,k*(.94-.2*night));}
c+=sunC*(pow(s,900.)*6.*on+smoothstep(.99985,.99995,s)*sunI*9.)*(1.-.88*k)*clear;
c+=sunC*rays(v)*on*low()*.4*(.4+.6*clear);
gl_FragColor=vec4(clean(c),1.);}`;
export const HILL_VERT = 'attribute vec4 inf;varying vec4 f;varying vec3 w;void main(){f=inf;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+vec3(cameraPosition.x,0.,cameraPosition.z),1.);}';
export const HILL_FRAG = `varying vec4 f;varying vec3 w;${AIR}
void main(){vec3 v=normalize(w);float a=f.x,h=f.y,g=texture2D(noiseT,vec2(a*.085,h*.1+f.w)).r,g2=texture2D(noiseT,vec2(a*.31,h*.22+.4)).r;
float cliff=smoothstep(.56,.68,h+(g-.5)*.3)*smoothstep(1.2,3.,f.z),strata=.5+.5*sin(h*f.z*9.+g*5.);
vec3 rock=mix(vec3(.17,.125,.085),vec3(.115,.088,.072),cliff)*(.72+.6*g2);rock*=1.-.28*cliff*strata;rock=mix(rock,vec3(.34,.24,.13),smoothstep(.34,.12,h)*.5);
float side=(texture2D(noiseT,vec2(a*.085+.012,h*.1+f.w)).r-g)*4.5+(texture2D(noiseT,vec2(a*.31+.014,h*.22+.4)).r-g2)*3.;
vec3 r=normalize(cross(v,vec3(0.,1.,0.))),n=normalize(-v*vec3(1.,0.,1.)+vec3(0.,mix(.75,.2,cliff),0.)+r*side);
float nl=max(dot(n,sunD),0.);vec3 c=rock*(sunC*sunI*nl*smoothstep(0.,.07,sunD.y)*.62+mix(zen,farC,.5)*(1.1-.3*cliff)+vec3(.006,.008,.016)*night);
vec3 hz=air(vec3(v.x,.02,v.z));float s=max(dot(v,sunD),0.),on=min(1.,sunI*.6+.05*step(-.09,sunD.y)),fz=clamp(f.w*.8+.16*(1.-h)*(1.-h)*(1.-night)-.1*(1.-f.w)*low(),0.,.93);
c=mix(c,hz*mix(.6,.8,f.w)*(1.-.35*low()*(1.-f.w)),fz*mix(1.,.8,night));c+=sunC*on*low()*(pow(s,30.)*.05+rays(v)*.2*(.3+.7*clear));
gl_FragColor=vec4(clean(c),1.);}`;

export const clock = h => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
export const partOfDay = h => { const a = sunAt(h).alt, am = ((h % 24) + 24) % 24 < NOON; return a > 28 ? 'Midday' : (am ? clearance(h) > 5 : a > 6) ? (am ? 'Morning' : 'Afternoon') : a > -1 ? (am ? 'Sunrise' : 'Sunset') : a > -12 ? (am ? 'Dawn' : 'Dusk') : 'Night'; };
