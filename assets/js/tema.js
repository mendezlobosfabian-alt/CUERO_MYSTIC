(() => {
  const clave = "tienda-tema";
  const sistema = window.matchMedia("(prefers-color-scheme: dark)");
  let guardado = null;
  try { guardado = localStorage.getItem(clave); } catch {}
  if (guardado !== "oscuro" && guardado !== "claro") guardado = null;

  function aplicar(tema) {
    const oscuro = tema === "oscuro";
    document.documentElement.dataset.tema = tema;
    document.documentElement.dataset.bsTheme = oscuro ? "dark" : "light";
    const boton = document.getElementById("alternar-tema");
    if (boton) {
      boton.setAttribute("aria-pressed", String(oscuro));
      boton.querySelector(".tema-texto").textContent = oscuro ? "Modo claro" : "Modo oscuro";
      boton.title = oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
    }
  }
  aplicar(guardado || (sistema.matches ? "oscuro" : "claro"));
  document.addEventListener("DOMContentLoaded", () => {
    aplicar(guardado || (sistema.matches ? "oscuro" : "claro"));
    document.getElementById("alternar-tema").addEventListener("click", () => {
      guardado = document.documentElement.dataset.tema === "oscuro" ? "claro" : "oscuro";
      try { localStorage.setItem(clave, guardado); } catch {}
      aplicar(guardado);
    });
  });
  sistema.addEventListener("change", () => {
    if (!guardado) aplicar(sistema.matches ? "oscuro" : "claro");
  });
  window.addEventListener("storage", e => {
    if (e.key !== clave && e.key !== null) return;
    guardado = e.newValue === "oscuro" || e.newValue === "claro" ? e.newValue : null;
    aplicar(guardado || (sistema.matches ? "oscuro" : "claro"));
  });
})();

