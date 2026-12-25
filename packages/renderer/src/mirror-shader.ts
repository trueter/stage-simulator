// The mirror balls on the graphics chip. Shaders/Mirror.ush of the Unreal app is the same in Unreal's language, and sparkle.test.ts there compares the two.

/** A number from 0 to 1 for every small mirror. Without a sine, which every graphics chip rounds in its own way: then each would show another pattern. */
const CHANCE = 'float chance(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}';

/** The spots of light that two of the balls throw on every surface. */
export const SPOTS = `uniform vec3 uBall[2],uBallC;uniform float uSpin;${CHANCE}
vec3 dots(vec3 w,vec3 n){vec3 c=vec3(0.);for(int i=0;i<2;i++){vec3 d=w-uBall[i];float l=dot(d,d)+.01;vec3 u=d/sqrt(l);float f=-dot(n,u);if(f<=0.||l>200.)continue;
  float la=asin(clamp(u.y,-1.,1.))*9.+float(i)*.4,r=floor(la),m=max(5.,floor(cos((r+.5)/9.)*38.)),lo=fract(atan(u.z,u.x+1e-5)/6.283185+uSpin*(i==0?1.:-1.)+1.)*m,h=chance(vec3(r+50.,floor(lo),float(i)));
  vec2 q=vec2((fract(lo)-.5)*1.35,fract(la)-.5)+(h-.5)*.3;c+=uBallC*smoothstep(.24,.1,length(q))*step(.5,h)*h*min(1.,f*2.)/(1.+.045*l);}return c;}`;

// Without a list of reflections from the stage: every zone shines from in front, one after the other round the ball
const GENERAL = 'for(int i=0;i<8;i++){float a=float(i)*.8-2.8;c+=uC[i]*(.05+.06*h2)+uC[i]*pow(max(dot(R,normalize(vec3(sin(a),.3,cos(a)))),0.),14.)*2.5;}';

/** One ball: what each of its small mirrors shows. */
export const ballShader = (mirrors = GENERAL) => `uniform vec3 uC[8],uUnder,uSkyC,uGndC,uKeyD,uKeyC;uniform float uSpin;varying vec3 n,w;varying float id;${CHANCE}
  void main(){vec3 p=normalize(n);float s=uSpin*(mod(id,2.)<.5?5.:-4.)+id*.17,la=asin(clamp(p.y,-1.,1.))*6.4+.5,r=floor(la),t=(r)/6.4,m=max(4.,floor(cos(clamp(t,-1.5,1.5))*40.)),lo=fract(atan(p.z,p.x+1e-5)/6.283185+s+2.)*m,k=floor(lo),h=chance(vec3(r+50.,k,id)),h2=fract(h*91.7);
  float a=((k+.5)/m-s)*6.283185+(h-.5)*.12,b=t+(h2-.5)*.12;vec3 f=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a)),v=normalize(w-cameraPosition),R=reflect(v,f);
  vec2 q=abs(vec2(fract(lo),fract(la))-.5);float gap=1.-smoothstep(.4,.47,max(q.x,q.y));
  vec3 c=mix(uGndC*.5,uSkyC*.55+uUnder*.4,smoothstep(-.25,.35,R.y))*(.45+.9*h);
  c+=uKeyC*smoothstep(.985,.998,dot(R,uKeyD))*6.;
  #define BACK(i,x,y,z,e,k) c+=uC[i]*pow(max(dot(R,normalize(vec3(x,y,z))),0.),e)*k;
  ${mirrors}
  gl_FragColor=vec4(max(c,vec3(0.))*mix(.12,1.,gap)+.004,1.);}`;
