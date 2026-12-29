// How the sky and the mountains are drawn.
// Turns invalid or endless values into black and caps the rest. It tests the bits, because a phone's shader compiler may drop ordinary checks.
export const CLEAN = 'float ok(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u?0.:clamp(x,0.,500.);}vec3 clean(vec3 c){return vec3(ok(c.r),ok(c.g),ok(c.b));}'
// colours shared by the sky and the mountains
const AIR = `${CLEAN}
uniform vec3 zen,nearC,farC,sunC,sunD,moonD;uniform float sunI,night,clouds,drift,clear;uniform sampler2D noiseT;
vec3 air(vec3 v){float y=max(v.y,0.),az=clamp(dot(normalize(v.xz+1e-5),normalize(sunD.xz+1e-5))*.5+.5,0.,1.); // clamped: rounding just below zero makes pow() invalid straight opposite the sun
return mix(mix(farC,nearC,pow(az,2.2)),zen,1.-exp(-y*4.2));}
float low(){return smoothstep(-.05,.06,sunD.y)*(1.-smoothstep(.25,.5,sunD.y));}
float rays(vec3 v){vec3 r=normalize(cross(sunD,vec3(0.,1.,0.))),u=cross(r,sunD);vec2 q=vec2(dot(v,r),dot(v,u));float a=atan(q.x,-q.y),l=length(q);
  float n=texture2D(noiseT,vec2(a*.55+drift*.3,.37)).r*.6+texture2D(noiseT,vec2(a*1.7,.71)).r*.4;return step(0.,dot(v,sunD))*smoothstep(.42,.72,n)*exp(-l*3.2)*smoothstep(.02,.1,l)*smoothstep(1.7,.5,abs(a));}`
export const SKY_VERT = 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}'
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
gl_FragColor=vec4(clean(c),1.);}`
export const HILL_VERT = 'attribute vec4 inf;varying vec4 f;varying vec3 w;void main(){f=inf;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+vec3(cameraPosition.x,0.,cameraPosition.z),1.);}'
export const HILL_FRAG = `varying vec4 f;varying vec3 w;uniform float green,snow;${AIR}
void main(){vec3 v=normalize(w);float a=f.x,h=f.y,g=texture2D(noiseT,vec2(a*.085,h*.1+f.w)).r,g2=texture2D(noiseT,vec2(a*.31,h*.22+.4)).r;
float cliff=smoothstep(.56,.68,h+(g-.5)*.3)*smoothstep(1.2,3.,f.z),strata=.5+.5*sin(h*f.z*9.+g*5.);
vec3 rock=mix(vec3(.17,.125,.085),vec3(.115,.088,.072),cliff)*(.72+.6*g2);rock*=1.-.28*cliff*strata;rock=mix(rock,vec3(.34,.24,.13),smoothstep(.34,.12,h)*.5);
rock=mix(rock,mix(vec3(.05,.17,.035),vec3(.34,.32,.27),smoothstep(.53,.66,g2*.6+g*.4)*smoothstep(.95,.7,h)*(snow>0.?.12:1.))*(.6+.8*g2),green); // rocks in a warm sea: bare walls, and woods on top
float side=(texture2D(noiseT,vec2(a*.085+.012,h*.1+f.w)).r-g)*4.5+(texture2D(noiseT,vec2(a*.31+.014,h*.22+.4)).r-g2)*3.;
if(snow>0.){float up=h*f.z,ice=smoothstep(snow-.7,snow+.9,up+(g2-.5)*3.+(g-.5)*2.);rock=mix(rock,vec3(.075,.08,.11)*(.7+.6*g2),smoothstep(snow*.25,snow*.6,up+(g-.5)*2.));rock=mix(rock,vec3(.8,.83,.9),ice);} // a high mountain: bare above its woods, and snow on top
vec3 r=normalize(cross(v,vec3(0.,1.,0.))),n=normalize(-v*vec3(1.,0.,1.)+vec3(0.,mix(.75,.2,cliff),0.)+r*side);
float nl=max(dot(n,sunD),0.);vec3 c=rock*(sunC*sunI*nl*smoothstep(0.,.07,sunD.y)*.62+mix(zen,farC,.5)*(1.1-.3*cliff)+vec3(.006,.008,.016)*night);
vec3 hz=air(vec3(v.x,.02,v.z));float s=max(dot(v,sunD),0.),on=min(1.,sunI*.6+.05*step(-.09,sunD.y)),fz=clamp(f.w*.8+.16*(1.-h)*(1.-h)*(1.-night)-.1*(1.-f.w)*low(),0.,.93);
c=mix(c,hz*mix(.6,.8,f.w)*(1.-.35*low()*(1.-f.w)),fz*mix(1.,.8,night));c=mix(c,hz,green*.95*smoothstep(.016,0.,v.y/max(length(v.xz),1e-4)));c+=sunC*on*low()*(pow(s,30.)*.05+rays(v)*.2*(.3+.7*clear));
gl_FragColor=vec4(clean(c),1.);}`
