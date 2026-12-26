// Regenerates the Play Store graphics from the real game. usage: node store/make-graphics.js   (needs chromium, rsvg-convert, magick)
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const out = path.join(__dirname, 'graphics'), sleep = ms => new Promise(r => setTimeout(r, ms));
// each shot autoplays its own seeded match until `when` is true
const mine = 'const g=App.game,a=App.ask,o=a&&a.o,p=g.players[0]';
const SHOTS = [
  ['1-menu', null], ['2-hong-kong', 'hk', 3, `${mine};return o&&o.kind=="claim"&&(o.pon.length||o.chi.length)&&g.left<48&&g.left>20`],
  ['3-riichi', 'jp', 5, `${mine};return o&&o.riichi&&o.riichi.length&&g.left<48`], ['4-score', 'jp', 8, `const e=document.querySelector(".yaku");return e&&e.children.length>=4&&document.querySelector(".winner h2").textContent.startsWith("你")`],
  ['5-taiwan', 'tw', 2, `${mine};return o&&o.kind=="turn"&&p.melds.length>=2&&p.drawn!==null&&g.left<44`], ['6-rules', 'rules'], ['feature', 'feature'],
];
async function make([name, v, seed, when]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mj-')), feature = v === 'feature';
  const ch = spawn(process.env.CHROME || 'chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const port = await new Promise((r, j) => { let b = ''; ch.on('error', j); ch.stderr.on('data', d => { b += d; const m = b.match(/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); setTimeout(() => j(Error('no browser')), 15000); });
    const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let n = 0; const wait = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m.result || m); };
    const send = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); if (r.exceptionDetails) throw Error(name + ': ' + r.exceptionDetails.exception.description); return r.result.value; };
    await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', feature ? { width: 1024, height: 500, deviceScaleFactor: 1, mobile: true } : { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: true });
    await send('Page.navigate', { url: 'file://' + path.resolve(__dirname, '../web/index.html') });
    for (let i = 0; i < 100 && !await ev('!!window.App'); i++) await sleep(50);
    if (v === 'rules') await ev('document.querySelector("[data-h=rules]").click()');
    else if (feature) await ev(`document.head.insertAdjacentHTML('beforeend','<style>#f{position:fixed;inset:0;background:linear-gradient(100deg,#e9574f 0 47%,#1f7f78 47.1%)}#f h1{left:56px;top:112px;font-size:98px}#f h1 small{font-size:38px}#f .fan{--w:58px;left:66px;bottom:74px}#f .cast{left:530px;top:122px}#f .cast div{width:164px;height:226px}#f .cast svg{width:226px;height:226px;margin-left:-31px}</style>');
      document.body.innerHTML='<div id="f"><h1>にゃん雀<small>Nyanjan Mahjong</small></h1><div class="cast">'+[1,0,3].map(i=>'<div>'+Art.avatar(i)+'</div>').join('')+'</div><div class="fan">'+[31,32,33,27,18].map(k=>'<div class="t"><b class="f'+k+'"></b></div>').join('')+'</div></div>'`);
    else if (when) {
      await ev(`(()=>{let s=${seed}*7919;const rand=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
        const st=setTimeout;window.setTimeout=(f,ms)=>st(f,window.__done?ms:0);const b=new AI(),cond=()=>{${when}};
        const start=()=>App.start({variant:'${v}',minFan:3,rounds:4,rand});start();
        window.__i=setInterval(()=>{if(cond()){window.__done=1;clearInterval(__i);return}if(document.querySelector('[data-m=again]'))return start();const m=document.querySelector('[data-m=next]');if(m)return m.click();const a=App.ask,g=App.game;if(a){const p=g.players[0];App.answer(a.o.kind=='turn'?b.turn(g,p,a.o):b.claim(g,p,a.o)||{type:'pass'})}},8)})()`);
      let ok = false; for (let i = 0; i < 400 && !(ok = await ev('!!window.__done')); i++) await sleep(100);
      if (!ok) throw Error(name + ': scene not reached');
    }
    await sleep(700);
    const f = path.join(out, (feature ? 'feature-graphic' : 'screenshot-' + name) + '.png');
    fs.writeFileSync(f, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    execFileSync('magick', [f, '-alpha', 'off', 'PNG24:' + f]);
  } finally { ch.kill(); await sleep(300); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
}
execFileSync('rsvg-convert', ['-w', '512', '-h', '512', path.join(out, 'icon.svg'), '-o', path.join(out, 'icon-512.png')]);
execFileSync('magick', [path.join(out, 'icon-512.png'), 'PNG32:' + path.join(out, 'icon-512.png')]);
Promise.all(SHOTS.map(make)).catch(e => { console.error(e.message); process.exitCode = 1; });
