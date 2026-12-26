const test = require('node:test'), assert = require('node:assert');
const { Rules: R } = require('./load');
// "123m456p789s11z": z = E S W N red green white
function kinds(s) { const out = []; let d = []; for (const ch of s) { if (/\d/.test(ch)) d.push(+ch); else { const b = { m: 0, p: 9, s: 18, z: 27 }[ch]; d.forEach(n => out.push(b + n - 1)); d = []; } } return out; }
function ctx(hand, win, o = {}) {
  const counts = new Array(34).fill(0); kinds(hand + win).forEach(k => counts[k]++);
  return { counts, win: kinds(win)[0], tsumo: false, melds: [], seat: 1, round: 0, dealer: false, flowers: [], riichi: 0, dora: [], ura: [], red: 0, minFan: 0, ...o };
}
const meld = (t, s, open = true) => ({ t, k: kinds(s)[0], open });
const names = r => r.items.map(i => i.en);
const pts = (r, o) => R.payments('jp', r, { winner: 1, from: 2, dealer: 0, honba: 0, ...o });
const sh = (s, n = 4, v = 'jp') => { const c = new Array(34).fill(0); kinds(s).forEach(k => c[k]++); return R.shanten(c, n, v); };

test('shanten', () => {
  assert.equal(sh('123m456p789s1122z'), 0); assert.equal(sh('123m456p789s11122z'), -1);
  assert.equal(sh('19m19p19s1234567z'), 0); assert.equal(sh('1122m3344p5566s7z'), 0); assert.equal(sh('1122m3344p5566s7z', 4, 'hk'), 3);
  assert.equal(sh('147m258p369s1234z'), 6); assert.equal(sh('147m258p369s1234z', 4, 'hk'), 7);
  assert.equal(sh('123456789m1112p', 4, 'tw'), 0); assert.equal(sh('123456789m123456p11z', 5, 'tw'), -1);
});
test('waits', () => {
  const w = s => { const c = new Array(34).fill(0); kinds(s).forEach(k => c[k]++); return R.waitsOf(c, 4, 'jp'); };
  assert.deepEqual(w('1112345678999m'), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(w('19m19p19s1234567z').length, 13);
  assert.deepEqual(w('123m456p789s23s11z'), [18, 21]);
});
test('JP pinfu tsumo is 20 fu, ron 30', () => {
  const h = ['123m456p78s234s55p', '9s'];
  let r = R.score('jp', ctx(...h, { tsumo: true })); assert.deepEqual(names(r), ['Menzen tsumo', 'Pinfu']); assert.equal(r.fu, 20);
  assert.deepEqual(pts(r, { from: -1 }), [-700, 1500, -400, -400]);
  r = R.score('jp', ctx(...h)); assert.equal(r.fu, 30); assert.equal(pts(r)[1], 1000);
});
test('JP mangan, dealer, honba and sticks', () => {
  const r = R.score('jp', ctx('234m234p34s55s678m', '2s', { riichi: 1, dealer: true }));
  assert.deepEqual(names(r).sort(), ['Pinfu', 'Riichi', 'Sanshoku doujun', 'Tanyao']); assert.equal(r.han, 5);
  assert.equal(R.payments('jp', r, { winner: 1, from: 2, dealer: 1, honba: 2, sticks: 1 })[1], 12000 + 600 + 1000);
});
test('JP needs a yaku; dora alone is not one', () => {
  const o = { melds: [meld('c', '1m')], dora: [0], red: 1 };
  assert.equal(R.score('jp', ctx('456p789s22s34m', '5m', o)), null);
});
test('JP chiitoitsu vs ryanpeikou takes the better', () => {
  assert.ok(names(R.score('jp', ctx('112233m445566p7s', '7s'))).includes('Ryanpeikou'));
  const r = R.score('jp', ctx('1133m5577p2244s6z', '6z')); assert.equal(r.fu, 25); assert.equal(pts(r)[1], 1600);
});
test('JP yakuman', () => {
  assert.equal(R.score('jp', ctx('19m19p19s1234567z', '1m')).yakuman, 2);
  assert.equal(R.score('jp', ctx('119m19p19s123456z', '7z')).yakuman, 1);
  assert.equal(R.score('jp', ctx('111m333p555s777m2z', '2z')).yakuman, 2);
  assert.equal(R.score('jp', ctx('111m333p555s77m22z', '7m')).yakuman, 0, 'ron on shanpon breaks suuankou');
  assert.equal(R.score('jp', ctx('111m333p555s77m22z', '7m', { tsumo: true })).yakuman, 1);
  assert.equal(R.score('jp', ctx('1112345678999m', '5m')).yakuman, 2);
  assert.deepEqual(names(R.score('jp', ctx('555666777z12m99p', '3m'))), ['Daisangen']);
});
test('JP fu: open kans and terminals', () => {
  // closed kan of 1m (32) + base 20 + menzen ron 10 + tanki 2 = 64 -> 70
  const r = R.score('jp', ctx('234p567p678s5s', '5s', { melds: [meld('k', '1m', false)], riichi: 1 })); assert.equal(r.fu, 70);
});
test('dora order', () => { assert.equal(R.nextDora(8), 0); assert.equal(R.nextDora(30), 27); assert.equal(R.nextDora(33), 32); assert.equal(R.nextDora(32), 31); assert.equal(R.nextDora(31), 33); });

test('HK fan', () => {
  let r = R.score('hk', ctx('123m456m789m11z23m', '4m', { flowers: [36] })); // half flush 3 + chows 1 + concealed 1
  assert.equal(r.fan, 5);
  r = R.score('hk', ctx('11z22m', '1z', { round: 0, seat: 0, flowers: [35], melds: [meld('p', '3m'), meld('p', '4p'), meld('p', '7s')] }));
  assert.equal(r.fan, 5); // all pungs 3 + round + seat
  r = R.score('hk', ctx('555666z77z234m', '7z', { flowers: [35, 34], seat: 2 })); assert.equal(r, null);
});
test('HK small and big dragons, limit, minimum', () => {
  let r = R.score('hk', ctx('55566677z123m45p', '6p', { flowers: [36] })); assert.equal(r.fan, 6); // 3+1+1 +concealed
  r = R.score('hk', ctx('555666777z123m4p', '4p', { flowers: [36] })); assert.equal(r.fan, 9);
  assert.equal(R.score('hk', ctx('19m19p19s1234567z', '1m')).fan, 13);
  assert.equal(R.score('hk', ctx('123m456p22s78s', '9s', { minFan: 3, flowers: [36], melds: [meld('c', '1p')] })), null);
  assert.equal(R.score('hk', ctx('1122m3344p5566s7z', '7z')), null, 'seven pairs is not a Hong Kong hand');
  assert.deepEqual(R.payments('hk', { base: 8 }, { winner: 0, from: -1, dealer: 1, honba: 3 }), [24, -8, -8, -8]);
  assert.deepEqual(R.payments('hk', { base: 8 }, { winner: 0, from: 2, dealer: 1, honba: 3 }), [16, 0, -16, 0]);
});
test('TW tai', () => {
  let r = R.score('tw', ctx('123m456m789m123p55p45s', '6s')); assert.deepEqual(names(r), ['Concealed hand', 'Plain chow hand']);
  r = R.score('tw', ctx('123m456m789m123p46s55p', '5s', { tsumo: true })); assert.equal(r.tai, 4); // 門清 自摸 不求人 獨聽
  r = R.score('tw', ctx('111m333m555m777m99m11z', '1z')); assert.equal(r.tai, 1 + 5 + 4 + 4 + 1); // round wind East
  assert.deepEqual(R.payments('tw', { tai: 3 }, { winner: 1, from: -1, dealer: 0, honba: 1 }), [-220, 540, -160, -160]);
});
