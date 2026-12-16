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