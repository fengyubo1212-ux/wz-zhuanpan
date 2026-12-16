const { spawn } = require('node:child_process');
const path = require('node:path');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9337;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const chrome = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--window-size=430,1000',`--remote-debugging-port=${PORT}`,`--user-data-dir=${path.join(process.argv[3]||'.','p5')}`,'about:blank'], { stdio: 'ignore' });
  let page = null;
  for (let i = 0; i < 80 && !page; i++) { await sleep(250); try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(t => t.type === 'page'); } catch {} }
  if (!page) { console.error('chrome 未就绪'); process.exit(2); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params) => new Promise(res => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params: params || {} })); });
  const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: process.argv[2] });
  await sleep(2500);
  console.log('全选后命中:', await ev(`document.querySelector('[data-quick="lanes:all"]').click(), document.querySelector('[data-quick="classes:all"]').click(), document.getElementById('hitCount').textContent`));
  console.log('皮皮在全部中:', await ev(`WZ.HEROES.some(h=>h.cname==='皮皮')`));
  console.log('已绘制像素数:', await ev(`(function(){var c=document.getElementById('wheel');var d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;var n=0;for(var i=3;i<d.length;i+=4)if(d[i]>0)n++;return n;})()`));
  ws.close(); chrome.kill();
})();
