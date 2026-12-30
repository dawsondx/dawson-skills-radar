/**
 * dawson-skills-radar · Elastic Cursor (弹性跟随光标)
 *
 * 零依赖共享脚本，供首页 SPA 与所有静态子页共用：
 *   1. 内层实心小点（.ec-dot）：无延迟紧贴指针瞬时坐标（translate3d）
 *   2. 外层空心圆环（.ec-ring）：二阶弹簧阻尼物理跟随（a = k*(target - pos) - c*v），
 *      采用步长夹紧 + 子步积分，保证 60Hz / 120Hz / 144Hz 屏幕手感完全一致（~350ms 稳定）
 *   3. 全程 pointer-events: none，不拦截任何点击、拖拽、选字或表单输入
 *   4. 仅在 (hover: hover) and (pointer: fine) 且非 prefers-reduced-motion 时激活；
 *      静止收敛后自动停止 rAF，空载 0 CPU/GPU；进入文本输入控件时淡出并恢复原生文本光标
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (typeof window.matchMedia !== 'function') return;

  // 二阶弹簧阻尼参数（单位质量 m = 1）
  // ω_n = √255 ≈ 15.97 rad/s, ζ = 28 / (2√255) ≈ 0.877（轻欠阻尼，671px 跃迁 ~345ms 收敛至 2px 内）
  var STIFFNESS = 255;
  var DAMPING = 28;
  var MAX_DT = 0.05;
  var SUBSTEP_DT = 0.004;
  var EPSILON = 0.05;

  var TEXT_SELECTOR = [
    'input[type="text"]',
    'input[type="search"]',
    'input[type="email"]',
    'input[type="url"]',
    'input[type="password"]',
    'input[type="number"]',
    'input[type="tel"]',
    'input:not([type])',
    'textarea',
    '[contenteditable="true"]',
    '[contenteditable=""]'
  ].join(', ');

  var INTERACTIVE_SELECTOR = [
    'a',
    'button',
    '[role="button"]',
    '[role="tab"]',
    '[role="option"]',
    'label',
    'select',
    'summary',
    '.card',
    '.sp-card',
    '.tab',
    '.sp-inst-tab',
    '.chip',
    '.pill',
    '.qs-chip',
    '.empty-chip',
    '.fav-item',
    '.row',
    '[data-cursor="interactive"]',
    '[data-copy]',
    '[data-open]'
  ].join(', ');

  var mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
  var mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  var enabled = false;
  var visible = false;
  var hasPos = false;
  var running = false;
  var rafId = 0;
  var lastTime = 0;

  var tx = 0;
  var ty = 0;
  var rx = 0;
  var ry = 0;
  var vx = 0;
  var vy = 0;

  var rootEl = null;
  var ringEl = null;
  var dotEl = null;
  var scrollTimer = 0;

  function shouldEnable() {
    return mqFine.matches && !mqReduced.matches;
  }

  function setTransform(el, x, y) {
    el.style.transform = 'translate3d(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px, 0)';
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
    lastTime = 0;
    if (rootEl) rootEl.setAttribute('data-running', '0');
  }

  function step(now) {
    if (!running || !ringEl) return;

    var rawDt = lastTime ? (now - lastTime) / 1000 : (1 / 60);
    lastTime = now;
    if (rawDt <= 0) rawDt = SUBSTEP_DT;
    var dt = rawDt > MAX_DT ? MAX_DT : rawDt;

    var steps = Math.max(1, Math.ceil(dt / SUBSTEP_DT));
    var h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var ax = STIFFNESS * (tx - rx) - DAMPING * vx;
      var ay = STIFFNESS * (ty - ry) - DAMPING * vy;
      vx += ax * h;
      vy += ay * h;
      rx += vx * h;
      ry += vy * h;
    }

    if (Math.hypot(tx - rx, ty - ry) < EPSILON && Math.hypot(vx, vy) < EPSILON) {
      rx = tx;
      ry = ty;
      vx = 0;
      vy = 0;
      setTransform(ringEl, rx, ry);
      stopLoop();
      return;
    }

    setTransform(ringEl, rx, ry);
    rafId = window.requestAnimationFrame(step);
  }

  function startLoop() {
    if (running || !enabled) return;
    running = true;
    lastTime = window.performance ? window.performance.now() : Date.now();
    if (rootEl) rootEl.setAttribute('data-running', '1');
    rafId = window.requestAnimationFrame(step);
  }

  function updateTargetState(target) {
    if (!rootEl) return;
    var el = target && target.nodeType === 1 ? target : (target && target.parentElement ? target.parentElement : null);
    var isText = !!(el && typeof el.closest === 'function' && el.closest(TEXT_SELECTOR));
    if (isText) {
      rootEl.classList.add('is-text');
      rootEl.classList.remove('is-hover');
      return;
    }
    rootEl.classList.remove('is-text');
    var isInteractive = !!(el && typeof el.closest === 'function' && el.closest(INTERACTIVE_SELECTOR));
    rootEl.classList.toggle('is-hover', isInteractive);
  }

  function hide() {
    visible = false;
    hasPos = false;
    vx = 0;
    vy = 0;
    stopLoop();
    if (rootEl) {
      rootEl.classList.remove('is-visible', 'is-hover', 'is-press', 'is-text');
    }
    document.documentElement.classList.remove('has-elastic-cursor');
  }

  function onPointerMove(e) {
    if (!enabled || !rootEl || !dotEl || !ringEl) return;
    if (e.pointerType === 'touch') {
      hide();
      return;
    }

    tx = e.clientX;
    ty = e.clientY;
    setTransform(dotEl, tx, ty);

    if (!hasPos) {
      // 首次进入或重新进入视口：双层瞬间对齐当前指针并淡入，禁止从 (0, 0) 飞入
      rx = tx;
      ry = ty;
      vx = 0;
      vy = 0;
      hasPos = true;
      setTransform(ringEl, rx, ry);
      visible = true;
      rootEl.classList.add('is-visible');
      document.documentElement.classList.add('has-elastic-cursor');
    } else {
      if (!visible) {
        visible = true;
        rootEl.classList.add('is-visible');
        document.documentElement.classList.add('has-elastic-cursor');
      }
      if (Math.hypot(tx - rx, ty - ry) >= EPSILON || Math.hypot(vx, vy) >= EPSILON) {
        startLoop();
      }
    }

    updateTargetState(e.target);
  }

  function onPointerDown(e) {
    if (!enabled || !rootEl) return;
    if (e.pointerType === 'touch') {
      hide();
      return;
    }
    if (!hasPos && typeof e.clientX === 'number') {
      onPointerMove(e);
    }
    rootEl.classList.add('is-press');
  }

  function onPointerUp() {
    if (rootEl) rootEl.classList.remove('is-press');
  }

  function onScroll() {
    if (!enabled || !visible || !hasPos || scrollTimer) return;
    scrollTimer = window.setTimeout(function () {
      scrollTimer = 0;
      if (!enabled || !visible || !hasPos) return;
      var el = document.elementFromPoint(tx, ty);
      if (el) updateTargetState(el);
    }, 60);
  }

  function onVisibilityChange() {
    if (document.hidden) hide();
  }

  function mount() {
    if (rootEl) return;
    rootEl = document.createElement('div');
    rootEl.className = 'ec-root';
    rootEl.setAttribute('aria-hidden', 'true');
    rootEl.setAttribute('data-running', '0');

    ringEl = document.createElement('div');
    ringEl.className = 'ec-ring';
    dotEl = document.createElement('div');
    dotEl.className = 'ec-dot';

    rootEl.appendChild(ringEl);
    rootEl.appendChild(dotEl);
    document.body.appendChild(rootEl);
  }

  function unmount() {
    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    ringEl = null;
    dotEl = null;
  }

  function enable() {
    if (enabled || !document.body) return;
    enabled = true;
    mount();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('blur', hide);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.documentElement.addEventListener('mouseleave', hide);
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function disable() {
    if (!enabled) return;
    hide();
    if (scrollTimer) {
      window.clearTimeout(scrollTimer);
      scrollTimer = 0;
    }
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('blur', hide);
    window.removeEventListener('scroll', onScroll);
    document.documentElement.removeEventListener('mouseleave', hide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unmount();
    enabled = false;
  }

  function syncEnabled() {
    if (shouldEnable()) enable();
    else disable();
  }

  function bindMedia(mq, fn) {
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', fn);
    else if (typeof mq.addListener === 'function') mq.addListener(fn);
  }

  function init() {
    syncEnabled();
    bindMedia(mqFine, syncEnabled);
    bindMedia(mqReduced, syncEnabled);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.__elasticCursor = {
    config: { stiffness: STIFFNESS, damping: DAMPING, maxDt: MAX_DT, substepDt: SUBSTEP_DT, epsilon: EPSILON },
    getState: function () {
      return {
        enabled: enabled,
        visible: visible,
        running: running,
        hasPos: hasPos,
        tx: tx,
        ty: ty,
        rx: rx,
        ry: ry,
        vx: vx,
        vy: vy
      };
    }
  };
})();
