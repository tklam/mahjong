/* What the table has learned about one player's habits, from public information only:
   discards, calls, riichi and hands shown when they win. Old hands fade, so a changed style is noticed. */
(function (root) {
'use strict';
const R = root.Rules, kindOf = R.kindOf;
const FADE = .985; // per hand: about the last 65 hands count
// How often an ordinary player shows each habit (measured with test/habits.js base), so only excess counts.
const USUAL = { hk: { hoard: .34, open: .14, fold: .04, win: .19, openPay: .56 }, jp: { hoard: .25, open: .18, fold: .58, win: .19, openPay: 1.1 }, tw: { hoard: .27, open: .83, fold: .08, win: .22, openPay: .08 } };
const blank = () => ({ hands: 0, full: 0, hoard: 0, open: 0, win: 0, openWin: 0, openPay: 0, threat: 0, safe: 0 });
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// Suit this player seems to be saving, judged by what they have not discarded. -1 if none.
function hoarding(q) {
  if (q.river.length < 6) return -1;
  const n = [0, 0, 0];
  for (const r of q.river) { const k = kindOf(r.id); if (k < 27) n[R.suitOf(k)]++; }
  const s = n.indexOf(Math.min(...n)), rest = n[0] + n[1] + n[2] - n[s];
  return n[s] === 0 && rest >= 4 || n[s] === 1 && rest >= 8 ? s : -1;
}
class Style {
  constructor(saved) { this.d = Object.assign(blank(), saved); }
  /* Call after each discard by `seat`: did they play safe against a visible threat? */
  discard(g, seat, id) {
    const p = g.players[seat], k = kindOf(id); if (p.riichi) return;
    for (const q of g.players) if (q !== p && (q.riichi || q.melds.filter(m => m.type !== 'ankan').length >= g.rule.sets - 1)) {
      const last = q.riichi ? q.riichiAt : q.river.length ? q.river[q.river.length - 1].n : 0, me = p.river[p.river.length - 1];
      const safe = g.players.some(o => o.river.some(r => r !== me && kindOf(r.id) === k && r.n > last)) || (g.v === 'jp' && q.river.some(r => kindOf(r.id) === k));
      this.d.threat++; if (safe) this.d.safe++;
    }
  }
  result(g, seat, res) {
    const d = this.d, p = g.players[seat]; for (const k in d) d[k] *= FADE;
    d.hands++;
    if (p.river.length >= 6) { d.full++; if (hoarding(p) >= 0) d.hoard++; }
    const open = p.melds.some(m => m.type !== 'ankan'); if (open) d.open++;
    const w = res.type === 'win' && res.wins.find(w => w.seat === seat);
    if (w) { d.win++; if (open) { d.openWin++; d.openPay += Math.log2(Math.max(1, w.deltas[seat]) / { hk: 16, jp: 2000, tw: 160 }[g.v]); } }
  }
  /* Habits as numbers. Each is pulled towards "ordinary" until there is enough evidence. */
  read(v) {
    const d = this.d, u = USUAL[v], rate = (hit, of, usual, prior) => (hit + usual * prior) / (of + prior);
    return {
      hands: d.hands, trust: d.hands / (d.hands + 25),
      hoard: rate(d.hoard, d.full, u.hoard, 15), open: rate(d.open, d.hands, u.open, 15), fold: rate(d.safe, d.threat, u.fold, 30), win: rate(d.win, d.hands, u.win, 30),
      openPay: rate(d.openPay, d.openWin, u.openPay, 8), usual: u,
    };
  }
}
/* Extra danger of discarding k against the player being read. Added to the normal defence.
   tileRisk(threat) is the normal per-tile risk at a given threat level. */
function extra(g, q, k, m, tileRisk) {
  const open = q.melds.filter(x => x.type !== 'ankan'), late = clamp(q.river.length / 12), s = hoarding(q);
  let d = 0;
  const flush = clamp((m.hoard - m.usual.hoard) / .5); // chases one suit more than most
  if (s >= 0 && flush && !q.riichi) d += flush * late * (k >= 27 ? 1.5 : R.suitOf(k) === s ? 5 : -1.5);
  let threat = clamp((m.win - m.usual.win) / .15, -1, 1) * .15;                          // wins more or less often than most
  if (open.length) threat += clamp(m.openPay - m.usual.openPay, -1, 2) * .1 * open.length; // calls that usually mean a big or cheap hand
  if (!q.riichi && threat) d += tileRisk(threat * late);
  return d * m.trust;
}
/* How likely they are to discard k into a waiting hand, relative to an ordinary player (1). */
function feeds(g, q, k, m) {
  const s = hoarding(q), flush = clamp((m.hoard - m.usual.hoard) / .5);
  let f = 1;
  if (s >= 0 && flush && k < 27) f += flush * (R.suitOf(k) === s ? -.6 : .8);
  return 1 + (f - 1) * m.trust;
}
root.Style = Style; root.StyleRead = { extra, feeds, hoarding };
})(typeof globalThis !== 'undefined' ? globalThis : window);
