// Longest and typical time one expert decision takes. usage: node test/think.js <variant>
const { Game, AI } = require('./load'), v = process.argv[2] || 'hk', t = [];
const timed = f => function (...a) { const s = performance.now(), r = f.apply(this, a); t.push(performance.now() - s); return r; };
class T extends AI {} T.prototype.turn = timed(AI.prototype.turn); T.prototype.claim = timed(AI.prototype.claim);
(async () => { for (let i = 0; i < 40; i++) { const g = new Game({ variant: v, rounds: 1 }, [0, 1, 2, 3].map(() => new T(1)), e => { if (e === 'result') g.over = true; }); await g.playMatch(); }
  t.sort((a, b) => a - b); console.log(v, 'decision ms: median', t[t.length >> 1].toFixed(1), '99%', t[t.length * .99 | 0].toFixed(0), 'max', t[t.length - 1].toFixed(0)); })();
