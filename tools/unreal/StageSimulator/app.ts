// Writes what the app has to know about the stage and the sky, once, when it is built: node tools/unreal/StageSimulator/app.ts   (app.sh does it)
// STAGE_TUNING chooses other lights, as for run.sh live.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { aboutLight, addressText, channelsOf, channelText, outline, partGroups, RISE, usesByChannel } from '@stage/core'
import type { Fixture, Stage } from '@stage/core'
import { channelMap, lightPoints, pixelMap } from '@stage/lights'
import { lightList } from '../../bridge/light-list.ts'
import type { ListedLight } from '../../bridge/light-list.ts'
import event from '../../../events/afrikaburn-2027/event.ts'
import { animalsData } from './animals.ts'
import { crowdData } from './crowd.ts'
import { fireData, shapesPicture } from './fire.ts'
import { ICONS } from '../../../packages/viewer/src/icons.ts'
import { flightData } from './flight.ts'
import { openingData } from './opening.ts'
import { planText } from './plan.ts'
import type { PackedLight } from './demos.ts'
import { textilesData, growthData, NO_STREETS, plainData } from './plain.ts'
import { png } from './png.ts'
import { laserData } from './laser.ts'
import { looksData, picture } from './looks.ts'
import { DUNE } from '../../../events/afrikaburn-2027/stages/why-not/letters.ts'
import { themes } from '../../../events/afrikaburn-2027/stages/why-not/themes.ts'
import { skyData, skyPictures } from './sky.ts'
import { tentCloth, tentData } from './tent.ts'
import { wormsData } from './worms.ts'
import { mirrorCode, sparkleData, ZONES } from './sparkle.ts'
import { appVersion } from './version.ts'
import { HOME, levelName, PLACES } from './places.ts'
import type { AppPlace, Where } from './places.ts'
import { places } from '../../../events/afrikaburn-2027/extras/places.ts'
import { NOTES, RINGS } from '../../../events/prayer-grove/stages/prayer-tree/drum-sound.ts'
import type { Pad } from '../../../events/prayer-grove/stages/prayer-tree/drums.ts'

const here = import.meta.dirname, PIXELS_PER_UNIVERSE = 170 // 510 channels; a pixel is never split across universes

/** Channels that lie next to each other in a universe and in a frame: [universe, first channel there from 0, how many, first channel in the frame]. A frame has every light's channels in light-list order, as from tools/bridge. */
export function runsOf(fixtures: ListedLight[]) {
  const runs: [number, number, number, number][] = []; let out = 0
  for (const f of fixtures) for (let i = 0; i < (f.pixels?.length ?? 1); i++) {
    const slot = (f.address - 1) / 3 + i, size = f.pixels ? 3 : f.channels
    const [universe, at] = f.pixels ? [f.universe + Math.floor(slot / PIXELS_PER_UNIVERSE), slot % PIXELS_PER_UNIVERSE * 3] : [f.universe, f.address - 1]
    const last = runs.at(-1)
    if (last && last[0] === universe && last[1] + last[2] === at) last[2] += size; else runs.push([universe, at, size, out])
    out += size
  }
  return { runs, size: out }
}

/** Every light as the panel Fixtures shows it, in light-list order, see Source/StageSimulator/Fixtures.h. along: the corners of its line. */
export function fixturesData(fixtures: Fixture[]) {
  let out = 0
  return fixtures.map(f => {
    const its = { id: f.id, name: f.label, group: f.group, strip: f.run ?? '', about: aboutLight(f), channels: channelText(f), address: addressText(f), uses: usesByChannel(f), laser: f.kind === 'laser', out, pixels: f.px, at: channelsOf(f).map(c => [c.universe, c.from, c.to]), along: outline(f).map(p => p.toArray().map(v => +v.toFixed(3))) }
    out += f.channels; return its
  })
}

/** The parts of the stage that can be hidden, in the groups and the order of the page, with the names of their meshes in the level, see ../page.ts. */
export function partsData(stage: Stage) {
  return partGroups(stage).flatMap(({ name: group, parts }) => parts.map(name => ({ name, group, meshes: [...new Set([...stage.meshes.filter(m => m.group === name).map(m => m.name), ...(name === 'Floor' ? ['ground'] : []), 'leds_' + name.replace(/\W+/g, '_').toLowerCase()])] })))
}

/** The drums that somebody can play, if the stage has any: where they are, how large, in which colour and with which note. */
const padsData = (stage: Stage) => ((stage.plan as { pads?: Pad[] } | undefined)?.pads ?? []).map(({ centre, r, color }, i) => ({ at: centre.toArray(), r, colour: color, note: NOTES[i], rings: RINGS }))

const sceneFile = (where: Where) => path.join(here, 'StageBuilder', where === HOME ? 'Scene' : `Places/${where.event}`, 'scene.json')

export async function appData(tuning = process.env.STAGE_TUNING ?? '', where: Where = HOME) {
  const { built, patch } = await lightList(where.event, where.stage), fixtures = patch.fixtures as (ListedLight & { kind: string })[]
  const { live, exposure, candelaPerUnit } = JSON.parse(fs.readFileSync(sceneFile(where), 'utf8'))
  const list = path.join(here, '../../../events', where.event, 'stages', where.stage, 'exports/pixel-positions.json')
  const python = spawnSync(process.env.PYTHON || 'python3', ['-B', path.join(here, 'Scripts/lights.py'), list, tuning], { encoding: 'utf8', maxBuffer: 1 << 26 })
  if (python.status !== 0) throw new Error(`lights.py: ${python.stderr || python.error}`)
  const { runs, size } = runsOf(fixtures), { settings, lights, plan } = JSON.parse(python.stdout)
  if (Buffer.from(plan, 'base64').length !== size) throw new Error('exports/pixel-positions.json is not up to date. Run pnpm export.')
  // Where the LEDs are in the small picture that the shining surfaces look at
  const dots: [number, number, number, number][] = []; let out = 0
  for (const f of fixtures) {
    const place = live.places[f.id], count = f.kind === 'machine' ? 0 : f.pixels?.length ?? 1
    if (!place || place[2] !== count) throw new Error(`${f.id} is not as in ${path.relative(here, sceneFile(where))}. Run prepare.ts again.`)
    if (count && f.kind !== 'laser') dots.push([out, place[0], place[1], count])
    out += f.channels
  }
  const all = built.def.views ?? {}, keys = built.def.viewKeys ?? Object.keys(all).slice(0, 9)
  /** high: far above the whole city. home: the camera stays near this place. hide: parts of the stage. */
  const viewOf = (name: string) => {
    const v = all[name]; if (!v) throw new Error(`The stage has no view "${name}".`)
    return { name, at: v.at, look: v.look, fov: v.fov, hour: v.hour ?? -1, high: !!v.aerial, home: v.home ?? [0, 0, 0], hide: v.hide ?? [] }
  }
  const views = keys.map(viewOf), moreViews = Object.keys(all).filter(name => !keys.includes(name)).map(viewOf)
  return { settings, size, runs, fixtures: fixturesData(built.fixtures), parts: partsData(built), picture: live.picture as [number, number], dots, lights, plan, views, moreViews, pads: padsData(built), digits: !!built.def.viewKeys, marker: built.def.marker ?? built.def.title, exposure, candelaPerUnit }
}

/** What the light programs want to know about every pixel, one entry for each light. */
export async function demoLights(where: Where = HOME) {
  const { built } = await lightList(where.event, where.stage), px = pixelMap(built), { at, size } = channelMap(built, px), round = (v: unknown) => typeof v === 'number' ? Math.abs(v) < .01 ? +v.toPrecision(4) : +v.toFixed(5) : v
  lightPoints(px, built) // gives every pixel its share of the light, for the flash limiter
  const lights = built.fixtures.map((f, n): PackedLight => {
    const mine = px.filter(p => p.f === n), first = mine[0], same: PackedLight['same'] = {}, differ: PackedLight['differ'] = {}
    for (const k of Object.keys(first) as (keyof typeof first)[]) if (mine.every(p => JSON.stringify(p[k]) === JSON.stringify(first[k]))) same[k] = round(first[k]); else differ[k] = mine.map(p => Array.isArray(p[k]) ? p[k].map(round) : round(p[k])) as number[]
    return { count: mine.length, same, differ, at: mine.map(p => at[p.id]) }
  })
  return { lights, size }
}

/** One script with the light programs and all they need. It leaves an object called demos behind, which has begun already. Windows' own JavaScript engine knows the language of 2017 and no more. */
export async function demoScript(windows = process.platform === 'win32', where: Where = HOME) {
  const packed = await build({ configFile: false, logLevel: 'error', resolve: { alias: where === HOME ? [] : [{ find: /^.*\/why-not\/show\.ts$/, replacement: path.join(here, '../../../events', where.event, 'stages', where.stage, 'show.ts') }] }, build: { write: false, target: windows ? 'es2017' : 'safari17', lib: { entry: path.join(here, 'demos.ts'), formats: ['iife'], name: 'demos' } } })
  const [out] = [packed].flat() as { output: { type: string; code: string }[] }[], { lights } = await demoLights(where)
  return `${out.output.find(o => o.type === 'chunk')!.code}\ndemos.begin(${JSON.stringify(lights)});\n`
}

/** The icons of the page, and the words on the buttons under Fun, as files. White, because the app gives them their colour. */
export function iconFiles(): Record<string, string> {
  const viewer = path.join(here, '../../../packages/viewer/src')
  const drawn: [string, string, number][] = [...Object.entries(ICONS).map(([name, its]): [string, string, number] => [name, its, 24]), ...[{ name: 'Dune', letters: DUNE }, ...places, ...themes].flatMap(({ name, letters }): [string, string, number][] => letters ? [[picture(name), letters.svg.replaceAll('currentColor', '#ffffff'), letters.wide]] : [])]
  return { ...Object.fromEntries(drawn.map(([name, its, wide]) => [`${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="24" viewBox="0 0 ${wide} 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${its}</svg>\n`])), 'icons-license.txt': fs.readFileSync(path.join(viewer, 'icons-license.txt'), 'utf8') }
}

/** What the app reads from Content/Data when it starts, by the name of the file. */
export async function dataFiles() {
  const stage = await appData(), plain = await plainData(), textiles = await textilesData(), { string, flame, ...sparkle } = await sparkleData()
  return { files: { stage, sky: { ...await skyData(), candelaPerUnit: stage.candelaPerUnit }, plain: { ...plain.grass, lamps: plain.lamps }, growth: growthData(), textiles: textiles.list, sparkle, laser: await laserData(), looks: await looksData(), tent: tentData(), flight: await flightData(), opening: openingData(), crowd: await crowdData(), animals: await animalsData(), worms: await wormsData(), fire: fireData() }, plain, textiles: textiles.pictures, string, flame }
}

/** The same for another stage under Fun, in a folder of its own. What it has no file for, such as fire, is not there. trees: what stands round it many times, by the name of its mesh. */
export async function placeFiles(place: AppPlace) {
  const stage = await appData('', place), { string: _, flame: _too, ...sparkle } = await sparkleData(place), { many, exposure } = JSON.parse(fs.readFileSync(sceneFile(place), 'utf8')) as { many: object[]; exposure: number }, { grass, lamps } = await plainData(place)
  return { stage, sky: { ...await skyData(place), candelaPerUnit: stage.candelaPerUnit }, plain: { ...grass, lamps }, trees: { many }, sparkle, looks: await looksData(place), flight: await flightData(place), crowd: await crowdData(place), exposure }
}
/** The colour of its ground, as the model has it: Scripts/level.py tints the sand with it. */
export function floorOf(place: AppPlace): number[] {
  const model = fs.readFileSync(sceneFile(place).replace('scene.json', 'stage.glb')), { materials } = JSON.parse(model.toString('utf8', 20, 20 + model.readUInt32LE(12))) as { materials: { name?: string; pbrMetallicRoughness?: { baseColorFactor?: number[] } }[] }
  const ground = materials.find(m => m.name === 'ground'); if (!ground) throw new Error(`The model of ${place.name} has no ground. Run prepare.ts again.`)
  return (ground.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1]).slice(0, 3)
}
/** The list of them, for the buttons under Fun. */
export const placeList = () => PLACES.map(({ id, name, about, level, drums }) => ({ id, name, about, level, folder: levelName(id), drums, picture: picture(name), wide: places.find(p => p.id === id)!.letters?.wide ?? 0 }))

if (import.meta.main) {
  const { files, plain, textiles, string, flame } = await dataFiles(), data = files.stage, folder = path.join(here, 'Content/Data'), paints = path.join(here, 'Saved/Sky')
  fs.mkdirSync(folder, { recursive: true }); for (const [name, its] of Object.entries(files)) fs.writeFileSync(path.join(folder, name + '.json'), JSON.stringify(its))
  fs.mkdirSync(paints, { recursive: true }); fs.writeFileSync(path.join(paints, 'plain.json'), JSON.stringify({ ...plain.streets, grass: plain.grass.colour, rise: RISE })) // Scripts/ground.py makes textures and materials of all this
  fs.writeFileSync(path.join(paints, 'textiles.json'), JSON.stringify(Object.keys(textiles)))
  fs.writeFileSync(path.join(paints, 'sparkle.json'), JSON.stringify({ zones: ZONES, mirrors: mirrorCode(), string, flame }))
  fs.writeFileSync(path.join(paints, 'tent.json'), JSON.stringify(tentCloth()))
  for (const [name, p] of Object.entries({ ...skyPictures(), ...plain.pictures, ...NO_STREETS, ...textiles, Symbols: shapesPicture() })) fs.writeFileSync(path.join(paints, name + '.png'), png(p.wide, p.high, p.channels, p.pixels))
  fs.copyFileSync(path.join(here, '../../../events/afrikaburn-2027/poster-app.jpg'), path.join(folder, 'start.jpg')) // fills the window while the engine loads
  fs.writeFileSync(path.join(folder, 'places.json'), JSON.stringify({ places: placeList() }))
  fs.writeFileSync(path.join(paints, 'places.json'), JSON.stringify(PLACES.map(place => ({ id: place.id, folder: levelName(place.id), floor: floorOf(place) }))))
  for (const place of PLACES) {
    const { exposure: _, ...its } = await placeFiles(place), into = path.join(folder, levelName(place.id)); fs.mkdirSync(into, { recursive: true })
    for (const [name, one] of Object.entries(its)) fs.writeFileSync(path.join(into, name + '.json'), JSON.stringify(one))
    fs.writeFileSync(path.join(into, 'demos.js'), await demoScript(undefined, place))
    console.log(`${place.name}: ${its.stage.lights.length} lights, ${its.stage.views.length + its.stage.moreViews.length} views`)
  }
  const script = await demoScript(); fs.writeFileSync(path.join(folder, 'demos.js'), script)
  for (const font of fs.readdirSync(path.join(here, 'Fonts'))) fs.copyFileSync(path.join(here, 'Fonts', font), path.join(folder, font)) // their license goes with them
  const icons = path.join(folder, 'Icons'); fs.mkdirSync(icons, { recursive: true }); for (const [name, picture] of Object.entries(iconFiles())) fs.writeFileSync(path.join(icons, name), picture)
  fs.writeFileSync(path.join(folder, 'version.txt'), appVersion())
  const whyNot = (await lightList(event.id, 'why-not')).built; fs.writeFileSync(path.join(folder, 'plan.txt'), planText(event.title, whyNot)); fs.writeFileSync(path.join(folder, 'wiring.txt'), planText(event.title, whyNot, whyNot.def.wiring))
  console.log(`${data.lights.length} lights, ${data.runs.length} runs of channels, ${data.views.length + data.moreViews.length} views, ${(script.length / 1e6).toFixed(1)} MB of light programs. ${data.settings}`)
}
