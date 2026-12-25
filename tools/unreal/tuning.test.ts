// The lights for Unreal are worked out in Python. This runs their checks with all the others.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const python = spawnSync('python3', ['--version']).status === 0;
test('the lights for Unreal', { skip: !python && 'python3 is not installed' }, () => {
  const { status, stdout, stderr } = spawnSync('python3', ['-B', path.join(import.meta.dirname, 'StageTest/Scripts/test_tuning.py')], { encoding: 'utf8' }); assert.equal(status, 0, stdout + stderr);
});
test('how fast a recorded walk goes, from its feet', { skip: !python && 'python3 is not installed' }, () => {
  const { status, stdout, stderr } = spawnSync('python3', ['-B', path.join(import.meta.dirname, 'StageApp/Scripts/test_gait.py')], { encoding: 'utf8' }); assert.equal(status, 0, stdout + stderr);
});
