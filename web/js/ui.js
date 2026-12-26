/* Screens, input and pacing. The stage is a fixed 720-high canvas of DOM scaled to the device. */
(function () {
'use strict';
const R = window.Rules, { kindOf, WIND } = R, $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms)), never = () => new Promise(() => {});

/* ---------- saved preferences ---------- */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('mj.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('mj.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const prefs = Object.assign({ variant: 'hk', rounds: 1, minFan: 3, level: 0, speed: 1, oneTap: false, sound: true, numbers: false }, store.get('prefs', {}));
const savePrefs = () => store.set('prefs', prefs);

/* Opponents improve with every hand finished. Each difficulty starts at its own skill and
   climbs towards 1 (expert); `pace` is how many hands close about 63% of the gap. */
const LEVELS = [{ from: .1, pace: 400 }, { from: .45, pace: 250 }, { from: .75, pace: 120 }];
const handsPlayed = () => Math.max(0, +store.get('hands', 0) || 0);
const skill = () => { const l = LEVELS[prefs.level] || LEVELS[0]; return 1 - (1 - l.from) * Math.exp(-handsPlayed() / l.pace); };
const rank = () => Math.max(1, Math.round(skill() * 100));

const WORDS = {
  hk: { chi: '上', pon: '碰', kan: '槓', ron: '食糊', tsumo: '自摸', pass: '過' },
  jp: { chi: '吃', pon: '碰', kan: '槓', ron: '榮和', tsumo: '自摸', riichi: '立直', pass: '跳過', abort: '九種九牌' },
  tw: { chi: '吃', pon: '碰', kan: '槓', ron: '胡', tsumo: '自摸', pass: '過' },
};
const EN = { chi: 'Chow', pon: 'Pung', kan: 'Kong', ron: 'Win', tsumo: 'Self-draw', riichi: 'Riichi', pass: 'Pass', abort: 'Redeal' };
const NUM = '一二三四';

/* ---------- stage ---------- */
let W = 1280;
function fit() {
  let w = innerWidth, h = innerHeight; const turn = h > w * 1.05;
  if (turn) [w, h] = [h, w];
  W = Math.max(1200, Math.min(1700, 720 * w / h));
  const s = Math.min(w / W, h / 720), x = (w - W * s) / 2, y = (h - 720 * s) / 2, el = $('stage');
  el.style.width = W + 'px'; el.classList.toggle('narrow', W < 1400);
  el.style.transform = turn ? `translate(${innerWidth}px,0) rotate(90deg) translate(${x}px,${y}px) scale(${s})` : `translate(${x}px,${y}px) scale(${s})`;
}
addEventListener('resize', fit); fit();

/* ---------- sound ---------- */
let ac;
function beep(f, t = .06, type = 'triangle', v = .12, at = 0) {
  if (!prefs.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f * .6, n + t);
    g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + t);
  } catch { /* no audio */ }
}
const snd = { clack: () => { beep(1700, .035, 'square', .05); beep(620, .06); }, pick: () => beep(900, .03), call: () => { beep(520, .1); beep(780, .14, 'triangle', .14, .08); }, win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, .3, 'triangle', .14, i * .1)) };
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

/* ---------- tiles ---------- */
const cls = id => { const k = kindOf(id); return game && game.v === 'jp' && R.RED.includes(id) ? 'r' + k : 'f' + k; };
const num = k => prefs.numbers && k < 31 ? `<i>${k < 27 ? k % 9 + 1 : 'ESWN'[k - 27]}</i>` : '';
const tile = (id, extra = '', attr = '') => `<div class="t ${extra}"${attr}><b class="${cls(id)}"></b>${num(kindOf(id))}</div>`;
const kindTile = (k, extra = '') => `<div class="t ${extra}"><b class="f${k}"></b>${num(k)}</div>`;
const back = (extra = '') => `<div class="t back ${extra}"></div>`;
function meldHTML(m, seat) {
  if (m.type === 'ankan') return `<div class="meld">${back()}${tile(m.tiles[0])}${tile(m.tiles[1])}${back()}</div>`;
  // the called tile lies sideways, on the side it came from
  const rest = m.tiles.filter(t => t !== m.called && t !== m.added), rel = (m.from - seat + 4) % 4;
  const side = `<div class="side">${m.added !== undefined ? tile(m.added, 'lay') : ''}${tile(m.called, 'lay')}</div>`;
  const parts = rest.map(t => tile(t)); parts.splice(rel === 3 ? 0 : rel === 2 ? 1 : parts.length, 0, side);
  return `<div class="meld">${parts.join('')}</div>`;
}

/* ---------- match ---------- */
let game = null, ask = null, sel = null, riichiMode = false, shown = null, fresh = null;
const auto = { win: false, calls: false, discard: false };
const pace = ms => sleep(ms * [1.7, 1, .45][prefs.speed]);

const human = {
  async turn(g, p, o) {
    if (g.quit) return never();
    if (auto.win && o.tsumo) return { type: 'tsumo' };
    if (p.riichi && !o.tsumo && !o.ankan.length) { await pace(450); return { type: 'discard', id: p.drawn }; }
    if (auto.discard && !o.tsumo && p.drawn !== null) { await pace(250); return { type: 'discard', id: p.drawn }; }
    if (p.drawn !== null && !o.tsumo && R.shanten(R.countsOf(p.hand), g.need(p), g.v) === -1) toast(g.v === 'hk' ? `未夠 ${g.minFan} 番，不能食糊 · Below ${g.minFan} fan` : '無役 · No yaku');
    return prompt(o);
  },
  async claim(g, p, o) {
    if (g.quit) return never();
    if (o.ron && auto.win) return { type: 'ron' };
    if (!o.ron && (auto.calls || auto.discard)) return null;
    return prompt(o);
  },
};
function prompt(o) { return new Promise(res => { ask = { o, res }; sel = null; riichiMode = false; render(); }); }
function answer(a) { if (!ask) return; const r = ask.res; ask = null; sel = null; riichiMode = false; render(); r(a); }

/* Each hand, each opponent may or may not be reading the player. The chance is 0 up to level 50 and
   rises to 100% at level 100 once they know the player well. This adds variety, not measured strength. */
let brains = [], habits = null;
function seatOpponents(v) {
  const s = skill(), saved = store.get('style', {});
  habits = new window.Style(saved && saved[v]);
  const read = habits.read(v), chance = Math.max(0, 2 * s - 1) * read.trust;
  brains = [0, 1, 2, 3].map(seat => new window.AI(s, {}, seat && Math.random() < chance ? { seat: 0, habits: read, sharp: .5 + Math.random() / 2 } : null));
}
function saveHabits(v) { store.set('style', Object.assign({}, store.get('style', {}), { [v]: habits.d })); }
const cpu = {
  async turn(g, p, o) { await pace(380); return g.quit ? never() : brains[p.seat].turn(g, p, o); },
  async claim(g, p, o) { return g.quit ? never() : brains[p.seat].claim(g, p, o); },
};

function start(opts) {
  if (game) game.quit = true;
  ask = null; Object.assign(auto, { win: false, calls: false, discard: false });
  const g = game = new window.Game(opts, [human, cpu, cpu, cpu], (e, d) => onEvent(g, e, d));
  $('menu').hidden = true; $('table').hidden = false; closeModal();
  g.playMatch();
}
async function onEvent(g, e, d) {
  if (g.quit) return never();
  fresh = e === 'discard' ? d.id : null;
  if (e === 'start') {
    seatOpponents(g.v);
    auto.discard = false; shown = null; store.set('save', g.snapshot()); render();
    await banner(roundName(g), 0, 'round', 900);
  } else if (e === 'draw') { render(); if (d.seat === 0) snd.pick(); }
  else if (e === 'flower') { render(); await banner('補花', d.seat, '', 330); }
  else if (e === 'discard') { if (d.seat === 0 && !auto.discard) habits.discard(g, 0, d.id); snd.clack(); render(); await pace(170); }
  else if (e === 'call') { d.call === 'ron' || d.call === 'tsumo' ? snd.win() : snd.call(); render(); await banner(WORDS[g.v][d.call], d.seat, d.call, d.call === 'ron' || d.call === 'tsumo' ? 1100 : 600); }
  else if (e === 'result') {
    store.set('hands', handsPlayed() + 1); habits.result(g, 0, d); saveHabits(g.v);
    if (g.over) store.set('save', null); else { const s = g.snapshot(); s.resume.handNo++; store.set('save', s); }
    shown = d; render(); await pace(500); if (g.quit) return never();
    await showResult(g, d);
  } else if (e === 'end') { store.set('save', null); showFinal(g, d); return; }
  if (g.quit) return never();
}
const roundName = g => `${WIND[g.round % 4]}${NUM[(g.dealer - g.first + 4) % 4]}局`;
async function banner(text, seat, kind, ms) {
  const b = $('banner'); b.innerHTML = `<div class="shout s${seat} ${kind}">${text}</div>`; await pace(ms); b.innerHTML = '';
}
let tt; function toast(s) { const t = $('toast'); t.textContent = s; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 2600); }

/* ---------- table ---------- */
function render() {
  const g = game; if (!g) return;
  const done = !!shown, me = g.players[0], show = p => done && (shown.type === 'win' ? shown.wins.some(w => w.seat === p.seat) : p.waits.length && !shown.abort);
  // plane: centre console, rivers, opponents
  let h = `<div class="console"><div class="mid"><strong>${roundName(g)}</strong><span>餘 ${g.left}</span>${g.honba ? `<span>${g.v === 'jp' ? g.honba + ' 本場' : '連莊 ' + g.honba}</span>` : ''}${g.sticks ? `<span class="stk">立直棒 ×${g.sticks}</span>` : ''}</div>`;
  for (const p of g.players) h += `<div class="edge e${p.seat} ${g.turn === p.seat && !done ? 'on' : ''}"><em class="${p.seat === g.dealer ? 'dealer' : ''}">${WIND[g.seatWind(p.seat)]}</em><span>${g.scores[p.seat]}</span>${p.riichi ? '<u></u>' : ''}</div>`;
  h += '</div>';
  for (const p of g.players) {
    const rows = ['', '', ''], per = g.v === 'jp' ? 6 : 8; let n = 0;
    for (const r of p.river) { if (r.taken) continue; rows[Math.min(2, (n++ / per) | 0)] += tile(r.id, `${r.riichi ? 'lay' : ''} ${r.tsumogiri ? 'dim' : ''} ${r.id === fresh ? 'fresh' : ''} ${g.lastDiscard && r.id === g.lastDiscard.id ? 'last' : ''}`); }
    h += `<div class="seat p${p.seat}"><div class="river">${rows.map(r => `<div>${r}</div>`).join('')}</div>`;
    if (p.seat) h += `<div class="opp"><div class="tiles">${show(p) ? p.hand.map(t => tile(t)).join('') : p.hand.map(t => back(t === p.drawn ? 'gap' : '')).join('')}</div><div class="melds">${p.melds.map(m => meldHTML(m, p.seat)).join('')}</div>${p.flowers.length ? `<div class="flw">${p.flowers.map(t => tile(t)).join('')}</div>` : ''}</div>`;
    h += '</div>';
  }
  $('plane').innerHTML = h;

  // heads-up display
  const rule = g.rule;
  h = `<div class="info"><button data-a="pause" aria-label="選單 Menu"><span></span><span></span><span></span></button><div><strong>${rule.name}麻雀</strong><small>${g.v === 'hk' ? g.minFan + ' 番起糊' : g.v === 'jp' ? '立直 · 赤寶牌' : '十六張 · 底100 台20'}</small></div>`;
  if (g.v === 'jp') h += `<div class="dora">${g.dora.map(t => tile(t)).join('')}${back().repeat(5 - g.dora.length)}</div>`;
  h += '</div>';
  for (const p of g.players) h += `<div class="who w${p.seat} ${g.turn === p.seat && !done ? 'on' : ''}">${Art.avatar(p.seat)}<div>${p.seat ? Art.CAST[p.seat].name : '你'}</div></div>`;
  $('hud').innerHTML = h;

  // own hand
  const o = ask && ask.o, turn = o && o.kind === 'turn', can = turn ? (riichiMode ? o.riichi : o.discards) : [];
  const size = me.hand.length + me.melds.length * 3 > 15 ? 60 : 68;
  const list = me.drawn !== null ? me.hand.filter(t => t !== me.drawn).concat(me.drawn) : me.hand;
  $('hand').style.setProperty('--w', size + 'px');
  $('hand').innerHTML = `<div class="mine">${list.map(t => tile(t, `${t === me.drawn && !done ? 'gap' : ''} ${t === sel ? 'sel' : ''} ${turn && !can.includes(t) ? 'no' : ''}`, ` data-t="${t}" role="button"`)).join('')}</div>
    <div class="own">${me.flowers.length ? `<div class="flw">${me.flowers.map(t => tile(t)).join('')}</div>` : ''}<div class="melds">${me.melds.map(m => meldHTML(m, 0)).join('')}</div></div>`;

  $('toggles').innerHTML = [['win', '自動和', 'Auto win'], ['calls', '不鳴牌', 'No calls'], ['discard', '摸切', 'Auto discard']].map(([k, zh, en]) => `<button data-g="${k}" aria-pressed="${auto[k]}">${zh}<small>${en}</small></button>`).join('');
  renderActions(o); renderWaits(g, me, turn);
}
const btn = (act, attr = '', en = EN[act]) => `<button class="act ${act}" data-a="${act}" ${attr}>${WORDS[game.v][act]}<small>${en}</small></button>`;
function renderActions(o) {
  let h = '';
  if (o && o.kind === 'turn') {
    if (riichiMode) h = `<button class="act pass" data-a="unriichi">取消<small>Cancel</small></button>`;
    else {
      if (o.tsumo) h += btn('tsumo');
      if (o.riichi.length) h += btn('riichi');
      if (o.ankan.length + o.kakan.length > 1) h += [...o.ankan.map(k => `<button class="act kan" data-a="ankan" data-k="${k}"><span class="pick">${kindTile(k).repeat(1)}</span>槓</button>`), ...o.kakan.map(t => `<button class="act kan" data-a="kakan" data-k="${t}"><span class="pick">${tile(t)}</span>加槓</button>`)].join('');
      else if (o.ankan.length) h += btn('kan', `data-k="${o.ankan[0]}" data-s="ankan"`); else if (o.kakan.length) h += btn('kan', `data-k="${o.kakan[0]}" data-s="kakan"`);
      if (o.abort) h += btn('abort');
    }
  } else if (o) {
    const multi = (type, l) => l.length > 1 ? l.map((t, i) => `<button class="act ${type}" data-a="${type}" data-i="${i}"><span class="pick">${t.map(x => tile(x)).join('')}</span>${WORDS[game.v][type]}</button>`).join('') : l.length ? btn(type, 'data-i="0"') : '';
    if (o.ron) h += btn('ron');
    if (o.kan) h += btn('kan', 'data-s="claim"');
    h += multi('pon', o.pon) + multi('chi', o.chi) + btn('pass');
  }
  $('actions').innerHTML = h;
}
function renderWaits(g, me, turn) {
  let hand = me.hand, extra = null;
  if (turn) { if (sel === null) { $('waits').innerHTML = ''; return; } hand = me.hand.filter(t => t !== sel); extra = sel; }
  else if (me.drawn !== null) hand = me.hand.filter(t => t !== me.drawn);
  const w = shown ? [] : R.waitsOf(R.countsOf(hand), g.need(me), g.v);
  if (!w.length) { $('waits').innerHTML = ''; return; }
  const u = AIUtil.unseen(g, me);
  const furiten = g.v === 'jp' && (me.furiten || me.temp || w.some(k => me.river.some(r => kindOf(r.id) === k) || (extra !== null && kindOf(extra) === k)));
  $('waits').innerHTML = `<strong>${furiten ? '振聽' : '聽牌'}</strong>` + w.map(k => {
    const id = k * 4 + (k < 27 && k % 9 === 4 ? 1 : 0); // plain copy, never the red five
    const pretend = Object.assign(Object.create(me), { riichi: riichiMode ? 1 : me.riichi });
    const ok = g.winInfo(pretend, id, false, { guess: true }, hand), self = ok || g.winInfo(pretend, id, true, { guess: true }, hand);
    return `<div class="${ok ? '' : 'weak'}">${kindTile(k)}<span>${u[k]} 張</span><small>${ok ? ok.label.split(' ').slice(0, 2).join('') : self ? '限自摸' : g.v === 'jp' ? '無役' : '番不足'}</small></div>`;
  }).join('');
}

/* ---------- input ---------- */
$('hand').addEventListener('click', e => {
  const el = e.target.closest('[data-t]'); if (!el || !ask || ask.o.kind !== 'turn') return;
  const id = +el.dataset.t, ok = riichiMode ? ask.o.riichi : ask.o.discards; if (!ok.includes(id)) return;
  if (sel === id || prefs.oneTap) answer({ type: riichiMode ? 'riichi' : 'discard', id });
  else { sel = id; snd.pick(); render(); }
});
$('plane').addEventListener('click', () => { if (sel !== null) { sel = null; render(); } });
$('actions').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || !ask) return;
  const a = b.dataset.a, k = +b.dataset.k;
  if (a === 'riichi' || a === 'unriichi') { riichiMode = a === 'riichi'; sel = null; return render(); }
  if (a === 'kan') return answer(b.dataset.s === 'claim' ? { type: 'kan' } : b.dataset.s === 'ankan' ? { type: 'ankan', k } : { type: 'kakan', id: k });
  if (a === 'ankan') return answer({ type: 'ankan', k });
  if (a === 'kakan') return answer({ type: 'kakan', id: k });
  answer({ type: a, i: +(b.dataset.i || 0) });
});
$('toggles').addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (!b) return; const k = b.dataset.g; auto[k] = !auto[k]; snd.pick();
  if (ask && auto[k]) {
    const o = ask.o, me = game.players[0];
    if (k === 'win' && (o.tsumo || o.ron)) return answer({ type: o.tsumo ? 'tsumo' : 'ron' });
    if (o.kind === 'claim' && !o.ron && k !== 'win') return answer({ type: 'pass' });
    if (k === 'discard' && o.kind === 'turn' && !o.tsumo && me.drawn !== null) return answer({ type: 'discard', id: me.drawn });
  }
  render();
});
$('hud').addEventListener('click', e => { if (e.target.closest('[data-a=pause]')) pause(); });

/* ---------- dialogs ---------- */
let modalClose = null;
function modal(html, onClose, wide) { $('modal').innerHTML = `<div class="sheet ${wide || ''}">${html}</div>`; $('modal').hidden = false; modalClose = onClose || null; }
function closeModal() { $('modal').hidden = true; $('modal').innerHTML = ''; modalClose = null; }
const signed = n => n > 0 ? '+' + n : n < 0 ? '−' + -n : '0';
const nameOf = s => s ? Art.CAST[s].name : '你';
function scoreRow(g, deltas) {
  return `<div class="scores">${g.players.map(p => `<div class="${deltas[p.seat] > 0 ? 'up' : deltas[p.seat] < 0 ? 'down' : ''}">${Art.avatar(p.seat)}<span>${nameOf(p.seat)}</span><strong>${g.scores[p.seat]}</strong><em>${signed(deltas[p.seat])}</em></div>`).join('')}</div>`;
}
async function showResult(g, d) {
  if (d.type === 'draw') {
    await page(`<h2>${d.reason}<small>${d.en}</small></h2><p class="sub">${d.abort ? '重新開局 · The hand is replayed' : d.tenpai.some(Boolean) ? '聽牌：' + d.tenpai.map((t, i) => t ? nameOf(i) : '').filter(Boolean).join('、') : '無人聽牌 · Nobody was ready'}</p>${scoreRow(g, d.deltas)}`, g);
    return;
  }
  for (const w of d.wins) {
    const p = g.players[w.seat], hand = p.hand.filter(t => t !== w.id), i = w.info;
    const ura = g.v === 'jp' ? `<div class="dora"><span>寶牌</span>${g.dora.map(t => tile(t)).join('')}${w.ura.length ? '<span>裏</span>' + w.ura.map(t => tile(t)).join('') : ''}</div>` : '';
    const unit = g.v === 'jp' ? '飜' : g.v === 'tw' ? '台' : '番';
    const items = i.items.map(y => `<li><span>${y.zh}<small>${y.en}</small></span><b>${i.yakuman ? (y.v > 1 ? y.v + '倍' : '') + '役滿' : y.v + ' ' + unit}</b></li>`).join('') + (w.dealerTai ? `<li><span>莊家${w.dealerTai > 1 ? '連莊' : ''}<small>Dealer bonus${w.from < 0 && w.seat !== g.dealerWas ? ', dealer pays' : ''}</small></span><b>+${w.dealerTai} 台</b></li>` : '');
    await page(`<div class="winner">${Art.avatar(w.seat)}<h2>${nameOf(w.seat)} ${WORDS[g.v][w.from < 0 ? 'tsumo' : 'ron']}<small>${w.from < 0 ? 'Self-draw' : '放銃 ' + nameOf(w.from)}</small></h2>${ura}</div>
      <div class="show">${hand.map(t => tile(t)).join('')}${p.melds.map(m => meldHTML(m, p.seat)).join('')}${tile(w.id, 'gap win')}</div>${p.flowers.length ? `<div class="show flw">${p.flowers.map(t => tile(t)).join('')}</div>` : ''}
      <div class="split"><ul class="yaku">${items || '<li><span>無台<small>Base points only</small></span><b>0</b></li>'}</ul><div class="total"><strong>${i.label}</strong><small>${i.labelEn}</small><em>${signed(w.deltas[w.seat])}</em></div></div>${scoreRow(g, w.deltas)}`, g, 'win');
  }
}
function page(html, g, wide) { return new Promise(res => { const go = () => { if (g.quit) return; closeModal(); res(); }; modal(html + '<button class="go" data-m="next">繼續<small>Continue</small></button>', go, wide); }); }
function showFinal(g, order) {
  modal(`<h2>對局結束<small>Final result</small></h2><ol class="final">${order.map((s, i) => `<li class="${s ? '' : 'me'}"><b>${i + 1}</b>${Art.avatar(s)}<span>${nameOf(s)}</span><strong>${g.scores[s]}</strong><em>${signed(g.scores[s] - g.rule.start)}</em></li>`).join('')}</ol><p class="sub">對手等級 Lv. ${rank()} · 已完成 ${handsPlayed()} 局<small> Opponent level · hands finished</small></p><div class="row"><button class="go" data-m="again">再來一局<small>Play again</small></button><button class="go plain" data-m="home">主選單<small>Main menu</small></button></div>`);
}
const opt = (key, val, zh, en) => `<button data-p="${key}" data-v='${JSON.stringify(val)}' aria-pressed="${prefs[key] === val}">${zh}<small>${en}</small></button>`;
const settingsRows = () => `<div class="set"><span>速度<small>Speed</small></span><div class="seg">${opt('speed', 0, '慢', 'Slow')}${opt('speed', 1, '中', 'Normal')}${opt('speed', 2, '快', 'Fast')}</div></div>
  <div class="set"><span>打牌<small>Discard</small></span><div class="seg">${opt('oneTap', false, '點兩下', 'Two taps')}${opt('oneTap', true, '點一下', 'One tap')}</div></div>
  <div class="set"><span>牌面數字<small>Tile numbers</small></span><div class="seg">${opt('numbers', false, '關', 'Off')}${opt('numbers', true, '開', 'On')}</div></div>
  <div class="set"><span>音效<small>Sound</small></span><div class="seg">${opt('sound', false, '關', 'Off')}${opt('sound', true, '開', 'On')}</div></div>`;
function pause() {
  if (!$('modal').hidden) return;
  modal(`<h2>暫停<small>Paused</small></h2>${settingsRows()}<div class="row"><button class="go" data-m="close">返回牌桌<small>Resume</small></button><button class="go plain" data-m="rules">規則<small>Rules</small></button><button class="go plain" data-m="home">離開<small>Leave, hand restarts</small></button></div>`, closeModal);
  $('modal').dataset.kind = 'pause';
}
function settings() { modal(`<h2>設定<small>Settings</small></h2>${settingsRows()}<p class="note">私隱：本遊戲不收集任何資料，亦不會連接網絡。對局及設定儲存在你的裝置。<small>Privacy: this game collects no data and never goes online. Matches and settings are saved on your device.</small></p><div class="set"><span>對手成長<small>Opponent growth</small></span><button class="go plain" data-m="reset">由頭開始<small>Start over from hand 0</small></button></div><div class="row"><button class="go" data-m="close">完成<small>Done</small></button></div>`, closeModal); }
const RULES = {
  hk: ['香港麻雀 Hong Kong', ['144 張，13 張手牌，連花牌。4 副順子或刻子加一對。', '144 tiles with flowers, 13 in hand. Make four sets and a pair.'], ['起糊番數可選 0、1、3 番，預設 3 番，13 番封頂。', 'Choose a minimum of 0, 1 or 3 fan. The default is 3, and hands are capped at 13.'], ['出銃者一人付全數（自摸每家的兩倍），自摸三家各付一份。', 'The discarder pays for everyone: twice what each player pays on a self-draw.'], ['截糊：同時食糊時，只計下家優先的一位。流局莊家連莊。', 'If two players can win on one tile, only the next in turn does. The dealer stays after a win or a draw.'], ['不設七對子、花糊、包牌及過水限制。', 'Seven pairs, flower wins, liability payments and passed-win limits are not used.']],
  jp: ['日本麻雀 Japan (Riichi)', ['136 張，三張赤寶牌，25000 點起，30000 點結束。', '136 tiles, three red fives. Start with 25,000; the leader needs 30,000 or one more wind is played.'], ['必須有役才能和牌。振聽時不能榮和。', 'A hand needs at least one yaku, and you cannot win on a discard while furiten.'], ['立直、一發、裏寶牌、槓寶牌、本場及不聽罰符齊備。', 'Riichi, ippatsu, ura and kan dora, honba and no-ten payments are all in play.'], ['可多家榮和，禁止食替，途中流局：九種九牌、四風、四槓、四家立直。', 'Several players may win on one tile. No swap-calling. Four kinds of abortive draw apply.'], ['不設包牌（責任支付）。國士不能搶暗槓。', 'Liability payments and robbing a concealed kan with Kokushi are not used.']],
  tw: ['台灣麻雀 Taiwan', ['144 張，16 張手牌，連花牌。5 副順子或刻子加一對。', '144 tiles with flowers, 16 in hand. Make five sets and a pair.'], ['底 100，每台 20，不設最低台數。', 'Each win pays a base of 100 plus 20 per tai. There is no minimum.'], ['莊家加 1 台，連莊每次再加 2 台，只計莊家與對手之間。', 'Payments to or from the dealer add 1 tai, plus 2 for each hand the dealer has stayed.'], ['一炮多響：可多家同時胡牌。牌牆留 16 張。', 'Several players may win on one tile. The last 16 tiles are never drawn.'], ['不設嚦咕嚦咕、八仙過海、七搶一及報聽。', 'Eight-pair hands, flower wins and declared ready hands are not used.']],
};
function rules(v) {
  const [t, ...l] = RULES[v];
  modal(`<div class="seg tabs">${['hk', 'jp', 'tw'].map(k => `<button data-r="${k}" aria-pressed="${k === v}">${R.VARIANTS[k].name}<small>${R.VARIANTS[k].en}</small></button>`).join('')}</div><h2 class="rt">${t}</h2><ul class="rules">${l.map(([a, b]) => `<li>${a}<small>${b}</small></li>`).join('')}</ul><div class="row"><button class="go" data-m="close">明白<small>Got it</small></button></div>`, closeModal);
}
$('modal').addEventListener('click', e => {
  const r = e.target.closest('[data-r]'); if (r) return rules(r.dataset.r);
  const p = e.target.closest('[data-p]'); if (p) { prefs[p.dataset.p] = JSON.parse(p.dataset.v); savePrefs(); p.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === p)); snd.pick(); if (game && !$('table').hidden) render(); return; }
  const m = e.target.closest('[data-m]'); if (!m) return;
  const a = m.dataset.m;
  if (a === 'reset') { if (m.dataset.sure) { store.set('hands', 0); store.set('style', {}); m.innerHTML = '已重設<small>Reset done</small>'; m.disabled = true; if (!game) drawMenu(); } else { m.dataset.sure = 1; m.innerHTML = '確定重設？<small>Tap again to reset</small>'; } return; }
  if (a === 'next') modalClose && modalClose(); else if (a === 'close') closeModal();
  else if (a === 'rules') rules(game ? game.v : prefs.variant); else if (a === 'home') home();
  else if (a === 'again') start({ variant: prefs.variant, minFan: prefs.minFan, rounds: prefs.rounds });
});

/* ---------- main menu ---------- */
function home() {
  if (game) game.quit = true; game = null; ask = null; closeModal(); $('table').hidden = true; $('menu').hidden = false; drawMenu();
}
const BLURB = { hk: ['13 張 · 花牌 · 番', 'Flowers, 3 fan to win', [31, 27, 34]], jp: ['立直 · 寶牌 · 役', 'Riichi, dora and yaku', [4, 33, 18]], tw: ['16 張 · 花牌 · 台', '16 tiles, five sets', [32, 40, 8]] };
function drawMenu() {
  const save = store.get('save', null), v = prefs.variant;
  $('menu').innerHTML = `<div class="hero"><h1>にゃん雀<small>Nyanjan Mahjong</small></h1><div class="cast">${[1, 0, 3].map(i => `<div>${Art.avatar(i)}</div>`).join('')}</div><div class="fan">${[31, 32, 33, 27, 18].map(k => kindTile(k)).join('')}</div></div>
  <div class="pickers"><div class="cards">${['hk', 'jp', 'tw'].map(k => `<button class="card ${k}" data-c="${k}" aria-pressed="${k === v}"><span class="mini">${BLURB[k][2].map(t => kindTile(t)).join('')}</span><strong>${R.VARIANTS[k].name}</strong><em>${R.VARIANTS[k].en}</em><span>${BLURB[k][0]}</span><small>${BLURB[k][1]}</small></button>`).join('')}</div>
  <div class="opts"><div class="set"><span>場數<small>Length</small></span><div class="seg">${opt('rounds', 1, '東風', '1 wind')}${opt('rounds', 2, '東南', '2 winds')}${opt('rounds', 4, '全莊', '4 winds')}</div></div>
  <div class="set" ${v === 'hk' ? '' : 'style="visibility:hidden"'}><span>起糊<small>Minimum</small></span><div class="seg">${opt('minFan', 0, '0 番', 'Any')}${opt('minFan', 1, '1 番', '1 fan')}${opt('minFan', 3, '3 番', '3 fan')}</div></div></div>
  <div class="set level"><span>難度<small>Difficulty</small></span><div class="seg">${opt('level', 0, '初級', 'Easy')}${opt('level', 1, '中級', 'Normal')}${opt('level', 2, '高級', 'Hard')}</div><div class="grow"><b>對手 Lv. ${rank()}</b><i><u style="width:${rank()}%"></u></i><small>打得越多，對手越強 · They improve as you play</small></div></div>
  <div class="row"><button class="go" data-h="play">開始<small>Start</small></button>${save ? `<button class="go second" data-h="resume">繼續對局<small>Resume ${R.VARIANTS[save.variant].en}</small></button>` : ''}<button class="go plain" data-h="rules">規則<small>Rules</small></button><button class="go plain" data-h="set">設定<small>Settings</small></button></div></div>`;
}
$('menu').addEventListener('click', e => {
  const c = e.target.closest('[data-c]'), p = e.target.closest('[data-p]'), h = e.target.closest('[data-h]');
  if (c) { prefs.variant = c.dataset.c; savePrefs(); snd.pick(); drawMenu(); }
  else if (p) { prefs[p.dataset.p] = JSON.parse(p.dataset.v); savePrefs(); snd.pick(); drawMenu(); }
  else if (h) {
    const a = h.dataset.h;
    if (a === 'play') start({ variant: prefs.variant, minFan: prefs.minFan, rounds: prefs.rounds });
    else if (a === 'resume') { const s = store.get('save', null); if (s) start(s); } else if (a === 'rules') rules(prefs.variant); else settings();
  }
});

/* Android back button: returns false when the app itself should close. */
window.App = {
  back() {
    if (!$('modal').hidden) { if (modalClose === closeModal) closeModal(); return true; }
    if (!$('table').hidden) { pause(); return true; }
    return false;
  },
  get game() { return game; }, get ask() { return ask; }, get brains() { return brains; }, start, answer, showResult, render,
};
home();
})();
