'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const run = (args, input) => spawnSync(process.execPath, [require.resolve('../cli.js'), ...args], {
  input, encoding:'utf8', env:{PASTEWARD_TERMS:'SampleCo'}
});
test('CLI filters and wraps only requested lines', () => {
  const result = run(['--omit','2-3','--markdown'], 'SampleCo\nremove\nskip\nready');
  assert.equal(result.status,0);
  assert.equal(result.stdout,'### Terminal output\n\n~~~text\n[CUSTOM_1]\nready\n~~~');
});
test('check mode never echoes the log', () => {
  const result = run(['--check'],'password=fake\nprivate');
  assert.equal(result.status,1);
  assert.deepEqual(JSON.parse(result.stdout), {SECRET:1});
  assert.equal(run(['--check'],'clear').status,0);
});
test('refuses invalid UTF-8 and invalid ranges', () => {
  assert.equal(run([],Buffer.from([255])).status,2);
  const result = run(['--omit','2-1'],'private');
  assert.equal(result.status,2);
  assert.doesNotMatch(result.stdout+result.stderr, /private/);
});
