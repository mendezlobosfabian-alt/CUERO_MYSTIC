// Fragmentos de vidrio para botones existentes y generados dinámicamente.
(() => {
  const selector = 'button, [role="button"], a.boutique-enlace, #abrir-chat-pedido';
  const reducido = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ultimo = new WeakMap();
  const efectos = new Set();

  function objetivo(evento) {
    const elemento = evento.target instanceof Element ? evento.target.closest(selector) : null;
    if (!elemento || elemento.matches(":disabled, [aria-disabled='true']")) return null;
    if (elemento.matches(".imagen-producto, .carrusel-foto, .carrusel-miniatura, .galeria-miniatura") ||
        elemento.querySelector("img, picture, video, canvas")) return null;
    return elemento;
  }

  function romper(elemento) {
    if (reducido.matches) return;
    const ahora = performance.now();
    if (ahora - (ultimo.get(elemento) ?? -Infinity) < 250) return;
    const rect = elemento.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ultimo.set(elemento, ahora);
    if (efectos.size >= 5) efectos.values().next().value();

    const margen = 130;
    const izquierda = Math.max(0, rect.left - margen);
    const arriba = Math.max(0, rect.top - margen);
    const ancho = Math.min(innerWidth - izquierda, rect.right + margen - izquierda);
    const alto = Math.min(innerHeight - arriba, rect.bottom + margen - arriba);
    if (ancho <= 0 || alto <= 0) return;
    const canvas = document.createElement("canvas");
    const escala = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(ancho * escala);
    canvas.height = Math.ceil(alto * escala);
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "fixed", left: izquierda + "px", top: arriba + "px",
      width: ancho + "px", height: alto + "px", pointerEvents: "none",
      zIndex: "2147483647"
    });
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(escala, escala);
    (elemento.closest("dialog[open]") || document.body).append(canvas);
    const x = rect.left - izquierda, y = rect.top - arriba;
    const columnas = Math.max(3, Math.min(10, Math.round(rect.width / 19)));
    const filas = Math.max(2, Math.min(5, Math.round(rect.height / 17)));
    const puntos = [];
    for (let r = 0; r <= filas; r++) {
      puntos[r] = [];
      for (let c = 0; c <= columnas; c++) {
        puntos[r][c] = [
          x + rect.width * (c + (c > 0 && c < columnas ? (Math.random() - .5) * .7 : 0)) / columnas,
          y + rect.height * (r + (r > 0 && r < filas ? (Math.random() - .5) * .7 : 0)) / filas
        ];
      }
    }
    const fragmentos = [];
    function agregar(vertices) {
      const cx = vertices.reduce((s, p) => s + p[0], 0) / 3;
      const cy = vertices.reduce((s, p) => s + p[1], 0) / 3;
      const dx = (cx - x - rect.width / 2) / Math.max(rect.width / 2, 1);
      const dy = (cy - y - rect.height / 2) / Math.max(rect.height / 2, 1);
      fragmentos.push({
        cx, cy, puntos: vertices.map(p => [p[0] - cx, p[1] - cy]),
        vx: dx * (65 + Math.random() * 95) + (Math.random() - .5) * 60,
        vy: dy * (65 + Math.random() * 85) - 28 - Math.random() * 35,
        giro: (Math.random() - .5) * 7,
        tono: Math.random()
      });
    }
    for (let r = 0; r < filas; r++) {
      for (let c = 0; c < columnas; c++) {
        const a = puntos[r][c], b = puntos[r][c + 1];
        const d = puntos[r + 1][c], e = puntos[r + 1][c + 1];
        if (Math.random() < .5) { agregar([a, b, e]); agregar([a, e, d]); }
        else { agregar([a, b, d]); agregar([b, e, d]); }
      }
    }
    let cuadro = 0;
    function limpiar() {
      cancelAnimationFrame(cuadro);
      canvas.remove();
      efectos.delete(limpiar);
    }
    efectos.add(limpiar);
    function pintar(tiempo) {
      if (!canvas.isConnected || reducido.matches) { limpiar(); return; }
      const t = Math.max(0, tiempo - ahora) / 1000;
      if (t >= .82) { limpiar(); return; }
      ctx.clearRect(0, 0, ancho, alto);
      const vuelo = Math.max(0, t - .12);
      const alpha = Math.min(1, (.82 - t) / .35);
      for (const f of fragmentos) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(f.cx + f.vx * vuelo, f.cy + f.vy * vuelo + 65 * vuelo * vuelo);
        ctx.rotate(f.giro * vuelo);
        ctx.beginPath();
        ctx.moveTo(...f.puntos[0]);
        ctx.lineTo(...f.puntos[1]);
        ctx.lineTo(...f.puntos[2]);
        ctx.closePath();
        ctx.fillStyle = f.tono > .55 ? "rgba(207, 234, 244, .48)" : "rgba(245, 252, 255, .24)";
        ctx.strokeStyle = "rgba(230, 248, 255, .85)";
        ctx.lineWidth = .75;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      cuadro = requestAnimationFrame(pintar);
    }
    cuadro = requestAnimationFrame(pintar);
  }

  document.addEventListener("pointerover", evento => {
    if (evento.pointerType !== "mouse") return;
    const elemento = objetivo(evento);
    if (elemento && !(evento.relatedTarget instanceof Node && elemento.contains(evento.relatedTarget))) romper(elemento);
  }, true);
  document.addEventListener("pointerdown", evento => {
    if (evento.pointerType === "mouse") return;
    const elemento = objetivo(evento);
    if (elemento) romper(elemento);
  }, true);
  document.addEventListener("click", evento => {
    const elemento = objetivo(evento);
    if (elemento) romper(elemento);
  }, true);
})();
