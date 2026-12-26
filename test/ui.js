// Drives the real page in headless Chromium. usage: node test/ui.js <outdir> <scenario>
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const [, , out, name] = process.argv, S = {
  menu: { w: 873, h: 393 }, portrait: { w: 393, h: 873 }, tablet: { w: 1280, h: 800, v: 'hk' },
  hk: { w: 873, h: 393, v: 'hk', play: 1 }, jp: { w: 873, h: 393, v: 'jp', play: 1 }, tw: { w: 873, h: 393, v: 'tw', play: 1 }, touch: { w: 800, h: 360, v: 'jp', touch: 1 },
}[name];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mj-')), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((r, j) => { let b = ''; ch.stderr.on('data', d => { b += d; const m = b.match(/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); setTimeout(() => j(Error('no chromium: ' + b)), 20000); });
  let code = 0;
  try {
    const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'), ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise(r => ws.onopen = r);
    let n = 0; const wait = new Map(), errors = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m.result || m); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); if (errors.length) throw Error('page error: ' + errors[0]); return r.result?.value; };
    const shot = async s => fs.writeFileSync(path.join(out, `${name}-${s}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    const until = async (x, ms = 15000) => { if (process.env.PROBE) ms = 2500; for (let i = 0; i < ms / 50; i++) { if (await ev(x)) return true; await sleep(50); } return false; };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: S.w, height: S.h, deviceScaleFactor: 1.6, mobile: true });
    await send('Page.navigate', { url: 'file://' + path.resolve(__dirname, '../web/index.html') }); await until('!!window.App'); await sleep(500);
    if (!S.play) await shot('a');
    const tap = async sel => { const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`); if (!r) return false; for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 }); return true; };
    if (name === 'menu') { await tap('[data-h=rules]'); await sleep(150); await shot('rules'); await tap('[data-m=close]'); await tap('[data-h=set]'); await sleep(150); await shot('settings'); }
    if (S.touch || name === 'tablet') { // real taps through the interface
      await tap(`[data-c=${S.v}]`); await tap('[data-h=play]');
      let took = 0; for (let i = 0; i < 6; i++) {
        if (!await until('App.ask||!document.getElementById("modal").hidden', 25000)) throw Error('never my turn');
        if (await tap('[data-m=next]')) continue;
        if (await ev('App.ask.o.kind') === 'claim') { await tap('.act.pass'); await sleep(100); continue; }
        const before = await ev('App.game.players[0].river.length'); await tap('.mine .t:nth-child(' + (1 + i) + ')'); await sleep(120); if (i === 1) await shot('selected'); await tap('.mine .sel'); await sleep(150);
        if (await ev('App.game.players[0].river.length') !== before + 1) throw Error('tap did not discard'); took++;
      }
      await until('App.ask'); await shot('mid'); await ev('App.back()'); await sleep(100); await shot('pause'); await tap('[data-m=home]'); await sleep(200);
      if (!await ev('!!document.querySelector("[data-h=resume]")')) throw Error('no resume'); await tap('[data-h=resume]'); if (!await until('App.ask')) throw Error('resume failed'); console.log(name, 'discards by tap', took);
    }
    if (S.play) {
      await ev(`localStorage.setItem('mj.prefs',JSON.stringify({speed:2,sound:false,variant:'${S.v}'}))`); await send('Page.reload'); await sleep(400); await until('!!window.App');
      await ev(`window.__st=window.setTimeout;window.setTimeout=(f,ms)=>__st(f,window.__fast?0:ms);App.start({variant:'${S.v}',minFan:3,rounds:1})`);
      const auto = 'window.__b=new AI();window.__i=setInterval(()=>{const a=App.ask,g=App.game;if(!a||window.__hold)return;const p=g.players[0];App.answer(a.o.kind==="turn"?__b.turn(g,p,a.o):__b.claim(g,p,a.o)||{type:"pass"})},30)';
      await ev('window.__fast=1;' + auto);
      await until('App.game.left<50||!document.getElementById("modal").hidden'); await shot('late');
      let acts = 0, wins = 0, hands = 0; const t0 = Date.now();
      while (Date.now() - t0 < (process.env.PROBE ? 1000 : 45000)) {
        if (await ev('!!document.querySelector("[data-m=again]")')) { await shot('final'); break; }
        if (await ev('!!document.querySelector("[data-m=next]")')) { hands++; if (await ev('!!document.querySelector(".yaku")') && wins++ < 2) await shot('win' + wins); else if (!await ev('!!document.querySelector(".yaku")')) await shot('draw'); await ev('document.querySelector("[data-m=next]").click()'); }
        if (acts < 2) { await ev('window.__hold=1'); if (await ev('!!document.querySelector(".act") && App.game.players[0].river.length>5')) await shot('act' + ++acts); await ev('window.__hold=0'); }
        await sleep(20);
      }
      console.log(name, 'hands', hands, 'finished', await ev('!!document.querySelector("[data-m=again]")'), 'scores', JSON.stringify(await ev('App.game.scores')));
    }
    if (errors.length) { code = 1; console.log(name, 'JS ERRORS', errors.slice(0, 5).join('\n')); } else console.log(name, 'no JS errors');
  } catch (e) { code = 1; console.log(name, 'FAIL', e.message); }
  ch.kill(); await sleep(300); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code);
})();
