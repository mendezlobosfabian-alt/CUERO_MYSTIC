(function () {
  const clave = "mysticLeather.favoritos.v1";
  let favoritos = new Set();
  function leer() {
    try {
      const lista = JSON.parse(localStorage.getItem(clave) || "[]");
      favoritos = new Set(Array.isArray(lista) ? lista.filter(x => typeof x === "string") : []);
    } catch { /* Los favoritos siguen disponibles durante esta visita. */ }
  }
  leer();
  function pintar(boton) {
    const activo = favoritos.has(boton.dataset.favorito);
    boton.setAttribute("aria-pressed", String(activo));
    boton.setAttribute("aria-label", (activo ? "Quitar de favoritos: " : "Añadir a favoritos: ") + boton.dataset.nombre);
    boton.title = activo ? "Quitar de favoritos" : "Añadir a favoritos";
    boton.firstElementChild.textContent = activo ? "♥" : "♡";
  }
  function refrescar() {
    document.querySelectorAll("[data-favorito]").forEach(pintar);
  }
  function crear(producto) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "favorito-boton";
    boton.dataset.favorito = String(producto.image || producto.name);
    boton.dataset.nombre = producto.name.trim();
    const icono = document.createElement("span");
    icono.setAttribute("aria-hidden", "true");
    boton.append(icono);
    pintar(boton);
    boton.addEventListener("click", () => {
      const id = boton.dataset.favorito;
      if (favoritos.has(id)) favoritos.delete(id);
      else favoritos.add(id);
      try { localStorage.setItem(clave, JSON.stringify([...favoritos])); } catch { /* Solo esta visita. */ }
      pintar(boton);
      refrescar();
      document.dispatchEvent(new Event("favoritos-cambio"));
    });
    return boton;
  }
  window.addEventListener("storage", evento => {
    if (evento.key !== clave && evento.key !== null) return;
    leer(); refrescar();
    document.dispatchEvent(new Event("favoritos-cambio"));
  });
  window.MysticFavoritos = { crear, refrescar, tiene: producto => favoritos.has(String(producto.image || producto.name)) };
})();
