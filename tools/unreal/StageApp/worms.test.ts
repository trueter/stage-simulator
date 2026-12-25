import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { BLAST_GLSL, HIDE_GLSL, LIGHT_GLSL, N, PUFF_GLSL, WORM_GLSL } from '../../../events/afrikaburn-2027/extras/worms.ts';
import { clang, numbers, program } from './Tests/processor.ts';
import { theWorms, wormsData } from './worms.ts';

const CELLS = N + 6; // WormCells in Worms.h
type Page = Awaited<ReturnType<typeof theWorms>>;
const herd = (w: Page) => [w.near, ...w.far], CROWD = new T.Vector3(3, 0, 24);

/** The page's worms so many seconds after "Play Dune". */
function to(worms: Page, seconds: number) {
  worms.at(seconds); worms.update(0, { key: new T.DirectionalLight(), hemi: new T.HemisphereLight(), led: new T.Vector3(), fog: new T.Fog(0, 1, 2), high: 800, crowd: CROWD, night: 1 });
}
/** What Worms.h writes into its cells, from the numbers that the page gives its shaders. */
const cellsOf = (m: Page['near']) => [...m.u.sp.value.flatMap(p => [p.x, p.y, p.z, 0]), ...m.u.side.value.toArray(), m.u.len.value, m.R, m.u.open.value, m.u.tail.value, +m.body.visible,
  ...m.du.at.value.flatMap(v => v.toArray()), m.du.t.value, m.hu.age.value, m.hu.G.value, +m.blast.visible, ...m.hu.at.value.toArray()];
const moments = Array.from({ length: 700 }, (_, i) => i * .1137 + .01);

test('the sandworms of the app move like those of the stage page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const worms = await theWorms(), d = await wormsData(), { write, run } = program(t, 'worms'); worms.set(true); write('plan', Buffer.from(new Float64Array([d.edge, ...d.crowd, ...d.far]).buffer)); assert.deepEqual(d.crowd, [CROWD.x, CROWD.z]); assert.match(readFileSync(new URL('Scripts/ground.py', import.meta.url), 'utf8'), new RegExp(`PEOPLE, WORMS = \\d+, ${worms.far.length + 1} `));
  const here = (s: number) => [Math.sin(s) * 20, 2, 10 + Math.cos(s) * 20] as const, out = numbers(run([], moments.map(s => [s, ...here(s)].join(' ')).join('\n'))); let at = 0, off = 0, shakes = 0, seen = 0, heaps = 0;
  const same = (ours: number, page: number, what: string, most = 1e-3) => { const by = Math.abs(ours - page); off = Math.max(off, by); assert.ok(by < most, `${what}: ${ours} instead of ${page}`); };
  for (const s of moments) {
    to(worms, s); const shake = worms.shake(new T.Vector3(...here(s))); same(out[at++], shake, `trembling at ${s}`); if (shake > .01) shakes++;
    herd(worms).forEach((m, w) => {
      const page = cellsOf(m), about = `second ${s}, worm ${w}`, ours = out.subarray(at, at += CELLS * 4); assert.equal(page.length, ours.length); assert.equal(ours[N * 4 + 7], +m.body.visible, about); assert.equal(ours[N * 4 + 19], +m.blast.visible, about); if (m.body.visible) seen++;
      page.forEach((v, i) => { const cell = i >> 2; if (cell < N + 2 ? m.body.visible && !(cell < N && i % 4 === 3) : cell < N + 4 ? page[cell * 4 + 3] > 0 : m.blast.visible || cell === N + 4 && i % 2 === 0) same(ours[i], v, `${about}, number ${i}`); });
      for (const heap of m.mounds) { const [shown, x, z, wide, high, deep, turn] = out.subarray(at, at += 7), { position: p, scale, rotation } = heap; assert.equal(shown, +heap.visible, about); if (!shown) continue; heaps++; [[x, p.x], [z, p.z], [wide, scale.x], [high, scale.y], [deep, scale.z], [turn, rotation.y]].forEach(([a, b]) => same(a, b, `${about}, heap`)); }
    });
  }
  assert.equal(at, out.length); assert.ok(seen > 2000 && heaps > 2000 && shakes > 100, `${seen} worms, ${heaps} heaps, ${shakes} times trembling`); t.diagnostic(`${seen} worms and ${heaps} heaps, at most ${off.toExponential(1)} apart`);
});

test('the shader of the app draws the sandworms and their sand like that of the page', { skip: !clang && 'needs clang++', timeout: 60_000 }, async t => {
  const words = (code: string) => code.replace(/\b(?:inout|out) (vec[34]|float) (\w+)/g, '$1& $2').replace(/\bvec([34])(?=[ &])/g, 'float$1').replace(/(?<![\w.])(\d+e-\d+|\d*\.\d+|\d+\.)(?![\w.])/g, '$1f');
  const worms = await theWorms(), { write, run } = program(t, 'worm', { 'page.inc': `${[WORM_GLSL, HIDE_GLSL, LIGHT_GLSL].map(words).join('\n')}\nnamespace Puff { static float4 at[2];\n${words(PUFF_GLSL)}\n}\nnamespace Blast { static float4 at;\n${words(BLAST_GLSL)}\n}` });
  worms.set(true); write('table', Buffer.from(new Float32Array([5.7, 8.1, 13, 19.6, 21.9, 23.4].flatMap(s => { to(worms, s); return herd(worms).flatMap(cellsOf); })).buffer));
  write('corners', Buffer.from((worms.near.body.geometry.attributes.q.array as Float32Array).buffer)); write('seeds', Buffer.from(new Float32Array([worms.near.puff, worms.near.blast].flatMap(p => [...p.geometry.attributes.seed.array])).buffer));
  const out = run([]).toString().split(' ').map(Number), [place, way, about, paint, sand, dense, wide, light, corners] = out; assert.equal(out.length, 9); assert.ok(corners > 50_000, `${corners}`);
  for (const [v, most] of [[place, 1e-3], [way, 1e-3], [about, 1e-3], [paint, 1e-3], [sand, 1e-3], [dense, 1e-4], [wide, 1e-4], [light, 1e-4]]) assert.ok(v < most, out.join(' ')); t.diagnostic(`at most ${place} metres apart`);
});
