import test from 'node:test';
import assert from 'node:assert/strict';
import { spokenNumber, fresh, problem, ladder, chain, parse, fmt, nextSpeed, summarize } from '../public/engine.js';
import worker, { PARTS } from '../src/worker.js';
import { readFileSync } from 'node:fs';
const val = (s, dp) => parse(s.replace(/^[+×÷−]/, ''), dp);

test('all sizes 1x1 to 10x10, all signs, with and without decimals', () => {
  for (const op of ['add', 'sub', 'mul', 'div']) for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) for (const d of [false, true]) {
    const p = problem(op, a, b, d), dp = d ? 1 : 0;
    const [x, , y] = p.flashes[0].split(' ');
    const X = parse(x, dp), Y = parse(y, op === 'div' ? 0 : dp);
    const want = { add: () => X + Y, sub: () => X - Y, mul: () => X * Y, div: () => X / Y }[op]();
    assert.equal(p.answer, want); assert.ok(p.answer >= 0n);
    if (op === 'div') assert.equal(X % Y, 0n);
  }
});
test('digit sizes are respected', () => {
  const [x, , y] = problem('mul', 4, 2, false).flashes[0].split(' ');
  assert.equal(x.length, 4); assert.equal(y.length, 2);
});
test('ladder down and up land exactly', () => {
  for (const dir of ['down', 'up']) for (const d of [false, true]) {
    const l = ladder(dir, '216', 2, d), dp = d ? 1 : 0;
    assert.equal(l.flashes.slice(1).reduce((t, f) => t + val(f, dp), 0n), parse('216', dp));
    assert.equal(l.answer, dir === 'down' ? 0n : parse('216', dp));
    assert.equal(l.flashes[0], dir === 'down' ? '216' : '0');
  }
  assert.throws(() => ladder('down', '0', 1, false));
  assert.throws(() => ladder('down', '1000000', 1, false));
});
test('multiply and mixed chains compute correctly and stay at 0 or above', () => {
  for (let i = 0; i < 300; i++) for (const [signs, d] of [[['mul'], false], [['add', 'sub', 'mul', 'div'], false], [['add', 'sub', 'mul', 'div'], true]]) {
    const c = chain(signs, '216', 1, 6, d), dp = d ? 1 : 0;
    let t = parse(c.flashes[0], dp);
    for (const f of c.flashes.slice(1)) {
      const s = f[0], n = val(f, s === '+' || s === '−' ? dp : 0);
      if (s === '+') t += n; if (s === '−') t -= n; if (s === '×') t *= n;
      if (s === '÷') { assert.equal(t % n, 0n); t /= n; }
      assert.ok(t >= 0n);
    }
    assert.equal(t, c.answer);
  }
  assert.throws(() => chain([], '5', 1, 3, false));
});
test('typing and display of numbers', () => {
  assert.equal(fmt(5n, 2), '0.05'); assert.equal(fmt(120n, 1), '12');
  assert.equal(parse('12.50', 1), 125n); assert.equal(parse('1.25', 1), null); assert.equal(parse('x'), null);
});
test('auto speed and progress', () => {
  assert.equal(nextSpeed(1000, 9, 10), 900); assert.equal(nextSpeed(1000, 6, 10), 1100); assert.equal(nextSpeed(1000, 8, 10), 1000);
  const [s] = summarize([{ section: 'A', ok: true, time: 2000, flash: 500 }, { section: 'A', ok: false, time: 4000, flash: 200 }]);
  assert.deepEqual(s, { section: 'A', tries: 2, accuracy: 50, avgTime: 3, totalTime: 6, bestFlash: 0.5 });
});
test('AI coach replies and fails safely', async () => {
  const req = () => new Request('http://x/api/coach', { method: 'POST', body: '{"question":"hi"}' });
  assert.equal((await (await worker.fetch(req(), { AI: { run: async () => ({ response: 'ok' }) } })).json()).reply, 'ok');
  assert.equal((await worker.fetch(req(), { AI: { run: async () => { throw 1; } } })).status, 503);
});
test('numbers are spread evenly and do not repeat back to back', () => {
  const seen = Array(10).fill(0);
  for (let i = 0; i < 9000; i++) seen[+problem('add', 1, 1, false).flashes[0][0]]++;
  for (const n of seen.slice(1)) assert.ok(n > 800 && n < 1200, String(seen));
  const recent = [], got = [];
  for (let i = 0; i < 500; i++) got.push(fresh(() => problem('mul', 1, 1, false), recent).flashes[0]);
  got.forEach((q, i) => assert.ok(!got.slice(Math.max(0, i - 8), i).includes(q)));
  const steps = ladder('down', '300', 1, false).steps.slice(0, -1);
  steps.forEach((s, i) => assert.notEqual(s, steps[i - 1]));
});
test('spoken answers become numbers', () => {
  for (const [said, want] of [['216', '216'], ['2,160', '2160'], ['two hundred sixteen', '216'], ['twelve point five', '12.5'],
    ['one thousand two hundred thirty four', '1234'], ['three million and five', '3000005'], ['minus 4', '-4'], ['zero', '0'], ['hello', null]])
    assert.equal(spokenNumber(said), want, said);
});
test('voice model parts are joined into one file', async () => {
  const env = { ASSETS: { fetch: async r => new Response('part' + PARTS.indexOf(new URL(r.url).pathname)) } };
  const res = await worker.fetch(new Request('http://x/vosk/model.tar.gz'), env);
  assert.equal(await res.text(), 'part0part1');
  const missing = await worker.fetch(new Request('http://x/vosk/model.tar.gz'), { ASSETS: { fetch: async () => new Response('', { status: 404 }) } });
  assert.equal(missing.status, 404);
});
test('every word the voice engine knows is understood as a number or yes/no', () => {
  const words = readFileSync(new URL('../public/voice.js', import.meta.url), 'utf8').match(/WORDS = \[([^\]]+)\]/)[1].match(/'([a-z]+)'/g).map(w => w.slice(1, -1));
  for (const w of words) if (!['and', 'point', 'minus', 'negative', 'yes', 'yeah', 'yep', 'no', 'nope'].includes(w)) assert.notEqual(spokenNumber(w), null, w);
  assert.equal(spokenNumber('two hundred and sixteen'), '216');
});
