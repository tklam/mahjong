/* Tiles, shanten, hand decomposition and scoring for the three rule sets.
   Tile ids: 0-135 are four copies of each kind (id>>2), 136-143 are flowers.
   Kinds: 0-8 characters, 9-17 dots, 18-26 bamboo, 27-30 E S W N, 31 red, 32 green, 33 white, 34-41 flowers. */
(function (root) {
'use strict';
const RED = [16, 52, 88]; // one red five per suit (Japan only)
const kindOf = id => id < 136 ? id >> 2 : 34 + id - 136;
const isHonor = k => k >= 27;
const isTerm = k => k < 27 && (k % 9 === 0 || k % 9 === 8);
const isYao = k => isHonor(k) || isTerm(k);
const suitOf = k => k < 27 ? (k / 9) | 0 : 3;
const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const GREEN = [19, 20, 21, 23, 25, 32];

const VARIANTS = {
  hk: { id: 'hk', name: '香港', en: 'Hong Kong', sets: 4, flowers: true, start: 1000, reserve: 0, multiRon: false },
  jp: { id: 'jp', name: '日本', en: 'Japan', sets: 4, flowers: false, start: 25000, reserve: 0, multiRon: true },
  tw: { id: 'tw', name: '台灣', en: 'Taiwan', sets: 5, flowers: true, start: 5000, reserve: 16, multiRon: true },
};

function countsOf(ids) {
  const c = new Array(34).fill(0);
  for (const id of ids) { const k = kindOf(id); if (k < 34) c[k]++; }
  return c;
}

/* ---------- shanten ---------- */
// For one suit: table[p*6+m] = most partial sets possible with m sets and p heads (-1 = impossible).
const memo = [new Map(), new Map()];
function suitTable(c, from, len, seq) {
  let key = 0;
  for (let i = 0; i < len; i++) key = key * 5 + c[from + i];
  const cache = memo[seq ? 1 : 0];
  let r = cache.get(key);
  if (r) return r;
  r = new Int8Array(12).fill(-1);
  const a = c.slice(from, from + len);
  (function rec(i, m, t, p) {
    while (i < len && !a[i]) i++;
    if (i >= len) { const x = p * 6 + m; if (m < 6 && t > r[x]) r[x] = t; return; }
    if (a[i] >= 3) { a[i] -= 3; rec(i, m + 1, t, p); a[i] += 3; }
    if (a[i] >= 2) {
      a[i] -= 2;
      if (!p) rec(i, m, t, 1);
      rec(i, m, t + 1, p);
      a[i] += 2;
    }
    if (seq) {
      const b = i + 1 < len && a[i + 1], d = i + 2 < len && a[i + 2];
      if (b && d) { a[i]--; a[i + 1]--; a[i + 2]--; rec(i, m + 1, t, p); a[i]++; a[i + 1]++; a[i + 2]++; }
      if (b) { a[i]--; a[i + 1]--; rec(i, m, t + 1, p); a[i]++; a[i + 1]++; }
      if (d) { a[i]--; a[i + 2]--; rec(i, m, t + 1, p); a[i]++; a[i + 2]++; }
    }
    rec(i + 1, m, t, p);
  })(0, 0, 0, 0);
  cache.set(key, r);
  return r;
}
function stdShanten(c, n) {
  let acc = new Int8Array(12).fill(-1); acc[0] = 0;
  const parts = [suitTable(c, 0, 9, true), suitTable(c, 9, 9, true), suitTable(c, 18, 9, true), suitTable(c, 27, 7, false)];
  for (const s of parts) {
    const nx = new Int8Array(12).fill(-1);
    for (let x = 0; x < 12; x++) if (acc[x] >= 0) for (let y = 0; y < 12; y++) if (s[y] >= 0) {
      const p = (x >= 6) + (y >= 6), m = x % 6 + y % 6;
      if (p > 1 || m > 5) continue;
      const z = p * 6 + m, t = acc[x] + s[y];
      if (t > nx[z]) nx[z] = t;
    }
    acc = nx;
  }
  let best = 99;
  for (let x = 0; x < 12; x++) if (acc[x] >= 0) {
    const m = x % 6; if (m > n) continue;
    best = Math.min(best, 2 * (n - m) - Math.min(acc[x], n - m) - (x >= 6 ? 1 : 0));
  }
  return best;
}
function pairsShanten(c) {
  let p = 0, kinds = 0;
  for (const x of c) { if (x) kinds++; if (x >= 2) p++; }
  return 6 - p + Math.max(0, 7 - kinds);
}
function orphanShanten(c) {
  let n = 0, p = 0;
  for (const k of ORPHANS) { if (c[k]) n++; if (c[k] >= 2) p = 1; }
  return 13 - n - p;
}
// n = sets still to be made from the concealed tiles
function shanten(c, n, v) {
  let s = stdShanten(c, n);
  if (n === 4 && v !== 'tw') {
    s = Math.min(s, orphanShanten(c));
    if (v === 'jp') s = Math.min(s, pairsShanten(c));
  }
  return s;
}
function waitsOf(c, n, v) {
  if (shanten(c, n, v) !== 0) return [];
  const w = [];
  for (let k = 0; k < 34; k++) if (c[k] < 4) {
    c[k]++; if (shanten(c, n, v) === -1) w.push(k); c[k]--;
  }
  return w;
}

/* ---------- decomposition ---------- */
function decompose(src, n) {
  const c = src.slice(), out = [];
  for (let h = 0; h < 34; h++) if (c[h] >= 2) {
    c[h] -= 2;
    const sets = [];
    (function rec(i) {
      while (i < 34 && !c[i]) i++;
      if (i >= 34) { if (sets.length === n) out.push({ pair: h, sets: sets.slice() }); return; }
      if (sets.length >= n) return;
      if (c[i] >= 3) { c[i] -= 3; sets.push({ t: 'p', k: i }); rec(i); sets.pop(); c[i] += 3; }
      if (i < 27 && i % 9 < 7 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ t: 'c', k: i }); rec(i); sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
      }
    })(0);
    c[h] += 2;
  }
  return out;
}
const has = (s, k) => s.t === 'c' ? k >= s.k && k <= s.k + 2 : s.k === k;

// Every way to read a winning hand, including which set the winning tile completed.
function forms(x, n) {
  const res = [];
  for (const d of decompose(x.counts, n)) {
    const add = (idx, wait) => {
      const sets = d.sets.map((s, i) => ({ t: s.t, k: s.k, open: false, conc: !(i === idx && !x.tsumo) }));
      for (const m of x.melds) sets.push({ t: m.t, k: m.k, open: m.open, conc: !m.open });
      res.push({ pair: d.pair, sets, wait });
    };
    if (d.pair === x.win) add(-1, 'tanki');
    const seen = new Set();
    d.sets.forEach((s, i) => {
      if (!has(s, x.win) || seen.has(s.t + s.k)) return;
      seen.add(s.t + s.k);
      if (s.t === 'p') return add(i, 'shanpon');
      const o = x.win - s.k, r = s.k % 9;
      add(i, o === 1 ? 'kanchan' : (o === 2 && r === 0) || (o === 0 && r === 6) ? 'penchan' : 'ryanmen');
    });
  }
  return res;
}
const Y = (zh, en, v) => ({ zh, en, v });
const sum = a => a.reduce((t, i) => t + i.v, 0);

/* Shared facts about a complete hand. */
function facts(x, f) {
  const kinds = [];
  x.counts.forEach((n, k) => { if (n) kinds.push(k); });
  for (const m of x.melds) m.t === 'c' ? kinds.push(m.k, m.k + 1, m.k + 2) : kinds.push(m.k);
  const suits = new Set(kinds.filter(k => k < 27).map(suitOf));
  const honors = kinds.some(isHonor);
  const r = { kinds, suits, honors, flush: suits.size === 1 && !honors, half: suits.size === 1 && honors, allHonor: suits.size === 0 };
  if (f) {
    const trips = f.sets.filter(s => s.t !== 'c');
    r.trips = trips; r.chows = f.sets.filter(s => s.t === 'c');
    r.tk = trips.map(s => s.k);
    r.concTrips = trips.filter(s => s.conc).length;
    r.kongs = trips.filter(s => s.t === 'k').length;
    r.dragons = r.tk.filter(k => k >= 31).length;
    r.winds = r.tk.filter(k => k >= 27 && k < 31).length;
    r.dragonPair = f.pair >= 31; r.windPair = f.pair >= 27 && f.pair < 31;
  }
  return r;
}
function nineGates(x) {
  if (x.melds.length) return 0;
  const s = suitOf(x.win); if (s > 2) return 0;
  const c = x.counts.slice(s * 9, s * 9 + 9);
  if (c.reduce((a, b) => a + b, 0) !== 14) return 0;
  const need = [3, 1, 1, 1, 1, 1, 1, 1, 3];
  if (!need.every((q, i) => c[i] >= q)) return 0;
  c[x.win % 9]--;
  return need.every((q, i) => c[i] === q) ? 2 : 1;
}
const WIND = ['東', '南', '西', '北'], WIND_EN = ['East', 'South', 'West', 'North'];
const DRAGON = ['中', '發', '白'], DRAGON_EN = ['Red', 'Green', 'White'];

/* ---------- Hong Kong ---------- */
function flowersHK(x) {
  const a = [], fl = x.flowers;
  if (!fl.length) return [Y('無花', 'No flowers', 1)];
  for (const [base, zh, en] of [[34, '梅蘭菊竹', 'Plant set'], [38, '春夏秋冬', 'Season set']]) {
    if ([0, 1, 2, 3].every(i => fl.includes(base + i))) a.push(Y('一台花 ' + zh, en, 2));
    else if (fl.includes(base + x.seat)) a.push(Y('正花', 'Own flower', 1));
  }
  return a;
}
function situHK(x) {
  const a = [];
  if (x.tsumo) a.push(Y('自摸', 'Self-draw', 1));
  if (x.melds.every(m => !m.open)) a.push(Y('門前清', 'Concealed hand', 1));
  if (x.chankan) a.push(Y('搶槓', 'Robbing a kong', 1));
  if (x.rinshan) a.push(Y('槓上開花', 'Win on kong tile', 1));
  if (x.last) a.push(Y(x.tsumo ? '海底撈月' : '河底撈魚', 'Last tile', 1));
  return a;
}
function scoreHK(x) {
  const CAP = 13, n = 4 - x.melds.length;
  const fin = items => { const t = sum(items); return { items, fan: Math.min(t, CAP), raw: t }; };
  const cand = [];
  const heaven = x.first && x.tsumo ? [x.dealer ? Y('天糊', 'Heavenly hand', 13) : Y('地糊', 'Earthly hand', 13)] : null;
  if (heaven) cand.push(fin(heaven));
  if (n === 4 && orphanShanten(x.counts) === -1) cand.push(fin([Y('十三么', 'Thirteen orphans', 13)]));
  for (const f of forms(x, n)) {
    const q = facts(x, f), a = [];
    if (q.kongs === 4) a.push(Y('十八羅漢', 'Four kongs', 13));
    if (q.winds === 4) a.push(Y('大四喜', 'Big four winds', 13));
    if (q.trips.length === 4 && q.kinds.every(isTerm)) a.push(Y('清么九', 'All terminals', 13));
    if (a.length) { cand.push(fin(a)); continue; }
    if (nineGates(x)) { cand.push(fin([Y('九子連環', 'Nine gates', 10), ...flowersHK(x), ...situHK(x)])); continue; }
    if (q.trips.length === 4 && q.concTrips === 4) a.push(Y('坎坎糊', 'Four concealed pungs', 8));
    else if (q.trips.length === 4 && !q.allHonor) a.push(Y('對對糊', 'All pungs', 3));
    else if (q.chows.length === 4) a.push(Y('平糊', 'All chows', 1));
    if (q.allHonor) a.push(Y('字一色', 'All honors', 10));
    else if (q.flush) a.push(Y('清一色', 'Full flush', 7));
    else if (q.half) a.push(Y('混一色', 'Half flush', 3));
    if (q.trips.length === 4 && !q.allHonor && q.kinds.every(isYao)) a.push(Y('花么九', 'Mixed terminals', 1));
    if (q.dragons === 3) a.push(Y('大三元', 'Big three dragons', 8));
    else {
      if (q.dragons === 2 && q.dragonPair) a.push(Y('小三元', 'Small three dragons', 3));
      for (const k of q.tk) if (k >= 31) a.push(Y('番子 ' + DRAGON[k - 31], DRAGON_EN[k - 31] + ' dragon', 1));
    }
    if (q.winds === 3 && q.windPair) a.push(Y('小四喜', 'Small four winds', 6));
    if (q.tk.includes(27 + x.round)) a.push(Y('圈風 ' + WIND[x.round], 'Round wind', 1));
    if (q.tk.includes(27 + x.seat)) a.push(Y('門風 ' + WIND[x.seat], 'Seat wind', 1));
    cand.push(fin([...a, ...flowersHK(x), ...situHK(x)]));
  }
  const b = best(cand, r => r.raw);
  if (!b || b.fan < x.minFan) return null;
  b.base = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384][b.fan];
  b.label = b.fan + ' 番'; b.labelEn = b.fan + ' fan' + (b.raw >= CAP ? ' (limit)' : '');
  return b;
}
function best(list, val) {
  let b = null;
  for (const r of list) if (!b || val(r) > val(b)) b = r;
  return b;
}

/* ---------- Taiwan ---------- */
function scoreTW(x) {
  const n = 5 - x.melds.length, cand = [];
  const before = x.counts.slice(); before[x.win]--;
  const waits = waitsOf(before, n, 'tw');
  const menzen = x.melds.every(m => !m.open);
  for (const f of forms(x, n)) {
    const q = facts(x, f), a = [];
    const single = waits.length === 1 && f.wait !== 'ryanmen' && f.wait !== 'shanpon';
    const heaven = x.first && x.tsumo;
    if (heaven) a.push(x.dealer ? Y('天胡', 'Heavenly hand', 16) : Y('地胡', 'Earthly hand', 16));
    else {
      if (menzen) a.push(Y('門清', 'Concealed hand', 1));
      if (x.tsumo) a.push(Y('自摸', 'Self-draw', 1));
      if (menzen && x.tsumo) a.push(Y('不求人', 'Fully self-made', 1));
      if (x.melds.length === 5 && x.melds.every(m => m.open)) a.push(x.tsumo ? Y('半求', 'All called, self-draw', 1) : Y('全求人', 'All called', 2));
      else if (single) a.push(Y('獨聽', 'Single wait', 1));
    }
    if (x.chankan) a.push(Y('搶槓', 'Robbing a kong', 1));
    if (x.rinshan) a.push(Y('槓上開花', 'Win on kong tile', 1));
    if (x.last) a.push(Y(x.tsumo ? '海底撈月' : '河底撈魚', 'Last tile', 1));
    if (q.chows.length === 5 && !q.honors && !x.flowers.length && !x.tsumo && f.wait === 'ryanmen' && waits.length > 1) a.push(Y('平胡', 'Plain chow hand', 2));
    if (q.concTrips >= 3) a.push([Y('三暗刻', 'Three concealed pungs', 2), Y('四暗刻', 'Four concealed pungs', 5), Y('五暗刻', 'Five concealed pungs', 8)][q.concTrips - 3]);
    if (q.trips.length === 5) a.push(Y('碰碰胡', 'All pungs', 4));
    if (q.allHonor) a.push(Y('字一色', 'All honors', 16));
    else if (q.flush) a.push(Y('清一色', 'Full flush', 8));
    else if (q.half) a.push(Y('混一色', 'Half flush', 4));
    if (q.dragons === 3) a.push(Y('大三元', 'Big three dragons', 8));
    else if (q.dragons === 2 && q.dragonPair) a.push(Y('小三元', 'Small three dragons', 4));
    else for (const k of q.tk) if (k >= 31) a.push(Y('三元牌 ' + DRAGON[k - 31], DRAGON_EN[k - 31] + ' dragon', 1));
    if (q.winds === 4) a.push(Y('大四喜', 'Big four winds', 16));
    else if (q.winds === 3 && q.windPair) a.push(Y('小四喜', 'Small four winds', 8));
    else {
      if (q.tk.includes(27 + x.round)) a.push(Y('圈風 ' + WIND[x.round], 'Round wind', 1));
      if (q.tk.includes(27 + x.seat)) a.push(Y('門風 ' + WIND[x.seat], 'Seat wind', 1));
    }
    for (const base of [34, 38]) {
      if ([0, 1, 2, 3].every(i => x.flowers.includes(base + i))) a.push(Y('花槓', 'Flower kong', 2));
      else if (x.flowers.includes(base + x.seat)) a.push(Y('正花', 'Own flower', 1));
    }
    cand.push({ items: a, tai: sum(a) });
  }
  const b = best(cand, r => r.tai);
  if (!b) return null;
  b.label = b.tai + ' 台'; b.labelEn = b.tai + ' tai';
  return b;
}

/* ---------- Japan ---------- */
const nextDora = k => k < 27 ? ((k / 9) | 0) * 9 + (k % 9 + 1) % 9 : k < 31 ? 27 + (k - 26) % 4 : [33, 31, 32][k - 31]; // white > green > red > white
function scoreJP(x) {
  const n = 4 - x.melds.length, menzen = x.melds.every(m => !m.open), cand = [];
  const all = x.counts.slice();
  for (const m of x.melds) {
    if (m.t === 'c') { all[m.k]++; all[m.k + 1]++; all[m.k + 2]++; } else all[m.k] += m.t === 'k' ? 4 : 3;
  }
  const situ = [];
  if (x.riichi === 2) situ.push(Y('兩立直', 'Double riichi', 2)); else if (x.riichi) situ.push(Y('立直', 'Riichi', 1));
  if (x.ippatsu) situ.push(Y('一発', 'Ippatsu', 1));
  if (menzen && x.tsumo) situ.push(Y('門前清自摸和', 'Menzen tsumo', 1));
  if (x.rinshan) situ.push(Y('嶺上開花', 'Rinshan kaihou', 1));
  else if (x.last) situ.push(x.tsumo ? Y('海底摸月', 'Haitei raoyue', 1) : Y('河底撈魚', 'Houtei raoyui', 1));
  if (x.chankan) situ.push(Y('槍槓', 'Chankan', 1));
  const sumDora = list => list.reduce((t, k) => t + all[nextDora(k)], 0);
  const bonus = [];
  const d = sumDora(x.dora || []), u = x.riichi ? sumDora(x.ura || []) : 0;
  if (d) bonus.push(Y('寶牌', 'Dora', d));
  if (x.red) bonus.push(Y('赤寶牌', 'Red dora', x.red));
  if (u) bonus.push(Y('裏寶牌', 'Ura dora', u));
  const heaven = x.first && x.tsumo ? [x.dealer ? Y('天和', 'Tenhou', 1) : Y('地和', 'Chiihou', 1)] : [];
  const yakuman = items => { items = [...heaven, ...items]; return { items, yakuman: sum(items), han: 13 * sum(items), fu: 0 }; };
  const normal = (items, fu) => {
    if (heaven.length) return yakuman([]);
    if (!items.length) return null;
    const a = [...items, ...bonus]; return { items: a, yakuman: 0, han: sum(a), fu };
  };
  const q0 = facts(x);
  const colour = () => q0.flush ? [Y('清一色', 'Chinitsu', menzen ? 6 : 5)] : q0.half ? [Y('混一色', 'Honitsu', menzen ? 3 : 2)] : [];
  if (n === 4 && orphanShanten(x.counts) === -1)
    cand.push(yakuman([x.counts[x.win] === 2 ? Y('國士無雙十三面', 'Kokushi, 13-sided', 2) : Y('國士無雙', 'Kokushi musou', 1)]));
  if (n === 4 && pairsShanten(x.counts) === -1) {
    if (q0.allHonor) cand.push(yakuman([Y('字一色', 'Tsuuiisou', 1)]));
    else {
      const a = [...situ, Y('七對子', 'Chiitoitsu', 2)];
      if (q0.kinds.every(k => !isYao(k))) a.push(Y('斷么九', 'Tanyao', 1));
      if (q0.kinds.every(isYao)) a.push(Y('混老頭', 'Honroutou', 2));
      cand.push(normal([...a, ...colour()], 25));
    }
  }
  for (const f of forms(x, n)) {
    const q = facts(x, f), ym = [];
    if (q.concTrips === 4) ym.push(f.wait === 'tanki' ? Y('四暗刻單騎', 'Suuankou tanki', 2) : Y('四暗刻', 'Suuankou', 1));
    if (q.dragons === 3) ym.push(Y('大三元', 'Daisangen', 1));
    if (q.allHonor) ym.push(Y('字一色', 'Tsuuiisou', 1));
    if (q.winds === 4) ym.push(Y('大四喜', 'Daisuushii', 2)); else if (q.winds === 3 && q.windPair) ym.push(Y('小四喜', 'Shousuushii', 1));
    if (q.kinds.every(isTerm)) ym.push(Y('清老頭', 'Chinroutou', 1));
    if (q.kinds.every(k => GREEN.includes(k))) ym.push(Y('綠一色', 'Ryuuiisou', 1));
    if (q.kongs === 4) ym.push(Y('四槓子', 'Suukantsu', 1));
    const ng = nineGates(x);
    if (ng) ym.push(ng === 2 ? Y('純正九蓮寶燈', 'Junsei chuuren', 2) : Y('九蓮寶燈', 'Chuuren poutou', 1));
    if (ym.length) { cand.push(yakuman(ym)); continue; }

    const a = situ.slice(), valuePair = (f.pair >= 31 ? 2 : 0) + (f.pair === 27 + x.seat ? 2 : 0) + (f.pair === 27 + x.round ? 2 : 0);
    const pinfu = menzen && q.chows.length === 4 && !valuePair && f.wait === 'ryanmen';
    if (pinfu) a.push(Y('平和', 'Pinfu', 1));
    if (q.kinds.every(k => !isYao(k))) a.push(Y('斷么九', 'Tanyao', 1));
    if (menzen) {
      const cc = {}; q.chows.forEach(s => cc[s.k] = (cc[s.k] || 0) + 1);
      const dup = Object.values(cc).reduce((t, v) => t + (v >> 1), 0);
      if (dup === 2) a.push(Y('二盃口', 'Ryanpeikou', 3)); else if (dup === 1) a.push(Y('一盃口', 'Iipeikou', 1));
    }
    for (const k of q.tk) {
      if (k >= 31) a.push(Y('役牌 ' + DRAGON[k - 31], 'Yakuhai', 1));
      if (k === 27 + x.round) a.push(Y('場風 ' + WIND[x.round], 'Round wind', 1));
      if (k === 27 + x.seat) a.push(Y('自風 ' + WIND[x.seat], 'Seat wind', 1));
    }
    const ck = q.chows.map(s => s.k);
    if ([0, 9, 18].some(s => [0, 3, 6].every(o => ck.includes(s + o)))) a.push(Y('一氣通貫', 'Ittsuu', menzen ? 2 : 1));
    if (ck.some(k => k < 9 && ck.includes(k + 9) && ck.includes(k + 18))) a.push(Y('三色同順', 'Sanshoku doujun', menzen ? 2 : 1));
    if (q.tk.some(k => k < 9 && q.tk.includes(k + 9) && q.tk.includes(k + 18))) a.push(Y('三色同刻', 'Sanshoku doukou', 2));
    if (q.trips.length === 4) a.push(Y('對對和', 'Toitoi', 2));
    if (q.concTrips === 3) a.push(Y('三暗刻', 'Sanankou', 2));
    if (q.kongs === 3) a.push(Y('三槓子', 'Sankantsu', 2));
    if (q.dragons === 2 && q.dragonPair) a.push(Y('小三元', 'Shousangen', 2));
    if (q.kinds.every(isYao)) a.push(Y('混老頭', 'Honroutou', 2));
    else if (isYao(f.pair) && f.sets.every(s => s.t === 'c' ? s.k % 9 === 0 || s.k % 9 === 6 : isYao(s.k)))
      a.push(q.honors ? Y('混全帶么九', 'Chanta', menzen ? 2 : 1) : Y('純全帶么九', 'Junchan', menzen ? 3 : 2));
    a.push(...colour());

    let fu = 20;
    if (pinfu && x.tsumo) fu = 20;
    else {
      if (menzen && !x.tsumo) fu += 10;
      if (x.tsumo) fu += 2;
      if (f.wait === 'tanki' || f.wait === 'kanchan' || f.wait === 'penchan') fu += 2;
      fu += valuePair;
      for (const s of q.trips) fu += 2 * (isYao(s.k) ? 2 : 1) * (s.conc ? 2 : 1) * (s.t === 'k' ? 4 : 1);
      if (fu === 20) fu = 30; // open hand with no fu
      fu = Math.ceil(fu / 10) * 10;
    }
    cand.push(normal(a, fu));
  }
  const pts = r => jpBase(r);
  const b = best(cand.filter(Boolean), r => pts(r) * 1000 + r.han);
  if (!b) return null;
  b.base = pts(b);
  const names = { 2000: ['滿貫', 'Mangan'], 3000: ['跳滿', 'Haneman'], 4000: ['倍滿', 'Baiman'], 6000: ['三倍滿', 'Sanbaiman'], 8000: ['役滿', 'Yakuman'] };
  const nm = b.yakuman ? [(b.yakuman > 1 ? b.yakuman + '倍' : '') + '役滿', b.yakuman > 1 ? b.yakuman + '× yakuman' : 'Yakuman'] : names[b.base];
  b.label = b.yakuman ? nm[0] : `${b.han} 飜 ${b.fu} 符` + (nm ? ' ' + nm[0] : '');
  b.labelEn = b.yakuman ? nm[1] : `${b.han} han ${b.fu} fu` + (nm ? ', ' + nm[1] : '');
  return b;
}
function jpBase(r) {
  if (r.yakuman) return 8000 * r.yakuman;
  if (r.han >= 13) return 8000;
  if (r.han >= 11) return 6000;
  if (r.han >= 8) return 4000;
  if (r.han >= 6) return 3000;
  return Math.min(2000, r.fu * 2 ** (2 + r.han));
}
const score = (v, x) => v === 'hk' ? scoreHK(x) : v === 'tw' ? scoreTW(x) : scoreJP(x);

/* Points each seat pays or receives for one win. o: {winner, from (-1 = self-draw), dealer, honba, sticks} */
function payments(v, r, o) {
  const d = [0, 0, 0, 0], up = n => Math.ceil(n / 100) * 100;
  const pay = (s, n) => { d[s] -= n; d[o.winner] += n; };
  for (let s = 0; s < 4; s++) {
    if (s === o.winner || (o.from >= 0 && s !== o.from)) continue;
    if (v === 'hk') pay(s, r.base * (o.from >= 0 ? 2 : 1));
    else if (v === 'tw') {
      const extra = s === o.dealer || o.winner === o.dealer ? 1 + 2 * o.honba : 0;
      pay(s, 100 + 20 * (r.tai + extra));
    } else if (o.from >= 0) pay(s, up(r.base * (o.winner === o.dealer ? 6 : 4)) + 300 * o.honba);
    else pay(s, up(r.base * (o.winner === o.dealer || s === o.dealer ? 2 : 1)) + 100 * o.honba);
  }
  d[o.winner] += 1000 * (o.sticks || 0);
  return d;
}

root.Rules = { VARIANTS, RED, WIND, WIND_EN, ORPHANS, kindOf, countsOf, isHonor, isTerm, isYao, suitOf, shanten, stdShanten, waitsOf, decompose, score, payments, nextDora };
})(typeof globalThis !== 'undefined' ? globalThis : window);
