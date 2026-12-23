// Studio 3D craft, sculpted geometry, PBR presets, orbit viewer & self-audit kit.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const shortestAngleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function fitDistance(radius, aspect, fovDeg = 34, margin = 1.08) {
  const fovV = (fovDeg * Math.PI) / 180;
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * Math.max(0.25, aspect));
  return (radius / Math.sin(Math.min(fovV, fovH) / 2)) * margin;
}

export function bevelBox(THREE, w, h, d, radius = Math.min(w, h, d) * 0.08, segments = 3) {
  const r = Math.max(0.001, Math.min(radius, w * 0.45, h * 0.45, d * 0.45));
  const hw = w / 2 - r, hh = h / 2 - r;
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
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 2 * r),
    bevelEnabled: true,
    bevelSegments: segments,
    bevelSize: r,
    bevelThickness: r,
  });
  geo.center();
  return geo;
}

export function latheProfile(THREE, points, { segments = 32, phiLength = Math.PI * 2, center = false } = {}) {
  const vecs = (Array.isArray(points) ? points : []).map((p) => {
    const r = Array.isArray(p) ? p[0] : p?.x;
    const y = Array.isArray(p) ? p[1] : p?.y;
    return new THREE.Vector2(Math.max(0, Number(r) || 0), Number(y) || 0);
  });
  const geo = new THREE.LatheGeometry(vecs, Math.max(3, Math.round(segments)), 0, phiLength);
  if (center) geo.center?.();
  geo.computeVertexNormals?.();
  return geo;
}

export function extrudeProfile(THREE, pointsOrShape, { depth = 0.1, bevel = 0.012, segments = 2, center = true } = {}) {
  let shape = pointsOrShape;
  if (Array.isArray(pointsOrShape)) {
    shape = new THREE.Shape();
    pointsOrShape.forEach((p, idx) => {
      const x = Number(Array.isArray(p) ? p[0] : p?.x) || 0;
      const y = Number(Array.isArray(p) ? p[1] : p?.y) || 0;
      if (idx === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    if (pointsOrShape.length > 2) shape.closePath?.();
  }
  const hasBevel = Boolean(bevel && bevel > 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth),
    bevelEnabled: hasBevel,
    bevelSegments: hasBevel ? Math.max(1, Math.round(segments)) : 0,
    bevelSize: hasBevel ? bevel : 0,
    bevelThickness: hasBevel ? bevel : 0,
  });
  if (center) geo.center?.();
  geo.computeVertexNormals?.();
  return geo;
}

export function tubeArc(THREE, points, { radius = 0.03, tubular = 28, radial = 12, closed = false } = {}) {
  const pts = (Array.isArray(points) ? points : []).map((p) => {
    if (Array.isArray(p)) return new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0);
    if (p?.isVector3 && typeof p.clone === 'function') return p.clone();
    return new THREE.Vector3(Number(p?.x) || 0, Number(p?.y) || 0, Number(p?.z) || 0);
  });
  if (pts.length < 2) throw new Error('tubeArc requiere al menos 2 puntos');
  const curve = new THREE.CatmullRomCurve3(pts, closed);
  const geo = new THREE.TubeGeometry(
    curve,
    Math.max(2, Math.round(tubular)),
    Math.max(0.0005, radius),
    Math.max(3, Math.round(radial)),
    closed,
  );
  geo.computeVertexNormals?.();
  return geo;
}

function readVec3(val, fallback) {
  if (val == null) return fallback;
  if (typeof val === 'number') return [val, val, val];
  if (Array.isArray(val)) return [val[0] ?? fallback[0], val[1] ?? fallback[1], val[2] ?? fallback[2]];
  return [val.x ?? fallback[0], val.y ?? fallback[1], val.z ?? fallback[2]];
}

export function instanceTransforms(THREE, geometry, material, items, { partId = '' } = {}) {
  const list = Array.isArray(items) ? items : [];
  const mesh = new THREE.InstancedMesh(geometry, material, list.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < list.length; i++) {
    const item = list[i] || {};
    let pos, rot, scale;
    if (Array.isArray(item)) {
      pos = [item[0] ?? 0, item[1] ?? 0, item[2] ?? 0];
      rot = [item[3] ?? 0, item[4] ?? 0, item[5] ?? 0];
      scale = item.length >= 9
        ? [item[6] ?? 1, item[7] ?? 1, item[8] ?? 1]
        : item.length >= 7
          ? [item[6] ?? 1, item[6] ?? 1, item[6] ?? 1]
          : [1, 1, 1];
    } else {
      pos = readVec3(item.pos, [0, 0, 0]);
      rot = readVec3(item.rot, [0, 0, 0]);
      scale = readVec3(item.scale, [1, 1, 1]);
    }
    dummy.position.set(pos[0], pos[1], pos[2]);
    dummy.rotation.set(rot[0], rot[1], rot[2]);
    dummy.scale.set(scale[0], scale[1], scale[2]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, typeof dummy.matrix?.clone === 'function' ? dummy.matrix.clone() : dummy.matrix);
  }
  if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
  if (partId) {
    mesh.userData = mesh.userData || {};
    mesh.userData.partId = partId;
  }
  mesh.computeBoundingSphere?.();
  return mesh;
}

export function surfaceTextures(THREE, { kind = 'grain', size = 128, repeat = 6, seed = 4219 } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) % 256);
  let weaveCells = Math.max(4, Math.round(size / 8));
  if (weaveCells % 2 !== 0) weaveCells++;
  const cellSize = size / weaveCells;

  for (let y = 0; y < size; y++) {
    const rowBias = kind === 'brushed' ? 116 + (rnd() % 28) : 0;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let v;
      if (kind === 'brushed') {
        v = clamp(rowBias + (rnd() % 10) - 5, 0, 255);
      } else if (kind === 'weave') {
        const gx = x / cellSize, gy = y / cellSize;
        const bx = Math.floor(gx), by = Math.floor(gy);
        const lx = gx - bx, ly = gy - by;
        const over = ((bx + by) & 1) === 0;
        const across = over ? ly : lx;
        const along = over ? lx : ly;
        const ridge = Math.sin(Math.PI * across) * (0.65 + 0.35 * Math.sin(Math.PI * along));
        v = clamp(Math.round(88 + ridge * 82 + (rnd() % 14) - 7), 0, 255);
      } else {
        v = 112 + (rnd() % 32);
      }
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

const PBR_PRESETS = {
  leather: {
    physical: true,
    params: {
      color: 0x4a3228, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.9,
      sheen: 0.28, sheenRoughness: 0.62, sheenColor: 0x7b5b49,
    },
    fallbackParams: { color: 0x4a3228, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.9 },
    tex: { kind: 'grain', repeat: 8, bumpScale: 0.018, seed: 4219 },
  },
  brushedMetal: {
    params: { color: 0xc8ccd2, roughness: 0.28, metalness: 0.92, envMapIntensity: 1.15 },
    tex: { kind: 'brushed', repeat: 5, bumpScale: 0.008, seed: 7331 },
  },
  anodized: {
    params: { color: 0x2b313a, roughness: 0.34, metalness: 0.82, envMapIntensity: 1.05 },
    tex: { kind: 'grain', repeat: 10, bumpScale: 0.005, seed: 5171 },
  },
  mattePlastic: {
    params: { color: 0xd8d5ce, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.85 },
    tex: { kind: 'grain', repeat: 9, bumpScale: 0.006, seed: 6143 },
  },
  ceramic: {
    physical: true,
    params: {
      color: 0xebe6dc, roughness: 0.18, metalness: 0.02, envMapIntensity: 1.1,
      clearcoat: 0.65, clearcoatRoughness: 0.12,
    },
    fallbackParams: { color: 0xebe6dc, roughness: 0.18, metalness: 0.02, envMapIntensity: 1.1 },
    tex: { kind: 'grain', repeat: 6, bumpScale: 0.0025, seed: 8297 },
  },
  wood: {
    physical: true,
    params: {
      color: 0x8a5e3c, roughness: 0.56, metalness: 0.02, envMapIntensity: 0.85,
      clearcoat: 0.28, clearcoatRoughness: 0.34,
    },
    fallbackParams: { color: 0x8a5e3c, roughness: 0.66, metalness: 0.02, envMapIntensity: 0.8 },
    tex: { kind: 'brushed', repeat: 4, bumpScale: 0.015, seed: 3581 },
  },
  fabric: {
    physical: true,
    params: {
      color: 0x46515c, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.65,
      sheen: 0.65, sheenRoughness: 0.72, sheenColor: 0x9aa6b2,
    },
    fallbackParams: { color: 0x46515c, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.65 },
    tex: { kind: 'weave', repeat: 10, bumpScale: 0.022, seed: 9127 },
  },
  glass: {
    physical: true,
    params: {
      color: 0xf4f8fc, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.25,
      transmission: 0.92, ior: 1.5, thickness: 0.25, opacity: 1, transparent: false,
    },
    fallbackParams: {
      color: 0xf4f8fc, roughness: 0.08, metalness: 0.05, envMapIntensity: 1.25,
      opacity: 0.35, transparent: true,
    },
    tex: null,
  },
  rubber: {
    params: { color: 0x22252a, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.65 },
    tex: { kind: 'grain', repeat: 12, bumpScale: 0.012, seed: 2749 },
  },
};

export function pbrMaterial(THREE, preset = 'mattePlastic', overrides = {}) {
  const key = Object.prototype.hasOwnProperty.call(PBR_PRESETS, preset) ? preset : 'mattePlastic';
  const spec = PBR_PRESETS[key];
  const { texture = true, repeat, size, seed, kind, ...matOverrides } = overrides || {};
  const usePhysical = Boolean(spec.physical && typeof THREE.MeshPhysicalMaterial === 'function');
  const base = usePhysical ? spec.params : (spec.fallbackParams || spec.params);
  const params = { ...base, ...matOverrides };

  if (texture !== false && spec.tex && params.bumpMap === undefined && typeof document !== 'undefined') {
    const tex = surfaceTextures(THREE, {
      kind: kind ?? spec.tex.kind,
      size: size ?? 128,
      repeat: repeat ?? spec.tex.repeat,
      seed: seed ?? spec.tex.seed,
    });
    if (tex) {
      params.bumpMap = tex;
      if (params.bumpScale === undefined) params.bumpScale = spec.tex.bumpScale;
    }
  }

  const Ctor = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new Ctor(params);
  if (mat && typeof mat === 'object') {
    mat.userData = mat.userData || {};
    mat.userData.preset = key;
  }
  return mat;
}

export function contactShadow(THREE, width = 3, depth = 3, y = -0.02, opacity = 0.85) {
  let map = null;
  if (typeof document !== 'undefined') {
    const s = 256, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.48);
      grad.addColorStop(0, 'rgba(18, 20, 24, 0.34)');
      grad.addColorStop(0.5, 'rgba(18, 20, 24, 0.14)');
      grad.addColorStop(1, 'rgba(18, 20, 24, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
      map = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false });
  const geo = new THREE.PlaneGeometry(width, depth);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.userData.skipPick = true;
  mesh.userData.isContactShadow = true;
  return { mesh, mat, dispose() { geo.dispose(); mat.dispose(); map?.dispose?.(); } };
}

function resolveToneMapping(THREE, toneMapping = 'agx') {
  if (typeof toneMapping === 'number') return toneMapping;
  const mode = typeof toneMapping === 'string' ? toneMapping.toLowerCase() : 'agx';
  if (mode === 'aces' || mode === 'acesfilmic') return THREE.ACESFilmicToneMapping;
  if (mode === 'neutral') return THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  if (mode === 'none') return THREE.NoToneMapping ?? 0;
  return THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
}

const MATERIAL_TEXTURE_KEYS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap',
  'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'displacementMap',
  'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap',
  'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap',
  'specularIntensityMap', 'specularColorMap', 'iridescenceMap', 'iridescenceThicknessMap',
  'anisotropyMap',
];

export function disposeObject(root) {
  const counts = { geometries: 0, materials: 0, textures: 0 };
  if (!root) return counts;

  const seen = new Set();
  const disposeTexture = (tex) => {
    if (!tex || typeof tex !== 'object' || seen.has(tex)) return;
    if (typeof tex.dispose === 'function') {
      seen.add(tex);
      tex.dispose();
      counts.textures++;
    }
  };
  const disposeMaterial = (mat) => {
    if (!mat || typeof mat !== 'object' || seen.has(mat)) return;
    seen.add(mat);
    for (const key of MATERIAL_TEXTURE_KEYS) {
      disposeTexture(mat[key]);
    }
    for (const [key, val] of Object.entries(mat)) {
      if (key === 'envMap') continue;
      if (val && typeof val === 'object' && val.isTexture) {
        disposeTexture(val);
      }
    }
    if (typeof mat.dispose === 'function') {
      mat.dispose();
      counts.materials++;
    }
  };
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    const geo = node.geometry;
    if (geo && !seen.has(geo) && typeof geo.dispose === 'function') {
      seen.add(geo);
      geo.dispose();
      counts.geometries++;
    }
    const mat = node.material;
    if (Array.isArray(mat)) {
      for (const item of mat) disposeMaterial(item);
    } else if (mat) {
      disposeMaterial(mat);
    }
  };

  if (typeof root.traverse === 'function') {
    root.traverse(visit);
  } else {
    const visitedNodes = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object' || visitedNodes.has(node)) return;
      visitedNodes.add(node);
      visit(node);
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    };
    walk(root);
  }
  return counts;
}

export function renderStats(renderer) {
  const info = renderer?.info;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const programs = Array.isArray(info?.programs) ? info.programs.length : num(info?.programs);
  return {
    calls: num(info?.render?.calls),
    triangles: num(info?.render?.triangles),
    geometries: num(info?.memory?.geometries),
    textures: num(info?.memory?.textures),
    programs,
  };
}

export function createStudio(THREE, canvas, {
  RoomEnvironment = null, exposure = 1.06, fov = 34, toneMapping = 'agx',
  keyColor = 0xffffff, fillColor = 0xe4ecfa, rimColor = 0xffffff, onContextLost = null,
} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2));
  renderer.toneMapping = resolveToneMapping(THREE, toneMapping);
  renderer.toneMappingExposure = exposure;
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1.5, 0.1, 60);
  let envTarget = null;
  if (RoomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();
  }
  const key = new THREE.DirectionalLight(keyColor, 1.85); key.position.set(-4.5, 6.2, 3.8);
  const fill = new THREE.DirectionalLight(fillColor, 0.85); fill.position.set(4.8, 3.0, -3.5);
  const rim = new THREE.DirectionalLight(rimColor, 0.95); rim.position.set(0.4, 2.4, -5.5);
  scene.add(key, fill, rim);

  const onLost = (e) => { e.preventDefault(); onContextLost?.(); };
  canvas.addEventListener?.('webglcontextlost', onLost, { passive: false });

  function resize() {
    const w = Math.max(1, canvas.clientWidth || canvas.width || 1);
    const h = Math.max(1, canvas.clientHeight || canvas.height || 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  function dispose() {
    canvas.removeEventListener?.('webglcontextlost', onLost);
    envTarget?.dispose?.();
    renderer.dispose();
  }
  return { renderer, scene, camera, resize, dispose };
}

function defaultPartPicker(THREE, canvas, camera, root) {
  if (typeof THREE.Raycaster !== 'function' || typeof THREE.Vector2 !== 'function' || !root) return null;
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  return (x, y) => {
    const r = canvas.getBoundingClientRect?.();
    if (!r || !r.width || !r.height || x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    point.set((2 * (x - r.left)) / r.width - 1, 1 - (2 * (y - r.top)) / r.height);
    if (ray.layers && camera.layers) ray.layers.mask = camera.layers.mask;
    ray.setFromCamera(point, camera);
    const hits = ray.intersectObject(root, true) || [];
    return hits.find(({ object, face }) => {
      for (let n = object; n; n = n.parent) if (n.visible === false || n.userData?.skipPick) return false;
      const m = Array.isArray(object.material) ? object.material[face?.materialIndex ?? 0] : object.material;
      return m?.visible !== false && m?.opacity !== 0;
    }) ?? null;
  };
}

function findPartId(object) {
  for (let n = object; n; n = n.parent) {
    if (n.userData?.partId) return n.userData.partId;
  }
  return null;
}

export function createOrbitViewer(THREE, canvas, model, {
  RoomEnvironment = null,
  fov = 32,
  exposure = 1.08,
  toneMapping = 'agx',
  margin = 1.15,
  autoRotate = true,
  onPartSelect = null,
  onFallback = null,
  partPickerFn = null,
  onTapFn = null,
  minZoom = 0.55,
  maxZoom = 1.95,
  minEl = -0.35,
  maxEl = 1.15,
  spinSpeed = 0.28,
  initialAz = 0.55,
  initialEl = 0.28,
  motion = null,
  raf = null,
  caf = null,
  now = null,
} = {}) {
  const noopState = () => ({
    az: initialAz, el: initialEl, zoom: 1, target: [0, 0, 0],
    paused: true, spin: false, reduced: false, inView: false,
  });
  const makeFallbackHandle = (reason) => {
    onFallback?.({ reason });
    return {
      ok: false,
      studio: null,
      setPose() {},
      zoomBy() { return 1; },
      setSpin() {},
      pause() {},
      reset() {},
      render() {},
      resize() {},
      state: noopState,
      dispose() {},
    };
  };

  if (!THREE || !canvas) return makeFallbackHandle('no-canvas');

  let disposed = false;
  let paused = false;
  let inView = true;
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let frameId = 0;

  const reqFrame = raf || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  const cancelFrame = caf || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);
  const getNow = now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));

  function cancelLoop() {
    if (frameId && cancelFrame) cancelFrame(frameId);
    frameId = 0;
  }

  const studio = createStudio(THREE, canvas, {
    RoomEnvironment,
    exposure,
    fov,
    toneMapping,
    onContextLost: () => {
      paused = true;
      cancelLoop();
      onFallback?.({ reason: 'context-lost' });
    },
  });
  if (!studio) return makeFallbackHandle('webgl-unavailable');

  if (model) studio.scene.add?.(model);

  // Measure bounds for clean fitDistance framing
  let radius = 1;
  let baseTarget = [0, 0, 0];
  if (model && typeof THREE.Box3 === 'function' && typeof THREE.Vector3 === 'function') {
    try {
      const box = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      let r = Math.hypot(size.x, size.y, size.z) * 0.5;
      if (typeof THREE.Sphere === 'function' && typeof box.getBoundingSphere === 'function') {
        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);
        if (Number.isFinite(sphere.radius) && sphere.radius > 0) r = sphere.radius;
      }
      if (Number.isFinite(r) && r > 0) radius = Math.max(0.1, r);
      if (Number.isFinite(center.x) && Number.isFinite(center.y) && Number.isFinite(center.z)) {
        baseTarget = [center.x, center.y, center.z];
      }
    } catch {
      // Keep default unit sphere bounds for mock/partial models
    }
  }

  const initialPose = {
    az: initialAz,
    el: clamp(initialEl, minEl, maxEl),
    zoom: 1,
    target: [...baseTarget],
  };

  let curAz = initialPose.az, targetAz = initialPose.az;
  let curEl = initialPose.el, targetEl = initialPose.el;
  let curZoom = initialPose.zoom, targetZoom = initialPose.zoom;
  let curTarget = [...initialPose.target], targetTarget = [...initialPose.target];
  let spin = Boolean(autoRotate);
  let lastTime = 0;

  const motionQuery = motion || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')) || null;
  const isReduced = () => Boolean(motionQuery?.matches);

  if (canvas.style) canvas.style.touchAction = 'pan-y';

  function applyCamera() {
    const aspect = studio.camera.aspect || 1.5;
    const baseDist = fitDistance(radius, aspect, fov, margin);
    const dist = baseDist * clamp(curZoom, minZoom, maxZoom);
    const cosEl = Math.cos(curEl);
    const [tx, ty, tz] = curTarget;
    studio.camera.position?.set?.(
      tx + dist * cosEl * Math.sin(curAz),
      ty + dist * Math.sin(curEl),
      tz + dist * cosEl * Math.cos(curAz),
    );
    studio.camera.lookAt?.(tx, ty, tz);
  }

  function renderFrame() {
    if (disposed) return;
    applyCamera();
    studio.renderer.render?.(studio.scene, studio.camera);
  }

  function resize() {
    if (disposed) return;
    studio.resize();
    const baseDist = fitDistance(radius, studio.camera.aspect || 1.5, fov, margin);
    if (typeof studio.camera.near === 'number') studio.camera.near = Math.max(0.01, radius * 0.02);
    if (typeof studio.camera.far === 'number') studio.camera.far = Math.max(60, baseDist * 12);
    studio.camera.updateProjectionMatrix?.();
    renderFrame();
  }

  function isSettled() {
    return (
      Math.abs(targetAz - curAz) < 1e-4 &&
      Math.abs(targetEl - curEl) < 1e-4 &&
      Math.abs(targetZoom - curZoom) < 1e-4 &&
      Math.abs(targetTarget[0] - curTarget[0]) < 1e-4 &&
      Math.abs(targetTarget[1] - curTarget[1]) < 1e-4 &&
      Math.abs(targetTarget[2] - curTarget[2]) < 1e-4
    );
  }

  function snapToTarget() {
    curAz = targetAz;
    curEl = targetEl;
    curZoom = targetZoom;
    curTarget = [...targetTarget];
  }

  function schedule() {
    if (disposed || paused || !inView || !tabVisible || frameId || !reqFrame) return;
    frameId = reqFrame(step);
  }

  let dragging = false;
  let pointerId = null;
  let dragMode = 'idle';
  let startX = 0, startY = 0, lastX = 0, lastY = 0;
  let moved = false;

  function step(ts) {
    frameId = 0;
    if (disposed || paused || !inView || !tabVisible) { lastTime = 0; return; }
    const nowMs = typeof ts === 'number' ? ts : getNow();
    const dt = lastTime ? clamp((nowMs - lastTime) / 1000, 0.001, 0.08) : 1 / 60;
    lastTime = nowMs;

    const reduced = isReduced();
    if (spin && !dragging && !reduced) {
      targetAz += spinSpeed * dt;
    }

    if (reduced) {
      snapToTarget();
    } else {
      const k = 1 - Math.exp(-10 * dt);
      curAz += (targetAz - curAz) * k;
      curEl += (targetEl - curEl) * k;
      curZoom += (targetZoom - curZoom) * k;
      curTarget[0] += (targetTarget[0] - curTarget[0]) * k;
      curTarget[1] += (targetTarget[1] - curTarget[1]) * k;
      curTarget[2] += (targetTarget[2] - curTarget[2]) * k;
      if (isSettled()) snapToTarget();
    }

    renderFrame();

    if ((spin && !reduced) || dragging || !isSettled()) {
      schedule();
    } else {
      lastTime = 0;
    }
  }

  const picker = onPartSelect
    ? (typeof partPickerFn === 'function'
      ? partPickerFn(THREE, canvas, studio.camera, model)
      : defaultPartPicker(THREE, canvas, studio.camera, model))
    : null;

  function handleTap(e) {
    if (disposed || !onPartSelect || !picker) return;
    const hit = picker(e.clientX, e.clientY);
    onPartSelect(hit ? findPartId(hit.object) : null, hit, e);
  }

  const stopTap = onPartSelect && typeof onTapFn === 'function' ? onTapFn(canvas, handleTap) : null;

  function onPointerDown(e) {
    if (e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return;
    dragging = true;
    pointerId = e.pointerId ?? 0;
    dragMode = e.pointerType === 'touch' ? 'pending' : 'orbit';
    startX = lastX = e.clientX ?? 0;
    startY = lastY = e.clientY ?? 0;
    moved = false;
  }

  function onPointerMove(e) {
    if (!dragging || (e.pointerId ?? 0) !== pointerId) return;
    const x = e.clientX ?? 0;
    const y = e.clientY ?? 0;
    const totalDx = x - startX;
    const totalDy = y - startY;
    if (dragMode === 'pending') {
      if (Math.hypot(totalDx, totalDy) < 6) return;
      if (Math.abs(totalDy) > Math.abs(totalDx)) {
        dragging = false;
        pointerId = null;
        dragMode = 'idle';
        return;
      }
      dragMode = 'orbit';
    }
    if (Math.hypot(totalDx, totalDy) > 6) moved = true;
    const dx = x - lastX;
    const dy = y - lastY;
    lastX = x;
    lastY = y;
    targetAz -= dx * 0.0085;
    targetEl = clamp(targetEl + dy * 0.006, minEl, maxEl);
    if (isReduced()) {
      snapToTarget();
      renderFrame();
    } else {
      schedule();
    }
  }

  function onPointerEnd(e) {
    if (!dragging) return;
    if (e?.pointerId !== undefined && e.pointerId !== pointerId) return;
    const shouldTap = e?.type === 'pointerup' && !moved && onPartSelect && !stopTap;
    dragging = false;
    pointerId = null;
    dragMode = 'idle';
    if (shouldTap) handleTap(e);
  }

  const listenerOpts = { passive: true };
  canvas.addEventListener?.('pointerdown', onPointerDown, listenerOpts);
  canvas.addEventListener?.('pointermove', onPointerMove, listenerOpts);
  canvas.addEventListener?.('pointerup', onPointerEnd, listenerOpts);
  canvas.addEventListener?.('pointercancel', onPointerEnd, listenerOpts);
  canvas.addEventListener?.('pointerleave', onPointerEnd, listenerOpts);

  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    try {
      io = new IntersectionObserver((entries) => {
        inView = entries.some((entry) => entry.isIntersecting !== false);
        if (!inView) {
          cancelLoop();
          lastTime = 0;
        } else if (!paused && tabVisible) {
          renderFrame();
          if ((spin && !isReduced()) || !isSettled()) schedule();
        }
      }, { threshold: 0.01 });
      io.observe(canvas);
    } catch {
      io = null;
    }
  }

  let ro = null;
  const onWinResize = () => resize();
  if (typeof ResizeObserver !== 'undefined') {
    try {
      ro = new ResizeObserver(() => resize());
      ro.observe(canvas);
    } catch {
      ro = null;
    }
  }
  if (!ro && typeof window !== 'undefined') {
    window.addEventListener?.('resize', onWinResize, listenerOpts);
  }

  function onVisibilityChange() {
    tabVisible = typeof document === 'undefined' ? true : !document.hidden;
    if (!tabVisible) {
      cancelLoop();
      lastTime = 0;
    } else if (!paused && inView) {
      lastTime = 0;
      renderFrame();
      if ((spin && !isReduced()) || !isSettled()) schedule();
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener?.('visibilitychange', onVisibilityChange, listenerOpts);
  }

  function onMotionChange() {
    if (isReduced()) {
      cancelLoop();
      snapToTarget();
      renderFrame();
    } else if (spin && !paused && inView && tabVisible) {
      lastTime = 0;
      schedule();
    }
  }
  motionQuery?.addEventListener?.('change', onMotionChange);

  function setPose({ az, el, zoom, target, instant = false } = {}) {
    if (disposed) return;
    if (typeof az === 'number' && Number.isFinite(az)) {
      targetAz = instant || isReduced() ? az : curAz + shortestAngleDelta(curAz, az);
    }
    if (typeof el === 'number' && Number.isFinite(el)) {
      targetEl = clamp(el, minEl, maxEl);
    }
    if (typeof zoom === 'number' && Number.isFinite(zoom)) {
      targetZoom = clamp(zoom, minZoom, maxZoom);
    }
    if (Array.isArray(target) && target.length >= 3) {
      targetTarget = [Number(target[0]) || 0, Number(target[1]) || 0, Number(target[2]) || 0];
    }
    if (instant || isReduced() || !reqFrame) {
      snapToTarget();
      renderFrame();
    } else {
      schedule();
    }
  }

  function zoomBy(factor) {
    if (disposed || typeof factor !== 'number' || !Number.isFinite(factor)) return curZoom;
    const mult = factor > 0 ? factor : Math.exp(factor);
    targetZoom = clamp(targetZoom * mult, minZoom, maxZoom);
    if (isReduced() || !reqFrame) {
      snapToTarget();
      renderFrame();
    } else {
      schedule();
    }
    return targetZoom;
  }

  function setSpin(enabled) {
    if (disposed) return;
    spin = Boolean(enabled);
    if (spin && !isReduced() && !paused && inView && tabVisible) {
      lastTime = 0;
      schedule();
    } else if (!spin && isSettled()) {
      cancelLoop();
      lastTime = 0;
    }
  }

  function pause(value = true) {
    if (disposed) return;
    paused = Boolean(value);
    if (paused) {
      cancelLoop();
      lastTime = 0;
    } else if (inView && tabVisible) {
      lastTime = 0;
      renderFrame();
      if ((spin && !isReduced()) || !isSettled()) schedule();
    }
  }

  function reset(instant = false) {
    setPose({ ...initialPose, instant });
  }

  function state() {
    return {
      az: curAz,
      el: curEl,
      zoom: curZoom,
      target: [...curTarget],
      paused,
      spin,
      reduced: isReduced(),
      inView,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelLoop();
    stopTap?.();
    io?.disconnect?.();
    ro?.disconnect?.();
    if (!ro && typeof window !== 'undefined') window.removeEventListener?.('resize', onWinResize);
    if (typeof document !== 'undefined') document.removeEventListener?.('visibilitychange', onVisibilityChange);
    motionQuery?.removeEventListener?.('change', onMotionChange);
    canvas.removeEventListener?.('pointerdown', onPointerDown);
    canvas.removeEventListener?.('pointermove', onPointerMove);
    canvas.removeEventListener?.('pointerup', onPointerEnd);
    canvas.removeEventListener?.('pointercancel', onPointerEnd);
    canvas.removeEventListener?.('pointerleave', onPointerEnd);
    studio.dispose();
  }

  resize();
  if (spin && !isReduced()) schedule();

  return {
    ok: true,
    studio,
    setPose,
    zoomBy,
    setSpin,
    pause,
    reset,
    render: renderFrame,
    resize,
    state,
    dispose,
  };
}

export function auditScene(root, { scene = null, minMaterials = 2 } = {}) {
  let meshes = 0, sculpted = 0, rawBoxes = 0, instanced = 0, metallic = 0, hasShadow = false, hasNaN = false;
  const matKeys = new Set(), roughnessVals = new Set(), partIds = new Set();

  const isSkipped = (n) => {
    for (let p = n; p; p = p.parent) if (p.userData?.skipPick) return true;
    return false;
  };
  root?.traverse?.((n) => {
    if (n.userData?.isContactShadow || (n.userData?.skipPick && n.geometry?.type === 'PlaneGeometry')) {
      hasShadow = true;
      return;
    }
    if (!n.isMesh || n.visible === false || isSkipped(n)) return;
    meshes++;
    if (n.isInstancedMesh) instanced++;
    const type = n.geometry?.type || '';
    if (type === 'BoxGeometry') rawBoxes++;
    else if (type && type !== 'SphereGeometry') sculpted++;
    if (n.userData?.partId) partIds.add(n.userData.partId);

    const pos = n.geometry?.attributes?.position?.array;
    if (pos) {
      for (let i = 0; i < pos.length; i++) if (Number.isNaN(pos[i])) { hasNaN = true; break; }
    }
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (!m) continue;
      if ((m.metalness ?? 0) > 0.3) metallic++;
      if (typeof m.roughness === 'number' && Number.isFinite(m.roughness)) {
        roughnessVals.add(m.roughness.toFixed(2));
      }
      const col = typeof m.color?.getHex === 'function' ? m.color.getHex() : (m.color ?? 0);
      matKeys.add(`${(m.roughness ?? -1).toFixed(2)}/${(m.metalness ?? -1).toFixed(2)}/${col}`);
    }
  });

  const sculptedRatio = meshes > 0 ? sculpted / meshes : 0;
  const issues = [], hints = [];
  if (meshes === 0) issues.push('Escena sin mallas visibles');
  if (hasNaN) issues.push('Vértices con NaN en la geometría');
  if (metallic > 0 && scene && !scene.environment)
    issues.push('Materiales metálicos sin scene.environment (reflejos planos u oscuros)');
  const genericRawBoxes = meshes >= 3 && rawBoxes / meshes > 0.65;
  if (genericRawBoxes)
    issues.push(`Geometría genérica: ${rawBoxes}/${meshes} mallas son BoxGeometry sin bisel; usa bevelBox, extrudeProfile, latheProfile o tubeArc`);
  if (meshes >= 3 && matKeys.size < minMaterials)
    issues.push('Aspecto plano: menos de 2 materiales diferenciados en color/rugosidad/metalicidad');
  if (!genericRawBoxes && rawBoxes > 0)
    hints.push(`Se detectaron ${rawBoxes} BoxGeometry crudos sin bisel; reemplázalos con bevelBox o extrudeProfile`);
  if (meshes >= 6 && instanced === 0)
    hints.push('Escena con ≥6 mallas sin InstancedMesh; agrupa detalles repetidos con instanceTransforms');
  if (meshes >= 2 && matKeys.size < 2 && roughnessVals.size <= 1)
    hints.push('Sin variación de rugosidad (roughness idéntica en todas las mallas); diferencia acabados con pbrMaterial');
  if (!hasShadow) hints.push('Sin sombra de contacto (usa contactShadow para asentar el objeto)');
  if (meshes >= 4 && partIds.size === 0) hints.push('Sin userData.partId para inspección interactiva');

  return {
    ok: issues.length === 0,
    stats: {
      meshes,
      sculpted,
      sculptedRatio,
      rawBoxes,
      instanced,
      materials: matKeys.size,
      metallic,
      hasShadow,
      partIds: [...partIds],
    },
    issues,
    hints,
  };
}
