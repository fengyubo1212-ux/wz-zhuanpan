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