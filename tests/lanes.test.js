const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/lanes.js');
const { HEROES } = require('../js/heroes.js');

test('五个分路齐全，顺序固定', () => {
  assert.deepStrictEqual(
    L.LANES.map((lane) => lane.label),
    ['对抗路', '打野', '中路', '发育路', '游走']
  );
});

test('每条分路都能按名字取到英雄对象', () => {
  L.LANES.forEach((lane) => {
    const heroes = L.heroesForLane(lane.key, HEROES);
    assert.strictEqual(heroes.length, lane.names.length, lane.label + ' 有名字找不到英雄');
    heroes.forEach((hero) => assert.ok(hero.ename > 0, lane.label + ' ' + hero.cname + ' 缺少头像 ID'));
  });
});

test('英雄库里的英雄全部被收录，无遗漏', () => {
  const covered = new Set();
  L.LANES.forEach((lane) => {
    L.heroesForLane(lane.key, HEROES).forEach((hero) => covered.add(hero.cname));
  });
  const missing = HEROES.map((h) => h.cname).filter((name) => !covered.has(name));
  assert.deepStrictEqual(missing, []);
});

test('跨分路英雄同时出现在两条分路', () => {
  const lanesOf = (name) =>
    L.LANES.filter((lane) => lane.names.indexOf(name) !== -1).map((lane) => lane.label);
  assert.deepStrictEqual(lanesOf('铠'), ['对抗路', '打野']);
  assert.deepStrictEqual(lanesOf('心魔六耳'), ['对抗路', '打野']);
  assert.deepStrictEqual(lanesOf('刘邦'), ['对抗路', '游走']);
});

test('同一分路内没有重复名字', () => {
  L.LANES.forEach((lane) => {
    assert.strictEqual(new Set(lane.names).size, lane.names.length, lane.label + ' 有重复');
  });
});

test('laneByKey 返回对应分路，未知 key 返回 null', () => {
  assert.strictEqual(L.laneByKey('lane-mid').label, '中路');
  assert.strictEqual(L.laneByKey('nope'), null);
});

test('heroesForLane 保留名单顺序，遇到未知分路返回空数组', () => {
  const heroes = L.heroesForLane('lane-roam', HEROES);
  assert.strictEqual(heroes[0].cname, '大乔');
  assert.deepStrictEqual(L.heroesForLane('nope', HEROES), []);
});