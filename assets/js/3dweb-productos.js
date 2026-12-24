// Modelos 3D PBR esculpidos para Mystic Leather (fieles a las fotografías reales).
import {
  bevelBox,
  latheProfile,
  extrudeProfile,
  tubeArc,
  instanceTransforms,
  pbrMaterial,
  contactShadow,
  auditScene,
} from './3dweb/studio-3d.mjs';

function tagPart(node, partId) {
  if (!node || !partId) return node;
  node.userData.partId = partId;
  node.traverse?.((child) => {
    if (child.isMesh && !child.userData.skipPick && !child.userData.partId) {
      child.userData.partId = partId;
    }
  });
  return node;
}

function makeTracker() {
  const extra = new Set();
  return {
    track(fn) {
      if (typeof fn === 'function') extra.add(fn);
      return fn;
    },
    dispose() {
      for (const fn of extra) fn();
      extra.clear();
    },
  };
}

function addShadow(THREE, root, tracker, w = 2.6, d = 1.6, y = 0.001, opacity = 0.78) {
  const shadow = contactShadow(THREE, w, d, y, opacity);
  tracker.track(() => shadow.dispose());
  root.add(shadow.mesh);
}

// Textura procedural con pátina/veteado de cuero real (evita colores planos)
function makeLeatherTextures(THREE, tracker, {
  base = '#6b3820',
  dark = '#36190d',
  light = '#9d5b34',
  size = 256,
  seed = 1337,
  edgeBurnish = false,
  mottleStrength = 0.42,
  repeat = 1,
  suede = false,
} = {}) {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Manchas suaves tipo crazy-horse / pull-up
  const blobs = suede ? 45 : 70;
  for (let i = 0; i < blobs; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (0.08 + rand() * 0.24) * size;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = rand() > 0.46 ? light : dark;
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = mottleStrength * (0.28 + rand() * 0.42);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Grano fino de cuero
  const grain = document.createElement('canvas');
  grain.width = grain.height = size;
  const gctx = grain.getContext('2d');
  gctx.fillStyle = '#808080';
  gctx.fillRect(0, 0, size, size);
  const gImg = gctx.getImageData(0, 0, size, size);
  const cImg = ctx.getImageData(0, 0, size, size);
  const amp = suede ? 26 : 16;
  for (let i = 0; i < size * size * 4; i += 4) {
    const n = (rand() - 0.5) * 2;
    const dv = n * amp;
    cImg.data[i] = Math.max(0, Math.min(255, cImg.data[i] + dv * 0.55));
    cImg.data[i + 1] = Math.max(0, Math.min(255, cImg.data[i + 1] + dv * 0.48));
    cImg.data[i + 2] = Math.max(0, Math.min(255, cImg.data[i + 2] + dv * 0.42));
    const gv = Math.max(0, Math.min(255, 128 + n * (suede ? 65 : 42)));
    gImg.data[i] = gImg.data[i + 1] = gImg.data[i + 2] = gv;
  }
  ctx.putImageData(cImg, 0, 0);
  gctx.putImageData(gImg, 0, 0);

  if (edgeBurnish) {
    const vig = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(18,7,3,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);
  }

  const map = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);

  const bumpMap = new THREE.CanvasTexture(grain);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeat, repeat);

  tracker.track(() => map.dispose());
  tracker.track(() => bumpMap.dispose());
  return { map, bumpMap };
}

// Helper: extrae un recorte de cuero real desde la fotografía original y genera textura + relieve (bump)
// sin costuras (mosaico espejado 2x2) para que el 3D iguale color, grano y pátina de la foto real.
function applyPhotoLeatherPatch(THREE, tracker, mat, src, crop, {
  tile = true,
  repeat = 1,
  bumpScale = 0.018,
  baseColor = null,
  onReady = null,
  toneCtrl = null,
  role = 'primary',
} = {}) {
  if (typeof Image === 'undefined' || typeof document === 'undefined' || !src) return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    try {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const sx = Math.max(0, Math.round(crop[0] * iw));
      const sy = Math.max(0, Math.round(crop[1] * ih));
      const sw = Math.max(16, Math.min(iw - sx, Math.round(crop[2] * iw)));
      const sh = Math.max(16, Math.min(ih - sy, Math.round(crop[3] * ih)));

      const size = 512;
      const c = document.createElement('canvas');
      c.width = tile ? size : sw;
      c.height = tile ? size : sh;
      const ctx = c.getContext('2d', { willReadFrequently: true });

      if (tile) {
        const half = size / 2;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half);
        ctx.save(); ctx.translate(size, 0); ctx.scale(-1, 1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half); ctx.restore();
        ctx.save(); ctx.translate(0, size); ctx.scale(1, -1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half); ctx.restore();
        ctx.save(); ctx.translate(size, size); ctx.scale(-1, -1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, half, half); ctx.restore();
      } else {
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      }

      if (tile && baseColor) {
        const pixels = ctx.getImageData(0, 0, c.width, c.height);
        const data = pixels.data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
        }
        const target = new THREE.Color(baseColor).getHex();
        const targetRgb = [(target >> 16) & 255, (target >> 8) & 255, target & 255];
        const average = [r / count, g / count, b / count];
        const scale = targetRgb.map((value, i) => value / Math.max(24, average[i]));
        for (let i = 0; i < data.length; i += 4) {
          data[i] = Math.min(255, data[i] * scale[0]);
          data[i + 1] = Math.min(255, data[i + 1] * scale[1]);
          data[i + 2] = Math.min(255, data[i + 2] * scale[2]);
        }
        ctx.putImageData(pixels, 0, 0);
      }

      // Genera mapa de relieve (bump) en escala de grises a partir de la textura real
      const bc = document.createElement('canvas');
      bc.width = c.width;
      bc.height = c.height;
      const bctx = bc.getContext('2d', { willReadFrequently: true });
      bctx.drawImage(c, 0, 0);
      const id = bctx.getImageData(0, 0, bc.width, bc.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      bctx.putImageData(id, 0, 0);

      const map = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      if (tile) map.repeat.set(repeat, repeat);

      const bumpMap = mat.bumpMap ? null : new THREE.CanvasTexture(bc);
      if (bumpMap) {
        bumpMap.wrapS = bumpMap.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        if (tile) bumpMap.repeat.set(repeat, repeat);
      }

      tracker.track(() => map.dispose());
      if (bumpMap) tracker.track(() => bumpMap.dispose());

      mat.map = map;
      if (bumpMap) {
        mat.bumpMap = bumpMap;
        mat.bumpScale = bumpScale;
      }
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;

      if (toneCtrl) {
        toneCtrl.updateOriginalMap(mat, map);
        const curTone = toneCtrl.getTone();
        if (curTone && curTone !== 'original') toneCtrl.setTone(curTone);
      }
      onReady?.();
    } catch {
      /* En file:// sin CORS se conserva la textura procedural PBR. */
    }
  };
  img.src = src;
}

// Paleta de tonos de cuero compartida para previsualizar acabados en vivo
export const LEATHER_TONES = [
  { id: 'original', label: 'Original', swatch: '#7a4222' },
  { id: 'cognac', label: 'Coñac', swatch: '#9c4e24', base: '#944a22', dark: '#4a210c', light: '#c9743c' },
  { id: 'chocolate', label: 'Chocolate', swatch: '#4a2819', base: '#4f2b1c', dark: '#211009', light: '#7a462f' },
  { id: 'gris', label: 'Gris', swatch: '#777777', base: '#777777', dark: '#4c4c4c', light: '#999999' },
  { id: 'negro', label: 'Negro', swatch: '#050505', base: '#050505', dark: '#000000', light: '#171717' },
  { id: 'burdeos', label: 'Burdeos', swatch: '#7a1f28', base: '#7f242c', dark: '#3b0c10', light: '#b3444c' },
  { id: 'camel', label: 'Camel', swatch: '#b57c4f', base: '#b57b4e', dark: '#794d2c', light: '#d8a173' },
  { id: 'oliva', label: 'Oliva', swatch: '#4b553b', base: '#4e583e', dark: '#262d1c', light: '#74825f' },
];

function makeWovenMap(THREE, tracker, { base = '#43291f', dark = '#25150f', light = '#684632', seed = 731 } = {}) {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  let state = seed;
  const rand = () => ((state = (state * 16807) % 2147483647) % 13);
  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const offset = rand() - 6;
      ctx.globalAlpha = 0.62;
      ctx.fillStyle = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? light : dark;
      ctx.fillRect(x + 2, y, 2, cell);
      ctx.fillStyle = offset > 0 ? light : dark;
      ctx.fillRect(x, y + 3, cell, 2);
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = light;
      ctx.fillRect(x + 1, y + 1, 1, cell - 2);
      ctx.globalAlpha = 1;
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 1);
  tracker.track(() => map.dispose());
  return map;
}

// Crea un controlador para alternar el tono del cuero conservando pátina y relieve
function createToneController(THREE, tracker) {
  const entries = [];
  let activeTone = 'original';

  function register(mat, role, origOpts) {
    entries.push({
      mat,
      role,
      origMap: mat.map || null,
      origColor: mat.color ? mat.color.clone() : null,
      origSheenColor: mat.sheenColor ? mat.sheenColor.clone() : null,
      origOpts,
      cache: new Map([['original', mat.map || null]]),
    });
    return mat;
  }

  function shiftHex(hex, factor = 0.78) {
    const c = new THREE.Color(hex);
    c.multiplyScalar(factor);
    return '#' + c.getHexString();
  }

  function tintSourceTexture(sourceMap, hex) {
    const source = sourceMap?.image;
    const width = source?.naturalWidth || source?.videoWidth || source?.width;
    const height = source?.naturalHeight || source?.videoHeight || source?.height;
    if (!source || !width || !height || typeof document === 'undefined') return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(source, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height);
      const color = new THREE.Color(hex);
      const srgb = color.getHex();
      const tr = (srgb >> 16) & 255;
      const tg = (srgb >> 8) & 255;
      const tb = srgb & 255;
      const data = pixels.data;
      let averageLuminance = 0;
      for (let i = 0; i < data.length; i += 4) {
        averageLuminance += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      }
      averageLuminance /= Math.max(1, data.length / 4);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const saturation = max > 0 ? (max - min) / max : 0;
        // Los tonos se mezclan únicamente sobre píxeles cálidos de cuero.
        // Conserva piezas claras, herrajes metálicos, costuras y fondos neutros.
        const satMask = Math.max(0, Math.min(1, (saturation - 0.12) / 0.2));
        const warmMask = Math.max(0, Math.min(1, (r - b - 7) / 28));
        const lightMask = Math.max(0, Math.min(1, (0.96 - luminance) / 0.14));
        const leatherMask = satMask * warmMask * lightMask;
        // Keep the photo's grain and worn highlights while shifting its base hue.
        const value = Math.max(0.45, Math.min(1.65, 1 + (luminance - averageLuminance) * 4));
        data[i] = r + (Math.min(255, tr * value) - r) * leatherMask;
        data[i + 1] = g + (Math.min(255, tg * value) - g) * leatherMask;
        data[i + 2] = b + (Math.min(255, tb * value) - b) * leatherMask;
      }
      ctx.putImageData(pixels, 0, 0);
      const map = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = sourceMap.wrapS;
      map.wrapT = sourceMap.wrapT;
      map.repeat.copy(sourceMap.repeat);
      map.offset.copy(sourceMap.offset);
      map.rotation = sourceMap.rotation || 0;
      tracker.track(() => map.dispose());
      return map;
    } catch {
      return null;
    }
  }

  function setTone(toneId = 'original') {
    const preset = LEATHER_TONES.find((t) => t.id === toneId) || LEATHER_TONES[0];
    activeTone = preset.id;
    for (const entry of entries) {
      if (preset.id === 'original') {
        entry.mat.map = entry.origMap;
        if (entry.origColor) entry.mat.color.copy(entry.origColor);
        if (entry.origSheenColor && entry.mat.sheenColor) entry.mat.sheenColor.copy(entry.origSheenColor);
        entry.mat.needsUpdate = true;
        continue;
      }
      let nextMap = entry.cache.get(preset.id);
      if (!nextMap) {
        const isSec = entry.role === 'secondary';
        const targetBase = isSec ? shiftHex(preset.base, 0.74) : preset.base;
        if (entry.origOpts.pattern === 'weave') {
          nextMap = makeWovenMap(THREE, tracker, {
            base: targetBase,
            dark: isSec ? shiftHex(preset.dark, 0.74) : preset.dark,
            light: isSec ? shiftHex(preset.light, 0.78) : preset.light,
            seed: entry.origOpts.seed ?? 7331,
          });
        } else {
          nextMap = tintSourceTexture(entry.origMap, targetBase);
        }
        if (!nextMap) {
          const { map } = makeLeatherTextures(THREE, tracker, {
            base: targetBase,
            dark: isSec ? shiftHex(preset.dark, 0.74) : preset.dark,
            light: isSec ? shiftHex(preset.light, 0.78) : preset.light,
            seed: entry.origOpts.seed ?? 1337,
            edgeBurnish: entry.origOpts.edgeBurnish ?? false,
            mottleStrength: entry.origOpts.mottleStrength ?? 0.42,
            repeat: entry.origOpts.repeat ?? 1,
            suede: entry.origOpts.suede ?? false,
          });
          nextMap = map;
        }
        entry.cache.set(preset.id, nextMap);
      }
      entry.mat.map = nextMap;
      entry.mat.color.setHex(0xffffff);
      if (entry.mat.sheenColor) {
        entry.mat.sheenColor.set(entry.role === 'secondary' ? shiftHex(preset.light, 0.8) : preset.light);
      }
      entry.mat.needsUpdate = true;
    }
    return activeTone;
  }

  function updateOriginalMap(mat, nextOrigMap) {
    const entry = entries.find((e) => e.mat === mat);
    if (!entry) return;
    entry.origMap = nextOrigMap;
    entry.cache.clear();
    entry.cache.set('original', nextOrigMap);
  }

  return { register, updateOriginalMap, setTone, getTone: () => activeTone };
}

function makeLeatherMat(THREE, tracker, opts = {}) {
  const {
    base = '#6b3820',
    dark = '#36190d',
    light = '#9d5b34',
    roughness = 0.56,
    bumpScale = 0.014,
    mottleStrength = 0.42,
    edgeBurnish = false,
    seed = 1337,
    repeat = 1,
    suede = false,
    sheen = suede ? 0.55 : 0.22,
    sheenColor = light,
    toneCtrl = null,
    role = 'primary',
  } = opts;
  const { map, bumpMap } = makeLeatherTextures(THREE, tracker, {
    base, dark, light, seed, edgeBurnish, mottleStrength, repeat, suede,
  });
  const mat = pbrMaterial(THREE, 'leather', {
    color: 0xffffff,
    map,
    bumpMap,
    bumpScale,
    roughness,
    metalness: 0.03,
    sheen,
    sheenRoughness: suede ? 0.85 : 0.58,
    sheenColor,
    texture: false,
  });
  if (toneCtrl) {
    toneCtrl.register(mat, role, { seed, edgeBurnish, mottleStrength, repeat, suede });
  }
  return mat;
}

function makeWoodMat(THREE, tracker, base = '#422518', grainCol = '#26130a', roughness = 0.62) {
  if (typeof document === 'undefined') {
    return pbrMaterial(THREE, 'wood', { color: base, roughness });
  }
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    ctx.globalAlpha = 0.14 + Math.abs(Math.sin(y * 0.11)) * 0.22;
    ctx.fillStyle = grainCol;
    ctx.fillRect(0, y, size, 1.4 + Math.sin(y * 0.07));
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  tracker.track(() => map.dispose());
  return pbrMaterial(THREE, 'wood', { color: 0xffffff, map, roughness, metalness: 0.02, texture: false });
}

// Placa grabada "TN" usada en el exhibidor de pulseras
function makeTNPlaqueMat(THREE, tracker) {
  if (typeof document === 'undefined') {
    return pbrMaterial(THREE, 'leather', { color: 0x9b5a28, roughness: 0.6 });
  }
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(80, 48, 12, 80, 48, 86);
  g.addColorStop(0, '#c27b3c');
  g.addColorStop(1, '#4b2511');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 160, 96);
  ctx.strokeStyle = '#311509';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 152, 88);
  ctx.fillStyle = '#311509';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TN', 80, 51);
  const map = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  tracker.track(() => map.dispose());
  return pbrMaterial(THREE, 'leather', { color: 0xffffff, map, roughness: 0.58, texture: false });
}

// Forma de placa frontal "colorblock diagonal + triángulo crema" del maletín ejecutivo
function makeMaletinFrontMap(THREE, tracker) {
  if (typeof document === 'undefined') return null;
  const W = 512;
  const H = 340;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Fondo base coñac cálido
  const baseGrad = ctx.createLinearGradient(W * 0.4, 0, W, H);
  baseGrad.addColorStop(0, '#6a3319');
  baseGrad.addColorStop(0.55, '#8f4722');
  baseGrad.addColorStop(1, '#4c2211');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Mitad superior izquierda: cuero café oscuro bruñido
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W * 0.77, 0);
  ctx.lineTo(W * 0.14, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  const darkGrad = ctx.createRadialGradient(W * 0.25, H * 0.45, 25, W * 0.25, H * 0.45, W * 0.55);
  darkGrad.addColorStop(0, '#66341c');
  darkGrad.addColorStop(0.65, '#482212');
  darkGrad.addColorStop(1, '#2d140a');
  ctx.fillStyle = darkGrad;
  ctx.fill();

  // Triángulo crema/marfil inferior izquierdo
  ctx.beginPath();
  ctx.moveTo(W * 0.14, H);
  ctx.lineTo(W * 0.35, H * 0.72);
  ctx.lineTo(W * 0.58, H);
  ctx.closePath();
  const creamGrad = ctx.createLinearGradient(W * 0.14, H * 0.72, W * 0.58, H);
  creamGrad.addColorStop(0, '#d8cfb8');
  creamGrad.addColorStop(0.5, '#eae2ce');
  creamGrad.addColorStop(1, '#cfc5ac');
  ctx.fillStyle = creamGrad;
  ctx.fill();

  // Costuras en las diagonales
  ctx.strokeStyle = '#251007';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W * 0.77, 0);
  ctx.lineTo(W * 0.14, H);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(W * 0.35, H * 0.72);
  ctx.lineTo(W * 0.58, H);
  ctx.stroke();

  // Viñeta de bordes bruñidos
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18,7,3,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Pequeño sello dorado discreto entre asas
  ctx.fillStyle = '#e5cf9c';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MYSTIC', W * 0.5, H * 0.24);
  ctx.font = '10px Georgia, serif';
  ctx.fillText('LEATHER', W * 0.5, H * 0.28);

  const map = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  tracker.track(() => map.dispose());
  return map;
}

// Helper: marco de hebilla metálica con agujero interior
function makeBuckleFrame(THREE, w = 0.2, h = 0.22, thick = 0.032, depth = 0.025) {
  const r = Math.min(w, h) * 0.18;
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh - r);
  s.lineTo(hw, -hh - r);
  s.absarc(hw, -hh, r, -Math.PI / 2, 0);
  s.lineTo(hw + r, hh);
  s.absarc(hw, hh, r, 0, Math.PI / 2);
  s.lineTo(-hw, hh + r);
  s.absarc(-hw, hh, r, Math.PI / 2, Math.PI);
  s.lineTo(-hw - r, -hh);
  s.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5);

  const iw = Math.max(0.01, w / 2 - thick);
  const ih = Math.max(0.01, h / 2 - thick);
  const hole = new THREE.Path();
  hole.moveTo(-iw, -ih);
  hole.lineTo(iw, -ih);
  hole.lineTo(iw, ih);
  hole.lineTo(-iw, ih);
  hole.closePath();
  s.holes.push(hole);

  return extrudeProfile(THREE, s, { depth, bevel: 0.005, segments: 2, center: true });
}

// Helper: pestaña en forma de hoja (como las de las asas del maletín ejecutivo)
function makeLeafTabGeo(THREE, w = 0.16, h = 0.26, depth = 0.035) {
  const s = new THREE.Shape();
  s.moveTo(0, -h * 0.5);
  s.quadraticCurveTo(w * 0.55, -h * 0.1, w * 0.42, h * 0.45);
  s.lineTo(-w * 0.42, h * 0.45);
  s.quadraticCurveTo(-w * 0.55, -h * 0.1, 0, -h * 0.5);
  return extrudeProfile(THREE, s, { depth, bevel: 0.012, segments: 2, center: true });
}

// =========================================================================
// 1. MALETÍN DE EJECUTIVO (maletin.jpg)
//    Cuero bruñido diagonal café oscuro / coñac + triángulo crema + cierre negro
// =========================================================================
function buildMaletin(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-maletin';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matPatina = makeLeatherMat(THREE, tracker, {
    base: '#4e2512', dark: '#210e06', light: '#824322', roughness: 0.42, edgeBurnish: true, seed: 101, toneCtrl, role: 'primary',
  });
  const matFrontMap = makeMaletinFrontMap(THREE, tracker);
  const matFront = pbrMaterial(THREE, 'leather', {
    color: 0xffffff,
    map: matFrontMap,
    roughness: 0.36,
    metalness: 0.04,
    sheen: 0.22,
    sheenColor: 0xa4623b,
    texture: false,
  });
  toneCtrl.register(matFront, 'primary', { seed: 101, edgeBurnish: true, mottleStrength: 0.35 });
  applyPhotoLeatherPatch(THREE, tracker, matFront, 'assets/img-products/maletin.jpg', [0.095, 0.355, 0.81, 0.565], {
    tile: false, bumpScale: 0.012, onReady, toneCtrl, role: 'primary',
  });
  const matTrim = makeLeatherMat(THREE, tracker, {
    base: '#431f0f', dark: '#1e0c05', light: '#6c3419', roughness: 0.40, seed: 109, toneCtrl, role: 'secondary',
  });
  const matGunmetal = pbrMaterial(THREE, 'brushedMetal', { color: 0x2f3136, roughness: 0.26, metalness: 0.9 });
  const matZipper = pbrMaterial(THREE, 'rubber', { color: 0x161618, roughness: 0.72, texture: false });

  // Cuerpo delgado y elegante (2.30 x 1.48 x 0.24)
  const cuerpo = new THREE.Group();
  const baseBody = new THREE.Mesh(bevelBox(THREE, 2.28, 1.48, 0.24, 0.068, 4), matPatina);
  baseBody.position.set(0, 0.76, 0);
  cuerpo.add(baseBody);

  // Panel frontal con el diseño diagonal + triángulo crema
  const panelShape = new THREE.Shape();
  const pw = 1.09;
  const ph = 0.69;
  const pr = 0.055;
  panelShape.moveTo(-pw + pr, -ph);
  panelShape.lineTo(pw - pr, -ph);
  panelShape.quadraticCurveTo(pw, -ph, pw, -ph + pr);
  panelShape.lineTo(pw, ph - pr);
  panelShape.quadraticCurveTo(pw, ph, pw - pr, ph);
  panelShape.lineTo(-pw + pr, ph);
  panelShape.quadraticCurveTo(-pw, ph, -pw, ph - pr);
  panelShape.lineTo(-pw, -ph + pr);
  panelShape.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);

  const panelGeo = new THREE.ShapeGeometry(panelShape, 8);
  const uv = panelGeo.attributes.uv;
  const pos = panelGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + pw) / (pw * 2), (pos.getY(i) + ph) / (ph * 2));
  }
  const frontPanel = new THREE.Mesh(panelGeo, matFront);
  frontPanel.position.set(0, 0.76, 0.123);
  cuerpo.add(frontPanel);

  // Vivo / piping fino perimetral pegado al borde del maletín
  const pipingPts = [];
  const pCols = 1.11;
  const pBot = 0.04;
  const pTop = 1.48;
  const pSteps = 8;
  for (let i = 0; i <= pSteps; i++) pipingPts.push([-pCols + (i / pSteps) * pCols * 2, pBot, 0.118]);
  for (let i = 1; i <= pSteps; i++) pipingPts.push([pCols, pBot + (i / pSteps) * (pTop - pBot), 0.118]);
  for (let i = 1; i <= pSteps; i++) pipingPts.push([pCols - (i / pSteps) * pCols * 2, pTop, 0.118]);
  for (let i = 1; i < pSteps; i++) pipingPts.push([-pCols, pTop - (i / pSteps) * (pTop - pBot), 0.118]);
  cuerpo.add(new THREE.Mesh(tubeArc(THREE, pipingPts, { radius: 0.016, tubular: 72, radial: 8, closed: true }), matTrim));
  tagPart(cuerpo, 'compartimientos');
  root.add(cuerpo);

  // Cierre horizontal negro en el lado derecho + tirador de cuero en forma de gota
  const cierres = new THREE.Group();
  const riel = new THREE.Mesh(bevelBox(THREE, 0.86, 0.048, 0.025, 0.01, 2), matZipper);
  riel.position.set(0.49, 0.83, 0.13);
  const deslizador = new THREE.Mesh(bevelBox(THREE, 0.055, 0.04, 0.032, 0.008, 2), matGunmetal);
  deslizador.position.set(0.11, 0.83, 0.145);
  const tirador = new THREE.Mesh(makeLeafTabGeo(THREE, 0.085, 0.17, 0.022), matTrim);
  tirador.position.set(0.11, 0.71, 0.145);
  cierres.add(riel, deslizador, tirador);
  tagPart(cierres, 'cierres');
  root.add(cierres);

  // Asas enrolladas + herrajes rectangulares + pestañas de hoja
  const asas = new THREE.Group();
  for (const z of [-0.075, 0.075]) {
    const arco = new THREE.Mesh(
      tubeArc(THREE, [
        [-0.36, 1.44, z], [-0.33, 1.76, z], [0, 1.98, z], [0.33, 1.76, z], [0.36, 1.44, z],
      ], { radius: 0.044, tubular: 36, radial: 12 }),
      matTrim
    );
    asas.add(arco);
  }
  const hojaGeo = makeLeafTabGeo(THREE, 0.15, 0.25, 0.028);
  const aroGeo = makeBuckleFrame(THREE, 0.13, 0.11, 0.022, 0.022);
  for (const sx of [-0.36, 0.36]) {
    for (const sz of [-1, 1]) {
      const hoja = new THREE.Mesh(hojaGeo, matTrim);
      hoja.position.set(sx, 1.24, sz * 0.125);
      const aro = new THREE.Mesh(aroGeo, matGunmetal);
      aro.position.set(sx, 1.39, sz * 0.115);
      asas.add(hoja, aro);
    }
  }
  tagPart(asas, 'asas');
  root.add(asas);

  addShadow(THREE, root, tracker, 2.8, 1.1);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      compartimientos: 'Cuero bruñido diagonal café oscuro y coñac con detalle crema',
      cierres: 'Cierre frontal negro con tirador de cuero en forma de gota',
      asas: 'Asas dobles enrolladas con pestañas en hoja y argollas gunmetal',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 2. COLECCIÓN DE PULSERAS (pulseras.jpg)
//    Exhibidor T de madera de 4 niveles con placas "TN" + brazaletes con tachas
// =========================================================================
function buildPulseras(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-pulseras';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matMadera = makeWoodMat(THREE, tracker, '#482819', '#231108', 0.58);
  const matTN = makeTNPlaqueMat(THREE, tracker);
  const matNegro = makeLeatherMat(THREE, tracker, {
    base: '#1f1d1d', dark: '#0d0c0c', light: '#353130', roughness: 0.48, seed: 201, toneCtrl, role: 'secondary',
  });
  const matCognac = makeLeatherMat(THREE, tracker, {
    base: '#9f4e1c', dark: '#4a210a', light: '#ca7233', roughness: 0.50, seed: 202, toneCtrl, role: 'primary',
  });
  const matCafe = makeLeatherMat(THREE, tracker, {
    base: '#4e2715', dark: '#241108', light: '#7d4425', roughness: 0.52, seed: 203, toneCtrl, role: 'primary',
  });
  const matCromo = pbrMaterial(THREE, 'brushedMetal', { color: 0xd0d4d9, roughness: 0.2, metalness: 0.94 });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xc29342, roughness: 0.26, metalness: 0.9 });

  // Exhibidor en T de madera con 4 barras horizontales (poste más delgado para mostrar placas TN)
  const soporte = new THREE.Group();
  const base = new THREE.Mesh(bevelBox(THREE, 1.56, 0.08, 0.72, 0.015, 2), matMadera);
  base.position.set(0, 0.04, 0);
  const poste = new THREE.Mesh(bevelBox(THREE, 0.12, 2.04, 0.16, 0.012, 2), matMadera);
  poste.position.set(0, 1.04, -0.02);
  soporte.add(base, poste);

  const nivelesY = [0.54, 0.98, 1.42, 1.86];
  const plaqueGeo = bevelBox(THREE, 0.28, 0.19, 0.036, 0.01, 2);
  const plaqueFaceGeo = new THREE.PlaneGeometry(0.25, 0.16);
  const barGeo = bevelBox(THREE, 2.28, 0.19, 0.20, 0.015, 2);
  const matPlacaBase = pbrMaterial(THREE, 'leather', { color: 0x5d2e15, roughness: 0.58, texture: false });
  for (const y of nivelesY) {
    const barra = new THREE.Mesh(barGeo, matMadera);
    barra.position.set(0, y, 0.02);
    const placa = new THREE.Mesh(plaqueGeo, matPlacaBase);
    placa.position.set(0, y, 0.135);
    const cara = new THREE.Mesh(plaqueFaceGeo, matTN);
    cara.position.set(0, y, 0.156);
    soporte.add(barra, placa, cara);
  }
  tagPart(soporte, 'soporte');
  root.add(soporte);

  // Brazaletes anchos de cuero envueltos en cada barra
  const cuffGeo = latheProfile(THREE, [
    [0.128, -0.095], [0.155, -0.092], [0.158, 0.092], [0.128, 0.095], [0.128, -0.095],
  ], { segments: 24 });
  cuffGeo.rotateZ(Math.PI / 2);

  const grupoCuero = new THREE.Group();
  const xs = [-0.90, -0.60, -0.32, 0.32, 0.60, 0.90];
  const tachaCromo = [];
  const tachaLaton = [];
  const tachaGeo = latheProfile(THREE, [[0.001, 0.026], [0.02, 0.018], [0.024, 0], [0.001, 0]], { segments: 12 });

  nivelesY.forEach((y, rowIdx) => {
    xs.forEach((x, colIdx) => {
      const idx = rowIdx * 6 + colIdx;
      const mat = idx % 3 === 0 ? matNegro : (idx % 3 === 1 ? matCognac : matCafe);
      const cuff = new THREE.Mesh(cuffGeo, mat);
      cuff.position.set(x, y, 0.02);
      cuff.scale.set(0.95 + (idx % 2) * 0.14, 1.0, 0.92);
      grupoCuero.add(cuff);

      // Tachas frontales en filas de estilo rock/artesanal
      const arr = mat === matNegro ? tachaCromo : tachaLaton;
      const rows = (idx % 2 === 0) ? [-0.04, 0.04] : [0];
      for (const dy of rows) {
        arr.push([x - 0.055, y + dy, 0.165, Math.PI / 2, 0, 0]);
        arr.push([x + 0.055, y + dy, 0.165, Math.PI / 2, 0, 0]);
      }
    });
  });

  // Aro cromado protagonista en pulsera negra fila 3 derecha
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 10, 22), matCromo);
  aro.position.set(0.60, 1.42, 0.17);
  grupoCuero.add(aro);

  tagPart(grupoCuero, 'cuero');
  root.add(grupoCuero);
  root.add(instanceTransforms(THREE, tachaGeo, matCromo, tachaCromo, { partId: 'piedras' }));
  root.add(instanceTransforms(THREE, tachaGeo, matLaton, tachaLaton, { partId: 'broches' }));

  addShadow(THREE, root, tracker, 2.2, 1.2);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      soporte: 'Exhibidor de madera oscura de 4 niveles con placas TN',
      cuero: '24 brazaletes y pulseras en cuero negro, coñac y café',
      piedras: 'Tachas, conchos y argolla central en acabado cromado',
      broches: 'Remaches, tachas y hebillas en latón envejecido',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 3. CHALECO TÁCTICO DE CUERO (ajustador.jpg)
//    Arnés pectoral vertical con 2 tirantes, 2 bolsillos + correa central doble hebilla
// =========================================================================
function buildAjustador(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-ajustador';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matCuero = makeLeatherMat(THREE, tracker, {
    base: '#6e3218', dark: '#311207', light: '#a6522a', roughness: 0.54, bumpScale: 0.022, mottleStrength: 0.46, seed: 301, toneCtrl, role: 'primary',
  });
  const matCorrea = makeLeatherMat(THREE, tracker, {
    base: '#542410', dark: '#240e05', light: '#813d1e', roughness: 0.48, bumpScale: 0.018, mottleStrength: 0.38, seed: 302, toneCtrl, role: 'secondary',
  });
  const matGunmetal = pbrMaterial(THREE, 'brushedMetal', { color: 0x3b3d3e, roughness: 0.30, metalness: 0.9 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xdcc5a4, roughness: 0.85, texture: false });

  // Silueta anatómica del chaleco pectoral
  const torso = new THREE.Shape();
  torso.moveTo(-0.46, 0.72);
  torso.lineTo(0.46, 0.72);
  torso.quadraticCurveTo(0.44, 0.25, 0.62, -0.05);
  torso.quadraticCurveTo(0.68, -0.45, 0.44, -0.68);
  torso.quadraticCurveTo(0, -0.78, -0.44, -0.68);
  torso.quadraticCurveTo(-0.68, -0.45, -0.62, -0.05);
  torso.quadraticCurveTo(-0.44, 0.25, -0.46, 0.72);

  const arnes = new THREE.Group();
  const pecho = new THREE.Mesh(
    extrudeProfile(THREE, torso, { depth: 0.09, bevel: 0.025, segments: 3, center: true }),
    matCuero
  );
  pecho.position.set(0, 0.80, 0.08);
  arnes.add(pecho);

  // Solapa superior en V con sello redondo
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.44, 0.30);
  vShape.lineTo(0.44, 0.30);
  vShape.quadraticCurveTo(0.28, -0.08, 0, -0.24);
  vShape.quadraticCurveTo(-0.28, -0.08, -0.44, 0.30);
  const solapaV = new THREE.Mesh(
    extrudeProfile(THREE, vShape, { depth: 0.04, bevel: 0.015, segments: 2, center: true }),
    matCorrea
  );
  solapaV.position.set(0, 1.24, 0.145);
  const sello = new THREE.Mesh(
    latheProfile(THREE, [[0.001, 0], [0.09, 0], [0.088, 0.024], [0.001, 0.028]], { segments: 20 }),
    matCuero
  );
  sello.rotation.x = Math.PI / 2;
  sello.position.set(0, 1.32, 0.17);
  arnes.add(solapaV, sello);

  // Dos tirantes anchos arqueados hacia atrás
  for (const sx of [-0.34, 0.34]) {
    const tirante = new THREE.Mesh(
      tubeArc(THREE, [
        [sx, 1.40, 0.14], [sx * 1.08, 1.98, -0.10], [sx * 1.02, 1.56, -0.58], [sx * 0.85, 0.72, -0.52],
      ], { radius: 0.072, tubular: 32, radial: 12 }),
      matCuero
    );
    tirante.scale.set(1.25, 1, 0.42);
    arnes.add(tirante);
  }
  tagPart(arnes, 'arnés');
  root.add(arnes);

  // Dos bolsillos verticales con solapa larga redondeada y hebillas
  const bolsillos = new THREE.Group();
  const hebGeo = makeBuckleFrame(THREE, 0.21, 0.17, 0.032, 0.028);
  const medallaGeo = latheProfile(THREE, [[0.001, 0], [0.055, 0], [0.052, 0.026], [0.001, 0.028]], { segments: 18 });

  for (const sx of [-0.32, 0.32]) {
    const bolsa = new THREE.Mesh(bevelBox(THREE, 0.32, 0.56, 0.18, 0.05, 3), matCuero);
    bolsa.position.set(sx, 0.48, 0.20);
    const solapa = new THREE.Mesh(bevelBox(THREE, 0.26, 0.48, 0.04, 0.016, 2), matCorrea);
    solapa.position.set(sx, 0.56, 0.30);
    const lengua = new THREE.Mesh(bevelBox(THREE, 0.16, 0.30, 0.03, 0.012, 2), matCuero);
    lengua.position.set(sx, 0.24, 0.28);
    const med = new THREE.Mesh(medallaGeo, matGunmetal);
    med.rotation.x = Math.PI / 2;
    med.position.set(sx, 0.48, 0.325);
    const heb = new THREE.Mesh(hebGeo, matGunmetal);
    heb.position.set(sx, 0.32, 0.305);
    bolsillos.add(bolsa, solapa, lengua, med, heb);
  }
  tagPart(bolsillos, 'bolsillos');
  root.add(bolsillos);

  // Correa central vertical con DOBLE hebilla oscura
  const central = new THREE.Group();
  const cCorrea = new THREE.Mesh(bevelBox(THREE, 0.17, 1.02, 0.045, 0.014, 2), matCorrea);
  cCorrea.position.set(0, 0.52, 0.19);
  const hTop = new THREE.Mesh(hebGeo, matGunmetal);
  hTop.position.set(0, 0.78, 0.225);
  const hBot = new THREE.Mesh(hebGeo, matGunmetal);
  hBot.position.set(0, 0.30, 0.225);
  central.add(cCorrea, hTop, hBot);

  // Herrajes en hombros + medallones superiores
  for (const sx of [-0.34, 0.34]) {
    const hHombro = new THREE.Mesh(hebGeo, matGunmetal);
    hHombro.position.set(sx * 1.15, 1.62, 0.10);
    hHombro.rotation.x = -0.35;
    const medHombro = new THREE.Mesh(medallaGeo, matGunmetal);
    medHombro.rotation.x = Math.PI / 2 - 0.15;
    medHombro.position.set(sx * 1.15, 1.44, 0.17);
    central.add(hHombro, medHombro);
  }
  // Correas laterales de cintura con anillas D
  for (const sx of [-1, 1]) {
    const lat = new THREE.Mesh(
      tubeArc(THREE, [[sx * 0.56, 0.56, 0.08], [sx * 0.76, 0.58, -0.22], [sx * 0.45, 0.60, -0.52]], {
        radius: 0.045, tubular: 20, radial: 10,
      }),
      matCorrea
    );
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 10, 20), matGunmetal);
    aro.rotation.y = Math.PI / 2;
    aro.position.set(sx * 0.68, 0.57, -0.02);
    central.add(lat, aro);
  }
  tagPart(central, 'hebillas');
  root.add(central);

  // Costuras crema perimetrales
  const puntadaGeo = bevelBox(THREE, 0.025, 0.01, 0.01, 0.002, 1);
  const pts = [];
  for (let i = 0; i < 12; i++) {
    const t = -0.44 + (i / 11) * 0.88;
    pts.push([t, 0.14, 0.155], [t, 1.48, 0.15]);
  }
  root.add(instanceTransforms(THREE, puntadaGeo, matCostura, pts, { partId: 'arnés' }));

  addShadow(THREE, root, tracker, 2.0, 1.3);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      arnés: 'Arnés ergonómico en cuero graneado caoba con tirantes curvos',
      bolsillos: 'Dos bolsillos verticales con solapa larga y medallones grabados',
      hebillas: 'Correa central con doble hebilla y anillas laterales gunmetal',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 4. MALETÍN CHOCOLATE (bolso.jpg)
//    Cuero chocolate moteado, fuelle acordeón, broche push-lock central + 2 hebillas + correa
// =========================================================================
function buildBolsoChocolate(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-bolso';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matChoco = makeLeatherMat(THREE, tracker, {
    base: '#4a281c', dark: '#1f0e08', light: '#78432d', roughness: 0.50, mottleStrength: 0.54, seed: 401, toneCtrl, role: 'primary',
  });
  const matOscuro = makeLeatherMat(THREE, tracker, {
    base: '#361b12', dark: '#170a06', light: '#5c3222', roughness: 0.52, mottleStrength: 0.42, seed: 402, toneCtrl, role: 'secondary',
  });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xb69c57, roughness: 0.28, metalness: 0.88 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xd9c7ad, roughness: 0.85, texture: false });

  // Dos compartimientos con fuelle acordeón lateral
  const body = new THREE.Group();
  const b1 = new THREE.Mesh(bevelBox(THREE, 2.18, 1.44, 0.24, 0.055, 3), matChoco);
  b1.position.set(0, 0.75, -0.17);
  const b2 = new THREE.Mesh(bevelBox(THREE, 2.18, 1.44, 0.24, 0.055, 3), matChoco);
  b2.position.set(0, 0.75, 0.17);
  const fuelle = new THREE.Mesh(bevelBox(THREE, 2.08, 1.36, 0.14, 0.02, 2), matOscuro);
  fuelle.position.set(0, 0.75, 0);
  body.add(b1, b2, fuelle);

  // Correas inferiores bajo la solapa
  for (const sx of [-0.68, 0.68]) {
    const correaInf = new THREE.Mesh(bevelBox(THREE, 0.14, 0.44, 0.032, 0.01, 2), matOscuro);
    correaInf.position.set(sx, 0.34, 0.30);
    body.add(correaInf);
  }
  tagPart(body, 'body');
  root.add(body);

  // Solapa frontal articulada (completa, ancha, ligeramente curva)
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 1.48, -0.26);
  const flapShape = new THREE.Shape();
  flapShape.moveTo(0, 0);
  flapShape.quadraticCurveTo(0.32, 0.09, 0.56, 0.02);
  flapShape.quadraticCurveTo(0.62, 0, 0.62, -0.09);
  flapShape.lineTo(0.62, -0.96);
  flapShape.quadraticCurveTo(0.62, -1.01, 0.57, -1.01);
  flapShape.lineTo(0.57, -0.08);
  flapShape.quadraticCurveTo(0.32, 0.03, 0, -0.05);
  flapShape.closePath();

  const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
    depth: 2.16, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.018, bevelThickness: 0.018,
  });
  flapGeo.translate(0, 0, -1.08);
  flapGeo.rotateY(-Math.PI / 2);
  flapGeo.computeVertexNormals?.();
  flapPivot.add(new THREE.Mesh(flapGeo, matChoco));

  // Lengüeta redondeada central superior del broche push-lock
  const lengueta = new THREE.Mesh(makeLeafTabGeo(THREE, 0.22, 0.24, 0.032), matOscuro);
  lengueta.rotation.x = Math.PI;
  lengueta.position.set(0, -0.90, 0.635);
  flapPivot.add(lengueta);
  tagPart(flapPivot, 'flap');
  root.add(flapPivot);

  // Broche central push-lock de latón envejecido + 2 hebillas laterales
  const buckles = new THREE.Group();
  const lockBase = new THREE.Mesh(bevelBox(THREE, 0.26, 0.20, 0.055, 0.02, 2), matLaton);
  lockBase.position.set(0, 0.50, 0.34);
  const lockCap = new THREE.Mesh(bevelBox(THREE, 0.24, 0.075, 0.065, 0.015, 2), matLaton);
  lockCap.position.set(0, 0.58, 0.355);
  const knobGeo = latheProfile(THREE, [[0.001, 0], [0.024, 0], [0.022, 0.032], [0.001, 0.034]], { segments: 12 });
  const knobs = instanceTransforms(THREE, knobGeo, matLaton, [
    [-0.06, 0.48, 0.365, Math.PI / 2, 0, 0],
    [0.06, 0.48, 0.365, Math.PI / 2, 0, 0],
  ]);
  buckles.add(lockBase, lockCap, knobs);

  const hebGeo = makeBuckleFrame(THREE, 0.19, 0.21, 0.03, 0.025);
  for (const sx of [-0.68, 0.68]) {
    const h = new THREE.Mesh(hebGeo, matLaton);
    h.position.set(sx, 0.39, 0.325);
    buckles.add(h);
  }
  tagPart(buckles, 'buckles');
  root.add(buckles);

  // Asa superior plana con soportes metálicos de puente
  const handle = new THREE.Group();
  const asa = new THREE.Mesh(
    tubeArc(THREE, [[-0.36, 1.56, 0], [-0.26, 1.72, 0], [0.26, 1.72, 0], [0.36, 1.56, 0]], {
      radius: 0.036, tubular: 24, radial: 10,
    }),
    matOscuro
  );
  handle.add(asa);
  for (const sx of [-0.36, 0.36]) {
    const puente = new THREE.Mesh(makeBuckleFrame(THREE, 0.11, 0.18, 0.02, 0.024), matLaton);
    puente.rotation.y = Math.PI / 2;
    puente.position.set(sx, 1.56, 0);
    handle.add(puente);
  }
  tagPart(handle, 'handle');
  root.add(handle);

  // Correa larga bandolera con hombrera acolchada
  const strap = new THREE.Group();
  const correa = new THREE.Mesh(
    tubeArc(THREE, [
      [-1.12, 1.48, 0], [-1.22, 0.85, 0.22], [-0.92, 0.12, 0.56], [0, -0.02, 0.62],
      [0.92, 0.12, 0.52], [1.22, 0.85, 0.18], [1.12, 1.48, 0],
    ], { radius: 0.042, tubular: 44, radial: 10 }),
    matOscuro
  );
  const pad = new THREE.Mesh(bevelBox(THREE, 0.58, 0.045, 0.18, 0.02, 2), matChoco);
  pad.position.set(0.22, 0.03, 0.60);
  pad.rotation.y = 0.06;
  strap.add(correa, pad);
  const mosqGeo = new THREE.TorusGeometry(0.065, 0.015, 10, 20);
  strap.add(instanceTransforms(THREE, mosqGeo, matLaton, [
    [-1.08, 1.48, 0, 0, Math.PI / 2, 0],
    [1.08, 1.48, 0, 0, Math.PI / 2, 0],
  ]));
  tagPart(strap, 'hardware');
  root.add(strap);

  // Costuras crema en solapa
  const puntadaGeo = bevelBox(THREE, 0.032, 0.01, 0.01, 0.002, 1);
  const pts = [];
  for (let i = 0; i < 24; i++) pts.push([-1.0 + i * (2.0 / 23), -0.96, 0.628]);
  flapPivot.add(instanceTransforms(THREE, puntadaGeo, matCostura, pts, { partId: 'flap' }));

  addShadow(THREE, root, tracker, 3.0, 1.8);
  let flapVal = 0;
  return {
    root,
    setTone: toneCtrl.setTone,
    setPose(pose = {}) {
      if (typeof pose.flap === 'number') {
        flapVal = Math.max(0, Math.min(1, pose.flap));
        flapPivot.rotation.x = -flapVal * 1.15;
      }
      return { flap: flapVal };
    },
    partLabels: {
      body: 'Cuero chocolate moteado con doble compartimiento y fuelle acordeón',
      flap: 'Solapa frontal amplia con costura crema',
      buckles: 'Broche central push-lock y dos hebillas laterales en latón envejecido',
      handle: 'Asa plana con puentes metálicos',
      hardware: 'Correa bandolera ajustable con hombrera y mosquetones',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 5. BANANO (banano.jpg)
//    Cuero crazy-horse cognac moteado, forma media luna, cierre curvo, etiqueta escudo y remaches
// =========================================================================
function buildBanano(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-banano';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matCrazy = makeLeatherMat(THREE, tracker, {
    base: '#6f3318', dark: '#2b1106', light: '#b0592b', roughness: 0.54, mottleStrength: 0.64, seed: 501, toneCtrl, role: 'primary',
  });
  const matCorrea = makeLeatherMat(THREE, tracker, {
    base: '#512512', dark: '#240f07', light: '#7c3f22', roughness: 0.52, mottleStrength: 0.42, seed: 502, toneCtrl, role: 'secondary',
  });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xc29e54, roughness: 0.25, metalness: 0.9 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xdcc4a2, roughness: 0.85, texture: false });

  // Silueta media luna suave y abultada (borde superior redondeado fiel a banano.jpg)
  const shape = new THREE.Shape();
  shape.moveTo(-1.05, 0.20);
  shape.quadraticCurveTo(0, 0.56, 1.05, 0.20);
  shape.quadraticCurveTo(0.84, -0.36, 0, -0.46);
  shape.quadraticCurveTo(-0.84, -0.36, -1.05, 0.20);

  const cuerpo = new THREE.Mesh(
    extrudeProfile(THREE, shape, { depth: 0.46, bevel: 0.085, segments: 4, center: true }),
    matCrazy
  );
  cuerpo.position.set(0, 0.54, 0.06);
  tagPart(cuerpo, 'compartimientos');
  root.add(cuerpo);

  // Pestaña superior con relieve del cierre frontal curvo + tirador largo de cuero
  const cierres = new THREE.Group();
  const visera = new THREE.Mesh(
    tubeArc(THREE, [[-0.86, 0.72, 0.31], [-0.42, 0.82, 0.35], [0.42, 0.82, 0.35], [0.86, 0.72, 0.31]], {
      radius: 0.058, tubular: 30, radial: 10,
    }),
    matCrazy
  );
  const riel = new THREE.Mesh(
    tubeArc(THREE, [[-0.78, 0.66, 0.345], [0, 0.76, 0.388], [0.78, 0.66, 0.345]], {
      radius: 0.022, tubular: 26, radial: 8,
    }),
    matLaton
  );
  const tirador = new THREE.Mesh(bevelBox(THREE, 0.11, 0.28, 0.036, 0.014, 2), matCrazy);
  tirador.position.set(-0.56, 0.56, 0.39);
  tirador.rotation.z = -0.14;
  cierres.add(visera, riel, tirador);

  // Pequeña etiqueta escudo de cuero al costado derecho
  const escudo = new THREE.Shape();
  escudo.moveTo(-0.11, 0.10);
  escudo.lineTo(0.11, 0.10);
  escudo.lineTo(0.11, -0.02);
  escudo.lineTo(0, -0.12);
  escudo.lineTo(-0.11, -0.02);
  escudo.closePath();
  const tag = new THREE.Mesh(extrudeProfile(THREE, escudo, { depth: 0.032, bevel: 0.008, segments: 2, center: true }), matCorrea);
  tag.position.set(0.46, 0.58, 0.395);
  cierres.add(tag);
  tagPart(cierres, 'cierres');
  root.add(cierres);

  // Costura crema curva bajo el cierre
  const puntadaGeo = bevelBox(THREE, 0.03, 0.014, 0.014, 0.003, 1);
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const t = -0.78 + (i / 23) * 1.56;
    const y = 0.68 - t * t * 0.14;
    pts.push([t, y, 0.382]);
  }
  root.add(instanceTransforms(THREE, puntadaGeo, matCostura, pts, { partId: 'compartimientos' }));

  // Correa ancha de cuero curvada hacia atrás + remaches latón en puntas
  const correa = new THREE.Mesh(
    tubeArc(THREE, [
      [-1.08, 0.72, 0.02], [-1.18, 0.68, -0.34], [-0.55, 0.68, -0.78],
      [0.55, 0.68, -0.78], [1.18, 0.68, -0.34], [1.08, 0.72, 0.02],
    ], { radius: 0.056, tubular: 36, radial: 10 }),
    matCorrea
  );
  const remGeo = latheProfile(THREE, [[0.001, 0.025], [0.036, 0.02], [0.038, 0], [0.001, 0]], { segments: 14 });
  const correaGroup = new THREE.Group();
  correaGroup.add(correa, instanceTransforms(THREE, remGeo, matLaton, [
    [-1.02, 0.72, 0.16, Math.PI / 2, 0, 0],
    [1.02, 0.72, 0.16, Math.PI / 2, 0, 0],
  ]));
  tagPart(correaGroup, 'correa');
  root.add(correaGroup);

  addShadow(THREE, root, tracker, 2.7, 1.8);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      compartimientos: 'Cuero crazy-horse cognac moteado en forma media luna',
      cierres: 'Visera curva con cierre superior, tirador largo y etiqueta escudo',
      correa: 'Correa ancha en cuero con remaches de latón en los extremos',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 6. CARTERA (cartera.jpg)
//    Bolso vertical rojo/terracota, fuelle gris azulado, trenzado azul oscuro, solapa U + hebilla latón
// =========================================================================
function buildCartera(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-cartera';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matRojo = makeLeatherMat(THREE, tracker, {
    base: '#70251d', dark: '#35100b', light: '#a64032', roughness: 0.50, mottleStrength: 0.38, seed: 601, toneCtrl, role: 'primary',
  });
  const matFuelle = makeLeatherMat(THREE, tracker, {
    base: '#566b77', dark: '#314048', light: '#768f9c', roughness: 0.80, suede: true, seed: 602, toneCtrl, role: 'secondary',
  });
  const matLace = pbrMaterial(THREE, 'rubber', { color: 0x162b36, roughness: 0.65, texture: false });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xcfaa5d, roughness: 0.24, metalness: 0.92 });
  const matCorrea = makeLeatherMat(THREE, tracker, {
    base: '#512316', dark: '#291009', light: '#753927', roughness: 0.52, seed: 603, toneCtrl, role: 'secondary',
  });

  // Panel trasero + lengüeta triangular superior con 2 remaches
  const cuerpo = new THREE.Group();
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.70, -0.78);
  bodyShape.quadraticCurveTo(0, -0.94, 0.70, -0.78);
  bodyShape.lineTo(0.55, 0.50);
  bodyShape.quadraticCurveTo(0.55, 0.70, 0.38, 0.72);
  bodyShape.lineTo(-0.38, 0.72);
  bodyShape.quadraticCurveTo(-0.55, 0.70, -0.55, 0.50);
  bodyShape.closePath();

  const backMesh = new THREE.Mesh(
    extrudeProfile(THREE, bodyShape, { depth: 0.08, bevel: 0.018, segments: 2, center: true }),
    matRojo
  );
  backMesh.position.set(0, 0.86, -0.26);
  const frontMesh = new THREE.Mesh(
    extrudeProfile(THREE, bodyShape, { depth: 0.08, bevel: 0.018, segments: 2, center: true }),
    matRojo
  );
  frontMesh.position.set(0, 0.86, 0.26);

  // Fuelle lateral gris azulado visible a ambos lados
  const fuelle = new THREE.Mesh(
    extrudeProfile(THREE, bodyShape, { depth: 0.44, bevel: 0.012, segments: 2, center: true }),
    matFuelle
  );
  fuelle.position.set(0, 0.86, 0);
  fuelle.scale.set(0.95, 0.98, 1);

  // Remate trasero redondeado que asoma sobre la solapa frontal.
  const tabShape = new THREE.Shape();
  tabShape.moveTo(-0.42, 0);
  tabShape.lineTo(0.42, 0);
  tabShape.quadraticCurveTo(0.44, 0.32, 0.22, 0.40);
  tabShape.quadraticCurveTo(0, 0.48, -0.22, 0.40);
  tabShape.quadraticCurveTo(-0.44, 0.32, -0.42, 0);
  const topTab = new THREE.Mesh(
    extrudeProfile(THREE, tabShape, { depth: 0.07, bevel: 0.016, segments: 2, center: true }),
    matRojo
  );
  topTab.position.set(0, 1.72, -0.26);
  cuerpo.add(backMesh, fuelle, frontMesh, topTab);
  tagPart(cuerpo, 'cuerpo');
  root.add(cuerpo);

  // Solapa frontal en U profunda
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.56, 0.38);
  flapShape.lineTo(0.56, 0.38);
  flapShape.lineTo(0.56, -0.02);
  flapShape.quadraticCurveTo(0, -0.68, -0.56, -0.02);
  flapShape.closePath();

  const solapa = new THREE.Mesh(
    extrudeProfile(THREE, flapShape, { depth: 0.075, bevel: 0.02, segments: 3, center: true }),
    matRojo
  );
  solapa.position.set(0, 1.18, 0.32);
  tagPart(solapa, 'solapa');
  root.add(solapa);

  // Trenzado/lacing azul oscuro alrededor de la solapa y los bordes laterales
  const laceGeo = bevelBox(THREE, 0.032, 0.016, 0.028, 0.005, 1);
  const laces = [];
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    const x = -0.56 + t * 1.12;
    const y = 1.16 - Math.sin(t * Math.PI) * 0.36;
    laces.push([x, y, 0.365, 0, 0, (t - 0.5) * 0.9]);
  }
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const y = 0.14 + t * 1.38;
    const x = 0.72 - t * 0.16;
    laces.push([-x, y, 0.30, 0, 0, 0.25], [x, y, 0.30, 0, 0, -0.25]);
  }
  root.add(instanceTransforms(THREE, laceGeo, matLace, laces, { partId: 'solapa' }));

  // Correa vertical frontal + hebilla rectangular de latón + remaches
  const broche = new THREE.Group();
  const strapFront = new THREE.Mesh(bevelBox(THREE, 0.15, 0.80, 0.035, 0.012, 2), matRojo);
  strapFront.position.set(0, 0.74, 0.37);
  const hebilla = new THREE.Mesh(makeBuckleFrame(THREE, 0.20, 0.22, 0.032, 0.028), matLaton);
  hebilla.position.set(0, 0.80, 0.39);
  const remGeo = latheProfile(THREE, [[0.001, 0.022], [0.028, 0.016], [0.03, 0], [0.001, 0]], { segments: 12 });
  broche.add(strapFront, hebilla, instanceTransforms(THREE, remGeo, matLaton, [
    [0, 1.05, 0.39, Math.PI / 2, 0, 0],
    [0, 1.78, -0.21, Math.PI / 2, 0, 0],
    [0, 1.66, -0.21, Math.PI / 2, 0, 0],
    [-0.22, 1.82, -0.21, Math.PI / 2, 0, 0],
    [0.22, 1.82, -0.21, Math.PI / 2, 0, 0],
  ]));
  tagPart(broche, 'broche');
  root.add(broche);

  // Correa delgada lateral/trasera conectada al cuerpo trasero
  const asa = new THREE.Mesh(
    tubeArc(THREE, [[-0.36, 1.56, -0.26], [-0.52, 2.02, -0.32], [0.52, 2.02, -0.32], [0.36, 1.56, -0.26]], {
      radius: 0.028, tubular: 26, radial: 8,
    }),
    matCorrea
  );
  tagPart(asa, 'asa');
  root.add(asa);

  addShadow(THREE, root, tracker, 2.2, 1.4);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      cuerpo: 'Cuero rojo terracota con fuelle lateral gris azulado',
      solapa: 'Solapa en U con trenzado artesanal azul oscuro en los bordes',
      broche: 'Hebilla de latón y remaches verticales en lengüeta',
      asa: 'Correa delgada de hombro en cuero oscuro',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 7. MONEDERO (monedero.jpg)
//    Cuero caramelo/miel, puntada en X crema en todo el borde, broche antiguo swing-hook
// =========================================================================
function buildMonedero(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-monedero';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matMiel = makeLeatherMat(THREE, tracker, {
    base: '#a05e2e', dark: '#623315', light: '#c98048', roughness: 0.54, mottleStrength: 0.45, seed: 701, toneCtrl, role: 'primary',
  });
  const matHilo = pbrMaterial(THREE, 'fabric', { color: 0xeed9b0, roughness: 0.88, texture: false });
  const matPewter = pbrMaterial(THREE, 'brushedMetal', { color: 0x5c5b59, roughness: 0.34, metalness: 0.86 });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xb99d5e, roughness: 0.30, metalness: 0.88 });

  // Cuerpo compacto redondeado
  const cuerpo = new THREE.Mesh(bevelBox(THREE, 1.48, 1.18, 0.36, 0.14, 4), matMiel);
  cuerpo.position.set(0, 0.62, 0);
  tagPart(cuerpo, 'cuerpo');
  root.add(cuerpo);

  // Solapa profunda en U
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.71, 0.46);
  flapShape.lineTo(0.71, 0.46);
  flapShape.lineTo(0.71, 0.08);
  flapShape.quadraticCurveTo(0, -0.46, -0.71, 0.08);
  flapShape.closePath();
  const solapa = new THREE.Mesh(
    extrudeProfile(THREE, flapShape, { depth: 0.06, bevel: 0.018, segments: 3, center: true }),
    matMiel
  );
  solapa.position.set(0, 0.78, 0.21);
  tagPart(solapa, 'solapa');
  root.add(solapa);

  // Costura crema en "X" (dos trazos cruzados instanciados)
  const trazoGeo = bevelBox(THREE, 0.068, 0.016, 0.018, 0.004, 1);
  const xs = [];
  // En la curva de la solapa
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const x = -0.64 + t * 1.28;
    const y = 0.86 - Math.sin(t * Math.PI) * 0.26;
    xs.push([x, y, 0.265, 0, 0, 0.78], [x, y, 0.265, 0, 0, -0.78]);
  }
  // En el borde inferior frontal
  for (let i = 0; i < 11; i++) {
    const x = -0.58 + (i / 10) * 1.16;
    xs.push([x, 0.12, 0.195, 0, 0, 0.78], [x, 0.12, 0.195, 0, 0, -0.78]);
  }
  // En los laterales
  for (let i = 0; i < 5; i++) {
    const y = 0.26 + i * 0.16;
    xs.push([-0.72, y, 0.16, 0, 0, 0.78], [-0.72, y, 0.16, 0, 0, -0.78]);
    xs.push([0.72, y, 0.16, 0, 0, 0.78], [0.72, y, 0.16, 0, 0, -0.78]);
  }
  root.add(instanceTransforms(THREE, trazoGeo, matHilo, xs, { partId: 'solapa' }));

  // Broche antiguo swing-hook con 4 remaches de latón
  const broche = new THREE.Group();
  const placa = new THREE.Mesh(bevelBox(THREE, 0.24, 0.19, 0.032, 0.012, 2), matPewter);
  placa.position.set(0, 0.60, 0.255);
  const gancho = new THREE.Mesh(
    tubeArc(THREE, [[0, 0.68, 0.28], [0.05, 0.59, 0.30], [-0.04, 0.48, 0.29]], { radius: 0.018, tubular: 14, radial: 8 }),
    matPewter
  );
  const remGeo = latheProfile(THREE, [[0.001, 0.02], [0.026, 0.015], [0.028, 0], [0.001, 0]], { segments: 12 });
  broche.add(placa, gancho, instanceTransforms(THREE, remGeo, matLaton, [
    [-0.085, 0.66, 0.27, Math.PI / 2, 0, 0],
    [0.085, 0.66, 0.27, Math.PI / 2, 0, 0],
    [-0.085, 0.54, 0.27, Math.PI / 2, 0, 0],
    [0.085, 0.54, 0.27, Math.PI / 2, 0, 0],
  ]));
  tagPart(broche, 'broche');
  root.add(broche);

  // Pequeñas anillas laterales superiores
  const aroGeo = new THREE.TorusGeometry(0.055, 0.012, 8, 16);
  root.add(instanceTransforms(THREE, aroGeo, matPewter, [
    [-0.78, 1.05, 0, 0, Math.PI / 2, 0],
    [0.78, 1.05, 0, 0, Math.PI / 2, 0],
  ], { partId: 'cuerpo' }));

  addShadow(THREE, root, tracker, 2.1, 1.1);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      cuerpo: 'Cuero natural color caramelo con anillas laterales',
      solapa: 'Solapa en U con costura artesanal en X de hilo crema',
      broche: 'Broche antiguo de gancho giratorio con 4 remaches',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 8. BOLSO TIPO BANANO (bolsito.jpg)
//    Sling bag diagonal en cuero camel natural, bolsillo frontal cuadrado con 2 hebillas paralelas
// =========================================================================
function buildBolsito(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-bolsito';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matCamel = makeLeatherMat(THREE, tracker, {
    base: '#89512f', dark: '#4d2b18', light: '#b2764b', roughness: 0.48, mottleStrength: 0.30, seed: 801, toneCtrl, role: 'primary',
  });
  const matCamelSec = makeLeatherMat(THREE, tracker, {
    base: '#704024', dark: '#3c2113', light: '#9e6339', roughness: 0.52, mottleStrength: 0.28, seed: 802, toneCtrl, role: 'secondary',
  });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xb5954f, roughness: 0.28, metalness: 0.9 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xf4ead8, roughness: 0.85, texture: false });
  const matZipper = pbrMaterial(THREE, 'rubber', { color: 0x211a16, roughness: 0.68, texture: false });

  // Grupo inclinado suavemente en diagonal como se usa cruzado en la foto
  const bag = new THREE.Group();
  bag.rotation.z = 0.44;
  bag.position.set(0.02, 0.82, 0);

  // Silueta asimétrica alargada
  const s = new THREE.Shape();
  s.moveTo(-0.98, -0.34);
  s.lineTo(0.45, -0.34);
  s.quadraticCurveTo(0.88, -0.26, 1.06, 0.16);
  s.quadraticCurveTo(0.95, 0.34, 0.60, 0.36);
  s.lineTo(-0.88, 0.36);
  s.quadraticCurveTo(-1.04, 0.30, -0.98, -0.34);

  const cuerpo = new THREE.Mesh(
    extrudeProfile(THREE, s, { depth: 0.38, bevel: 0.05, segments: 3, center: true }),
    matCamel
  );
  tagPart(cuerpo, 'compartimientos');
  bag.add(cuerpo);

  // Bolsillo frontal grande rectangular con solapa redondeada
  const bolsillo = new THREE.Mesh(bevelBox(THREE, 1.18, 0.56, 0.18, 0.05, 3), matCamelSec);
  bolsillo.position.set(-0.24, -0.06, 0.26);
  const solapa = new THREE.Mesh(bevelBox(THREE, 1.22, 0.32, 0.045, 0.02, 2), matCamel);
  solapa.position.set(-0.24, 0.08, 0.36);
  bag.add(bolsillo, solapa);

  // Dos correas paralelas con hebillas de latón
  const cierres = new THREE.Group();
  const hebGeo = makeBuckleFrame(THREE, 0.16, 0.17, 0.026, 0.024);
  const remGeo = latheProfile(THREE, [[0.001, 0.02], [0.024, 0.015], [0.026, 0], [0.001, 0]], { segments: 12 });
  for (const sx of [-0.56, 0.08]) {
    const correaB = new THREE.Mesh(bevelBox(THREE, 0.11, 0.42, 0.03, 0.01, 2), matCamelSec);
    correaB.position.set(sx, -0.10, 0.375);
    const heb = new THREE.Mesh(hebGeo, matLaton);
    heb.position.set(sx, -0.14, 0.39);
    cierres.add(correaB, heb);
  }
  // Cierre superior principal
  const zip = new THREE.Mesh(bevelBox(THREE, 1.16, 0.038, 0.035, 0.01, 2), matZipper);
  zip.position.set(-0.18, 0.33, 0.18);
  cierres.add(zip);
  tagPart(cierres, 'cierres');
  bag.add(cierres);

  // Esquina superior derecha con anilla y correa de cuero
  const correaGroup = new THREE.Group();
  const parche = new THREE.Mesh(makeLeafTabGeo(THREE, 0.24, 0.24, 0.032), matCamel);
  parche.rotation.z = -Math.PI / 2;
  parche.position.set(0.95, 0.12, 0.20);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.014, 10, 20), matLaton);
  aro.position.set(1.10, 0.16, 0.12);
  // La foto muestra una bandolera ancha que sale en diagonal desde el hombro;
  // se modela como tira plana para que no parezca el asa redonda de una cartera.
  const hombro = new THREE.Mesh(bevelBox(THREE, 1.72, 0.17, 0.055, 0.035, 3), matCamelSec);
  hombro.position.set(1.45, 0.91, 0.16);
  hombro.rotation.z = 0.62;
  const costuraCorreaGeo = bevelBox(THREE, 0.026, 0.012, 0.01, 0.003, 1);
  const costurasCorrea = [];
  for (let i = 0; i < 14; i++) {
    const t = -0.68 + i * 0.105;
    for (const side of [-1, 1]) {
      const x = 1.45 + t * Math.cos(0.62) - side * 0.07 * Math.sin(0.62);
      const y = 0.91 + t * Math.sin(0.62) + side * 0.07 * Math.cos(0.62);
      costurasCorrea.push([x, y, 0.197, 0, 0, 0.62]);
    }
  }
  const puntadasCorrea = instanceTransforms(THREE, costuraCorreaGeo, matCostura, costurasCorrea);
  correaGroup.add(parche, aro, hombro, puntadasCorrea, instanceTransforms(THREE, remGeo, matLaton, [
    [0.86, 0.16, 0.22, Math.PI / 2, 0, 0],
    [0.86, 0.04, 0.22, Math.PI / 2, 0, 0],
    [1.22, 0.18, 0.13, Math.PI / 2, 0, 0],
  ]));
  tagPart(correaGroup, 'correa');
  bag.add(correaGroup);

  // Costuras crema en solapa
  const puntadaGeo = bevelBox(THREE, 0.028, 0.01, 0.01, 0.002, 1);
  const pts = [];
  for (let i = 0; i < 16; i++) pts.push([-0.78 + i * (1.08 / 15), 0.21, 0.388]);
  bag.add(instanceTransforms(THREE, puntadaGeo, matCostura, pts, { partId: 'compartimientos' }));

  root.add(bag);
  addShadow(THREE, root, tracker, 2.4, 1.4);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      compartimientos: 'Cuero natural camel con bolsillo frontal estructurado',
      cierres: 'Dos hebillas paralelas de latón y cierre superior',
      correa: 'Correa ancha con parche remachado y argolla metálica',
    },
    dispose: tracker.dispose,
  };
}

// =========================================================================
// 9. CINTURÓN DE CUERO (cinturon.jpg)
//    Enrollado DE PIE en espiral, cuero café oscuro + interior gamuza clara,
//    hebilla de latón U abajo-izquierda, trabilla de latón, hilo trenzado y remache
// =========================================================================
function buildCinturon(THREE, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  root.name = 'producto-cinturon';
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);

  const matExt = makeLeatherMat(THREE, tracker, {
    base: '#3d2117', dark: '#180b07', light: '#6b3f2c', roughness: 0.48, bumpScale: 0.02, seed: 901, toneCtrl, role: 'primary',
  });
  const matGamuza = makeLeatherMat(THREE, tracker, {
    base: '#744d38', dark: '#4d3020', light: '#9c6e55', roughness: 0.88, suede: true, seed: 905, toneCtrl, role: 'secondary',
  });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xc2a252, roughness: 0.24, metalness: 0.92 });
  const matHilo = pbrMaterial(THREE, 'fabric', { color: 0xdec499, roughness: 0.9, texture: false });

  // Cinta enrollada de pie (alta resolución para curvas suaves)
  const espiral = new THREE.Shape();
  const outPts = [];
  const inPts = [];
  const pasos = 96;
  const grosor = 0.052;
  for (let i = 0; i <= pasos; i++) {
    const t = i / pasos;
    const ang = -Math.PI * 0.72 + t * Math.PI * 3.85;
    const r = 0.56 + t * 0.24;
    const rIn = r - grosor;
    outPts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    inPts.push([Math.cos(ang) * rIn, Math.sin(ang) * rIn]);
  }
  espiral.moveTo(outPts[0][0], outPts[0][1]);
  for (let i = 1; i < outPts.length; i++) espiral.lineTo(outPts[i][0], outPts[i][1]);
  for (let i = inPts.length - 1; i >= 0; i--) espiral.lineTo(inPts[i][0], inPts[i][1]);
  espiral.closePath();

  const cintaGeo = extrudeProfile(THREE, espiral, { depth: 0.42, bevel: 0.012, segments: 2, center: true });
  const cinta = new THREE.Mesh(cintaGeo, matExt);
  cinta.position.set(0.08, 0.84, 0);
  tagPart(cinta, 'cinturon');
  root.add(cinta);

  // Reverso interior en gamuza clara con orificios perforados
  const innerShape = new THREE.Shape();
  const innerOut = [];
  const innerIn = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const ang = -Math.PI * 0.55 + t * Math.PI * 1.45;
    const r = 0.51;
    innerOut.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    innerIn.push([Math.cos(ang) * (r - 0.018), Math.sin(ang) * (r - 0.018)]);
  }
  innerShape.moveTo(innerOut[0][0], innerOut[0][1]);
  for (let i = 1; i < innerOut.length; i++) innerShape.lineTo(innerOut[i][0], innerOut[i][1]);
  for (let i = innerIn.length - 1; i >= 0; i--) innerShape.lineTo(innerIn[i][0], innerIn[i][1]);
  innerShape.closePath();
  const gamuza = new THREE.Mesh(
    extrudeProfile(THREE, innerShape, { depth: 0.39, bevel: 0.004, segments: 1, center: true }),
    matGamuza
  );
  gamuza.position.set(0.08, 0.84, 0);
  tagPart(gamuza, 'cinturon');
  root.add(gamuza);

  // Extremidad doblada en la parte frontal izquierda con remache + trabilla de latón + hebilla U
  const hebillaGroup = new THREE.Group();
  const plegado = new THREE.Mesh(makeLeafTabGeo(THREE, 0.44, 0.62, 0.09), matExt);
  plegado.rotation.z = Math.PI;
  plegado.position.set(-0.68, 0.74, 0.21);
  plegado.rotation.y = -0.35;

  // Remache dorado arriba del pliegue
  const remache = new THREE.Mesh(
    latheProfile(THREE, [[0.001, 0.03], [0.056, 0.022], [0.06, 0], [0.001, 0]], { segments: 18 }),
    matLaton
  );
  remache.rotation.x = Math.PI / 2;
  remache.position.set(-0.70, 0.88, 0.27);

  // Trabilla gruesa rectangular de latón
  const trabilla = new THREE.Mesh(bevelBox(THREE, 0.48, 0.13, 0.14, 0.04, 3), matLaton);
  trabilla.position.set(-0.68, 0.67, 0.22);
  trabilla.rotation.y = -0.35;

  // Costura gruesa crema trenzada justo debajo de la trabilla
  const puntadaGeo = bevelBox(THREE, 0.12, 0.026, 0.024, 0.008, 1);
  const cos = [];
  for (let i = 0; i < 3; i++) {
    const y = 0.54 + i * 0.036;
    cos.push([-0.82, y, 0.24, 0, -0.35, 0], [-0.55, y, 0.26, 0, -0.35, 0]);
  }
  hebillaGroup.add(plegado, remache, trabilla, instanceTransforms(THREE, puntadaGeo, matHilo, cos));

  // Hebilla U redondeada en latón macizo conectada al pliegue + pasador curvo
  const arcoHebilla = new THREE.Mesh(
    tubeArc(THREE, [
      [-0.86, 0.54, 0.22], [-0.88, 0.22, 0.22], [-0.68, 0.12, 0.24],
      [-0.48, 0.22, 0.26], [-0.50, 0.54, 0.26],
    ], { radius: 0.038, tubular: 24, radial: 10 }),
    matLaton
  );
  const pasador = new THREE.Mesh(
    tubeArc(THREE, [[-0.68, 0.54, 0.24], [-0.69, 0.30, 0.28], [-0.68, 0.11, 0.24]], { radius: 0.018, tubular: 14, radial: 8 }),
    matLaton
  );
  hebillaGroup.add(arcoHebilla, pasador);
  tagPart(hebillaGroup, 'hebilla');
  root.add(hebillaGroup);

  addShadow(THREE, root, tracker, 2.2, 1.5);
  return {
    root,
    setTone: toneCtrl.setTone,
    partLabels: {
      cinturon: 'Correa enrollada de pie en cuero café oscuro con interior de gamuza',
      hebilla: 'Hebilla U en latón macizo con trabilla metálica, remache e hilo trenzado',
    },
    dispose: tracker.dispose,
  };
}

// Modelos de los productos añadidos al catálogo más recientemente.
// Cada uno mantiene el mismo controlador PBR para que la paleta 3D se comparta.
function buildRecentProduct(THREE, productKey, opts = {}) {
  const { onReady = null } = opts;
  const root = new THREE.Group();
  const tracker = makeTracker();
  const toneCtrl = createToneController(THREE, tracker);
  const configs = {
    banano_cruzado: { photo: 'banano_cruzado.jpg', crop: [0.50, 0.43, 0.15, 0.11], base: '#71391f', dark: '#32170d', light: '#a46035', title: 'banano cruzado de cuero', size: [1.15, 1.72, 0.38] },
    carteras: { photo: 'carteras.jpg', crop: [0.08, 0.18, 0.16, 0.11], base: '#754026', dark: '#35190f', light: '#a9683d', title: 'colección de carteras de cuero', size: [3.1, 3.8, 0.55] },
    billetera: { photo: 'billetera.jpg', crop: [0.57, 0.50, 0.16, 0.12], base: '#57301e', dark: '#24130d', light: '#895336', title: 'billetera bifold abierta', size: [1.95, 1.10, 0.34] },
    mochila: { photo: 'mochila.jpg', crop: [0.30, 0.53, 0.25, 0.16], fabricCrop: [0.23, 0.20, 0.48, 0.25], base: '#5d3b25', dark: '#2a180e', light: '#805535', title: 'mochila de lona y cuero', size: [1.45, 1.82, 0.62] },
    porta_documento: { photo: 'p_documento.jpg', crop: [0.42, 0.56, 0.18, 0.13], base: '#875033', dark: '#402519', light: '#b87950', title: 'porta documento abierto', size: [1.8, 1.22, 0.18] },
    pulsera: { photo: null, crop: null, base: '#71391f', dark: '#32180e', light: '#a75f3b', title: 'pulsera ancha de cuero', size: [1.35, 0.72, 0.34] },
  };
  const cfg = configs[productKey] || configs.banano_cruzado;
  root.name = `producto-${productKey}`;
  const cuero = makeLeatherMat(THREE, tracker, {
    base: cfg.base, dark: cfg.dark, light: cfg.light, roughness: 0.46,
    edgeBurnish: true, seed: 730 + productKey.length, toneCtrl, role: 'primary',
  });
  const cueroSec = makeLeatherMat(THREE, tracker, {
    base: cfg.dark, dark: '#160c08', light: cfg.base, roughness: 0.55,
    seed: 810 + productKey.length, toneCtrl, role: 'secondary',
  });
  const hilo = pbrMaterial(THREE, 'leather', { color: 0xd5aa79, roughness: 0.85, texture: false });
  const metal = pbrMaterial(THREE, 'brushedMetal', { color: 0xb18a56, roughness: 0.26, metalness: 0.88 });
  const negro = pbrMaterial(THREE, 'rubber', { color: 0x211b18, roughness: 0.68, texture: false });
  const box = (w, h, d, r, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(bevelBox(THREE, w, h, d, r, 4), mat);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); root.add(mesh); return mesh;
  };
  const tube = (pts, radius, mat) => root.add(new THREE.Mesh(tubeArc(THREE, pts, { radius, tubular: 40, radial: 8 }), mat));

  let lona = null;
  if (productKey === 'banano_cruzado') {
    // Bandolera vertical: cuerpo ancho en la base, hombro estrecho y costado profundo.
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-0.37, 0.04);
    bodyShape.quadraticCurveTo(-0.56, 0.05, -0.57, 0.29);
    bodyShape.lineTo(-0.48, 1.02);
    bodyShape.quadraticCurveTo(-0.46, 1.27, -0.25, 1.39);
    bodyShape.lineTo(-0.13, 1.46);
    bodyShape.quadraticCurveTo(-0.03, 1.60, 0.18, 1.58);
    bodyShape.lineTo(0.39, 1.50);
    bodyShape.quadraticCurveTo(0.57, 1.42, 0.55, 1.17);
    bodyShape.lineTo(0.48, 0.25);
    bodyShape.quadraticCurveTo(0.45, 0.05, 0.26, 0.04);
    bodyShape.lineTo(-0.37, 0.04);
    const body = new THREE.Mesh(
      extrudeProfile(THREE, bodyShape, { depth: 0.40, bevel: 0.085, segments: 5, center: true }),
      cuero
    );
    root.add(body);

    const frontPanel = (shape, depth, material, z) => {
      const panel = new THREE.Mesh(
        extrudeProfile(THREE, shape, { depth, bevel: 0.025, segments: 4, center: true }),
        material
      );
      panel.position.z = z;
      root.add(panel);
      return panel;
    };

    // El canesú inclinado y la bolsa frontal siguen las piezas de cuero de la foto.
    const canesuShape = new THREE.Shape();
    canesuShape.moveTo(-0.43, 0.91);
    canesuShape.quadraticCurveTo(-0.23, 0.82, -0.05, 0.87);
    canesuShape.lineTo(0.37, 0.96);
    canesuShape.lineTo(0.47, 1.25);
    canesuShape.quadraticCurveTo(0.51, 1.43, 0.34, 1.48);
    canesuShape.lineTo(0.14, 1.53);
    canesuShape.quadraticCurveTo(-0.06, 1.54, -0.16, 1.38);
    canesuShape.lineTo(-0.33, 1.25);
    canesuShape.quadraticCurveTo(-0.43, 1.15, -0.43, 0.91);
    frontPanel(canesuShape, 0.055, cuero, 0.225);

    const bolsilloShape = new THREE.Shape();
    bolsilloShape.moveTo(-0.34, 0.20);
    bolsilloShape.lineTo(-0.36, 0.73);
    bolsilloShape.quadraticCurveTo(-0.37, 0.94, -0.18, 0.96);
    bolsilloShape.lineTo(0.15, 0.96);
    bolsilloShape.quadraticCurveTo(0.34, 0.94, 0.35, 0.75);
    bolsilloShape.lineTo(0.34, 0.25);
    bolsilloShape.quadraticCurveTo(0.33, 0.12, 0.18, 0.11);
    bolsilloShape.lineTo(-0.20, 0.12);
    bolsilloShape.quadraticCurveTo(-0.34, 0.13, -0.34, 0.20);
    frontPanel(bolsilloShape, 0.075, cuero, 0.255);

    const metalCierre = pbrMaterial(THREE, 'brushedMetal', { color: 0xb7b5ad, roughness: 0.23, metalness: 0.92 });
    const dienteGeo = bevelBox(THREE, 0.025, 0.012, 0.012, 0.004, 1);
    const addZipperTeeth = (points, z) => {
      const transforms = [];
      for (let index = 0; index < points.length - 1; index++) {
        const [x1, y1] = points[index];
        const [x2, y2] = points[index + 1];
        const length = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(2, Math.ceil(length / 0.045));
        for (let step = 1; step < steps; step++) {
          const t = step / steps;
          transforms.push([
            x1 + (x2 - x1) * t,
            y1 + (y2 - y1) * t,
            z,
            0,
            0,
            Math.atan2(y2 - y1, x2 - x1),
          ]);
        }
      }
      if (transforms.length) root.add(instanceTransforms(THREE, dienteGeo, metalCierre, transforms));
    };

    // Cremallera en U del bolsillo grande, cierre vertical izquierdo y cremallera lateral.
    const cierrePrincipal = [
      [-0.35, 0.22], [-0.37, 0.65], [-0.34, 0.84], [-0.20, 0.97],
      [0.12, 0.97], [0.29, 0.84], [0.35, 0.60], [0.34, 0.24],
    ];
    tube(cierrePrincipal.map(([x, y]) => [x, y, 0.322]), 0.022, negro);
    addZipperTeeth(cierrePrincipal, 0.345);
    const cierreIzquierdo = [[-0.23, 0.22], [-0.24, 0.38], [-0.24, 0.54], [-0.22, 0.70]];
    tube(cierreIzquierdo.map(([x, y]) => [x, y, 0.337]), 0.016, negro);
    addZipperTeeth(cierreIzquierdo, 0.356);
    const cierreLateral = [[0.36, 0.59], [0.43, 0.76], [0.44, 0.98], [0.40, 1.15]];
    tube(cierreLateral.map(([x, y]) => [x, y, 0.255]), 0.018, negro);
    addZipperTeeth(cierreLateral, 0.275);

    // Tiradores visibles de metal y lengüetas de cuero.
    box(0.07, 0.20, 0.035, 0.018, cueroSec, -0.24, 0.48, 0.35);
    box(0.07, 0.20, 0.035, 0.018, cueroSec, 0.39, 0.82, 0.285, 0, 0, -0.10);
    for (const [x, y, z] of [[-0.24, 0.55, 0.375], [0.39, 0.89, 0.31]]) {
      const slider = new THREE.Mesh(makeBuckleFrame(THREE, 0.075, 0.105, 0.016, 0.016), metalCierre);
      slider.position.set(x, y, z);
      root.add(slider);
      const pull = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 8, 12), metalCierre);
      pull.position.set(x, y - 0.085, z + 0.015);
      root.add(pull);
    }

    // Solapa pequeña con broche en la parte alta del frente.
    const solapaShape = new THREE.Shape();
    solapaShape.moveTo(-0.27, 1.20);
    solapaShape.lineTo(-0.04, 1.20);
    solapaShape.lineTo(-0.02, 1.39);
    solapaShape.quadraticCurveTo(-0.03, 1.44, -0.10, 1.43);
    solapaShape.lineTo(-0.25, 1.39);
    solapaShape.quadraticCurveTo(-0.30, 1.36, -0.27, 1.20);
    frontPanel(solapaShape, 0.045, cueroSec, 0.30);
    const broche = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), metalCierre);
    broche.position.set(-0.14, 1.29, 0.34);
    root.add(broche);

    // Bolsillo angosto de costado y presilla horizontal inferior.
    box(0.12, 0.34, 0.10, 0.045, cueroSec, 0.47, 0.51, 0.18);
    tube([[0.42, 0.68, 0.245], [0.49, 0.64, 0.245], [0.52, 0.39, 0.245]], 0.008, hilo);
    box(0.43, 0.11, 0.045, 0.035, cueroSec, 0.15, 0.24, 0.34);
    const remache = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), metalCierre);
    remache.position.set(0.33, 0.24, 0.37);
    root.add(remache);
    tube([[-0.43, 0.14, 0.23], [-0.12, 0.10, 0.24], [0.20, 0.12, 0.24], [0.43, 0.17, 0.23]], 0.007, hilo);

    // La correa tejida oscura se toma de un recorte de su foto y conserva el cambio de tono.
    const cintaMap = makeWovenMap(THREE, tracker, { base: '#805b3f', dark: '#5d3d28', light: '#aa8057', seed: 948 });
    const cintaBump = makeWovenMap(THREE, tracker, { base: '#888888', dark: '#555555', light: '#c4c4c4', seed: 948 });
    const cinta = pbrMaterial(THREE, 'fabric', {
      color: 0xffffff, map: cintaMap, bumpMap: cintaBump, bumpScale: 0.011,
      roughness: 0.88, metalness: 0, sheen: 0.12, sheenRoughness: 0.86,
      sheenColor: 0x79563f, side: THREE.DoubleSide, texture: false,
    });
    toneCtrl.register(cinta, 'secondary', { pattern: 'weave', seed: 948 });
    const recorridoCorrea = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, 1.84, -0.19),
      new THREE.Vector3(-0.11, 2.03, -0.19),
      new THREE.Vector3(0.02, 2.19, -0.19),
      new THREE.Vector3(0.27, 2.24, -0.19),
      new THREE.Vector3(0.51, 2.14, -0.19),
      new THREE.Vector3(0.69, 1.93, -0.19),
      new THREE.Vector3(0.77, 1.64, -0.19),
      new THREE.Vector3(0.78, 1.25, -0.19),
      new THREE.Vector3(0.79, 0.86, -0.19),
      new THREE.Vector3(0.82, 0.48, -0.19),
      new THREE.Vector3(0.78, 0.22, -0.19),
    ], false, 'centripetal');
    const puntosCorrea = recorridoCorrea.getPoints(32);
    for (let index = 0; index < puntosCorrea.length - 1; index++) {
      const from = puntosCorrea[index];
      const to = puntosCorrea[index + 1];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      const tramo = new THREE.Mesh(
        bevelBox(THREE, 0.27, length + 0.024, 0.07, 0.022, 3),
        cinta
      );
      tramo.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, -0.19);
      tramo.rotation.z = Math.atan2(-dx, dy);
      root.add(tramo);
    }
    // Refuerzo de cuero que une la cinta con el cuerpo, como la pieza alta de la fotografía.
    const refuerzoCorrea = new THREE.Shape();
    refuerzoCorrea.moveTo(-0.24, 1.39);
    refuerzoCorrea.quadraticCurveTo(-0.30, 1.56, -0.23, 1.77);
    refuerzoCorrea.lineTo(-0.17, 1.94);
    refuerzoCorrea.quadraticCurveTo(-0.15, 1.99, -0.08, 1.97);
    refuerzoCorrea.lineTo(0.16, 1.91);
    refuerzoCorrea.quadraticCurveTo(0.22, 1.89, 0.20, 1.80);
    refuerzoCorrea.lineTo(0.14, 1.46);
    refuerzoCorrea.closePath();
    frontPanel(refuerzoCorrea, 0.055, cueroSec, 0.185);
    tube([[-0.21, 1.48, 0.218], [-0.19, 1.68, 0.218], [-0.14, 1.89, 0.218]], 0.006, hilo);
    tube([[0.12, 1.48, 0.218], [0.16, 1.68, 0.218], [0.16, 1.82, 0.218]], 0.006, hilo);
    // Costuras dobles siguiendo la cinta ancha y la parte que cae por el costado derecho.
    tube([[-0.22, 1.49, -0.143], [-0.23, 1.84, -0.143], [-0.05, 2.08, -0.143], [0.22, 2.13, -0.143], [0.52, 1.96, -0.143], [0.68, 1.63, -0.143]], 0.006, hilo);
    tube([[0.69, 0.40, -0.143], [0.68, 0.82, -0.143], [0.67, 1.22, -0.143], [0.67, 1.59, -0.143]], 0.006, hilo);

    // Anclajes laterales con argollas metálicas, fijados al bolso.
    box(0.18, 0.26, 0.055, 0.035, cueroSec, 0.48, 0.18, 0.235, 0, 0, 0.10);
    const anilla = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 10, 18), metalCierre);
    anilla.position.set(0.48, 0.20, 0.275);
    anilla.rotation.x = 0.20;
    root.add(anilla);
    const mosqueton = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 10, 20), metalCierre);
    mosqueton.position.set(0.56, 0.12, 0.255);
    mosqueton.rotation.z = -0.22;
    root.add(mosqueton);
  } else if (productKey === 'carteras') {
    // Muestrario mural de doce bolsos y carteras, siguiendo las tres columnas de la fotografía.
    const madera = makeWoodMat(THREE, tracker, '#554b3e', '#292721', 0.84);
    const maderaOscura = pbrMaterial(THREE, 'wood', { color: 0x292722, roughness: 0.88, texture: false });
    for (const x of [-0.96, 0, 0.96]) {
      const tabla = new THREE.Mesh(bevelBox(THREE, 0.94, 3.76, 0.18, 0.018, 3), madera);
      tabla.position.set(x, 0, -0.35);
      root.add(tabla);
    }
    for (const x of [-0.48, 0.48]) {
      const junta = new THREE.Mesh(bevelBox(THREE, 0.024, 3.72, 0.024, 0.006, 2), maderaOscura);
      junta.position.set(x, 0, -0.245);
      root.add(junta);
    }
    const cueroGastado = makeLeatherMat(THREE, tracker, {
      base: '#582b1b', dark: '#24130d', light: '#914d2d', roughness: 0.62,
      edgeBurnish: true, seed: 491, toneCtrl, role: 'primary',
    });
    const cueroMiel = makeLeatherMat(THREE, tracker, {
      base: '#92552e', dark: '#4a2816', light: '#c17d45', roughness: 0.50,
      edgeBurnish: true, seed: 602, toneCtrl, role: 'primary',
    });
    const cueroAzul = makeLeatherMat(THREE, tracker, {
      base: '#29343a', dark: '#14191c', light: '#53636c', roughness: 0.58,
      edgeBurnish: true, seed: 713, toneCtrl, role: 'primary',
    });

    const addLocalBox = (group, w, h, d, r, material, x, y, z, rz = 0) => {
      const mesh = new THREE.Mesh(bevelBox(THREE, w, h, d, r, 3), material);
      mesh.position.set(x, y, z);
      mesh.rotation.z = rz;
      group.add(mesh);
      return mesh;
    };
    const addLocalTube = (group, points, radius, material) => {
      const mesh = new THREE.Mesh(tubeArc(THREE, points, { radius, tubular: 20, radial: 6 }), material);
      group.add(mesh);
      return mesh;
    };
    const displayPouch = ({ x, y, w, h, material, accent, style, tilt = 0 }) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      g.rotation.z = tilt;
      root.add(g);

      const body = new THREE.Mesh(bevelBox(THREE, w, h, 0.24, Math.min(w, h) * 0.10, 5), material);
      body.position.z = -0.12;
      g.add(body);
      const x0 = -w / 2 + 0.055, x1 = w / 2 - 0.055;
      const y0 = -h / 2 + 0.055, y1 = h / 2 - 0.055;
      addLocalTube(g, [[x0, y0, 0.012], [x1, y0, 0.012], [x1, y1, 0.012], [x0, y1, 0.012], [x0, y0, 0.012]], 0.0045, hilo);

      if (style !== 'plain' && style !== 'zip') {
        const flapTop = h * 0.32;
        const flapBottom = h * 0.025;
        const flapShape = new THREE.Shape();
        flapShape.moveTo(-w * 0.42, flapTop);
        flapShape.lineTo(w * 0.42, flapTop);
        if (style === 'envelope') {
          flapShape.lineTo(w * 0.42, h * 0.20);
          flapShape.lineTo(0, -h * 0.18);
          flapShape.lineTo(-w * 0.42, h * 0.20);
        } else {
          flapShape.lineTo(w * 0.42, flapBottom + 0.07);
          flapShape.quadraticCurveTo(w * 0.42, flapBottom, w * 0.34, flapBottom);
          flapShape.lineTo(-w * 0.34, flapBottom);
          flapShape.quadraticCurveTo(-w * 0.42, flapBottom, -w * 0.42, flapBottom + 0.07);
        }
        flapShape.closePath();
        const flap = new THREE.Mesh(extrudeProfile(THREE, flapShape, { depth: 0.045, bevel: 0.012, segments: 2, center: true }), accent);
        flap.position.z = 0.025;
        g.add(flap);
      }

      if (style === 'strap' || style === 'double' || style === 'long') {
        const tabH = style === 'long' ? h * 0.56 : h * 0.38;
        addLocalBox(g, w * 0.15, tabH, 0.035, 0.018, accent, 0, -h * 0.13, 0.075);
        const frameW = Math.min(0.15, w * 0.22);
        const frameH = Math.min(0.16, h * 0.20);
        const clasp = new THREE.Mesh(makeBuckleFrame(THREE, frameW, frameH, 0.02, 0.02), metal);
        clasp.position.set(0, -h * 0.12, 0.11);
        g.add(clasp);
        if (style === 'double') {
          for (const sx of [-w * 0.24, w * 0.24]) {
            addLocalBox(g, w * 0.11, h * 0.34, 0.03, 0.012, accent, sx, -h * 0.12, 0.08);
            const sideClasp = new THREE.Mesh(makeBuckleFrame(THREE, 0.10, 0.12, 0.016, 0.016), metal);
            sideClasp.position.set(sx, -h * 0.12, 0.115);
            g.add(sideClasp);
          }
        }
      } else if (style === 'zip') {
        addLocalTube(g, [[-w * 0.36, h * 0.31, 0.08], [0, h * 0.31, 0.08], [w * 0.36, h * 0.31, 0.08]], 0.012, negro);
        const pull = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 8, 12), metal);
        pull.position.set(w * 0.30, h * 0.31, 0.10);
        g.add(pull);
      } else if (style === 'snap' || style === 'envelope') {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), metal);
        stud.position.set(0, style === 'envelope' ? -h * 0.06 : -h * 0.10, 0.095);
        g.add(stud);
      }
      if (style === 'double') {
        addLocalTube(g, [[-w * 0.38, h * 0.20, 0.08], [0, h * 0.20, 0.08], [w * 0.38, h * 0.20, 0.08]], 0.006, hilo);
      }
      if (style === 'zip') {
        const sideSeam = new THREE.Mesh(bevelBox(THREE, 0.025, h * 0.30, 0.018, 0.008, 2), cueroSec);
        sideSeam.position.set(w * 0.43, -h * 0.12, 0.025);
        g.add(sideSeam);
      }
      if (style === 'plain') {
        addLocalTube(g, [[-w * 0.36, -h * 0.22, 0.035], [-w * 0.12, -h * 0.10, 0.035], [w * 0.12, h * 0.02, 0.035]], 0.006, accent);
        addLocalTube(g, [[w * 0.18, -h * 0.28, 0.035], [w * 0.31, -h * 0.18, 0.035], [w * 0.37, -h * 0.02, 0.035]], 0.005, cueroSec);
      }
    };

    const piezas = [
      { x: -0.96, y: 1.28, w: 0.76, h: 0.80, material: cuero, accent: cueroSec, style: 'long', tilt: -0.025 },
      { x: 0, y: 1.28, w: 0.78, h: 0.84, material: cueroSec, accent: cuero, style: 'envelope', tilt: 0.015 },
      { x: 0.96, y: 1.28, w: 0.74, h: 0.78, material: cueroGastado, accent: cueroSec, style: 'plain', tilt: 0.025 },
      { x: -0.96, y: 0.38, w: 0.80, h: 0.72, material: cueroSec, accent: cuero, style: 'strap', tilt: 0.012 },
      { x: 0, y: 0.38, w: 0.80, h: 0.80, material: cuero, accent: cueroSec, style: 'long', tilt: 0 },
      { x: 0.96, y: 0.38, w: 0.78, h: 0.82, material: cueroMiel, accent: cueroSec, style: 'snap', tilt: -0.018 },
      { x: -0.96, y: -0.52, w: 0.78, h: 0.82, material: cuero, accent: cueroSec, style: 'long', tilt: -0.012 },
      { x: 0, y: -0.52, w: 0.82, h: 0.72, material: cueroSec, accent: cuero, style: 'zip', tilt: 0.012 },
      { x: 0.96, y: -0.52, w: 0.76, h: 0.80, material: cuero, accent: cueroSec, style: 'strap', tilt: 0.018 },
      { x: -0.96, y: -1.42, w: 0.78, h: 0.74, material: cueroMiel, accent: cueroSec, style: 'envelope', tilt: 0.012 },
      { x: 0, y: -1.42, w: 0.74, h: 0.82, material: cueroSec, accent: cuero, style: 'double', tilt: -0.015 },
      { x: 0.96, y: -1.42, w: 0.80, h: 0.78, material: cueroAzul, accent: cueroSec, style: 'snap', tilt: 0.02 },
    ];
    piezas.forEach(displayPouch);
  } else if (productKey === 'billetera') {
    // Billetera abierta con bolsillo curvo a la izquierda, pieza afelpada al centro y bolsillo con marca a la derecha.
    const forro = makeLeatherMat(THREE, tracker, {
      base: '#884323', dark: '#542816', light: '#b56b3d', roughness: 0.78,
      mottleStrength: 0.22, seed: 912, suede: true, toneCtrl, role: 'secondary',
    });
    const addWalletGroup = (x, material) => {
      const group = new THREE.Group();
      group.position.set(x, 0.58, 0);
      root.add(group);
      const body = new THREE.Mesh(bevelBox(THREE, 0.88, 1.00, 0.17, 0.11, 5), material);
      body.position.z = -0.02;
      group.add(body);
      return group;
    };
    const walletPatch = (group, shape, material, z, depth = 0.042) => {
      const patch = new THREE.Mesh(
        extrudeProfile(THREE, shape, { depth, bevel: 0.012, segments: 3, center: false }),
        material
      );
      patch.position.z = z;
      group.add(patch);
      return patch;
    };
    const walletLine = (group, points, radius, material) => {
      group.add(new THREE.Mesh(tubeArc(THREE, points, { radius, tubular: 28, radial: 7 }), material));
    };
    const hiloBilletera = pbrMaterial(THREE, 'leather', { color: 0x9a6038, roughness: 0.91, texture: false });
    const walletStitch = (group, points, radius = 0.0035) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
      const samples = curve.getPoints(Math.max(30, points.length * 10));
      for (let index = 0; index < samples.length - 1; index += 3) {
        const end = samples[Math.min(index + 2, samples.length - 1)];
        group.add(new THREE.Mesh(tubeArc(THREE, [samples[index], end], { radius, tubular: 5, radial: 5 }), hiloBilletera));
      }
    };
    const bordePanel = (group, z = 0.075) => walletStitch(group, [
      [-0.39, -0.43, z], [-0.39, 0.41, z], [-0.28, 0.46, z], [0.28, 0.46, z],
      [0.39, 0.40, z], [0.39, -0.40, z], [0.31, -0.46, z], [-0.30, -0.46, z], [-0.39, -0.43, z],
    ], 0.0035);

    const alaIzquierda = addWalletGroup(-0.49, cuero);
    bordePanel(alaIzquierda);
    const bolsilloIzquierdo = new THREE.Shape();
    bolsilloIzquierdo.moveTo(-0.37, 0.40);
    bolsilloIzquierdo.lineTo(0.33, 0.40);
    bolsilloIzquierdo.bezierCurveTo(0.34, 0.27, 0.29, 0.18, 0.18, 0.10);
    bolsilloIzquierdo.bezierCurveTo(0.06, 0.02, 0.15, -0.09, 0.22, -0.17);
    bolsilloIzquierdo.bezierCurveTo(0.30, -0.27, 0.27, -0.37, 0.22, -0.42);
    bolsilloIzquierdo.lineTo(-0.31, -0.42);
    bolsilloIzquierdo.quadraticCurveTo(-0.39, -0.42, -0.39, -0.34);
    bolsilloIzquierdo.lineTo(-0.39, 0.31);
    bolsilloIzquierdo.quadraticCurveTo(-0.39, 0.40, -0.37, 0.40);
    bolsilloIzquierdo.closePath();
    walletPatch(alaIzquierda, bolsilloIzquierdo, cuero, 0.075, 0.045);
    walletStitch(alaIzquierda, [
      [-0.35, 0.36, 0.126], [0.29, 0.36, 0.126], [0.27, 0.22, 0.126],
      [0.14, 0.10, 0.126], [0.11, -0.02, 0.126], [0.22, -0.16, 0.126],
      [0.20, -0.36, 0.126], [-0.30, -0.36, 0.126], [-0.35, 0.36, 0.126],
    ], 0.0035);
    // Labio ondulado interior que separa las dos ranuras curvas de la cartera.
    walletLine(alaIzquierda, [[0.31, 0.39, 0.135], [0.24, 0.25, 0.135], [0.10, 0.13, 0.135], [0.10, 0.02, 0.135], [0.22, -0.14, 0.135], [0.22, -0.37, 0.135]], 0.012, cueroSec);

    const lomo = new THREE.Mesh(bevelBox(THREE, 0.24, 0.98, 0.12, 0.055, 4), forro);
    lomo.position.set(0, 0.58, 0.015);
    root.add(lomo);
    walletLine(root, [[-0.10, 0.14, 0.085], [-0.10, 0.58, 0.085], [-0.10, 1.02, 0.085]], 0.003, hiloBilletera);
    walletLine(root, [[0.10, 0.14, 0.085], [0.10, 0.58, 0.085], [0.10, 1.02, 0.085]], 0.003, hiloBilletera);

    const alaDerecha = addWalletGroup(0.49, cuero);
    bordePanel(alaDerecha);
    const bolsilloDerecho = new THREE.Shape();
    bolsilloDerecho.moveTo(-0.37, 0.31);
    bolsilloDerecho.quadraticCurveTo(-0.36, 0.40, -0.28, 0.40);
    bolsilloDerecho.lineTo(0.32, 0.40);
    bolsilloDerecho.quadraticCurveTo(0.39, 0.39, 0.39, 0.31);
    bolsilloDerecho.lineTo(0.39, -0.33);
    bolsilloDerecho.quadraticCurveTo(0.39, -0.41, 0.31, -0.41);
    bolsilloDerecho.lineTo(-0.31, -0.41);
    bolsilloDerecho.quadraticCurveTo(-0.39, -0.41, -0.39, -0.32);
    bolsilloDerecho.closePath();
    walletPatch(alaDerecha, bolsilloDerecho, cueroSec, 0.075, 0.045);
    walletStitch(alaDerecha, [
      [-0.34, 0.28, 0.126], [-0.20, 0.18, 0.126], [-0.05, 0.13, 0.126],
      [0.12, 0.15, 0.126], [0.28, 0.24, 0.126], [0.34, 0.29, 0.126],
    ], 0.0035);
    // Grabado sencillo en relieve en la zona inferior del panel derecho.
    const emblema = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0045, 7, 20), cueroSec);
    emblema.position.set(0.01, -0.23, 0.133);
    alaDerecha.add(emblema);
    walletLine(alaDerecha, [[-0.045, -0.25, 0.134], [0, -0.18, 0.134], [0.045, -0.25, 0.134], [0, -0.30, 0.134], [-0.045, -0.25, 0.134]], 0.0045, cueroSec);
    walletLine(alaDerecha, [[-0.18, 0.34, 0.13], [0.02, 0.31, 0.13], [0.20, 0.34, 0.13]], 0.005, cuero);
  } else if (productKey === 'mochila') {
    // Mochila redondeada de lona con paneles de cuero, dos bolsillos y hebillas.
    lona = makeLeatherMat(THREE, tracker, { base: '#5d3b25', dark: '#2a180e', light: '#805535', roughness: 0.78, suede: true, seed: 129, toneCtrl, role: 'primary' });
    box(1.08, 1.52, 0.48, 0.16, lona, 0, 0.92, -0.02);
    box(0.98, 0.66, 0.17, 0.10, lona, 0, 0.54, 0.29);
    box(0.78, 0.43, 0.15, 0.10, lona, 0, 1.18, 0.30);
    box(0.82, 0.34, 0.14, 0.11, cuero, 0, 1.58, 0.18);
    // Paneles de cuero y herrajes del bolsillo inferior, como en la foto frontal.
    box(0.34, 0.58, 0.055, 0.05, cueroSec, -0.31, 0.46, 0.39);
    box(0.34, 0.58, 0.055, 0.05, cueroSec, 0.31, 0.46, 0.39);
    for (const x of [-0.30, 0.30]) {
      box(0.11, 0.56, 0.055, 0.04, cueroSec, x, 0.96, 0.40, 0, 0, x * 0.13);
      const b = new THREE.Mesh(makeBuckleFrame(THREE, 0.15, 0.20, 0.03, 0.035), metal); b.position.set(x, 0.55, 0.40); root.add(b);
    }
    // Lengüeta con broche bajo la solapa y bolsillo lateral con fuelle.
    box(0.14, 0.28, 0.05, 0.025, cueroSec, 0, 1.49, 0.275);
    const brocheSuperior = new THREE.Mesh(makeBuckleFrame(THREE, 0.16, 0.15, 0.028, 0.028), metal);
    brocheSuperior.position.set(0, 1.48, 0.31); root.add(brocheSuperior);
    box(0.20, 0.44, 0.26, 0.08, lona, -0.52, 0.58, 0.04);
    tube([[-0.42, 0.83, 0.39], [0, 0.83, 0.40], [0.42, 0.83, 0.39]], 0.014, negro);
    tube([[-0.48, 1.55, -0.16], [-0.58, 1.05, -0.25], [-0.45, 0.42, -0.20]], 0.065, cueroSec);
    tube([[0.48, 1.55, -0.16], [0.58, 1.05, -0.25], [0.45, 0.42, -0.20]], 0.065, cueroSec);
    tube([[-0.25, 1.79, 0], [-0.25, 2.02, 0], [0.25, 2.02, 0], [0.25, 1.79, 0]], 0.045, cueroSec);
  } else if (productKey === 'porta_documento') {
    // Organizador abierto con dos alas, bolsillos inclinados y ranuras de tarjetas.
    box(0.84, 0.94, 0.11, 0.06, cuero, -0.47, 0.63, 0.01, 0, 0.56, -0.10);
    box(0.84, 0.94, 0.11, 0.06, cuero, 0.47, 0.63, 0.01, 0, -0.56, 0.10);
    box(0.12, 0.96, 0.17, 0.05, cueroSec, 0, 0.63, 0.02);
    for (let i = 0; i < 4; i++) {
      box(0.65, 0.13, 0.055, 0.028, cueroSec, -0.42, 0.28 + i * 0.16, 0.20, 0, 0.56, -0.035);
      box(0.65, 0.13, 0.055, 0.028, cueroSec, 0.42, 0.28 + i * 0.16, 0.20, 0, -0.56, 0.035);
    }
    box(0.62, 0.10, 0.05, 0.025, cueroSec, 0.42, 1.08, 0.18, 0, -0.56);
    box(0.62, 0.10, 0.05, 0.025, cueroSec, -0.42, 1.08, 0.18, 0, 0.56);
    const papel = pbrMaterial(THREE, 'fabric', { color: 0xd9c7a6, roughness: 0.94, texture: false });
    const tarjetaOscura = pbrMaterial(THREE, 'rubber', { color: 0x26272a, roughness: 0.72, texture: false });
    box(0.40, 0.11, 0.025, 0.012, papel, -0.42, 0.50, 0.27, 0, 0.56);
    box(0.39, 0.11, 0.025, 0.012, tarjetaOscura, 0.42, 0.48, 0.27, 0, -0.56);
  } else if (productKey === 'pulsera') {
    // Brazalete ancho tipo cuff: aro elíptico hueco, ribetes, ranuras y remaches.
    const radio = 0.67;
    const alto = 0.43;
    const exterior = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, alto, 72, 1, true), cuero);
    exterior.scale.set(1, 1, 0.82);
    root.add(exterior);
    const interior = new THREE.Mesh(new THREE.CylinderGeometry(radio - 0.055, radio - 0.055, alto * 0.94, 72, 1, true), cueroSec);
    interior.scale.set(1, 1, 0.82);
    root.add(interior);
    for (const y of [-alto / 2 + 0.018, alto / 2 - 0.018]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radio - 0.018, 0.026, 10, 72), cueroSec);
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(1, 0.82, 1);
      rim.position.y = y;
      root.add(rim);
    }
    for (const angle of [-0.70, -0.25, 0.25, 0.70]) {
      const x = Math.sin(angle) * (radio + 0.006);
      const z = Math.cos(angle) * (radio * 0.82 + 0.006);
      const frame = new THREE.Mesh(bevelBox(THREE, 0.17, 0.26, 0.026, 0.065, 5), cueroSec);
      frame.position.set(x, 0, z); frame.rotation.y = angle; root.add(frame);
      const opening = new THREE.Mesh(bevelBox(THREE, 0.105, 0.19, 0.012, 0.044, 5), negro);
      opening.position.set(x, 0, z + 0.018); opening.rotation.y = angle; root.add(opening);
      for (const y of [-0.13, 0.13]) {
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), metal);
        rivet.position.set(x, y, z + 0.035); root.add(rivet);
      }
    }
    const cierre = new THREE.Mesh(bevelBox(THREE, 0.22, 0.12, 0.035, 0.025, 3), cueroSec);
    cierre.position.set(0.31, 0, -0.51); root.add(cierre);
    const clasp = new THREE.Mesh(makeBuckleFrame(THREE, 0.17, 0.15, 0.028, 0.03), metal);
    clasp.position.set(0.31, 0, -0.54); clasp.rotation.y = 0.55; root.add(clasp);
  }

  if (productKey === 'banano_cruzado') root.scale.x = 1.20;
  // La colección es un panel vertical; no necesita sombra de suelo, que reduciría el encuadre.
  if (productKey !== 'carteras' && productKey !== 'billetera') {
    // La lona usa grano procedural: los cierres y etiquetas de la foto no se repiten por el UV.
    addShadow(THREE, root, tracker, cfg.size[0] * 1.6, cfg.size[1] * 0.75);
  }
  return { root, setTone: toneCtrl.setTone, partLabels: { producto: cfg.title }, dispose: tracker.dispose };
}

const BUILDERS = {
  maletin: buildMaletin,
  pulseras: buildPulseras,
  ajustador: buildAjustador,
  bolso: buildBolsoChocolate,
  banano: buildBanano,
  cartera: buildCartera,
  monedero: buildMonedero,
  bolsito: buildBolsito,
  cinturon: buildCinturon,
  banano_cruzado: (THREE, opts) => buildRecentProduct(THREE, 'banano_cruzado', opts),
  carteras: (THREE, opts) => buildRecentProduct(THREE, 'carteras', opts),
  billetera: (THREE, opts) => buildRecentProduct(THREE, 'billetera', opts),
  mochila: (THREE, opts) => buildRecentProduct(THREE, 'mochila', opts),
  porta_documento: (THREE, opts) => buildRecentProduct(THREE, 'porta_documento', opts),
  p_documento: (THREE, opts) => buildRecentProduct(THREE, 'porta_documento', opts),
  pulsera: (THREE, opts) => buildRecentProduct(THREE, 'pulsera', opts),
};

export function createProductModel3D(THREE, productKey, opts = {}) {
  const builder = BUILDERS[productKey] || buildBolsoChocolate;
  const model = builder(THREE, opts);
  const audit = auditScene(model.root, { minMaterials: 3 });
  if (!audit.ok) console.warn(`Auditoría 3D (${productKey}):`, audit.issues);
  return model;
}
