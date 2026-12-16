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
      var radius = center - 6;
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      // 容器隐藏时尺寸为 0，画布还没量出来，直接跳过绘制
      if (radius <= 0) return;
      ctx.beginPath();
      ctx.arc(center, center, radius, 0, Math.PI * 2);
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
      // 容器隐藏或尚未布局时半径为负/为零，无法绘制
      if (radius <= 0) return;
      var segment = (Math.PI * 2) / slots.length;
      // 文字沿半径排布，扇区外沿弧长才是真正的宽度约束
      var fontSize = Math.max(9, Math.min(14, segment * radius * 0.55));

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