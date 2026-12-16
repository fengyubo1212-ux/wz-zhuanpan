// 用 Chrome DevTools Protocol 驱动无头浏览器，跑真实交互测试
const { spawn } = require('node:child_process');
const path = require('node:path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const PAGE_URL = process.argv[2];
const OUT_DIR = process.argv[3] || '.';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const profile = path.join(OUT_DIR, 'chrome-profile');
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--window-size=1280,900',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      if (targets.some((t) => t.type === 'page')) break;
    } catch {}
  }
  if (!targets) throw new Error('Chrome 未能启动调试端口');
  const page = targets.find((t) => t.type === 'page');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method) {
      events.push(msg);
    }
  });
  await new Promise((r) => ws.addEventListener('open', r));

  function send(method, params) {
    return new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
    });
  }

  async function evaluate(expression) {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.result?.exceptionDetails) {
      throw new Error('页面异常: ' + JSON.stringify(res.result.exceptionDetails));
    }
    return res.result?.result?.value;
  }

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Page.navigate', { url: PAGE_URL });
  await sleep(2500);

  const results = [];
  function check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ name, ok, actual, expected });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` | 实际=${JSON.stringify(actual)} 期望=${JSON.stringify(expected)}`}`);
  }

  // 1. 初始状态
  check('初始命中数', await evaluate('document.getElementById("hitCount").textContent'), '命中 140 位英雄');
  check('初始提示', await evaluate('document.getElementById("wheelHint").textContent'), '从 140 位英雄中抽取');
  check('chips 数量', await evaluate('document.querySelectorAll(".chip").length'), 11);
  check('开始按钮可用', await evaluate('document.getElementById("spinBtn").disabled'), false);
  check('canvas 已绘制', await evaluate('!!document.getElementById("wheel").getContext("2d").getImageData(240,60,1,1).data[3]'), true);

  // 2. 点「中路」
  await evaluate(`[...document.querySelectorAll('#laneChips .chip')].find(b=>b.textContent==='中路').click()`);
  await sleep(300);
  check('中路 chip 已选中', await evaluate(`[...document.querySelectorAll('#laneChips .chip')].find(b=>b.textContent==='中路').getAttribute('aria-pressed')`), 'true');
  const midCount = await evaluate('WZ.filter.filterHeroes(WZ.HEROES,{lanes:[2],classes:[]}).length');
  check('中路命中数', await evaluate('document.getElementById("hitCount").textContent'), `命中 ${midCount} 位英雄`);

  // 3. 多选：中路 + 打野（并集）
  await evaluate(`[...document.querySelectorAll('#laneChips .chip')].find(b=>b.textContent==='打野').click()`);
  await sleep(300);
  const union = await evaluate('WZ.filter.filterHeroes(WZ.HEROES,{lanes:[2,5],classes:[]}).length');
  check('中路+打野 并集命中数', await evaluate('document.getElementById("hitCount").textContent'), `命中 ${union} 位英雄`);

  // 4. 加职业筛选 → 交集
  await evaluate(`[...document.querySelectorAll('#classChips .chip')].find(b=>b.textContent==='法师').click()`);
  await sleep(300);
  const inter = await evaluate('WZ.filter.filterHeroes(WZ.HEROES,{lanes:[2,5],classes:[2]}).length');
  check('分路+职业 交集命中数', await evaluate('document.getElementById("hitCount").textContent'), `命中 ${inter} 位英雄`);

  // 5. 空集：清空后选 对抗路 + 射手（实测数据下这两个集合无交集）
  await evaluate(`document.querySelector('[data-quick="lanes:none"]').click(); document.querySelector('[data-quick="classes:none"]').click()`);
  await sleep(200);
  await evaluate(`[...document.querySelectorAll('#laneChips .chip')].find(b=>b.textContent==='对抗路').click()`);
  await evaluate(`[...document.querySelectorAll('#classChips .chip')].find(b=>b.textContent==='射手').click()`);
  await sleep(300);
  check('空集命中数', await evaluate('document.getElementById("hitCount").textContent'), '命中 0 位英雄');
  const emptyHint = await evaluate('document.getElementById("wheelHint").textContent');
  check('空集提示', emptyHint, '没有符合条件的英雄，换个筛选试试');
  check('空集按钮禁用', await evaluate('document.getElementById("spinBtn").disabled'), true);

  // 5b. 只剩一位：中路 + 辅助（实测只有元流之子(刺客)）
  await evaluate(`document.querySelector('[data-quick="lanes:none"]').click(); document.querySelector('[data-quick="classes:none"]').click()`);
  await sleep(200);
  await evaluate(`[...document.querySelectorAll('#laneChips .chip')].find(b=>b.textContent==='中路').click()`);
  await evaluate(`[...document.querySelectorAll('#classChips .chip')].find(b=>b.textContent==='辅助').click()`);
  await sleep(300);
  check('一位命中数', await evaluate('document.getElementById("hitCount").textContent'), '命中 1 位英雄');
  check('一位提示', await evaluate('document.getElementById("wheelHint").textContent'), '只剩 1 位英雄了：元流之子(刺客)');
  check('一位按钮禁用', await evaluate('document.getElementById("spinBtn").disabled'), true);

  // 6. 恢复全部并旋转
  await evaluate(`document.querySelector('[data-quick="lanes:none"]').click(); document.querySelector('[data-quick="classes:none"]').click()`);
  await sleep(300);
  check('清空后回到全部', await evaluate('document.getElementById("hitCount").textContent'), '命中 140 位英雄');

  // 7. 观察旋转 & 结果一致性（把时长调短以加速：直接调用内部逻辑校验）
  const spinCheck = await evaluate(`(function(){
    return new Promise(function(resolve){
      var btn = document.getElementById('spinBtn');
      var seen = {disabledDuringSpin:null, modalShown:false, name:'', title:'', tags:[], avatarSrc:'', consistent:null};
      btn.click();
      seen.disabledDuringSpin = btn.disabled;
      var t = setInterval(function(){
        if (!document.getElementById('resultModal').hidden) {
          clearInterval(t);
          seen.modalShown = true;
          seen.name = document.getElementById('resultName').textContent;
          seen.title = document.getElementById('resultTitle').textContent;
          seen.tags = [...document.querySelectorAll('#resultTags .tag')].map(e=>e.textContent);
          seen.avatarSrc = document.getElementById('resultAvatar').getAttribute('src');
          resolve(seen);
        }
      }, 50);
      setTimeout(function(){ clearInterval(t); resolve(seen); }, 9000);
    });
  })()`);
  check('旋转中按钮禁用', spinCheck.disabledDuringSpin, true);
  check('结果弹窗出现', spinCheck.modalShown, true);
  check('结果有英雄名', spinCheck.name.length > 0, true);
  check('结果有职业/分路标签', spinCheck.tags.length > 0, true);
  check('头像地址正确', /heroimg\/\d+\/\d+\.jpg$/.test(spinCheck.avatarSrc), true);
  const heroInPool = await evaluate(`WZ.HEROES.some(h=>h.cname===${JSON.stringify(spinCheck.name)})`);
  check('结果是英雄库中的英雄', heroInPool, true);
  console.log(`   结果英雄: ${spinCheck.name} / ${spinCheck.title} / ${spinCheck.tags.join(',')}`);

  // 8. 指针与结果一致性：用数学层大量模拟
  const consistent = await evaluate(`(function(){
    var M = WZ.wheelMath, bad = 0;
    for (var n = 2; n <= 24; n += 1) {
      for (var t = 0; t < n; t++) {
        for (var k = 0; k < 40; k++) {
          var cur = Math.random() * 100;
          var p = M.planSpin({currentRotation: cur, slotCount: n, targetIndex: t, turns: 6, rng: Math.random});
          if (M.indexAtPointer(p.endRotation, n) !== t) bad++;
        }
      }
    }
    return bad;
  })()`);
  check('角度反推无失配', consistent, 0);

  // 9. 再抽一次
  await evaluate(`document.getElementById('againBtn').click()`);
  await sleep(500);
  check('再抽一次后弹窗关闭', await evaluate('document.getElementById("resultModal").hidden'), true);

  // 10. 旋转结束后按钮恢复

  // 11. 无控制台报错
  const errors = events
    .filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
    .map((e) => e.params.entry.text);
  const pageErrors = events
    .filter((e) => e.method === 'Runtime.exceptionThrown')
    .map((e) => e.params.exceptionDetails.text);
  check('无控制台错误', errors.concat(pageErrors), []);

  // 12. 移动端视口无横向滚动
  await send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 667, deviceScaleFactor: 2, mobile: true,
  });
  await sleep(600);
  check('375px 无横向滚动', await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true);
  check('转盘在视口内', await evaluate(`(function(){var r=document.getElementById('wheel').getBoundingClientRect();return r.width>0 && r.left>=0 && r.right<=window.innerWidth+0.5;})()`), true);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== ${results.length - failed.length}/${results.length} 通过 ===`);

  ws.close();
  chrome.kill();
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error('测试脚本异常:', err.message);
  process.exit(2);
});