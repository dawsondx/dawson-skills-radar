/**
 * dawson-skills-radar · Crosshair Cursor (十字准星辅助线)
 *
 * 零依赖共享脚本，供首页 SPA 与所有静态子页共用：
 *   1. 在视口固定层绘制横纵两条 1px 辅助线 + 交点细十字刻度，交点 1:1 实时跟随指针
 *   2. 交点旁实时以等宽百分比标记横纵位置（X / Y），靠近右/底边缘时自动翻转到另一侧并夹紧在视口内
 *   3. 保留操作系统原生鼠标指针（绝不使用 cursor: none），全元素 pointer-events: none，
 *      确保技能卡片、输入框、按钮、抽屉与滚动交互零冲突
 *   4. 单次 rAF 合并（静止时 0 循环），仅在 (hover: hover) and (pointer: fine) 桌面精细指针激活；
 *      触控 / 离屏 / 失焦立即淡出；prefers-reduced-motion 下关闭过渡保持即时克制
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (typeof window.matchMedia !== 'function') return;

  var OFFSET = 12;
  var MARGIN = 8;

  var mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');

  var enabled = false;
  var visible = false;
  var hasPos = false;
  var rafId = 0;

  var vw = 0;
  var vh = 0;
  var cx = 0;
  var cy = 0;
  var lx = 0;
  var ly = 0;
  var xPct = 0;
  var yPct = 0;
  var flipX = false;
  var flipY = false;

  var rootEl = null;
  var hLineEl = null;
  var vLineEl = null;
  var tickEl = null;
  var labelEl = null;
  var xValEl = null;
  var yValEl = null;

  function syncViewport() {
    var cw = document.documentElement ? document.documentElement.clientWidth : 0;
    var ch = document.documentElement ? document.documentElement.clientHeight : 0;
    vw = cw > 0 ? Math.min(window.innerWidth || cw, cw) : (window.innerWidth || 1);
    vh = ch > 0 ? Math.min(window.innerHeight || ch, ch) : (window.innerHeight || 1);
  }

  function clamp(v, min, max) {
    if (v < min) return min;
    if (v > max) return max;
    return v;
  }

  function formatPct(n) {
    return n.toFixed(1) + '%';
  }

  function cancelFrame() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function render() {
    rafId = 0;
    if (!enabled || !hasPos || !rootEl || !hLineEl || !vLineEl || !tickEl || !labelEl) return;
    if (vw <= 0 || vh <= 0) syncViewport();

    var px = clamp(cx, 0, vw);
    var py = clamp(cy, 0, vh);

    hLineEl.style.transform = 'translate3d(0, ' + py + 'px, 0)';
    vLineEl.style.transform = 'translate3d(' + px + 'px, 0, 0)';
    tickEl.style.transform = 'translate3d(' + px + 'px, ' + py + 'px, 0)';

    xPct = clamp((px / vw) * 100, 0, 100);
    yPct = clamp((py / vh) * 100, 0, 100);

    var xText = formatPct(xPct);
    var yText = formatPct(yPct);
    if (xValEl.textContent !== xText) xValEl.textContent = xText;
    if (yValEl.textContent !== yText) yValEl.textContent = yText;

    var labelW = labelEl.offsetWidth || 124;
    var labelH = labelEl.offsetHeight || 22;

    flipX = (px + OFFSET + labelW + MARGIN) > vw;
    flipY = (py + OFFSET + labelH + MARGIN) > vh;

    var rawLx = flipX ? (px - OFFSET - labelW) : (px + OFFSET);
    var rawLy = flipY ? (py - OFFSET - labelH) : (py + OFFSET);

    var maxLx = Math.max(MARGIN, vw - labelW - MARGIN);
    var maxLy = Math.max(MARGIN, vh - labelH - MARGIN);

    lx = clamp(rawLx, MARGIN, maxLx);
    ly = clamp(rawLy, MARGIN, maxLy);

    labelEl.setAttribute('data-flip-x', flipX ? '1' : '0');
    labelEl.setAttribute('data-flip-y', flipY ? '1' : '0');
    labelEl.style.transform = 'translate3d(' + lx + 'px, ' + ly + 'px, 0)';

    if (!visible) {
      visible = true;
      rootEl.classList.add('is-visible');
    }
  }

  function scheduleRender() {
    if (!rafId) {
      rafId = window.requestAnimationFrame(render);
    }
  }

  function hide() {
    cancelFrame();
    visible = false;
    hasPos = false;
    if (rootEl) rootEl.classList.remove('is-visible');
  }

  function onPointerMove(e) {
    if (!enabled) return;
    if (e.pointerType === 'touch') {
      hide();
      return;
    }
    cx = e.clientX;
    cy = e.clientY;
    hasPos = true;
    scheduleRender();
  }

  function onPointerDown(e) {
    if (!enabled) return;
    if (e.pointerType === 'touch') {
      hide();
    }
  }

  function onResize() {
    syncViewport();
    if (enabled && visible && hasPos) {
      scheduleRender();
    }
  }

  function onVisibilityChange() {
    if (document.hidden) hide();
  }

  function mount() {
    if (rootEl) return;
    rootEl = document.createElement('div');
    rootEl.className = 'xh-root';
    rootEl.setAttribute('aria-hidden', 'true');

    hLineEl = document.createElement('div');
    hLineEl.className = 'xh-line xh-line-h';

    vLineEl = document.createElement('div');
    vLineEl.className = 'xh-line xh-line-v';

    tickEl = document.createElement('div');
    tickEl.className = 'xh-tick';

    labelEl = document.createElement('div');
    labelEl.className = 'xh-label';
    labelEl.setAttribute('data-flip-x', '0');
    labelEl.setAttribute('data-flip-y', '0');

    var xKey = document.createElement('span');
    xKey.className = 'xh-k';
    xKey.textContent = 'X';

    xValEl = document.createElement('span');
    xValEl.className = 'xh-v';
    xValEl.textContent = '0.0%';

    var sep = document.createElement('span');
    sep.className = 'xh-sep';
    sep.textContent = ' · ';

    var yKey = document.createElement('span');
    yKey.className = 'xh-k';
    yKey.textContent = 'Y';

    yValEl = document.createElement('span');
    yValEl.className = 'xh-v';
    yValEl.textContent = '0.0%';

    labelEl.appendChild(xKey);
    labelEl.appendChild(document.createTextNode(' '));
    labelEl.appendChild(xValEl);
    labelEl.appendChild(sep);
    labelEl.appendChild(yKey);
    labelEl.appendChild(document.createTextNode(' '));
    labelEl.appendChild(yValEl);

    rootEl.appendChild(hLineEl);
    rootEl.appendChild(vLineEl);
    rootEl.appendChild(tickEl);
    rootEl.appendChild(labelEl);
    document.body.appendChild(rootEl);
  }

  function unmount() {
    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    hLineEl = null;
    vLineEl = null;
    tickEl = null;
    labelEl = null;
    xValEl = null;
    yValEl = null;
  }

  function enable() {
    if (enabled || !document.body) return;
    enabled = true;
    syncViewport();
    mount();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('blur', hide);
    document.documentElement.addEventListener('mouseleave', hide);
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function disable() {
    if (!enabled) return;
    hide();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('blur', hide);
    document.documentElement.removeEventListener('mouseleave', hide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unmount();
    enabled = false;
  }

  function syncEnabled() {
    if (mqFine.matches) enable();
    else disable();
  }

  function bindMedia(mq, fn) {
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', fn);
    else if (typeof mq.addListener === 'function') mq.addListener(fn);
  }

  function init() {
    syncEnabled();
    bindMedia(mqFine, syncEnabled);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.__crosshairCursor = {
    getState: function () {
      return {
        enabled: enabled,
        visible: visible,
        hasPos: hasPos,
        rafPending: !!rafId,
        vw: vw,
        vh: vh,
        x: cx,
        y: cy,
        lx: lx,
        ly: ly,
        xPct: xPct,
        yPct: yPct,
        flipX: flipX,
        flipY: flipY
      };
    }
  };
})();
