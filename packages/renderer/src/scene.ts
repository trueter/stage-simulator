// The picture: builds the stage and everything round it, and draws it for a time of day, a pair of light programs and a camera.
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { buildStage, createSky, daylight, GALAXY, OPENS, risen, standsOf, streetsOf } from '@stage/core'
import type { Daylight, Fixture, Opening, Placement, Point2, Program, Site, Sizes, Sky, Stage, Theme, View } from '@stage/core'
import { applyCheck, applyOpening, channelMap, createLimiter, lightPoints, pixelMap, receive, run, TENT, tentStrength, tentVideo } from '@stage/lights'
import type { ChannelMap, Check, PatternLook, Pixel, TentVideo } from '@stage/lights'
import { baker } from './bake.ts'
import type { Bake } from './bake.ts'
import { candleColour } from './candles.ts'
import { BEATS, bodyShapes, crowd, PEOPLE } from './crowd.ts'
import { hazeLights } from './haze.ts'
import { laser } from './laser.ts'
import type { LaserSettings } from './laser-beams.ts'
import { createMaterials, createUniforms } from './materials.ts'
import type { Look } from './materials.ts'
import { addMeshes } from './meshes.ts'
import { mirrorBalls } from './mirror-balls.ts'
import { createGovernor, qualityFor } from './quality.ts'
import type { QualityName } from './quality.ts'
import { roads } from './roads.ts'
import { airDust, farGround, growth, hills, hillShape, marker, ring, roundDot, skyDome, starField, tufts } from './scenery.ts'
import { CLEAN } from './sky-shaders.ts'
import { textures } from './textures.ts'
import { addTubes, tubeMaterial } from './tubes.ts'

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** The element whose size the picture takes. */
  view: HTMLElement;
  site: Site; sky: Sky; placement: Placement; look?: Look;
  /** Points [x, z] that stay free of standing people, such as the path of the demo. */
  route?: Point2[];
  /** Stand still: people do not move. */
  calm?: boolean;
  /** Adds the page's own extras to the scene, before the stage is built. */
  extras?(scene: T.Scene, noise: { value: T.Texture }): void;
}
/** What the lights and the air look like in one frame. */
export interface Frame {
  /** Seconds that have passed, and the show's own clock. */
  dt: number; time: number;
  /** From one program to another: m runs from 0 to 1. */
  from: Program; to: Program; m: number;
  level: number; patterns: PatternLook;
  /** Real seconds, and how many flashes in a second there may be. */
  now: number; flashes: number;
  /** Somebody plays live: fills the pixels in place of the programs, and says what shows on the tent. */
  played?: ((px: Pixel[], buf: Uint8Array, spill: Float32Array) => TentVideo) | null;
  /** How fast the projection on the tent moves, and how strong it is. */
  pace: number; projection: number;
  haze: number;
  /** The lights come on: at which second of that they are. Light data from outside does not wait for it. */
  opening?: { plan: Opening; t: number } | null;
  /** Share of the people that are out, 0 to 1. */
  people: number;
  laser: LaserSettings;
  /** Light data from outside, all channels of all lights in the order of the light list. It replaces the programs. */
  received?: Uint8Array | null;
  /** Some lights alone, or a pixel that runs along them. */
  check?: Check | null;
}
export type StageScene = ReturnType<typeof createScene>

export function createScene({ canvas, view, site, sky: atSite, placement, look = {}, route = [], calm = false, extras }: SceneOptions) {
  const def = placement.stage; let sky = atSite // with a theme that has a place of its own, the sky there
  const gl = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  gl.toneMapping = T.ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false
  const scene = new T.Scene(), fog = new T.Fog(0, 40, 330); scene.fog = fog
  const cam = new T.PerspectiveCamera(50, 1, .1, 700), ctl = new OrbitControls(cam, gl.domElement)
  // The camera stays above the ground. The controls keep their own idea of where it is, so looking up from low down slides it closer to what it looks at and keeps the angle.
  const FLOOR = .3, free = new T.Vector3(), shown = new T.Vector3(0, -1, 0), steer: (dt?: number | null) => boolean = ctl.update.bind(ctl)
  ctl.update = dt => {
    if (cam.position.equals(shown)) cam.position.copy(free); const r = steer(dt), up = FLOOR + .1 - ctl.target.y; if (up > 0) { ctl.target.y += up; cam.position.y += up }
    free.copy(cam.position); if (free.y < FLOOR) { cam.position.sub(ctl.target).multiplyScalar((ctl.target.y - FLOOR) / (ctl.target.y - free.y)).add(ctl.target); cam.position.y = FLOOR } shown.copy(cam.position); return r
  }
  ctl.enableDamping = true; ctl.maxDistance = 60; ctl.minDistance = .6; ctl.maxPolarAngle = Math.PI * .93
  const comp = new EffectComposer(gl, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new T.Vector2(4, 4), .3, .6, 1), output = new OutputPass()
  // The glow blurs the picture across the whole screen, so a single invalid pixel would black out the frame: clean what goes into it.
  { const m = bloom.materialHighPassFilter, a = 'vec4 texel = texture2D( tDiffuse, vUv );'; if (!m.fragmentShader.includes(a)) console.error('glow filter has changed: check the pixel guard'); m.fragmentShader = m.fragmentShader.replace('void main()', CLEAN + '\nvoid main()').replace(a, a + ' texel = vec4( clean( texel.rgb ), 1.0 );'); m.needsUpdate = true }
  comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(output)

  const hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1), key = new T.DirectionalLight(0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .035; key.shadow.radius = 3
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 90 }); key.target.position.set(0, 1.5, 1); scene.add(hemi, key, key.target)
  const uniforms = createUniforms(), { F, skyU, U, sea } = uniforms, dot = roundDot(), dome = skyDome(scene, skyU), stars = starField(scene, dot)
  function turnSky() { // stars and Milky Way to where they stand at this hour
    const M = sky.skyTurn(hour); stars.matrix.set(M[0][0], M[0][1], M[0][2], 0, M[1][0], M[1][1], M[1][2], 0, M[2][0], M[2][1], M[2][2], 0, 0, 0, 0, 1); stars.matrixWorldNeedsUpdate = true
    skyU.toGal.value.set(...GALAXY.flatMap(g => M.map(row => row[0] * g[0] + row[1] * g[1] + row[2] * g[2])) as Parameters<T.Matrix3['set']>)
  }
  const mountains = hills(scene, skyU, sky), paths = streetsOf(site, placement)
  const streets = paths ? roads(paths, Math.min(8, gl.capabilities.getMaxAnisotropy())) : null
  const grass = site.grass ? tufts(scene, F, paths) : null
  const materials = createMaterials(uniforms, streets, look, def.paint ?? {}, textures), tubeMat = tubeMaterial(U), balls = mirrorBalls(U, look.mirrors)

  // One texel per LED pixel, 64 to a row, always with enough rows for the whole patch
  let pixBuf = new Uint8Array(0), pixTex: T.DataTexture | undefined
  function pixelRoom(count: number) {
    const rows = Math.max(1, Math.ceil(count / 64)); if (pixTex?.image.height === rows) return
    pixTex?.dispose(); pixBuf = new Uint8Array(64 * rows * 4); pixTex = new T.DataTexture(pixBuf, 64, rows); pixTex.magFilter = pixTex.minFilter = T.NearestFilter; U.uPix.value = pixTex
  }

  // The crowd: one mesh for everybody, and a soft shadow with a hint of their LED colour under each. Not part of the plan or of the exported files.
  const folk = def.crowd ? (() => {
    const people = crowd(route); U.uFolk.value = people.tex
    const shapes = bodyShapes(), material = materials.get('crowd')
    const feet = (() => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = PEOPLE; g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(PEOPLE * 4), 4))
      const o = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        vertexShader: 'attribute vec4 spot;uniform sampler2D uFolk;uniform float uGlow;varying vec2 q;varying vec3 c;void main(){q=position.xz;c=texelFetch(uFolk,ivec2(4,int(spot.w+.5)),0).rgb*max(uGlow-1.,0.)*spot.z;gl_Position=projectionMatrix*viewMatrix*vec4(spot.x+q.x*.62*spot.z,.035,spot.y+q.y*.62*spot.z,1.);}',
        fragmentShader: 'varying vec2 q;varying vec3 c;void main(){float r=dot(q,q),k=max(1.-r,0.);gl_FragColor=vec4(c*k*k*.028,.62*exp(-r*7.)*k);}' })); o.frustumCulled = false; o.renderOrder = 1; return o })()
    const group = new T.Group(); group.add(feet, ...shapes.map(([, g]) => { const o = new T.Mesh(g as T.BufferGeometry, material); o.frustumCulled = false; o.receiveShadow = true; return o })); scene.add(group)
    return { people, shapes, feet, group }
  })() : null

  extras?.(scene, skyU.noiseT)
  const dust = airDust(scene, dot)

  // ---- The stage ----
  const hidden = new Set<string>(), gone = new Set<string>() /* what the theme does without */, spill = new Float32Array(24); let st!: Stage, px: Pixel[] = [], channels: ChannelMap, root: T.Group | undefined, laserFx: ReturnType<typeof laser> | undefined, hazeOf: { zone: number; w: number; x: number; y: number; z: number }[] = []
  let baked: Bake | undefined, worn: Theme | undefined, grown: T.Mesh | undefined
  /** Builds the stage at once. */
  function rebuild(sizes: Sizes) { for (const _ of build(sizes)); }
  /**
   * Builds the stage for the first time without holding up the page: it pauses in between, and the graphics card prepares its programs meanwhile.
   * progress: from 0 to 1.
   */
  async function open(sizes: Sizes, pause: () => Promise<void>, progress: (k: number) => void) {
    const known = new Set<T.Object3D>(), waiting: Promise<unknown>[] = []; let ready = 0
    const warm = (group: T.Object3D) => { for (const o of group.children) if (o.visible && o !== root && !(o as T.Light).isLight && !known.has(o)) { known.add(o); waiting.push(compile(o).then(() => { ready++ })) } }
    const glow = new T.Group(), plane = new T.PlaneGeometry(); for (const m of [bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial]) glow.add(new T.Mesh(plane, m))
    waiting.push(compile(glow, null).then(() => { ready++ })) // the passes that make the glow are drawn without the lights of the scene
    warm(scene); await pause(); let last = performance.now()
    for (const k of build(sizes)) { if (performance.now() - last < 20) continue; if (root) warm(root); progress(k * .7); await pause(); last = performance.now() }
    warm(scene); warm(root!)
    // A driver that never answers must not keep the stage closed: after a while the first frame simply takes longer
    let late = false; const timer = setTimeout(() => { late = true }, 10000); void Promise.all(waiting).then(() => { late = true })
    while (!late) { progress(.7 + .3 * ready / waiting.length); await new Promise(r => setTimeout(r, 30)) } clearTimeout(timer)
  }
  /** Prepares the programs of an object as the picture needs them, which is not how the screen needs them. */
  function compile(o: T.Object3D, among: T.Scene | null = scene) { gl.setRenderTarget(comp.renderTarget1); try { return gl.compileAsync(o, cam, among) } finally { gl.setRenderTarget(null) } }
  /** The material of a part of the stage, which can be another one with a theme. */
  const skin = (name: string) => { const carpet = worn?.textiles?.[name]; return carpet ? materials.textile(carpet) : materials.get(name === 'floor' && worn?.place ? 'sea' : name) }
  function* build(sizes: Sizes) {
    if (root) { scene.remove(root); root.traverse(o => (o as T.Mesh).geometry?.dispose()) }
    st = buildStage(def, sizes); root = new T.Group(); scene.add(root); px = pixelMap(st); channels = channelMap(st, px); mark(null); pixelRoom(px.length); U.uTurns.value = st.fixtures.find(f => f.spiral)?.spiral!.turns ?? 5; const points = lightPoints(px, st), bake = baked = baker(st, points)
    yield* addMeshes(root, st, bake, skin, look.shadows); balls.add(root, st); addTubes(root, st, tubeMat)
    laserFx ??= laser(scene); clear(); if (def.crowd) folk!.people.stage(st, def.crowd(st), bake); gatherHaze(points); grow(); show()
  }
  function grow() { if (grown) { scene.remove(grown); grown.geometry.dispose(); grown = undefined } if (baked && (worn?.place || worn?.dancers)) { grown = growth(worn, materials.get('growth'), baked); scene.add(grown) } }
  function gatherHaze(points: number[][]) { // the laser is the last
    for (const c of F.uHc.value) c.set(0, 0, 0); hazeOf = hazeLights(points, st.zones); hazeOf.forEach((c, i) => F.uHp.value[i].set(c.x, c.y, c.z)); if (st.laser) F.uHp.value[7].copy(st.laser)
  }
  function show() { root?.children.forEach(o => { o.visible = !hidden.has(o.userData.group) && !gone.has(o.userData.group) }); gl.shadowMap.needsUpdate = true }
  /** Which lights are there with this theme, or null for all, and what is in the way of the laser. */
  let there: Set<number> | null = null
  function clear() { there = gone.size ? new Set(st.fixtures.flatMap((f, i) => gone.has(f.group) ? [] : [i])) : null; laserFx!.stage({ ...st, blocks: st.blocks.filter(b => !b.group || !gone.has(b.group)) }) }
  const target = ring(scene)
  /** Marks one light, or none: a strip turns white, and a ring stands round a single light. */
  function mark(f: Fixture | null) { U.uHit.value = f?.first ?? -1; target.visible = !!f && f.kind !== 'line'; if (f) target.position.copy(f.pts[0]) }

  // ---- Time of day ----
  const lastKey = new T.Vector3(); let hour = site.opens ?? OPENS, colours: Daylight, high = false, plain: T.Mesh | undefined; const pin = marker(scene, def.marker ?? def.title)
  function setHour(h: number) {
    colours = daylight(sky, h); hour = colours.hour; const { key: k, ambient } = colours, d = new T.Vector3(...k.dir)
    skyU.zen.value.set(...colours.zenith); skyU.nearC.value.set(...colours.near); skyU.farC.value.set(...colours.far); skyU.sunC.value.set(...colours.sun); skyU.sunD.value.set(...colours.sunDir); skyU.moonD.value.set(...colours.moonDir); skyU.sunI.value = colours.sunI; skyU.night.value = colours.night; skyU.clear.value = colours.clear
    key.position.copy(key.target.position).addScaledVector(d, 45); key.color.setRGB(...k.colour); key.intensity = k.strength; sea.keyC.value.set(...k.colour).multiplyScalar(k.strength); sea.keyD.value.copy(d).normalize()
    hemi.color.setRGB(...colours.above); hemi.groundColor.setRGB(...colours.below); hemi.intensity = ambient; if (high) { const l = .1 * colours.night / Math.max(1e-3, ambient); hemi.color.r += l; hemi.color.g += l; hemi.color.b += l * 1.25 }
    fog.color.setRGB(...colours.fog); turnSky(); skyU.milky.value = colours.milky; for (const p of stars.children) ((p as T.Points).material as T.PointsMaterial).opacity = colours.stars; stars.visible = !high && colours.night > .25
    gl.toneMappingExposure = colours.exposure * (high ? 1 + 5 * colours.night : 1); pin.material.color.setScalar(.68 / gl.toneMappingExposure); /* from high up there is little else to see by */ if (lastKey.distanceTo(d) > .012) { lastKey.copy(d); gl.shadowMap.needsUpdate = true }
  }

  /** The plain, or the sea of a theme. */
  const ground = () => skin('floor')
  /** What belongs to the desert alone. */
  const desert = () => { if (grass) grass.visible = !high && !worn?.place }
  /** The stage stands somewhere else: another ground, another sky and others who dance. Its colours are not changed here. */
  function wear(theme: Theme | undefined) {
    if (theme === worn) return; const { place, dancers = [] } = theme ?? {}; worn = theme; gone.clear(); for (const g of theme?.without ?? []) gone.add(g); if (st) clear(); show(); if (plain) plain.material = ground(); for (const o of root?.children ?? []) if (o.userData.mat) (o as T.Mesh).material = skin(o.userData.mat)
    sky = place ? createSky({ ...site, skyline: undefined, ...place.site }, placement.heading) : atSite; const old = mountains.geometry; mountains.geometry = hillShape(sky); old.dispose(); skyU.green.value = sky.green; skyU.snow.value = sky.snow
    sea.isles.value.forEach((v, i) => { v.set(...place?.isles[i] ?? [0, 0, -1e6]) }); folk?.people.settleOn(place?.isles[0] ?? null, dancers, standsOf(place?.crafts ?? {})); desert(); grow(); lastKey.set(0, 0, 0); setHour(hour)
  }

  // ---- Camera ----
  function aerial(on: boolean) {
    if (on === high) return; high = on; plain ??= farGround(scene, ground()); plain.position.y = -.6; plain.visible = pin.visible = on; for (const o of [mountains, dome, dust]) o.visible = !on; desert(); stars.visible = !on && colours.night > .25
    fog.near = on ? 1800 : 40; fog.far = on ? 7000 : 330; cam.near = on ? 5 : .1; cam.far = on ? 8000 : 700; ctl.maxDistance = on ? 2600 : 60; ctl.minDistance = on ? 60 : .6; ctl.maxPolarAngle = on ? .82 : Math.PI * .93; cam.updateProjectionMatrix(); setHour(hour)
  }
  /** The camera stays near this place. */
  const home = new T.Vector3()
  /** From high above there is only the sea where the city was, so the camera looks at the island instead. */
  const seen = (v: View): View => v.aerial && worn?.place ? worn.place.high : v
  function lookFrom(view: View) {
    const { at, look, fov, aerial: up = false, hide = [], pullBack, home: near = [0, 0, 0] } = seen(view); home.set(...near);     aerial(up); cam.userData.fov = fov; cam.position.set(...at); ctl.target.set(...look); size(); if (cam.aspect < 1 && pullBack) cam.position.sub(ctl.target).multiplyScalar(pullBack).add(ctl.target)
    for (const g of hiddenByView) hidden.delete(g); hiddenByView = hide.filter(g => !hidden.has(g)) /* what a hand has hidden stays so */; for (const g of hide) hidden.add(g); show()
  }
  let hiddenByView: string[] = []
  // ---- Quality ----
  const device = () => ({ ratio: devicePixelRatio || 1, samples: gl.capabilities.maxSamples, texture: gl.capabilities.maxTextureSize })
  let setting: QualityName = 'Auto', quality = qualityFor(setting, device()); const governor = createGovernor(quality.sharp); let dpr = quality.sharp
  function size() { const w = Math.max(1, view.clientWidth), h = Math.max(1, view.clientHeight); /* its own size, not its place on the screen: it can lie on its side */ gl.setPixelRatio(dpr); gl.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); bloom.setSize(w * dpr * quality.glow, h * dpr * quality.glow); cam.aspect = w / h; lens() }
  /** Changes how much work the picture may be, and gives back what the graphics card no longer needs. */
  function setQuality(name: QualityName) {
    const old = quality; setting = name; quality = qualityFor(name, device()); governor.reset(quality.sharp); dpr = quality.sharp; slow = frames = 0
    if (quality.samples !== old.samples) comp.reset(new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: quality.samples })) // frees the two it had
    if (quality.shadow !== old.shadow) { key.shadow.mapSize.set(quality.shadow, quality.shadow); key.shadow.dispose(); key.shadow.map = null; gl.shadowMap.needsUpdate = true }
    thin(); size()
  }
  function thin() { const k = quality.scenery; if (grass) grass.count = Math.round(1500 * k); dust.geometry.setDrawRange(0, Math.round(420 * k)); (stars.children[0] as T.Points).geometry.setDrawRange(0, Math.round(7000 * k)) }
  // On another screen the same setting can mean another sharpness
  { const listen = () => matchMedia(`(resolution:${devicePixelRatio}dppx)`).addEventListener('change', () => { setQuality(setting); listen() }, { once: true }); listen() }
  function lens() { const w = cam.aspect, h = 1, v = T.MathUtils.degToRad(cam.userData.fov || 50); cam.fov = w < h ? T.MathUtils.radToDeg(Math.min(1.62, 2 * Math.atan(Math.tan(v / 2) * Math.min(1.6, h / w)))) : cam.userData.fov || 50; cam.updateProjectionMatrix() }
  let drawn = false; new ResizeObserver(() => { size(); if (drawn) comp.render() }).observe(view)

  // ---- One frame ----
  const tc = new T.Color(), grey = new T.Vector3(), avg = [0, 0, 0], sun = () => key.intensity * Math.max(0, key.position.y - 1.5) / 45
  const limiter = createLimiter()
  function light(f: Frame) {
    const { dt, time, from: A, to: B, m: e } = f, night = colours.night, C = U.uC.value
    let tent: TentVideo
    if (f.received?.length === channels.size) { receive(px, channels, f.received, pixBuf, spill); tent = tentVideo(A, B, e, time, f.patterns.paint) } else {
      if (f.played) tent = f.played(px, pixBuf, spill); else { run(px, A, B, e, time, f.level, pixBuf, spill, f.patterns); tent = tentVideo(A, B, e, time, f.patterns.paint) }
      if (f.opening) { const { plan, t } = f.opening; applyOpening(px, plan, t, pixBuf, spill); tent.strength *= risen(plan.tent, t) }
      tent.strength *= limiter.apply(px, pixBuf, spill, f.now, f.flashes)
    }
    if (f.check) applyCheck(px, f.check, pixBuf, spill); if (there) applyCheck(px, { only: there }, pixBuf, spill); pixTex!.needsUpdate = true
    U.uGlow.value = 1 + 1.7 * night; skyU.drift.value += dt * .0016; for (let i = 0; i < 8; i++) C[i].fromArray(spill, i * 3).lerp(grey.setScalar((spill[i * 3] + spill[i * 3 + 1] + spill[i * 3 + 2]) / 3), .2).multiplyScalar(1.25 * (.22 + .78 * night))
    // the projection on the tent, and the soft light under it
    const pk = tent.strength * tentStrength(night) * f.projection; U.uProj.value = pk; U.uT.value += dt * f.pace * TENT.pace * tent.speed
    const cloth = hidden.has('Tent') ? 0 : 1 // no cloth, no light from it. The app does the same
    U.uUnder.value.setRGB(0, 0, 0); U.uP.value.forEach((c, i) => U.uUnder.value.add(tc.copy(c.fromArray(tent.colours, i * 3)).multiplyScalar(pk * TENT.under * cloth))); U.uUnder.value.add(tc.copy(key.color).multiplyScalar(sun() * .055))
    for (let i = 0; i < 3; i++) avg[i] = st.zones.reduce((a, z, k) => a + spill[k * 3 + i] * (z.ambient ?? 0), 0) * .03 * night * cloth; U.uUnder.value.add(tc.setRGB(avg[0], avg[1], avg[2]))
    { // the mirror balls throw the stage light back as moving spots
      const on = !st.balls.length || hidden.has(st.balls[0].group) ? 0 : 1.5 * night * night, u = balls.uniforms; U.uSpin.value = time * .012 % 100; U.uBallC.value.set(0, 0, 0); st.zones.forEach((z, i) => U.uBallC.value.addScaledVector(C[i], z.mirror ?? 0)); U.uBallC.value.multiplyScalar(on * .55)
      u.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity * .4); u.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity * .4); u.uKeyD.value.copy(key.position).sub(key.target.position).normalize(); u.uKeyC.value.copy(key.color).multiplyScalar(key.intensity)
    }
    U.uCan.value.fromArray(hidden.has('Candles') || gone.has('Candles') ? [0, 0, 0] : candleColour(night, time)) // as in the app
    { const z = st.zones.findIndex(z => z.dust) * 3, [r, g, b] = z < 0 ? [0, 0, 0] : [spill[z], spill[z + 1], spill[z + 2]]; dust.rotation.y = Math.sin(time * .02) * .3; dust.position.y = Math.sin(time * .1) * .15; dust.material.color.setRGB(.25 + r * .4 + key.color.r * .4, .2 + g * .3 + key.color.g * .3, .2 + b * .4 + key.color.b * .25); dust.material.opacity = .4 }
    const L = f.opening && !f.received ? { ...f.laser, on: f.laser.on && f.opening.t > f.opening.plan.laser[0], bright: f.laser.bright * risen(f.opening.plan.laser, f.opening.t) } : f.laser, laserOn = !!st.laser && !hidden.has(st.fixtures.find(f => f.kind === 'laser')!.group)
    F.uWT.value = time % 5000; F.uHz.value = high ? 0 : .0026 * f.haze * night * night; hazeOf.forEach((c, i) => F.uHc.value[i].copy(C[c.zone]).multiplyScalar(c.w))
    if (L.on && laserOn) { if (L.color === 'rainbow') tc.setHSL(time * .1 % 1, 1, .5); else tc.set(L.color); F.uHc.value[7].set(tc.r, tc.g, tc.b).multiplyScalar(1.1 * L.bright) } else F.uHc.value[7].set(0, 0, 0)
    beat = time * BEATS
    if (folk) { folk.group.visible = !high && !hidden.has('Crowd') && f.people > 0; if (folk.group.visible) { U.uShow.value = time % 3600; folk.people.update(calm ? 0 : dt, beat, hour, f.people * quality.crowd, cam.position, folk.shapes, folk.feet.geometry.attributes.spot) } }
    laserFx!.update(L, time, night, view.clientHeight, laserOn)
  }
  /** Draws the frame. raw: seconds since the last one, to keep an eye on the speed. */
  function draw(raw = 0) {
    if (cam.position.y < FLOOR) cam.position.y = FLOOR; if (!high) { const far = Math.hypot(cam.position.x, cam.position.z) > 120; if (far) plain ??= farGround(scene, ground()); if (plain) { plain.visible = far; plain.position.y = -.1 } } // the ground round the stage ends somewhere
    comp.render(); drawn = true
    if (raw > 0 && raw < .5) { slow += raw; if (++frames === 50) { govern(slow / 50); slow = frames = 0 } } else if (raw >= .5) slow = frames = 0 // the page was away
  }
  /** Lowers the sharpness when frames are slow, and raises it again when they have been fast for a while. Only Auto does. */
  function govern(avg: number) { pace = avg; if (setting !== 'Auto') return; const sharp = governor.step(avg); if (sharp !== dpr) { dpr = sharp; size() } }

  // ---- Small pictures of the views ----
  let small: { eye: T.PerspectiveCamera; full: T.WebGLRenderTarget; flat: T.WebGLRenderTarget } | undefined
  /** A small picture of a view in the light of this moment. The camera, the sizes and what is hidden stay as they are. Call it before light() and draw(), which set right what it changes for a moment. */
  function snapshot(view: View, w: number, h: number): Promise<ImageData> {
    const { at, look, fov, aerial: up = false, hide = [] } = seen(view)
    small ??= { eye: new T.PerspectiveCamera(), full: new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: Math.min(4, gl.capabilities.maxSamples) }), flat: new T.WebGLRenderTarget(w, h) }
    const { eye, full, flat } = small, was = high, here = cam.position.clone(), folkShown = folk?.group.visible, haze = F.uHz.value, ringShown = target.visible, shadows = gl.shadowMap.needsUpdate, points: T.PointsMaterial[] = [], tiny = h / gl.domElement.height, { maxDistance, minDistance, maxPolarAngle } = ctl
    aerial(up); target.visible = false; if (up) { F.uHz.value = 0; if (folk) folk.group.visible = false } root!.children.forEach(o => { const g = o.userData.group; o.visible = !(gone.has(g) || hide.includes(g) || (hidden.has(g) && !hiddenByView.includes(g))) })
    eye.fov = fov; eye.aspect = w / h; eye.near = up ? 5 : .1; eye.far = up ? 8000 : 700; eye.position.set(...at); eye.lookAt(...look); eye.updateProjectionMatrix(); eye.updateMatrixWorld()
    scene.traverse(o => { if ((o as T.Points).isPoints) points.push((o as T.Points).material as T.PointsMaterial) }); for (const m of points) m.size *= tiny // stars and dust are measured in pixels of the large picture
    try { gl.shadowMap.needsUpdate = false; gl.setRenderTarget(full); gl.render(scene, eye); output.renderToScreen = false; output.render(gl, flat, full, 0, false) }
    finally {
      for (const m of points) m.size /= tiny; gl.setRenderTarget(null); output.renderToScreen = true; aerial(was); Object.assign(ctl, { maxDistance, minDistance, maxPolarAngle }); cam.position.copy(here); F.uHz.value = haze; target.visible = ringShown; if (folk) folk.group.visible = folkShown!
      root!.children.forEach(o => { o.visible = !hidden.has(o.userData.group) && !gone.has(o.userData.group) }); gl.shadowMap.needsUpdate ||= shadows
    }
    const bytes = new Uint8Array(w * h * 4); return gl.readRenderTargetPixelsAsync(flat, 0, 0, w, h, bytes).then(() => { const out = new ImageData(w, h); for (let y = 0; y < h; y++) out.data.set(bytes.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255; return out }) // the graphics card counts rows from below
  }
  /** Gives back what the small pictures needed. */
  function snapshotsDone() { small?.full.dispose(); small?.flat.dispose(); small = undefined }
  let slow = 0, frames = 0, pace = 0, beat = 0

  return {
    gl, scene, cam, ctl, hidden, gone, key, hemi, spill, ground, wear, people: folk?.people, moved: materials.moved,
    /** The time that people dance to, in beats. It stands still while the demo is paused. */
    get beat() { return beat },
    rebuild, open, compile, show, setHour, lookFrom, lens, light, draw, size, govern, setQuality, snapshot, snapshotsDone, mark,
    /** Hides a part of the stage by hand, which has the last word over a view, or shows it again. */
    hide(part: string, on: boolean) { hiddenByView = hiddenByView.filter(g => g !== part); if (on) hidden.add(part); else hidden.delete(part); show() },
    /** Shows again what the view had hidden. */
    reveal() { for (const g of hiddenByView) hidden.delete(g); hiddenByView = []; show() },
    render: () => comp.render(),
    /** How flags get their light: shares of the strip above them, evenly from behind, from below, and as ink under black light. */
    cloth: U.uCloth.value,
    /** The share of the light that the flash limiter takes away right now. */
    get lost() { return limiter.lost },
    /** Light of every zone as it reaches the stage. */
    zoneLight: U.uC.value,
    /** What burns in the sky, for the sea of a theme that mirrors it, at most four: the way to its middle and half its height one metre away, how many half heights it reaches to the side, and how bright it is. */
    burnAbove(all: { at: number[]; wide: number; burns: number }[]) { sea.burns.value.forEach((v, i) => { v.set(all[i]?.wide ?? 1, all[i]?.burns ?? 0); if (all[i]) sea.fires.value[i].fromArray(all[i].at) }) },
    setClouds(v: number) { skyU.clouds.value = v },
    get stage() { return st }, get pixels() { return px }, get room() { return pixBuf.length / 4 },
    home, get hour() { return hour }, get night() { return colours.night }, get high() { return high }, get sharpness() { return dpr }, get setting() { return setting }, get quality() { return quality },
    /** Seconds that a frame took lately, or 0 when it is not known yet. */
    get pace() { return pace },
    /** Bytes in one frame of received light data. */
    get frameSize() { return channels.size },
  }
}
