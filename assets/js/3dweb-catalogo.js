// 3DWEB Rubber Segment and Spotlight Grid, Cr1sDEV. EPL-2.0.
(function () {
  const isReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
function rubberSegment(root, { items, initial = 0, onChange } = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="radio"], [data-segment]')]
      : [];
  const total = list.length;
  let active = total ? clamp(Math.round(initial), 0, total - 1) : 0;
  let lastDir = 0;
  let lastSpan = 0;

  const state = () => ({ index: active, total, dir: lastDir, span: lastSpan });

  function apply() {
    if (root?.style?.setProperty) {
      root.style.setProperty('--seg-index', String(active));
      root.style.setProperty('--seg-count', String(Math.max(1, total)));
      root.style.setProperty('--seg-dir', String(lastDir));
      root.style.setProperty('--seg-span', String(lastSpan));
    }
    list.forEach((btn, i) => {
      const selected = i === active;
      btn?.setAttribute?.('aria-checked', selected ? 'true' : 'false');
      if (btn && 'tabIndex' in btn) btn.tabIndex = selected ? 0 : -1;
      if (btn?.dataset) btn.dataset.active = selected ? 'true' : 'false';
    });
  }

  function select(idx, focusEl = false) {
    if (!total) return state();
    const next = clamp(Math.round(Number(idx) || 0), 0, total - 1);
    lastDir = Math.sign(next - active);
    lastSpan = Math.abs(next - active);
    active = next;
    apply();
    if (focusEl) list[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  const clickHandlers = list.map((btn, i) => {
    const fn = () => select(i, false);
    btn?.addEventListener?.('click', fn);
    return [btn, fn];
  });
  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault?.();
      select((active + 1) % total, true);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault?.();
      select((active - 1 + total) % total, true);
    } else if (e.key === 'Home') {
      e.preventDefault?.();
      select(0, true);
    } else if (e.key === 'End') {
      e.preventDefault?.();
      select(total - 1, true);
    }
  };
  root?.addEventListener?.('keydown', onKey);
  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    state,
    destroy() {
      clickHandlers.forEach(([btn, fn]) => btn?.removeEventListener?.('click', fn));
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}
function spotlightGrid(cards, { proximity = 80, motion } = {}) {
  const list = [...(cards || [])];
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const cleanups = [];

  function clear() {
    for (const card of list) {
      card?.style?.setProperty?.('--spot-alpha', '0');
    }
  }

  function point(x, y) {
    if (reduced()) {
      clear();
      return list.map(() => ({ x: 0, y: 0, alpha: 0 }));
    }
    return list.map((card) => {
      const r = card?.getBoundingClientRect?.() || { left: 0, top: 0, right: 0, bottom: 0 };
      const lx = +(x - r.left).toFixed(1);
      const ly = +(y - r.top).toFixed(1);
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      const alpha = dist === 0 ? 1 : dist < proximity ? +(1 - dist / proximity).toFixed(3) : 0;
      if (card?.style?.setProperty) {
        card.style.setProperty('--spot-x', `${lx}px`);
        card.style.setProperty('--spot-y', `${ly}px`);
        card.style.setProperty('--spot-alpha', String(alpha));
      }
      return { x: lx, y: ly, alpha };
    });
  }

  function bind(container) {
    if (!container?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      point(e.clientX, e.clientY);
    };
    const onLeave = () => clear();
    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave);
    const unbind = () => {
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
    cleanups.push(unbind);
    return unbind;
  }

  return {
    point,
    clear,
    bind,
    destroy() {
      while (cleanups.length) cleanups.pop()();
      clear();
    },
  };
}
  window.Mystic3DWeb = { rubberSegment, spotlightGrid };
})();
