/* Computer players. They only use their own tiles and what is face up on the table.
   Skill runs from 0 to 1. Below 0.5 they misjudge discards, miss calls and defend less;
   above 0.5 they read safe tiles, spot threats earlier and weigh value and score. */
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
function plans(g, p, c, melds, ai) {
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
  const flushPen = (v === 'tw' ? 1 : v === 'jp' ? .8 : g.minFan >= 3 ? 0 : 1) - ai.T.flush * ai.hard;
  for (let s = 0; s < 3; s++) if (mk.every(k => k >= 27 || R.suitOf(k) === s)) out.push({ ok: k => k >= 27 || R.suitOf(k) === s, pen: flushPen, suit: s });
  if (melds.every(m => !isChow(m))) out.push({ pungs: true, pen: v === 'hk' && g.minFan >= 3 ? .2 : .8 });
  if (v === 'jp' && mk.every(k => !isYao(k))) out.push({ ok: k => !isYao(k), pen: open ? 0 : .3 });
  if (ai.hard && ai.T.value && v !== 'tw') { // expert: a hand that pays double is worth some extra waiting
    const fl = p.flowers.map(kindOf), own = v === 'hk' ? (fl.length ? fl.filter(k => (k - 34) % 4 === g.seatWind(p.seat)).length : 1) : 0;
    let dora = 0;
    if (v === 'jp') for (const d of g.dora) { const k = R.nextDora(kindOf(d)); dora += c[k] + mk.filter(x => x === k).length; }
    out.forEach((pl, i) => {
      let fan = own + honor + dora + (open ? 0 : 1);
      if (pl.pungs) fan += v === 'hk' ? 3 : 2;
      else if (i && pl.suit !== undefined) { // half flush, or full when no honors are kept
        let hon = 0; for (let k = 27; k < 34; k++) hon += c[k];
        fan += (v === 'hk' ? 3 : 2) + (hon + mk.filter(k => k >= 27).length === 0 ? (v === 'hk' ? 4 : 3) : 0);
      } else if (v === 'hk' && !honor && melds.every(isChow)) fan += 1;
      const pay = v === 'hk' ? [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384][Math.max(g.minFan, Math.min(13, fan))] : Math.min(8, 2 ** Math.max(0, fan - 1));
      pl.pen -= ai.T.value * (v === 'hk' ? 2 : 1) * ai.hard * Math.log2(pay / (v === 'hk' ? 8 : 1));
    });
  }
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
// Expert defence: how likely tile k is to deal in, using everything that is face up.
function dangerHard(g, p, k, u, only, level) { // only/level: risk against one player at a given threat
  let d = 0;
  for (const q of only ? [only] : g.players) {
    if (q === p) continue;
    const open = q.melds.filter(m => m.type !== 'ankan'), sets = g.rule.sets;
    let threat = q.riichi ? 1 : open.length >= sets - 1 ? .6 : open.length === sets - 2 && g.left < 40 ? .3 : g.left < 22 ? .12 : 0;
    if (only) threat = level;
    if (!threat) continue;
    // Passed over since their hand last changed, or since their riichi: they cannot (or would already) win on it.
    const since = q.riichi ? q.riichiAt : q.river.length ? q.river[q.river.length - 1].n : 0;
    if (g.players.some(o => o.river.some(r => kindOf(r.id) === k && r.n > since))) continue;
    if (g.v === 'jp' && q.river.some(r => kindOf(r.id) === k)) continue;
    const suits = new Set(open.flatMap(m => m.tiles.map(kindOf)).filter(x => x < 27).map(R.suitOf));
    if (!q.riichi && open.length >= 2 && suits.size === 1 && k < 27) threat *= suits.has(R.suitOf(k)) ? 1.5 : .5;
    let r;
    if (k >= 27) r = [0, 1, 3, 5][Math.min(3, u[k])];
    else {
      const x = k % 9, s = j => g.v === 'jp' && q.river.some(t => kindOf(t.id) === k + j);
      const lo = x >= 3 && u[k - 1] && u[k - 2] && !s(-3), hi = x <= 5 && u[k + 1] && u[k + 2] && !s(3);
      r = 1.5 + (lo ? 4 : 0) + (hi ? 4 : 0);
    }
    d += r * threat;
  }
  return d;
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
/* Expected worth of a ready hand: unseen winning tiles times what each would really score.
   A discard win can come from three players, so it counts more than a self-draw. */
function readyWorth(g, p, melds, hand, u, eye) {
  const n = g.rule.sets - melds.length, w = R.waitsOf(R.countsOf(hand), n, g.v);
  if (!w.length) return 0;
  const closed = melds.every(m => m.type === 'ankan'), q = Object.assign(Object.create(p), { melds, riichi: g.v === 'jp' && closed ? 1 : 0, ippatsu: false, turns: 1 });
  const furiten = g.v === 'jp' && w.some(k => p.river.some(r => kindOf(r.id) === k));
  let t = 0;
  for (const k of w) {
    if (!u[k]) continue;
    const id = k * 4 + 1, pay = (info, from) => info ? R.payments(g.v, info, { winner: p.seat, from, dealer: g.dealer, honba: g.honba })[p.seat] : 0;
    t += u[k] * (pay(g.winInfo(q, id, true, { guess: true }, hand), -1) + (furiten ? 0 : (eye ? 2 + .67 * eye.sharp * (root.StyleRead.feeds(g, g.players[eye.seat], k, eye.habits) - 1) : 2) * pay(g.winInfo(q, id, false, { guess: true }, hand), (p.seat + 1) % 4)));
  }
  return t;
}
/* Same for a hand one step from ready: look at every useful draw and the best discard after it. */
function nearWorth(g, p, melds, hand, u, eye) {
  const n = g.rule.sets - melds.length, c = R.countsOf(hand);
  let t = 0;
  for (let k = 0; k < 34; k++) if (u[k] > 0 && c[k] < 4) {
    c[k]++;
    if (R.shanten(c, n, g.v) === 0) {
      const full = hand.concat(k * 4 + 1), tried = new Set(); let b = 0;
      u[k]--;
      for (const id of full) {
        const d = kindOf(id); if (tried.has(d)) continue; tried.add(d);
        c[d]--; const ok = R.shanten(c, n, g.v) === 0; c[d]++;
        if (ok) { const i = full.indexOf(id); b = Math.max(b, readyWorth(g, p, melds, full.slice(0, i).concat(full.slice(i + 1)), u, eye)); }
      }
      u[k]++; t += u[k] * b;
    }
    c[k]--;
  }
  return t;
}
function chooseDiscard(ai, g, p, ids, melds = p.melds, hand = p.hand, noisy = false) {
  const c = R.countsOf(hand), n = g.rule.sets - melds.length, u = unseen(g, p), seen = new Map();
  for (const id of ids) { // keep red fives when a plain five will do
    const k = kindOf(id); if (!seen.has(k) || (g.v === 'jp' && R.RED.includes(seen.get(k)))) seen.set(k, id);
  }
  let cand = [];
  for (const [k, id] of seen) { c[k]--; cand.push({ k, id, b: bestPlan(g, plans(g, p, c, melds, ai), c, n) }); c[k]++; }
  const min = Math.min(...cand.map(x => x.b.s));
  const dora = g.dora.map(t => R.nextDora(kindOf(t))), h = ai.hard, T = ai.T;
  const base = Math.min(...cand.map(x => x.b.sh)); // distance to ready, before value adjustments
  const dist = h > .5 ? base : min;
  const care = (dist >= 2 ? 40 + (T.far - 40) * h : dist >= 1 ? 4 + T.one * h : 1 + T.ready * h) * (1 - .9 * ai.weak) * (1 + h * T.lead * leading(g, p));
  let top = 0;
  if (h && noisy && T.look && g.v !== 'tw') { // no measurable gain in Taiwan's flat scoring
    // expert: compare real outcomes once ready or nearly so
    let near = 9;
    for (const x of cand) { c[x.k]--; x.real = R.shanten(c, n, g.v); c[x.k]++; near = Math.min(near, x.real); }
    if (near <= 1) for (const x of cand) if (x.real === near) {
      const rest = hand.filter(t => t !== x.id);
      x.worth = near === 0 ? readyWorth(g, p, melds, rest, u, ai.eye) : nearWorth(g, p, melds, rest, u, ai.eye); top = Math.max(top, x.worth);
    }
  }
  for (const x of cand) {
    let s = -100 * (x.b.s - min);
    if (top) s = (1 - h) * s + h * (x.worth ? T.look * (x.worth / top - 1) : -T.look * 1.2);
    if (x.b.s - min < 1 && !(top && h > .6)) {
      c[x.k]--;
      for (let k = 0; k < 34; k++) if (u[k] > 0 && c[k] < 4) { c[k]++; if (planShanten(g, x.b.pl, c, n) < x.b.sh) s += u[k]; c[k]--; }
      c[x.k]++;
    }
    const d = h ? h * dangerHard(g, p, x.k, u) + (1 - h) * danger(g, p, x.k, u) : danger(g, p, x.k, u);
    s -= d * care;
    // separate factor: what this opponent has learned about the player
    if (ai.eye && ai.eye.seat !== p.seat) {
      const q = g.players[ai.eye.seat];
      s -= ai.eye.sharp * Math.min(care, T.eye) * root.StyleRead.extra(g, q, x.k, ai.eye.habits, level => dangerHard(g, p, x.k, u, q, level));
    }
    if (dora.includes(x.k)) s -= 6 + T.dora * h;
    if (g.v === 'jp' && R.RED.includes(x.id)) s -= 5 + T.dora * h;
    if (x.k < 27) s -= Math.min(x.k % 9, 8 - x.k % 9) * .3; // let outside tiles go first
    if (noisy && ai.weak) s += (Math.random() + Math.random() + Math.random() - 1.5) * 2 * T.noise * ai.weak; // misjudgement
    x.score = s;
  }
  cand.sort((a, b) => b.score - a.score);
  return cand[0];
}
// Last hand of the match: +1 when first (protect the lead), -1 when last (take risks).
function leading(g, p) {
  if (g.round < g.rounds - 1 || (g.dealer + 1) % 4 !== g.first) return 0;
  const place = g.ranking().indexOf(p.seat);
  return place === 0 ? 1 : place === 3 ? -.6 : 0;
}
// Chosen with test/strength.js.
const TUNE = { eye: 10, look: 80, value: .2, far: 40, call: .6, flush: .2, one: 10, ready: 1.5, dora: 6, lead: .6, noise: 90, miss: .5 };
class AI {
  /* eye: { seat, habits, sharp } - who is being read, their habits, and how sharply (0-1). Leave out for none. */
  constructor(skill = .5, tune, eye) { this.eye = eye && eye.sharp > 0 ? eye : null; this.skill = skill; this.weak = Math.max(0, 1 - 2 * skill); this.hard = Math.max(0, 2 * skill - 1); this.T = Object.assign({}, TUNE, tune); }
  turn(g, p, o) {
    if (o.tsumo) return { type: 'tsumo' };
    const c = R.countsOf(p.hand), n = g.rule.sets - p.melds.length;
    if (o.abort && R.ORPHANS.filter(k => c[k]).length < 11) return { type: 'abort' };
    const now = bestPlan(g, plans(g, p, c, p.melds, this), c, n).s;
    for (const k of o.ankan) {
      const d = c.slice(); d[k] = 0; const ms = p.melds.concat({ type: 'ankan', t: 'k', k });
      if (p.riichi || bestPlan(g, plans(g, p, d, ms, this), d, n - 1).s <= now) return { type: 'ankan', k };
    }
    const threat = g.players.some(q => q !== p && q.riichi);
    if (o.kakan.length && !threat) {
      const d = c.slice(); d[kindOf(o.kakan[0])]--;
      if (bestPlan(g, plans(g, p, d, p.melds, this), d, n).s <= now) return { type: 'kakan', id: o.kakan[0] };
    }
    if (o.discards.length === 1) return { type: 'discard', id: o.discards[0] };
    if (o.riichi.length) { const x = chooseDiscard(this, g, p, o.riichi); if (x) return { type: 'riichi', id: x.id }; }
    return { type: 'discard', id: chooseDiscard(this, g, p, o.discards, p.melds, p.hand, true).id };
  }
  claim(g, p, o) {
    if (o.ron) return { type: 'ron' };
    const c = R.countsOf(p.hand), n = g.rule.sets - p.melds.length, now = bestPlan(g, plans(g, p, c, p.melds, this), c, n);
    if (this.weak && Math.random() < this.weak * this.T.miss) return { type: 'pass' }; // did not notice the call
    if (g.v === 'jp' && g.players.some(q => q !== p && q.riichi) && now.s >= 2) return { type: 'pass' };
    let b = { s: now.s - (g.v === 'jp' && g.menzen(p) ? .9 : .6 + (this.T.call - .6) * this.hard), a: { type: 'pass' } };
    const tryCall = (type, tiles, i) => {
      const hand = p.hand.filter(t => !tiles.includes(t));
      const melds = p.melds.concat({ type, tiles: tiles.concat(o.id) });
      let s;
      if (type === 'kan') { const d = R.countsOf(hand); s = bestPlan(g, plans(g, p, d, melds, this), d, n - 1).s; }
      else s = chooseDiscard(this, g, p, hand, melds, hand).b.s;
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
