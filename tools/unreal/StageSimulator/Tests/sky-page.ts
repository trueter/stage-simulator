// Runs inside the simulator's page, for sky-pictures.ts: without the glow and before the exposure.
import * as T from 'three'
import { laser } from '@stage/renderer/laser'
import { SPOTS } from '@stage/renderer/mirror-shader'
import type { GroundPicture, LASER_BOX, LaserPicture, MIRROR_LIGHT, MirrorPicture, SkyPicture } from './sky-pictures.ts'

/** One picture as red, green and blue of every pixel, from the top left. */
function take(gl: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, target: T.WebGLRenderTarget) {
  const { width: wide, height: high } = target, read = new Float32Array(wide * high * 4), out: number[] = []
  gl.setRenderTarget(target); gl.clear(); gl.render(scene, cam); gl.readRenderTargetPixels(target, 0, 0, wide, high, read); gl.setRenderTarget(null)
  for (let y = high - 1; y >= 0; y--) for (let x = 0; x < wide; x++) for (let c = 0; c < 3; c++) out.push(read[(y * wide + x) * 4 + c]) // the graphics chip counts rows from below
  return out
}

/** Only the sky, the stars and the mountains. */
export function skies(pictures: SkyPicture[], wide: number, high: number) {
  const { stage } = window as any, s = stage.scene, gl = s.gl as T.WebGLRenderer, all = (s.scene as T.Scene).children; stage.stop(); stage.opening?.end()
  const dome = all.find(o => o.renderOrder === -2) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>, stars = all.find(o => (o.children[0] as T.Points)?.isPoints), hills = all.find(o => (o as T.Mesh).geometry?.attributes.inf)
  if (!dome || !stars || !hills) throw new Error('The page builds its sky in another way now'); for (const o of all) if (o !== dome && o !== stars && o !== hills) o.visible = false
  const target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType })
  const out = pictures.map(p => {
    if (p.theme) { const before = new Set(all); (window as any).stage.wear(p.theme); for (const o of all) if (!before.has(o)) o.visible = false }
    s.setHour(p.hour); const u = dome.material.uniforms; u.clouds.value = p.clouds; u.drift.value = 0; u.uHz.value = 0
    const cam = new T.PerspectiveCamera(p.fov, wide / high, .1, 700); cam.position.set(0, p.eye, 0); cam.lookAt(p.ahead[0], p.eye + p.ahead[1], p.ahead[2]); cam.updateMatrixWorld()
    return take(gl, s.scene, cam, target)
  })
  s.wear(undefined); return out // the plain of the festival comes next
}

/** Only the colour of the plain, with an even one in place of the painted sand. */
export function grounds(pictures: GroundPicture[], wide: number, high: number) {
  const { stage } = window as any, s = stage.scene, gl = s.gl as T.WebGLRenderer; stage.stop(); stage.opening?.end(); s.lookFrom({ at: [0, 1500, 0], look: [0, 0, 1], fov: 40, aerial: true }) // that is when the page makes the large plain
  const theirs = s.ground() as T.MeshStandardMaterial, plain = (s.scene as T.Scene).children.find(o => (o as T.Mesh).material === theirs) as T.Mesh; if (!plain) throw new Error('The page builds its plain in another way now')
  const bare = theirs.clone(); bare.map = new T.DataTexture(new Float32Array([.25, .17, .11, 1]), 1, 1, T.RGBAFormat, T.FloatType); bare.map.needsUpdate = true // SAND
  bare.onBeforeCompile = (shader, renderer) => { theirs.onBeforeCompile(shader, renderer); shader.fragmentShader = shader.fragmentShader.replace(/\}\s*$/, 'gl_FragColor=vec4(diffuseColor.rgb,1.);}') }; bare.customProgramCacheKey = () => 'bare'
  const scene = new T.Scene(), target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType }); plain.material = bare; plain.position.y = 0; plain.visible = true; scene.add(plain)
  return pictures.map(p => { const cam = new T.PerspectiveCamera(p.fov, wide / high, 1, 9000); cam.position.set(...p.at); cam.lookAt(...p.look); cam.updateMatrixWorld(); return take(gl, scene, cam, target) })
}

/** One mirror ball alone, or the spots of light alone on something white. */
export function mirrors(pictures: (MirrorPicture & { light: typeof MIRROR_LIGHT })[], wide: number, high: number) {
  const { stage } = window as any, s = stage.scene, gl = s.gl as T.WebGLRenderer; stage.stop(); stage.opening?.end()
  let theirs: T.ShaderMaterial | undefined; (s.scene as T.Scene).traverse(o => { if ((o as T.InstancedMesh).isInstancedMesh && o.userData.group === 'Disco balls') theirs = (o as T.InstancedMesh).material as T.ShaderMaterial }); if (!theirs) throw new Error('The page builds its mirror balls in another way now')
  const target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType }), nowhere = new T.Matrix4().makeScale(0, 0, 0)
  return pictures.map(p => {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(p.fov, wide / high, .1, 100), { light } = p, middle = new T.Vector3(...p.ball); cam.position.set(...p.at); cam.lookAt(...p.look); cam.updateMatrixWorld()
    if (p.shows === 'ball') {
      const u = theirs!.uniforms; light.zones.forEach((c, i) => u.uC.value[i].fromArray(c)); u.uSkyC.value.fromArray(light.sky); u.uGndC.value.fromArray(light.ground); u.uUnder.value.fromArray(light.under); u.uKeyC.value.fromArray(light.key); u.uKeyD.value.fromArray(light.keyWay).normalize(); u.uSpin.value = light.spin
      const ball = new T.InstancedMesh(new T.SphereGeometry(1, 240, 160), theirs, p.number + 1); for (let i = 0; i < p.number; i++) ball.setMatrixAt(i, nowhere); ball.setMatrixAt(p.number, new T.Matrix4().compose(middle, new T.Quaternion(), new T.Vector3().setScalar(p.radius))); ball.frustumCulled = false; scene.add(ball)
    } else {
      const far = new T.Vector3(1e3, 0, 0), white = new T.ShaderMaterial({ uniforms: { uBall: { value: p.number ? [far, middle] : [middle, far] }, uBallC: { value: new T.Vector3(1, 1, 1) }, uSpin: { value: light.spin }, face: { value: new T.Vector3(0, p.shows === 'floor' ? 1 : 0, p.shows === 'wall' ? 1 : 0) } },
        vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform vec3 face;${SPOTS}\nvoid main(){gl_FragColor=vec4(dots(w,face),1.);}` })
      const plane = new T.Mesh(new T.PlaneGeometry(90, 90), white); if (p.shows === 'floor') plane.rotation.x = -Math.PI / 2; else plane.position.z = -3; scene.add(plane)
    }
    return take(gl, scene, cam, target)
  })
}

/** Only the laser, at night. */
export function lasers(pictures: (LaserPicture & { from: [number, number, number]; box: typeof LASER_BOX })[], wide: number, high: number) {
  const { stage } = window as any, gl = stage.scene.gl as T.WebGLRenderer; stage.stop(); stage.opening?.end(); const target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType }), size = gl.getSize(new T.Vector2())
  return pictures.map(p => {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(p.fov, wide / high, .1, 300), its = laser(scene), { box: { m, x, y, z } } = p; cam.position.set(...p.at); cam.lookAt(...p.look); cam.updateMatrixWorld()
    its.stage({ laser: new T.Vector3(...p.from), meshes: [], blocks: [{ m: new T.Matrix4().makeTranslation(m[0], m[1], m[2]), x0: x[0], x1: x[1], y0: y[0], y1: y[1], z0: z[0], z1: z[1] }] } as any); its.update(p.laser, p.time, 1, high, true)
    scene.traverse(o => { if ((o as T.Points).isPoints) ((o as T.Points).material as T.PointsMaterial).size *= high / size.y / gl.getPixelRatio() }) // three measures points against the window, not against this picture
    return take(gl, scene, cam, target)
  })
}
