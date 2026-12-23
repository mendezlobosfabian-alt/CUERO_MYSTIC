// Visor 3D PBR para Mystic Leather basado en 3DWEB (studio-3d, models-3d, ui-kit).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createOrbitViewer, auditScene, disposeObject } from './3dweb/studio-3d.mjs';
import { craftLeatherBag } from './3dweb/models-3d.mjs';
import { edgeGlow, dialogLightDismiss } from './3dweb/ui-kit.mjs';

const PART_COPY = {
  body: 'Cuerpo en cuero curtido vegetal con bolsillo frontal.',
  flap: 'Solapa curva moldeada con costura perimetral.',
  patch: 'Parche frontal Mystic Leather listo para grabado.',
  buckles: 'Hebillas dobles de latón macizo con rodillo.',
  handle: 'Asa superior cosida y argollas tipo D de latón.',
  hardware: 'Costura talabartera y remaches metálicos en base.',
};

const FINISH_LABELS = {
  cognac: 'Cognac',
  espresso: 'Espresso',
  olive: 'Oliva',
};

function setupSpecularAndDialogs() {
  const specEls = document.querySelectorAll('[data-specular], [data-border-glow]');
  const glow = specEls.length ? edgeGlow(specEls, { proximity: 150 }) : null;
  glow?.bind(document);

  const dismisses = [];
  document.querySelectorAll('dialog').forEach((dlg) => {
    dismisses.push(dialogLightDismiss(dlg));
  });

  return () => {
    glow?.destroy();
    dismisses.forEach((d) => d.destroy());
  };
}

function initLeatherStudio() {
  const teardownChrome = setupSpecularAndDialogs();
  const canvas = document.getElementById('visor-3d-canvas');
  const poster = document.getElementById('visor-3d-poster');
  const statusEl = document.getElementById('pieza-3d-estado');
  const spinBtn = document.getElementById('visor-3d-giro');
  const resetBtn = document.getElementById('visor-3d-reset');
  const zoomInBtn = document.getElementById('visor-3d-mas');
  const zoomOutBtn = document.getElementById('visor-3d-menos');
  const flapBtn = document.getElementById('toggle-solapa');
  const finishInputs = [...document.querySelectorAll('input[name="finish"]')];

  if (!canvas) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const setStatus = (msg) => {
    if (statusEl) statusEl.textContent = msg;
  };

  let model = null;
  let viewer = null;
  let flapOpen = false;
  let flapProgress = 0;
  let flapAnimId = 0;
  let spinEnabled = !motionQuery.matches;

  const showFallback = (reason = '') => {
    canvas.hidden = true;
    if (poster) poster.hidden = false;
    const acabados = document.querySelector('.acabados-3d');
    const barraBotones = document.querySelector('.visor-hero-botones');
    if (acabados) acabados.hidden = true;
    if (flapBtn) flapBtn.hidden = true;
    if (barraBotones) barraBotones.hidden = true;
    setStatus(
      reason === 'context-lost'
        ? 'Se pausó el visor 3D y mostramos la fotografía de respaldo.'
        : 'Vista fotográfica activa (este navegador no tiene WebGL disponible).'
    );
  };

  const hasWebGL = (() => {
    try {
      const probe = document.createElement('canvas');
      return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
    } catch {
      return false;
    }
  })();

  if (!hasWebGL) {
    showFallback('webgl-unavailable');
    return;
  }

  try {
    model = craftLeatherBag(THREE, { finish: 'cognac' });
  } catch (err) {
    console.warn('No se pudo construir el modelo 3D:', err);
    showFallback('model-error');
    return;
  }

  viewer = createOrbitViewer(THREE, canvas, model.root, {
    RoomEnvironment,
    fov: 30,
    exposure: 1.14,
    toneMapping: 'agx',
    margin: 1.0,
    autoRotate: spinEnabled,
    initialAz: 0.48,
    initialEl: 0.24,
    minZoom: 0.62,
    maxZoom: 1.75,
    onPartSelect(partId) {
      if (!partId) {
        setStatus('Arrastra para girar el maletín o toca una pieza para ver su detalle.');
        return;
      }
      setStatus(PART_COPY[partId] || 'Detalle artesanal en cuero Mystic Leather.');
    },
    onFallback({ reason }) {
      showFallback(reason);
    },
  });

  if (!viewer.ok) return;

  const audit = auditScene(model.root, { scene: viewer.studio.scene });
  if (!audit.ok) {
    console.warn('Auditoría 3DWEB:', audit.issues, audit.hints);
  }

  canvas.hidden = false;
  if (poster) poster.hidden = true;
  viewer.resize();
  viewer.render();

  const syncSpinButton = () => {
    if (!spinBtn) return;
    const active = spinEnabled && !motionQuery.matches;
    spinBtn.setAttribute('aria-pressed', active ? 'false' : 'true');
    spinBtn.textContent = active ? 'Pausar giro' : 'Reanudar giro';
  };
  syncSpinButton();

  const setFlapTarget = (open) => {
    flapOpen = open;
    if (flapBtn) {
      flapBtn.setAttribute('aria-pressed', String(open));
      flapBtn.textContent = open ? 'Cerrar solapa' : 'Abrir solapa';
    }
    if (flapAnimId) cancelAnimationFrame(flapAnimId);
    const target = open ? 0.85 : 0;
    if (motionQuery.matches) {
      flapProgress = target;
      model.setPose({ flap: flapProgress });
      viewer.render();
      return;
    }
    const tick = () => {
      flapProgress += (target - flapProgress) * 0.18;
      if (Math.abs(target - flapProgress) < 0.01) {
        flapProgress = target;
        model.setPose({ flap: flapProgress });
        viewer.render();
        flapAnimId = 0;
        return;
      }
      model.setPose({ flap: flapProgress });
      viewer.render();
      flapAnimId = requestAnimationFrame(tick);
    };
    flapAnimId = requestAnimationFrame(tick);
  };

  finishInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      const chosen = model.setFinish(input.value);
      viewer.render();
      setStatus(`Acabado ${FINISH_LABELS[chosen] || chosen} aplicado al maletín 3D.`);
    });
  });

  flapBtn?.addEventListener('click', () => {
    setFlapTarget(!flapOpen);
    setStatus(flapOpen ? 'Solapa abierta para revisar el cierre interior.' : 'Solapa cerrada con hebillas alineadas.');
  });

  spinBtn?.addEventListener('click', () => {
    spinEnabled = !spinEnabled;
    viewer.setSpin(spinEnabled);
    syncSpinButton();
  });

  zoomInBtn?.addEventListener('click', () => {
    viewer.zoomBy(0.84);
  });

  zoomOutBtn?.addEventListener('click', () => {
    viewer.zoomBy(1.18);
  });

  const resetView = () => {
    if (flapOpen) setFlapTarget(false);
    viewer.reset();
    setStatus('Vista inicial restablecida.');
  };
  resetBtn?.addEventListener('click', resetView);
  canvas.addEventListener('dblclick', resetView);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      viewer.zoomBy(e.deltaY < 0 ? 0.9 : 1.1);
    },
    { passive: false }
  );

  canvas.addEventListener('keydown', (e) => {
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
      resetView();
    }
  });

  const onMotionChange = () => {
    if (motionQuery.matches) {
      spinEnabled = false;
      viewer.setSpin(false);
    }
    syncSpinButton();
  };
  motionQuery.addEventListener('change', onMotionChange);

  const dialogs = [...document.querySelectorAll('dialog')];
  const syncDialogPause = () => {
    const anyOpen = dialogs.some((d) => d.open);
    viewer.pause(anyOpen);
  };
  const dlgObserver = new MutationObserver(syncDialogPause);
  dialogs.forEach((d) => dlgObserver.observe(d, { attributes: true, attributeFilter: ['open'] }));

  window.addEventListener(
    'pagehide',
    () => {
      if (flapAnimId) cancelAnimationFrame(flapAnimId);
      dlgObserver.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      teardownChrome();
      viewer.dispose();
      disposeObject(model.root);
      model.dispose();
    },
    { once: true }
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLeatherStudio, { once: true });
} else {
  initLeatherStudio();
}
