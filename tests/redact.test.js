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

test('hides IPv6 hosts and retains brackets, ports, prefixes and punctuation', () => {
  assert.equal(clean('https://[2001:db8::2]:443/a -> 2001:db8::2.'),
    'https://[[IP_1]]:443/a -> [IP_1].');
  assert.equal(clean('IP:2001:db8::3 peer:::1'), 'IP:[IP_1] peer:[IP_2]');
  assert.equal(clean('label :: value [::]:80'), 'label :: value [[IP_1]]:80');
  assert.equal(clean('2001:0DB8:0000:0001:0000:0000:0000:0001/64, ::1'), '[IP_1]/64, [IP_2]');
  assert.equal(clean('peer=fe80::1%test0 [fe80::1%test0]:80'), 'peer=[IP_1] [[IP_1]]:80');
  assert.equal(clean('::ffff:192.0.2.70 and 192.0.2.70'), '[IP_1] and [IP_2]');
  assert.equal(clean('remote=2001:db8::7', ['remote=2001:db8']), '[CUSTOM_1]');
});

test('keeps timestamps, hardware addresses and stack locations intact', () => {
  const line = '12:33:44.567 00:11:22:33:44:55 at main.js:11:42 2001:db8::a::1 12345::1';
  assert.equal(clean(line), line);
});
