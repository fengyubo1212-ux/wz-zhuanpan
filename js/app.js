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

  var wheel = null;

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
    if (wheel && wheel.isSpinning()) return;
    var list = state[group];
    var at = list.indexOf(value);
    if (at === -1) list.push(value);
    else list.splice(at, 1);
    btn.setAttribute('aria-pressed', at === -1 ? 'true' : 'false');
    refresh();
  }

  function setGroup(group, values) {
    if (wheel && wheel.isSpinning()) return;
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

  // 一组选项全部选中时等同于「不限制该组」，避免非标准编码的英雄被误排除
  function effectiveSelection(group, options) {
    var all = options.map(function (o) { return o.value; });
    return state[group].length === all.length ? [] : state[group];
  }

  function refresh() {
    state.matched = F.filterHeroes(HEROES, {
      lanes: effectiveSelection('lanes', F.LANE_OPTIONS),
      classes: effectiveSelection('classes', F.CLASS_OPTIONS),
    });
    els.hitCount.textContent = '命中 ' + state.matched.length + ' 位英雄';
    updateWheel();
  }

  function updateWheel() {
    if (!wheel || wheel.isSpinning()) return;
    var total = state.matched.length;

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
      els.wheelHint.textContent = '只剩 1 位英雄了：' + state.matched[0].cname;
      return;
    }
    els.spinBtn.disabled = false;
    state.slots =
      total > MAX_SLOTS
        ? M.shuffleInPlace(state.matched.slice(), Math.random).slice(0, MAX_SLOTS)
        : state.matched.slice();
    wheel.render(state.slots);
    els.wheelHint.textContent = total > MAX_SLOTS ? '从 ' + total + ' 位英雄中抽取' : '';
  }

  function spinOnce() {
    if (!wheel || wheel.isSpinning()) return;
    var total = state.matched.length;
    if (total < 2) return;
    var built = M.buildWheel(state.matched, MAX_SLOTS, Math.random);
    state.slots = built.slots;
    wheel.render(state.slots);
    els.spinBtn.disabled = true;
    els.wheelHint.textContent = total > MAX_SLOTS ? '从 ' + total + ' 位英雄中抽取' : '';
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

  wheel = WZ.createWheel({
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