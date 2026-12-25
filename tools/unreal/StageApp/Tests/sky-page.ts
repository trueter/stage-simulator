// Runs inside the simulator's page, for sky-pictures.ts: without the glow and before the exposure.
import * as T from 'three';
import type { GroundPicture, SkyPicture } from './sky-pictures.ts';

/** One picture as red, green and blue of every pixel, from the top left. */
function take(gl: T.WebGLRenderer, scene: T.Scene, cam: T.Camera, target: T.WebGLRenderTarget) {
  const { width: wide, height: high } = target, read = new Float32Array(wide * high * 4), out: number[] = [];
  gl.setRenderTarget(target); gl.clear(); gl.render(scene, cam); gl.readRenderTargetPixels(target, 0, 0, wide, high, read); gl.setRenderTarget(null);
  for (let y = high - 1; y >= 0; y--) for (let x = 0; x < wide; x++) for (let c = 0; c < 3; c++) out.push(read[(y * wide + x) * 4 + c]); // the graphics chip counts rows from below
  return out;
}

/** Only the sky, the stars and the mountains. */
export function skies(pictures: SkyPicture[], wide: number, high: number) {
  const { stage } = window as any, s = stage.scene, gl = s.gl as T.WebGLRenderer, all = (s.scene as T.Scene).children; stage.stop();
  const dome = all.find(o => o.renderOrder === -2) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>, stars = all.find(o => (o.children[0] as T.Points)?.isPoints), hills = all.find(o => (o as T.Mesh).geometry?.attributes.inf);
  if (!dome || !stars || !hills) throw new Error('The page builds its sky in another way now'); for (const o of all) if (o !== dome && o !== stars && o !== hills) o.visible = false;
  const target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType });
  return pictures.map(p => {
    s.setHour(p.hour); const u = dome.material.uniforms; u.clouds.value = p.clouds; u.drift.value = 0; u.uHz.value = 0;
    const cam = new T.PerspectiveCamera(p.fov, wide / high, .1, 700); cam.position.set(0, p.eye, 0); cam.lookAt(p.ahead[0], p.eye + p.ahead[1], p.ahead[2]); cam.updateMatrixWorld();
    return take(gl, s.scene, cam, target);
  });
}

/** Only the colour of the plain, with an even one in place of the painted sand. */
export function grounds(pictures: GroundPicture[], wide: number, high: number) {
  const { stage } = window as any, s = stage.scene, gl = s.gl as T.WebGLRenderer; stage.stop(); s.lookFrom({ at: [0, 1500, 0], look: [0, 0, 1], fov: 40, aerial: true }); // that is when the page makes the large plain
  const theirs = s.ground() as T.MeshStandardMaterial, plain = (s.scene as T.Scene).children.find(o => (o as T.Mesh).material === theirs) as T.Mesh; if (!plain) throw new Error('The page builds its plain in another way now');
  const bare = theirs.clone(); bare.map = new T.DataTexture(new Float32Array([.25, .17, .11, 1]), 1, 1, T.RGBAFormat, T.FloatType); bare.map.needsUpdate = true; // SAND
  bare.onBeforeCompile = (shader, renderer) => { theirs.onBeforeCompile(shader, renderer); shader.fragmentShader = shader.fragmentShader.replace(/\}\s*$/, 'gl_FragColor=vec4(diffuseColor.rgb,1.);}'); }; bare.customProgramCacheKey = () => 'bare';
  const scene = new T.Scene(), target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType }); plain.material = bare; plain.position.y = 0; plain.visible = true; scene.add(plain);
  return pictures.map(p => { const cam = new T.PerspectiveCamera(p.fov, wide / high, 1, 9000); cam.position.set(...p.at); cam.lookAt(...p.look); cam.updateMatrixWorld(); return take(gl, scene, cam, target); });
}
