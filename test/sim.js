// Plays whole matches between computer players and checks invariants. usage: node test/sim.js <variant> <matches> [minFan]
const { Rules: R, Game, AI } = require('./load');
const [, , v = 'hk', n = '20', mf = '3', seedArg = '1'] = process.argv;
let seed = +seedArg * 7919; const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const st = { hands: 0, wins: 0, tsumo: 0, draws: 0, multi: 0, aborts: 0, calls: {}, yaku: {} };
function check(g) {
  const all = [...g.wall, ...g.dead];
  for (const p of g.players) {
    all.push(...p.hand, ...p.flowers, ...p.melds.flatMap(m => m.tiles), ...p.river.filter(r => !r.taken).map(r => r.id));
    const sz = p.hand.length + 3 * p.melds.length, base = 3 * g.rule.sets + 1;
    if (sz !== base && sz !== base + 1) throw Error('hand size ' + sz);
  }
  const want = g.rule.flowers ? 144 : 136, kan = g.v === 'jp' ? g.kans.length : 0;
  const uniq = new Set(all);
  if (g.v !== 'jp' && all.length !== want) throw Error('tiles ' + all.length);
  if (g.v === 'jp' && uniq.size !== want - kan) throw Error('jp tiles ' + uniq.size + ' kan ' + kan);
}
(async () => {
  const t0 = Date.now();
  for (let i = 0; i < +n; i++) {
    let slow = 0;
    const g = new Game({ variant: v, minFan: +mf, rounds: 1, rand }, [0, 1, 2, 3].map(() => new AI()), (e, d) => {
      if (e === 'draw' || e === 'discard') check(g);
      if (e === 'call') st.calls[d.call] = (st.calls[d.call] || 0) + 1;
      if (e === 'result') {
        st.hands++;
        const total = g.scores.reduce((a, b) => a + b, 0) + g.sticks * 1000;
        if (total !== 4 * g.rule.start) throw Error('score sum ' + total);
        if (d.type === 'draw') { st.draws++; if (d.abort) st.aborts++; } else { st.wins++; if (d.wins.length > 1) st.multi++; if (d.wins[0].from < 0) st.tsumo++; for (const w of d.wins) for (const y of w.info.items) st.yaku[y.en] = (st.yaku[y.en] || 0) + 1; }
      }
    });
    await g.playMatch();
  }
  console.log(v, 'min', mf, 'ms/hand', ((Date.now() - t0) / st.hands).toFixed(0), JSON.stringify(st));
})().catch(e => { console.error('FAIL', e); process.exit(1); });
