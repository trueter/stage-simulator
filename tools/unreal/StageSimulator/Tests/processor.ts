// Runs the shaders of the app on the processor and compares what they draw with pictures of the stage page. For the tests.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import type { crowdData } from '../crowd.ts'
import type { readPng } from '../png.ts'
import { ACROSS, HIGH, smaller, toByte, WIDE } from './sky-pictures.ts'

export const clang = spawnSync('clang++', ['--version']).status === 0

/** Builds one of the programs in this folder. made: files that it includes and that are not in the repo. */
export function program(t: { after(f: () => void): void }, name: string, made: Record<string, string> = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), `stage-${name}-`)), file = path.join(folder, name); t.after(() => fs.rmSync(folder, { recursive: true }))
  for (const [part, text] of Object.entries(made)) fs.writeFileSync(path.join(folder, part), text)
  // Without fp-contract=off a Mac rounds a product and a sum in one step, which the page does not, and after a while people walk elsewhere
  const built = spawnSync('clang++', ['-std=c++20', '-ffp-contract=off', '-O2', '-Wall', '-Wextra', '-Werror', '-I', folder, path.join(import.meta.dirname, `${name}.cpp`), '-o', file], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr)
  return {
    write: (part: string, data: Uint8Array) => fs.writeFileSync(path.join(folder, part), data),
    run(words: (string | number)[], input = '') { const { status, stdout, stderr } = spawnSync(file, [folder, ...words.map(String)], { input, maxBuffer: 1 << 28 }); assert.equal(status, 0, stderr.toString()); return stdout },
  }
}
export const numbers = (b: Buffer) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)

/** Compares what a program has drawn with a sheet of pictures from the page. */
export function compare(pictures: { name: string; white: number }[], light: Float32Array, finer: number, page: ReturnType<typeof readPng>, most: number) {
  assert.equal(light.length, pictures.length * WIDE * HIGH * finer ** 2 * 3)
  return pictures.map((p, n) => {
    const size = light.length / pictures.length, ours = smaller(light.subarray(n * size, (n + 1) * size), finer); let off = 0, sum = 0; for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) for (let c = 0; c < 3; c++) { const theirs = page.pixels[(((n / ACROSS | 0) * HIGH + y) * page.wide + n % ACROSS * WIDE + x) * 3 + c]; off += Math.abs(toByte(ours[(y * WIDE + x) * 3 + c], p.white) - theirs); sum += theirs }
    assert.ok(sum > WIDE * HIGH * 3 * 3, `${p.name}: the page's picture is black`); assert.ok(off / sum < most, `${p.name}: ${(off / sum * 100).toFixed(1)}% off`); return `${p.name} ${(off / sum * 100).toFixed(1)}%`
  }).join(', ')
}

/** What Tests/crowd.cpp reads as "plan", from crowdData(). isle and podiums: where the people live and who dances when a frame says so. */
export function crowdPlan(d: Awaited<ReturnType<typeof crowdData>>, isle: number[] = [], podiums: number[] = [], stands: number[] = []) {
  return Buffer.from(new Float64Array([...d.focus, d.most, d.seed, ...[d.busy, d.spots, d.skins, d.hairs, d.tops, d.trousers, d.coats, d.leds, d.stars, d.starsWear, d.show, isle, podiums, stands].flatMap(v => [v.length, ...v])]).buffer)
}
