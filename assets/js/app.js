const CLAVE_CARRITO = "mysticLeather.carrito.v1";
const articulosCarrito = new Map();
const dialogCarrito = document.getElementById("carrito-dialog");
const listaCarrito = document.getElementById("carrito-items");
const botonCarrito = document.getElementById("abrir-carrito");
const botonWhatsApp = document.getElementById("enviar-whatsapp");
const botonCopiar = document.getElementById("copiar-pedido");
const barraDeshacer = document.getElementById("carrito-deshacer-barra");
const textoDeshacer = document.getElementById("carrito-deshacer-texto");
const botonDeshacer = document.getElementById("carrito-deshacer");
const estadoCopia = document.getElementById("carrito-estado-copia");
// Número existente de la tienda, en formato internacional sin el signo +.
const numeroWhatsApp = "56994151128"; //aqui va el numero de whatsapp de la tienda
let ultimoEliminado = null;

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
}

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

function agregarProductoAlCarrito(producto) {
  const id = producto.image;
  const existente = articulosCarrito.get(id);
  if (existente) existente.cantidad++;
  else articulosCarrito.set(id, { ...producto, cantidad: 1 });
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
    const datos = document.createElement("div");
    const nombre = document.createElement("h3");
    nombre.textContent = producto.name.trim();
    const precio = document.createElement("p");
    precio.textContent = formatoPrecio(producto.price * producto.cantidad);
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
    datos.append(nombre, precio, controles);
    fila.append(imagen, datos);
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
  if (botonCopiar) botonCopiar.disabled = !articulosCarrito.size;
  if (barraDeshacer) barraDeshacer.hidden = !ultimoEliminado;
  if (estadoCopia && !articulosCarrito.size) estadoCopia.textContent = "";
}

function construirResumenPedido() {
  const productos = Array.from(articulosCarrito.values());
  const lineas = productos.map((producto, indice) =>
    (indice + 1) + ". " + producto.name.trim() + " × " + producto.cantidad +
    " — " + formatoPrecio(producto.price * producto.cantidad)
  );
  const total = productos.reduce((suma, producto) => suma + producto.price * producto.cantidad, 0);
  return "¡Hola! Quiero realizar el siguiente pedido:\n\n" +
    lineas.join("\n") + "\n\nTotal: " + formatoPrecio(total) + "\n¡Gracias!";
}

botonDeshacer?.addEventListener("click", () => {
  if (!ultimoEliminado) return;
  const { id, producto } = ultimoEliminado;
  const existente = articulosCarrito.get(id);
  if (existente) existente.cantidad++;
  else articulosCarrito.set(id, producto);
  ultimoEliminado = null;
  guardarCarrito();
  actualizarCarrito();
  document.getElementById("aviso-carrito").textContent = producto.name.trim() + " restaurado al carrito.";
});

botonCopiar?.addEventListener("click", async () => {
  if (!articulosCarrito.size) return;
  const mensaje = construirResumenPedido();
  try {
    await navigator.clipboard.writeText(mensaje);
    if (estadoCopia) estadoCopia.textContent = "Resumen copiado al portapapeles.";
  } catch {
    if (estadoCopia) estadoCopia.textContent = "No se pudo copiar automáticamente; usa Enviar por WhatsApp.";
  }
});

botonWhatsApp.addEventListener("click", () => {
  if (!articulosCarrito.size) return;
  const mensaje = construirResumenPedido();
  window.open("https://wa.me/" + numeroWhatsApp + "?text=" + encodeURIComponent(mensaje), "_blank", "noopener,noreferrer");
});

window.addEventListener("storage", (evento) => {
  if (evento.key !== CLAVE_CARRITO && evento.key !== null) return;
  cargarCarrito();
  ultimoEliminado = null;
  actualizarCarrito();
});

actualizarCarrito();
