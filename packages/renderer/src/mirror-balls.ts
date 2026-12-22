// Mirror balls: small flat mirrors that show the sky, the ground and the stage lights around them.
import * as T from 'three';
import type { Stage } from '@stage/core';
import type { Uniforms } from './materials.ts';

// Without a list of reflections from the stage: every zone shines from in front, one after the other round the ball
const GENERAL = 'for(int i=0;i<8;i++){float a=float(i)*.8-2.8;c+=uC[i]*(.05+.06*h2)+uC[i]*pow(max(dot(R,normalize(vec3(sin(a),.3,cos(a)))),0.),14.)*2.5;}';

export function mirrorBalls(U: Uniforms['U'], mirrors = GENERAL) {
  const ballU = { ...U, uSkyC: { value: new T.Color() }, uGndC: { value: new T.Color() }, uKeyD: { value: new T.Vector3(0, 1, 0) }, uKeyC: { value: new T.Color() } };
  const material = new T.ShaderMaterial({ uniforms: ballU, vertexShader: 'varying vec3 n,w;varying float id;void main(){n=position;id=float(gl_InstanceID);vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `uniform vec3 uC[8],uUnder,uSkyC,uGndC,uKeyD,uKeyC;uniform float uSpin;varying vec3 n,w;varying float id;
    void main(){vec3 p=normalize(n);float s=uSpin*(mod(id,2.)<.5?5.:-4.)+id*.17,la=asin(clamp(p.y,-1.,1.))*6.4+.5,r=floor(la),t=(r)/6.4,m=max(4.,floor(cos(clamp(t,-1.5,1.5))*40.)),lo=fract(atan(p.z,p.x+1e-5)/6.283185+s+2.)*m,k=floor(lo),h=fract(sin(r*12.9+k*78.2+id*3.7)*43758.5),h2=fract(h*91.7);
    float a=((k+.5)/m-s)*6.283185+(h-.5)*.12,b=t+(h2-.5)*.12;vec3 f=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a)),v=normalize(w-cameraPosition),R=reflect(v,f);
    vec2 q=abs(vec2(fract(lo),fract(la))-.5);float gap=1.-smoothstep(.4,.47,max(q.x,q.y));
    vec3 c=mix(uGndC*.5,uSkyC*.55+uUnder*.4,smoothstep(-.25,.35,R.y))*(.45+.9*h);
    c+=uKeyC*smoothstep(.985,.998,dot(R,uKeyD))*6.;
    #define L(i,d,e,k) c+=uC[i]*pow(max(dot(R,normalize(d)),0.),e)*k;
    ${mirrors}
    gl_FragColor=vec4(max(c,vec3(0.))*mix(.12,1.,gap)+.004,1.);}` });
  return {
    uniforms: ballU,
    add(root: T.Group, st: Stage) {
      if (!st.balls.length) return;
    const c = new T.InstancedMesh(new T.SphereGeometry(1, 40, 28), material, st.balls.length), mm = new T.Matrix4(), q = new T.Quaternion(); st.balls.forEach((b, i) => c.setMatrixAt(i, mm.compose(b.c, q, new T.Vector3().setScalar(b.r)))); c.castShadow = true; c.userData.group = st.balls[0].group; root.add(c); const marked = st.balls.filter(b => b.spots), two = marked.length ? marked : st.balls; U.uBall.value.forEach((v, i) => v.copy((two[i] ?? two[0]).c));
    },
  };
}
