import vm from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { channelMap, pixelMap, TENT, tentStrength, tentVideo } from '@stage/lights';
import { lightList } from '../../bridge/light-list.ts';
import { show } from '../../../events/afrikaburn-2027/stages/why-not/show.ts';
import { demoScript } from './app.ts';
import { tentCloth } from './tent.ts';
import { clang, numbers, program } from './Tests/processor.ts';

/** Takes away what JavaScript has learnt since 2017, because the engine of Windows does not know it. */
const OLD = `for (const [its, names] of [[Array.prototype, 'flat flatMap at findLast findLastIndex toSorted toReversed toSpliced with'], [Object, 'fromEntries hasOwn groupBy'], [String.prototype, 'at matchAll replaceAll trimStart trimEnd'], [Object.getPrototypeOf(Uint8Array.prototype), 'at findLast findLastIndex toSorted toReversed with'], [Promise, 'allSettled any withResolvers']]) for (const name of names.split(' ')) delete its[name];`;

test('the light demos of the app bring the video of the stage page along', async () => {
  const { built } = await lightList('afrikaburn-2027', 'why-not'), { size } = channelMap(built, pixelMap(built)), frame = new Uint8Array(size + 44), demos = vm.runInNewContext(`${OLD}${await demoScript(true)};demos`), programs = show.programs.filter(p => p.name !== 'Pixel test' && p.name !== 'Lights off'); let bright = 0;
  programs.forEach((p, i) => {
    const t = 10 + i * 20; demos.draw(i + 1, t, frame); demos.draw(i + 1, t + 5, frame); const got = new Float32Array(frame.slice(size).buffer), want = tentVideo(p, p, 1, t + 5); // the second frame shows it alone
    assert.equal(got.length, want.colours.length + 2); [...want.colours, want.strength, want.speed].forEach((v, k) => assert.ok(Math.abs(got[k] - v) < 1e-6, `${p.name}, number ${k}: ${got[k]} instead of ${v}`)); assert.equal(want.strength, p.proj); if (p.proj) bright++;
    if (!p.tentAt) p.tent.forEach((c, k) => new T.Color(c).toArray().forEach((v, j) => assert.ok(Math.abs(v - want.colours[k * 3 + j]) < 1e-6)));
  });
  assert.ok(bright > 5); assert.equal(tentStrength(0), 0); assert.equal(tentStrength(TENT.dusk), 0); assert.ok(Math.abs(tentStrength(1) - TENT.most) < 1e-9);
});

test('the video of the page works as code for Unreal', { skip: !clang && 'needs clang++', timeout: 60_000 }, t => {
  const { video } = tentCloth(), { write, run } = program(t, 'tent', { 'video.inc': video }), places = Array.from({ length: 4000 }, (_, i) => [i * 7.3 % 24 - 12, 2 + i * 1.7 % 5, i * 3.1 % 20 - 10, i % 9 * 1111]); write('places', Buffer.from(new Float32Array(places.flat()).buffer));
  const got = numbers(run([]) as Buffer), most = [0, 0, 0]; assert.equal(got.length, places.length * 3);
  for (let i = 0; i < got.length; i += 3) { const all = got[i] + got[i + 1] + got[i + 2]; assert.ok(all > .43 && all < 1.001, `${all} at ${places[i / 3]}`); for (let c = 0; c < 3; c++) if (got[i + c] > all * .99) most[c]++; }
  assert.ok(most.every(n => n > places.length * .08), `places with one colour alone: ${most}`);
});
