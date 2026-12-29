// Controlador del visor 3D por producto dentro de #producto-dialog (3DWEB).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createOrbitViewer, disposeObject } from './3dweb/studio-3d.mjs';
import { createProductModel3D, hasProductModel3D, LEATHER_TONES } from './3dweb-productos.js?v=modelos-completos-1';

const hasWebGL = (() => {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch {
    return false;
  }
})();

const canvas = document.getElementById('ficha-3d-canvas');
const ayuda = document.getElementById('ayuda-visor');
const btnGiro = document.getElementById('ficha-3d-giro');
const btnSolapa = document.getElementById('ficha-3d-solapa');
const paletaWrap = document.getElementById('paleta-colores-3d');
const paletaMuestras = document.getElementById('paleta-muestras');
const dialog = document.getElementById('producto-dialog');
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

let viewer = null;
let model = null;
let activeTone = 'original';
let spinEnabled = !motionQuery.matches;
let flapOpen = false;
let flapProgress = 0;
let flapAnim = 0;

function renderPaleta() {
  if (!paletaMuestras) return;
  paletaMuestras.replaceChildren();
  LEATHER_TONES.forEach((tone) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'paleta-muestra';
    btn.setAttribute('role', 'radio');
    btn.dataset.tone = tone.id;
    btn.setAttribute('aria-checked', String(tone.id === activeTone));
    btn.setAttribute('aria-label', `Tono ${tone.label}`);
    btn.title = tone.label;
    btn.style.setProperty('--swatch-color', tone.swatch);
    const dot = document.createElement('span');
    dot.className = 'paleta-color';
    dot.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span');
    txt.className = 'paleta-nombre';
    txt.textContent = tone.label;
    btn.append(dot, txt);
    btn.addEventListener('click', () => aplicarTono(tone.id));
    paletaMuestras.append(btn);
  });
}

function aplicarTono(toneId) {
  const tone = LEATHER_TONES.find((t) => t.id === toneId) || LEATHER_TONES[0];
  activeTone = tone.id;
  if (model?.setTone) {
    model.setTone(tone.id);
    viewer?.render();
  }
  const galeria = document.getElementById('galeria-producto');
  if (galeria) galeria.dataset.tonoFoto = activeTone;
  if (paletaMuestras) {
    paletaMuestras.querySelectorAll('[role="radio"]').forEach((el) => {
      el.setAttribute('aria-checked', String(el.dataset.tone === activeTone));
    });
  }
  const escena3D = document.getElementById('escena-ficha-3d');
  const en3D = Boolean(escena3D && !escena3D.hidden);
  setAyuda(`Tono ${tone.label} aplicado ${en3D ? 'al modelo 3D' : 'a la fotografía'}.`);
  document.dispatchEvent(new CustomEvent('tono-cuero-cambio', { detail: { tone: activeTone, label: tone.label } }));
}

paletaMuestras?.addEventListener('keydown', (e) => {
  const items = [...paletaMuestras.querySelectorAll('[role="radio"]')];
  const idx = items.findIndex((el) => el.dataset.tone === activeTone);
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault();
    const next = items[(idx + 1) % items.length];
    aplicarTono(next.dataset.tone);
    next.focus();
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault();
    const prev = items[(idx - 1 + items.length) % items.length];
    aplicarTono(prev.dataset.tone);
    prev.focus();
  }
});

renderPaleta();

function setAyuda(texto) {
  if (ayuda) ayuda.textContent = texto;
}

function syncSpinBtn() {
  if (!btnGiro) return;
  const active = spinEnabled && !motionQuery.matches;
  btnGiro.setAttribute('aria-pressed', active ? 'false' : 'true');
  btnGiro.textContent = active ? 'Pausar giro' : 'Reanudar giro';
}

function destroyCurrent() {
  if (flapAnim) {
    cancelAnimationFrame(flapAnim);
    flapAnim = 0;
  }
  if (viewer) {
    viewer.dispose();
    viewer = null;
  }
  if (model) {
    disposeObject(model.root);
    model.dispose?.();
    model = null;
  }
}

function setFlap(open) {
  if (!model?.setPose || !viewer) return;
  flapOpen = Boolean(open);
  if (btnSolapa) {
    btnSolapa.setAttribute('aria-pressed', String(flapOpen));
    btnSolapa.textContent = flapOpen ? 'Cerrar solapa' : 'Abrir solapa';
  }
  const target = flapOpen ? 0.85 : 0;
  if (flapAnim) cancelAnimationFrame(flapAnim);
  if (motionQuery.matches) {
    flapProgress = target;
    model.setPose({ flap: flapProgress });
    viewer.render();
    return;
  }
  const step = () => {
    flapProgress += (target - flapProgress) * 0.18;
    if (Math.abs(target - flapProgress) < 0.01) {
      flapProgress = target;
      model.setPose({ flap: flapProgress });
      viewer.render();
      flapAnim = 0;
      return;
    }
    model.setPose({ flap: flapProgress });
    viewer.render();
    flapAnim = requestAnimationFrame(step);
  };
  flapAnim = requestAnimationFrame(step);
}

function abrir(producto) {
  if (!hasWebGL || !canvas || !producto || !hasProductModel3D(producto.image)) return false;
  destroyCurrent();
  flapOpen = false;
  flapProgress = 0;
  activeTone = 'original';
  spinEnabled = !motionQuery.matches;

  try {
    model = createProductModel3D(THREE, producto.image, {
      onReady: () => {
        if (viewer) viewer.render();
      },
    });
  } catch (err) {
    console.warn('Error al crear modelo 3D:', err);
    return false;
  }

  if (paletaWrap) {
    paletaWrap.hidden = false;
  }
  const galeria = document.getElementById('galeria-producto');
  if (galeria) galeria.dataset.tonoFoto = activeTone;
  if (paletaMuestras) {
    paletaMuestras.querySelectorAll('[role="radio"]').forEach((el) => {
      el.setAttribute('aria-checked', String(el.dataset.tone === activeTone));
    });
  }

  viewer = createOrbitViewer(THREE, canvas, model.root, {
    RoomEnvironment,
    fov: 31,
    exposure: 0.84,
    toneMapping: 'agx',
    margin: producto.image === 'carteras' ? 0.90 : producto.image === 'banano_cruzado' ? 0.88 : 1.04,
    autoRotate: spinEnabled,
    initialAz: 0.2,
    initialEl: 0.2,
    spinSpeed: 0.1,
    minZoom: 0.62,
    maxZoom: 1.75,
    onPartSelect(partId) {
      if (!partId) {
        setAyuda('Arrastra para girar el modelo 3D o toca una pieza para ver su detalle.');
        return;
      }
      setAyuda(model?.partLabels?.[partId] || 'Detalle artesanal Mystic Leather.');
    },
    onFallback() {
      destroyCurrent();
      document.dispatchEvent(new Event('visor-3d-fallback'));
    },
  });

  if (!viewer.ok) {
    destroyCurrent();
    return false;
  }

  if (btnSolapa) {
    btnSolapa.hidden = typeof model.setPose !== 'function';
    btnSolapa.setAttribute('aria-pressed', 'false');
    btnSolapa.textContent = 'Abrir solapa';
  }
  syncSpinBtn();
  requestAnimationFrame(() => {
    viewer?.resize();
    viewer?.render();
  });
  setAyuda(`Modelo 3D de ${producto.name.trim()}. Arrastra para girar o toca una pieza.`);
  return true;
}

btnGiro?.addEventListener('click', () => {
  if (!viewer) return;
  spinEnabled = !spinEnabled;
  viewer.setSpin(spinEnabled);
  syncSpinBtn();
});

btnSolapa?.addEventListener('click', () => {
  setFlap(!flapOpen);
});

canvas?.addEventListener('dblclick', () => {
  if (flapOpen) setFlap(false);
  viewer?.reset();
});

canvas?.addEventListener(
  'wheel',
  (e) => {
    if (!viewer || (!e.ctrlKey && !e.metaKey)) return;
    e.preventDefault();
    viewer.zoomBy(e.deltaY < 0 ? 0.9 : 1.1);
  },
  { passive: false }
);

canvas?.addEventListener('keydown', (e) => {
  if (!viewer) return;
  const pose = viewer.state();
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    viewer.setPose({ az: pose.az - 0.25 });
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    viewer.setPose({ az: pose.az + 0.25 });
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    viewer.setPose({ el: pose.el + 0.14 });
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    viewer.setPose({ el: pose.el - 0.14 });
  } else if (e.key === '+' || e.key === '=') {
    e.preventDefault();
    viewer.zoomBy(0.86);
  } else if (e.key === '-') {
    e.preventDefault();
    viewer.zoomBy(1.15);
  } else if (e.key === '0') {
    e.preventDefault();
    if (flapOpen) setFlap(false);
    viewer.reset();
  }
});

dialog?.addEventListener('close', destroyCurrent);
window.addEventListener('pagehide', destroyCurrent, { once: true });

window.MysticVisor3D = {
  disponible: (producto) => hasWebGL && Boolean(producto && hasProductModel3D(producto.image)),
  abrir,
  cerrar: destroyCurrent,
  pausar: (p) => viewer?.pause(Boolean(p)),
  zoom: (delta) => viewer?.zoomBy(delta > 0 ? 0.84 : 1.18),
  restablecer: () => {
    if (flapOpen) setFlap(false);
    viewer?.reset();
  },
  aplicarTono,
  obtenerTono: () => activeTone,
  redimensionar: () => {
    viewer?.resize();
    viewer?.render();
  },
};

document.dispatchEvent(new Event('visor-3d-listo'));
