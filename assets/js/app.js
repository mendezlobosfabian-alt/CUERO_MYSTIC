const CLAVE_CARRITO = "mysticLeather.carrito.v1";
const articulosCarrito = new Map();
const dialogCarrito = document.getElementById("carrito-dialog");
const listaCarrito = document.getElementById("carrito-items");
const botonCarrito = document.getElementById("abrir-carrito");
const botonWhatsApp = document.getElementById("enviar-whatsapp");
const barraDeshacer = document.getElementById("carrito-deshacer-barra");
const textoDeshacer = document.getElementById("carrito-deshacer-texto");
const botonDeshacer = document.getElementById("carrito-deshacer");
const botonVaciar = document.getElementById("vaciar-carrito");
const confirmacionVaciado = document.getElementById("confirmar-vaciado");
const botonCancelarVaciado = document.getElementById("cancelar-vaciado");
const botonAceptarVaciado = document.getElementById("aceptar-vaciado");
const dialogPedido = document.getElementById("pedido-dialog");
const listaPedido = document.getElementById("pedido-productos");
const botonFotoPedido = document.getElementById("compartir-foto-pedido");
const estadoFotoPedido = document.getElementById("pedido-estado");
const formatoFotoPedido = document.getElementById("formato-foto-pedido");
let archivoPedido = null;
let extensionPedido = "png";
let generacionPedido = 0;
// Número existente de la tienda, en formato internacional sin el signo +.
const numeroWhatsApp = "56994151128"; //aqui va el numero de whatsapp de la tienda
let ultimoEliminado = null;
let pedidoSolicitado = false;

function guardarCarrito() {
  try {
    localStorage.setItem(CLAVE_CARRITO, JSON.stringify([...articulosCarrito.entries()]));
  } catch { /* El carrito sigue disponible durante esta visita. */ }
}

function cargarCarrito() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO) || "[]");
    if (!Array.isArray(guardado)) return;
    articulosCarrito.clear();
    for (const par of guardado) {
      if (!Array.isArray(par) || typeof par[0] !== "string" || !par[1] || typeof par[1].name !== "string") continue;
      const cantidad = Math.max(1, Math.min(99, Math.round(Number(par[1].cantidad) || 1)));
      articulosCarrito.set(par[0], { ...par[1], cantidad });
    }
  } catch { /* Ignora datos almacenados inválidos. */ }
}
cargarCarrito();

function abrirCarrito() {
  if (!dialogCarrito.open) dialogCarrito.showModal();
  if (!pedidoSolicitado) window.iniciarSakuraCarrito?.();
}
dialogCarrito.addEventListener("close", () => window.detenerSakuraCarrito?.());

botonCarrito.addEventListener("click", (evento) => {
  evento.preventDefault();
  abrirCarrito();
});

document.querySelectorAll("[data-cerrar]").forEach((boton) => {
  boton.addEventListener("click", () => document.getElementById(boton.dataset.cerrar).close());
});

document.querySelectorAll("dialog").forEach((dialogo) => {
  dialogo.addEventListener("click", (evento) => {
    if (evento.target !== dialogo) return;
    const rect = dialogo.getBoundingClientRect();
    if (evento.clientX < rect.left || evento.clientX > rect.right ||
        evento.clientY < rect.top || evento.clientY > rect.bottom) dialogo.close();
  });
});

function agregarProductoAlCarrito(producto, tono = "original", tonoNombre = "Original") {
  pedidoSolicitado = false;
  const id = tono === "original" ? producto.image : producto.image + "::" + tono;
  const existente = articulosCarrito.get(id);
  if (existente) existente.cantidad++;
  else articulosCarrito.set(id, { ...producto, tono, tonoNombre, cantidad: 1 });
  ultimoEliminado = null;
  guardarCarrito();
  actualizarCarrito();
  document.getElementById("aviso-carrito").textContent = producto.name.trim() + " agregado al carrito.";
}

function cambiarCantidad(id, cambio) {
  const producto = articulosCarrito.get(id);
  if (!producto) return;
  producto.cantidad += cambio;
  if (producto.cantidad <= 0) {
    ultimoEliminado = { id, producto: { ...producto, cantidad: 1 } };
    articulosCarrito.delete(id);
    if (textoDeshacer) textoDeshacer.textContent = `Se quitó "${producto.name.trim()}".`;
    document.getElementById("aviso-carrito").textContent = producto.name.trim() + " quitado del carrito.";
  } else {
    ultimoEliminado = null;
  }
  guardarCarrito();
  actualizarCarrito();
  const siguiente = Array.from(listaCarrito.querySelectorAll("button"))
    .find((boton) => boton.dataset.id === id && boton.dataset.cambio === String(cambio));
  if (siguiente) siguiente.focus();
  else if (ultimoEliminado && botonDeshacer) botonDeshacer.focus();
}

function eliminarProductoCarrito(id) {
  const producto = articulosCarrito.get(id);
  if (!producto) return;
  ultimoEliminado = { id, producto: { ...producto } };
  articulosCarrito.delete(id);
  textoDeshacer.textContent = `Se quitó "${producto.name.trim()}".`;
  document.getElementById("aviso-carrito").textContent = producto.name.trim() + " quitado del carrito.";
  guardarCarrito();
  actualizarCarrito();
  botonDeshacer.focus();
}

function cambiarTonoCarrito(id, tono) {
  const producto = articulosCarrito.get(id);
  if (!producto || (producto.tono || "original") === tono.id) return;
  const nuevoId = tono.id === "original" ? producto.image : producto.image + "::" + tono.id;
  const existente = articulosCarrito.get(nuevoId);
  if (existente) {
    existente.cantidad += producto.cantidad;
    articulosCarrito.delete(id);
  } else {
    const entradas = Array.from(articulosCarrito, ([clave, valor]) => clave === id
      ? [nuevoId, { ...valor, tono: tono.id, tonoNombre: tono.label }]
      : [clave, valor]);
    articulosCarrito.clear();
    entradas.forEach(([clave, valor]) => articulosCarrito.set(clave, valor));
  }
  guardarCarrito();
  actualizarCarrito();
  const muestra = Array.from(listaCarrito.querySelectorAll("[data-tono-carrito]"))
    .find(boton => boton.dataset.id === nuevoId && boton.dataset.tonoCarrito === tono.id);
  muestra?.focus();
  document.getElementById("aviso-carrito").textContent =
    producto.name.trim() + " actualizado al tono " + tono.label + ".";
}

function crearPaletaCarrito(id, producto) {
  const bloque = document.createElement("div");
  bloque.className = "carrito-paleta";
  const titulo = document.createElement("span");
  titulo.className = "paleta-titulo";
  titulo.textContent = "Tonos de cuero";
  const muestras = document.createElement("div");
  muestras.className = "paleta-muestras";
  muestras.setAttribute("role", "radiogroup");
  muestras.setAttribute("aria-label", "Tono de cuero de " + producto.name.trim());
  const activo = producto.tono || "original";
  const paleta = window.MysticFotoTonos?.PALETA || [];
  paleta.forEach((tono, indice) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "paleta-muestra";
    boton.setAttribute("role", "radio");
    boton.setAttribute("aria-checked", String(tono.id === activo));
    boton.setAttribute("aria-label", "Tono " + tono.label);
    boton.tabIndex = tono.id === activo ? 0 : -1;
    boton.dataset.id = id;
    boton.dataset.tonoCarrito = tono.id;
    boton.style.setProperty("--swatch-color", tono.swatch);
    const color = document.createElement("span");
    color.className = "paleta-color";
    color.setAttribute("aria-hidden", "true");
    const nombre = document.createElement("span");
    nombre.className = "paleta-nombre";
    nombre.textContent = tono.label;
    boton.append(color, nombre);
    boton.addEventListener("click", () => cambiarTonoCarrito(id, tono));
    boton.addEventListener("keydown", evento => {
      const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[evento.key];
      if (!paso) return;
      evento.preventDefault();
      cambiarTonoCarrito(id, paleta[(indice + paso + paleta.length) % paleta.length]);
    });
    muestras.append(boton);
  });
  bloque.append(titulo, muestras);
  return bloque;
}

function cerrarConfirmacionVaciado() {
  confirmacionVaciado.hidden = true;
}

botonVaciar.addEventListener("click", () => {
  if (!articulosCarrito.size) return;
  confirmacionVaciado.hidden = false;
  botonCancelarVaciado.focus();
});
botonCancelarVaciado.addEventListener("click", () => {
  cerrarConfirmacionVaciado();
  botonVaciar.focus();
});
botonAceptarVaciado.addEventListener("click", () => {
  articulosCarrito.clear();
  ultimoEliminado = null;
  cerrarConfirmacionVaciado();
  guardarCarrito();
  actualizarCarrito();
  document.getElementById("aviso-carrito").textContent = "Carrito vaciado.";
  dialogCarrito.querySelector("[data-cerrar]").focus();
});
dialogCarrito.addEventListener("close", cerrarConfirmacionVaciado);

function actualizarCarrito() {
  listaCarrito.replaceChildren();
  let subtotal = 0;
  let unidades = 0;
  for (const [id, producto] of articulosCarrito) {
    subtotal += producto.price * producto.cantidad;
    unidades += producto.cantidad;
    const fila = document.createElement("div");
    fila.className = "carrito-fila";
    const imagen = document.createElement("img");
    imagen.src = rutaImagen(producto);
    imagen.alt = "";
    aplicarFotoPedido(imagen, producto);
    const datos = document.createElement("div");
    const nombre = document.createElement("h3");
    nombre.textContent = producto.name.trim();
    const precio = document.createElement("p");
    precio.textContent = formatoPrecio(producto.price * producto.cantidad);
    const tono = document.createElement("small");
    tono.textContent = "Tono " + (producto.tonoNombre || "Original");
    const controles = document.createElement("div");
    controles.className = "cantidad-controles";
    for (const cambio of [-1, 1]) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.textContent = cambio < 0 ? "−" : "+";
      boton.dataset.id = id;
      boton.dataset.cambio = String(cambio);
      boton.setAttribute("aria-label", (cambio < 0 ? "Quitar una unidad de " : "Añadir una unidad de ") + producto.name.trim());
      boton.addEventListener("click", () => cambiarCantidad(id, cambio));
      if (cambio > 0) {
        const cantidad = document.createElement("span");
        cantidad.textContent = producto.cantidad;
        controles.append(cantidad);
      }
      controles.append(boton);
    }
    datos.append(nombre, tono, precio, controles);
    datos.className = "carrito-datos";
    const eliminar = document.createElement("button");
    eliminar.type = "button";
    eliminar.className = "carrito-eliminar";
    eliminar.setAttribute("aria-label", "Eliminar " + producto.name.trim() + " del carrito");
    eliminar.title = "Eliminar producto";
    eliminar.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg>';
    eliminar.addEventListener("click", () => eliminarProductoCarrito(id));
    fila.append(imagen, datos, eliminar, crearPaletaCarrito(id, producto));
    listaCarrito.append(fila);
  }
  if (!articulosCarrito.size) {
    const vacio = document.createElement("p");
    vacio.textContent = "Tu carrito está vacío.";
    listaCarrito.append(vacio);
  }
  document.getElementById("subtotal").textContent = formatoPrecio(subtotal);
  document.getElementById("contador-carrito").textContent = unidades;
  botonWhatsApp.disabled = !articulosCarrito.size;
  botonVaciar.disabled = !articulosCarrito.size;
  if (!articulosCarrito.size) cerrarConfirmacionVaciado();
  if (barraDeshacer) barraDeshacer.hidden = !ultimoEliminado;
}

function construirResumenPedido() {
  const productos = Array.from(articulosCarrito.values());
  const lineas = productos.map((producto, indice) => [
    "🛍️ *Producto " + (indice + 1) + " · " + producto.name.trim() + "*",
    "🎨 Tono: " + (producto.tonoNombre || "Original"),
    "📦 Cantidad: " + producto.cantidad,
    "🏷️ Precio unitario: " + formatoPrecio(producto.price),
    "💵 *Subtotal: " + formatoPrecio(producto.price * producto.cantidad) + "*"
  ].join("\n"));
  const total = productos.reduce((suma, producto) => suma + producto.price * producto.cantidad, 0);
  const separador = "──────────────";
  return [
    "👋 ¡Hola, Mystic Leather!",
    "Me gustaría realizar este pedido.",
    "",
    "🧾 *RESUMEN DEL PEDIDO*",
    separador,
    lineas.join("\n\n" + separador + "\n\n"),
    separador,
    "💰 *TOTAL: " + formatoPrecio(total) + "*",
    "",
    "✨ ¡Muchas gracias por su atención!"
  ].join("\n");
}

botonDeshacer?.addEventListener("click", () => {
  if (!ultimoEliminado) return;
  const { id, producto } = ultimoEliminado;
  const existente = articulosCarrito.get(id);
  if (existente) existente.cantidad += producto.cantidad;
  else articulosCarrito.set(id, producto);
  ultimoEliminado = null;
  guardarCarrito();
  actualizarCarrito();
  document.getElementById("aviso-carrito").textContent = producto.name.trim() + " restaurado al carrito.";
});

function aplicarFotoPedido(imagen, producto) {
  if (!producto.tono || producto.tono === "original" || !window.MysticFotoTonos?.renderizar) return;
  const fuente = location.protocol === "file:"
    ? window.MysticPedidoFoto?.fuenteLocal(producto.image)
    : Promise.resolve(rutaImagen(producto));
  Promise.resolve(fuente)
    .then(src => {
      if (!src) throw new Error("Fotografía local no disponible.");
      return window.MysticFotoTonos.renderizar(src, producto.tono);
    })
    .then(url => { imagen.src = url; })
    .catch(() => { /* Conserva la fotografía original si no se puede recolorear. */ });
}

function mostrarRevisionPedido() {
  const productos = Array.from(articulosCarrito.values(), producto => ({ ...producto }));
  if (!productos.length) { dialogPedido.close(); return; }
  const generacion = ++generacionPedido;
  const formato = formatoFotoPedido.value;
  archivoPedido = null;
  botonFotoPedido.disabled = true;
  estadoFotoPedido.textContent = "Preparando la foto del pedido…";
  listaPedido.replaceChildren();
  let total = 0;
  for (const producto of productos) {
    const importe = Number(producto.price) * producto.cantidad;
    total += importe;
    const fila = document.createElement("article");
    fila.className = "pedido-producto";
    const imagen = document.createElement("img");
    imagen.src = rutaImagen(producto);
    imagen.alt = producto.name.trim();
    aplicarFotoPedido(imagen, producto);
    const datos = document.createElement("div");
    const nombre = document.createElement("h3");
    nombre.textContent = producto.name.trim();
    const tono = document.createElement("p");
    tono.textContent = "Tono de color " + (producto.tonoNombre || "Original");
    const cantidad = document.createElement("p");
    cantidad.textContent = "Cantidad " + producto.cantidad + " · Precio unitario " + formatoPrecio(producto.price);
    const subtotal = document.createElement("strong");
    subtotal.textContent = "Subtotal " + formatoPrecio(importe);
    datos.append(nombre, tono, cantidad, subtotal);
    fila.append(imagen, datos);
    listaPedido.append(fila);
  }
  document.getElementById("pedido-total").textContent = formatoPrecio(total);
  document.getElementById("abrir-chat-pedido").href =
    "https://wa.me/" + numeroWhatsApp + "?text=" + encodeURIComponent(construirResumenPedido());
  if (!dialogPedido.open) dialogPedido.showModal();
  window.MysticPedidoFoto.crear(productos, formato).then(blob => {
    if (generacion !== generacionPedido || !dialogPedido.open) return;
    archivoPedido = blob;
    extensionPedido = formato;
    document.getElementById("texto-foto-pedido").textContent = "Guardar foto del pedido";
    estadoFotoPedido.textContent = "Foto lista para guardar en tu dispositivo.";
    botonFotoPedido.disabled = false;
  }).catch(error => {
    if (generacion !== generacionPedido) return;
    console.error("No se pudo generar el comprobante:", error);
    estadoFotoPedido.textContent = "No se pudo preparar la foto. Puedes reintentar la descarga.";
    document.getElementById("texto-foto-pedido").textContent = "Reintentar preparar foto";
    botonFotoPedido.disabled = false;
  });
}

function descargarFotoPedido() {
  if (!archivoPedido) return;
  const url = URL.createObjectURL(archivoPedido);
  const enlace = document.createElement("a");
  enlace.href = url;
  const descargaDisponible = "download" in enlace;
  if (descargaDisponible) enlace.download = "pedido-mystic-leather." + extensionPedido;
  else { enlace.target = "_blank"; enlace.rel = "noopener"; }
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  estadoFotoPedido.textContent = descargaDisponible
    ? "Descarga solicitada. Busca el PNG en las descargas de tu dispositivo."
    : "Guarda la imagen desde la vista que se abrió.";
}

botonFotoPedido.addEventListener("click", () => {
  if (!archivoPedido) { mostrarRevisionPedido(); return; }
  descargarFotoPedido();
});
formatoFotoPedido.addEventListener("change", () => {
  if (dialogPedido.open) mostrarRevisionPedido();
});
document.getElementById("cerrar-pedido").addEventListener("click", () => dialogPedido.close());
dialogPedido.addEventListener("close", () => {
  generacionPedido++;
  archivoPedido = null;
});

botonWhatsApp.addEventListener("click", () => {
  if (!articulosCarrito.size) return;
  pedidoSolicitado = true;
  window.detenerSakuraCarrito?.();
  mostrarRevisionPedido();
});

window.addEventListener("storage", (evento) => {
  if (evento.key !== CLAVE_CARRITO && evento.key !== null) return;
  cargarCarrito();
  ultimoEliminado = null;
  actualizarCarrito();
  if (dialogPedido.open) {
    if (articulosCarrito.size) mostrarRevisionPedido();
    else dialogPedido.close();
  }
});

actualizarCarrito();
