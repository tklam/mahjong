/* Match and hand flow. Agents decide; `emit` lets the UI redraw and pace the game. */
(function (root) {
'use strict';
const R = root.Rules, kindOf = R.kindOf;
const byKind = (a, b) => kindOf(a) - kindOf(b) || a - b;

class Game {
  constructor(opts, agents, emit) {
    this.v = opts.variant; this.rule = R.VARIANTS[this.v];
    this.minFan = opts.minFan ?? 3; this.rounds = opts.rounds ?? 1;
    this.agents = agents; this.emit = emit || (() => {});
    this.rand = opts.rand || Math.random;
    this.scores = [0, 0, 0, 0].map(() => this.rule.start);
    this.first = opts.first ?? Math.floor(this.rand() * 4);
    this.dealer = this.first; this.round = 0; this.honba = 0; this.sticks = 0; this.handNo = 1; this.over = false;
    if (opts.resume) Object.assign(this, opts.resume, { scores: opts.resume.scores.slice() });
  }
  snapshot() {
    const { v, minFan, rounds, first, dealer, round, honba, sticks, handNo } = this;
    return { variant: v, minFan, rounds, resume: { scores: this.scores.slice(), first, dealer, round, honba, sticks, handNo } };
  }
  seatWind(s) { return (s - this.dealer + 4) % 4; }
  get left() { return Math.max(0, this.wall.length - this.rule.reserve); }

  async playMatch() {
    while (!this.over) {
      this.deal();
      await this.emit('start');
      this.dealerWas = this.dealer;
      const res = await this.playHand();
      this.result = res;
      for (let i = 0; i < 4; i++) this.scores[i] += res.deltas[i];
      this.advance(res);
      await this.emit('result', res);
      this.handNo++;
    }
    if (this.v === 'jp' && this.sticks) { this.scores[this.ranking()[0]] += this.sticks * 1000; this.sticks = 0; }
    await this.emit('end', this.ranking());
  }
  ranking() { return [0, 1, 2, 3].sort((a, b) => this.scores[b] - this.scores[a] || (a - this.first + 4) % 4 - (b - this.first + 4) % 4); }

  advance(res) {
    const jp = this.v === 'jp', top = this.ranking()[0], lastHand = this.round >= this.rounds - 1 && (this.dealer + 1) % 4 === this.first;
    const won = res.type === 'win' && res.wins.some(w => w.seat === this.dealer);
    const keep = won || (res.type === 'draw' && (!jp || res.abort || res.tenpai[this.dealer]));
    if (res.type === 'win') this.sticks = 0;
    if (keep) this.honba++;
    else {
      this.honba = jp && res.type === 'draw' ? this.honba + 1 : 0;
      this.dealer = (this.dealer + 1) % 4;
      if (this.dealer === this.first) this.round++;
    }
    if (!jp) { this.over = this.round >= this.rounds; return; }
    const reached = this.scores[top] >= 30000;
    if (this.scores.some(s => s < 0)) this.over = true;                       // someone went below zero
    else if (keep) this.over = lastHand && !res.abort && reached && top === this.dealer; // dealer stops while leading
    else if (this.round >= this.rounds) this.over = reached || this.round > this.rounds; // extra round until 30,000
  }

  deal() {
    const n = this.rule.flowers ? 144 : 136, w = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; }
    this.wall = w; this.result = null; this.calls = 0; this.kans = []; this.pendingDora = 0; this.turn = this.dealer;
    this.lastDiscard = null; this.doraN = 1; this.discards = 0; this.dead = [];
    if (this.v === 'jp') this.dead = w.splice(-14); // 0-3 kong tiles, 4-8 indicators, 9-13 ura
    this.players = [0, 1, 2, 3].map(seat => ({ seat, hand: [], melds: [], river: [], flowers: [], riichi: 0, ippatsu: false, furiten: false, temp: false, waits: [], drawn: null, turns: 0 }));
    const size = this.rule.sets * 3 + 1;
    for (let i = 0; i < 4; i++) this.players[(this.dealer + i) % 4].hand = w.splice(0, size);
    for (let i = 0; i < 4; i++) {
      const p = this.players[(this.dealer + i) % 4];
      let x; while ((x = p.hand.findIndex(t => t >= 136)) >= 0) { p.flowers.push(p.hand[x]); p.hand[x] = this.wall.pop(); }
      p.hand.sort(byKind); this.updateWaits(p);
    }
  }
  get dora() { return this.v === 'jp' ? this.dead.slice(4, 4 + this.doraN) : []; }
  get ura() { return this.v === 'jp' ? this.dead.slice(9, 9 + this.doraN) : []; }
  need(p) { return this.rule.sets - p.melds.length; }
  menzen(p) { return p.melds.every(m => m.type === 'ankan'); }
  updateWaits(p) { p.waits = R.waitsOf(R.countsOf(p.hand), this.need(p), this.v); }
  isFuriten(p) { return this.v === 'jp' && (p.furiten || p.temp || p.waits.some(k => p.river.some(r => kindOf(r.id) === k))); }

  /* Score a possible win. `hand` excludes the winning tile. `flags.guess` leaves out the hidden ura dora. */
  winInfo(p, id, tsumo, flags = {}, hand = null) {
    hand = hand || (tsumo ? p.hand.filter(t => t !== id) : p.hand);
    const counts = R.countsOf(hand); counts[kindOf(id)]++;
    if (R.shanten(counts, this.need(p), this.v) !== -1) return null;
    const every = hand.concat(id, ...p.melds.map(m => m.tiles));
    return R.score(this.v, {
      counts, win: kindOf(id), tsumo, minFan: this.minFan,
      melds: p.melds.map(m => ({ t: m.type === 'chi' ? 'c' : m.type === 'pon' ? 'p' : 'k', k: Math.min(...m.tiles.map(kindOf)), open: m.type !== 'ankan' })),
      seat: this.seatWind(p.seat), round: this.round % 4, dealer: p.seat === this.dealer,
      flowers: p.flowers.map(kindOf), riichi: p.riichi, ippatsu: p.ippatsu,
      last: this.left === 0 && !flags.rinshan, rinshan: !!flags.rinshan, chankan: !!flags.chankan,
      first: tsumo && !this.calls && p.turns === 0 && !flags.rinshan,
      dora: this.dora.map(kindOf), ura: flags.guess ? [] : this.ura.map(kindOf), red: this.v === 'jp' ? every.filter(t => R.RED.includes(t)).length : 0,
    });
  }
  canKan() { return this.left > 0 && (this.v !== 'jp' || this.kans.length < 4); }

  async takeTile(p, tail) {
    for (;;) {
      if (!this.left) return null;
      let id;
      if (tail && this.v === 'jp') { id = this.dead[this.kans.length - 1]; this.wall.pop(); }
      else id = tail ? this.wall.pop() : this.wall.shift();
      if (id < 136) { p.hand.push(id); p.drawn = id; return id; }
      p.flowers.push(id); tail = true;
      await this.emit('flower', { seat: p.seat, id });
    }
  }
  turnOptions(p, flags) {
    const o = { kind: 'turn', discards: p.hand.slice(), tsumo: null, ankan: [], kakan: [], riichi: [], abort: false };
    const c = R.countsOf(p.hand), jp = this.v === 'jp';
    if (p.drawn === null) { // just called: no swap-calling in Japan
      if (jp) { const ok = p.hand.filter(t => !flags.forbid.includes(kindOf(t))); if (ok.length) o.discards = ok; }
      return o;
    }
    o.tsumo = this.winInfo(p, p.drawn, true, flags);
    if (this.canKan()) {
      for (let k = 0; k < 34; k++) if (c[k] === 4) {
        if (p.riichi) { // only if the wait does not change
          if (kindOf(p.drawn) !== k) continue;
          const d = c.slice(); d[k] = 0;
          if (R.waitsOf(d, this.need(p) - 1, 'jp').join() !== p.waits.join()) continue;
        }
        o.ankan.push(k);
      }
      if (!p.riichi) for (const m of p.melds) if (m.type === 'pon') { const t = p.hand.find(t => kindOf(t) === kindOf(m.tiles[0])); if (t !== undefined) o.kakan.push(t); }
    }
    if (p.riichi) { o.discards = [p.drawn]; return o; }
    if (jp) {
      if (this.menzen(p) && this.scores[p.seat] >= 1000 && this.left >= 4 && R.shanten(c, this.need(p), 'jp') <= 0)
        o.riichi = p.hand.filter(t => { const k = kindOf(t); c[k]--; const w = R.waitsOf(c, this.need(p), 'jp').length; c[k]++; return w; });
      o.abort = !this.calls && p.turns === 0 && R.ORPHANS.filter(k => c[k]).length >= 9;
    }
    return o;
  }
  claimOptions(p, id, from, chankan) {
    const k = kindOf(id), o = { kind: 'claim', id, from, ron: null, kan: null, pon: [], chi: [] };
    if (p.waits.includes(k) && !this.isFuriten(p)) o.ron = this.winInfo(p, id, false, { chankan });
    if (!chankan && !p.riichi && this.left > 0) {
      const same = p.hand.filter(t => kindOf(t) === k), red = t => this.v === 'jp' && R.RED.includes(t);
      if (same.length >= 2) {
        const seen = new Set();
        for (let i = 0; i < same.length; i++) for (let j = i + 1; j < same.length; j++) {
          const key = red(same[i]) + red(same[j]); if (!seen.has(key)) { seen.add(key); o.pon.push([same[i], same[j]]); }
        }
      }
      if (same.length === 3 && this.canKan()) o.kan = same;
      if (k < 27 && (from + 1) % 4 === p.seat) for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
        const r = k % 9; if (r + a < 0 || r + b > 8) continue;
        const pick = q => { const m = new Map(); p.hand.forEach(t => { if (kindOf(t) === q) m.set(red(t), t); }); return [...m.values()]; };
        for (const x of pick(k + a)) for (const y of pick(k + b)) o.chi.push([x, y]);
      }
    }
    return o.ron || o.kan || o.pon.length || o.chi.length ? o : null;
  }
  async askClaims(id, from, chankan) {
    const asks = [];
    for (let i = 1; i < 4; i++) {
      const p = this.players[(from + i) % 4], o = this.claimOptions(p, id, from, chankan);
      if (o) asks.push(Promise.resolve(this.agents[p.seat].claim(this, p, o)).then(a => ({ p, o, a: a || { type: 'pass' } })));
    }
    const got = await Promise.all(asks);
    let rons = got.filter(g => g.a.type === 'ron' && g.o.ron);
    if (rons.length && !this.rule.multiRon) rons = rons.slice(0, 1); // Hong Kong: nearest player only
    if (this.v === 'jp') for (const p of this.players) if (p.seat !== from && p.waits.includes(kindOf(id)) && !rons.some(r => r.p === p)) { p.temp = true; if (p.riichi) p.furiten = true; }
    return { rons, call: got.find(g => g.a.type === 'kan' || g.a.type === 'pon') || got.find(g => g.a.type === 'chi') };
  }
  finishWin(list, from) { // list: [{p, info, id}]
    const deltas = [0, 0, 0, 0];
    const wins = list.map(({ p, info, id }, i) => {
      const d = R.payments(this.v, info, { winner: p.seat, from, dealer: this.dealer, honba: this.v === 'jp' && i ? 0 : this.honba, sticks: i ? 0 : this.sticks });
      d.forEach((n, s) => deltas[s] += n);
      const extra = this.v === 'tw' && (p.seat === this.dealer || from === this.dealer || from < 0) ? 1 + 2 * this.honba : 0;
      return { seat: p.seat, from, info, id, deltas: d, dealerTai: extra, ura: p.riichi ? this.ura : [] };
    });
    return { type: 'win', wins, deltas };
  }
  draw(reason, en, abort) {
    const deltas = [0, 0, 0, 0], tenpai = this.players.map(p => p.waits.length > 0);
    let nagashi = [];
    if (this.v === 'jp' && !abort) {
      nagashi = this.players.filter(p => p.river.length && p.river.every(r => R.isYao(kindOf(r.id)) && !r.taken)).map(p => p.seat);
      if (nagashi.length) for (const s of nagashi) R.payments('jp', { base: 2000 }, { winner: s, from: -1, dealer: this.dealer, honba: 0 }).forEach((n, i) => deltas[i] += n);
      else { const n = tenpai.filter(Boolean).length; if (n > 0 && n < 4) tenpai.forEach((t, i) => deltas[i] = t ? 3000 / n : -3000 / (4 - n)); }
      if (nagashi.length) { reason = '流局滿貫'; en = 'Nagashi mangan'; }
    }
    return { type: 'draw', reason, en, abort: !!abort, deltas, tenpai };
  }
  addMeld(p, type, tiles, called, from) {
    p.hand = p.hand.filter(t => !tiles.includes(t));
    p.melds.push({ type, tiles: tiles.slice().sort(byKind), called, from }); this.calls++;
    this.players.forEach(q => q.ippatsu = false);
  }
  flipDora() { while (this.pendingDora) { this.pendingDora--; this.doraN++; } }

  async playHand() {
    let p = this.players[this.dealer], flags = { forbid: [] }, draw = true, tail = false;
    for (;;) {
      this.turn = p.seat;
      if (draw) {
        p.drawn = null; if (!p.riichi) p.temp = false;
        if (await this.takeTile(p, tail) === null) return this.draw('流局', 'Exhaustive draw');
        await this.emit('draw', { seat: p.seat });
      } else p.drawn = null;
      const o = this.turnOptions(p, flags);
      const a = await this.agents[p.seat].turn(this, p, o);

      if (a.type === 'tsumo' && o.tsumo) { await this.emit('call', { seat: p.seat, call: 'tsumo' }); return this.finishWin([{ p, info: o.tsumo, id: p.drawn }], -1); }
      if (a.type === 'abort' && o.abort) return this.draw('九種九牌', 'Nine terminals', true);
      if (a.type === 'ankan' && o.ankan.includes(a.k)) {
        this.addMeld(p, 'ankan', p.hand.filter(t => kindOf(t) === a.k), null, p.seat);
        this.flipDora(); this.kans.push(p.seat); if (this.v === 'jp') this.doraN++;
        p.hand.sort(byKind); this.updateWaits(p);
        await this.emit('call', { seat: p.seat, call: 'kan' });
        draw = tail = true; flags = { rinshan: true, forbid: [] }; continue;
      }
      if (a.type === 'kakan' && o.kakan.includes(a.id)) {
        const m = p.melds.find(m => m.type === 'pon' && kindOf(m.tiles[0]) === kindOf(a.id));
        p.hand = p.hand.filter(t => t !== a.id); p.hand.sort(byKind); p.drawn = null;
        await this.emit('call', { seat: p.seat, call: 'kan' });
        const { rons } = await this.askClaims(a.id, p.seat, true);
        if (rons.length) { for (const r of rons) await this.emit('call', { seat: r.p.seat, call: 'ron' }); return this.finishWin(rons.map(r => ({ p: r.p, info: r.o.ron, id: a.id })), p.seat); }
        m.type = 'kakan'; m.tiles.push(a.id); m.added = a.id; this.calls++;
        this.players.forEach(q => q.ippatsu = false);
        this.flipDora(); this.kans.push(p.seat); if (this.v === 'jp') this.pendingDora++;
        this.updateWaits(p);
        draw = tail = true; flags = { rinshan: true, forbid: [] }; continue;
      }

      // discard
      const riichi = a.type === 'riichi' && o.riichi.includes(a.id);
      const id = o.discards.includes(a.id) ? a.id : o.discards[o.discards.length - 1];
      const tsumogiri = id === p.drawn;
      p.hand = p.hand.filter(t => t !== id).sort(byKind); p.drawn = null; p.ippatsu = false;
      if (riichi) p.riichi = !this.calls && p.turns === 0 ? 2 : 1;
      p.river.push({ id, tsumogiri, riichi, taken: false, n: ++this.discards }); // n: order on the table
      if (riichi) p.riichiAt = this.discards;
      p.turns++;
      this.updateWaits(p); this.lastDiscard = { seat: p.seat, id };
      if (riichi) await this.emit('call', { seat: p.seat, call: 'riichi' });
      await this.emit('discard', { seat: p.seat, id });
      const { rons, call } = await this.askClaims(id, p.seat, false);
      if (rons.length) {
        for (const r of rons) await this.emit('call', { seat: r.p.seat, call: 'ron' });
        return this.finishWin(rons.map(r => ({ p: r.p, info: r.o.ron, id })), p.seat);
      }
      if (riichi) { this.scores[p.seat] -= 1000; this.sticks++; }
      this.flipDora();
      if (this.v === 'jp') {
        const ps = this.players;
        if (!this.calls && ps.every(q => q.river.length === 1) && kindOf(id) >= 27 && kindOf(id) < 31 && ps.every(q => kindOf(q.river[0].id) === kindOf(id))) return this.draw('四風連打', 'Four winds', true);
        if (ps.every(q => q.riichi)) return this.draw('四家立直', 'Four riichi', true);
        if (this.kans.length === 4 && new Set(this.kans).size > 1) return this.draw('四槓散了', 'Four kans', true);
      }
      if (call) {
        const { p: q, o: co, a: ca } = call;
        p.river[p.river.length - 1].taken = true;
        const pick = ca.type === 'kan' ? co.kan : (co[ca.type][ca.i || 0] || co[ca.type][0]);
        this.addMeld(q, ca.type, pick.concat(id), id, p.seat);
        if (riichi) p.ippatsu = false;
        const k = kindOf(id), forbid = [k];
        if (ca.type === 'chi') { // other end of the same run
          const ks = pick.map(kindOf).sort((x, y) => x - y);
          if (ks[1] === ks[0] + 1) { if (k === ks[0] - 1 && ks[1] % 9 < 8) forbid.push(ks[1] + 1); if (k === ks[1] + 1 && ks[0] % 9 > 0) forbid.push(ks[0] - 1); }
        }
        this.turn = q.seat; this.updateWaits(q); q.temp = false;
        await this.emit('call', { seat: q.seat, call: ca.type });
        p = q;
        if (ca.type === 'kan') { this.kans.push(q.seat); if (this.v === 'jp') this.pendingDora++; draw = tail = true; flags = { rinshan: true, forbid: [] }; }
        else { draw = tail = false; flags = { forbid }; }
        continue;
      }
      if (riichi) p.ippatsu = true;
      if (!this.left) return this.draw('流局', 'Exhaustive draw');
      p = this.players[(p.seat + 1) % 4]; draw = true; tail = false; flags = { forbid: [] };
    }
  }
}
root.Game = Game;
})(typeof globalThis !== 'undefined' ? globalThis : window);
