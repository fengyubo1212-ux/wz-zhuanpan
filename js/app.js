// 页面接线：选分路 → 转盘 → 结果卡片
(function () {
  var WZ = window.WZ;
  var HEROES = WZ.HEROES;
  var LANES = WZ.lanes;
  var LABELS = WZ.labels;
  var M = WZ.wheelMath;

  var els = {
    pickerView: document.getElementById('pickerView'),
    wheelView: document.getElementById('wheelView'),
    laneGrid: document.getElementById('laneGrid'),
    pickerTotal: document.getElementById('pickerTotal'),
    backBtn: document.getElementById('backBtn'),
    laneTitle: document.getElementById('laneTitle'),
    laneCount: document.getElementById('laneCount'),
    canvas: document.getElementById('wheel'),
    spinBtn: document.getElementById('spinBtn'),
    wheelHint: document.getElementById('wheelHint'),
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
    laneKey: null,
    heroes: [],
  };

  var wheel = null;

  function avatarUrl(ename) {
    return (
      'https://game.gtimg.cn/images/yxzj/img201606/heroimg/' + ename + '/' + ename + '.jpg'
    );
  }

  function buildLaneCard(lane) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lane-card';
    btn.dataset.key = lane.key;
    btn.style.setProperty('--lane-color', lane.color);

    var count = LANES.heroesForLane(lane.key, HEROES).length;

    var name = document.createElement('span');
    name.className = 'lane-name';
    name.textContent = lane.label;

    var num = document.createElement('span');
    num.className = 'lane-num';
    num.textContent = count + ' 位';

    btn.appendChild(name);
    btn.appendChild(num);
    btn.addEventListener('click', function () {
      openLane(lane.key);
    });
    return btn;
  }

  function mountLaneCards() {
    LANES.LANES.forEach(function (lane) {
      els.laneGrid.appendChild(buildLaneCard(lane));
    });
    els.pickerTotal.textContent = String(HEROES.length);
  }

  function openLane(laneKey) {
    var lane = LANES.laneByKey(laneKey);
    if (!lane) return;
    state.laneKey = laneKey;
    state.heroes = LANES.heroesForLane(laneKey, HEROES);

    els.laneTitle.textContent = lane.label;
    els.laneTitle.style.setProperty('--lane-color', lane.color);
    els.laneCount.textContent = state.heroes.length + ' 位英雄';

    els.pickerView.hidden = true;
    els.wheelView.hidden = false;

    // 转盘容器刚从 hidden 变为可见，画布需要重新量尺寸
    wheel.resize();
    renderLane();
    window.scrollTo(0, 0);
  }

  function renderLane() {
    els.spinBtn.disabled = state.heroes.length < 2;
    els.wheelHint.textContent = '';
    wheel.render(state.heroes);
  }

  function backToPicker() {
    if (wheel.isSpinning()) return;
    hideResult();
    els.wheelView.hidden = true;
    els.pickerView.hidden = false;
    window.scrollTo(0, 0);
  }

  function spinOnce() {
    if (wheel.isSpinning()) return;
    if (state.heroes.length < 2) return;
    els.spinBtn.disabled = true;
    els.wheelHint.textContent = '转起来了…';
    // 整路的英雄都在盘上，指针落点即为结果
    var targetIndex = Math.floor(Math.random() * state.heroes.length);
    wheel.spin({
      targetIndex: targetIndex,
      turns: 5 + Math.floor(Math.random() * 4),
      durationMs: wheel.isReducedMotion() ? 1000 : 4000,
    });
  }

  function onSpinFinish(result) {
    els.spinBtn.disabled = state.heroes.length < 2;
    els.wheelHint.textContent = '';
    showResult(result.hero);
  }

  function showResult(hero) {
    if (!hero) return;
    var lane = LANES.laneByKey(state.laneKey);

    els.resultName.textContent = hero.cname;
    els.resultTitle.textContent = hero.title || '';

    els.resultTags.innerHTML = '';
    var tags = LABELS.classLabels(hero);
    if (lane) tags.push(lane.label);
    tags.forEach(function (text) {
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

  mountLaneCards();

  wheel = WZ.createWheel({
    canvas: els.canvas,
    onFinish: onSpinFinish,
  });

  els.backBtn.addEventListener('click', backToPicker);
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
    if (event.key === 'Escape') {
      if (!els.modal.hidden) hideResult();
      else if (!els.wheelView.hidden) backToPicker();
    }
  });
})();