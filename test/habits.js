// Do opponents who read a player do better against that player's habits? Every deal is played twice, with and without reading.
// usage: node test/habits.js <variant> <habit|base> <seconds> [seed] [tune json]
const { Game, AI, Style } = require('./load');
const [, , v, habit, secs = '40', sd = '1', tune = '{}'] = process.argv;
const HABITS = { base: {}, balanced: {}, flush: { flush: 3 }, pusher: { far: 0, one: -4, ready: -1 }, caller: { call: 0 }, folder: { far: 200, one: 200, ready: 200 } };
let seed = 0; const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
Math.random = rand;
const style = new Style(), t0 = Date.now(), them = () => habit === 'base' || habit === 'balanced' ? new AI(.5) : new AI(1, HABITS[habit]);
async function play(s, eye, learn) {
  seed = s; let out;
  const foe = () => new AI(1, JSON.parse(tune), eye);
  const g = new Game({ variant: v, minFan: 3, rounds: 1, rand }, [them(), foe(), foe(), foe()], (e, d) => {
    if (e === 'discard' && learn && d.seat === 0) style.discard(g, 0, d.id);
    if (e === 'result') { out = d; if (learn) style.result(g, 0, d); g.over = true; }
  });
  await g.playMatch(); return out;
}
(async () => {
  let i = 0; for (; i < 150; i++) await play(+sd * 1000003 + i * 7919 | 0, null, true); // get to know them
  if (habit === 'base') { const d = style.d; return console.log(v, 'usual: hoard', (d.hoard / d.full).toFixed(2), 'open', (d.open / d.hands).toFixed(2), 'fold', (d.safe / d.threat).toFixed(2), 'win', (d.win / d.hands).toFixed(2), 'openPay', (d.openPay / d.openWin).toFixed(2)); }
  let n = 0, a = 0, a2 = 0, w = [0, 0], base = 0;
  while (Date.now() - t0 < +secs * 1000) {
    const s = +sd * 1000003 + i++ * 7919 | 0, x = await play(s, null, true), y = await play(s, { seat: 0, habits: style.read(v), sharp: 1 }, false);
    const d = y.deltas[0] - x.deltas[0]; n++; a += d; a2 += d * d; base += x.deltas[0];
    [x, y].forEach((r, j) => { if (r.type === 'win' && r.wins.some(z => z.seat === 0)) w[j]++; });
  }
  const m = a / n, se = Math.sqrt((a2 / n - m * m) / n), h = style.read(v);
  console.log(`${v} ${habit} ${tune}: player ${(base / n).toFixed(1)} points/hand; being read changes it by ${m.toFixed(1)} ± ${se.toFixed(1)} (z ${(m / se).toFixed(1)}), wins ${(100 * w[0] / n).toFixed(1)}% -> ${(100 * w[1] / n).toFixed(1)}%, ${n} deals | hoard ${h.hoard.toFixed(2)} open ${h.open.toFixed(2)} fold ${h.fold.toFixed(2)} win ${h.win.toFixed(2)} openPay ${h.openPay.toFixed(2)}`);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
