// Modelos 3D PBR esculpidos para los 9 productos de Mystic Leather (3DWEB).
import {
  bevelBox,
  latheProfile,
  extrudeProfile,
  tubeArc,
  instanceTransforms,
  pbrMaterial,
  contactShadow,
} from './3dweb/studio-3d.mjs';
import { craftLeatherBag } from './3dweb/models-3d.mjs';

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
    },
    dispose() {
      for (const fn of extra) fn();
      extra.clear();
    },
  };
}

function addShadow(THREE, root, tracker, w = 2.8, d = 1.8) {
  const shadow = contactShadow(THREE, w, d, 0.001, 0.82);
  tracker.track(() => shadow.dispose());
  root.add(shadow.mesh);
}

// 1. Maletín de ejecutivo (2 compartimientos con cierre, color café)
function buildMaletin(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-maletin';
  const tracker = makeTracker();

  const matCuero = pbrMaterial(THREE, 'leather', { color: 0x693a20, roughness: 0.56 });
  const matRibete = pbrMaterial(THREE, 'leather', { color: 0x432211, roughness: 0.48 });
  const matMetal = pbrMaterial(THREE, 'brushedMetal', { color: 0x3b3e45, roughness: 0.28, metalness: 0.88 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xd9c3a3, roughness: 0.85, texture: false });

  // Dos compartimientos principales biselados
  const cuerpo = new THREE.Group();
  const comp1 = new THREE.Mesh(bevelBox(THREE, 2.15, 1.38, 0.30, 0.075, 4), matCuero);
  comp1.position.set(0, 0.72, -0.16);
  const comp2 = new THREE.Mesh(bevelBox(THREE, 2.15, 1.38, 0.30, 0.075, 4), matCuero);
  comp2.position.set(0, 0.72, 0.16);
  cuerpo.add(comp1, comp2);

  // Bolsillo frontal diagonal/con cierre
  const bolsillo = new THREE.Mesh(bevelBox(THREE, 1.82, 0.84, 0.10, 0.036, 3), matRibete);
  bolsillo.position.set(0, 0.52, 0.33);
  cuerpo.add(bolsillo);
  tagPart(cuerpo, 'compartimientos');
  root.add(cuerpo);

  // Cierres superiores y frontal con tiradores
  const cierres = new THREE.Group();
  for (const z of [-0.16, 0.16]) {
    const riel = new THREE.Mesh(bevelBox(THREE, 1.86, 0.045, 0.05, 0.012, 2), matMetal);
    riel.position.set(0, 1.42, z);
    const tirador = new THREE.Mesh(bevelBox(THREE, 0.11, 0.055, 0.035, 0.01, 2), matMetal);
    tirador.position.set(0.75, 1.43, z + 0.025);
    cierres.add(riel, tirador);
  }
  const cierreFrontal = new THREE.Mesh(bevelBox(THREE, 1.48, 0.04, 0.035, 0.01, 2), matMetal);
  cierreFrontal.position.set(0, 0.88, 0.385);
  const tiradorFrontal = new THREE.Mesh(bevelBox(THREE, 0.09, 0.045, 0.03, 0.008, 2), matMetal);
  tiradorFrontal.position.set(-0.56, 0.88, 0.405);
  cierres.add(cierreFrontal, tiradorFrontal);
  tagPart(cierres, 'cierres');
  root.add(cierres);

  // Asas dobles arqueadas + argollas
  const asas = new THREE.Group();
  for (const z of [-0.13, 0.13]) {
    const arco = new THREE.Mesh(
      tubeArc(THREE, [[-0.46, 1.40, z], [-0.36, 1.74, z], [0, 1.84, z], [0.36, 1.74, z], [0.46, 1.40, z]], {
        radius: 0.042, tubular: 32, radial: 12,
      }),
      matRibete
    );
    asas.add(arco);
  }
  const argollaGeo = new THREE.TorusGeometry(0.06, 0.016, 10, 20);
  const argollas = instanceTransforms(THREE, argollaGeo, matMetal, [
    [-0.46, 1.42, -0.13, 0, Math.PI / 2, 0],
    [0.46, 1.42, -0.13, 0, Math.PI / 2, 0],
    [-0.46, 1.42, 0.13, 0, Math.PI / 2, 0],
    [0.46, 1.42, 0.13, 0, Math.PI / 2, 0],
  ], { partId: 'asas' });
  asas.add(argollas);
  tagPart(asas, 'asas');
  root.add(asas);

  // Costuras y topes de base instanciados
  const puntadaGeo = bevelBox(THREE, 0.038, 0.012, 0.012, 0.003, 1);
  const puntadas = [];
  for (let i = 0; i < 20; i++) {
    const x = -0.82 + i * (1.64 / 19);
    puntadas.push([x, 0.13, 0.382], [x, 0.92, 0.382]);
  }
  root.add(instanceTransforms(THREE, puntadaGeo, matCostura, puntadas, { partId: 'costuras' }));

  const topeGeo = latheProfile(THREE, [[0.001, 0], [0.035, 0], [0.03, 0.025], [0.001, 0.025]], { segments: 14 });
  root.add(instanceTransforms(THREE, topeGeo, matMetal, [
    [-0.85, 0, 0.22], [0.85, 0, 0.22], [-0.85, 0, -0.22], [0.85, 0, -0.22],
  ], { partId: 'base' }));

  addShadow(THREE, root, tracker, 3.0, 1.6);
  return {
    root,
    partLabels: {
      compartimientos: 'Doble compartimiento amplio en cuero café',
      cierres: 'Cierres metálicos reforzados en ambos compartimientos',
      asas: 'Asas dobles redondeadas con argollas metálicas',
      costuras: 'Costuras perimetrales de alta resistencia',
      base: 'Topes metálicos protectores en la base',
    },
    dispose: tracker.dispose,
  };
}

// 2. Colección de pulseras (cuero y piedras naturales)
function buildPulseras(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-pulseras';
  const tracker = makeTracker();

  const matCafe = pbrMaterial(THREE, 'leather', { color: 0x7b4523, roughness: 0.58 });
  const matNegro = pbrMaterial(THREE, 'leather', { color: 0x241d1b, roughness: 0.52 });
  const matTostado = pbrMaterial(THREE, 'leather', { color: 0xa66b38, roughness: 0.62 });
  const matPiedra = pbrMaterial(THREE, 'ceramic', { color: 0x3b6e6c, roughness: 0.22, clearcoat: 0.8 });
  const matAmbar = pbrMaterial(THREE, 'ceramic', { color: 0xc2772c, roughness: 0.18, clearcoat: 0.85 });
  const matLaton = pbrMaterial(THREE, 'brushedMetal', { color: 0xc9a152, roughness: 0.25, metalness: 0.9 });

  // Exhibidor / rodillo artesanal de madera oscura
  const soporte = new THREE.Group();
  const baseMadera = new THREE.Mesh(bevelBox(THREE, 1.9, 0.12, 0.72, 0.03, 3), pbrMaterial(THREE, 'wood', { color: 0x4b2f1e }));
  baseMadera.position.set(0, 0.06, 0);
  const barra = new THREE.Mesh(
    latheProfile(THREE, [[0.001, -0.82], [0.22, -0.82], [0.22, 0.82], [0.001, 0.82]], { segments: 28 }),
    pbrMaterial(THREE, 'wood', { color: 0x5d3b27 })
  );
  barra.rotation.z = Math.PI / 2;
  barra.position.set(0, 0.58, 0);
  soporte.add(baseMadera, barra);
  tagPart(soporte, 'soporte');
  root.add(soporte);

  // 3 pulseras de cuero con distintos diseños
  const pulseraGeo = new THREE.TorusGeometry(0.32, 0.058, 16, 40);
  const p1 = new THREE.Mesh(pulseraGeo, matCafe);
  p1.rotation.y = Math.PI / 2;
  p1.position.set(-0.50, 0.58, 0);
  tagPart(p1, 'cuero');

  const p2 = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.048, 16, 40), matNegro);
  p2.rotation.y = Math.PI / 2;
  p2.position.set(0, 0.58, 0);
  tagPart(p2, 'cuero');

  const p3 = new THREE.Mesh(pulseraGeo, matTostado);
  p3.rotation.y = Math.PI / 2;
  p3.position.set(0.50, 0.58, 0);
  tagPart(p3, 'cuero');
  root.add(p1, p2, p3);

  // Cuentas de piedras naturales instanciadas alrededor de la pulsera central y lateral
  const cuentaGeo = latheProfile(THREE, [
    [0.001, -0.055], [0.052, -0.032], [0.064, 0], [0.052, 0.032], [0.001, 0.055],
  ], { segments: 18 });
  const cuentasTurquesa = [];
  const cuentasAmbar = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const y = 0.58 + Math.sin(ang) * 0.35;
    const z = Math.cos(ang) * 0.35;
    cuentasTurquesa.push([0, y, z, ang, 0, 0]);
    if (i % 2 === 0) cuentasAmbar.push([-0.50, 0.58 + Math.sin(ang) * 0.34, Math.cos(ang) * 0.34, ang, 0, 0]);
  }
  root.add(instanceTransforms(THREE, cuentaGeo, matPiedra, cuentasTurquesa, { partId: 'piedras' }));
  root.add(instanceTransforms(THREE, cuentaGeo, matAmbar, cuentasAmbar, { partId: 'piedras' }));

  // Broches metálicos
  const brocheGeo = bevelBox(THREE, 0.09, 0.05, 0.05, 0.012, 2);
  root.add(instanceTransforms(THREE, brocheGeo, matLaton, [
    [-0.50, 0.90, 0.06], [0, 0.91, 0.06], [0.50, 0.90, 0.06],
  ], { partId: 'broches' }));

  addShadow(THREE, root, tracker, 2.5, 1.3);
  return {
    root,
    partLabels: {
      cuero: 'Pulseras en cuero natural trenzado y liso',
      piedras: 'Cuentas pulidas de piedras naturales',
      broches: 'Broches metálicos de ajuste firme',
      soporte: 'Exhibidor artesanal de la colección',
    },
    dispose: tracker.dispose,
  };
}

// 3. Chaleco Táctico de Cuero (arnés/chaleco de caza)
function buildAjustador(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-ajustador';
  const tracker = makeTracker();

  const matCuero = pbrMaterial(THREE, 'leather', { color: 0x5c3622, roughness: 0.6 });
  const matCorrea = pbrMaterial(THREE, 'leather', { color: 0x3a2115, roughness: 0.52 });
  const matMetal = pbrMaterial(THREE, 'brushedMetal', { color: 0xb78f48, roughness: 0.28, metalness: 0.9 });

  // Panel pectoral / dorsal esculpido
  const chaleco = new THREE.Group();
  const pecho = new THREE.Mesh(bevelBox(THREE, 1.24, 1.12, 0.22, 0.065, 3), matCuero);
  pecho.position.set(0, 0.80, 0);
  chaleco.add(pecho);

  // Tirantes superiores en arco
  for (const sx of [-0.36, 0.36]) {
    const tirante = new THREE.Mesh(
      tubeArc(THREE, [[sx, 1.28, 0.09], [sx * 1.05, 1.56, 0], [sx, 1.28, -0.09]], {
        radius: 0.065, tubular: 24, radial: 10,
      }),
      matCorrea
    );
    chaleco.add(tirante);
  }
  tagPart(chaleco, 'arnés');
  root.add(chaleco);

  // Bolsillos tácticos frontales con solapa
  const bolsillos = new THREE.Group();
  for (const sx of [-0.34, 0.34]) {
    const bolsa = new THREE.Mesh(bevelBox(THREE, 0.42, 0.44, 0.14, 0.032, 3), matCorrea);
    bolsa.position.set(sx, 0.56, 0.16);
    const solapa = new THREE.Mesh(bevelBox(THREE, 0.44, 0.18, 0.16, 0.025, 2), matCuero);
    solapa.position.set(sx, 0.74, 0.17);
    bolsillos.add(bolsa, solapa);
  }
  tagPart(bolsillos, 'bolsillos');
  root.add(bolsillos);

  // Correas laterales de ajuste y hebillas
  const correas = new THREE.Group();
  for (const y of [0.55, 0.92]) {
    const cinta = new THREE.Mesh(bevelBox(THREE, 1.44, 0.10, 0.28, 0.02, 2), matCorrea);
    cinta.position.set(0, y, 0);
    correas.add(cinta);
  }
  const hebillaGeo = bevelBox(THREE, 0.13, 0.14, 0.04, 0.014, 2);
  correas.add(instanceTransforms(THREE, hebillaGeo, matMetal, [
    [-0.34, 0.66, 0.25], [0.34, 0.66, 0.25], [-0.36, 1.24, 0.12], [0.36, 1.24, 0.12],
  ], { partId: 'hebillas' }));
  tagPart(correas, 'hebillas');
  root.add(correas);

  // Remaches metálicos de refuerzo
  const remacheGeo = latheProfile(THREE, [[0.001, 0.02], [0.024, 0.015], [0.026, 0], [0.001, 0]], { segments: 12 });
  root.add(instanceTransforms(THREE, remacheGeo, matMetal, [
    [-0.50, 0.92, 0.15, Math.PI / 2, 0, 0],
    [0.50, 0.92, 0.15, Math.PI / 2, 0, 0],
    [-0.50, 0.55, 0.15, Math.PI / 2, 0, 0],
    [0.50, 0.55, 0.15, Math.PI / 2, 0, 0],
  ], { partId: 'hebillas' }));

  addShadow(THREE, root, tracker, 2.2, 1.2);
  return {
    root,
    partLabels: {
      arnés: 'Cuerpo y tirantes ergonómicos en cuero grueso',
      bolsillos: 'Bolsillos frontales tácticos con solapa de resguardo',
      hebillas: 'Hebillas metálicas y remaches de refuerzo',
    },
    dispose: tracker.dispose,
  };
}

// 4. Maletín Chocolate (usa craftLeatherBag de 3DWEB en acabado espresso)
function buildBolsoChocolate(THREE) {
  const bag = craftLeatherBag(THREE, { finish: 'espresso' });
  return {
    root: bag.root,
    setPose: bag.setPose,
    partLabels: {
      body: 'Cuerpo en cuero color chocolate con bolsillo frontal',
      flap: 'Solapa curva moldeada con costura perimetral',
      patch: 'Sello frontal Mystic Leather',
      buckles: 'Broches y hebillas dobles de latón',
      handle: 'Asa superior cosida con argollas D',
      hardware: 'Costura talabartera y remaches en base',
    },
    dispose: bag.dispose,
  };
}

// 5. Banano (2 compartimientos con cierre)
function buildBanano(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-banano';
  const tracker = makeTracker();

  const matCuero = pbrMaterial(THREE, 'leather', { color: 0x543120, roughness: 0.58 });
  const matRibete = pbrMaterial(THREE, 'leather', { color: 0x351e13, roughness: 0.48 });
  const matMetal = pbrMaterial(THREE, 'brushedMetal', { color: 0xc29e57, roughness: 0.24, metalness: 0.9 });

  // Cuerpo curvo ergonómico (ExtrudeGeometry)
  const cuerpoShape = new THREE.Shape();
  cuerpoShape.moveTo(-0.92, -0.10);
  cuerpoShape.quadraticCurveTo(0, 0.28, 0.92, -0.10);
  cuerpoShape.quadraticCurveTo(0.86, 0.34, 0.55, 0.44);
  cuerpoShape.quadraticCurveTo(0, 0.56, -0.55, 0.44);
  cuerpoShape.quadraticCurveTo(-0.86, 0.34, -0.92, -0.10);

  const cuerpoGeo = extrudeProfile(THREE, cuerpoShape, { depth: 0.54, bevel: 0.055, segments: 4, center: true });
  cuerpoGeo.rotateX(Math.PI / 2);
  const cuerpo = new THREE.Mesh(cuerpoGeo, matCuero);
  cuerpo.position.set(0, 0.46, 0.04);
  tagPart(cuerpo, 'compartimientos');
  root.add(cuerpo);

  // Segundo compartimiento frontal
  const bolsillo = new THREE.Mesh(bevelBox(THREE, 1.18, 0.40, 0.16, 0.045, 3), matRibete);
  bolsillo.position.set(0, 0.42, 0.32);
  tagPart(bolsillo, 'compartimientos');
  root.add(bolsillo);

  // 2 cierres metálicos
  const cierres = new THREE.Group();
  const c1 = new THREE.Mesh(bevelBox(THREE, 1.24, 0.04, 0.04, 0.01, 2), matMetal);
  c1.position.set(0, 0.72, 0.16);
  const c2 = new THREE.Mesh(bevelBox(THREE, 0.96, 0.036, 0.036, 0.01, 2), matMetal);
  c2.position.set(0, 0.55, 0.40);
  const tir1 = new THREE.Mesh(bevelBox(THREE, 0.08, 0.04, 0.03, 0.008, 2), matMetal);
  tir1.position.set(0.45, 0.72, 0.19);
  const tir2 = new THREE.Mesh(bevelBox(THREE, 0.08, 0.04, 0.03, 0.008, 2), matMetal);
  tir2.position.set(-0.35, 0.55, 0.43);
  cierres.add(c1, c2, tir1, tir2);
  tagPart(cierres, 'cierres');
  root.add(cierres);

  // Correa envolvente y hebilla
  const correa = new THREE.Mesh(
    tubeArc(THREE, [
      [-0.82, 0.46, -0.02], [-1.05, 0.46, -0.35], [-0.55, 0.46, -0.78],
      [0, 0.46, -0.88], [0.55, 0.46, -0.78], [1.05, 0.46, -0.35], [0.82, 0.46, -0.02],
    ], { radius: 0.055, tubular: 36, radial: 10 }),
    matRibete
  );
  const hebilla = new THREE.Mesh(bevelBox(THREE, 0.22, 0.14, 0.06, 0.015, 2), matMetal);
  hebilla.position.set(0, 0.46, -0.88);
  const correaGroup = new THREE.Group();
  correaGroup.add(correa, hebilla);
  tagPart(correaGroup, 'correa');
  root.add(correaGroup);

  addShadow(THREE, root, tracker, 2.5, 1.8);
  return {
    root,
    partLabels: {
      compartimientos: 'Cuerpo ergonómico con 2 compartimientos en cuero',
      cierres: 'Cierres metálicos independientes',
      correa: 'Correa ajustable con hebilla metálica',
    },
    dispose: tracker.dispose,
  };
}

// 6. Cartera (cuero color rojo)
function buildCartera(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-cartera';
  const tracker = makeTracker();

  const matRojo = pbrMaterial(THREE, 'leather', { color: 0x8f1d24, roughness: 0.48 });
  const matRojoOscuro = pbrMaterial(THREE, 'leather', { color: 0x611116, roughness: 0.54 });
  const matOro = pbrMaterial(THREE, 'brushedMetal', { color: 0xd4af5a, roughness: 0.22, metalness: 0.92 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xf0d8c8, roughness: 0.85, texture: false });

  // Silueta trapecio elegante de cartera
  const trapecio = new THREE.Shape();
  trapecio.moveTo(-0.88, -0.58);
  trapecio.lineTo(0.88, -0.58);
  trapecio.lineTo(0.76, 0.58);
  trapecio.lineTo(-0.76, 0.58);
  trapecio.closePath();

  const cuerpoGeo = extrudeProfile(THREE, trapecio, { depth: 0.46, bevel: 0.055, segments: 4, center: true });
  const cuerpo = new THREE.Mesh(cuerpoGeo, matRojo);
  cuerpo.position.set(0, 0.68, 0);
  tagPart(cuerpo, 'cuerpo');
  root.add(cuerpo);

  // Solapa frontal con broche dorado
  const solapa = new THREE.Mesh(bevelBox(THREE, 1.48, 0.64, 0.10, 0.04, 3), matRojoOscuro);
  solapa.position.set(0, 0.92, 0.27);
  tagPart(solapa, 'solapa');
  root.add(solapa);

  const broche = new THREE.Group();
  const placa = new THREE.Mesh(bevelBox(THREE, 0.24, 0.14, 0.04, 0.015, 2), matOro);
  placa.position.set(0, 0.64, 0.325);
  const giro = new THREE.Mesh(latheProfile(THREE, [[0.001, 0], [0.04, 0], [0.04, 0.045], [0.001, 0.045]], { segments: 18 }), matOro);
  giro.rotation.x = Math.PI / 2;
  giro.position.set(0, 0.64, 0.335);
  broche.add(placa, giro);
  tagPart(broche, 'broche');
  root.add(broche);

  // Asa superior estilizada + argollas
  const asa = new THREE.Mesh(
    tubeArc(THREE, [[-0.50, 1.28, 0], [-0.42, 1.66, 0], [0, 1.78, 0], [0.42, 1.66, 0], [0.50, 1.28, 0]], {
      radius: 0.036, tubular: 32, radial: 12,
    }),
    matRojoOscuro
  );
  const argollaGeo = new THREE.TorusGeometry(0.055, 0.014, 10, 20);
  const asaGroup = new THREE.Group();
  asaGroup.add(asa, instanceTransforms(THREE, argollaGeo, matOro, [
    [-0.50, 1.28, 0, 0, Math.PI / 2, 0],
    [0.50, 1.28, 0, 0, Math.PI / 2, 0],
  ]));
  tagPart(asaGroup, 'asa');
  root.add(asaGroup);

  // Costura decorativa en solapa
  const puntadaGeo = bevelBox(THREE, 0.032, 0.01, 0.01, 0.002, 1);
  const puntadas = [];
  for (let i = 0; i < 16; i++) puntadas.push([-0.64 + i * (1.28 / 15), 0.63, 0.322]);
  root.add(instanceTransforms(THREE, puntadaGeo, matCostura, puntadas, { partId: 'solapa' }));

  addShadow(THREE, root, tracker, 2.5, 1.3);
  return {
    root,
    partLabels: {
      cuerpo: 'Cuerpo estructurado en cuero rojo con fuelle',
      solapa: 'Solapa frontal con costura fina',
      broche: 'Broche metálico dorado de cierre seguro',
      asa: 'Asa superior curva con herrajes dorados',
    },
    dispose: tracker.dispose,
  };
}

// 7. Monedero (cuero color café con un broche)
function buildMonedero(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-monedero';
  const tracker = makeTracker();

  const matCuero = pbrMaterial(THREE, 'leather', { color: 0x6c3d22, roughness: 0.56 });
  const matBorde = pbrMaterial(THREE, 'leather', { color: 0x4b2815, roughness: 0.48 });
  const matBroche = pbrMaterial(THREE, 'brushedMetal', { color: 0xc9a152, roughness: 0.24, metalness: 0.9 });
  const matCostura = pbrMaterial(THREE, 'fabric', { color: 0xe3cfb0, roughness: 0.85, texture: false });

  // Cuerpo compacto redondeado
  const cuerpo = new THREE.Mesh(bevelBox(THREE, 1.32, 0.92, 0.34, 0.09, 4), matCuero);
  cuerpo.position.set(0, 0.50, 0);
  tagPart(cuerpo, 'cuerpo');
  root.add(cuerpo);

  // Solapa curva superior
  const solapaShape = new THREE.Shape();
  solapaShape.moveTo(-0.62, 0.48);
  solapaShape.lineTo(0.62, 0.48);
  solapaShape.lineTo(0.62, -0.02);
  solapaShape.quadraticCurveTo(0, -0.34, -0.62, -0.02);
  solapaShape.closePath();

  const solapa = new THREE.Mesh(
    extrudeProfile(THREE, solapaShape, { depth: 0.08, bevel: 0.025, segments: 3, center: true }),
    matBorde
  );
  solapa.position.set(0, 0.64, 0.19);
  tagPart(solapa, 'solapa');
  root.add(solapa);

  // Broche central tipo snap
  const broche = new THREE.Mesh(
    latheProfile(THREE, [[0.001, 0], [0.11, 0], [0.11, 0.032], [0.085, 0.052], [0.001, 0.056]], { segments: 24 }),
    matBroche
  );
  broche.rotation.x = Math.PI / 2;
  broche.position.set(0, 0.44, 0.245);
  tagPart(broche, 'broche');
  root.add(broche);

  // Costura perimetral instanciada
  const puntadaGeo = bevelBox(THREE, 0.032, 0.011, 0.011, 0.003, 1);
  const puntadas = [];
  for (let i = 0; i < 12; i++) {
    const x = -0.52 + i * (1.04 / 11);
    puntadas.push([x, 0.12, 0.175]);
  }
  root.add(instanceTransforms(THREE, puntadaGeo, matCostura, puntadas, { partId: 'cuerpo' }));

  addShadow(THREE, root, tracker, 2.0, 1.1);
  return {
    root,
    partLabels: {
      cuerpo: 'Monedero compacto en cuero café con costura reforzada',
      solapa: 'Solapa redondeada de cierre envolvente',
      broche: 'Broche metálico central de presión',
    },
    dispose: tracker.dispose,
  };
}

// 8. Bolso tipo banano (cruzado/paseo con cierre y compartimientos, color café)
function buildBolsito(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-bolsito';
  const tracker = makeTracker();

  const matCuero = pbrMaterial(THREE, 'leather', { color: 0x764324, roughness: 0.54 });
  const matRibete = pbrMaterial(THREE, 'leather', { color: 0x4c2916, roughness: 0.46 });
  const matMetal = pbrMaterial(THREE, 'brushedMetal', { color: 0xb9934c, roughness: 0.25, metalness: 0.9 });

  // Silueta tipo gota / sling bag cruzado
  const silueta = new THREE.Shape();
  silueta.moveTo(-0.56, -0.68);
  silueta.quadraticCurveTo(0, -0.82, 0.56, -0.68);
  silueta.quadraticCurveTo(0.66, 0, 0.34, 0.68);
  silueta.quadraticCurveTo(0, 0.80, -0.34, 0.68);
  silueta.quadraticCurveTo(-0.66, 0, -0.56, -0.68);

  const cuerpo = new THREE.Mesh(
    extrudeProfile(THREE, silueta, { depth: 0.44, bevel: 0.06, segments: 4, center: true }),
    matCuero
  );
  cuerpo.position.set(0, 0.82, 0);
  tagPart(cuerpo, 'compartimientos');
  root.add(cuerpo);

  // Bolsillo frontal vertical con cierre
  const bolsillo = new THREE.Mesh(bevelBox(THREE, 0.78, 0.76, 0.14, 0.045, 3), matRibete);
  bolsillo.position.set(0, 0.62, 0.24);
  tagPart(bolsillo, 'compartimientos');
  root.add(bolsillo);

  // Cierres
  const cierres = new THREE.Group();
  const cTop = new THREE.Mesh(bevelBox(THREE, 0.045, 0.94, 0.04, 0.01, 2), matMetal);
  cTop.position.set(0.18, 0.92, 0.22);
  cTop.rotation.z = 0.22;
  const cFront = new THREE.Mesh(bevelBox(THREE, 0.62, 0.04, 0.036, 0.01, 2), matMetal);
  cFront.position.set(0, 0.88, 0.31);
  cierres.add(cTop, cFront);
  tagPart(cierres, 'cierres');
  root.add(cierres);

  // Argolla superior y correa cruzada
  const argolla = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 10, 22), matMetal);
  argolla.position.set(0, 1.62, 0);
  const correa = new THREE.Mesh(
    tubeArc(THREE, [[0, 1.64, 0], [0.55, 1.38, -0.30], [0.68, 0.62, -0.40], [0.35, 0.24, -0.25]], {
      radius: 0.048, tubular: 30, radial: 10,
    }),
    matRibete
  );
  const correaGroup = new THREE.Group();
  correaGroup.add(argolla, correa);
  tagPart(correaGroup, 'correa');
  root.add(correaGroup);

  addShadow(THREE, root, tracker, 2.2, 1.4);
  return {
    root,
    partLabels: {
      compartimientos: 'Cuerpo anatómico con compartimientos en cuero café',
      cierres: 'Cierres metálicos de acceso rápido',
      correa: 'Correa de paseo con argolla superior metálica',
    },
    dispose: tracker.dispose,
  };
}

// 9. Cinturón de cuero (color negro enrollado con hebilla)
function buildCinturon(THREE) {
  const root = new THREE.Group();
  root.name = 'producto-cinturon';
  const tracker = makeTracker();

  const matNegro = pbrMaterial(THREE, 'leather', { color: 0x1c1b1c, roughness: 0.44 });
  const matMetal = pbrMaterial(THREE, 'brushedMetal', { color: 0xc29c54, roughness: 0.26, metalness: 0.92 });

  // Cinta enrollada en espiral 2D extruida en vertical (ancho del cinturón)
  const espiral = new THREE.Shape();
  const puntosOut = [];
  const puntosIn = [];
  const pasos = 48;
  const grosor = 0.052;
  for (let i = 0; i <= pasos; i++) {
    const t = i / pasos;
    const ang = t * Math.PI * 3.15;
    const r = 0.46 + t * 0.34;
    const rIn = r - grosor;
    puntosOut.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    puntosIn.push([Math.cos(ang) * rIn, Math.sin(ang) * rIn]);
  }
  espiral.moveTo(puntosOut[0][0], puntosOut[0][1]);
  for (let i = 1; i < puntosOut.length; i++) espiral.lineTo(puntosOut[i][0], puntosOut[i][1]);
  for (let i = puntosIn.length - 1; i >= 0; i--) espiral.lineTo(puntosIn[i][0], puntosIn[i][1]);
  espiral.closePath();

  const cintaGeo = extrudeProfile(THREE, espiral, { depth: 0.34, bevel: 0.012, segments: 2, center: false });
  cintaGeo.rotateX(Math.PI / 2);
  const cinta = new THREE.Mesh(cintaGeo, matNegro);
  cinta.position.set(0, 0.36, 0);
  tagPart(cinta, 'cinturon');
  root.add(cinta);

  // Hebilla clásica de latón en el extremo exterior
  const hebillaGroup = new THREE.Group();
  const marco = new THREE.Mesh(bevelBox(THREE, 0.14, 0.40, 0.24, 0.025, 2), matMetal);
  marco.position.set(0.84, 0.19, -0.04);
  const pasador = new THREE.Mesh(
    latheProfile(THREE, [[0.001, 0], [0.014, 0], [0.014, 0.22], [0.001, 0.22]], { segments: 12 }),
    matMetal
  );
  pasador.rotation.x = Math.PI / 2;
  pasador.position.set(0.84, 0.19, -0.14);
  const trabilla = new THREE.Mesh(bevelBox(THREE, 0.09, 0.38, 0.10, 0.015, 2), matNegro);
  trabilla.position.set(0.76, 0.19, 0.14);
  hebillaGroup.add(marco, pasador, trabilla);
  tagPart(hebillaGroup, 'hebilla');
  root.add(hebillaGroup);

  addShadow(THREE, root, tracker, 2.3, 2.1);
  return {
    root,
    partLabels: {
      cinturon: 'Correa en cuero legítimo color negro con borde lujado',
      hebilla: 'Hebilla clásica de latón macizo con pasador y trabilla',
    },
    dispose: tracker.dispose,
  };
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
};

export function createProductModel3D(THREE, productKey) {
  const builder = BUILDERS[productKey] || buildBolsoChocolate;
  return builder(THREE);
}
