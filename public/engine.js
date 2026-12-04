// Question maker. Numbers are BigInt "units"; dp = decimal places, so results are exact.
export const SIGNS = { add: '+', sub: '−', mul: '×', div: '÷' };

// Secure random from the phone itself.
export const secure = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
export function randInt(n, rnd = secure) { // 0 <= result < n (BigInt)
  const len = n.toString().length + 3;
  let s = '';
  for (let i = 0; i < len; i++) s += Math.floor(rnd() * 10);
  return BigInt(s) % n;
}
export function randDigits(d, rnd) {
  const lo = d === 1 ? 1n : 10n ** BigInt(d - 1);
  return lo + randInt(10n ** BigInt(d) - lo, rnd);
}
export function fmt(u, dp = 0) {
  const neg = u < 0n;
  let s = (neg ? -u : u).toString().padStart(dp + 1, '0');
  if (dp) s = (s.slice(0, -dp) + '.' + s.slice(-dp)).replace(/\.?0+$/, '');
  return (neg ? '−' : '') + s;
}
export function parse(str, dp = 0) { // text -> units, or null
  const m = String(str).trim().replace('−', '-').replace(/,/g, '').match(/^(-?)(\d*)(?:\.(\d*))?$/);
  if (!m || !(m[2] + (m[3] || ''))) return null;
  const frac = (m[3] || '').replace(/0+$/, '');
  if (frac.length > dp) return null;
  const v = BigInt((m[2] || '0') + frac.padEnd(dp, '0'));
  return m[1] ? -v : v;
}

// One problem: op, digits of first and second number, decimals on/off.
export function problem(op, a, b, decimals, rnd = secure) {
  const dp = decimals ? 1 : 0;
  let x, y, ans, adp = dp, xdp = dp, ydp = dp;
  if (op === 'div') {
    const big = Math.max(a, b), small = Math.min(a, b);
    y = randDigits(small, rnd);
    const lo = big === 1 ? 1n : 10n ** BigInt(big - 1), hi = 10n ** BigInt(big) - 1n;
    let qlo = (lo + y - 1n) / y, qhi = hi / y;
    while (qlo > qhi) { y = randDigits(small, rnd); qlo = (lo + y - 1n) / y; qhi = hi / y; }
    if (qlo === 1n && qhi > 1n) qlo = 2n; // skip the too-easy answer of 1
    ans = qlo + randInt(qhi - qlo + 1n, rnd);
    x = ans * y; ydp = 0; // answer comes out exact
  } else {
    x = randDigits(a, rnd); y = randDigits(b, rnd);
    if (op === 'sub' && y > x) [x, y] = [y, x];
    if (op === 'add') ans = x + y;
    if (op === 'sub') ans = x - y;
    if (op === 'mul') { ans = x * y; adp = dp * 2; }
  }
  return { flashes: [`${fmt(x, xdp)} ${SIGNS[op]} ${fmt(y, ydp)}`], answer: ans, dp: adp };
}

// Ladder down: start, then amounts to subtract that land exactly on 0.
// Ladder up: start at 0, amounts to add that land exactly on the target.
export function ladder(dir, target, stepDigits, decimals, rnd = secure) {
  const dp = decimals ? 1 : 0, total = parse(target, dp);
  if (total === null || total <= 0n) throw new Error('Pick a number above 0');
  let left = total;
  const steps = [], max = 10n ** BigInt(stepDigits + dp) - 1n;
  if (total / max > 200n) throw new Error('Use bigger step digits for that number');
  while (left > 0n) {
    let s = 1n + randInt(max, rnd);
    while (max > 1n && s === steps.at(-1)) s = 1n + randInt(max, rnd); // no same number twice in a row
    if (s > left) s = left;
    left -= s; steps.push(s);
  }
  const sign = dir === 'down' ? '−' : '+';
  return {
    flashes: [dir === 'down' ? fmt(total, dp) : '0', ...steps.map(s => sign + fmt(s, dp))],
    answer: dir === 'down' ? 0n : total, dp, steps, total,
  };
}

// Multiply ladder and mixed signs: running total, you give the final number.
// Never goes below 0; divides only when it comes out even.
export function chain(signs, start, stepDigits, count, decimals, rnd = secure) {
  const dp = decimals ? 1 : 0, unit = 10n ** BigInt(dp);
  let total = parse(start, dp);
  if (total === null || total < 0n) throw new Error('Pick a starting number');
  if (!signs.length) throw new Error('Pick at least one sign');
  const flashes = [fmt(total, dp)], max = 10n ** BigInt(stepDigits) - 1n;
  for (let i = 0; i < count; i++) {
    const usable = signs.filter(s => {
      if (s === 'sub') return total > 0n;
      if (s === 'div') return divisors(total, unit, max).length > 0;
      return true;
    });
    const op = usable.length ? usable[Math.floor(rnd() * usable.length)] : 'add';
    let n; // whole number for × ÷, units for + −
    if (op === 'add') { n = 1n + randInt(max * unit, rnd); total += n; }
    if (op === 'sub') { const m = total < max * unit ? total : max * unit; n = 1n + randInt(m, rnd); total -= n; }
    if (op === 'mul') { n = 2n + randInt(max > 1n ? max - 1n : 1n, rnd); total *= n; }
    if (op === 'div') { const d = divisors(total, unit, max); n = d[Math.floor(rnd() * d.length)]; total /= n; }
    flashes.push(SIGNS[op] + fmt(n, op === 'add' || op === 'sub' ? dp : 0));
  }
  return { flashes, answer: total, dp };
}
function divisors(total, unit, max) {
  const out = [];
  if (total < unit) return out;
  const top = max < 999n ? max : 999n;
  for (let d = 2n; d <= top; d++) if (total % d === 0n) out.push(d);
  return out;
}

// Don't repeat any of the last few questions (when the size has enough different ones).
export function fresh(make, recent, keep = 8) {
  let q = make();
  for (let i = 0; i < 40 && recent.includes(q.flashes.join()); i++) q = make();
  recent.push(q.flashes.join()); if (recent.length > keep) recent.shift();
  return q;
}

// Auto speed after a set: 9 of 10 right gets faster, 6 or fewer gets slower.
export function nextSpeed(ms, right, total) {
  const r = right / total;
  if (r >= 0.9) return Math.max(100, ms - 100);
  if (r <= 0.6) return Math.min(5000, ms + 100);
  return ms;
}

export function summarize(log) { // per section accuracy and time
  const by = {};
  for (const e of log) {
    const s = (by[e.section] ||= { tries: 0, right: 0, time: 0, bestFlash: null });
    s.tries++; s.time += e.time;
    if (e.ok) { s.right++; s.bestFlash = s.bestFlash === null ? e.flash : Math.min(s.bestFlash, e.flash); }
  }
  return Object.entries(by).map(([section, s]) => ({
    section, tries: s.tries, accuracy: Math.round(100 * s.right / s.tries),
    avgTime: +(s.time / s.tries / 1000).toFixed(1), totalTime: Math.round(s.time / 1000),
    bestFlash: s.bestFlash === null ? null : s.bestFlash / 1000,
  }));
}
