import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { plainData } from './plain.ts'
import { readPng } from './png.ts'
import { CELLS, HOUR, skyData, skyPictures, starCells } from './sky.ts'
import { clang, compare, numbers, program } from './Tests/processor.ts'
import { FILE, FINER, GROUND, GROUND_FILE, GROUND_FINER, groundShaders, HIGH, PICTURES, SAND, shaders, WIDE } from './Tests/sky-pictures.ts'

const here = import.meta.dirname

test('the app reads the minutes of the day in the order in which sky.ts writes them', () => {
  const source = fs.readFileSync(path.join(here, 'Source/StageLight/SkyHours.h'), 'utf8').replaceAll('\r', ''), [, body] = source.match(/struct Hour\n\{([\s\S]*?)\n\};/)!
  const fields = [...body.matchAll(/^\t(Three|float) ([^;]+);/gm)].flatMap(([, kind, names]) => names.split(', ').map(n => [n, kind === 'Three' ? 3 : 1]))
  assert.deepEqual(fields, Object.entries(HOUR))
})

test('every star is listed wherever it can be seen', () => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, unit = (v: number[]) => { const l = Math.hypot(...v); return v.map(x => x / l) }
  const stars = Array.from({ length: 3000 }, () => unit([r() - .5, r() - .5, r() - .5])), list = starCells(stars), cell = (d: number[]) => { // as SkyFold in Shaders/Sky.ush
    const l = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]), [x, y] = [d[0] / l, d[1] / l], up = d[2] >= 0, sign = (v: number) => v < 0 ? -1 : 1, at = (v: number) => Math.min(CELLS - 1, Math.floor((v * .5 + .5) * CELLS))
    return at(up ? y : (1 - Math.abs(x)) * sign(y)) * CELLS + at(up ? x : (1 - Math.abs(y)) * sign(x))
  }
  for (let i = 0; i < 100_000; i++) { const n = Math.floor(r() * stars.length), near = unit(stars[n].map(v => v + (r() - .5) * .009)), c = cell(near); if (Math.hypot(...near.map((v, k) => v - stars[n][k])) < .0079) assert.ok(list.slice(list[c], list[c + 1]).includes(n), `star ${n} is missing in cell ${c}`) }
})

test('the sky of the app looks like the one of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const page = readPng(fs.readFileSync(FILE)); assert.equal(page.note, shaders(), 'The sky of the stage page has changed. Change Shaders/Sky.ush too, and then run Tests/sky-pictures.ts')
  const { write, run } = program(t, 'sky'), sky = await skyData(), { Noise, Galaxy } = skyPictures()
  for (const k of ['stars', 'starCells'] as const) write(k, Buffer.from(sky[k], 'base64')); write('noise', Noise.pixels); write('galaxy', Galaxy.pixels)
  const under = (theme?: string) => { // the festival or a theme
    const its = theme ? sky.places.find(p => p.theme === theme)! : sky; for (const k of ['hours', 'ranges', 'outline'] as const) write(k, Buffer.from(its[k], 'base64')); write('more', Buffer.from(new Float32Array([...sky.galaxy, ...sky.compass, its.highest, sky.cells, its.green, its.snow]).buffer))
    return run(PICTURES.flatMap(p => p.theme === theme ? [p.hour, p.clouds, p.eye, ...p.ahead, p.fov, WIDE * FINER, HIGH * FINER] : []))
  }
  t.diagnostic(compare(PICTURES, numbers(Buffer.concat([...new Set(PICTURES.map(p => p.theme))].map(under))), FINER, page, .05))
})

test('the plain of the app and its streets look like those of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const page = readPng(fs.readFileSync(GROUND_FILE)); assert.equal(page.note, groundShaders(), 'The plain of the stage page has changed. Change Shaders/Ground.ush too, and then run Tests/sky-pictures.ts')
  const { write, run } = program(t, 'ground'), { pictures, streets } = await plainData()
  write('noise', skyPictures().Noise.pixels); write('near', pictures.StreetsNear.pixels); write('far', pictures.StreetsWide.pixels)
  t.diagnostic(compare(GROUND, numbers(run([...streets.middle, streets.near, streets.wide, ...SAND, ...GROUND.flatMap(p => [...p.at, ...p.look, p.fov, WIDE * GROUND_FINER, HIGH * GROUND_FINER])])), GROUND_FINER, page, .05))
})

test('every blade of grass stands where the stage page puts it', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const { grass: { at, facing, shade, tufts } } = await plainData(), { run } = program(t, 'grass'), lines = run([], [at, facing, shade, tufts].map(l => l.join(' ')).join('\n')).toString().trim().split('\n').map(l => l.split(' ').map(Number))
  assert.equal(lines.length, shade.length * tufts.length / 5)
  const m = new T.Matrix4(), straight = new T.Matrix3(), v = new T.Vector3()
  for (let k = 0, n = 0; k < tufts.length; k += 5) {
    const [x, z, turn, wide, high] = tufts.slice(k, k + 5); m.makeRotationY(turn).scale(v.set(wide, high, wide)).setPosition(x, 0, z); straight.getNormalMatrix(m) // as in scenery.ts
    for (let i = 0; i < shade.length; i++, n++) {
      const p = v.fromArray(at, i * 3).applyMatrix4(m).toArray(), f = v.fromArray(facing, i * 3).applyMatrix3(straight).normalize().toArray(), want = [p[0] * 100, p[2] * 100, p[1] * 100, f[0], f[2], f[1], shade[i]]
      for (let c = 0; c < 7; c++) assert.ok(Math.abs(lines[n][c] - want[c]) < (c < 3 ? .1 : 1e-3), `corner ${n}: ${lines[n]} instead of ${want}`)
    }
  }
})
