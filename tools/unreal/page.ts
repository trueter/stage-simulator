// Runs inside the simulator's page. Lights only the main pyramid and the Why Not sign, takes the comparison pictures,
// and hands over the same scene, with the same textures and light colours, for Unreal.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { octagon, SPIRAL_START } from '@stage/core'
import type { Program } from '@stage/core'
import type { Pixel } from '@stage/lights'

// The other stages under Fun have no lights of their own here, because only the app shows them, and that makes its lights itself.
const PLACE = new URLSearchParams(location.search).has('place'), LIT = new Set(PLACE ? [] : ['Main pyramid', 'Why Not sign']), LEFT_OUT = new Set(PLACE ? [] : ['Disco balls', 'Laser'])
/** Candela for one unit of the simulator's light. With it a fully white pixel gives about 18 lumens, a guess for common 5 V LED strips. */
const CANDELA = 10
/** Pixels that share one light in Unreal. */
const TOGETHER: Record<string, number> = { pole: 9, outline: 20 }
const TIME = 20, W = 1920, H = 1080
type Camera = { at: number[]; look: number[]; fov: number }
const CAMERAS: Record<string, Camera> = {
  front: { at: [0, 1.7, 5.6], look: [0, 2.45, -1.6], fov: 56 },
  booth: { at: [2.3, 1.65, 3.3], look: [-.35, 1.75, -1], fov: 52 },
  tent: { at: [-3.4, 1.5, 5.2], look: [.6, 3.1, -2], fov: 58 },
}

const { stage } = window as any
const linear = (v: number) => (v / 255) ** 2.2

export function setUp() {
  const s = stage.scene; stage.stop(); stage.opening?.end()
  for (const g of LEFT_OUT) s.hidden.add(g)
  s.show()
  const program = stage.programs[0] as Program, f = program.f // "Like the picture", with every other light off
  const groups = s.stage.fixtures.map((x: any) => LIT.has(x.group))
  const only: Program = { ...program, proj: 0, f: (p: Pixel, t: number, o: number[]) => { if (groups[p.f]) f(p, t, o); else o.fill(0) } }
  for (const o of rootOf().children as T.Mesh[]) { const a = o.geometry.attributes.aSky as T.BufferAttribute | undefined; if (a) { for (let i = 0; i < a.count; i++) a.setY(i, 0); a.needsUpdate = true } } // no candles
  s.setHour(23)
  return only
}
const rootOf = () => stage.scene.scene.children.find((c: T.Object3D) => c.children.some(m => m.userData.group && (m as T.Mesh).geometry?.attributes.aSky)) as T.Group

const LOOK = { spirals: 'Auto', poles: 'Auto', t: TIME, spread: .5 }
export function picture(only: Program, name: string): string {
  const s = stage.scene, c = CAMERAS[name]; s.lookFrom({ at: c.at, look: c.look, fov: c.fov }); for (const g of LEFT_OUT) s.hidden.add(g); s.show(); s.cam.lookAt(...c.look as [number, number, number])
  s.light({ dt: 0, time: TIME, from: only, to: only, m: 1, level: 1, now: 0, flashes: 3, pace: 0, projection: 0, haze: .4, people: 0, patterns: { ...LOOK, spirals: stage.PATTERN_MODES[0], poles: stage.PATTERN_MODES[0], sign: stage.sign.parts, signT: TIME }, laser: { ...stage.LASER, on: false } })
  s.render(); return (s.gl.domElement as HTMLCanvasElement).toDataURL('image/jpeg', .95)
}

/** The bump texture of the page as a normal map, which is what a GLB can hold. */
function normalMap(bump: T.Texture): T.CanvasTexture {
  const src = bump.image as HTMLCanvasElement, w = src.width, h = src.height, read = document.createElement('canvas'); read.width = w; read.height = h
  const g = read.getContext('2d')!; g.drawImage(src, 0, 0); const d = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h), at = (x: number, y: number) => d[((y + h) % h * w + (x + w) % w) * 4] / 255
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = new T.Vector3((at(x - 1, y) - at(x + 1, y)) * 1.5, (at(x, y + 1) - at(x, y - 1)) * 1.5, 1).normalize(), i = (y * w + x) * 4; out.data.set([(n.x + 1) * 127.5, (n.y + 1) * 127.5, (n.z + 1) * 127.5, 255], i) }
  g.putImageData(out, 0, 0); const t = new T.CanvasTexture(read); t.wrapS = t.wrapT = T.RepeatWrapping; return t
}

export async function scene() {
  const s = stage.scene, st = s.stage, px = s.pixels as Pixel[], pixels = (rootOf().children.find((o: any) => o.geometry.attributes.rng) as any).material.uniforms.uPix.value.image.data as Uint8Array
  const night = .22 + .78 * s.night, glow = 1 + 1.7 * s.night, rgb = (i: number) => [0, 1, 2].map(c => linear(pixels[i * 4 + c]))
  const drawn = (st.meshes as any[]).filter(m => !m.exportOnly && !m.puffs && m.mat !== 'mirror_ball'), shown = drawn.filter(m => (m.draw?.material ?? m.mat) !== 'beam' /* light in the air, not a thing */), keys = [...new Set(drawn.map(m => m.group + '|' + (m.draw?.material ?? m.mat)))], root = rootOf(), out = new T.Scene(), made = new Map<string, T.MeshStandardMaterial>(), normals = new Map<T.Texture, T.Texture>()
  const texture = (t: T.Texture) => { const c = t.clone(); c.repeat.set(1, 1); c.offset.set(0, 0); if (PLACE) c.userData.mimeType = 'image/jpeg' /* much smaller files */; return c }
  function material(name: string, page: T.MeshStandardMaterial, emits?: number[]) {
    const known = made.get(name); if (known) return known
    const m = new T.MeshStandardMaterial({ name, color: page.color, roughness: page.roughness, metalness: page.metalness, side: page.side, map: page.map && texture(page.map) })
    if (page.bumpMap) { const src = page.bumpMap; if (!normals.has(src)) normals.set(src, normalMap(src)); m.normalMap = normals.get(src)!; if (PLACE) m.normalMap.userData.mimeType = 'image/jpeg' }
    if (page.emissiveMap) { m.emissiveMap = texture(page.emissiveMap); m.emissive.copy(page.emissive); m.emissiveIntensity = CANDELA } else if (page.emissive?.getHex()) { m.emissive.copy(page.emissive); m.emissiveIntensity = CANDELA * page.emissiveIntensity }
    if (emits) { m.emissive.setRGB(...emits as [number, number, number]); m.emissiveIntensity = CANDELA * glow * .6 }
    made.set(name, m); return m
  }
  // For live light: every pixel of every light has a place in one small picture. The second texture coordinates point there.
  const WIDE = 512, places: Record<string, [number, number, number]> = {}, byFirst = new Map<number, any>(); let column = 0, row = 0
  for (const f of st.fixtures as any[]) { const count = f.px; if (column + count > WIDE) { column = 0; row++ } places[f.id] = [column, row, count]; byFirst.set(f.first, f); column += count }
  const tallest = row + 1
  const pointTo = (g: T.BufferGeometry, id: string | ((i: number) => string), pixel: (i: number) => number) => { const out = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i < out.length / 2; i++) { const [x, y, count] = places[typeof id === 'string' ? id : id(i)]; out[i * 2] = (x + Math.min(count - .5, Math.max(.5, pixel(i)))) / WIDE; out[i * 2 + 1] = (y + .5) / tallest } g.setAttribute('uv1', new T.BufferAttribute(out, 2)) }
  // How each kind of surface shines: on its own, through its paint, and only from below. A fourth number: how much its paint keeps its own colours, whatever the colour of the light. The numbers are those of packages/renderer/src/materials.ts.
  const SHINE: Record<string, number[]> = { glow: [.04, 1, 0], soft: [0, .3, 0], fill: [.6, 0, 0], petal: [.17, .68, 0], cloud: [1, 0, 1], flag: [.005, .26, 0], ink: [0, .5, 0, 1] }, shines: Record<string, object> = {}
  const shine = (name: string, id: string, kind: string, page: T.MeshStandardMaterial) => { shines[name.toLowerCase()] = { light: id, shine: SHINE[kind], paint: page.color.toArray().map(v => +v.toFixed(4)), textured: !!page.map } }
  // An LED spiral: how far along the strip a place is, in pixels
  const along = (f: any, u: number) => (SPIRAL_START * u + (1 - SPIRAL_START) * u * u / 2) / (SPIRAL_START + (1 - SPIRAL_START) / 2) * f.px
  /** The cloth of a flower as one long ribbon that follows the LED spiral behind it, so that every bit of cloth can show the LED next to it. */
  function cloth(f: any) {
    const { turns, r, inv } = f.spiral, steps = Math.round(turns * 24), half = (1 - SPIRAL_START) / turns * .97 / 2, at: number[] = [], normal: number[] = [], uv: number[] = [], pixel: number[] = [], index: number[] = []
    for (let k = 0; k <= steps; k++) {
      const u = k / steps, a = u * turns * 2 * Math.PI, middle = (SPIRAL_START + (1 - SPIRAL_START) * u) * .97
      for (const q of [u * turns < 1 ? 0 : middle - half, (1 - u) * turns <= 1 ? 1 : middle + half]) { const k8 = octagon(a), x = Math.cos(a) * q * k8, y = Math.sin(a) * q * k8; at.push(x * r, y * r, r * .32 * (1 - x * x - y * y)); normal.push(...new T.Vector3(.64 * x, .64 * y, 1).normalize().toArray()); uv.push(.5 + x / 2, .5 + y / 2); pixel.push(along(f, u)) }
      if (k) { const i = k * 2; index.push(i - 2, i - 1, i + 1, i - 2, i + 1, i) }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.applyMatrix4(inv.clone().invert())
    pointTo(g, f.id, i => pixel[i]); return g
  }
  let n = 0
  const put = (name: string, geo: T.BufferGeometry, m: T.Material) => { const o = new T.Mesh(mergeVertices(geo, 1e-5), m); o.name = `${name}_${String(++n).padStart(3, '0')}`; out.add(o); return o.name }
  const plain = (geo: T.BufferGeometry, scale: T.Vector2 | undefined, wood: boolean) => { const g = new T.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) if (geo.attributes[a]) g.setAttribute(a, geo.attributes[a].clone()); if (geo.index) g.setIndex(geo.index.clone()); const u = g.attributes.uv; if (u) for (let i = 0; i < u.count; i++) u.setXY(i, (wood ? u.getX(i) * .3 + (i / 36 | 0) * .13 : u.getX(i)) * (scale?.x ?? 1), u.getY(i) * (scale?.y ?? 1)); return g }
  for (const m of shown) {
    if (LEFT_OUT.has(m.group)) continue
    const mat = m.draw?.material ?? m.mat, page = (root.children[keys.indexOf(m.group + '|' + mat)] as T.Mesh).material as T.MeshStandardMaterial, fills = m.fixture === 'why_not_fills' ? rgb(st.fixtures.find((f: any) => f.id === m.fixture).first) : undefined
    const f = (st.fixtures as any[]).find(f => f.id === m.fixture), kind = page.userData.kind as string, shining = f && kind in SHINE
    const g = shining && kind === 'petal' ? cloth(f) : plain(m.draw?.shape ?? m.geo, page.map?.repeat, mat === 'wood')
    if (shining && kind !== 'petal') pointTo(g, f.id, i => m.pixels ? m.pixels[i] + .5 : 0)
    const name = put(m.name, g, material(mat, page, fills)); if (shining) shine(name, f.id, kind, page)
  }
  for (const m of (st.meshes as any[]).filter(m => m.puffs)) { const page = new T.MeshStandardMaterial({ color: st.def.paint.cloud, roughness: 1 }), g = plain(m.geo, undefined, false); pointTo(g, m.fixture, () => 0); shine(put(m.name, g, material('cloud', page)), m.fixture, 'cloud', page) }
  { const page = (root.children as T.Mesh[]).find(o => o.userData.group === 'Floor' && (o.geometry.index?.count ?? 0) > 1e5)!, g = new T.PlaneGeometry(120, 120, 24, 24).rotateX(-Math.PI / 2), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 24, u.getY(i) * 24); put('ground', g, material('ground', page.material as T.MeshStandardMaterial)) }

  // What an extra of the page has put round the stage many times, such as trees: each shape once, and where it stands. x, y and z, how far it is turned (radians), and how much larger it is along its own x, y and z
  const many: { mesh: string; paint: number[]; at: number[] }[] = []
  for (const group of s.scene.children as T.Object3D[]) for (const o of (group instanceof T.Group ? group.children : []) as T.InstancedMesh[]) {
    const page = o.material as T.MeshStandardMaterial; if (!o.isInstancedMesh || !page.isMeshStandardMaterial || !o.visible || !group.visible) continue
    const at: number[] = [], paint = [0, 0, 0], own = new T.Color(1, 1, 1), all = o.instanceMatrix.count, matrix = new T.Matrix4(), where = new T.Vector3(), turn = new T.Quaternion(), large = new T.Vector3()
    for (let i = 0; i < all; i++) { o.getMatrixAt(i, matrix); matrix.decompose(where, turn, large); if (o.instanceColor) o.getColorAt(i, own); own.toArray().forEach((v, c) => { paint[c] += v * page.color.toArray()[c] / all }); at.push(...where.toArray(), 2 * Math.atan2(turn.y, turn.w), ...large.toArray()) }
    many.push({ mesh: put('many', plain(o.geometry, undefined, false), new T.MeshStandardMaterial({ name: `many_${many.length + 1}`, color: new T.Color(...paint as [number, number, number]), side: T.DoubleSide, roughness: 1 })).toLowerCase(), paint: paint.map(v => +v.toFixed(4)), at: at.map(v => +v.toFixed(3)) })
  }

  // The LED strips: one row of a picture for every strip that is on, dark plastic for the others
  const strips = (st.fixtures as any[]).filter(f => LIT.has(f.group) && f.kind === 'line'), rows = strips.length, tall = 8, picture = document.createElement('canvas'), across = 1024; picture.width = across; picture.height = 2 ** Math.ceil(Math.log2(Math.max(1, rows) * tall))
  const g2 = picture.getContext('2d')!; strips.forEach((f, r) => { for (let x = 0; x < across; x++) { const i = f.first + Math.min(f.px - 1, Math.floor(x / across * f.px)); g2.fillStyle = `rgb(${pixels[i * 4]},${pixels[i * 4 + 1]},${pixels[i * 4 + 2]})`; g2.fillRect(x, r * tall, 1, tall) } })
  const lit = new T.CanvasTexture(picture); lit.colorSpace = T.SRGBColorSpace
  const led = new T.MeshStandardMaterial({ name: 'led_on', color: 0x000000, roughness: .5, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: CANDELA * glow * .9 }), off = new T.MeshStandardMaterial({ name: 'led_off', color: 0x302e2c, roughness: .5 })
  for (const o of root.children as T.Mesh[]) {
    const r = o.geometry.attributes.rng; if (!r || LEFT_OUT.has(o.userData.group)) continue
    const on = LIT.has(o.userData.group), g = plain(o.geometry, undefined, false), u = g.attributes.uv, first = strips.map(f => f.first)
    if (on) for (let i = 0; i < u.count; i++) u.setXY(i, Math.min(.9995, Math.max(.0005, u.getX(i))), 1 - (Math.max(0, first.indexOf(r.getX(i))) * tall + tall / 2) / picture.height)
    const u0 = o.geometry.attributes.uv; pointTo(g, i => byFirst.get(r.getX(i)).id, i => u0.getX(i) * byFirst.get(r.getX(i)).px)
    put('leds_' + o.userData.group.replace(/\W+/g, '_').toLowerCase(), g, on ? led : off)
  }

  // The light itself
  const STRENGTH: Record<string, number> = { pole: .72, outline: .06 }, lights: { name: string; at: number[]; colour: number[]; candela: number; size: number }[] = []
  for (const f of st.fixtures as any[]) {
    if (!LIT.has(f.group)) continue
    const step = TOGETHER[f.role] ?? 1
    for (let a = 0; a < f.px; a += step) {
      const at = [0, 0, 0], sum = [0, 0, 0]; let k = 0; const end = Math.min(a + step, f.px)
      for (let i = f.first + a; i < f.first + end; i++) { const p = px[i], w = p.len ? p.len * (STRENGTH[p.role] ?? .5) : .9 * Math.max(.4, p.size * 2.4), c = rgb(i); at[0] += p.x; at[1] += p.y; at[2] += p.z; k++; for (let j = 0; j < 3; j++) sum[j] += c[j] * w * 1.25 * night * CANDELA }
      const top = Math.max(...sum); if (top > 0) lights.push({ name: `${f.id}_${a}`, at: at.map(v => +(v / k).toFixed(4)), colour: sum.map(v => +(v / top).toFixed(4)), candela: +top.toFixed(4), size: f.kind === 'line' ? .02 : +(f.size as number).toFixed(3) })
    }
  }
  out.updateMatrixWorld(true)
  const glb = await new GLTFExporter().parseAsync(out, { binary: true, maxTextureSize: PLACE ? 1024 : 2048 }) as ArrayBuffer
  const file = await new Promise<string>(done => { const r = new FileReader(); r.onload = () => done((r.result as string).split(',')[1]); r.readAsDataURL(new Blob([glb])) })
  const cameras = Object.fromEntries(Object.entries(CAMERAS).map(([k, c]) => [k, { ...c, across: +(2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * W / H) * 180 / Math.PI).toFixed(3) }]))
  return { glb: file, about: { units: 'metres, y up, right-handed', picture: [W, H], cameras, exposure: s.gl.toneMappingExposure, candelaPerUnit: CANDELA, moon: { colour: s.key.color.toArray(), lux: s.key.intensity * CANDELA, towards: s.key.position.clone().sub(s.key.target.position).normalize().toArray() }, sky: { above: s.hemi.color.toArray(), below: s.hemi.groundColor.toArray(), strength: s.hemi.intensity * CANDELA }, check: { booth_front: [0, .55, .52] }, objects: n, lights, live: { picture: [WIDE, tallest], glow: +(CANDELA * glow).toFixed(3), places, shines }, ...(PLACE ? { many } : {}) } }
}
