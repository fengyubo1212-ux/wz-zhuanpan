// 英雄标签：职业中文名 + 分路中文名
(function (root) {
  var CLASS_LABELS = { 1: '战士', 2: '法师', 3: '坦克', 4: '刺客', 5: '射手', 6: '辅助' };

  function classLabel(value) {
    return CLASS_LABELS[value] || '';
  }

  // 结果卡片用：职业标签（分路标签由选中的转盘给出）
  function classLabels(hero) {
    return (hero.types || []).map(classLabel).filter(Boolean);
  }

  var api = { classLabel: classLabel, classLabels: classLabels };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.WZ = root.WZ || {};
    root.WZ.labels = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);