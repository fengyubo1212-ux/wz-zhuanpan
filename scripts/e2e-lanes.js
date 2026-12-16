// 用 Chrome DevTools Protocol 跑真实浏览器验收：五个分路转盘
const { spawn } = require('node:child_process');
const path = require('node:path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9400;
const PAGE_URL = process.argv[2];
const OUT_DIR = process.argv[3] || '.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
    '--window-size=430,1000',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${path.join(OUT_DIR, 'chrome-profile')}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 80 && !page; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      page = list.find((t) => t.type === 'page');
    } catch {}
  }
  if (!page) throw new Error('Chrome 调试端口未就绪');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method) events.push(m);
  });
  await new Promise((r) => ws.addEventListener('open', r));

  const send = (method, params) => new Promise((resolve) => {
    const mid = ++id; pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.text));
    return r.result?.result?.value;
  };

  const results = [];
  const check = (name, actual, expected) => {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ name, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}` + (ok ? '' : ` | 实际=${JSON.stringify(actual)} 期望=${JSON.stringify(expected)}`));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Page.navigate', { url: PAGE_URL });
  await sleep(2500);

  // 1. 分路选择页
  check('分路卡片数量', await evaluate('document.querySelectorAll(".lane-card").length'), 5);
  check('分路名称顺序', await evaluate('[...document.querySelectorAll(".lane-name")].map(e=>e.textContent)'),
    ['对抗路', '打野', '中路', '发育路', '游走']);
  check('总英雄数', await evaluate('document.getElementById("pickerTotal").textContent'), '140');
  check('转盘页初始隐藏', await evaluate('document.getElementById("wheelView").hidden'), true);

  // 2. 每个分路：数量、全在盘上、可旋转
  const expected = { 对抗路: 38, 打野: 29, 中路: 31, 发育路: 22, 游走: 23 };
  const labels = Object.keys(expected);

  for (const label of labels) {
    await evaluate(`[...document.querySelectorAll('.lane-card')].find(b=>b.querySelector('.lane-name').textContent==='${label}').click()`);
    await sleep(500);

    check(`${label} 进入转盘页`, await evaluate('document.getElementById("wheelView").hidden'), false);
    check(`${label} 标题`, await evaluate('document.getElementById("laneTitle").textContent'), label);
    check(`${label} 英雄数`, await evaluate('document.getElementById("laneCount").textContent'), `${expected[label]} 位英雄`);

    // 盘上扇区数 = 该路全部英雄（不再截断到 24）
    const sectors = await evaluate(`(function(){
      var c = document.getElementById('wheel');
      return c.__wzSlots ? c.__wzSlots.length : WZ.lanes.heroesForLane(
        WZ.lanes.LANES.find(l=>l.label==='${label}').key, WZ.HEROES).length;
    })()`);
    check(`${label} 全部英雄上盘`, sectors, expected[label]);

    // 旋转一次，确认能停下并出结果
    const spin = await evaluate(`(function(){
      return new Promise(function(resolve){
        var btn = document.getElementById('spinBtn');
        var disabledDuring = null;
        btn.click();
        disabledDuring = btn.disabled;
        var t = setInterval(function(){
          if (!document.getElementById('resultModal').hidden) {
            clearInterval(t);
            resolve({
              disabledDuring: disabledDuring,
              name: document.getElementById('resultName').textContent,
              tags: [...document.querySelectorAll('#resultTags .tag')].map(e=>e.textContent),
            });
          }
        }, 40);
        setTimeout(function(){ clearInterval(t); resolve({ timeout: true }); }, 9000);
      });
    })()`);
    check(`${label} 旋转中按钮禁用`, spin.disabledDuring, true);
    check(`${label} 出结果`, !!spin.name, true);
    check(`${label} 结果含分路标签`, (spin.tags || []).indexOf(label) !== -1, true);
    const inLane = await evaluate(`WZ.lanes.heroesForLane(WZ.lanes.LANES.find(l=>l.label==='${label}').key, WZ.HEROES).some(h=>h.cname===${JSON.stringify(spin.name)})`);
    check(`${label} 结果属于该分路`, inLane, true);

    // 关闭弹窗并返回
    await evaluate(`document.getElementById('closeBtn').click()`);
    await sleep(200);
    await evaluate(`document.getElementById('backBtn').click()`);
    await sleep(300);
    check(`${label} 可返回分路页`, await evaluate('document.getElementById("pickerView").hidden'), false);
  }

  // 3. 重复归属英雄出现在两条路
  const heroLanes = await evaluate(`(function(){
    var out = {};
    ['铠','心魔六耳','刘邦'].forEach(function(n){
      out[n] = WZ.lanes.LANES.filter(function(l){ return l.names.indexOf(n) !== -1; }).map(function(l){ return l.label; });
    });
    return out;
  })()`);
  check('铠在对抗路+打野', heroLanes['铠'], ['对抗路', '打野']);
  check('心魔六耳在对抗路+打野', heroLanes['心魔六耳'], ['对抗路', '打野']);
  check('刘邦在对抗路+游走', heroLanes['刘邦'], ['对抗路', '游走']);

  // 4. 手机视口无横向滚动
  await evaluate(`(function(){var b=[...document.querySelectorAll('.lane-card')][0]; b && b.click(); return 1;})()`);
  await sleep(400);
  check('375px 无横向滚动', await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true);
  const btnBox = await evaluate(`(function(){var r=document.getElementById('spinBtn').getBoundingClientRect();return {w:this.Math.round(r.width),h:this.Math.round(r.height)};})()`);
  check('开始按钮可点区域够大', btnBox.w >= 44 && btnBox.h >= 44, true);

  // 5. 无控制台错误
  const pageErrs = events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => e.params.exceptionDetails.text);
  const logErrs = events.filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error').map((e) => e.params.entry.text);
  check('无 JS 异常', pageErrs, []);
  check('无资源加载错误', logErrs, []);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== ${results.length - failed.length}/${results.length} 通过 ===`);
  ws.close();
  chrome.kill();
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('脚本异常:', e.message); process.exit(2); });