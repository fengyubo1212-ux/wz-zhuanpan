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
  assert.strictEqual(counts.size, 100);
  for (const c of counts.values()) {
    assert.ok(c > 30 && c < 150, `分布异常: ${c}`);
  }
});