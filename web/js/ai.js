/* Computer players. They only use their own tiles and what is face up on the table. */
(function (root) {
'use strict';
const R = root.Rules, kindOf = R.kindOf, isYao = R.isYao;

function unseen(g, p) {
  const u = new Array(34).fill(4), see = t => { const k = kindOf(t); if (k < 34) u[k]--; };
  p.hand.forEach(see); g.dora.forEach(see);
  for (const q of g.players) { q.melds.forEach(m => m.tiles.forEach(see)); q.river.forEach(r => r.taken || see(r.id)); }
  return u;
}
const meldKinds = ms => ms.flatMap(m => m.k !== undefined && !m.tiles ? (m.t === 'c' ? [m.k, m.k + 1, m.k + 2] : [m.k]) : m.tiles.map(kindOf));
const isChow = m => m.type === 'chi' || m.t === 'c';

/* Target shapes. Each has a tile filter and a penalty, in shanten, for how hard it is to score with. */
function plans(g, p, c, melds) {
  const mk = meldKinds(melds), open = melds.some(m => m.type !== 'ankan'), out = [], v = g.v;
  const seat = 27 + g.seatWind(p.seat), round = 27 + g.round % 4;
  const val = k => (k >= 31 ? 1 : 0) + (k === seat ? 1 : 0) + (k === round ? 1 : 0);
  let honor = 0;
  for (let k = 27; k < 34; k++) if (c[k] >= 3 || melds.some(m => !isChow(m) && kindOf0(m) === k)) honor += val(k);
  let anyPen = 0;
  if (v === 'jp') anyPen = open && !honor ? 4 : 0;
  else if (v === 'hk') {
    const fl = p.flowers.map(kindOf), own = fl.length ? fl.filter(k => (k - 34) % 4 === g.seatWind(p.seat)).length : 1;
    const est = own + honor + (open ? 0 : 1) + (!honor && melds.every(isChow) ? 1 : 0);
    anyPen = Math.max(0, g.minFan - est) * 1.1;
  }
  out.push({ ok: null, pen: anyPen });
  const flushPen = v === 'tw' ? 1 : v === 'jp' ? .8 : g.minFan >= 3 ? 0 : 1;
  for (let s = 0; s < 3; s++) if (mk.every(k => k >= 27 || R.suitOf(k) === s)) out.push({ ok: k => k >= 27 || R.suitOf(k) === s, pen: flushPen });
  if (melds.every(m => !isChow(m))) out.push({ pungs: true, pen: v === 'hk' && g.minFan >= 3 ? .2 : .8 });
  if (v === 'jp' && mk.every(k => !isYao(k))) out.push({ ok: k => !isYao(k), pen: open ? 0 : .3 });
  return out;
}
const kindOf0 = m => m.tiles ? kindOf(m.tiles[0]) : m.k;
function planShanten(g, plan, c, n) {
  if (plan.pungs) {
    let t = 0, p = 0; for (const x of c) { if (x >= 3) t++; else if (x === 2) p++; }
    t = Math.min(t, n); return 2 * (n - t) - Math.min(Math.max(0, p - 1), n - t) - (p ? 1 : 0);
  }
  if (!plan.ok) return R.shanten(c, n, g.v);
  return R.stdShanten(c.map((x, k) => plan.ok(k) ? x : 0), n);
}
function bestPlan(g, ps, c, n) {
  let b = null;
  for (const pl of ps) { const sh = planShanten(g, pl, c, n), s = sh + pl.pen; if (!b || s < b.s) b = { s, sh, pl }; }
  return b;
}
function danger(g, p, k, u) {
  let d = 0;
  for (const q of g.players) {
    if (q === p) continue;
    const threat = q.riichi ? 1 : q.melds.filter(m => m.type !== 'ankan').length >= g.rule.sets - 1 ? .6 : 0;
    if (!threat) continue;
    const safe = g.v === 'jp' ? q.river.some(r => kindOf(r.id) === k) : g.lastDiscard && kindOf(g.lastDiscard.id) === k;
    if (safe) continue;
    let r;
    if (k >= 27) r = [0, 1, 3, 5][Math.min(3, u[k])];
    else {
      const x = k % 9, s = j => q.river.some(t => kindOf(t.id) === k + j);
      const lo = x >= 3 && !(g.v === 'jp' && s(-3)), hi = x <= 5 && !(g.v === 'jp' && s(3));
      r = 2 + (lo ? 4 : 0) + (hi ? 4 : 0);
    }
    d += r * threat;
  }
  return d;
}
function chooseDiscard(g, p, ids, melds = p.melds, hand = p.hand) {
  const c = R.countsOf(hand), n = g.rule.sets - melds.length, u = unseen(g, p), seen = new Map();
  for (const id of ids) { // keep red fives when a plain five will do
    const k = kindOf(id); if (!seen.has(k) || (g.v === 'jp' && R.RED.includes(seen.get(k)))) seen.set(k, id);
  }
  const cand = [];
  for (const [k, id] of seen) { c[k]--; cand.push({ k, id, b: bestPlan(g, plans(g, p, c, melds), c, n) }); c[k]++; }
  const min = Math.min(...cand.map(x => x.b.s));
  const dora = g.dora.map(t => R.nextDora(kindOf(t))), fold = min >= 2;
  for (const x of cand) {
    let s = -100 * (x.b.s - min);
    if (x.b.s - min < 1) {
      c[x.k]--;
      for (let k = 0; k < 34; k++) if (u[k] > 0 && c[k] < 4) { c[k]++; if (planShanten(g, x.b.pl, c, n) < x.b.sh) s += u[k]; c[k]--; }
      c[x.k]++;
    }
    s -= danger(g, p, x.k, u) * (fold ? 40 : min >= 1 ? 4 : 1);
    if (dora.includes(x.k)) s -= 6;
    if (g.v === 'jp' && R.RED.includes(x.id)) s -= 5;
    if (x.k < 27) s -= Math.min(x.k % 9, 8 - x.k % 9) * .3; // let outside tiles go first
    x.score = s;
  }
  cand.sort((a, b) => b.score - a.score);
  return cand[0];
}
class AI {
  turn(g, p, o) {
    if (o.tsumo) return { type: 'tsumo' };
    const c = R.countsOf(p.hand), n = g.rule.sets - p.melds.length;
    if (o.abort && R.ORPHANS.filter(k => c[k]).length < 11) return { type: 'abort' };
    const now = bestPlan(g, plans(g, p, c, p.melds), c, n).s;
    for (const k of o.ankan) {
      const d = c.slice(); d[k] = 0; const ms = p.melds.concat({ type: 'ankan', t: 'k', k });
      if (p.riichi || bestPlan(g, plans(g, p, d, ms), d, n - 1).s <= now) return { type: 'ankan', k };
    }
    const threat = g.players.some(q => q !== p && q.riichi);
    if (o.kakan.length && !threat) {
      const d = c.slice(); d[kindOf(o.kakan[0])]--;
      if (bestPlan(g, plans(g, p, d, p.melds), d, n).s <= now) return { type: 'kakan', id: o.kakan[0] };
    }
    if (o.discards.length === 1) return { type: 'discard', id: o.discards[0] };
    if (o.riichi.length) { const x = chooseDiscard(g, p, o.riichi); if (x) return { type: 'riichi', id: x.id }; }
    return { type: 'discard', id: chooseDiscard(g, p, o.discards).id };
  }
  claim(g, p, o) {
    if (o.ron) return { type: 'ron' };
    const c = R.countsOf(p.hand), n = g.rule.sets - p.melds.length, now = bestPlan(g, plans(g, p, c, p.melds), c, n);
    if (g.v === 'jp' && g.players.some(q => q !== p && q.riichi) && now.s >= 2) return { type: 'pass' };
    let b = { s: now.s - (g.v === 'jp' && g.menzen(p) ? .9 : .6), a: { type: 'pass' } };
    const tryCall = (type, tiles, i) => {
      const hand = p.hand.filter(t => !tiles.includes(t));
      const melds = p.melds.concat({ type, tiles: tiles.concat(o.id) });
      let s;
      if (type === 'kan') { const d = R.countsOf(hand); s = bestPlan(g, plans(g, p, d, melds), d, n - 1).s; }
      else s = chooseDiscard(g, p, hand, melds, hand).b.s;
      if (s < b.s) b = { s, a: { type, i } };
    };
    o.pon.forEach((t, i) => tryCall('pon', t, i));
    o.chi.forEach((t, i) => tryCall('chi', t, i));
    if (o.kan && g.v !== 'jp') tryCall('kan', o.kan, 0);
    return b.a;
  }
}
root.AI = AI; root.AIUtil = { unseen, chooseDiscard };
})(typeof globalThis !== 'undefined' ? globalThis : window);
