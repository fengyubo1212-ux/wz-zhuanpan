# 王者荣耀选英雄转盘 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做一个纯静态、手机可用的《王者荣耀》英雄随机转盘，可按分路/职业筛选后旋转抽英雄。

**Architecture:** 不用构建工具、不用打包、双击 `index.html` 就能跑。因此所有脚本用「classic script + UMD-lite 挂载」写法（浏览器挂到 `window.WZ`，Node 下 `module.exports`），既能在 `file://` 下直接运行，又能被 `node --test` 直接测试。纯逻辑（筛选、转盘角度数学）与 DOM/Canvas 渲染、UI 接线分离，逻辑层全部可单测。

**Tech Stack:** 原生 HTML/CSS/JS（ES2020）、Canvas 2D、`requestAnimationFrame`、Node 22 内置 `node --test`（仅测试用，运行时不依赖 Node）。

---

## 文件结构

```
index.html              页面结构与静态文案
css/styles.css          样式与响应式
js/heroes.js            英雄数据（脚本生成，勿手改）
js/wheel-math.js        纯函数：均匀抽人、洗牌、旋转角度计算、角度反推下标
js/filter.js            纯函数：按分路/职业筛选，构建转盘槽位
js/wheel.js             Canvas 绘制 + 旋转动画（依赖 DOM，不做单测）
js/app.js               UI 接线：筛选 chips、状态、结果卡片
scripts/gen-heroes.mjs  从官方 herolist.json 生成 js/heroes.js
tests/wheel-math.test.js
tests/filter.test.js
```

依赖方向：`wheel-math.js` / `filter.js` 不依赖任何东西 → `wheel.js` 依赖 `wheel-math.js` → `app.js` 依赖全部。`heroes.js` 被 `app.js` 与测试共同读取。

路由约定：页面加载顺序固定为 heroes → wheel-math → filter → wheel → app。

---

### Task 1: 生成英雄静态数据

**Files:**
- Create: `scripts/gen-heroes.mjs`
- Create: `js/heroes.js`（脚本产物）

- [ ] **Step 1: 写生成脚本**

创建 `scripts/gen-heroes.mjs`：

```js
// 从腾讯官方英雄列表生成静态数据文件，运行：node scripts/gen-heroes.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = 'https://pvp.qq.com/web201605/js/herolist.json';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../js/heroes.js');

const res = await fetch(SRC, { headers: { 'User-Agent': 'Mozilla/5.0' } });
if (!res.ok) throw new Error(`下载英雄列表失败: ${res.status}`);
const raw = await res.json();

function toNums(value) {
  if (!value) return [];
  return String(value)
    .split('|')
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v));
}

const heroes = raw
  .filter((h) => h.cname && h.ename)
  .map((h) => {
    const types = [h.hero_type, h.hero_type2].filter(Boolean).map(Number);
    return {
      ename: Number(h.ename),
      cname: h.cname,
      title: h.title || '',
      types: [...new Set(types)],
      roles: toNums(h.roles),
    };
  })
  .filter((h) => h.roles.length > 0)
  .sort((a, b) => a.ename - b.ename);

const header = `// 自动生成，请勿手改。来源：${SRC}
// 分路 roles：1 对抗路 / 2 中路 / 3 发育路 / 4 游走 / 5 打野
// 职业 types：1 战士 / 2 法师 / 3 坦克 / 4 刺客 / 5 射手 / 6 辅助
(function (root) {
  var HEROES = ${JSON.stringify(heroes, null, 0)};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HEROES: HEROES };
  } else {
    root.WZ = root.WZ || {};
    root.WZ.HEROES = HEROES;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, header, 'utf8');
console.log(`已写入 ${heroes.length} 位英雄 -> ${OUT}`);
```

- [ ] **Step 2: 运行脚本生成数据**

Run: `node scripts/gen-heroes.mjs`
Expected: 输出类似 `已写入 140 位英雄 -> .../js/heroes.js`

- [ ] **Step 3: 验证数据可被 Node 读取且字段正确**

Run:
```bash
node -e "const {HEROES}=require('./js/heroes.js'); console.log(HEROES.length); console.log(JSON.stringify(HEROES.find(h=>h.cname==='廉颇'))); console.log(HEROES.every(h=>h.roles.length>0 && h.types.length>0));"
```
Expected: 打印英雄数量（≥120）、廉颇对象（含 `ename:105`、`roles:[1,5]`、`types:[3]`）、最后一行 `true`

- [ ] **Step 4: 提交**

```bash
git add scripts/gen-heroes.mjs js/heroes.js
git commit -m "feat: 生成英雄静态数据"
```

---

### Task 2: 转盘数学（纯函数，TDD）

**Files:**
- Create: `tests/wheel-math.test.js`
- Create: `js/wheel-math.js`

- [ ] **Step 1: 写失败的测试**

创建 `tests/wheel-math.test.js`：

```js
const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/wheel-math.js');

// 可复现的伪随机数发生器，避免测试 flaky
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('normalizeAngle 把任意角度收敛到 [0, 2π)', () => {
  assert.ok(Math.abs(M.normalizeAngle(-Math.PI / 2) - (Math.PI * 1.5)) < 1e-9);
  assert.ok(Math.abs(M.normalizeAngle(Math.PI * 4 + 1) - 1) < 1e-9);
  assert.ok(M.normalizeAngle(Math.PI * 2) < 1e-9);
});

test('easeOutQuart 单调递增且端点正确', () => {
  assert.strictEqual(M.easeOutQuart(0), 0);
  assert.strictEqual(M.easeOutQuart(1), 1);
  let prev = -1;
  for (let i = 0; i <= 10; i++) {
    const v = M.easeOutQuart(i / 10);
    assert.ok(v >= prev);
    prev = v;
  }
});

test('indexAtPointer 与 planSpin 一致：落在指定扇区', () => {
  for (const slotCount of [2, 3, 7, 24]) {
    for (let target = 0; target < slotCount; target++) {
      const rng = seeded(slotCount * 100 + target);
      const plan = M.planSpin({
        currentRotation: 0,
        slotCount,
        targetIndex: target,
        turns: 6,
        rng,
      });
      assert.strictEqual(M.indexAtPointer(plan.endRotation, slotCount), target);
      assert.ok(plan.endRotation > 6 * Math.PI * 2);
    }
  }
});

test('planSpin 从非零起始角也能对准（连转两次）', () => {
  const rng = seeded(7);
  const first = M.planSpin({ currentRotation: 0, slotCount: 12, targetIndex: 3, turns: 5, rng });
  const second = M.planSpin({
    currentRotation: first.endRotation,
    slotCount: 12,
    targetIndex: 9,
    turns: 5,
    rng,
  });
  assert.strictEqual(M.indexAtPointer(second.endRotation, 12), 9);
});

test('buildWheel 数量不超过上限，且目标必在盘上', () => {
  const heroes = Array.from({ length: 100 }, (_, i) => ({ cname: `H${i}` }));
  const rng = seeded(42);
  const { slots, targetIndex } = M.buildWheel(heroes, 24, rng);
  assert.strictEqual(slots.length, 24);
  assert.strictEqual(new Set(slots).size, 24);
  assert.ok(slots[targetIndex]);
  // 盘上每位英雄都来自原始集合
  for (const s of slots) assert.ok(heroes.includes(s));
});

test('buildWheel 数量不足上限时全部上盘', () => {
  const heroes = Array.from({ length: 8 }, (_, i) => ({ cname: `H${i}` }));
  const { slots, targetIndex } = M.buildWheel(heroes, 24, seeded(1));
  assert.strictEqual(slots.length, 8);
  assert.ok(targetIndex >= 0 && targetIndex < 8);
});

test('buildWheel 目标英雄分布均匀（每个英雄都可能被抽中）', () => {
  const heroes = Array.from({ length: 100 }, (_, i) => ({ cname: `H${i}` }));
  const rng = seeded(2024);
  const counts = new Map();
  for (let i = 0; i < 8000; i++) {
    const { slots, targetIndex } = M.buildWheel(heroes, 24, rng);
    const name = slots[targetIndex].cname;
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  // 100 个英雄，8000 次，理论每次 80。允许较大浮动但要求全部出现过
  assert.strictEqual(counts.size, 100);
  for (const c of counts.values()) {
    assert.ok(c > 30 && c < 150, `分布异常: ${c}`);
  }
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/wheel-math.test.js`
Expected: FAIL，报 `Cannot find module '../js/wheel-math.js'`

- [ ] **Step 3: 写实现**

创建 `js/wheel-math.js`：

```js
// 转盘纯数学：均匀抽取、洗牌、旋转角度计算、角度反推下标
(function (root) {
  var TWO_PI = Math.PI * 2;
  var POINTER_ANGLE = -Math.PI / 2; // 指针固定在 12 点方向（canvas 坐标系）

  function normalizeAngle(angle) {
    var r = angle % TWO_PI;
    return r < 0 ? r + TWO_PI : r;
  }

  function easeOutQuart(t) {
    var inv = 1 - t;
    return 1 - inv * inv * inv * inv;
  }

  function pickIndex(count, rng) {
    return Math.min(count - 1, Math.floor(rng() * count));
  }

  function shuffleInPlace(list, rng) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = pickIndex(i + 1, rng);
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  // 先均匀抽 1 位目标，再构造上盘的槽位；超过上限时目标必然在盘上
  function buildWheel(heroes, maxSlots, rng) {
    var targetPosition = pickIndex(heroes.length, rng);
    var target = heroes[targetPosition];
    if (heroes.length <= maxSlots) {
      return { slots: heroes.slice(), targetIndex: targetPosition };
    }
    var others = [];
    for (var i = 0; i < heroes.length; i++) {
      if (i !== targetPosition) others.push(heroes[i]);
    }
    shuffleInPlace(others, rng);
    var slots = [target].concat(others.slice(0, maxSlots - 1));
    shuffleInPlace(slots, rng);
    return { slots: slots, targetIndex: slots.indexOf(target) };
  }

  // 算出一次旋转的终点角度：整圈 + 对准目标扇区（含扇区内随机偏移）
  function planSpin(options) {
    var currentRotation = options.currentRotation;
    var slotCount = options.slotCount;
    var targetIndex = options.targetIndex;
    var turns = options.turns;
    var rng = options.rng;
    var segment = TWO_PI / slotCount;
    var jitter = (rng() * 0.8 - 0.4) * segment;
    var localAngle = (targetIndex + 0.5) * segment + jitter;
    var delta = normalizeAngle(POINTER_ANGLE - localAngle - currentRotation);
    return {
      endRotation: currentRotation + turns * TWO_PI + delta,
      segment: segment,
    };
  }

  function indexAtPointer(rotation, slotCount) {
    var segment = TWO_PI / slotCount;
    var local = normalizeAngle(POINTER_ANGLE - rotation);
    return Math.floor(local / segment) % slotCount;
  }

  function rotationAt(startRotation, endRotation, progress) {
    return startRotation + (endRotation - startRotation) * easeOutQuart(progress);
  }

  var api = {
    TWO_PI: TWO_PI,
    POINTER_ANGLE: POINTER_ANGLE,
    normalizeAngle: normalizeAngle,
    easeOutQuart: easeOutQuart,
    pickIndex: pickIndex,
    shuffleInPlace: shuffleInPlace,
    buildWheel: buildWheel,
    planSpin: planSpin,
    indexAtPointer: indexAtPointer,
    rotationAt: rotationAt,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.WZ = root.WZ || {};
    root.WZ.wheelMath = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test tests/wheel-math.test.js`
Expected: 全部 PASS（6 个测试）

- [ ] **Step 5: 提交**

```bash
git add js/wheel-math.js tests/wheel-math.test.js
git commit -m "feat: 转盘角度与抽人数学（含单测）"
```

---

### Task 3: 筛选逻辑（纯函数，TDD）

**Files:**
- Create: `tests/filter.test.js`
- Create: `js/filter.js`

- [ ] **Step 1: 写失败的测试**

创建 `tests/filter.test.js`：

```js
const test = require('node:test');
const assert = require('node:assert');
const F = require('../js/filter.js');

const HEROES = [
  { cname: '廉颇', roles: [1, 5], types: [3] },
  { cname: '小乔', roles: [2], types: [2] },
  { cname: '赵云', roles: [2], types: [1, 4] },
  { cname: '后羿', roles: [3], types: [5] },
  { cname: '张飞', roles: [4], types: [3, 6] },
];

test('两组都不选时返回全部英雄', () => {
  assert.strictEqual(F.filterHeroes(HEROES, { lanes: [], classes: [] }).length, 5);
});

test('单分路筛选', () => {
  const names = F.filterHeroes(HEROES, { lanes: [2], classes: [] }).map((h) => h.cname);
  assert.deepStrictEqual(names, ['小乔', '赵云']);
});

test('多分路为并集', () => {
  const names = F.filterHeroes(HEROES, { lanes: [3, 4], classes: [] }).map((h) => h.cname);
  assert.deepStrictEqual(names, ['后羿', '张飞']);
});

test('多职业为并集', () => {
  const names = F.filterHeroes(HEROES, { lanes: [], classes: [2, 5] }).map((h) => h.cname);
  assert.deepStrictEqual(names, ['小乔', '后羿']);
});

test('分路与职业取交集', () => {
  const names = F.filterHeroes(HEROES, { lanes: [1], classes: [3] }).map((h) => h.cname);
  assert.deepStrictEqual(names, ['廉颇']);
  assert.strictEqual(F.filterHeroes(HEROES, { lanes: [3], classes: [2] }).length, 0);
});

test('双职业英雄在任一职业下都会命中', () => {
  const names = F.filterHeroes(HEROES, { lanes: [], classes: [6] }).map((h) => h.cname);
  assert.deepStrictEqual(names, ['张飞']);
});

test('laneLabel / classLabel 返回中文名，未知编码返回空串', () => {
  assert.strictEqual(F.laneLabel(5), '打野');
  assert.strictEqual(F.classLabel(6), '辅助');
  assert.strictEqual(F.laneLabel(99), '');
});

test('heroLabels 输出分路与职业的中文标签', () => {
  assert.deepStrictEqual(F.heroLabels(HEROES[0]), {
    lanes: ['对抗路', '打野'],
    classes: ['坦克'],
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/filter.test.js`
Expected: FAIL，报 `Cannot find module '../js/filter.js'`

- [ ] **Step 3: 写实现**

创建 `js/filter.js`：

```js
// 英雄筛选与标签
(function (root) {
  var LANE_LABELS = { 1: '对抗路', 2: '中路', 3: '发育路', 4: '游走', 5: '打野' };
  var CLASS_LABELS = { 1: '战士', 2: '法师', 3: '坦克', 4: '刺客', 5: '射手', 6: '辅助' };

  var LANE_OPTIONS = [
    { value: 1, label: '对抗路' },
    { value: 2, label: '中路' },
    { value: 3, label: '发育路' },
    { value: 4, label: '游走' },
    { value: 5, label: '打野' },
  ];

  var CLASS_OPTIONS = [
    { value: 1, label: '战士' },
    { value: 2, label: '法师' },
    { value: 3, label: '坦克' },
    { value: 4, label: '刺客' },
    { value: 5, label: '射手' },
    { value: 6, label: '辅助' },
  ];

  function laneLabel(value) {
    return LANE_LABELS[value] || '';
  }

  function classLabel(value) {
    return CLASS_LABELS[value] || '';
  }

  function heroLabels(hero) {
    return {
      lanes: (hero.roles || []).map(laneLabel).filter(Boolean),
      classes: (hero.types || []).map(classLabel).filter(Boolean),
    };
  }

  function hitsAny(codes, selected) {
    if (!selected.length) return true;
    for (var i = 0; i < codes.length; i++) {
      if (selected.indexOf(codes[i]) !== -1) return true;
    }
    return false;
  }

  function filterHeroes(heroes, options) {
    var lanes = options.lanes || [];
    var classes = options.classes || [];
    return heroes.filter(function (hero) {
      return hitsAny(hero.roles || [], lanes) && hitsAny(hero.types || [], classes);
    });
  }

  var api = {
    LANE_OPTIONS: LANE_OPTIONS,
    CLASS_OPTIONS: CLASS_OPTIONS,
    laneLabel: laneLabel,
    classLabel: classLabel,
    heroLabels: heroLabels,
    filterHeroes: filterHeroes,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.WZ = root.WZ || {};
    root.WZ.filter = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test tests/filter.test.js`
Expected: 8 个测试全部 PASS

- [ ] **Step 5: 提交**

```bash
git add js/filter.js tests/filter.test.js
git commit -m "feat: 英雄筛选逻辑（含单测）"
```

---

### Task 4: 页面骨架与样式

**Files:**
- Create: `index.html`
- Create: `css/styles.css`

- [ ] **Step 1: 写页面结构**

创建 `index.html`：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#0d1220" />
  <title>王者荣耀 · 选英雄转盘</title>
  <link rel="stylesheet" href="css/styles.css" />
</head>
<body>
  <main class="app">
    <header class="app-header">
      <h1>打野还是辅助？让转盘决定</h1>
      <p class="app-sub">先筛分路和职业，再转到哪玩哪</p>
    </header>

    <section class="filters" aria-label="英雄筛选">
      <div class="filter-group">
        <div class="filter-head">
          <span class="filter-title">分路</span>
          <div class="filter-quick">
            <button type="button" class="link-btn" data-quick="lanes:all">全选</button>
            <button type="button" class="link-btn" data-quick="lanes:none">清空</button>
          </div>
        </div>
        <div class="chips" id="laneChips"></div>
      </div>

      <div class="filter-group">
        <div class="filter-head">
          <span class="filter-title">职业</span>
          <div class="filter-quick">
            <button type="button" class="link-btn" data-quick="classes:all">全选</button>
            <button type="button" class="link-btn" data-quick="classes:none">清空</button>
          </div>
        </div>
        <div class="chips" id="classChips"></div>
      </div>

      <p class="hit-count" id="hitCount">命中 0 位英雄</p>
    </section>

    <section class="wheel-area">
      <div class="wheel-stage">
        <canvas id="wheel" aria-label="英雄转盘"></canvas>
        <button type="button" class="wheel-start" id="spinBtn">开始</button>
      </div>
      <p class="wheel-hint" id="wheelHint"></p>
    </section>
  </main>

  <div class="modal" id="resultModal" hidden>
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="resultName">
      <p class="modal-kicker">本局英雄</p>
      <div class="avatar-wrap">
        <img class="avatar avatar-lg" id="resultAvatar" alt="" />
        <span class="avatar-fallback" id="resultFallback"></span>
      </div>
      <h2 id="resultName"></h2>
      <p class="result-title" id="resultTitle"></p>
      <div class="result-tags" id="resultTags"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="closeBtn">关闭</button>
        <button type="button" class="btn btn-primary" id="againBtn">再抽一次</button>
      </div>
    </div>
  </div>

  <script src="js/heroes.js"></script>
  <script src="js/wheel-math.js"></script>
  <script src="js/filter.js"></script>
  <script src="js/wheel.js"></script>
  <script src="js/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: 写样式**

创建 `css/styles.css`：

```css
:root {
  --bg: #0d1220;
  --bg-soft: #141b2d;
  --line: rgba(255, 255, 255, 0.09);
  --text: #eef1f6;
  --muted: #8f9bb3;
  --gold: #d9b464;
  --gold-strong: #f0cf85;
  --danger: #e2685f;
  --radius: 16px;
}

* { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  background: radial-gradient(120% 80% at 50% 0%, #1a2338 0%, var(--bg) 60%);
  color: var(--text);
  font-family: "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  -webkit-text-size-adjust: 100%;
}

.app {
  max-width: 720px;
  margin: 0 auto;
  padding: 20px 16px calc(28px + env(safe-area-inset-bottom));
}

.app-header h1 {
  margin: 4px 0 6px;
  font-size: clamp(20px, 5.6vw, 26px);
  letter-spacing: 0.5px;
}

.app-sub {
  margin: 0 0 18px;
  color: var(--muted);
  font-size: 13px;
}

.filters {
  background: var(--bg-soft);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 14px;
}

.filter-group + .filter-group { margin-top: 14px; }

.filter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.filter-title {
  font-size: 13px;
  color: var(--muted);
  letter-spacing: 1px;
}

.filter-quick { display: flex; gap: 10px; }

.link-btn {
  background: none;
  border: 0;
  padding: 6px 2px;
  color: var(--muted);
  font-size: 12px;
  cursor: pointer;
  min-height: 32px;
}

.link-btn:hover { color: var(--gold); }

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text);
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.chip[aria-pressed="true"] {
  background: linear-gradient(180deg, var(--gold-strong), var(--gold));
  border-color: var(--gold);
  color: #201808;
  font-weight: 600;
}

.hit-count {
  margin: 14px 0 0;
  font-size: 13px;
  color: var(--muted);
  text-align: right;
}

.wheel-area { margin-top: 22px; }

.wheel-stage {
  position: relative;
  width: min(92vw, 480px);
  aspect-ratio: 1 / 1;
  margin: 0 auto;
}

#wheel {
  width: 100%;
  height: 100%;
  display: block;
  filter: drop-shadow(0 12px 30px rgba(0, 0, 0, 0.45));
}

.wheel-start {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 25%;
  aspect-ratio: 1 / 1;
  border-radius: 50%;
  border: 3px solid var(--gold);
  background: radial-gradient(circle at 40% 30%, #2c3850, #131a2b 70%);
  color: var(--gold-strong);
  font-size: clamp(15px, 4.4vw, 19px);
  font-weight: 700;
  letter-spacing: 2px;
  cursor: pointer;
  transition: transform 0.15s, opacity 0.15s;
}

.wheel-start:hover:not(:disabled) { transform: translate(-50%, -50%) scale(1.04); }
.wheel-start:disabled { opacity: 0.45; cursor: not-allowed; }

.wheel-hint {
  margin: 12px 0 0;
  min-height: 20px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.modal {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(4, 7, 14, 0.72);
  backdrop-filter: blur(6px);
  z-index: 20;
}

.modal[hidden] { display: none; }

.modal-card {
  width: min(100%, 360px);
  padding: 24px 20px 20px;
  border-radius: 22px;
  border: 1px solid var(--line);
  background: linear-gradient(180deg, #1b2437, #101728);
  text-align: center;
  animation: card-in 0.28s ease-out;
}

@keyframes card-in {
  from { opacity: 0; transform: translateY(14px) scale(0.97); }
  to { opacity: 1; transform: none; }
}

.modal-kicker {
  margin: 0 0 14px;
  font-size: 12px;
  letter-spacing: 4px;
  color: var(--gold);
}

.avatar-wrap {
  position: relative;
  width: 108px;
  height: 108px;
  margin: 0 auto 12px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid var(--gold);
  background: #1a2338;
}

.avatar { width: 100%; height: 100%; object-fit: cover; display: block; }

.avatar-fallback {
  position: absolute;
  inset: 0;
  display: none;
  place-items: center;
  font-size: 38px;
  color: var(--gold-strong);
  background: radial-gradient(circle, #2a3550, #141b2b);
}

.avatar-wrap.is-fallback img { display: none; }
.avatar-wrap.is-fallback .avatar-fallback { display: grid; }

.modal-card h2 {
  margin: 0 0 4px;
  font-size: 24px;
}

.result-title { margin: 0 0 14px; color: var(--muted); font-size: 13px; }

.result-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
  margin-bottom: 20px;
}

.tag {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  background: rgba(217, 180, 100, 0.14);
  color: var(--gold-strong);
  border: 1px solid rgba(217, 180, 100, 0.3);
}

.modal-actions { display: flex; gap: 10px; }

.btn {
  flex: 1;
  min-height: 46px;
  border-radius: 12px;
  font-size: 15px;
  cursor: pointer;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--text);
}

.btn-primary {
  border-color: var(--gold);
  background: linear-gradient(180deg, var(--gold-strong), var(--gold));
  color: #201808;
  font-weight: 700;
}

@media (max-width: 360px) {
  .chip { padding: 0 12px; font-size: 13px; }
  .app { padding-left: 12px; padding-right: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .modal-card { animation: none; }
  .wheel-start { transition: none; }
}
```

- [ ] **Step 3: 浏览器验证骨架**

Run: 用浏览器打开 `index.html`（Windows 可执行 `start index.html`）
Expected: 深色页面，两排筛选区域为空 chips，命中数显示"命中 0 位英雄"，转盘位置空白但占位，控制台有 `WZ.HEROES` 等已加载、`app.js` 404 错误（下一步创建）

- [ ] **Step 4: 提交**

```bash
git add index.html css/styles.css
git commit -m "feat: 页面骨架与样式"
```

---

### Task 5: Canvas 转盘渲染

**Files:**
- Create: `js/wheel.js`

- [ ] **Step 1: 写渲染模块**

创建 `js/wheel.js`：

```js
// Canvas 转盘：绘制扇区/文字/指针，驱动旋转动画
(function (root) {
  var M = root.WZ.wheelMath;

  var SECTOR_COLORS = ['#1d2740', '#25314e'];
  var SECTOR_ACCENT = 'rgba(217, 180, 100, 0.85)';
  var NAME_COLOR = '#f2e6c9';
  var RING_COLOR = 'rgba(217, 180, 100, 0.55)';

  function createWheel(options) {
    var canvas = options.canvas;
    var onFinish = options.onFinish;
    var ctx = canvas.getContext('2d');
    var state = {
      slots: [],
      rotation: 0,
      animating: false,
      rafId: 0,
      size: 0,
      dpr: 1,
      reduced: root.matchMedia
        ? root.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false,
    };

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var size = Math.max(1, Math.min(rect.width, rect.height));
      state.dpr = Math.min(root.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * state.dpr);
      canvas.height = Math.round(size * state.dpr);
      state.size = size;
      draw();
    }

    function drawEmpty() {
      var size = state.size;
      var center = size / 2;
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath();
      ctx.arc(center, center, center - 6, 0, Math.PI * 2);
      ctx.strokeStyle = RING_COLOR;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function draw() {
      var size = state.size;
      var slots = state.slots;
      if (!size) return;
      if (!slots.length) {
        drawEmpty();
        return;
      }
      var center = size / 2;
      var radius = center - 6;
      var segment = (Math.PI * 2) / slots.length;
      var fontSize = Math.max(9, Math.min(15, (size / slots.length) * 0.78));

      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      for (var i = 0; i < slots.length; i++) {
        var startAngle = state.rotation + i * segment;
        var endAngle = startAngle + segment;
        ctx.beginPath();
        ctx.moveTo(center, center);
        ctx.arc(center, center, radius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = SECTOR_COLORS[i % SECTOR_COLORS.length];
        ctx.fill();
        ctx.strokeStyle = SECTOR_ACCENT;
        ctx.lineWidth = 1;
        ctx.stroke();

        var midAngle = startAngle + segment / 2;
        ctx.save();
        ctx.translate(center, center);
        ctx.rotate(midAngle);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = NAME_COLOR;
        ctx.font =
          '600 ' +
          fontSize.toFixed(1) +
          'px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
        var label = slots[i].cname;
        var maxWidth = radius - size * 0.2;
        ctx.fillText(label, radius - size * 0.045, 0, maxWidth);
        ctx.restore();
      }

      ctx.beginPath();
      ctx.arc(center, center, radius, 0, Math.PI * 2);
      ctx.strokeStyle = RING_COLOR;
      ctx.lineWidth = 3;
      ctx.stroke();

      drawPointer(center, radius);
    }

    function drawPointer(center, radius) {
      var tipY = center - radius + 10;
      var baseY = center - radius - 8;
      ctx.beginPath();
      ctx.moveTo(center, tipY);
      ctx.lineTo(center - 11, baseY);
      ctx.lineTo(center + 11, baseY);
      ctx.closePath();
      ctx.fillStyle = '#f0cf85';
      ctx.fill();
      ctx.strokeStyle = '#8a6b22';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function render(slots) {
      state.slots = slots || [];
      draw();
    }

    function isSpinning() {
      return state.animating;
    }

    function spin(options) {
      if (state.animating || !state.slots.length) return false;
      var slotCount = state.slots.length;
      var plan = M.planSpin({
        currentRotation: state.rotation,
        slotCount: slotCount,
        targetIndex: options.targetIndex,
        turns: options.turns || 6,
        rng: options.rng || Math.random,
      });
      var startRotation = state.rotation;
      var duration = options.durationMs == null ? 4000 : options.durationMs;
      var startedAt = root.performance ? root.performance.now() : Date.now();

      state.animating = true;

      function frame(now) {
        var elapsed = now - startedAt;
        var progress = Math.min(1, elapsed / duration);
        state.rotation = M.rotationAt(startRotation, plan.endRotation, progress);
        draw();
        if (progress < 1) {
          state.rafId = root.requestAnimationFrame(frame);
          return;
        }
        state.rotation = plan.endRotation;
        draw();
        state.animating = false;
        // 结果由最终角度反推，保证指针所指即结果
        var index = M.indexAtPointer(state.rotation, slotCount);
        if (onFinish) onFinish({ index: index, hero: state.slots[index] });
      }

      state.rafId = root.requestAnimationFrame(frame);
      return true;
    }

    if (root.ResizeObserver) {
      var observer = new root.ResizeObserver(resize);
      observer.observe(canvas);
    } else {
      root.addEventListener('resize', resize);
    }
    resize();

    return {
      render: render,
      spin: spin,
      isSpinning: isSpinning,
      resize: resize,
      isReducedMotion: function () {
        return state.reduced;
      },
    };
  }

  var api = { createWheel: createWheel };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.WZ = root.WZ || {};
    root.WZ.createWheel = createWheel;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 2: 用临时脚本验证渲染（不提交）**

在浏览器控制台（打开 `index.html` 后）执行：

```js
WZ.createWheel({ canvas: document.getElementById('wheel'), onFinish: console.log }).render(WZ.HEROES.slice(0, 24))
```

Expected: 转盘显示 24 个扇区、英雄名沿半径排布、顶部金色指针；控制台无报错

- [ ] **Step 3: 提交**

```bash
git add js/wheel.js
git commit -m "feat: Canvas 转盘渲染与旋转动画"
```

---

### Task 6: 筛选交互与转盘接线

**Files:**
- Create: `js/app.js`

- [ ] **Step 1: 写应用逻辑**

创建 `js/app.js`：

```js
// 页面接线：筛选 chips、状态、转盘、结果卡片
(function () {
  var WZ = window.WZ;
  var HEROES = WZ.HEROES;
  var F = WZ.filter;
  var M = WZ.wheelMath;

  var MAX_SLOTS = 24;

  var els = {
    laneChips: document.getElementById('laneChips'),
    classChips: document.getElementById('classChips'),
    hitCount: document.getElementById('hitCount'),
    wheelHint: document.getElementById('wheelHint'),
    spinBtn: document.getElementById('spinBtn'),
    canvas: document.getElementById('wheel'),
    modal: document.getElementById('resultModal'),
    resultAvatar: document.getElementById('resultAvatar'),
    resultFallback: document.getElementById('resultFallback'),
    resultName: document.getElementById('resultName'),
    resultTitle: document.getElementById('resultTitle'),
    resultTags: document.getElementById('resultTags'),
    closeBtn: document.getElementById('closeBtn'),
    againBtn: document.getElementById('againBtn'),
  };

  var state = {
    lanes: [],
    classes: [],
    matched: [],
    slots: [],
  };

  function avatarUrl(ename) {
    return (
      'https://game.gtimg.cn/images/yxzj/img201606/heroimg/' +
      ename +
      '/' +
      ename +
      '.jpg'
    );
  }

  function buildChip(options, group) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = options.label;
    btn.dataset.value = String(options.value);
    btn.dataset.group = group;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () {
      toggleValue(group, options.value, btn);
    });
    return btn;
  }

  function toggleValue(group, value, btn) {
    var list = state[group];
    var at = list.indexOf(value);
    if (at === -1) list.push(value);
    else list.splice(at, 1);
    btn.setAttribute('aria-pressed', at === -1 ? 'true' : 'false');
    refresh();
  }

  function setGroup(group, values) {
    state[group] = values.slice();
    var container = group === 'lanes' ? els.laneChips : els.classChips;
    Array.prototype.forEach.call(container.children, function (btn) {
      var on = state[group].indexOf(Number(btn.dataset.value)) !== -1;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    refresh();
  }

  function mountChips() {
    F.LANE_OPTIONS.forEach(function (option) {
      els.laneChips.appendChild(buildChip(option, 'lanes'));
    });
    F.CLASS_OPTIONS.forEach(function (option) {
      els.classChips.appendChild(buildChip(option, 'classes'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-quick]'), function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.dataset.quick.split(':');
        var group = parts[0];
        var mode = parts[1];
        var all =
          group === 'lanes'
            ? F.LANE_OPTIONS.map(function (o) { return o.value; })
            : F.CLASS_OPTIONS.map(function (o) { return o.value; });
        setGroup(group, mode === 'all' ? all : []);
      });
    });
  }

  function refresh() {
    state.matched = F.filterHeroes(HEROES, {
      lanes: state.lanes,
      classes: state.classes,
    });
    els.hitCount.textContent = '命中 ' + state.matched.length + ' 位英雄';
    updateWheel();
  }

  function updateWheel() {
    var total = state.matched.length;
    var spinning = wheel.isSpinning();

    if (total === 0) {
      state.slots = [];
      wheel.render([]);
      els.spinBtn.disabled = true;
      els.wheelHint.textContent = '没有符合条件的英雄，换个筛选试试';
      return;
    }
    if (total === 1) {
      state.slots = state.matched.slice();
      wheel.render(state.slots);
      els.spinBtn.disabled = true;
      els.wheelHint.textContent = '只剩 1 位英雄了：' + total + ' 位里就它一个';
      return;
    }
    els.spinBtn.disabled = spinning;
    // 未旋转时先展示所有（或前 MAX_SLOTS 位）英雄，点击开始才重新抽取上盘
    state.slots =
      total > MAX_SLOTS ? M.shuffleInPlace(state.matched.slice(), Math.random).slice(0, MAX_SLOTS) : state.matched.slice();
    wheel.render(state.slots);
    els.wheelHint.textContent =
      total > MAX_SLOTS ? '从 ' + total + ' 位英雄中抽取' : '';
  }

  function spinOnce() {
    if (wheel.isSpinning()) return;
    var total = state.matched.length;
    if (total < 2) return;
    var built = M.buildWheel(state.matched, MAX_SLOTS, Math.random);
    state.slots = built.slots;
    wheel.render(state.slots);
    els.spinBtn.disabled = true;
    els.wheelHint.textContent =
      total > MAX_SLOTS ? '从 ' + total + ' 位英雄中抽取' : '';
    wheel.spin({
      targetIndex: built.targetIndex,
      turns: 5 + Math.floor(Math.random() * 4),
      durationMs: wheel.isReducedMotion() ? 1000 : 4000,
    });
  }

  function onSpinFinish(result) {
    els.spinBtn.disabled = state.matched.length < 2;
    showResult(result.hero);
  }

  function showResult(hero) {
    if (!hero) return;
    var labels = F.heroLabels(hero);
    els.resultName.textContent = hero.cname;
    els.resultTitle.textContent = hero.title || '';
    els.resultTags.innerHTML = '';
    labels.classes.concat(labels.lanes).forEach(function (text) {
      var tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = text;
      els.resultTags.appendChild(tag);
    });

    var wrap = els.resultAvatar.parentNode;
    wrap.classList.remove('is-fallback');
    els.resultFallback.textContent = hero.cname.charAt(0);
    els.resultAvatar.onerror = function () {
      wrap.classList.add('is-fallback');
    };
    els.resultAvatar.src = avatarUrl(hero.ename);
    els.resultAvatar.alt = hero.cname + ' 头像';
    els.modal.hidden = false;
  }

  function hideResult() {
    els.modal.hidden = true;
  }

  mountChips();

  var wheel = WZ.createWheel({
    canvas: els.canvas,
    onFinish: onSpinFinish,
  });

  els.spinBtn.addEventListener('click', spinOnce);
  els.closeBtn.addEventListener('click', hideResult);
  els.againBtn.addEventListener('click', function () {
    hideResult();
    spinOnce();
  });
  els.modal.addEventListener('click', function (event) {
    if (event.target === els.modal) hideResult();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !els.modal.hidden) hideResult();
  });

  refresh();
})();
```

> 注意：`app.js` 里 `var wheel` 在使用它的事件处理函数之前声明，但 `updateWheel()` 在 `refresh()` 里被调用——此时 `wheel` 已赋值（`refresh()` 在文件末尾调用）。不要把 `refresh()` 提前到 `createWheel` 之前。

- [ ] **Step 2: 浏览器验证基本流程**

Run: `start index.html`
Expected:
- 打开后命中显示"命中 140 位英雄"（或实际数量），转盘已显示 24 个扇区、提示"从 N 位英雄中抽取"
- 点「中路」chip：chip 变金色，命中数下降，转盘只含中路英雄
- 点「清空」：回到全部
- 点「开始」：转盘旋转约 4 秒停下，弹出结果卡片，头像与大图正常显示

- [ ] **Step 3: 提交**

```bash
git add js/app.js
git commit -m "feat: 筛选交互与转盘接线"
```

---

### Task 7: 结果卡片与边界状态

**Files:**
- Modify: `js/app.js`（只在上表任一场景与预期不符时修补 `updateWheel()`）

- [ ] **Step 1: 验证三种边界状态**

手动执行以下场景并记录现象：

| 场景 | 操作 | 期望 |
| --- | --- | --- |
| 空集 | 选中"对抗路"+"法师"（无交集） | 命中 0；按钮禁用；提示"没有符合条件的英雄，换个筛选试试"；转盘为空虚线圈 |
| 只剩一位 | 选中"对抗路"+"辅助"（若交集为 1 位） | 命中 1；按钮禁用；提示"只剩 1 位英雄了：…"；盘上只有 1 位 |
| 恰好 24 位 | 选中某个恰好 24 位英雄的分路 | 提示为空；盘上正好 24 位 |

如果某个场景与上表不符，修 `js/app.js` 的 `updateWheel()` 分支，不要改数学模块。

- [ ] **Step 2: 验证旋转期间不可重复触发**

点「开始」后立刻连点 3 次按钮。

Expected: 只发生一次旋转；按钮在旋转中处于禁用态（灰）。（提示：按钮在 `spinOnce` 开头 `wheel.isSpinning()` 为真时直接 return，双保险）

- [ ] **Step 3: 验证头像降级**

DevTools → Network 面板勾选 Offline，刷新（或临时改 `avatarUrl` 为错误地址），点开结果卡片。

Expected: 头像位置显示金色首字圆形，无破图图标，页面不报错；恢复网络后刷新正常显示头像

- [ ] **Step 4: 验证"再抽一次"**

点结果卡片的「再抽一次」。

Expected: 卡片关闭并立即开始新的旋转，落点在筛选范围内；连续多次都不越界

- [ ] **Step 5: 提交修补（如无修改则跳过）**

```bash
git add -A
git commit -m "fix: 边界状态与结果卡片修补"
```

---

### Task 8: 移动端与无障碍收尾

**Files:**
- Modify: `css/styles.css`

- [ ] **Step 1: 手机视口验证**

Chrome DevTools 切到 iPhone SE（375×667）与 Galaxy S8（360×740）。

Expected:
- 页面不出现横向滚动条
- chips 换行正常，单个 chip 高度 ≥ 44px
- 转盘宽为 `min(92vw, 480px)`，在小屏完整可见
- 结果卡片宽度不超出屏幕，按钮不挤行

如出现横向溢出，修正 `css/styles.css` 的 padding 与 `width: min(...)` 值后复验。

- [ ] **Step 2: 验证 reduced motion**

DevTools → Rendering → 勾选 `prefers-reduced-motion: reduce`，点「开始」。

Expected: 旋转约 1 秒结束，仍能正确出结果

- [ ] **Step 3: 验证键盘操作**

用 Tab 键依次聚焦 chips 与「开始」按钮，用 Enter/空格触发。

Expected: 焦点可见，chips 可通过键盘切换筛选，按钮可触发旋转，Esc 可关闭结果卡片

- [ ] **Step 4: 提交**

```bash
git add css/styles.css
git commit -m "style: 移动端与无障碍收尾"
```

---

### Task 9: 全量验收

**Files:** 无新增

- [ ] **Step 1: 跑全部单测**

Run: `node --test tests/`
Expected: `wheel-math` 6 个 + `filter` 8 个测试全部 PASS，无 skipped

- [ ] **Step 2: 跑验收流程**

按设计文档第 6 节验收：

1. 打开页面 → 选「中路」→ 转盘只出现中路英雄
2. 点「开始」→ 停下并弹卡片，卡片英雄名与指针所指扇区一致
3. 点「再抽一次」→ 结果发生变化（同一目标连续两次允许巧合，重试一次确认）
4. 同时选「中路」+「打野」→ 交集生效，命中数等于两个筛选结果交集大小
5. 手机视口下完成上述操作，无横向滚动、按钮可点

- [ ] **Step 3: 确认无遗留调试代码**

Run: `grep -rn "console.log\|debugger" js/`
Expected: 无输出（生成脚本 `scripts/gen-heroes.mjs` 的 `console.log` 不算）

- [ ] **Step 4: 最终提交并推送分支**

```bash
git add -A
git commit -m "chore: 验收收尾" --allow-empty
git push -u origin feat/zhuanpan
```

Expected: 远程 `origin/feat/zhuanpan` 出现，GitHub 上可看到全部提交