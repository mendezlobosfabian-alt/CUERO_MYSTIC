// 3DWEB Peek Rating, Cr1sDEV. EPL-2.0. See assets/licenses/3dweb-LICENSE.
(function () {
  const isReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
function peekRating(root, {
  items,
  count = 5,
  initial = 0,
  labels = ['Malo', 'Regular', 'Bien', 'Genial', 'Excelente'],
  allowClear = true,
  readOnly = false,
  lift = 8,
  magnify = 1.15,
  motion,
  onChange,
} = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="radio"], [data-peek-star]')]
      : [];
  const total = list.length || Math.max(1, Math.floor(count));
  const tipEl = root?.querySelector ? root.querySelector('[data-rating-tip]') : null;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let value = clamp(Math.round(Number(initial) || 0), 0, total);
  let hovered = 0;

  function wave(target = hovered) {
    const out = [];
    for (let i = 1; i <= total; i++) {
      const lit = target > 0 ? i <= target : i <= value;
      const lifting = target > 0 && i <= target && !reduced();
      const y = lifting ? +(-(lift * (0.34 + 0.66 * (i / target)))).toFixed(2) : 0;
      const scale = lifting && i === target ? magnify : 1;
      out.push({ index: i - 1, star: i, lit, y, scale });
    }
    return out;
  }

  function apply() {
    const rows = wave(hovered);
    if (readOnly) {
      root?.setAttribute?.('role', 'img');
      root?.setAttribute?.('aria-label', `${value} de ${total}`);
    } else {
      root?.setAttribute?.('role', 'radiogroup');
    }
    list.forEach((el, i) => {
      const r = rows[i];
      if (!r) return;
      if (!readOnly) {
        const checked = value === r.star;
        el?.setAttribute?.('aria-checked', checked ? 'true' : 'false');
        el?.setAttribute?.('aria-label', `${r.star} de ${total}${labels[i] ? `, ${labels[i]}` : ''}`);
        if (el && 'tabIndex' in el) el.tabIndex = (checked || (value === 0 && i === 0)) ? 0 : -1;
      }
      if (el?.dataset) el.dataset.lit = r.lit ? 'true' : 'false';
      if (el?.style?.setProperty) {
        el.style.setProperty('--pr-y', `${r.y}px`);
        el.style.setProperty('--pr-scale', String(r.scale));
      }
    });
    if (tipEl) {
      tipEl.textContent = hovered > 0 ? (labels[hovered - 1] || String(hovered)) : '';
      if (tipEl.dataset) tipEl.dataset.show = hovered > 0 ? 'true' : 'false';
    }
    return rows;
  }

  const state = () => ({ value, hovered, total, readOnly, reduced: reduced() });

  function commit(nextVal, focusEl = false) {
    if (readOnly) return state();
    const raw = Math.round(Number(nextVal) || 0);
    if (allowClear && raw === value && raw > 0) value = 0;
    else value = clamp(raw, 0, total);
    apply();
    if (focusEl && value > 0) list[value - 1]?.focus?.();
    else if (focusEl && value === 0) list[0]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  function preview(hoverVal) {
    hovered = readOnly ? 0 : clamp(Math.round(Number(hoverVal) || 0), 0, total);
    return apply();
  }

  const cleanups = [];
  if (!readOnly) {
    list.forEach((el, i) => {
      const onClick = () => commit(i + 1, false);
      const onEnter = (e) => { if (e?.pointerType !== 'touch') preview(i + 1); };
      const onItemKey = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault?.();
          commit(i + 1, false);
        }
      };
      el?.addEventListener?.('click', onClick);
      el?.addEventListener?.('pointerenter', onEnter);
      el?.addEventListener?.('keydown', onItemKey);
      cleanups.push(() => {
        el?.removeEventListener?.('click', onClick);
        el?.removeEventListener?.('pointerenter', onEnter);
        el?.removeEventListener?.('keydown', onItemKey);
      });
    });
    const onLeave = () => preview(0);
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault?.();
        commit(value < total ? value + 1 : total, true);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault?.();
        commit(value > (allowClear ? 0 : 1) ? value - 1 : (allowClear ? 0 : 1), true);
      } else if (e.key === 'Home') {
        e.preventDefault?.();
        commit(1, true);
      } else if (e.key === 'End') {
        e.preventDefault?.();
        commit(total, true);
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && allowClear) {
        e.preventDefault?.();
        commit(0, true);
      }
    };
    root?.addEventListener?.('pointerleave', onLeave);
    root?.addEventListener?.('keydown', onKey);
    cleanups.push(() => {
      root?.removeEventListener?.('pointerleave', onLeave);
      root?.removeEventListener?.('keydown', onKey);
    });
  }

  apply();
  return {
    commit,
    preview,
    clear: () => commit(0, false),
    wave,
    state,
    destroy() {
      while (cleanups.length) cleanups.pop()();
    },
  };
}
  window.peekRating = peekRating;
})();
