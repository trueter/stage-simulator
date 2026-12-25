// Runs inside the simulator's page, for sky-pictures.ts: only the sky, the stars and the mountains, without the glow and before the exposure.
import * as T from 'three';
import type { SkyPicture } from './sky-pictures.ts';

export function skies(pictures: SkyPicture[], wide: number, high: number) {
  const { stage } = window as any, s = stage.scene, gl = s.gl as T.WebGLRenderer, all = (s.scene as T.Scene).children; stage.stop();
  const dome = all.find(o => o.renderOrder === -2) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>, stars = all.find(o => (o.children[0] as T.Points)?.isPoints), hills = all.find(o => (o as T.Mesh).geometry?.attributes.inf);
  if (!dome || !stars || !hills) throw new Error('The page builds its sky in another way now'); for (const o of all) if (o !== dome && o !== stars && o !== hills) o.visible = false;
  const target = new T.WebGLRenderTarget(wide, high, { type: T.FloatType });
  return pictures.map(p => {
    s.setHour(p.hour); const u = dome.material.uniforms; u.clouds.value = p.clouds; u.drift.value = 0; u.uHz.value = 0;
    const cam = new T.PerspectiveCamera(p.fov, wide / high, .1, 700); cam.position.set(0, p.eye, 0); cam.lookAt(p.ahead[0], p.eye + p.ahead[1], p.ahead[2]); cam.updateMatrixWorld();
    gl.setRenderTarget(target); gl.clear(); gl.render(s.scene, cam); const read = new Float32Array(wide * high * 4), out: number[] = []; gl.readRenderTargetPixels(target, 0, 0, wide, high, read); gl.setRenderTarget(null);
    for (let y = high - 1; y >= 0; y--) for (let x = 0; x < wide; x++) for (let c = 0; c < 3; c++) out.push(read[(y * wide + x) * 4 + c]); // the graphics chip counts rows from below
    return out;
  });
}
