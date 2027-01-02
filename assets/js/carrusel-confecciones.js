(() => {
  const galeria = document.getElementById("galeria-confecciones");
  if (!galeria) return;

  const escenario = galeria.querySelector(".confecciones-escenario");
  const orbita = galeria.querySelector(".confecciones-orbita");
  const imagenPrincipal = galeria.querySelector(".confeccion-destacada-img");
  const nombre = galeria.querySelector(".confecciones-nombre");
  const indice = galeria.querySelector(".confecciones-indice");
  const anterior = galeria.querySelector(".confecciones-anterior");
  const siguiente = galeria.querySelector(".confecciones-siguiente");
  const total = 40;
  const visibles = 12;
  const fotos = Array.from({ length: total }, (_, i) => {
    const numero = String(i + 1).padStart(2, "0");
    return `assets/img-products/confecciones/confeccion-${numero}.jpg`;
  });
  const satelites = [];
  let actual = 0;

  for (let i = 0; i < visibles; i++) {
    const boton = document.createElement("button");
    const imagen = document.createElement("img");
    boton.type = "button";
    boton.className = "confeccion-orbita-item";
    boton.append(imagen);
    orbita.append(boton);
    satelites.push({ boton, imagen });
  }

  function colocarSatelites() {
    const { width, height } = escenario.getBoundingClientRect();
    const radioX = Math.min(width * .37, 250);
    const radioY = Math.min(height * .35, 170);
    const paso = Math.PI * 2 / visibles;

    satelites.forEach(({ boton, imagen }, slot) => {
      const fotoIndex = (actual + slot + 1) % total;
      const angulo = -Math.PI / 2 + slot * paso - actual * paso;
      const profundidad = (Math.sin(angulo) + 1) / 2;
      const x = Math.cos(angulo) * radioX;
      const y = Math.sin(angulo) * radioY;
      boton.dataset.index = String(fotoIndex);
      boton.setAttribute("aria-label", `Mostrar confección ${fotoIndex + 1} de ${total}`);
      imagen.src = fotos[fotoIndex];
      imagen.alt = "";
      boton.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${.74 + profundidad * .22}) rotate(${-angulo}rad)`;
      boton.style.opacity = String(.68 + profundidad * .28);
      boton.style.zIndex = String(1 + Math.round(profundidad * 10));
    });
  }

  function mostrar() {
    const numero = String(actual + 1).padStart(2, "0");
    imagenPrincipal.src = fotos[actual];
    imagenPrincipal.alt = `Fotografía de confección ${numero}`;
    nombre.textContent = `Confección ${numero}`;
    indice.textContent = `${actual + 1} / ${total}`;
    colocarSatelites();
  }

  function irA(nuevoIndex) {
    actual = (nuevoIndex + total) % total;
    mostrar();
  }

  anterior.addEventListener("click", () => irA(actual - 1));
  siguiente.addEventListener("click", () => irA(actual + 1));
  satelites.forEach(({ boton }) => {
    boton.addEventListener("click", () => irA(Number(boton.dataset.index)));
  });
  galeria.addEventListener("keydown", evento => {
    if (evento.key === "ArrowLeft") {
      evento.preventDefault();
      irA(actual - 1);
    } else if (evento.key === "ArrowRight") {
      evento.preventDefault();
      irA(actual + 1);
    }
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(colocarSatelites).observe(escenario);
  } else {
    window.addEventListener("resize", colocarSatelites, { passive: true });
  }

  mostrar();
})();
