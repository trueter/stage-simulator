// Four huge symbols that burn in the sky, and a wooden heart that burns in the middle of the playa. The Unreal app has the same fire: the shapes are in fire-shapes.ts, and fire-shader.ts is made from its shaders.
import * as T from 'three'
import type { MakeExtra } from '@stage/viewer'
import { beams, HEART, HEART_LONG, SHAPES, shapesByStrips, symbols } from './fire-shapes.ts'
import { FIRE_GLSL, WOOD_GLSL } from './fire-shader.ts'

/** Seconds after which the shader begins again without a jump. */
const AGAIN = 600
/** The lamp above the heart that lights the ground and the wood: how strong, how high and how far, in metres. As in StageFire.cpp. */
const LAMP = { units: 200, up: 4.5, reach: 90 }
const SPARKS = 90
/** From how near the wood hides the flames behind it, in metres. Further away nobody can tell, and it would cost a picture of its own. */
const CLOSE = 150

const HEAD = `#define saturate(a) clamp(a,0.,1.)
uniform sampler2D noiseT,shapesT;uniform vec3 place;uniform vec2 heart;uniform float time,glow;
float FireNoise(vec2 at){return textureLod(noiseT,at,0.).r;}
float FireShape(vec2 at,int which){vec2 p=clamp(vec2(at.x,-at.y)/${SHAPES.REACH}*.5+.5,${.5 / SHAPES.pixels},${1 - .5 / SHAPES.pixels});return textureLod(shapesT,(p+vec2(which&1,which>>1))/2.,0.).r*${SHAPES.FAR}+${SHAPES.NEAREST.toFixed(2)};}
${FIRE_GLSL.replace('const int Steps = 14;', 'const int Steps = STEPS;')}`

export const fire: MakeExtra = (scene, noise) => {
  const lit = { symbols: true, heart: true }, [x, z] = HEART.at, size = HEART.long / HEART_LONG, half = size * HEART_LONG / 2 + 2.4, high = HEART.high + 9.5
  const U = { noiseT: noise, shapesT: { value: null as T.Texture | null }, place: { value: new T.Vector3(x, 0, z) }, heart: { value: new T.Vector2(size, HEART.high) }, time: { value: 0 }, glow: { value: 1 }, rows: { value: 1 }, woodT: { value: null as T.Texture | null }, close: { value: 0 }, planes: { value: new T.Vector2() } }
  const material = (vertexShader: string, fragmentShader: string, more: T.ShaderMaterialParameters = {}) => new T.ShaderMaterial({ uniforms: U, defines: { STEPS: 14 }, vertexShader: `${HEAD}\n${vertexShader}`, fragmentShader: `${HEAD}\n${fragmentShader}`, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, ...more })
  const add = (geometry: T.BufferGeometry, m: T.Material, order: number) => { const o = new T.Mesh(geometry, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o }

  // ---- The symbols: endlessly far away, so that they are equally huge from everywhere, and mountains and stage hide them ----
  const quads = new T.BufferGeometry(), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], R = SHAPES.REACH
  { const at: number[] = [], own: number[] = [], index: number[] = []
    for (const [n, [a, b, c, tan, tall]] of symbols().entries()) {
      const to = new T.Vector3(a, b, c), side = new T.Vector3().crossVectors(to, new T.Vector3(0, 1, 0)).normalize(), up = new T.Vector3().crossVectors(side, to)
      for (const [i, j] of corners) { at.push(...to.clone().addScaledVector(side, i * R * tan).addScaledVector(up, j * R * tan).toArray()); own.push(i * R, j * R, n, tall) } index.push(...[0, 1, 2, 0, 2, 3].map(k => k + n * 4))
    }
    quads.setAttribute('position', new T.Float32BufferAttribute(at, 3)); quads.setAttribute('own', new T.Float32BufferAttribute(own, 4)); quads.setIndex(index) }
  const sky = add(quads, material(
    'attribute vec4 own;varying vec4 v;void main(){v=own;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position.z=gl_Position.w*.999999;}',
    'varying vec4 v;void main(){gl_FragColor=FireSymbol(v.xy,int(v.z+.5),v.w,time);gl_FragColor.rgb*=glow;}', { side: T.DoubleSide }), -2)
  sky.visible = false

  // ---- The heart: its wood, the light on the ground, flames and sparks ----
  const wood = (() => {
    const all = beams(), g = new T.BoxGeometry(2, 2, 2), up = new T.Vector3(), m = new T.Matrix4(); g.setAttribute('shade', new T.InstancedBufferAttribute(new Float32Array(all.map(b => b.shade)), 1))
    const paint = new T.MeshStandardMaterial({ roughness: .95 }); paint.onBeforeCompile = s => {
      Object.assign(s.uniforms, { noiseT: U.noiseT, place: U.place, time: U.time, glow: U.glow })
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float shade;varying float vShade;varying vec3 vAt;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade=shade;vAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D noiseT;uniform vec3 place;uniform float time,glow;varying float vShade;varying vec3 vAt;\n${WOOD_GLSL}\nvoid main() {`)
        .replace('#include <color_fragment>', 'float coarse=texture2D(noiseT,vec2(vAt.x+vAt.y,vAt.z-vAt.y)*.21).r,fine=texture2D(noiseT,vec2(vAt.x+vAt.y*.7,vAt.z-vAt.y*.9)*1.13).r;diffuseColor.rgb=WoodPaint(vShade,vAt.y,coarse,fine);')
        .replace('#include <emissivemap_fragment>', `{vec3 d=vAt-place-vec3(0.,${LAMP.up},0.);totalEmissiveRadiance+=(WoodGlow(vAt.y,coarse,fine,1.)+diffuseColor.rgb*vec3(1.,.46,.16)*${(LAMP.units / Math.PI / 2).toFixed(1)}/dot(d,d))*glow;}`)
    }
    const o = new T.InstancedMesh(g, paint, all.length); all.forEach((b, i) => { const along = new T.Vector3(...b.along), across = new T.Vector3(...b.across); up.crossVectors(across, along); o.setMatrixAt(i, m.makeBasis(along.multiplyScalar(b.half[0]), up.clone().multiplyScalar(b.half[1]), across.multiplyScalar(b.half[2])).setPosition(b.at[0], b.at[1], b.at[2])) })
    o.position.set(x, 0, z); o.updateMatrixWorld(); o.computeBoundingSphere(); scene.add(o); return o
  })()
  const ground = add(new T.CircleGeometry(LAMP.reach, 48).rotateX(-Math.PI / 2), material(
    'varying vec2 v;void main(){v=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position+place+vec3(0.,.04,0.),1.);}',
    `varying vec2 v;void main(){float r=length(v),n=FireNoise(v*.21)*.5+FireNoise(v*1.13)*.5,k=max(1.-r/${LAMP.reach}.,0.),d=r*r+${LAMP.up * LAMP.up};gl_FragColor=vec4(vec3(.45,.3,.17)*(.6+.8*n)*vec3(1.,.46,.16)*(${(LAMP.units * LAMP.up / Math.PI).toFixed(1)}/(d*sqrt(d))*k*k*glow),0.);}`, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 1)
  const box = new T.BoxGeometry(half * 2, high, half * 2).translate(0, high / 2, 0)
  const flames = add(box, material(
    'varying vec3 v;varying vec4 c;void main(){v=position+place;c=gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}',
    `uniform sampler2D woodT;uniform float close;uniform vec2 planes;varying vec3 v;varying vec4 c;
    void main(){
      vec3 way=normalize(v-cameraPosition);float far=way.y<0.?-cameraPosition.y/way.y:1e6;
      if(close>.5){float d=textureLod(woodT,c.xy/c.w*.5+.5,0.).r;if(d<1.){float deep=planes.x*planes.y/(planes.y-d*(planes.y-planes.x));far=min(far,deep/dot(way,-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])));}}
      gl_FragColor=FireLook(cameraPosition-place,way,far,heart.x,heart.y,time,fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))));gl_FragColor.rgb*=FireFlicker(time)*glow;
    }`), 2)
  const dots = new T.InstancedBufferGeometry(); dots.setAttribute('position', new T.Float32BufferAttribute(corners.flatMap(([a, b]) => [a, b, 0]), 3)); dots.setIndex([0, 1, 2, 0, 2, 3]); dots.instanceCount = SPARKS
  const sparks = add(dots, material(
    'uniform float rows;varying vec3 v;void main(){vec4 s=FireSpark(gl_InstanceID,heart.x,heart.y,time);vec4 p=projectionMatrix*viewMatrix*vec4(s.xyz+place,1.);float right=.035*projectionMatrix[1][1],wide=max(right,2.2/rows*p.w);p.xy+=position.xy*vec2(wide*projectionMatrix[0][0]/projectionMatrix[1][1],wide);v=vec3(position.xy,s.w*max(right*right/(wide*wide),.02));gl_Position=p;}',
    'varying vec3 v;void main(){gl_FragColor=vec4(vec3(6.,2.5,.6)*(v.z*saturate(1.-length(v.xy))*glow),0.);}', { side: T.DoubleSide }), 3)

  // How far away the wood is, for flames that are close: a small picture of the wood alone
  let deep: T.WebGLRenderTarget | undefined; const alone = new T.Scene(), dark = new T.MeshBasicMaterial({ colorWrite: false }), screen = new T.Vector2(); alone.matrixWorldAutoUpdate = false; alone.overrideMaterial = dark
  flames.onBeforeRender = (gl, _, camera) => {
    const eye = camera as T.PerspectiveCamera, at = eye.getWorldPosition(new T.Vector3()).sub(U.place.value), within = Math.abs(at.x) < half + .2 && Math.abs(at.z) < half + .2 && at.y < high + .2, m = flames.material as T.ShaderMaterial, was = gl.getRenderTarget()
    m.side = within ? T.BackSide : T.FrontSide; m.depthTest = !within; U.close.value = Number(at.length() < CLOSE); if (was) screen.set(was.width, was.height); else gl.getDrawingBufferSize(screen); U.rows.value = screen.y; if (!U.close.value) return
    if (!deep) { deep = new T.WebGLRenderTarget(4, 4, { depthTexture: new T.DepthTexture(4, 4) }); U.woodT.value = deep.depthTexture } deep.setSize(Math.ceil(screen.x / 2), Math.ceil(screen.y / 2)); U.planes.value.set(eye.near, eye.far)
    const parent = wood.parent!, shadows = gl.shadowMap.needsUpdate; alone.children = [wood]; gl.shadowMap.needsUpdate = false; gl.setRenderTarget(deep); gl.clear(); gl.render(alone, eye); gl.setRenderTarget(was); gl.shadowMap.needsUpdate = shadows; alone.children = []; wood.parent = parent
  }

  // The picture of the symbols is made a strip at a time, while the page is already there
  const picture = new Uint8Array((SHAPES.pixels * 2) ** 2), strips = shapesByStrips(picture); let ready = false
  const show = () => { sky.visible = lit.symbols && ready; for (const o of [wood, ground, flames, sparks]) o.visible = lit.heart }
  function draw() { if (ready || !strips.next().done) return; const t = new T.DataTexture(picture, SHAPES.pixels * 2, SHAPES.pixels * 2, T.RedFormat); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; U.shapesT.value = t; ready = true; show() }

  return ({ scene: s, group, calm }) => {
    const { box: part, say } = group('fire', 'Fire'), told = () => say(lit.symbols && lit.heart ? 'On' : lit.symbols ? 'Sky' : lit.heart ? 'Playa' : 'Off')
    const sw = (key: keyof typeof lit, text: string) => { const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true }); label.className = 'sw'; label.append(input, ` ${text}`); input.onchange = () => { lit[key] = input.checked; show(); told() }; part.append(label) }
    sw('symbols', 'Symbols in the sky'); sw('heart', 'Heart on the playa'); told()
    return {
      fire: { lit, show, U },
      update(dt) { draw(); U.glow.value = (1 + 1.7 * s.night) / 2.7; if (!calm) U.time.value = (U.time.value + dt) % AGAIN },
      quality(q) { const steps = q.crowd < 1 ? 8 : 14; for (const o of [sky, flames]) { const m = o.material as T.ShaderMaterial, { defines } = m; if (defines.STEPS !== steps) { defines.STEPS = steps; m.needsUpdate = true } } },
    }
  }
}
