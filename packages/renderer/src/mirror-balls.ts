// Mirror balls: small flat mirrors that show the sky, the ground and the stage lights around them.
import * as T from 'three';
import type { Stage } from '@stage/core';
import type { Uniforms } from './materials.ts';
import { ballShader } from './mirror-shader.ts';

export function mirrorBalls(U: Uniforms['U'], mirrors?: string) {
  const ballU = { ...U, uSkyC: { value: new T.Color() }, uGndC: { value: new T.Color() }, uKeyD: { value: new T.Vector3(0, 1, 0) }, uKeyC: { value: new T.Color() } };
  const material = new T.ShaderMaterial({ uniforms: ballU, vertexShader: 'varying vec3 n,w;varying float id;void main(){n=position;id=float(gl_InstanceID);vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: ballShader(mirrors) });
  return {
    uniforms: ballU,
    add(root: T.Group, st: Stage) {
      if (!st.balls.length) return;
    const c = new T.InstancedMesh(new T.SphereGeometry(1, 40, 28), material, st.balls.length), mm = new T.Matrix4(), q = new T.Quaternion(); st.balls.forEach((b, i) => c.setMatrixAt(i, mm.compose(b.c, q, new T.Vector3().setScalar(b.r)))); c.castShadow = true; c.userData.group = st.balls[0].group; root.add(c); const marked = st.balls.filter(b => b.spots), two = marked.length ? marked : st.balls; U.uBall.value.forEach((v, i) => v.copy((two[i] ?? two[0]).c));
    },
  };
}
