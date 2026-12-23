// Sculpted PBR 3D archetype presets (zero raw BoxGeometry/SphereGeometry).
// Receives THREE at call time so it runs cleanly in browsers (importmap) and Node ESM.
import { bevelBox, surfaceTextures, contactShadow } from './studio-3d.mjs';

const clamp = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

function createResourceTracker() {
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  const extra = new Set();
  let disposed = false;

  const trackGeo = (g) => { if (g) geos.add(g); return g; };
  const trackMat = (m) => { if (m) mats.add(m); return m; };
  const trackTex = (t) => { if (t) texs.add(t); return t; };
  const trackDispose = (fn) => { if (typeof fn === 'function') extra.add(fn); };

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const fn of extra) fn();
    for (const g of geos) g.dispose?.();
    for (const m of mats) m.dispose?.();
    for (const t of texs) t.dispose?.();
    extra.clear();
    geos.clear();
    mats.clear();
    texs.clear();
  }

  return { trackGeo, trackMat, trackTex, trackDispose, dispose };
}

function makeMat(THREE, tracker, {
  color = 0x808080, roughness = 0.5, metalness = 0.0,
  bumpMap = null, bumpScale = 0.004,
  emissive = 0x000000, emissiveIntensity = 0,
  clearcoat = 0, clearcoatRoughness = 0.1,
} = {}) {
  const cfg = { color, roughness, metalness };
  if (bumpMap) { cfg.bumpMap = bumpMap; cfg.bumpScale = bumpScale; }
  if (emissive || emissiveIntensity) { cfg.emissive = emissive; cfg.emissiveIntensity = emissiveIntensity; }
  const usePhysical = clearcoat > 0 && typeof THREE.MeshPhysicalMaterial === 'function';
  if (usePhysical) { cfg.clearcoat = clearcoat; cfg.clearcoatRoughness = clearcoatRoughness; }
  const Ctor = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return tracker.trackMat(new Ctor(cfg));
}

function tagTree(node, partId) {
  if (!node || !partId) return node;
  node.userData.partId = partId;
  node.traverse?.((child) => {
    if (child.isMesh && !child.userData.skipPick && !child.userData.partId) {
      child.userData.partId = partId;
    }
  });
  return node;
}

function lathePoints(THREE, tracker, pts, segments = 32, phiLength = Math.PI * 2) {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments, 0, phiLength);
  geo.computeVertexNormals?.();
  return tracker.trackGeo(geo);
}

function roundedRectShape(THREE, w, h, r) {
  const cr = Math.max(0.001, Math.min(r, w * 0.45, h * 0.45));
  const hw = w / 2 - cr;
  const hh = h / 2 - cr;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh - cr);
  s.lineTo(hw, -hh - cr);
  s.absarc(hw, -hh, cr, -Math.PI / 2, 0);
  s.lineTo(hw + cr, hh);
  s.absarc(hw, hh, cr, 0, Math.PI / 2);
  s.lineTo(-hw, hh + cr);
  s.absarc(-hw, hh, cr, Math.PI / 2, Math.PI);
  s.lineTo(-hw - cr, -hh);
  s.absarc(-hw, -hh, cr, Math.PI, Math.PI * 1.5);
  return s;
}

function roundedRectPath(THREE, w, h, r) {
  const cr = Math.max(0.001, Math.min(r, w * 0.45, h * 0.45));
  const hw = w / 2 - cr;
  const hh = h / 2 - cr;
  const p = new THREE.Path();
  p.moveTo(-hw, -hh - cr);
  p.lineTo(hw, -hh - cr);
  p.absarc(hw, -hh, cr, -Math.PI / 2, 0);
  p.lineTo(hw + cr, hh);
  p.absarc(hw, hh, cr, 0, Math.PI / 2);
  p.lineTo(-hw, hh + cr);
  p.absarc(-hw, hh, cr, Math.PI / 2, Math.PI);
  p.lineTo(-hw - cr, -hh);
  p.absarc(-hw, -hh, cr, Math.PI, Math.PI * 1.5);
  return p;
}

function makeInstanced(THREE, geo, mat, items, partId) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x ?? 0, it.y ?? 0, it.z ?? 0);
    dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (partId) mesh.userData.partId = partId;
  return mesh;
}

function computeProductRadius(THREE, group, fallback = 1.5) {
  if (typeof THREE.Box3 === 'function' && typeof THREE.Vector3 === 'function') {
    group.updateMatrixWorld?.(true);
    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      box.getSize(size);
      const r = size.length() * 0.5;
      if (Number.isFinite(r) && r > 0.01) return Number(r.toFixed(4));
    }
  }
  return fallback;
}

function resolvePalette(palettes, defaultId, finish) {
  if (typeof finish === 'string' && palettes[finish]) return { id: finish, palette: palettes[finish] };
  if (finish && typeof finish === 'object') {
    const baseId = typeof finish.base === 'string' && palettes[finish.base] ? finish.base : defaultId;
    return { id: baseId, palette: { ...palettes[baseId], ...finish } };
  }
  return { id: defaultId, palette: palettes[defaultId] };
}

function applyHex(mat, hex) {
  if (hex == null || !mat?.color) return;
  if (typeof mat.color.setHex === 'function') mat.color.setHex(hex);
  else if (typeof mat.color.set === 'function') mat.color.set(hex);
  else mat.color = hex;
}

function applyEmissive(mat, hex) {
  if (hex == null || !mat?.emissive) return;
  if (typeof mat.emissive.setHex === 'function') mat.emissive.setHex(hex);
  else if (typeof mat.emissive.set === 'function') mat.emissive.set(hex);
  else mat.emissive = hex;
}

// ---------------------------------------------------------------------------
// 1. ELECTRONICS — CNC Desktop Audio DAC / Studio Controller
// ---------------------------------------------------------------------------
const ELECTRONICS_FINISHES = Object.freeze({
  graphite: {
    chassis: 0x2b313a, faceplate: 0x1e232a, accent: 0xc9a35d,
    screen: 0x0b141f, led: 0xffa63d, rubber: 0x15171b, button: 0x39414d,
  },
  silver: {
    chassis: 0xd4dae2, faceplate: 0xbac2cd, accent: 0xd95f2b,
    screen: 0x0a1624, led: 0x56dcff, rubber: 0x262a31, button: 0x9aa3af,
  },
  olive: {
    chassis: 0x465243, faceplate: 0x262b26, accent: 0xb78855,
    screen: 0x0d1714, led: 0x6ef0a8, rubber: 0x161916, button: 0x384137,
  },
});

export function craftElectronics(THREE, opts = {}) {
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-electronics';
  const body = new THREE.Group();
  root.add(body);

  const brushedTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 1019 }));
  const grainTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 6, seed: 2041 }));

  const matChassis = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.chassis, roughness: 0.32, metalness: 0.82,
    bumpMap: brushedTex, bumpScale: 0.003,
  });
  const matFaceplate = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.faceplate, roughness: 0.44, metalness: 0.62,
    bumpMap: grainTex, bumpScale: 0.0025,
  });
  const matAccent = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.accent, roughness: 0.24, metalness: 0.92,
    bumpMap: brushedTex, bumpScale: 0.002,
  });
  const matScreen = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.screen, roughness: 0.08, metalness: 0.12,
    emissive: 0x0c2136, emissiveIntensity: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.06,
  });
  const matLed = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.led, roughness: 0.18, metalness: 0.05,
    emissive: ELECTRONICS_FINISHES.graphite.led, emissiveIntensity: 1.35,
  });
  const matRubber = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.rubber, roughness: 0.86, metalness: 0.02,
    bumpMap: grainTex, bumpScale: 0.004,
  });
  const matButton = makeMat(THREE, tracker, {
    color: ELECTRONICS_FINISHES.graphite.button, roughness: 0.54, metalness: 0.35,
  });

  // Isolation feet (LatheGeometry + InstancedMesh) seated at y = 0..0.08
  const footGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.115, 0.0], [0.125, 0.015], [0.118, 0.052], [0.104, 0.068], [0.108, 0.085], [0.001, 0.085],
  ], 24);
  const feet = makeInstanced(THREE, footGeo, matRubber, [
    { x: -0.94, y: 0, z: 0.58 },
    { x: 0.94, y: 0, z: 0.58 },
    { x: -0.94, y: 0, z: -0.58 },
    { x: 0.94, y: 0, z: -0.58 },
  ], 'feet');
  body.add(feet);

  // Tilt pivot anchored at front foot/edge so tilting lifts the rear smoothly with zero floor clipping
  const tiltPivot = new THREE.Group();
  tiltPivot.position.set(0, 0.08, 0.78);
  body.add(tiltPivot);

  const deck = new THREE.Group();
  deck.position.set(0, 0, -0.78);
  tiltPivot.add(deck);

  // Main CNC chamfered chassis (bevelBox adds 2*r to W/H -> finished 2.38 x 0.36 x 1.64)
  const chassisGroup = new THREE.Group();
  const mainBodyGeo = tracker.trackGeo(bevelBox(THREE, 2.25, 0.23, 1.64, 0.065, 4));
  const mainBody = new THREE.Mesh(mainBodyGeo, matChassis);
  mainBody.position.y = 0.18;
  chassisGroup.add(mainBody);

  const faceplateGeo = tracker.trackGeo(bevelBox(THREE, 2.20, 0.02, 1.48, 0.015, 3));
  const faceplate = new THREE.Mesh(faceplateGeo, matFaceplate);
  faceplate.position.y = 0.365;
  chassisGroup.add(faceplate);
  tagTree(chassisGroup, 'chassis');
  deck.add(chassisGroup);

  // Recessed display + machined bezel frame with cutout hole
  const screenGroup = new THREE.Group();
  screenGroup.position.set(-0.42, 0.39, -0.10);
  const bezelShape = roundedRectShape(THREE, 1.18, 0.72, 0.065);
  bezelShape.holes.push(roundedRectPath(THREE, 1.02, 0.56, 0.032));
  const bezelGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.044, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.008, bevelThickness: 0.008,
  }));
  bezelGeo.center();
  const bezelMesh = new THREE.Mesh(bezelGeo, matChassis);
  bezelMesh.rotation.x = -Math.PI / 2;
  bezelMesh.position.y = 0.016;
  screenGroup.add(bezelMesh);

  const glassGeo = tracker.trackGeo(bevelBox(THREE, 1.03, 0.022, 0.57, 0.008, 2));
  const glassMesh = new THREE.Mesh(glassGeo, matScreen);
  glassMesh.position.y = 0.006;
  screenGroup.add(glassMesh);

  // Recessed audio meter bars (InstancedMesh)
  const barGeo = tracker.trackGeo(bevelBox(THREE, 0.055, 0.012, 0.16, 0.004, 1));
  const barItems = [];
  for (let i = 0; i < 10; i++) {
    const hScale = 0.45 + 0.55 * Math.sin((i + 1) * 0.55) ** 2;
    barItems.push({ x: -0.36 + i * 0.08, y: 0.017, z: 0.04, sz: hScale });
  }
  const meterBars = makeInstanced(THREE, barGeo, matLed, barItems, 'screen');
  screenGroup.add(meterBars);
  tagTree(screenGroup, 'screen');
  deck.add(screenGroup);

  // Rotary knurled dial (LatheGeometry + InstancedMesh flutes)
  const dialAssembly = new THREE.Group();
  dialAssembly.position.set(0.64, 0.39, 0.04);

  const collarGeo = lathePoints(THREE, tracker, [
    [0.34, 0.0], [0.405, 0.0], [0.405, 0.024], [0.388, 0.042], [0.352, 0.042], [0.34, 0.012],
  ], 40);
  const collarMesh = new THREE.Mesh(collarGeo, matAccent);
  dialAssembly.add(collarMesh);

  const dialRotor = new THREE.Group();
  dialAssembly.add(dialRotor);

  const knobGeo = lathePoints(THREE, tracker, [
    [0.001, 0.008], [0.31, 0.008], [0.33, 0.03], [0.318, 0.055],
    [0.335, 0.075], [0.335, 0.215], [0.312, 0.242], [0.245, 0.246],
    [0.145, 0.232], [0.001, 0.228],
  ], 44);
  const knobMesh = new THREE.Mesh(knobGeo, matChassis);
  dialRotor.add(knobMesh);

  // 36 knurling flutes seated mathematically around outer drum radius r = 0.335
  const fluteGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.135, 6));
  const fluteCount = 36;
  const fluteItems = [];
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    fluteItems.push({ x: Math.cos(a) * 0.335, y: 0.145, z: Math.sin(a) * 0.335, ry: -a });
  }
  const flutes = makeInstanced(THREE, fluteGeo, matAccent, fluteItems, 'dial');
  dialRotor.add(flutes);

  const indexGeo = tracker.trackGeo(bevelBox(THREE, 0.024, 0.016, 0.11, 0.005, 2));
  const indexMark = new THREE.Mesh(indexGeo, matAccent);
  indexMark.position.set(0, 0.244, -0.215);
  dialRotor.add(indexMark);

  tagTree(dialAssembly, 'dial');
  deck.add(dialAssembly);

  // Tactile transport buttons + status LED
  const controlsGroup = new THREE.Group();
  const btnGeo = tracker.trackGeo(bevelBox(THREE, 0.24, 0.052, 0.14, 0.022, 3));
  const btnWellGeo = tracker.trackGeo(new THREE.TorusGeometry(0.11, 0.014, 10, 24));
  for (let i = 0; i < 3; i++) {
    const bx = -0.78 + i * 0.35;
    const btn = new THREE.Mesh(btnGeo, matButton);
    btn.position.set(bx, 0.405, 0.46);
    controlsGroup.add(btn);
    const well = new THREE.Mesh(btnWellGeo, matAccent);
    well.rotation.x = Math.PI / 2;
    well.scale.set(1.18, 0.72, 1);
    well.position.set(bx, 0.391, 0.46);
    controlsGroup.add(well);
  }

  // LED bezel + dome cap (LatheGeometry, not SphereGeometry)
  const ledRingGeo = tracker.trackGeo(new THREE.TorusGeometry(0.036, 0.01, 10, 20));
  const ledRing = new THREE.Mesh(ledRingGeo, matAccent);
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.set(0.19, 0.394, -0.42);
  controlsGroup.add(ledRing);

  const ledDomeGeo = lathePoints(THREE, tracker, [
    [0.001, 0.022], [0.016, 0.020], [0.027, 0.012], [0.031, 0.0], [0.001, 0.0],
  ], 18);
  const ledDome = new THREE.Mesh(ledDomeGeo, matLed);
  ledDome.position.set(0.19, 0.392, -0.42);
  controlsGroup.add(ledDome);
  tagTree(controlsGroup, 'controls');
  deck.add(controlsGroup);

  // Rear I/O audio jacks (6.35mm TRS collars)
  const ioGroup = new THREE.Group();
  const jackCollarGeo = lathePoints(THREE, tracker, [
    [0.048, 0.0], [0.072, 0.0], [0.072, 0.028], [0.060, 0.036], [0.048, 0.036],
  ], 24);
  const jackCoreGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.032, 20));
  for (const jx of [-0.62, -0.34, 0.52]) {
    const jCollar = new THREE.Mesh(jackCollarGeo, matAccent);
    jCollar.rotation.x = -Math.PI / 2;
    jCollar.position.set(jx, 0.19, -0.815);
    ioGroup.add(jCollar);
    const jCore = new THREE.Mesh(jackCoreGeo, matRubber);
    jCore.rotation.x = -Math.PI / 2;
    jCore.position.set(jx, 0.19, -0.822);
    ioGroup.add(jCore);
  }
  tagTree(ioGroup, 'io');
  deck.add(ioGroup);

  // Contact shadow
  const shadow = contactShadow(THREE, 3.5, 2.6, 0.001, 0.85);
  tracker.trackDispose(() => shadow.dispose());
  root.add(shadow.mesh);

  const poseState = { dial: 0.25, tilt: 0.25 };
  let activeFinish = 'graphite';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(ELECTRONICS_FINISHES, 'graphite', finish);
    activeFinish = id;
    applyHex(matChassis, palette.chassis);
    applyHex(matFaceplate, palette.faceplate);
    applyHex(matAccent, palette.accent);
    applyHex(matScreen, palette.screen);
    applyHex(matLed, palette.led);
    applyEmissive(matLed, palette.led);
    applyHex(matRubber, palette.rubber);
    applyHex(matButton, palette.button);
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object') {
      if (pose.dial !== undefined) poseState.dial = clamp(pose.dial, 0, 1);
      if (pose.tilt !== undefined) poseState.tilt = clamp(pose.tilt, 0, 1);
    }
    dialRotor.rotation.y = (0.75 - poseState.dial * 1.5) * Math.PI;
    tiltPivot.rotation.x = poseState.tilt * 0.24;
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, body, 1.52);
  const parts = {
    chassis: chassisGroup,
    screen: screenGroup,
    dial: dialAssembly,
    controls: controlsGroup,
    io: ioGroup,
    feet,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(ELECTRONICS_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// 2. VESSEL — Artisan Fluted Bottle / Apothecary Lamp Vessel
// ---------------------------------------------------------------------------
const VESSEL_FINISHES = Object.freeze({
  amber: {
    body: 0x6f3619, collar: 0xc9a35d, cap: 0x4b301f, label: 0xe9e0d0, trim: 0xb78e46,
  },
  celadon: {
    body: 0x6d8377, collar: 0xcbd1d7, cap: 0x1f2226, label: 0xe2dcd0, trim: 0x9aa3ad,
  },
  obsidian: {
    body: 0x1e2128, collar: 0xc47d5a, cap: 0xc6b9a5, label: 0x2f343c, trim: 0xa96545,
  },
});

export function craftVessel(THREE, opts = {}) {
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-vessel';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const brushedTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 3079 }));
  const grainTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 8, seed: 4127 }));

  const matBody = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.body, roughness: 0.16, metalness: 0.05,
    clearcoat: 0.85, clearcoatRoughness: 0.12,
  });
  const matCollar = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.collar, roughness: 0.25, metalness: 0.90,
    bumpMap: brushedTex, bumpScale: 0.0025,
  });
  const matCap = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.cap, roughness: 0.56, metalness: 0.06,
    bumpMap: grainTex, bumpScale: 0.0035,
  });
  const matLabel = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.label, roughness: 0.86, metalness: 0.02,
    bumpMap: grainTex, bumpScale: 0.004,
  });
  const matTrim = makeMat(THREE, tracker, {
    color: VESSEL_FINISHES.amber.trim, roughness: 0.30, metalness: 0.84,
    bumpMap: brushedTex, bumpScale: 0.002,
  });
  const matCork = makeMat(THREE, tracker, {
    color: 0xa47c51, roughness: 0.90, metalness: 0.0,
    bumpMap: grainTex, bumpScale: 0.006,
  });

  // Profiled LatheGeometry vessel silhouette (y = 0 .. 1.72)
  const vesselGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.34, 0.0], [0.37, 0.025], [0.45, 0.065],
    [0.545, 0.20], [0.575, 0.42], [0.575, 1.04], [0.54, 1.24],
    [0.44, 1.38], [0.31, 1.48], [0.225, 1.56], [0.215, 1.72],
    [0.165, 1.72], [0.160, 1.62],
  ], 48);
  const vesselMesh = new THREE.Mesh(vesselGeo, matBody);
  tagTree(vesselMesh, 'body');
  bodyGroup.add(vesselMesh);

  // Sculpted vertical flutes around lower belly (LatheGeometry lozenge + InstancedMesh)
  const fluteGeo = lathePoints(THREE, tracker, [
    [0.001, -0.24], [0.018, -0.21], [0.024, -0.15], [0.024, 0.15], [0.018, 0.21], [0.001, 0.24],
  ], 10);
  const fluteCount = 24;
  const fluteItems = [];
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    // Embedded slightly into r = 0.575 wall so zero gaps occur around curve
    fluteItems.push({ x: Math.cos(a) * 0.568, y: 0.40, z: Math.sin(a) * 0.568, ry: -a });
  }
  const flutes = makeInstanced(THREE, fluteGeo, matBody, fluteItems, 'flutes');
  bodyGroup.add(flutes);

  // Wrap-around embossed label band + brass trim rings + front seal plaque
  const labelGroup = new THREE.Group();
  const labelBandGeo = lathePoints(THREE, tracker, [
    [0.572, 0.68], [0.586, 0.69], [0.586, 1.01], [0.572, 1.02],
  ], 48);
  const labelBand = new THREE.Mesh(labelBandGeo, matLabel);
  labelGroup.add(labelBand);

  const trimRingGeo = tracker.trackGeo(new THREE.TorusGeometry(0.584, 0.011, 10, 48));
  for (const ry of [0.685, 1.015]) {
    const ring = new THREE.Mesh(trimRingGeo, matTrim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    labelGroup.add(ring);
  }

  const plaqueGeo = tracker.trackGeo(bevelBox(THREE, 0.28, 0.16, 0.026, 0.010, 2));
  const plaque = new THREE.Mesh(plaqueGeo, matTrim);
  plaque.position.set(0, 0.85, 0.580);
  labelGroup.add(plaque);
  tagTree(labelGroup, 'label');
  bodyGroup.add(labelGroup);

  // Brushed metal neck collar + InstancedMesh perimeter micro-rivets
  const collarGroup = new THREE.Group();
  const collarGeo = lathePoints(THREE, tracker, [
    [0.295, 1.47], [0.315, 1.485], [0.275, 1.545], [0.258, 1.58],
    [0.258, 1.73], [0.242, 1.755], [0.205, 1.755], [0.195, 1.72],
  ], 40);
  const collarMesh = new THREE.Mesh(collarGeo, matCollar);
  collarGroup.add(collarMesh);

  const rivetGeo = lathePoints(THREE, tracker, [
    [0.001, 0.014], [0.012, 0.011], [0.016, 0.0], [0.001, 0.0],
  ], 10);
  const rivetItems = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rivetItems.push({
      x: Math.cos(a) * 0.255, y: 1.655, z: Math.sin(a) * 0.255,
      rx: Math.PI / 2, rz: -(a - Math.PI / 2),
    });
  }
  const collarRivets = makeInstanced(THREE, rivetGeo, matTrim, rivetItems, 'collar');
  collarGroup.add(collarRivets);
  tagTree(collarGroup, 'collar');
  bodyGroup.add(collarGroup);

  // Turned stopper/cap (articulated vertically via setPose({ capLift }))
  const capGroup = new THREE.Group();
  const corkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.155, 0.142, 0.24, 24));
  const corkMesh = new THREE.Mesh(corkGeo, matCork);
  corkMesh.position.y = 1.63;
  capGroup.add(corkMesh);

  const capGeo = lathePoints(THREE, tracker, [
    [0.001, 1.75], [0.24, 1.75], [0.255, 1.785], [0.23, 1.84],
    [0.275, 1.96], [0.325, 2.12], [0.305, 2.24], [0.22, 2.31], [0.001, 2.32],
  ], 40);
  const capMesh = new THREE.Mesh(capGeo, matCap);
  capGroup.add(capMesh);

  const crownDiscGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.15, 0.16, 0.022, 32));
  const crownDisc = new THREE.Mesh(crownDiscGeo, matCollar);
  crownDisc.position.y = 2.318;
  capGroup.add(crownDisc);

  tagTree(capGroup, 'cap');
  bodyGroup.add(capGroup);

  // Contact shadow
  const shadow = contactShadow(THREE, 2.1, 2.1, 0.001, 0.82);
  tracker.trackDispose(() => shadow.dispose());
  root.add(shadow.mesh);

  const poseState = { capLift: 0 };
  let activeFinish = 'amber';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(VESSEL_FINISHES, 'amber', finish);
    activeFinish = id;
    applyHex(matBody, palette.body);
    applyHex(matCollar, palette.collar);
    applyHex(matCap, palette.cap);
    applyHex(matLabel, palette.label);
    applyHex(matTrim, palette.trim);
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object' && pose.capLift !== undefined) {
      poseState.capLift = clamp(pose.capLift, 0, 1);
    }
    capGroup.position.y = poseState.capLift * 0.42;
    capGroup.rotation.y = poseState.capLift * 0.48;
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, bodyGroup, 1.38);
  const parts = {
    body: vesselMesh,
    flutes,
    label: labelGroup,
    collar: collarGroup,
    cap: capGroup,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(VESSEL_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// 3. LEATHER BAG — Vegetable-Tanned Heritage Briefcase / Satchel
// ---------------------------------------------------------------------------
const LEATHER_FINISHES = Object.freeze({
  cognac: {
    leather: 0x7a4222, trim: 0x572c14, hardware: 0xc9a152, stitch: 0xe6d8be,
  },
  espresso: {
    leather: 0x302019, trim: 0x4c1e1c, hardware: 0xa17c4a, stitch: 0xc9a87b,
  },
  olive: {
    leather: 0x454e39, trim: 0x6c3f24, hardware: 0x626973, stitch: 0xd9d2c1,
  },
});

export function craftLeatherBag(THREE, opts = {}) {
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-leather';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const grainTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 8, seed: 5231 }));
  const brushedTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 6143 }));

  const matLeather = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.leather, roughness: 0.64, metalness: 0.04,
    bumpMap: grainTex, bumpScale: 0.005,
  });
  const matTrim = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.trim, roughness: 0.56, metalness: 0.06,
    bumpMap: grainTex, bumpScale: 0.004,
  });
  const matHardware = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.hardware, roughness: 0.25, metalness: 0.90,
    bumpMap: brushedTex, bumpScale: 0.002,
  });
  const matStitch = makeMat(THREE, tracker, {
    color: LEATHER_FINISHES.cognac.stitch, roughness: 0.86, metalness: 0.0,
  });

  // Main satchel body + front bellows pocket (finished 2.24 x 1.44 x 0.62 resting on base studs at y = 0.025)
  const bagBodyGroup = new THREE.Group();
  const mainGeo = tracker.trackGeo(bevelBox(THREE, 2.06, 1.26, 0.62, 0.088, 4));
  const mainMesh = new THREE.Mesh(mainGeo, matLeather);
  mainMesh.position.set(0, 0.743, 0);
  bagBodyGroup.add(mainMesh);

  const pocketGeo = tracker.trackGeo(bevelBox(THREE, 1.80, 0.82, 0.14, 0.042, 3));
  const pocketMesh = new THREE.Mesh(pocketGeo, matLeather);
  pocketMesh.position.set(0, 0.53, 0.355);
  bagBodyGroup.add(pocketMesh);

  // Lower strap bases anchored cleanly onto front pocket
  const lowerStrapGeo = tracker.trackGeo(bevelBox(THREE, 0.124, 0.42, 0.032, 0.008, 2));
  for (const sx of [-0.66, 0.66]) {
    const strap = new THREE.Mesh(lowerStrapGeo, matTrim);
    strap.position.set(sx, 0.40, 0.425);
    bagBodyGroup.add(strap);
  }
  tagTree(bagBodyGroup, 'body');
  bodyGroup.add(bagBodyGroup);

  // Articulated curved leather flap (ExtrudeGeometry pivoted at rear spine)
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 1.46, -0.29);
  bodyGroup.add(flapPivot);

  // Cross-section in XY where X maps to +Z (forward) and Y maps to +Y (up) after rotation.y = -PI/2
  const flapShape = new THREE.Shape();
  flapShape.moveTo(0.0, 0.0);
  flapShape.quadraticCurveTo(0.36, 0.11, 0.66, 0.03);
  flapShape.quadraticCurveTo(0.74, 0.0, 0.74, -0.10);
  flapShape.lineTo(0.74, -0.70);
  flapShape.quadraticCurveTo(0.74, -0.75, 0.695, -0.75);
  flapShape.lineTo(0.695, -0.12);
  flapShape.quadraticCurveTo(0.69, -0.04, 0.62, -0.02);
  flapShape.quadraticCurveTo(0.34, 0.05, 0.0, -0.045);
  flapShape.closePath();

  const flapGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(flapShape, {
    depth: 2.22, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.018, bevelThickness: 0.018,
  }));
  // Center along extrusion Z (which becomes world X after rotateY)
  flapGeo.translate(0, 0, -1.11);
  flapGeo.rotateY(-Math.PI / 2);
  flapGeo.computeVertexNormals?.();

  const flapMesh = new THREE.Mesh(flapGeo, matLeather);
  flapPivot.add(flapMesh);

  // Upper strap tongues mounted onto flap front
  const upperStrapGeo = tracker.trackGeo(bevelBox(THREE, 0.115, 0.54, 0.028, 0.008, 2));
  for (const sx of [-0.66, 0.66]) {
    const tongue = new THREE.Mesh(upperStrapGeo, matTrim);
    tongue.position.set(sx, -0.50, 0.755);
    flapPivot.add(tongue);
  }

  // Front embossed leather brand patch (moves with flap)
  const patchGeo = tracker.trackGeo(bevelBox(THREE, 0.42, 0.20, 0.026, 0.010, 2));
  const patchMesh = new THREE.Mesh(patchGeo, matTrim);
  patchMesh.position.set(0, -0.44, 0.755);
  tagTree(patchMesh, 'patch');
  flapPivot.add(patchMesh);
  tagTree(flapPivot, 'flap');

  // Twin solid brass roller buckles
  const bucklesGroup = new THREE.Group();
  const buckleFrameShape = roundedRectShape(THREE, 0.19, 0.22, 0.032);
  buckleFrameShape.holes.push(roundedRectPath(THREE, 0.115, 0.145, 0.016));
  const buckleFrameGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(buckleFrameShape, {
    depth: 0.024, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.006, bevelThickness: 0.006,
  }));
  buckleFrameGeo.center();
  const rollerGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.145, 14));
  const prongGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.008, 0.006, 0.14, 8));

  for (const sx of [-0.66, 0.66]) {
    const b = new THREE.Group();
    b.position.set(sx, 0.62, 0.446);
    b.add(new THREE.Mesh(buckleFrameGeo, matHardware));
    const roller = new THREE.Mesh(rollerGeo, matHardware);
    roller.rotation.z = Math.PI / 2;
    roller.position.y = -0.072;
    b.add(roller);
    const prong = new THREE.Mesh(prongGeo, matHardware);
    prong.position.set(0, -0.01, 0.012);
    b.add(prong);
    bucklesGroup.add(b);
  }
  tagTree(bucklesGroup, 'buckles');
  bodyGroup.add(bucklesGroup);

  // Arched stitched leather handle (TubeGeometry) + brass D-ring anchors seated flush on spine
  const handleGroup = new THREE.Group();
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.52, 1.50, 0.02),
    new THREE.Vector3(-0.46, 1.76, 0.02),
    new THREE.Vector3(-0.20, 1.88, 0.02),
    new THREE.Vector3(0.20, 1.88, 0.02),
    new THREE.Vector3(0.46, 1.76, 0.02),
    new THREE.Vector3(0.52, 1.50, 0.02),
  ]);
  const handleGeo = tracker.trackGeo(new THREE.TubeGeometry(handleCurve, 36, 0.044, 14, false));
  handleGroup.add(new THREE.Mesh(handleGeo, matTrim));

  const ringGeo = tracker.trackGeo(new THREE.TorusGeometry(0.068, 0.016, 10, 22));
  const tabGeo = tracker.trackGeo(bevelBox(THREE, 0.15, 0.065, 0.18, 0.016, 2));
  for (const hx of [-0.52, 0.52]) {
    const ring = new THREE.Mesh(ringGeo, matHardware);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(hx, 1.515, 0.02);
    handleGroup.add(ring);
    const tab = new THREE.Mesh(tabGeo, matTrim);
    tab.position.set(hx, 1.475, 0.02);
    handleGroup.add(tab);
  }
  tagTree(handleGroup, 'handle');
  bodyGroup.add(handleGroup);

  // Saddle-stitching + brass rivets & base feet (InstancedMesh)
  const hardwareGroup = new THREE.Group();
  const stitchGeo = tracker.trackGeo(bevelBox(THREE, 0.036, 0.012, 0.014, 0.003, 1));
  const stitchItems = [];
  // Front pocket bottom & top horizontal stitch lines
  for (let i = 0; i < 24; i++) {
    const x = -0.86 + i * (1.72 / 23);
    stitchItems.push({ x, y: 0.145, z: 0.428, rz: 0.14 });
    stitchItems.push({ x, y: 0.935, z: 0.428, rz: 0.14 });
  }
  // Front pocket vertical stitch lines
  for (let i = 0; i < 10; i++) {
    const y = 0.19 + i * (0.70 / 9);
    stitchItems.push({ x: -0.89, y, z: 0.428, rz: Math.PI / 2 + 0.12 });
    stitchItems.push({ x: 0.89, y, z: 0.428, rz: Math.PI / 2 + 0.12 });
  }
  const stitches = makeInstanced(THREE, stitchGeo, matStitch, stitchItems, 'hardware');
  hardwareGroup.add(stitches);

  const rivetGeo = lathePoints(THREE, tracker, [
    [0.001, 0.022], [0.022, 0.018], [0.028, 0.006], [0.026, 0.0], [0.001, 0.0],
  ], 14);
  const rivetItems = [
    // Front pocket & strap stress rivets (pointing +Z)
    { x: -0.86, y: 0.90, z: 0.425, rx: Math.PI / 2 },
    { x: 0.86, y: 0.90, z: 0.425, rx: Math.PI / 2 },
    { x: -0.66, y: 0.24, z: 0.438, rx: Math.PI / 2 },
    { x: 0.66, y: 0.24, z: 0.438, rx: Math.PI / 2 },
    // Handle anchor top rivets (pointing +Y)
    { x: -0.52, y: 1.505, z: 0.08 },
    { x: -0.52, y: 1.505, z: -0.04 },
    { x: 0.52, y: 1.505, z: 0.08 },
    { x: 0.52, y: 1.505, z: -0.04 },
    // 4 brass base feet studs (pointing -Y, seated on ground y = 0)
    { x: -0.84, y: 0.03, z: 0.20, rx: Math.PI },
    { x: 0.84, y: 0.03, z: 0.20, rx: Math.PI },
    { x: -0.84, y: 0.03, z: -0.20, rx: Math.PI },
    { x: 0.84, y: 0.03, z: -0.20, rx: Math.PI },
  ];
  const rivets = makeInstanced(THREE, rivetGeo, matHardware, rivetItems, 'hardware');
  hardwareGroup.add(rivets);
  tagTree(hardwareGroup, 'hardware');
  bodyGroup.add(hardwareGroup);

  // Contact shadow
  const shadow = contactShadow(THREE, 3.3, 1.8, 0.001, 0.85);
  tracker.trackDispose(() => shadow.dispose());
  root.add(shadow.mesh);

  const poseState = { flap: 0 };
  let activeFinish = 'cognac';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(LEATHER_FINISHES, 'cognac', finish);
    activeFinish = id;
    applyHex(matLeather, palette.leather);
    applyHex(matTrim, palette.trim);
    applyHex(matHardware, palette.hardware);
    applyHex(matStitch, palette.stitch);
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object' && pose.flap !== undefined) {
      poseState.flap = clamp(pose.flap, 0, 1);
    }
    flapPivot.rotation.x = -poseState.flap * 1.15;
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, bodyGroup, 1.56);
  const parts = {
    body: bagBodyGroup,
    flap: flapPivot,
    patch: patchMesh,
    buckles: bucklesGroup,
    handle: handleGroup,
    hardware: hardwareGroup,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(LEATHER_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// 4. KEYDECK — 65% CNC Mechanical Keyboard
// ---------------------------------------------------------------------------
const KEYDECK_FINISHES = Object.freeze({
  anodized: {
    case: 0x232d3d, plate: 0x1a1e25, weight: 0xcfa658,
    alpha: 0xe8e2d6, mod: 0x3d4d64, rubber: 0x15171b,
  },
  sand: {
    case: 0xc9bba5, plate: 0x394036, weight: 0x805e3b,
    alpha: 0xf1ece2, mod: 0xaa4f36, rubber: 0x2a2723,
  },
  stealth: {
    case: 0x1b1d23, plate: 0x111318, weight: 0xc9d0d9,
    alpha: 0x2d323a, mod: 0xd55b28, rubber: 0x121316,
  },
});

export function craftKeydeck(THREE, opts = {}) {
  const tracker = createResourceTracker();
  const root = new THREE.Group();
  root.name = 'archetype-keydeck';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const brushedTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'brushed', size: 128, repeat: 4, seed: 7309 }));
  const grainTex = tracker.trackTex(surfaceTextures(THREE, { kind: 'grain', size: 128, repeat: 6, seed: 8419 }));

  const matCase = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.case, roughness: 0.30, metalness: 0.78,
    bumpMap: brushedTex, bumpScale: 0.0025,
  });
  const matPlate = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.plate, roughness: 0.44, metalness: 0.58,
  });
  const matWeight = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.weight, roughness: 0.23, metalness: 0.92,
    bumpMap: brushedTex, bumpScale: 0.002,
  });
  const matAlpha = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.alpha, roughness: 0.68, metalness: 0.02,
    bumpMap: grainTex, bumpScale: 0.003,
  });
  const matMod = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.mod, roughness: 0.62, metalness: 0.04,
    bumpMap: grainTex, bumpScale: 0.003,
  });
  const matRubber = makeMat(THREE, tracker, {
    color: KEYDECK_FINISHES.anodized.rubber, roughness: 0.88, metalness: 0.0,
  });

  // 6.5 degree typing wedge profile extruded along X
  const typingAngle = 0.114; // ~6.5 deg
  const caseGroup = new THREE.Group();

  const wedgeShape = new THREE.Shape();
  // In local XY before rotateY(-PI/2): X maps to +Z (front = +0.52, rear = -0.52), Y = height
  wedgeShape.moveTo(-0.52, 0.024);
  wedgeShape.lineTo(0.52, 0.024);
  wedgeShape.lineTo(0.52, 0.155);
  wedgeShape.lineTo(-0.52, 0.275);
  wedgeShape.closePath();

  const wedgeGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 2.82, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.024, bevelThickness: 0.024,
  }));
  wedgeGeo.translate(0, 0, -1.41);
  wedgeGeo.rotateY(-Math.PI / 2);
  wedgeGeo.computeVertexNormals?.();
  caseGroup.add(new THREE.Mesh(wedgeGeo, matCase));

  // Angled top deck frame (ExtrudeGeometry with rectangular inner cutout) + switch plate
  const deckPlane = new THREE.Group();
  deckPlane.position.set(0, 0.215, 0);
  deckPlane.rotation.x = typingAngle;
  bodyGroup.add(deckPlane);

  const frameShape = roundedRectShape(THREE, 2.82, 1.04, 0.045);
  frameShape.holes.push(roundedRectPath(THREE, 2.66, 0.88, 0.020));
  const frameGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.055, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.010, bevelThickness: 0.010,
  }));
  frameGeo.center();
  const frameMesh = new THREE.Mesh(frameGeo, matCase);
  frameMesh.rotation.x = -Math.PI / 2;
  frameMesh.position.y = 0.042;
  deckPlane.add(frameMesh);

  const plateGeo = tracker.trackGeo(bevelBox(THREE, 2.67, 0.022, 0.89, 0.008, 2));
  const plateMesh = new THREE.Mesh(plateGeo, matPlate);
  plateMesh.position.y = 0.015;
  deckPlane.add(plateMesh);
  tagTree(caseGroup, 'case');
  tagTree(frameMesh, 'case');
  tagTree(plateMesh, 'case');
  bodyGroup.add(caseGroup);

  // Rear solid brass weight bar + recessed USB-C port collar
  const weightGroup = new THREE.Group();
  const weightGeo = tracker.trackGeo(bevelBox(THREE, 2.18, 0.135, 0.12, 0.020, 3));
  const weightMesh = new THREE.Mesh(weightGeo, matWeight);
  weightMesh.position.set(0, 0.165, -0.505);
  weightGroup.add(weightMesh);

  const usbShape = roundedRectShape(THREE, 0.14, 0.058, 0.024);
  usbShape.holes.push(roundedRectPath(THREE, 0.092, 0.028, 0.012));
  const usbGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(usbShape, {
    depth: 0.025, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.004, bevelThickness: 0.004,
  }));
  usbGeo.center();
  const usbCollar = new THREE.Mesh(usbGeo, matWeight);
  usbCollar.position.set(-0.92, 0.175, -0.545);
  weightGroup.add(usbCollar);
  tagTree(weightGroup, 'weight');
  bodyGroup.add(weightGroup);

  // 65% sculpted keycap matrix (2 InstancedMeshes: alphas + modifiers)
  const keycapsGroup = new THREE.Group();
  deckPlane.add(keycapsGroup);

  const pitch = 0.172;
  // bevelBox adds 2*r to W/H -> finished 1u keycap is 0.148 x 0.086 x 0.148
  const keyGeo = tracker.trackGeo(bevelBox(THREE, 0.116, 0.054, 0.148, 0.016, 2));
  // Exact 15u-per-row 65% layout (top-right 1u reserved for rotary knob)
  const rows = [
    [
      [1, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1, 0], [2, 1],
    ], // 14u + 1u knob = 15u
    [
      [1.5, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1.5, 1], [1, 1],
    ], // 15u
    [
      [1.75, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1, 0], [2.25, 1], [1, 1],
    ], // 15u
    [
      [2.25, 1], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0],
      [1, 0], [1, 0], [1, 0], [1.75, 1], [1, 1], [1, 1],
    ], // 15u
    [
      [1.25, 1], [1.25, 1], [1.25, 1], [6.25, 0], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1],
    ], // 15u
  ];

  const alphaItems = [];
  const modItems = [];
  const startX = -15 * pitch * 0.5;
  const startZ = -4 * pitch * 0.5;

  for (let r = 0; r < rows.length; r++) {
    let cursor = 0;
    const z = startZ + r * pitch;
    for (const [u, isMod] of rows[r]) {
      const cx = startX + (cursor + u * 0.5) * pitch;
      const sx = (u * pitch - 0.022) / 0.148;
      const item = { x: cx, y: 0.068, z, sx, sy: 1, sz: 1 };
      if (isMod) modItems.push(item);
      else alphaItems.push(item);
      cursor += u;
    }
  }

  const alphaKeys = makeInstanced(THREE, keyGeo, matAlpha, alphaItems, 'keycaps');
  const modKeys = makeInstanced(THREE, keyGeo, matMod, modItems, 'keycaps');
  keycapsGroup.add(alphaKeys, modKeys);
  tagTree(keycapsGroup, 'keycaps');

  // Top-right machined rotary encoder knob (LatheGeometry)
  const knobGroup = new THREE.Group();
  knobGroup.position.set(startX + 14.5 * pitch, 0.026, startZ);
  deckPlane.add(knobGroup);

  const knobCollarGeo = tracker.trackGeo(new THREE.TorusGeometry(0.072, 0.008, 10, 24));
  const knobCollar = new THREE.Mesh(knobCollarGeo, matPlate);
  knobCollar.rotation.x = Math.PI / 2;
  knobCollar.position.y = 0.006;
  knobGroup.add(knobCollar);

  const knobGeo = lathePoints(THREE, tracker, [
    [0.001, 0.0], [0.064, 0.0], [0.068, 0.015], [0.068, 0.095],
    [0.060, 0.108], [0.042, 0.106], [0.001, 0.102],
  ], 32);
  const knobRotor = new THREE.Mesh(knobGeo, matWeight);
  knobGroup.add(knobRotor);
  tagTree(knobGroup, 'knob');

  // Silicone desk skids (InstancedMesh) seated flush on y = 0..0.024
  const skidGeo = tracker.trackGeo(bevelBox(THREE, 0.52, 0.014, 0.11, 0.005, 2));
  const skids = makeInstanced(THREE, skidGeo, matRubber, [
    { x: -0.96, y: 0.012, z: 0.36 },
    { x: 0.96, y: 0.012, z: 0.36 },
    { x: -0.96, y: 0.012, z: -0.36 },
    { x: 0.96, y: 0.012, z: -0.36 },
  ], 'skids');
  bodyGroup.add(skids);

  // Contact shadow
  const shadow = contactShadow(THREE, 3.8, 1.9, 0.001, 0.84);
  tracker.trackDispose(() => shadow.dispose());
  root.add(shadow.mesh);

  const poseState = { press: 0, knob: 0 };
  let activeFinish = 'anodized';

  function setFinish(finish) {
    const { id, palette } = resolvePalette(KEYDECK_FINISHES, 'anodized', finish);
    activeFinish = id;
    applyHex(matCase, palette.case);
    applyHex(matPlate, palette.plate);
    applyHex(matWeight, palette.weight);
    applyHex(matAlpha, palette.alpha);
    applyHex(matMod, palette.mod);
    applyHex(matRubber, palette.rubber);
    return activeFinish;
  }

  function setPose(pose = {}) {
    if (pose && typeof pose === 'object') {
      if (pose.press !== undefined) poseState.press = clamp(pose.press, 0, 1);
      if (pose.knob !== undefined) poseState.knob = clamp(pose.knob, 0, 1);
    }
    keycapsGroup.position.y = -poseState.press * 0.028;
    knobRotor.rotation.y = -(poseState.knob * Math.PI * 2 + poseState.press * 0.6);
    return { ...poseState };
  }

  if (opts.finish) setFinish(opts.finish);
  setPose(opts.pose);

  const radius = computeProductRadius(THREE, bodyGroup, 1.62);
  const parts = {
    case: caseGroup,
    weight: weightGroup,
    keycaps: keycapsGroup,
    knob: knobGroup,
    skids,
  };

  return {
    root,
    radius,
    parts,
    finishes: Object.keys(KEYDECK_FINISHES),
    setFinish,
    setPose,
    dispose: tracker.dispose,
  };
}

// ---------------------------------------------------------------------------
// Preset registry & factory
// ---------------------------------------------------------------------------
export const MODEL_PRESETS = Object.freeze({
  electronics: Object.freeze({
    id: 'electronics',
    label: 'Consola Audio CNC',
    category: 'electronics',
    finishes: Object.freeze(Object.keys(ELECTRONICS_FINISHES)),
    defaultFinish: 'graphite',
    poses: Object.freeze(['dial', 'tilt']),
    build: craftElectronics,
  }),
  vessel: Object.freeze({
    id: 'vessel',
    label: 'Frasco / Lámpara Artesanal',
    category: 'craft',
    finishes: Object.freeze(Object.keys(VESSEL_FINISHES)),
    defaultFinish: 'amber',
    poses: Object.freeze(['capLift']),
    build: craftVessel,
  }),
  leather: Object.freeze({
    id: 'leather',
    label: 'Maletín de Cuero Vegetal',
    category: 'leather',
    finishes: Object.freeze(Object.keys(LEATHER_FINISHES)),
    defaultFinish: 'cognac',
    poses: Object.freeze(['flap']),
    build: craftLeatherBag,
  }),
  keydeck: Object.freeze({
    id: 'keydeck',
    label: 'Teclado Mecánico 65% CNC',
    category: 'hardware',
    finishes: Object.freeze(Object.keys(KEYDECK_FINISHES)),
    defaultFinish: 'anodized',
    poses: Object.freeze(['press', 'knob']),
    build: craftKeydeck,
  }),
});

export function createArchetype(THREE, name = 'electronics', opts = {}) {
  const key = String(name || '').trim().toLowerCase();
  const preset = MODEL_PRESETS[key];
  if (!preset) {
    throw new Error(`Arquetipo 3D desconocido: "${name}". Disponibles: ${Object.keys(MODEL_PRESETS).join(', ')}`);
  }
  return preset.build(THREE, opts);
}
