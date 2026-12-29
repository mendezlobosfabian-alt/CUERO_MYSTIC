document.addEventListener("DOMContentLoaded", async () => {
  // Register before catalog fetches so carousel clicks cannot arrive during the async setup gap.
  document.addEventListener("ver-producto", evento => abrirFicha(evento.detail));
  const contenedor = document.getElementById("donas-container");
  const ficha = document.getElementById("producto-dialog");
  const imagenFicha = document.getElementById("producto-imagen");
  const superficie = document.getElementById("superficie-visor");
  const reducir = document.getElementById("reducir-visor");
  const ampliar = document.getElementById("ampliar-visor");
  const tiraGaleria = document.getElementById("galeria-miniaturas");
  const galeriaWrap = document.getElementById("galeria-producto");
  const escena3D = document.getElementById("escena-ficha-3d");
  const paleta3D = document.getElementById("paleta-colores-3d");
  const btnModo3D = document.getElementById("modo-visor-3d");
  const btnModoFotos = document.getElementById("modo-visor-fotos");
  const btnGiro3D = document.getElementById("ficha-3d-giro");
  const btnSolapa3D = document.getElementById("ficha-3d-solapa");
  const ayudaVisor = document.getElementById("ayuda-visor");
  let vistaActual = null;
  let seleccionado;
  let valoracionFicha;
  let modo3DActivo = false;
  let producto3DCargado = null;
  let tonoFotoActual = "original";
  let nombreTonoActual = "Original";
  let tonoSolicitud = 0;
  let zoom = 1, x = 0, y = 0, arrastre = null;

  async function aplicarTonoAFotos(toneId = tonoFotoActual) {
    tonoFotoActual = toneId || "original";
    const idActual = ++tonoSolicitud;
    if (galeriaWrap) galeriaWrap.dataset.tonoFoto = tonoFotoActual;
    if (!vistaActual) return;

    const origPrincipal = vistaActual.src;
    if (tonoFotoActual === "original" || !window.MysticFotoTonos?.renderizar) {
      imagenFicha.src = origPrincipal;
      tiraGaleria.querySelectorAll("img").forEach((img) => {
        if (img.dataset.origSrc) img.src = img.dataset.origSrc;
      });
      return;
    }

    try {
      const urlRecolor = await window.MysticFotoTonos.renderizar(origPrincipal, tonoFotoActual);
      if (idActual !== tonoSolicitud) return;
      imagenFicha.src = urlRecolor;

      const imgs = [...tiraGaleria.querySelectorAll("img")];
      await Promise.all(imgs.map(async (img) => {
        const orig = img.dataset.origSrc;
        if (!orig) return;
        const u = orig === origPrincipal ? urlRecolor : await window.MysticFotoTonos.renderizar(orig, tonoFotoActual);
        if (idActual === tonoSolicitud) img.src = u;
      }));
    } catch {
      if (idActual !== tonoSolicitud) return;
      imagenFicha.src = origPrincipal;
      if (ayudaVisor && !modo3DActivo) {
        ayudaVisor.textContent = "Para cambiar tonos en fotografías sin alterar el fondo, abre la tienda desde un servidor HTTP.";
      }
    }
  }
  document.addEventListener("tono-cuero-cambio", (e) => {
    const tone = e?.detail?.tone || "original";
    nombreTonoActual = e?.detail?.label || "Original";
    aplicarTonoAFotos(tone);
  });

  function actualizarFoto() {
    const escala = vistaActual?.escala || 1;
    imagenFicha.style.setProperty("--visor-zoom", zoom * escala);
    imagenFicha.style.setProperty("--origen-x", (vistaActual?.x ?? 50) + "%");
    imagenFicha.style.setProperty("--origen-y", (vistaActual?.y ?? 50) + "%");
    imagenFicha.style.setProperty("--foto-x", x + "px");
    imagenFicha.style.setProperty("--foto-y", y + "px");
    if (!modo3DActivo) {
      reducir.disabled = zoom <= 1;
      ampliar.disabled = zoom >= 3;
    }
  }
  function cambiarModoVisor(usar3D) {
    const disponible = Boolean(window.MysticVisor3D?.disponible?.(seleccionado));
    modo3DActivo = Boolean(usar3D && disponible);
    if (btnModo3D) {
      btnModo3D.hidden = !disponible;
      btnModo3D.setAttribute("aria-pressed", String(modo3DActivo));
    }
    if (btnModoFotos) {
      btnModoFotos.setAttribute("aria-pressed", String(!modo3DActivo));
    }
    if (escena3D) escena3D.hidden = !modo3DActivo;
    if (paleta3D) paleta3D.hidden = false;
    if (galeriaWrap) galeriaWrap.hidden = modo3DActivo;
    if (btnGiro3D) btnGiro3D.hidden = !modo3DActivo;
    if (btnSolapa3D && !modo3DActivo) btnSolapa3D.hidden = true;
    if (modo3DActivo) {
      reducir.disabled = false;
      ampliar.disabled = false;
      window.MysticVisor3D?.pausar?.(false);
      window.MysticVisor3D?.redimensionar?.();
    } else {
      window.MysticVisor3D?.pausar?.(true);
      actualizarFoto();
      if (ayudaVisor) ayudaVisor.textContent = "Usa + y − para ampliar la fotografía. Arrastra para moverla.";
    }
  }
  ficha.addEventListener("close", () => { producto3DCargado = null; });
  btnModo3D?.addEventListener("click", () => {
    if (!window.MysticVisor3D?.disponible?.(seleccionado) || !seleccionado) {
      cambiarModoVisor(false);
      return;
    }
    if (producto3DCargado !== seleccionado) {
      const ok3D = window.MysticVisor3D.abrir(seleccionado);
      if (!ok3D) {
        cambiarModoVisor(false);
        return;
      }
      producto3DCargado = seleccionado;
      if (tonoFotoActual !== "original" && window.MysticVisor3D.aplicarTono) {
        window.MysticVisor3D.aplicarTono(tonoFotoActual);
      }
    }
    cambiarModoVisor(true);
  });
  btnModoFotos?.addEventListener("click", () => cambiarModoVisor(false));
  document.addEventListener("visor-3d-fallback", () => cambiarModoVisor(false));

  function restablecer() {
    if (modo3DActivo) {
      window.MysticVisor3D?.restablecer?.();
      return;
    }
    zoom = 1; x = 0; y = 0; arrastre = null;
    actualizarFoto();
  }
  function cambiarZoom(cambio) {
    if (modo3DActivo) {
      window.MysticVisor3D?.zoom?.(cambio);
      return;
    }
    zoom = Math.max(1, Math.min(3, zoom + cambio));
    const limiteX = superficie.clientWidth * (zoom - 1) / 2;
    const limiteY = superficie.clientHeight * (zoom - 1) / 2;
    x = Math.max(-limiteX, Math.min(limiteX, x));
    y = Math.max(-limiteY, Math.min(limiteY, y));
    actualizarFoto();
  }
  ampliar.addEventListener("click", () => cambiarZoom(.25));
  reducir.addEventListener("click", () => cambiarZoom(-.25));
  document.getElementById("reiniciar-visor").addEventListener("click", restablecer);
  superficie.addEventListener("pointerdown", (e) => {
    if (zoom <= 1 || e.button !== 0) return;
    arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY };
    superficie.setPointerCapture(e.pointerId);
  });
  superficie.addEventListener("pointermove", (e) => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const limiteX = superficie.clientWidth * (zoom - 1) / 2;
    const limiteY = superficie.clientHeight * (zoom - 1) / 2;
    x = Math.max(-limiteX, Math.min(limiteX, x + e.clientX - arrastre.x));
    y = Math.max(-limiteY, Math.min(limiteY, y + e.clientY - arrastre.y));
    arrastre.x = e.clientX; arrastre.y = e.clientY;
    actualizarFoto();
  });
  superficie.addEventListener("lostpointercapture", () => { arrastre = null; });
  function prepararGaleria(producto) {
    const principal = rutaImagen(producto);
    const vistas = [{ src: principal, nombre: "Foto principal", escala: 1, x: 50, y: 50 }];
    // Las fotos adicionales se guardan en assets/img-products y se indican en gallery.
    if (Array.isArray(producto.gallery)) {
      for (const foto of producto.gallery) {
        if (!foto || typeof foto.image !== "string" || !foto.image.trim()) continue;
        vistas.push({ src: "assets/img-products/" + foto.image, nombre: foto.label || "Vista adicional", escala: 1, x: 50, y: 50 });
      }
    }
    // Recortes de la foto principal cuando no hay suficientes fotos adicionales.
    if (vistas.length === 1) {
      vistas.push(
        { src: principal, nombre: "Detalle superior", escala: 1.8, x: 50, y: 25 },
        { src: principal, nombre: "Detalle central", escala: 2, x: 50, y: 50 },
        { src: principal, nombre: "Detalle inferior", escala: 1.8, x: 50, y: 75 },
        { src: principal, nombre: "Detalle izquierdo", escala: 2, x: 25, y: 50 },
        { src: principal, nombre: "Detalle derecho", escala: 2, x: 75, y: 50 }
      );
    }
    tiraGaleria.replaceChildren();
    const botones = vistas.map(vista => {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "galeria-miniatura";
      boton.setAttribute("aria-label", vista.nombre);
      boton.title = vista.nombre;
      const miniatura = document.createElement("img");
      miniatura.src = vista.src;
      miniatura.dataset.origSrc = vista.src;
      miniatura.alt = "";
      if (vista.escala > 1) {
        miniatura.style.transformOrigin = vista.x + "% " + vista.y + "%";
        miniatura.style.transform = "scale(" + vista.escala + ")";
      }
      boton.append(miniatura);
      boton.addEventListener("click", () => seleccionarVista(vista, boton));
      tiraGaleria.append(boton);
      return boton;
    });
    function seleccionarVista(vista, boton) {
      vistaActual = vista;
      imagenFicha.src = vista.src;
      imagenFicha.alt = producto.name.trim() + " · " + vista.nombre;
      superficie.dataset.detalle = String(vista.escala > 1);
      botones.forEach(b => b.setAttribute("aria-pressed", String(b === boton)));
      restablecer();
      if (tonoFotoActual !== "original") aplicarTonoAFotos(tonoFotoActual);
    }
    seleccionarVista(vistas[0], botones[0]);
  }

  function abrirFicha(producto) {
    seleccionado = producto;
    prepararGaleria(producto);
    document.getElementById("producto-titulo").textContent = producto.name.trim();
    document.getElementById("producto-descripcion").textContent =
      producto.description || ("Producto de la categoria " + producto.category + ".");
    document.getElementById("producto-precio").textContent = formatoPrecio(producto.price);
    valoracionFicha?.destruir();
    valoracionFicha = window.MysticRatings.crear(producto);
    document.getElementById("valoracion-ficha").replaceChildren(valoracionFicha.elemento);
    document.getElementById("favorito-ficha").replaceChildren(window.MysticFavoritos.crear(producto));
    tonoFotoActual = "original";
    nombreTonoActual = "Original";
    if (galeriaWrap) galeriaWrap.dataset.tonoFoto = "original";
    if (window.MysticVisor3D?.aplicarTono) {
      window.MysticVisor3D.aplicarTono("original");
    } else {
      const muestras = document.getElementById("paleta-muestras");
      muestras?.querySelectorAll('[role="radio"]').forEach((el) => {
        el.setAttribute("aria-checked", String(el.dataset.tone === "original"));
      });
    }
    restablecer();
    ficha.showModal();
    producto3DCargado = null;
    window.MysticVisor3D?.cerrar?.();
    cambiarModoVisor(false);
  }
  const temporizadoresAgregar = new WeakMap();
  function confirmarAgregado(boton) {
    clearTimeout(temporizadoresAgregar.get(boton));
    const texto = boton.dataset.textoOriginal || boton.textContent;
    boton.dataset.textoOriginal = texto;
    boton.textContent = "Agregado al carrito";
    temporizadoresAgregar.set(boton, setTimeout(() => {
      boton.textContent = texto;
      temporizadoresAgregar.delete(boton);
    }, 1600));
  }
  const agregarDetalle = document.getElementById("agregar-detalle");
  agregarDetalle.addEventListener("click", () => {
    if (!seleccionado) return;
    agregarProductoAlCarrito(seleccionado, tonoFotoActual, nombreTonoActual);
    confirmarAgregado(agregarDetalle);
  });

  function crearTarjeta(producto) {
    const columna = document.createElement("div");
    columna.className = "col-12 col-sm-6 col-lg-3";
    const tarjeta = document.createElement("article");
    tarjeta.className = "custom-card";
    const botonImagen = document.createElement("button");
    botonImagen.type = "button";
    botonImagen.className = "imagen-producto";
    botonImagen.setAttribute("aria-label", "Ver ficha de " + producto.name.trim());
    const imagen = document.createElement("img");
    imagen.src = rutaImagen(producto);
    imagen.alt = producto.name.trim();
    imagen.loading = "lazy";
    const pista = document.createElement("span");
    pista.className = "ver-ficha";
    pista.textContent = "Explorar imagen";
    botonImagen.append(imagen, pista);
    botonImagen.addEventListener("click", () => abrirFicha(producto));

    const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");
    botonImagen.addEventListener("pointermove", (evento) => {
      if (evento.pointerType !== "mouse" || movimientoReducido.matches) return;
      const limites = botonImagen.getBoundingClientRect();
      const x = (evento.clientX - limites.left) / limites.width - 0.5;
      const y = (evento.clientY - limites.top) / limites.height - 0.5;
      imagen.style.setProperty("--giro-x", (-y * 16) + "deg");
      imagen.style.setProperty("--giro-y", (x * 16) + "deg");
    });
    const restablecer = () => {
      imagen.style.removeProperty("--giro-x");
      imagen.style.removeProperty("--giro-y");
    };
    botonImagen.addEventListener("pointerleave", restablecer);
    botonImagen.addEventListener("pointercancel", restablecer);

    const cuerpo = document.createElement("div");
    cuerpo.className = "tarjeta-cuerpo";
    const titulo = document.createElement("h2");
    titulo.textContent = producto.name.trim();
    const precio = document.createElement("p");
    precio.className = "precio-tarjeta";
    precio.textContent = formatoPrecio(producto.price);
    const agregar = document.createElement("button");
    agregar.type = "button";
    agregar.className = "accion-principal";
    agregar.textContent = "Agregar al carrito";
    agregar.addEventListener("click", () => {
      agregarProductoAlCarrito(producto);
      confirmarAgregado(agregar);
    });
    const valoracion = window.MysticRatings.crear(producto);
    cuerpo.append(titulo, precio, valoracion.elemento, agregar);
    const media = document.createElement("div");
    media.className = "producto-media";
    media.append(botonImagen, window.MysticFavoritos.crear(producto));
    tarjeta.append(media, cuerpo);
    columna.append(tarjeta);
    return columna;
  }

  try {
    let catalogo = window.donasLocales;
    if (window.location.protocol !== "file:") {
      try {
        const respuesta = await fetch("./assets/data/data_donas.json");
        if (!respuesta.ok) throw new Error("No se pudo cargar el catálogo");
        const datos = await respuesta.json();
        if (!Array.isArray(datos)) throw new Error("Catálogo inválido");
        catalogo = datos;
      } catch (error) {
        console.warn("Se usará el catálogo local.", error);
      }
    }
    if (!Array.isArray(catalogo)) throw new Error("Catálogo inválido");
    const buscar = document.getElementById("buscar-producto");
    const categoria = document.getElementById("filtrar-categoria");
    const resultados = document.getElementById("resultados-catalogo");
    const limpiar = document.getElementById("limpiar-filtros");
    const ordenar = document.getElementById("ordenar-productos");
    const vista = document.getElementById("vista-catalogo");
    let vistaActual = 0;
    const normalizar = texto => String(texto || "").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
    const categorias = [...new Set(catalogo.map(p => normalizar(p.category)).filter(Boolean))];
    categorias.sort((a, b) => a.localeCompare(b, "es"));
    for (const valor of categorias) {
      const opcion = document.createElement("option");
      opcion.value = valor;
      const etiqueta = valor.replace(/[_-]+/g, " ");
      opcion.textContent = etiqueta.charAt(0).toLocaleUpperCase("es") + etiqueta.slice(1);
      categoria.append(opcion);
    }
    const tarjetas = catalogo.map(crearTarjeta);
    function filtrarCatalogo() {
      const consulta = normalizar(buscar.value);
      const visibles = tarjetas.map((tarjeta, i) => ({ tarjeta, producto: catalogo[i], i })).filter(({ producto }) => {
        const texto = normalizar(producto.name + " " + (producto.description || ""));
        return (!consulta || texto.includes(consulta)) &&
          (!categoria.value || normalizar(producto.category) === categoria.value) &&
          (!vistaActual || window.MysticFavoritos.tiene(producto));
      });
      const porNombre = (a, b) => a.producto.name.localeCompare(b.producto.name, "es");
      if (ordenar.value === "precio-asc") visibles.sort((a, b) => Number(a.producto.price) - Number(b.producto.price));
      if (ordenar.value === "precio-desc") visibles.sort((a, b) => Number(b.producto.price) - Number(a.producto.price));
      if (ordenar.value === "nombre") visibles.sort(porNombre);
      if (ordenar.value === "valoracion") visibles.sort((a, b) =>
        window.MysticRatings.valor(b.producto) - window.MysticRatings.valor(a.producto) || a.i - b.i);
      const foco = contenedor.contains(document.activeElement) ? document.activeElement : null;
      const aplicarCambios = () => {
        contenedor.replaceChildren(...visibles.map(x => x.tarjeta));
        window.MysticFavoritos.refrescar();
        if (foco) {
          if (contenedor.contains(foco)) foco.focus({ preventScroll: true });
          else vista.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
        }
        resultados.textContent = visibles.length === 0 ?
          (vistaActual && !consulta && !categoria.value ? "Aún no tienes productos favoritos." : "No encontramos productos con esos filtros.") :
          `${visibles.length} ${visibles.length === 1 ? "producto" : "productos"}`;
        limpiar.hidden = !consulta && !categoria.value && !vistaActual && ordenar.value === "original";
      };
      const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!movimientoReducido && typeof document.startViewTransition === "function" && tarjetas.every(t => t.isConnected || visibles.some(v => v.tarjeta === t))) {
        document.startViewTransition(aplicarCambios);
      } else {
        aplicarCambios();
      }
    }
    const segmentos = window.Mystic3DWeb.rubberSegment(vista, { onChange: ({ index }) => {
      vistaActual = index;
      filtrarCatalogo();
    } });
    const luces = window.Mystic3DWeb.spotlightGrid(tarjetas.map(t => t.firstElementChild));
    luces.bind(contenedor);
    buscar.addEventListener("input", filtrarCatalogo);
    categoria.addEventListener("change", filtrarCatalogo);
    ordenar.addEventListener("change", filtrarCatalogo);
    document.addEventListener("favoritos-cambio", filtrarCatalogo);
    document.addEventListener("valoracion-cambio", () => {
      if (ordenar.value === "valoracion") filtrarCatalogo();
    });
    limpiar.addEventListener("click", () => {
      buscar.value = "";
      categoria.value = "";
      ordenar.value = "original";
      segmentos.select(0);
      filtrarCatalogo();
      buscar.focus();
    });
    filtrarCatalogo();
  } catch (error) {
    console.error(error);
    contenedor.textContent = "No se pudo cargar el catálogo de productos.";
  }
});

function rutaImagen(producto) {
  return "assets/img-products/" + producto.image + ".jpg";
}

function formatoPrecio(precio) {
  const valor = Number(precio);
  return "$" + valor.toLocaleString("es-CL", { minimumFractionDigits: Number.isInteger(valor) ? 0 : 2, maximumFractionDigits: 2 });
}
