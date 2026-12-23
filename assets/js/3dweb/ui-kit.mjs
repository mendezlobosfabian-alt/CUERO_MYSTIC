// Zero-dependency accessible UI & interaction primitives: 3D carousel, OTP code slots, rubber segment,
// spotlight grid, scroll stack, fold send, tear ticket, signal orb, and non-invasive target reticle.
const isReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const isFinePointer = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function circularCarousel(root, {
  count,
  radius = 340,
  tilt = -5,
  dragFactor = 0.32,
  snap = true,
  initial = 0,
  motion,
  onChange,
} = {}) {
  const items = root?.querySelectorAll ? [...root.querySelectorAll('[data-carousel-item]')] : [];
  const total = Math.max(1, Math.floor(count ?? (items.length || 1)));
  const stepDeg = 360 / total;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const wrap = (i) => ((Math.round(i) % total) + total) % total;
  let active = wrap(initial);
  let angle = active * stepDeg;

  function layout(deg = angle) {
    const out = items.length ? items : Array.from({ length: total });
    let bestIdx = 0;
    let bestAbs = Infinity;
    const rows = out.map((_, i) => {
      const rel = ((i * stepDeg - deg + 540) % 360) - 180;
      const abs = Math.abs(rel);
      if (abs < bestAbs) { bestAbs = abs; bestIdx = i; }
      const depth = (Math.cos((rel * Math.PI) / 180) + 1) / 2;
      return {
        index: i,
        angle: +rel.toFixed(2),
        depth: +depth.toFixed(4),
        opacity: +(0.35 + 0.65 * depth).toFixed(3),
        transform: `rotateY(${rel.toFixed(2)}deg) translateZ(${radius}px)`,
        front: false,
      };
    });
    if (rows[bestIdx]) rows[bestIdx].front = true;
    return rows;
  }

  function apply() {
    const rows = layout(angle);
    if (root?.style?.setProperty) {
      root.style.setProperty('--carousel-tilt', `${reduced() ? 0 : tilt}deg`);
      root.style.setProperty('--carousel-angle', `${angle.toFixed(2)}deg`);
    }
    items.forEach((el, i) => {
      const r = rows[i];
      if (!r) return;
      if (el?.style) {
        el.style.transform = r.transform;
        el.style.opacity = String(r.opacity);
      }
      if (el?.dataset) el.dataset.front = r.front ? 'true' : 'false';
      el?.setAttribute?.('aria-hidden', r.depth < 0.25 ? 'true' : 'false');
    });
    return rows;
  }

  const state = () => ({ index: active, angle: +angle.toFixed(2), total, reduced: reduced() });

  function go(idx) {
    const nextIdx = wrap(idx);
    const targetDeg = nextIdx * stepDeg;
    const delta = ((targetDeg - angle + 540) % 360) - 180;
    active = nextIdx;
    angle += delta;
    apply();
    const s = state();
    onChange?.(s);
    return s;
  }

  function setAngle(deg) {
    angle = Number(deg) || 0;
    const rows = apply();
    const frontRow = rows.find((r) => r.front);
    if (frontRow) active = frontRow.index;
    return state();
  }

  function drag(deltaPx) {
    return setAngle(angle - (Number(deltaPx) || 0) * dragFactor);
  }

  function release() {
    if (snap) {
      const targetDeg = active * stepDeg;
      const delta = ((targetDeg - angle + 540) % 360) - 180;
      angle += delta;
      apply();
    }
    const s = state();
    onChange?.(s);
    return s;
  }

  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault?.(); go(active + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault?.(); go(active - 1); }
    else if (e.key === 'Home') { e.preventDefault?.(); go(0); }
    else if (e.key === 'End') { e.preventDefault?.(); go(total - 1); }
  };
  root?.addEventListener?.('keydown', onKey);
  apply();

  return {
    go,
    next: () => go(active + 1),
    prev: () => go(active - 1),
    drag,
    release,
    setAngle,
    layout,
    state,
    destroy() {
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}

export function codeSlots(root, {
  length = 6,
  pattern = /^\d$/,
  onChange,
  onComplete,
} = {}) {
  const total = Math.max(1, Math.floor(length));
  const slots = root?.querySelectorAll ? [...root.querySelectorAll('[data-code-slot]')] : [];
  const input = root?.querySelector ? root.querySelector('[data-code-input]') : null;
  const live = root?.querySelector ? root.querySelector('[data-code-live]') : null;
  let digits = Array(total).fill('');
  let status = 'idle';
  let caret = 0;

  const value = () => digits.join('');
  const state = () => ({
    value: value(),
    digits: [...digits],
    caret,
    status,
    complete: digits.every(Boolean),
    length: total,
  });

  function sync(message) {
    const filled = digits.filter(Boolean).length;
    if (root?.dataset) {
      root.dataset.codeStatus = status;
      root.dataset.codeFilled = String(filled);
    }
    slots.forEach((el, i) => {
      el.textContent = digits[i] || '';
      if (el?.dataset) {
        el.dataset.filled = digits[i] ? 'true' : 'false';
        el.dataset.active = status !== 'success' && i === Math.min(caret, total - 1) ? 'true' : 'false';
      }
    });
    if (input) input.value = value();
    if (live && typeof message === 'string') live.textContent = message;
  }

  function emit(maybeComplete = false) {
    const s = state();
    onChange?.(s);
    if (maybeComplete && s.complete) onComplete?.(s.value, s);
    return s;
  }

  function type(char) {
    if (status === 'success') return state();
    const ch = String(char ?? '');
    if (!pattern.test(ch)) return state();
    if (status === 'error') status = 'idle';
    const emptyIdx = digits.indexOf('');
    const idx = emptyIdx >= 0 ? emptyIdx : Math.min(caret, total - 1);
    digits[idx] = ch;
    caret = Math.min(total - 1, idx + 1);
    sync();
    return emit(true);
  }

  function paste(text) {
    if (status === 'success') return state();
    const clean = [...String(text ?? '')].filter((ch) => pattern.test(ch)).slice(0, total);
    if (!clean.length) return state();
    if (status === 'error') status = 'idle';
    digits = Array.from({ length: total }, (_, i) => clean[i] || '');
    caret = Math.min(total - 1, clean.length);
    sync();
    return emit(true);
  }

  function backspace() {
    if (status === 'success') return state();
    if (status === 'error') status = 'idle';
    let idx = -1;
    for (let i = total - 1; i >= 0; i--) {
      if (digits[i]) { idx = i; break; }
    }
    if (idx < 0) return state();
    digits[idx] = '';
    caret = idx;
    sync();
    return emit(false);
  }

  function setStatus(next, message = '') {
    if (!['idle', 'error', 'success'].includes(next)) return state();
    status = next;
    sync(message);
    return state();
  }

  function reset(message = '') {
    digits = Array(total).fill('');
    caret = 0;
    status = 'idle';
    sync(message);
    return state();
  }

  const onInput = (e) => {
    const raw = e?.target?.value ?? '';
    const clean = [...String(raw)].filter((ch) => pattern.test(ch)).slice(0, total);
    digits = Array.from({ length: total }, (_, i) => clean[i] || '');
    caret = Math.min(total - 1, clean.length);
    if (status === 'error') status = 'idle';
    sync();
    emit(true);
  };
  const onPaste = (e) => {
    const text = e?.clipboardData?.getData?.('text');
    if (typeof text === 'string') {
      e.preventDefault?.();
      paste(text);
    }
  };
  const onKey = (e) => {
    if (e.key === 'Backspace' && !input) { e.preventDefault?.(); backspace(); }
  };

  input?.addEventListener?.('input', onInput);
  input?.addEventListener?.('paste', onPaste);
  root?.addEventListener?.('keydown', onKey);
  sync();

  return {
    type,
    paste,
    backspace,
    setStatus,
    reset,
    value,
    state,
    destroy() {
      input?.removeEventListener?.('input', onInput);
      input?.removeEventListener?.('paste', onPaste);
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}

export function rubberSegment(root, { items, initial = 0, onChange } = {}) {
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

export function spotlightGrid(cards, { proximity = 80, motion } = {}) {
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

export function scrollStack(items, {
  step = 24,
  scaleStep = 0.05,
  minScale = 0.8,
  dimStep = 0.16,
  motion,
} = {}) {
  const list = [...(items || [])];
  const total = list.length;
  const reduced = () => (motion ? !!motion.matches : isReduced());

  function reset() {
    for (const el of list) {
      if (el?.style) {
        el.style.transform = '';
        el.style.setProperty?.('--stack-dim', '0');
      }
    }
  }

  function update(progress) {
    const clamped = clamp(Number(progress) || 0, 0, 1);
    const pos = clamped * Math.max(0, total - 1);
    const red = reduced();
    return list.map((el, i) => {
      const buried = Math.max(0, pos - i);
      const scale = red ? 1 : +Math.max(minScale, 1 - buried * scaleStep).toFixed(4);
      const y = red ? 0 : +(Math.min(i, pos) * step).toFixed(2);
      const dim = red ? 0 : +Math.min(0.65, buried * dimStep).toFixed(3);
      if (el?.style) {
        el.style.transform = red ? '' : `translate3d(0, ${y}px, 0) scale(${scale})`;
        el.style.setProperty?.('--stack-dim', String(dim));
        if ('zIndex' in el.style) el.style.zIndex = String(i + 1);
      }
      return { index: i, scale, y, dim, buried: +buried.toFixed(4) };
    });
  }

  return { update, reset, destroy: reset };
}

export function foldSend(btn, action, {
  resetMs = 1700,
  labels = {},
  onState,
} = {}) {
  const text = {
    idle: 'Enviar',
    pending: 'Enviando…',
    success: 'Enviado',
    error: 'Reintentar',
    ...labels,
  };
  const labelEl = btn?.querySelector ? btn.querySelector('[data-send-label]') : null;
  let current = 'idle';
  let timer = null;
  let destroyed = false;

  function set(next) {
    current = next;
    if (btn?.dataset) btn.dataset.sendState = next;
    btn?.setAttribute?.('aria-busy', next === 'pending' ? 'true' : 'false');
    if (btn && 'disabled' in btn) btn.disabled = next === 'pending';
    if (labelEl) labelEl.textContent = text[next];
    onState?.(next);
    return next;
  }

  async function submit() {
    if (destroyed || current === 'pending') return current;
    if (timer) { clearTimeout(timer); timer = null; }
    set('pending');
    try {
      await action?.();
      if (destroyed) return current;
      set('success');
      if (resetMs > 0) {
        timer = setTimeout(() => {
          timer = null;
          if (!destroyed && current === 'success') set('idle');
        }, resetMs);
      }
    } catch {
      if (destroyed) return current;
      set('error');
    }
    return current;
  }

  function reset() {
    if (timer) { clearTimeout(timer); timer = null; }
    return set('idle');
  }

  const onClick = (e) => { e?.preventDefault?.(); void submit(); };
  btn?.addEventListener?.('click', onClick);
  set('idle');

  return {
    submit,
    reset,
    state: () => current,
    destroy() {
      destroyed = true;
      if (timer) { clearTimeout(timer); timer = null; }
      btn?.removeEventListener?.('click', onClick);
    },
  };
}

export function tearTicket(root, { threshold = 0.72, onTear } = {}) {
  const stub = root?.querySelector ? root.querySelector('[data-ticket-stub]') : null;
  let current = 'intact';
  let ratio = 0;

  const state = () => ({ state: current, ratio, torn: current === 'torn' });

  function sync() {
    if (root?.dataset) root.dataset.ticketState = current;
    root?.style?.setProperty?.('--tear-ratio', ratio.toFixed(3));
    stub?.setAttribute?.('aria-pressed', current === 'torn' ? 'true' : 'false');
  }

  function tear() {
    if (current === 'torn') return state();
    current = 'torn';
    ratio = 1;
    sync();
    const s = state();
    onTear?.(s);
    return s;
  }

  function pull(nextRatio) {
    if (current === 'torn') return state();
    ratio = clamp(Number(nextRatio) || 0, 0, 1);
    if (ratio >= threshold) return tear();
    sync();
    return state();
  }

  function reset() {
    current = 'intact';
    ratio = 0;
    sync();
    return state();
  }

  const onClick = () => tear();
  const onKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault?.(); tear(); }
  };
  stub?.addEventListener?.('click', onClick);
  stub?.addEventListener?.('keydown', onKey);
  sync();

  return {
    pull,
    tear,
    reset,
    state,
    destroy() {
      stub?.removeEventListener?.('click', onClick);
      stub?.removeEventListener?.('keydown', onKey);
    },
  };
}

export function signalOrb(el, { initial = 'idle', formatLabel, onChange } = {}) {
  const allowed = new Set(['idle', 'listening', 'thinking', 'speaking']);
  let current = allowed.has(initial) ? initial : 'idle';
  let level = 0;

  const state = () => ({ state: current, level });

  function sync() {
    if (el?.dataset) el.dataset.orbState = current;
    el?.style?.setProperty?.('--orb-level', level.toFixed(3));
    const label = formatLabel ? formatLabel(current) : `Estado: ${current}`;
    el?.setAttribute?.('aria-label', label);
  }

  function setState(next) {
    if (!allowed.has(next)) return state();
    current = next;
    sync();
    const s = state();
    onChange?.(s);
    return s;
  }

  function setLevel(next) {
    level = clamp(Number(next) || 0, 0, 1);
    el?.style?.setProperty?.('--orb-level', level.toFixed(3));
    return state();
  }

  sync();
  return { setState, setLevel, state, destroy() {} };
}

// Non-invasive reticle helper: NEVER hides the native OS cursor (no `cursor: none`).
export function targetReticle(el, {
  selector = '[data-cursor-target]',
  padding = 6,
  motion,
  pointer,
} = {}) {
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const fine = () => (pointer ? !!pointer.matches : isFinePointer());
  const enabled = () => !reduced() && fine();
  let locked = false;
  let label = '';
  let rect = null;
  let x = 0;
  let y = 0;
  const cleanups = [];

  const state = () => ({ enabled: enabled(), locked, label, rect, x, y });

  function unlock() {
    locked = false;
    label = '';
    rect = null;
    if (el?.dataset) {
      el.dataset.locked = 'false';
      el.dataset.reticleLabel = '';
    }
    return state();
  }

  function lock(targetEl) {
    if (!enabled() || !targetEl?.getBoundingClientRect) return unlock();
    const r = targetEl.getBoundingClientRect();
    locked = true;
    label = targetEl.dataset?.cursorLabel || '';
    rect = {
      x: +(r.left - padding).toFixed(1),
      y: +(r.top - padding).toFixed(1),
      w: +(r.width + padding * 2).toFixed(1),
      h: +(r.height + padding * 2).toFixed(1),
    };
    if (el?.dataset) {
      el.dataset.locked = 'true';
      el.dataset.reticleLabel = label;
    }
    if (el?.style?.setProperty) {
      el.style.setProperty('--reticle-x', `${rect.x}px`);
      el.style.setProperty('--reticle-y', `${rect.y}px`);
      el.style.setProperty('--reticle-w', `${rect.w}px`);
      el.style.setProperty('--reticle-h', `${rect.h}px`);
    }
    return state();
  }

  function move(nx, ny) {
    if (!enabled()) return unlock();
    x = Number(nx) || 0;
    y = Number(ny) || 0;
    if (!locked && el?.style?.setProperty) {
      el.style.setProperty('--reticle-x', `${x}px`);
      el.style.setProperty('--reticle-y', `${y}px`);
    }
    return state();
  }

  function bind(doc) {
    if (!doc?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      move(e.clientX, e.clientY);
    };
    const onOver = (e) => {
      const hit = e?.target?.closest?.(selector);
      if (hit) lock(hit);
    };
    const onOut = (e) => {
      const hit = e?.target?.closest?.(selector);
      if (hit && !e?.relatedTarget?.closest?.(selector)) unlock();
    };
    const onFocusIn = (e) => {
      const hit = e?.target?.closest?.(selector);
      if (hit) lock(hit);
    };
    const onFocusOut = () => unlock();
    doc.addEventListener('pointermove', onMove, { passive: true });
    doc.addEventListener('pointerover', onOver);
    doc.addEventListener('pointerout', onOut);
    doc.addEventListener('focusin', onFocusIn);
    doc.addEventListener('focusout', onFocusOut);
    const unbind = () => {
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerover', onOver);
      doc.removeEventListener('pointerout', onOut);
      doc.removeEventListener('focusin', onFocusIn);
      doc.removeEventListener('focusout', onFocusOut);
    };
    cleanups.push(unbind);
    return unbind;
  }

  unlock();
  return {
    lock,
    unlock,
    move,
    bind,
    enabled,
    state,
    destroy() {
      while (cleanups.length) cleanups.pop()();
      unlock();
    },
  };
}

// Local-store pickup/consultation list with undo, persistence & plain-text export (no fake checkout).
export function localBag({ key = '', storage, initial = [], onChange } = {}) {
  const store = storage ?? (key && typeof globalThis !== 'undefined' ? (() => {
    try { return globalThis.localStorage || null; } catch { return null; }
  })() : null);

  const normalize = (row) => ({
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    variant: row.variant ? String(row.variant) : '',
    priceCents: Math.max(0, Math.round(Number(row.priceCents) || 0)),
    qty: clamp(Math.round(Number(row.qty) || 1), 1, 99),
  });

  let rows = Array.isArray(initial) ? initial.filter((r) => r && r.id != null).map(normalize) : [];
  if (key && store?.getItem) {
    try {
      const saved = JSON.parse(store.getItem(key) || 'null');
      if (Array.isArray(saved)) rows = saved.filter((r) => r && r.id != null).map(normalize);
    } catch { /* ignore invalid stored payload */ }
  }
  let lastRemoved = null;

  const persist = () => {
    if (!key || !store?.setItem) return;
    try { store.setItem(key, JSON.stringify(rows)); } catch { /* ignore quota errors */ }
  };
  const count = () => rows.reduce((sum, r) => sum + r.qty, 0);
  const totalCents = () => rows.reduce((sum, r) => sum + r.priceCents * r.qty, 0);
  const items = () => rows.map((r) => ({ ...r }));
  const snapshot = () => ({
    items: items(),
    count: count(),
    totalCents: totalCents(),
    canUndo: lastRemoved !== null,
  });
  const notify = () => {
    persist();
    const s = snapshot();
    onChange?.(s);
    return s;
  };

  function add(item, qty = 1) {
    if (!item || item.id == null) return snapshot();
    const id = String(item.id);
    const delta = clamp(Math.round(Number(qty) || 1), 1, 99);
    const existing = rows.find((r) => r.id === id);
    if (existing) existing.qty = clamp(existing.qty + delta, 1, 99);
    else rows.push(normalize({ ...item, id, qty: delta }));
    return notify();
  }

  function remove(id) {
    const keyId = String(id ?? '');
    const idx = rows.findIndex((r) => r.id === keyId);
    if (idx < 0) return snapshot();
    const [removed] = rows.splice(idx, 1);
    lastRemoved = { item: removed, index: idx };
    return notify();
  }

  function setQty(id, qty) {
    const keyId = String(id ?? '');
    const n = Math.round(Number(qty) || 0);
    if (n <= 0) return remove(keyId);
    const existing = rows.find((r) => r.id === keyId);
    if (!existing) return snapshot();
    existing.qty = clamp(n, 1, 99);
    return notify();
  }

  function undo() {
    if (!lastRemoved) return false;
    const { item, index } = lastRemoved;
    lastRemoved = null;
    const safeIdx = clamp(index, 0, rows.length);
    rows.splice(safeIdx, 0, item);
    notify();
    return true;
  }

  function clear() {
    rows = [];
    lastRemoved = null;
    return notify();
  }

  function toText({ title = 'Mi lista', note = '', formatPrice } = {}) {
    const fmt = formatPrice || ((c) => `$${Math.round(c / 100)}`);
    const lines = [title];
    if (!rows.length) {
      lines.push('(Lista vacía)');
    } else {
      for (const r of rows) {
        const tag = r.variant ? ` (${r.variant})` : '';
        lines.push(`- ${r.qty}× ${r.name}${tag} — ${fmt(r.priceCents * r.qty)}`);
      }
      lines.push(`Total referencial: ${fmt(totalCents())}`);
    }
    if (note) lines.push(note);
    return lines.join('\n');
  }

  return { add, setQty, remove, undo, clear, count, totalCents, items, snapshot, toText };
}

// Smooth category/filter reordering using View Transitions when supported and motion is allowed.
export function viewFilter(applyFn, { motion, doc } = {}) {
  const reduced = motion ? !!motion.matches : isReduced();
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!reduced && typeof targetDoc?.startViewTransition === 'function') {
    targetDoc.startViewTransition(() => applyFn?.());
    return { transitioned: true };
  }
  applyFn?.();
  return { transitioned: false };
}

// Curved vertical dial picker (role="listbox") with arrow-key support and reduced-motion flattening.
export function optionWheel(root, {
  items,
  initial = 0,
  loop = false,
  curve = 48,
  tilt = 14,
  side = 'left',
  motion,
  onChange,
} = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="option"], [data-wheel-option]')]
      : [];
  const total = list.length;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const dir = side === 'right' ? -1 : 1;
  let active = total ? clamp(Math.round(initial), 0, total - 1) : 0;

  function layout(sel = active) {
    return list.map((_, i) => {
      const offset = i - sel;
      const dist = Math.abs(offset);
      const x = reduced() ? 0 : +(dir * Math.min(curve, offset * offset * (curve / 4))).toFixed(1);
      const rotate = reduced() ? 0 : +(clamp(offset * tilt, -42, 42) * dir).toFixed(1);
      const opacity = +(Math.max(0.24, 1 - dist * 0.24)).toFixed(3);
      return { index: i, offset, x, rotate, opacity, selected: i === sel };
    });
  }

  function apply() {
    const rows = layout(active);
    list.forEach((el, i) => {
      const r = rows[i];
      if (!r) return;
      el?.setAttribute?.('aria-selected', r.selected ? 'true' : 'false');
      if (el && 'tabIndex' in el) el.tabIndex = r.selected ? 0 : -1;
      if (el?.dataset) el.dataset.selected = r.selected ? 'true' : 'false';
      if (el?.style) {
        el.style.transform = reduced() ? '' : `translateX(${r.x}px) rotate(${r.rotate}deg)`;
        el.style.opacity = String(r.opacity);
      }
    });
    return rows;
  }

  const state = () => ({ index: active, total, reduced: reduced() });

  function select(idx, focusEl = false) {
    if (!total) return state();
    const raw = Math.round(Number(idx) || 0);
    active = loop ? ((raw % total) + total) % total : clamp(raw, 0, total - 1);
    apply();
    if (focusEl) list[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  const clickHandlers = list.map((el, i) => {
    const fn = () => select(i, false);
    el?.addEventListener?.('click', fn);
    return [el, fn];
  });
  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowDown') { e.preventDefault?.(); select(active + 1, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault?.(); select(active - 1, true); }
    else if (e.key === 'Home') { e.preventDefault?.(); select(0, true); }
    else if (e.key === 'End') { e.preventDefault?.(); select(total - 1, true); }
  };
  root?.addEventListener?.('keydown', onKey);
  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    layout,
    state,
    destroy() {
      clickHandlers.forEach(([el, fn]) => el?.removeEventListener?.('click', fn));
      root?.removeEventListener?.('keydown', onKey);
    },
  };
}

// Zero-WebGL directional conic border glow / specular button pointer tracker.
export function edgeGlow(els, { proximity = 160, motion } = {}) {
  const list = [...(els || [])];
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const cleanups = [];

  function clear() {
    for (const el of list) el?.style?.setProperty?.('--edge-alpha', '0');
  }

  function point(x, y) {
    if (reduced()) {
      clear();
      return list.map(() => ({ angle: 0, alpha: 0 }));
    }
    return list.map((el) => {
      const r = el?.getBoundingClientRect?.() || { left: 0, top: 0, right: 0, bottom: 0 };
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;
      const angle = +((Math.atan2(y - cy, x - cx) * 180) / Math.PI + 450) % 360;
      const deg = +angle.toFixed(1);
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      const alpha = dist === 0 ? 1 : dist < proximity ? +(1 - dist / proximity).toFixed(3) : 0;
      if (el?.style?.setProperty) {
        el.style.setProperty('--edge-angle', `${deg}deg`);
        el.style.setProperty('--edge-alpha', String(alpha));
      }
      return { angle: deg, alpha };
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

// Accessible auto-advancing workflow tabs with progress hairline, focus/hover pause & reduced-motion guard.
export function autoTabs(root, {
  tabs,
  panels,
  duration = 4800,
  initial = 0,
  motion,
  onChange,
  raf,
  caf,
} = {}) {
  const tabList = tabs
    ? [...tabs]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="tab"]')]
      : [];
  const panelList = panels
    ? [...panels]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[role="tabpanel"]')]
      : [];
  const total = tabList.length;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const dur = Math.max(200, Number(duration) || 4800);
  let active = total ? ((Math.round(initial) % total) + total) % total : 0;
  let elapsed = 0;
  let paused = false;
  let frame = 0;
  let lastTs = null;
  let dead = false;

  const progress = () => (total > 1 ? +(clamp(elapsed / dur, 0, 1)).toFixed(4) : 0);
  const state = () => ({ index: active, total, progress: progress(), paused, reduced: reduced() });

  function syncProgress() {
    const val = String(reduced() ? 0 : progress());
    root?.style?.setProperty?.('--tab-progress', val);
    tabList.forEach((t, i) => t?.style?.setProperty?.('--tab-progress', i === active ? val : '0'));
  }

  function apply() {
    tabList.forEach((t, i) => {
      const sel = i === active;
      t?.setAttribute?.('aria-selected', sel ? 'true' : 'false');
      if (t && 'tabIndex' in t) t.tabIndex = sel ? 0 : -1;
    });
    panelList.forEach((p, i) => {
      if (p) p.hidden = i !== active;
    });
    syncProgress();
  }

  function select(idx, focusEl = false) {
    if (!total) return state();
    active = ((Math.round(Number(idx) || 0) % total) + total) % total;
    elapsed = 0;
    apply();
    if (focusEl) tabList[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  function tick(dtMs) {
    if (dead || paused || reduced() || total <= 1) return state();
    elapsed += Math.max(0, Number(dtMs) || 0);
    if (elapsed >= dur) {
      return select(active + 1, false);
    }
    syncProgress();
    return state();
  }

  function pause(v) {
    paused = Boolean(v);
    lastTs = null;
    return state();
  }

  const clickHandlers = tabList.map((t, i) => {
    const fn = () => select(i, false);
    t?.addEventListener?.('click', fn);
    return [t, fn];
  });
  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowRight') { e.preventDefault?.(); select(active + 1, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault?.(); select(active - 1, true); }
    else if (e.key === 'Home') { e.preventDefault?.(); select(0, true); }
    else if (e.key === 'End') { e.preventDefault?.(); select(total - 1, true); }
  };
  const onEnter = () => pause(true);
  const onLeave = () => pause(false);
  root?.addEventListener?.('keydown', onKey);
  root?.addEventListener?.('pointerenter', onEnter);
  root?.addEventListener?.('pointerleave', onLeave);
  root?.addEventListener?.('focusin', onEnter);
  root?.addEventListener?.('focusout', onLeave);

  const sched = raf || null;
  const cancel = caf || null;
  if (sched && total > 1) {
    const step = (ts) => {
      frame = 0;
      if (dead) return;
      const dt = lastTs === null ? 0 : Math.min(250, Math.max(0, ts - lastTs));
      lastTs = ts;
      if (!paused && !reduced()) tick(dt);
      frame = sched(step);
    };
    frame = sched(step);
  }

  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    tick,
    pause,
    state,
    destroy() {
      dead = true;
      if (frame && cancel) cancel(frame);
      frame = 0;
      clickHandlers.forEach(([t, fn]) => t?.removeEventListener?.('click', fn));
      root?.removeEventListener?.('keydown', onKey);
      root?.removeEventListener?.('pointerenter', onEnter);
      root?.removeEventListener?.('pointerleave', onLeave);
      root?.removeEventListener?.('focusin', onEnter);
      root?.removeEventListener?.('focusout', onLeave);
    },
  };
}

// Accessible Accordion Gallery: moves DOM focus on arrow keys & flattens tilt on reduced motion.
export function accordionGallery(root, {
  items,
  initial = 0,
  expandRatio = 0.52,
  tilt = 8,
  orientation = 'horizontal',
  trigger = 'hover',
  motion,
  onChange,
} = {}) {
  const list = items
    ? [...items]
    : root?.querySelectorAll
      ? [...root.querySelectorAll('[data-accordion-panel]')]
      : [];
  const total = list.length;
  const r = clamp(Number(expandRatio) || 0.52, 0.2, 0.9);
  const activeGrow = total > 1 ? +((r * (total - 1)) / (1 - r)).toFixed(4) : 1;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let active = total ? clamp(Math.round(initial), 0, total - 1) : 0;

  function layout(sel = active) {
    const axis = orientation === 'vertical' ? 'rotateX' : 'rotateY';
    return list.map((_, i) => {
      const isActive = i === sel;
      const grow = isActive ? activeGrow : 1;
      const deg = reduced() || isActive ? 0 : (i < sel ? tilt : -tilt);
      const transform = deg === 0 ? '' : `${axis}(${deg}deg)`;
      return { index: i, active: isActive, grow, tilt: deg, transform };
    });
  }

  function apply() {
    if (root?.dataset) root.dataset.orientation = orientation;
    const rows = layout(active);
    list.forEach((el, i) => {
      const row = rows[i];
      if (!row) return;
      el?.setAttribute?.('aria-expanded', row.active ? 'true' : 'false');
      el?.setAttribute?.('aria-current', row.active ? 'true' : 'false');
      if (el && 'tabIndex' in el) el.tabIndex = row.active ? 0 : -1;
      if (el?.dataset) el.dataset.active = row.active ? 'true' : 'false';
      if (el?.style) {
        el.style.flexGrow = String(row.grow);
        el.style.setProperty?.('--ag-tilt', `${row.tilt}deg`);
        el.style.transform = row.transform;
      }
    });
    return rows;
  }

  const state = () => ({ index: active, total, expandRatio: r, orientation, reduced: reduced() });

  function select(idx, focusEl = false) {
    if (!total) return state();
    active = ((Math.round(Number(idx) || 0) % total) + total) % total;
    apply();
    if (focusEl) list[active]?.focus?.();
    const s = state();
    onChange?.(s);
    return s;
  }

  const cleanups = [];
  list.forEach((el, i) => {
    const onClick = () => select(i, false);
    el?.addEventListener?.('click', onClick);
    cleanups.push(() => el?.removeEventListener?.('click', onClick));
    if (trigger === 'hover') {
      const onEnter = (e) => {
        if (e?.pointerType === 'touch') return;
        select(i, false);
      };
      el?.addEventListener?.('pointerenter', onEnter);
      cleanups.push(() => el?.removeEventListener?.('pointerenter', onEnter));
    }
  });

  const onKey = (e) => {
    if (!total) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault?.();
      select(active + 1, true);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault?.();
      select(active - 1, true);
    } else if (e.key === 'Home') {
      e.preventDefault?.();
      select(0, true);
    } else if (e.key === 'End') {
      e.preventDefault?.();
      select(total - 1, true);
    }
  };
  root?.addEventListener?.('keydown', onKey);
  cleanups.push(() => root?.removeEventListener?.('keydown', onKey));

  apply();

  return {
    select,
    next: () => select(active + 1, false),
    prev: () => select(active - 1, false),
    layout,
    state,
    destroy() {
      while (cleanups.length) cleanups.pop()();
    },
  };
}

// Accessible star rating (role="radiogroup") with stepped hover wave, Enter commit fix & Backspace clear.
export function peekRating(root, {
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

// Accessible notification bell pill toggle exposing badge count in aria-label and honoring reduced motion.
export function bellToggle(btn, {
  pressed = false,
  count = 0,
  offLabel = 'Avisarme',
  onLabel = 'Te avisaremos',
  ringMs = 820,
  motion,
  onChange,
} = {}) {
  const labelEl = btn?.querySelector ? btn.querySelector('[data-bell-label]') : null;
  const badgeEl = btn?.querySelector ? btn.querySelector('[data-bell-badge]') : null;
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let active = Boolean(pressed);
  let badgeCount = Math.max(0, Math.floor(Number(count) || 0));
  let ringing = false;
  let timer = null;

  function sync() {
    const baseText = active ? onLabel : offLabel;
    const aria = badgeCount > 0
      ? `${baseText} · ${badgeCount} ${badgeCount === 1 ? 'aviso' : 'avisos'}`
      : baseText;
    btn?.setAttribute?.('aria-pressed', active ? 'true' : 'false');
    btn?.setAttribute?.('aria-label', aria);
    if (btn?.dataset) {
      btn.dataset.pressed = active ? 'true' : 'false';
      btn.dataset.ringing = ringing ? 'true' : 'false';
    }
    if (labelEl) labelEl.textContent = baseText;
    if (badgeEl) {
      badgeEl.textContent = String(badgeCount);
      badgeEl.hidden = badgeCount === 0;
    }
  }

  const state = () => ({ pressed: active, count: badgeCount, ringing, reduced: reduced() });

  function setPressed(next, { silent = false } = {}) {
    active = Boolean(next);
    if (timer) { clearTimeout(timer); timer = null; }
    if (active && !silent && !reduced() && ringMs > 0) {
      ringing = true;
      timer = setTimeout(() => {
        timer = null;
        ringing = false;
        sync();
      }, ringMs);
    } else {
      ringing = false;
    }
    sync();
    const s = state();
    onChange?.(s);
    return s;
  }

  function setCount(n) {
    badgeCount = Math.max(0, Math.floor(Number(n) || 0));
    sync();
    return state();
  }

  const onClick = () => setPressed(!active);
  btn?.addEventListener?.('click', onClick);
  sync();

  return {
    toggle: () => setPressed(!active),
    setPressed,
    setCount,
    state,
    destroy() {
      if (timer) { clearTimeout(timer); timer = null; }
      btn?.removeEventListener?.('click', onClick);
    },
  };
}

// Accessible staggered drawer with Escape closing, click-away & focus return (fixes ReactBits gap).
export function staggeredDrawer(root, {
  trigger,
  panel,
  closeBtn,
  closeOnClickAway = true,
  doc,
  onChange,
} = {}) {
  const trig = trigger || (root?.querySelector ? root.querySelector('[data-stagger-trigger]') : null);
  const pan = panel || (root?.querySelector ? root.querySelector('[data-stagger-panel]') : null);
  const cls = closeBtn || (root?.querySelector ? root.querySelector('[data-stagger-close]') : null);
  const keyTarget = doc || (typeof document !== 'undefined' ? document : root);
  let open = false;
  let prevFocus = null;

  function sync() {
    if (root?.dataset) root.dataset.open = open ? 'true' : 'false';
    trig?.setAttribute?.('aria-expanded', open ? 'true' : 'false');
    pan?.setAttribute?.('aria-hidden', open ? 'false' : 'true');
    if (pan && 'hidden' in pan) pan.hidden = !open;
  }

  const state = () => ({ open });

  function setOpen(next, { restoreFocus = true } = {}) {
    const val = Boolean(next);
    if (val === open) return state();
    if (val) {
      prevFocus = (typeof document !== 'undefined' ? document.activeElement : null) || trig;
      open = true;
      sync();
      (cls || pan)?.focus?.();
    } else {
      open = false;
      sync();
      if (restoreFocus) (prevFocus || trig)?.focus?.();
      prevFocus = null;
    }
    const s = state();
    onChange?.(s);
    return s;
  }

  const onTrig = () => setOpen(!open);
  const onClose = () => setOpen(false);
  const onKey = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault?.();
      setOpen(false, { restoreFocus: true });
    }
  };
  const onAway = (e) => {
    if (!open || !closeOnClickAway) return;
    if (root?.contains && !root.contains(e?.target)) setOpen(false, { restoreFocus: true });
  };

  trig?.addEventListener?.('click', onTrig);
  cls?.addEventListener?.('click', onClose);
  keyTarget?.addEventListener?.('keydown', onKey);
  if (closeOnClickAway && keyTarget?.addEventListener && keyTarget !== root) {
    keyTarget.addEventListener('pointerdown', onAway, { passive: true });
  }
  sync();

  return {
    open: () => setOpen(true),
    close: (opts) => setOpen(false, opts),
    toggle: () => setOpen(!open),
    state,
    destroy() {
      trig?.removeEventListener?.('click', onTrig);
      cls?.removeEventListener?.('click', onClose);
      keyTarget?.removeEventListener?.('keydown', onKey);
      if (closeOnClickAway && keyTarget?.removeEventListener && keyTarget !== root) {
        keyTarget.removeEventListener('pointerdown', onAway);
      }
    },
  };
}

// Accessible CSS 3D tilted card with optional specular glare & keyboard 180-deg flip (zero WebGL).
export function tiltedCard(el, {
  maxTilt = 12,
  flipOnClick = false,
  motion,
  onFlip,
} = {}) {
  const reduced = () => (motion ? !!motion.matches : isReduced());
  let rx = 0;
  let ry = 0;
  let alpha = 0;
  let flipped = false;

  function apply() {
    if (el?.style?.setProperty) {
      el.style.setProperty('--tilt-x', `${rx}deg`);
      el.style.setProperty('--tilt-y', `${ry}deg`);
      el.style.setProperty('--glare-alpha', String(alpha));
    }
    if (el?.dataset) el.dataset.flipped = flipped ? 'true' : 'false';
    if (flipOnClick) el?.setAttribute?.('aria-pressed', flipped ? 'true' : 'false');
  }

  const state = () => ({ rx, ry, alpha, flipped, reduced: reduced() });

  function reset() {
    rx = 0;
    ry = 0;
    alpha = 0;
    apply();
    return state();
  }

  function point(x, y) {
    if (reduced() || !el?.getBoundingClientRect) return reset();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return reset();
    const nx = clamp((x - r.left) / r.width, 0, 1);
    const ny = clamp((y - r.top) / r.height, 0, 1);
    ry = +((nx - 0.5) * 2 * maxTilt).toFixed(2);
    rx = +((0.5 - ny) * 2 * maxTilt).toFixed(2);
    alpha = 1;
    if (el?.style?.setProperty) {
      el.style.setProperty('--glare-x', `${(nx * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${(ny * 100).toFixed(1)}%`);
    }
    apply();
    return state();
  }

  function flip(force) {
    flipped = typeof force === 'boolean' ? force : !flipped;
    apply();
    const s = state();
    onFlip?.(s);
    return s;
  }

  const onMove = (e) => { if (e?.pointerType !== 'touch') point(e.clientX, e.clientY); };
  const onLeave = () => reset();
  const onClick = () => { if (flipOnClick) flip(); };
  const onKey = (e) => {
    if (flipOnClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault?.();
      flip();
    }
  };
  el?.addEventListener?.('pointermove', onMove, { passive: true });
  el?.addEventListener?.('pointerleave', onLeave);
  if (flipOnClick) {
    el?.addEventListener?.('click', onClick);
    el?.addEventListener?.('keydown', onKey);
  }
  apply();

  return {
    point,
    reset,
    flip,
    state,
    destroy() {
      el?.removeEventListener?.('pointermove', onMove);
      el?.removeEventListener?.('pointerleave', onLeave);
      if (flipOnClick) {
        el?.removeEventListener?.('click', onClick);
        el?.removeEventListener?.('keydown', onKey);
      }
      reset();
    },
  };
}

// Accessible magnetic pull: fixed outer wrapper holds hit-target/padding rect while inner node shifts.
export function magnetPull(target, {
  padding = 80,
  strength = 0.35,
  maxOffset = 18,
  axis = 'both',
  exclusive = true,
  motion,
  pointer,
} = {}) {
  const list = target
    ? (typeof target[Symbol.iterator] === 'function' ? [...target] : [target])
    : [];
  const pad = Math.max(0, Number(padding) || 0);
  const str = Number(strength) || 0;
  const max = Math.max(0, Number(maxOffset) || 0);
  const reduced = () => (motion ? !!motion.matches : isReduced());
  const fine = () => (pointer ? !!pointer.matches : isFinePointer());
  const enabled = () => !reduced() && fine();
  const innerOf = (el) => el?.querySelector?.('[data-magnet-inner]') || el;
  const offsets = list.map(() => ({ x: 0, y: 0, active: false }));
  const cleanups = [];

  function write(el, x, y, active) {
    if (el?.dataset) el.dataset.magnetActive = active ? 'true' : 'false';
    const inner = innerOf(el);
    if (inner?.style?.setProperty) {
      inner.style.setProperty('--mag-x', `${x}px`);
      inner.style.setProperty('--mag-y', `${y}px`);
    }
  }

  function reset() {
    for (let i = 0; i < list.length; i++) {
      offsets[i] = { x: 0, y: 0, active: false };
      write(list[i], 0, 0, false);
    }
    return offsets.map((o) => ({ ...o }));
  }

  function rectOf(el) {
    const r = el?.getBoundingClientRect?.();
    if (!r) return null;
    const left = Number(r.left) || 0;
    const top = Number(r.top) || 0;
    const right = r.right != null ? Number(r.right) : left + (Number(r.width) || 0);
    const bottom = r.bottom != null ? Number(r.bottom) : top + (Number(r.height) || 0);
    return { left, top, right, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 };
  }

  function point(x, y) {
    if (!enabled()) return reset();
    const px = Number(x) || 0;
    const py = Number(y) || 0;
    const hits = [];
    for (let i = 0; i < list.length; i++) {
      const r = rectOf(list[i]);
      if (!r) continue;
      const inside = px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad;
      if (inside) hits.push({ i, r, dist: Math.hypot(px - r.cx, py - r.cy) });
    }
    let chosen = null;
    if (exclusive && hits.length > 0) {
      chosen = hits.reduce((best, cur) => (cur.dist < best.dist ? cur : best));
    }
    for (let i = 0; i < list.length; i++) {
      const hit = exclusive ? (chosen && chosen.i === i ? chosen : null) : hits.find((h) => h.i === i);
      if (!hit) {
        offsets[i] = { x: 0, y: 0, active: false };
        write(list[i], 0, 0, false);
        continue;
      }
      let dx = axis === 'y' ? 0 : (px - hit.r.cx) * str;
      let dy = axis === 'x' ? 0 : (py - hit.r.cy) * str;
      const mag = Math.hypot(dx, dy);
      if (max > 0 && mag > max) {
        dx = (dx * max) / mag;
        dy = (dy * max) / mag;
      }
      const rx = +dx.toFixed(2);
      const ry = +dy.toFixed(2);
      offsets[i] = { x: rx, y: ry, active: true };
      write(list[i], rx, ry, true);
    }
    return offsets.map((o) => ({ ...o }));
  }

  function bind(doc) {
    if (!doc?.addEventListener) return () => {};
    const onMove = (e) => {
      if (e?.pointerType === 'touch') return;
      point(e.clientX, e.clientY);
    };
    const onReset = () => reset();
    doc.addEventListener('pointermove', onMove, { passive: true });
    doc.addEventListener('pointerleave', onReset);
    doc.addEventListener('pointercancel', onReset);
    doc.addEventListener('blur', onReset);
    const unbind = () => {
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerleave', onReset);
      doc.removeEventListener('pointercancel', onReset);
      doc.removeEventListener('blur', onReset);
    };
    cleanups.push(unbind);
    return unbind;
  }

  reset();
  return {
    point,
    reset,
    bind,
    enabled,
    state: () => offsets.map((o) => ({ ...o })),
    destroy() {
      while (cleanups.length) cleanups.pop()();
      reset();
    },
  };
}

// Accessible <dialog closedby="any"> light-dismiss fallback for browsers without HTMLDialogElement.prototype.closedBy (e.g. Safari).
export function dialogLightDismiss(dialogEl, { onClose } = {}) {
  const proto = typeof HTMLDialogElement !== 'undefined' ? HTMLDialogElement?.prototype : null;
  const nativeSupported = Boolean(proto && 'closedBy' in proto);
  if (!dialogEl) return { native: nativeSupported, destroy() {} };

  if (dialogEl.getAttribute?.('closedby') !== 'any') {
    dialogEl.setAttribute?.('closedby', 'any');
  }

  let downInside = false;
  let suppressNativeClose = false;

  const isOutside = (e) => {
    const r = dialogEl.getBoundingClientRect?.();
    if (!r) return false;
    const x = Number(e?.clientX);
    const y = Number(e?.clientY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const left = Number(r.left) || 0;
    const top = Number(r.top) || 0;
    const right = r.right != null ? Number(r.right) : left + (Number(r.width) || 0);
    const bottom = r.bottom != null ? Number(r.bottom) : top + (Number(r.height) || 0);
    if (right <= left || bottom <= top) return false;
    return x < left || x > right || y < top || y > bottom;
  };

  const onPointerDown = (e) => {
    if (dialogEl.open === false) { downInside = false; return; }
    downInside = e?.target !== dialogEl || !isOutside(e);
  };

  const onClick = (e) => {
    const wasDownInside = downInside;
    downInside = false;
    if (wasDownInside || dialogEl.open === false) return;
    if (e?.target !== dialogEl) return;
    if (e?.detail === 0 && e?.clientX === 0 && e?.clientY === 0) return;
    if (!isOutside(e)) return;
    suppressNativeClose = true;
    dialogEl.close?.();
    onClose?.(dialogEl);
  };

  const onNativeClose = () => {
    if (suppressNativeClose) {
      suppressNativeClose = false;
      return;
    }
    onClose?.(dialogEl);
  };

  if (!nativeSupported) {
    dialogEl.addEventListener?.('pointerdown', onPointerDown, { passive: true });
    dialogEl.addEventListener?.('click', onClick);
  }
  if (onClose) dialogEl.addEventListener?.('close', onNativeClose);

  return {
    native: nativeSupported,
    destroy() {
      if (!nativeSupported) {
        dialogEl.removeEventListener?.('pointerdown', onPointerDown);
        dialogEl.removeEventListener?.('click', onClick);
      }
      if (onClose) dialogEl.removeEventListener?.('close', onNativeClose);
    },
  };
}

// Combines IntersectionObserver + document.visibilitychange to pause off-screen or hidden-tab WebGL/Canvas loops.
export function inViewPause(el, onState, { threshold = 0.05, Observer, doc } = {}) {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const ObsCtor = Observer ?? (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
  const isVisible = () => !targetDoc || (targetDoc.hidden !== true && targetDoc.visibilityState !== 'hidden');

  let inView = true;
  let visible = isVisible();
  let current = inView && visible;
  let dead = false;
  let io = null;

  const sync = () => {
    if (dead) return;
    const next = inView && visible;
    if (next === current) return;
    current = next;
    onState?.(current, { inView, visible });
  };

  const onEntries = (entries) => {
    if (dead || !Array.isArray(entries) || !entries.length) return;
    const last = entries[entries.length - 1];
    inView = typeof last?.isIntersecting === 'boolean'
      ? last.isIntersecting
      : (Number(last?.intersectionRatio) || 0) >= threshold;
    sync();
  };

  const onVis = () => {
    if (dead) return;
    visible = isVisible();
    sync();
  };

  if (el && typeof ObsCtor === 'function') {
    try {
      io = new ObsCtor(onEntries, { threshold });
      io.observe?.(el);
    } catch {
      io = null;
    }
  }
  targetDoc?.addEventListener?.('visibilitychange', onVis);

  return {
    active: () => !dead && current,
    destroy() {
      if (dead) return;
      dead = true;
      io?.disconnect?.();
      io = null;
      targetDoc?.removeEventListener?.('visibilitychange', onVis);
    },
  };
}
