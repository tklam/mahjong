/* Drawn artwork: tile faces (as CSS classes f0-f41, plus r4/r13/r22 for red fives) and the four characters. */
(function (root) {
'use strict';
const RED = '#c8202f', GRN = '#12804a', BLU = '#1c3f94', INK = '#1c2433';
const SERIF = "'Noto Serif CJK TC','Noto Serif CJK SC','Noto Serif CJK JP','Noto Serif TC',serif";
const SANS = "'Noto Sans CJK TC','Noto Sans TC',sans-serif";
const txt = (s, x, y, size, fill, w = 700) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${w}" fill="${fill}" text-anchor="middle" font-family="${SERIF}">${s}</text>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * .7}" fill="none" stroke="#fff" stroke-width="${r * .16}"/><circle cx="${x}" cy="${y}" r="${r * .26}" fill="#fff"/>`;
const stick = (x, y, h, c, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-3.6" y="${-h / 2}" width="7.2" height="${h}" rx="3.4" fill="${c}"/><rect x="-5" y="${-h / 2}" width="10" height="4" rx="2" fill="${c}"/><rect x="-5" y="-2" width="10" height="4" rx="2" fill="${c}"/><rect x="-5" y="${h / 2 - 4}" width="10" height="4" rx="2" fill="${c}"/><path d="M0 ${-h / 2 + 5}V-3M0 3V${h / 2 - 5}" stroke="#fff" stroke-opacity=".65" stroke-width="1.3"/></g>`;

function man(n, red) { return txt('一二三四五六七八九'[n], 30, 35, 31, red ? RED : INK) + txt('萬', 30, 70, 32, RED); }
function pin(n, red) {
  const G = GRN, B = BLU, R = RED, L = 18, C = 30, H = 42;
  if (n === 0) return `<circle cx="30" cy="40" r="22" fill="${GRN}"/><circle cx="30" cy="40" r="17.5" fill="none" stroke="#fff" stroke-width="2"/>${Array.from({ length: 8 }, (_, i) => `<ellipse cx="30" cy="29.5" rx="3" ry="5" fill="#fff" transform="rotate(${i * 45} 30 40)"/>`).join('')}<circle cx="30" cy="40" r="6.5" fill="${RED}"/>`;
  const P = [null,
    [[C, 22, B], [C, 58, G]], [[16, 18, B], [C, 40, R], [44, 62, G]],
    [[L, 22, B], [H, 22, G], [L, 58, G], [H, 58, B]], [[16, 20, B], [44, 20, G], [C, 40, R], [16, 60, G], [44, 60, B]],
    [[L, 17, G], [H, 17, G], [L, 42, R], [H, 42, R], [L, 63, R], [H, 63, R]],
    [[13, 13, G], [30, 20, G], [47, 27, G], [L, 46, R], [H, 46, R], [L, 65, R], [H, 65, R]],
    [[L, 13, B], [H, 13, B], [L, 31, B], [H, 31, B], [L, 49, B], [H, 49, B], [L, 67, B], [H, 67, B]],
    [[13, 17, G], [30, 17, G], [47, 17, G], [13, 40, R], [30, 40, R], [47, 40, R], [13, 63, B], [30, 63, B], [47, 63, B]]][n];
  const r = [0, 14, 11, 11, 10, 9.6, 8.4, 8.4, 8][n];
  return P.map(([x, y, c]) => dot(x, y, r, red ? RED : c)).join('');
}
function sou(n, red) {
  const G = red ? RED : GRN;
  if (n === 0) return `<path d="M31 24C44 26 50 40 42 54C38 61 30 63 25 58C17 50 19 38 26 32Z" fill="${GRN}"/><path d="M40 52L54 70M36 56L44 74M31 59L33 75" stroke="${BLU}" stroke-width="4" stroke-linecap="round"/><circle cx="54" cy="70" r="3" fill="${RED}"/><circle cx="44" cy="73" r="3" fill="${RED}"/><circle cx="33" cy="74" r="3" fill="${RED}"/><circle cx="26" cy="21" r="10" fill="${GRN}"/><path d="M17 20L6 24L17 27Z" fill="${RED}"/><path d="M26 11C24 4 32 3 31 11Z" fill="${RED}"/><circle cx="23" cy="19" r="3" fill="#fff"/><circle cx="22.4" cy="19" r="1.5" fill="${INK}"/><path d="M30 36C40 38 42 46 37 53C30 51 27 43 30 36Z" fill="#fff" fill-opacity=".85"/><path d="M33 39L36 50" stroke="${RED}" stroke-width="2"/>`;
  const s = (x, y, h, c = G, r = 0) => stick(x, y, h, red ? RED : c, r);
  switch (n) {
    case 1: return s(30, 22, 29) + s(30, 57, 29, BLU);
    case 2: return s(30, 22, 28) + s(17, 57, 28, BLU) + s(43, 57, 28);
    case 3: return s(17, 22, 28) + s(43, 22, 28, BLU) + s(17, 57, 28, BLU) + s(43, 57, 28);
    case 4: return s(14, 22, 28) + s(46, 22, 28, BLU) + s(30, 40, 28, RED) + s(14, 58, 28, BLU) + s(46, 58, 28);
    case 5: return [13, 30, 47].map(x => s(x, 22, 28) + s(x, 57, 28, BLU)).join('');
    case 6: return s(30, 14, 19, RED) + [13, 30, 47].map(x => s(x, 38, 20) + s(x, 62, 20, x === 30 ? BLU : GRN)).join('');
    case 7: return s(9, 22, 30) + s(51, 22, 30) + s(23, 21, 28, GRN, 28) + s(37, 21, 28, GRN, -28) + s(9, 58, 30, BLU) + s(51, 58, 30, BLU) + s(23, 59, 28, BLU, -28) + s(37, 59, 28, BLU, 28);
    default: return [15, 40, 65].map(y => s(13, y, 21) + s(30, y, 21, RED) + s(47, y, 21, BLU)).join('');
  }
}
function honor(k) {
  if (k < 31) return txt('東南西北'[k - 27], 30, 57, 46, INK);
  if (k === 31) return txt('中', 30, 57, 47, RED);
  if (k === 32) return txt('發', 30, 57, 45, GRN);
  return `<rect x="10" y="12" width="40" height="56" rx="3" fill="none" stroke="${BLU}" stroke-width="5"/><rect x="17" y="19" width="26" height="42" rx="2" fill="none" stroke="${BLU}" stroke-width="1.8"/>`;
}
function flower(k) {
  const i = k - 34, season = i >= 4, n = i % 4, c = season ? ['#e2578a', '#1b8f55', '#d9731a', '#2b72c4'][n] : ['#d43a5c', '#7b52b5', '#dd9a12', '#1b8f55'][n];
  const art = !season && n === 3
    ? `<path d="M22 72V30M36 72V24" stroke="${c}" stroke-width="5"/><path d="M22 42L8 34M22 54L10 56M36 36L52 28M36 50L52 50" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`
    : `<path d="M30 74C30 62 26 60 27 50" stroke="${GRN}" stroke-width="3" fill="none"/><path d="M29 66C38 66 44 62 46 56C37 55 31 59 29 66Z" fill="${GRN}"/>` + Array.from({ length: season ? 5 : 8 }, (_, a) => `<ellipse cx="27" cy="34" rx="${season ? 6.6 : 4.4}" ry="10" fill="${c}" transform="rotate(${a * (season ? 72 : 45)} 27 44)"/>`).join('') + `<circle cx="27" cy="44" r="4.5" fill="#ffd75e"/>`;
  return art + txt((season ? '春夏秋冬' : '梅蘭菊竹')[n], 43, 25, 23, season ? RED : INK) + `<text x="11" y="19" font-size="16" font-weight="700" fill="${season ? RED : BLU}" text-anchor="middle" font-family="${SANS}">${n + 1}</text>`;
}
const face = (k, red) => k < 9 ? man(k, red) : k < 18 ? pin(k - 9, red) : k < 27 ? sou(k - 18, red) : k < 34 ? honor(k) : flower(k);
const uri = inner => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80">${inner}</svg>`)}")`;
let css = '';
for (let k = 0; k < 42; k++) css += `.t .f${k}{background-image:${uri(face(k))}}`;
for (const k of [4, 13, 22]) css += `.t .r${k}{background-image:${uri(face(k, true))}}`;
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

/* Characters: one head-and-shoulders drawing with different ears, fur and clothes. */
const CAST = [
  { name: 'にゃん', en: 'Nyan', fur: '#fff4e4', shade: '#f0d3b2', mark: '#ef9a4d', eye: '#2f8f7a', coat: '#d6384f', trim: '#ffd36b', bg: ['#ffd9a8', '#f58f6c'], ear: 'cat' },
  { name: '阿狸', en: 'Kon', fur: '#f59443', shade: '#d9722b', mark: '#fff3e2', eye: '#7a3fb0', coat: '#2f4f9e', trim: '#f4f0ff', bg: ['#b9c9ff', '#6d7fe0'], ear: 'fox' },
  { name: '胖達', en: 'Bao', fur: '#ffffff', shade: '#d9e0ea', mark: '#2b3040', eye: '#1c2433', coat: '#1f8a5b', trim: '#e9ffd6', bg: ['#c9f2cf', '#58b98a'], ear: 'panda' },
  { name: '月兔', en: 'Luna', fur: '#efe6ff', shade: '#cdbdf0', mark: '#ff9fc0', eye: '#d23a78', coat: '#6b3fa0', trim: '#ffe3f0', bg: ['#ffd0e4', '#c67bd6'], ear: 'rabbit' },
];
function avatar(i) {
  const c = CAST[i], ears = {
    cat: `<path d="M24 46L26 12L52 30Z" fill="${c.mark}"/><path d="M96 46L94 12L68 30Z" fill="${c.fur}"/><path d="M30 36L31 21L43 30Z" fill="#f7a8a8"/><path d="M90 36L89 21L77 30Z" fill="#f7a8a8"/>`,
    fox: `<path d="M20 50L18 6L52 30Z" fill="${c.fur}"/><path d="M100 50L102 6L68 30Z" fill="${c.fur}"/><path d="M26 34L24 17L42 30Z" fill="#4b2a22"/><path d="M94 34L96 17L78 30Z" fill="#4b2a22"/>`,
    panda: `<circle cx="28" cy="28" r="14" fill="${c.mark}"/><circle cx="92" cy="28" r="14" fill="${c.mark}"/>`,
    rabbit: `<path d="M34 44C20 10 30 -6 40 2C50 10 52 28 50 40Z" fill="${c.fur}"/><path d="M86 44C104 24 112 22 108 10C100 0 78 16 70 40Z" fill="${c.fur}"/><path d="M39 36C31 14 35 6 39 9C44 14 46 26 45 36Z" fill="${c.mark}"/>` }[c.ear];
  const extra = {
    cat: `<path d="M22 58C24 34 40 27 58 27C54 40 42 50 22 58Z" fill="${c.mark}"/>`,
    fox: `<path d="M20 66C32 60 46 68 60 84C74 68 88 60 100 66C96 88 78 98 60 98C42 98 24 88 20 66Z" fill="${c.mark}"/>`,
    panda: `<ellipse cx="41" cy="63" rx="13" ry="15" fill="${c.mark}" transform="rotate(20 41 63)"/><ellipse cx="79" cy="63" rx="13" ry="15" fill="${c.mark}" transform="rotate(-20 79 63)"/>`,
    rabbit: `<path d="M38 36C46 24 74 24 84 38C72 34 66 42 60 48C56 40 48 34 38 36Z" fill="${c.shade}"/>` }[c.ear];
  const eye = x => `<ellipse cx="${x}" cy="64" rx="7.6" ry="9.6" fill="${c.ear === 'panda' ? '#fff' : '#2a1d2b'}"/><ellipse cx="${x}" cy="66" rx="5.6" ry="7" fill="${c.eye}"/><circle cx="${x - 2.4}" cy="60" r="2.8" fill="#fff"/><circle cx="${x + 2.6}" cy="69" r="1.5" fill="#fff"/>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="bg${i}" x2="0" y2="1"><stop stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient></defs><rect width="120" height="120" fill="url(#bg${i})"/><circle cx="60" cy="56" r="50" fill="#fff" fill-opacity=".22"/>
  <path d="M12 124C14 100 34 92 60 92C86 92 106 100 108 124Z" fill="${c.coat}"/><path d="M44 92L60 116L76 92L60 98Z" fill="${c.trim}"/><path d="M60 98V124" stroke="${c.trim}" stroke-width="3"/>
  ${ears}<path d="M18 62C18 40 36 26 60 26C84 26 102 40 102 62C102 84 84 98 60 98C36 98 18 84 18 62Z" fill="${c.fur}"/><path d="M102 60C102 84 84 98 60 98C50 98 40 95 33 91C66 94 90 84 96 46C100 50 102 55 102 60Z" fill="${c.shade}" fill-opacity=".6"/>${extra}
  ${eye(41)}${eye(79)}<ellipse cx="29" cy="77" rx="6" ry="3.4" fill="#ff7d8e" fill-opacity=".55"/><ellipse cx="91" cy="77" rx="6" ry="3.4" fill="#ff7d8e" fill-opacity=".55"/>
  <path d="M57 74H63L60 77.5Z" fill="#7a3b3b"/><path d="M52 80C54 85 59 85 60 80C61 85 66 85 68 80" fill="none" stroke="#7a3b3b" stroke-width="2.4" stroke-linecap="round"/></svg>`;
}
root.Art = { CAST, avatar };
})(window);
