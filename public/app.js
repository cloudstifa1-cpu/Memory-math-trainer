import { fresh, problem, ladder, chain, parse, fmt, nextSpeed, summarize } from './engine.js';
const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const opts = { flash: 1, gap: 0.2, rounds: 10, decimals: '', auto: '', ...load('opts', {}) };
let log = load('log', []);

for (const [id, from, to, def] of [['a', 1, 10, 1], ['b', 1, 10, 1], ['step', 1, 10, 1], ['count', 2, 30, 5]])
  for (let i = from; i <= to; i++) $(id).add(new Option(i, i, i === def, i === def));

const screens = ['home', 'options', 'progress', 'coach', 'stage', 'answer', 'menu'];
const show = name => screens.forEach(s => $(s).hidden = s !== name);
function typeChanged() {
  const t = $('type').value;
  document.querySelectorAll('[data-for]').forEach(e => e.hidden = !e.dataset.for.split(' ').includes(t));
  $('startLabel').textContent = t === 'up' ? 'Number to count up to' : 'Starting number';
}
$('type').onchange = typeChanged; typeChanged();
document.querySelectorAll('#signs button').forEach(b => b.onclick = () => b.classList.toggle('on'));

let session, cur, timer, typed = '';
const recent = [];
$('rounds').value = opts.rounds;
function make() {
  const t = $('type').value, d = !!opts.decimals, a = +$('a').value, b = +$('b').value;
  const step = +$('step').value, start = $('start').value, count = +$('count').value;
  const dec = d ? ' decimals' : '';
  if (t === 'down' || t === 'up') return { ...ladder(t, start, step, d), section: `Ladder ${t} (${step} digit)${dec}` };
  if (t === 'mulchain') return { ...chain(['mul'], start, step, count, d), section: `Multiply ladder (${step} digit)${dec}` };
  if (t === 'mix') {
    const s = [...document.querySelectorAll('#signs .on')].map(e => e.dataset.s);
    return { ...chain(s, start, step, count, d), section: `Mixed ladder (${step} digit)${dec}` };
  }
  const name = { add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division' }[t];
  return { ...problem(t, a, b, d), section: `${name} ${a}x${b}${dec}` };
}
function startSession() {
  opts.rounds = Math.max(1, Math.floor(+$('rounds').value) || 10); $('rounds').value = opts.rounds; save('opts', opts);
  session = { done: 0, right: 0 }; $('err').textContent = ''; round(); }
function round() {
  clearTimeout(timer);
  try { cur = fresh(make, recent); } catch (e) { $('err').textContent = e.message; show('home'); return; }
  cur.i = 0; cur.flash = opts.flash * 1000; cur.spent = 0; cur.phase = 'flash';
  play();
}
function draw(text) {
  const n = $('num'); n.textContent = text;
  n.style.fontSize = '100px';
  if (text) n.style.fontSize = Math.min(150, 100 * (innerWidth - 24) / n.offsetWidth) + 'px';
}
function play() { // blank, number, blank, ... then the answer pad
  show('stage'); draw('');
  timer = setTimeout(() => {
    draw(cur.flashes[cur.i]);
    timer = setTimeout(() => {
      draw('');
      if (++cur.i < cur.flashes.length) play(); else askAnswer();
    }, cur.flash);
  }, cur.i ? opts.gap * 1000 : 700);
}
function askAnswer() {
  cur.phase = 'answer'; cur.asked = Date.now(); typed = '';
  $('typed').textContent = ''; $('result').textContent = '';
  $('submit').hidden = false; $('next').hidden = true; $('keys').hidden = false;
  const isLadder = !!cur.steps; // ladders: you say whether you landed on the end number
  $('landed').hidden = !isLadder; $('keys').hidden = isLadder; $('submit').hidden = isLadder; $('typed').hidden = isLadder;
  $('q').textContent = isLadder ? `Did you land on ${fmt(cur.answer, cur.dp)}?` : 'Your answer?';
  show('answer');
}
'789456123.0⌫'.match(/./gu).forEach(k => {
  const b = document.createElement('button'); b.textContent = k;
  b.onclick = () => { if (cur.phase !== 'answer') return; typed = k === '⌫' ? typed.slice(0, -1) : typed + k; $('typed').textContent = typed; };
  $('keys').append(b);
});
$('submit').onclick = () => {
  const given = parse(typed, cur.dp);
  if (!typed) return;
  finish(given !== null && given === cur.answer);
};
$('yes').onclick = () => finish(true);
$('no').onclick = () => finish(false);
function finish(ok) {
  if (cur.phase !== 'answer') return;
  cur.phase = 'result';
  log.push({ section: cur.section, ok, time: cur.spent + Date.now() - cur.asked, flash: cur.flash, at: Date.now() });
  log = log.slice(-3000); save('log', log);
  session.done++; if (ok) session.right++;
  let msg = ok ? 'Right!' : `Wrong. Answer: ${fmt(cur.answer, cur.dp)}`;
  if (!ok) msg += `\nFlashed: ${cur.flashes.join('  ')}`;
  const end = session.done >= opts.rounds;
  if (end) {
    msg += `\nSession: ${session.right} of ${session.done}`;
    if (opts.auto) { opts.flash = nextSpeed(opts.flash * 1000, session.right, session.done) / 1000; save('opts', opts); msg += `\nNext flash time: ${opts.flash}s`; }
  }
  $('result').style.whiteSpace = 'pre-wrap'; $('result').textContent = msg;
  $('submit').hidden = true; $('keys').hidden = true; $('landed').hidden = true; $('next').hidden = false;
  $('next').textContent = end ? 'New session' : 'Next';
};
$('next').onclick = () => session.done >= opts.rounds ? startSession() : round();
$('go').onclick = startSession;
$('stage').onclick = () => { clearTimeout(timer); show('menu'); };
$('resume').onclick = () => { // resuming replays this round from the top
  cur.i = 0; play();
};
$('restart').onclick = startSession;
document.querySelectorAll('.quit,.back').forEach(b => b.onclick = () => {
  if (!$('options').hidden) {
    for (const k of ['flash', 'gap']) opts[k] = Math.min(10, Math.max(0.1, +$(k).value || opts[k]));
    opts.decimals = $('decimals').value; opts.auto = $('auto').value; save('opts', opts);
  }
  clearTimeout(timer); show('home');
});
$('optBtn').onclick = () => { for (const k in opts) if ($(k)) $(k).value = opts[k]; show('options'); };
$('progBtn').onclick = () => {
  const rows = summarize(log);
  $('stats').innerHTML = rows.length ? '<table><tr><th>Section<th>Tries<th>Right<th>Avg time<th>Total<th>Best flash</tr>' +
    rows.map(r => `<tr><td>${r.section}<td>${r.tries}<td>${r.accuracy}%<td>${r.avgTime}s<td>${r.totalTime}s<td>${r.bestFlash ?? '-'}${r.bestFlash ? 's' : ''}</tr>`).join('') + '</table>'
    : '<p>No scores yet.</p>';
  show('progress');
};
$('coachBtn').onclick = () => show('coach');
$('send').onclick = async () => {
  const question = $('ask').value.trim(); if (!question) return;
  $('reply').textContent = 'Thinking...'; $('send').disabled = true;
  try {
    const r = await fetch('/api/coach', { method: 'POST', body: JSON.stringify({ question, stats: summarize(log) }) });
    $('reply').textContent = (await r.json()).reply;
  } catch { $('reply').textContent = 'The coach could not connect. Check your internet.'; }
  $('send').disabled = false;
};
let prompt_;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; $('install').hidden = false; });
$('install').onclick = () => { prompt_.prompt(); $('install').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
