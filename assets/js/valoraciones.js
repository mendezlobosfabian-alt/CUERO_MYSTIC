(function () {
  const clave = "mysticLeather.valoraciones.v1";
  const grupos = new Map();
  let valores = {};
  let almacenamiento = true;
  let sincronizando = false;

  function leer() {
    try {
      const datos = JSON.parse(localStorage.getItem(clave) || "{}");
      valores = Object.fromEntries(Object.entries(datos || {}).filter(([, n]) =>
        Number.isInteger(n) && n >= 1 && n <= 5));
    } catch { almacenamiento = false; }
  }
  leer();

  function guardar(id, valor) {
    if (valor) valores[id] = valor;
    else delete valores[id];
    try {
      localStorage.setItem(clave, JSON.stringify(valores));
      almacenamiento = true;
    } catch { almacenamiento = false; }
  }

  function actualizar(id) {
    sincronizando = true;
    for (const grupo of grupos.get(id) || []) {
      const valor = valores[id] || 0;
      if (grupo.control.state().value !== valor) grupo.control.commit(valor);
      grupo.estado.textContent = valor
        ? `${valor} de 5 · ${almacenamiento ? "Guardada" : "Solo esta visita"}`
        : "Sin valorar";
      grupo.quitar.hidden = !valor;
    }
    sincronizando = false;
  }

  function crear(producto) {
    const id = String(producto.image || producto.name);
    const elemento = document.createElement("div");
    elemento.className = "valoracion-producto";
    const titulo = document.createElement("span");
    titulo.className = "valoracion-titulo";
    titulo.textContent = "Tu valoración";
    const estrellas = document.createElement("div");
    estrellas.className = "valoracion-estrellas";
    estrellas.setAttribute("aria-label", "Valorar " + producto.name.trim());
    for (let i = 0; i < 5; i++) {
      const estrella = document.createElement("button");
      estrella.type = "button";
      estrella.setAttribute("role", "radio");
      estrella.textContent = "★";
      estrellas.append(estrella);
    }
    const estado = document.createElement("span");
    estado.className = "valoracion-estado";
    estado.setAttribute("role", "status");
    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.className = "valoracion-quitar";
    quitar.textContent = "Quitar";
    quitar.setAttribute("aria-label", "Quitar valoración de " + producto.name.trim());
    elemento.append(titulo, estrellas, estado, quitar);
    const control = window.peekRating(estrellas, {
      initial: valores[id] || 0,
      allowClear: false,
      labels: ["Malo", "Regular", "Bueno", "Muy bueno", "Excelente"],
      lift: 3,
      onChange: ({ value }) => {
        if (sincronizando) return;
        guardar(id, value);
        actualizar(id);
        document.dispatchEvent(new Event("valoracion-cambio"));
      }
    });
    quitar.addEventListener("click", () => {
      guardar(id, 0);
      actualizar(id);
      document.dispatchEvent(new Event("valoracion-cambio"));
      estrellas.firstElementChild.focus();
    });
    const grupo = { control, estado, quitar };
    if (!grupos.has(id)) grupos.set(id, new Set());
    grupos.get(id).add(grupo);
    actualizar(id);
    return {
      elemento,
      destruir() {
        control.destroy();
        grupos.get(id)?.delete(grupo);
        if (!grupos.get(id)?.size) grupos.delete(id);
      }
    };
  }
  window.addEventListener("storage", evento => {
    if (evento.key !== clave && evento.key !== null) return;
    leer();
    for (const id of grupos.keys()) actualizar(id);
    document.dispatchEvent(new Event("valoracion-cambio"));
  });
  window.MysticRatings = { crear, valor: producto => valores[String(producto.image || producto.name)] || 0 };
})();
