// 截图若干状态用于人工验收：初始、少扇区、结果弹窗、手机视口
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9335;
const PAGE_URL = process.argv[2];
const OUT_DIR = process.argv[3] || '.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
    '--window-size=430,1000',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${path.join(OUT_DIR, 'chrome-profile3')}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      page = list.find((t) => t.type === 'page');
    } catch {}
  }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params) => new Promise((resolve) => {
    const mid = ++id; pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    return r.result?.result?.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(r.result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: PAGE_URL });
  await sleep(2500);

  // 1. 8 位英雄左右的可读性（中路 + 辅助 = 1 位；改用职业=辅助 24 位）
  await evaluate(`[...document.querySelectorAll('#classChips .chip')].find(b=>b.textContent==='辅助').click()`);
  await sleep(600);
  console.log('辅助数量:', await evaluate(`document.getElementById('hitCount').textContent`));
  await shot('state_few.png');

  // 2. 全部清空后旋转到结果弹窗
  await evaluate(`document.querySelector('[data-quick="lanes:none"]').click(); document.querySelector('[data-quick="classes:none"]').click()`);
  await sleep(300);
  await evaluate(`document.getElementById('spinBtn').click()`);
  await sleep(5200);
  console.log('弹窗可见:', await evaluate(`!document.getElementById('resultModal').hidden`));
  await shot('state_result.png');

  ws.close();
  chrome.kill();
}

main().catch((e) => { console.error(e.message); process.exit(1); });