'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { scan, render } = require('../engine.js');
const clean = (s, terms) => render(scan(s, terms)).text;

test('masks repeated values with stable, distinct per-review labels', () => {
  assert.equal(clean('me@a.test b@a.test me@a.test'), '[EMAIL_1] [EMAIL_2] [EMAIL_1]');
  assert.equal(clean('b@a.test'), '[EMAIL_1]');
  assert.equal(clean('192.0.2.2:8080 999.100.2.3'), '[IP_1]:8080 999.100.2.3');
});
test('handles shell prompts, email, Windows and POSIX home folders', () => {
  assert.equal(clean('lee@box:~/app$ cd /home/lee/app'), '[HOST_1]:~/app$ cd /home/[HOME_1]/app');
  assert.equal(clean('C:\\Users\\Lee Example\\demo.ts'), 'C:\\Users\\[HOME_1]\\demo.ts');
  assert.equal(clean('/Users/lee/work'), '/Users/[HOME_1]/work');
});
test('device codes are contextual', () => {
  assert.equal(clean('First copy your one-time code: DEMO-ONLY'), 'First copy your one-time code: [CODE_1]');
  assert.equal(clean('OTP:000000'), 'OTP:[CODE_1]');
  assert.equal(clean('release DEMO-ONLY'), 'release DEMO-ONLY');
});
test('ANSI colors, carriage returns and control characters', () => {
  assert.equal(clean('\x1b[31mpassword\x1b[0m=fake\r\nok\rnext'), 'password=[SECRET_1]\nok\nnext');
  assert.equal(clean('abc\x1b]0;fake\x07def'), 'abcdef');
});
test('authorization, cookies, URL userinfo, JSON and quoted assignments', () => {
  for (const s of ['Authorization: Bearer fake-string', 'Set-Cookie: sid=fake; Secure',
    'https://user:fake@host.test/path', '{"apiKey":"fake \\"phrase\\""}',
    'MY_API_TOKEN="something fake"', '--password fake', 'https://host.test/?token=fake&x=3',
    'client_secret=fake', 'ghp_fakefakefakefake', 'Bearer fake-value']) {
    assert.doesNotMatch(clean(s), /fake/);
  }
});
test('PEM block to end marker or end of input', () => {
  const header = '-----BEGIN EXAMPLE PRIVATE KEY-----';
  const footer = '-----END EXAMPLE PRIVATE KEY-----';
  assert.doesNotMatch(clean(header+'\nfake\n'+footer+'\nOK'), /fake|PRIVATE/);
  assert.match(clean(header+'\nfake\n'+footer+'\nOK'), /OK$/);
  assert.doesNotMatch(clean(header+'\nfake'), /fake/);
});
test('overlaps are merged and custom phrases are literal', () => {
  assert.equal(clean('team-A.B', ['team-A','A.B']), '[CUSTOM_1]');
  assert.equal(clean('aaaaa', ['aaa']), '[CUSTOM_1]');
  assert.equal(clean('a+b aaab', ['a+b']), '[CUSTOM_1] aaab');
  assert.equal(clean('secret=inside-tail', ['inside']), 'secret=[SECRET_1]');
  assert.equal(clean('مشروع خاص', ['مشروع']), '[CUSTOM_1] خاص');
});
test('omitted lines are absent from exports and counts', () => {
  const rows = scan('password=fake\nprivate\nok');
  assert.deepEqual(render(rows, new Set([1,2])), {text:'ok', counts:{}, included:1});
  assert.doesNotMatch(JSON.stringify(rows), /fake/);
  assert.equal(render(rows, new Set([1,2,3]), true).text, '');
});
test('a Markdown fence in the input cannot end the wrapper early', () => {
  const md = render(scan('~~~\n~~~~~\n~~~'), new Set(), true).text;
  assert.ok(md.startsWith('### Terminal output\n\n~~~~~~text\n'));
  assert.ok(md.endsWith('\n~~~~~~'));
});
test('limits fail explicitly', () => {
  for (const s of ['a'.repeat(12001), '\n'.repeat(4000), 'b'.repeat(250001)]) {
    assert.throws(() => scan(s));
  }
  assert.throws(() => scan('a',['']));
  assert.throws(() => scan('a',['x'.repeat(129)]));
});
