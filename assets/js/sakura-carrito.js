// Adaptación para navegador del árbol sakura de Sakura.exe.
(() => {
  const lienzo = document.getElementById("sakura-carrito");
  if (!lienzo) return;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return;
  const ancho = 112;
  const alto = 72;
  const escala = Math.min(window.devicePixelRatio || 1, 2);
  lienzo.width = ancho * escala;
  lienzo.height = alto * escala;
  ctx.scale(escala, escala);

  const base = document.createElement("canvas");
  base.width = lienzo.width;
  base.height = lienzo.height;
  const dibujo = base.getContext("2d");
  dibujo.scale(escala, escala);
  let semilla = 1842;
  function azar() {
    semilla = (semilla * 16807) % 2147483647;
    return (semilla - 1) / 2147483646;
  }
  const flores = [];
  function rama(x, y, angulo, largo, grosor, nivel) {
    const finX = x + Math.cos(angulo) * largo;
    const finY = y + Math.sin(angulo) * largo;
    dibujo.beginPath();
    dibujo.moveTo(x, y);
    dibujo.quadraticCurveTo(x + (finX - x) * .42 - 1, y + (finY - y) * .56, finX, finY);
    dibujo.lineWidth = grosor;
    dibujo.lineCap = "round";
    dibujo.strokeStyle = nivel > 2 ? "#744033" : "#9a5345";
    dibujo.stroke();
    if (nivel <= 2) {
      for (let i = 0; i < (nivel === 0 ? 13 : 6); i++) {
        const a = azar() * Math.PI * 2;
        const r = Math.sqrt(azar()) * (nivel === 0 ? 5.3 : 4);
        flores.push([finX + Math.cos(a) * r, finY + Math.sin(a) * r * .75, 1 + azar() * 1.15]);
      }
    }
    if (nivel === 0) return;
    const apertura = .42 + azar() * .18;
    rama(finX, finY, angulo - apertura, largo * (.69 + azar() * .1), grosor * .68, nivel - 1);
    rama(finX, finY, angulo + apertura, largo * (.69 + azar() * .1), grosor * .68, nivel - 1);
    if (nivel > 2) rama(finX, finY, angulo + (azar() - .5) * .3, largo * .72, grosor * .61, nivel - 1);
  }
  dibujo.fillStyle = "#875044";
  dibujo.beginPath();
  dibujo.ellipse(55, 66, 24, 2.2, 0, 0, Math.PI * 2);
  dibujo.fill();
  rama(55, 64, -Math.PI / 2 + .08, 19, 4.8, 4);
  const tonos = ["#ffe0ee", "#ffb2d2", "#ff84b9", "#f25c9e"];
  for (const [x, y, tam] of flores) {
    dibujo.fillStyle = tonos[Math.floor(azar() * tonos.length)];
    for (let p = 0; p < 5; p++) {
      const a = p * Math.PI * 2 / 5;
      dibujo.beginPath();
      dibujo.ellipse(x + Math.cos(a) * tam * .58, y + Math.sin(a) * tam * .58, tam * .72, tam * .46, a, 0, Math.PI * 2);
      dibujo.fill();
    }
  }
  const petalos = Array.from({ length: 16 }, () => ({
    x: 13 + azar() * 88, y: azar() * alto, fase: azar() * Math.PI * 2,
    velocidad: 5 + azar() * 8, tam: 1 + azar() * 1.4
  }));
  const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");
  let cuadro = 0;
  let anterior = 0;
  let crecimiento = 0;
  let activo = false;
  function pintar() {
    ctx.clearRect(0, 0, ancho, alto);
    ctx.save();
    ctx.translate(0, alto);
    ctx.scale(1, Math.max(.12, crecimiento));
    ctx.drawImage(base, 0, -alto, ancho, alto);
    ctx.restore();
  }
  function animar(tiempo) {
    if (!activo) return;
    const dt = anterior ? Math.min((tiempo - anterior) / 1000, .05) : 0;
    anterior = tiempo;
    crecimiento = Math.min(1, crecimiento + dt * .42);
    pintar();
    for (const petalo of petalos) {
      if (crecimiento < .58) continue;
      petalo.y += petalo.velocidad * dt;
      petalo.fase += dt * 2;
      if (petalo.y > alto) { petalo.y = 0; petalo.x = 10 + azar() * 92; }
      ctx.save();
      ctx.translate(petalo.x + Math.sin(petalo.fase) * 5, petalo.y);
      ctx.rotate(petalo.fase);
      ctx.fillStyle = "#ff9fc7";
      ctx.beginPath();
      ctx.ellipse(0, 0, petalo.tam, petalo.tam * .52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    cuadro = requestAnimationFrame(animar);
  }
  window.iniciarSakuraCarrito = () => {
    if (activo) return;
    activo = true;
    anterior = 0;
    crecimiento = movimientoReducido.matches ? 1 : 0;
    pintar();
    if (!movimientoReducido.matches) cuadro = requestAnimationFrame(animar);
  };
  window.detenerSakuraCarrito = () => {
    activo = false;
    cancelAnimationFrame(cuadro);
    ctx.clearRect(0, 0, ancho, alto);
  };
  movimientoReducido.addEventListener("change", () => {
    if (!activo) return;
    window.detenerSakuraCarrito();
    window.iniciarSakuraCarrito();
  });
})();
