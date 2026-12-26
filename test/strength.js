// Does skill A beat skill B? Two of each at one table; every deal is played twice with the seats swapped. usage: node test/strength.js <variant> <A> <B> <seconds> [seed] [tuneA json]
const { Rules: R, Game, AI } = require('./load');
const [, , v, a, b, secs = '20', sd = '1', tune = '{}'] = process.argv;
let seed = 0; const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
Math.random = rand;
(async () => {
  let n = 0, s = 0, s2 = 0, win = [0, 0], deal = [0, 0], t0 = Date.now(), m = 0, half = 0;
  while (Date.now() - t0 < +secs * 1000) {
    seed = (+sd * 1000003 + (m >> 1) * 7919) | 0; const isA = m++ % 2 ? [1, 0, 1, 0] : [0, 1, 0, 1];
    const g = new Game({ variant: v, minFan: 3, rounds: 1, rand }, isA.map(x => x ? new AI(+a, JSON.parse(tune)) : new AI(+b)), (e, d) => {
      if (e !== 'result') return;
      const x = d.deltas.reduce((t, y, i) => t + (isA[i] ? y : 0), 0) / 2; n++; if (m % 2) half = x; else { const y = (x + half) / 2; s += y; s2 += y * y; } g.over = true;
      if (d.type === 'win') { for (const w of d.wins) win[isA[w.seat]]++; if (d.wins[0].from >= 0) deal[isA[d.wins[0].from]]++; }
    });
    await g.playMatch();
  }
  const N = n >> 1, mean = s / N, se = Math.sqrt((s2 / N - mean * mean) / N), pc = x => (50 * x / n).toFixed(1) + '%';
  console.log(`${v} ${a} vs ${b} ${tune}: ${mean.toFixed(1)} ± ${se.toFixed(1)} points/hand (z ${(mean / se).toFixed(1)}), ${n} hands (${((Date.now() - t0) / n).toFixed(0)} ms), win ${pc(win[1])}/${pc(win[0])}, deal-in ${pc(deal[1])}/${pc(deal[0])}`);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
