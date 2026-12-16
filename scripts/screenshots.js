// 截取分路选择页与各分路转盘页的截图
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PAGE_URL = process.argv[2];
const OUT_DIR = process.argv[3] || 'screenshots';
const PORT = 9460;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const profile = path.join(OUT_DIR, 'chrome-profile');
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
    '--window-size=430,1000', `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 100 && !page; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      page = list.find((t) => t.type === 'page');
    } catch {}
  }
  if (!page) throw new Error('Chrome 调试端口未就绪：' + PORT);

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  await new Promise((r) => ws.addEventListener('open', r));

  const send = (method, params) => new Promise((res) => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  const ev = async (e) => {
    const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text);
    return r.result?.result?.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT_DIR, name + '.png');
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    console.log('saved', file);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: PAGE_URL });
  await sleep(2500);

  await shot('01-picker');

  const lanes = await ev(`[...document.querySelectorAll('.lane-card')].map(function(b){return b.querySelector('.lane-name').textContent;})`);
  const slug = ['01', '02', '03', '04', '05'];
  for (let i = 0; i < lanes.length; i++) {
    await ev(`[...document.querySelectorAll('.lane-card')][${i}].click()`);
    await sleep(700);
    await shot(`${slug[i]}-wheel-${lanes[i]}`);
    if (i === 3) {
      await ev(`document.getElementById('spinBtn').click()`);
      await sleep(5200);
      await shot('04b-result');
      console.log('结果:', await ev(`document.getElementById('resultName').textContent`));
    }
    await ev(`document.getElementById('backBtn').click()`);
    await sleep(300);
  }

  ws.close();
  chrome.kill();
}

main().catch((e) => { console.error('截图失败:', e.message); process.exit(1); });
