document.addEventListener("DOMContentLoaded", async () => {
  const carrusel = document.getElementById("carrusel-donas");
  const escenario = carrusel.querySelector(".carrusel-escenario");
  const nombre = carrusel.querySelector(".carrusel-nombre");
  const pausa = carrusel.querySelector(".carrusel-pausa");
  let productos = window.donasLocales || [];
  if (window.location.protocol !== "file:") {
    try {
      const respuesta = await fetch("./assets/data/data_donas.json");
      if (respuesta.ok) {
        const datos = await respuesta.json();
        if (Array.isArray(datos)) productos = datos;
      }
    } catch { /* Usar la copia local del catálogo. */ }
  }
  productos = productos.filter((p, i, lista) =>
    p.image && lista.findIndex(q => q.image === p.image) === i);
  // Priorizar la colección de la tienda cuando el catálogo conserva productos de ejemplo.
  const coleccion = productos.filter(p => String(p.category || "").trim().toLowerCase() !== "dona");
  if (coleccion.length) productos = coleccion;
  if (!productos.length) { carrusel.hidden = true; return; }

  let actual = 0, temporizador = null, detenido = false, sobre = false, foco = false, inicioX = null, reproduccionExplicita = false;
  let arrastre = null, ignorarClickHasta = 0;
  const movimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
  const tarjetas = productos.map((producto, i) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "carrusel-foto";
    const imagen = document.createElement("img");
    imagen.src = "assets/img-products/" + producto.image + ".jpg";
    imagen.alt = producto.name.trim();
    imagen.loading = i > 2 ? "lazy" : "eager";
    imagen.draggable = false;
    boton.append(imagen);
    boton.addEventListener("click", (evento) => {
      if (Date.now() < ignorarClickHasta) { evento.preventDefault(); return; }
      if (i !== actual) { irA(i); return; }
      document.dispatchEvent(new CustomEvent("ver-producto", { detail: producto }));
    });
    escenario.append(boton);
    return boton;
  });

  const tira = carrusel.querySelector(".carrusel-miniaturas");
  const miniaturas = productos.map((producto, i) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "carrusel-miniatura";
    boton.setAttribute("aria-label", "Mostrar " + producto.name.trim());
    const foto = document.createElement("img");
    foto.src = "assets/img-products/" + producto.image + ".jpg";
    foto.alt = "";
    foto.loading = "lazy";
    boton.append(foto);
    boton.addEventListener("click", () => irA(i));
    tira.append(boton);
    return boton;
  });

  function mostrar() {
    tarjetas.forEach((tarjeta, i) => {
      let distancia = (i - actual + productos.length) % productos.length;
      if (distancia > productos.length / 2) distancia -= productos.length;
      tarjeta.dataset.posicion = String(distancia);
      tarjeta.tabIndex = Math.abs(distancia) <= 1 ? 0 : -1;
      tarjeta.setAttribute("aria-hidden", String(Math.abs(distancia) > 1));
      tarjeta.setAttribute("aria-label", distancia === 0
        ? "Ver ficha de " + productos[i].name.trim()
        : "Mostrar " + productos[i].name.trim());
    });
    nombre.textContent = productos[actual].name.trim();
    miniaturas.forEach((boton, i) => {
      if (i === actual) boton.setAttribute("aria-current", "true");
      else boton.removeAttribute("aria-current");
    });
    const activa = miniaturas[actual];
    if (activa) {
      const inicio = activa.offsetLeft - tira.offsetLeft;
      if (inicio < tira.scrollLeft) tira.scrollLeft = inicio;
      else if (inicio + activa.offsetWidth > tira.scrollLeft + tira.clientWidth)
        tira.scrollLeft = inicio + activa.offsetWidth - tira.clientWidth;
    }
  }
  function irA(i) {
    actual = (i + productos.length) % productos.length;
    mostrar();
    programar();
  }
  function programar() {
    clearInterval(temporizador);
    if (!detenido && !sobre && !foco && (!movimiento.matches || reproduccionExplicita) && productos.length > 1) {
      temporizador = setInterval(() => irA(actual + 1), 5000);
    }
    pausa.textContent = detenido || (movimiento.matches && !reproduccionExplicita) ? "▶" : "Ⅱ";
    pausa.setAttribute("aria-label", detenido || (movimiento.matches && !reproduccionExplicita) ? "Reproducir carrusel" : "Pausar carrusel");
  }
  carrusel.querySelector(".carrusel-anterior").addEventListener("click", () => irA(actual - 1));
  carrusel.querySelector(".carrusel-siguiente").addEventListener("click", () => irA(actual + 1));
  pausa.addEventListener("click", () => {
    if (movimiento.matches && !reproduccionExplicita) {
      reproduccionExplicita = true; detenido = false;
    } else {
      detenido = !detenido;
      if (movimiento.matches) { reproduccionExplicita = false; detenido = false; }
    }
    programar();
  });
  carrusel.addEventListener("mouseenter", () => { sobre = true; programar(); });
  carrusel.addEventListener("mouseleave", () => { sobre = false; programar(); });
  carrusel.addEventListener("focusin", () => { foco = true; programar(); });
  carrusel.addEventListener("focusout", e => { if (!carrusel.contains(e.relatedTarget)) { foco = false; programar(); } });
  carrusel.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault(); irA(actual + (e.key === "ArrowRight" ? 1 : -1));
    }
  });
  escenario.addEventListener("pointerdown", e => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    arrastre = { id: e.pointerId, x: e.clientX, moved: false };
    escenario.setPointerCapture(e.pointerId);
  });
  escenario.addEventListener("pointermove", e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    if (Math.abs(e.clientX - arrastre.x) > 8) arrastre.moved = true;
  });
  function terminarArrastre(e) {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const delta = e.clientX - arrastre.x;
    if (Math.abs(delta) > 40) {
      ignorarClickHasta = Date.now() + 350;
      irA(actual + (delta < 0 ? 1 : -1));
    }
    arrastre = null;
  }
  escenario.addEventListener("pointerup", terminarArrastre);
  escenario.addEventListener("pointercancel", () => { arrastre = null; });
  movimiento.addEventListener("change", programar);
  mostrar();
  programar();
});

