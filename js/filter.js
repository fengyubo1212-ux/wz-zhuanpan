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