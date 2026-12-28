// Recoloreo selectivo de cuero en fotografías conservando el fondo original.
(function () {
  const TONOS = {
    original: null,
    cognac: { r: 158, g: 76, b: 34, sat: 1.0, contrast: 1.06, bright: 1.04 },
    chocolate: { r: 74, g: 40, b: 25, sat: 0.92, contrast: 1.12, bright: 0.78 },
    gris: { r: 112, g: 112, b: 112, sat: 0.04, contrast: 1.05, bright: 0.92 },
    negro: { r: 8, g: 8, b: 9, sat: 0.06, contrast: 1.08, bright: 0.38 },
    burdeos: { r: 108, g: 24, b: 36, sat: 0.9, contrast: 1.12, bright: 0.84 },
    camel: { r: 192, g: 132, b: 78, sat: 0.88, contrast: 1.02, bright: 1.16 },
    oliva: { r: 78, g: 92, b: 54, sat: 0.78, contrast: 1.08, bright: 0.92 },
  };
  const PALETA = [
    { id: "original", label: "Original", swatch: "#7a4222" },
    { id: "cognac", label: "Coñac", swatch: "#9c4e24" },
    { id: "chocolate", label: "Chocolate", swatch: "#4a2819" },
    { id: "gris", label: "Gris", swatch: "#777777" },
    { id: "negro", label: "Negro", swatch: "#050505" },
    { id: "burdeos", label: "Burdeos", swatch: "#7a1f28" },
    { id: "camel", label: "Camel", swatch: "#b57c4f" },
    { id: "oliva", label: "Oliva", swatch: "#4b553b" }
  ];

  const cache = new Map();
  const baseImageCache = new Map();

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  // Peso [0..1] que aísla píxeles cálidos de cuero y deja intactos fondos blancos/grises/azules/negros y metales.
  function leatherMask(r, g, b, lum, sat, warmth, isLightBg, isCoolBg) {
    if (isLightBg || isCoolBg) return 0;
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const maxC = Math.max(rn, gn, bn);
    const minC = Math.min(rn, gn, bn);

    // Protege fondos muy claros (blanco/gris claro/crema) y reflejos puros
    const notWhite = 1 - smoothstep(0.78, 0.93, minC);
    // Protege fondos muy oscuros/negros neutros (ropa negra, pizarra oscura)
    const notBlack = smoothstep(0.06, 0.18, maxC);
    // Aísla tonos cálidos de cuero (r > b y r >= g * 0.92)
    const warmR_B = smoothstep(0.055, 0.17, warmth);
    const warmR_G = smoothstep(-0.02, 0.06, rn - gn);
    // Evita recolorar metales grises/plateados con poca saturación
    const hasSat = smoothstep(0.11, 0.28, sat);
    // Evita tocar zonas con luminancia extrema
    const midLum = 1 - smoothstep(0.88, 0.97, lum);

    return clamp01(notWhite * notBlack * warmR_B * warmR_G * hasSat * midLum);
  }

  function cargarImagen(src) {
    if (baseImageCache.has(src)) return baseImageCache.get(src);
    const promesa = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    baseImageCache.set(src, promesa);
    return promesa;
  }

  // Detecta el color aproximado del fondo muestreando las 4 esquinas/bordes
  function muestrearFondo(data, w, h) {
    let rs = 0, gs = 0, bs = 0, n = 0;
    const stepX = Math.max(1, Math.floor(w / 24));
    const stepY = Math.max(1, Math.floor(h / 24));
    for (let x = 0; x < w; x += stepX) {
      for (const y of [0, 1, h - 2, h - 1]) {
        const i = (y * w + x) * 4;
        rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; n++;
      }
    }
    for (let y = 0; y < h; y += stepY) {
      for (const x of [0, 1, w - 2, w - 1]) {
        const i = (y * w + x) * 4;
        rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; n++;
      }
    }
    const r = rs / Math.max(1, n);
    const g = gs / Math.max(1, n);
    const b = bs / Math.max(1, n);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const maxC = Math.max(r, g, b) / 255;
    const minC = Math.min(r, g, b) / 255;
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    return { r, g, b, lum, sat };
  }

  async function renderizar(src, toneId) {
    if (!toneId || toneId === "original" || !TONOS[toneId]) return src;
    const key = src + "::" + toneId;
    if (cache.has(key)) return cache.get(key);

    const img = await cargarImagen(src);
    const maxSide = 960;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (Math.max(w, h) > maxSide) {
      const scale = maxSide / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const bg = muestrearFondo(data, w, h);
    const bgIsLight = bg.lum > 0.78 && bg.sat < 0.18;
    const target = TONOS[toneId];

    // Normaliza la base cromática del tono manteniendo su luminosidad relativa
    const tLum = (0.299 * target.r + 0.587 * target.g + 0.114 * target.b) / 255 || 0.35;
    const tr = target.r / 255;
    const tg = target.g / 255;
    const tb = target.b / 255;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const rn = r / 255;
      const gn = g / 255;
      const bn = b / 255;
      const maxC = Math.max(rn, gn, bn);
      const minC = Math.min(rn, gn, bn);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = 0.299 * rn + 0.587 * gn + 0.114 * bn;
      const warmth = rn - bn;

      // Distancia al color del fondo de estudio (si el fondo es claro/neutro)
      let isLightBg = false;
      if (bgIsLight) {
        const dist = Math.hypot(r - bg.r, g - bg.g, b - bg.b);
        if (dist < 28 && sat < 0.14) isLightBg = true;
      }

      // Protege fondos fríos (ej. azulado/gris de cartera o bosque de ajustador)
      const isCoolBg = bn > rn + 0.02;

      const wMask = leatherMask(r, g, b, lum, sat, warmth, isLightBg, isCoolBg);
      if (wMask <= 0.004) continue;

      // Ajusta contraste y brillo preservando el grano, costuras y sombras reales
      let lAdj = (lum - 0.5) * target.contrast + 0.5;
      lAdj = clamp01(lAdj * target.bright);

      // Mezcla de color objetivo proporcional a la luminancia real del cuero (evita sobresaturación en cueros claros)
      const factor = tLum > 0.02 ? Math.min(1.65, lAdj / tLum) : lAdj;
      const lumR = lAdj;
      const lumG = lAdj;
      const lumB = lAdj;
      const hiLift = Math.max(0, lAdj - 0.68) * 0.38;
      const tintR = clamp01(tr * factor * 0.78 + hiLift);
      const tintG = clamp01(tg * factor * 0.78 + hiLift);
      const tintB = clamp01(tb * factor * 0.78 + hiLift);

      const nr = lumR * (1 - target.sat) + tintR * target.sat;
      const ng = lumG * (1 - target.sat) + tintG * target.sat;
      const nb = lumB * (1 - target.sat) + tintB * target.sat;

      data[i] = Math.round((rn * (1 - wMask) + nr * wMask) * 255);
      data[i + 1] = Math.round((gn * (1 - wMask) + ng * wMask) * 255);
      data[i + 2] = Math.round((bn * (1 - wMask) + nb * wMask) * 255);
    }

    ctx.putImageData(imgData, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    cache.set(key, dataUrl);
    return dataUrl;
  }

  window.MysticFotoTonos = { renderizar, TONOS, PALETA };
})();
