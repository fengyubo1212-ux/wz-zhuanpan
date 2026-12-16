const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/hero-labels.js');

test('classLabel 返回职业中文名，未知编码返回空串', () => {
  assert.strictEqual(L.classLabel(1), '战士');
  assert.strictEqual(L.classLabel(6), '辅助');
  assert.strictEqual(L.classLabel(99), '');
});

test('classLabels 输出英雄的职业标签', () => {
  assert.deepStrictEqual(L.classLabels({ types: [1, 4] }), ['战士', '刺客']);
  assert.deepStrictEqual(L.classLabels({ types: [] }), []);
  assert.deepStrictEqual(L.classLabels({}), []);
});