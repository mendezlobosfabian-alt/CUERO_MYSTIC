// Genera el comprobante PNG localmente, sin subir fotografías a un servidor.
window.MysticPedidoFoto = (() => {
  let cargaCopia = null;
  function cargarCopiaLocal() {
    if (window.MysticFotosLocales) return Promise.resolve(window.MysticFotosLocales);
    if (cargaCopia) return cargaCopia;
    cargaCopia = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("assets/js/pedido-fotos-locales.js", document.baseURI).href;
      script.onload = () => window.MysticFotosLocales
        ? resolve(window.MysticFotosLocales)
        : reject(new Error("La copia de fotografías no está disponible."));
      script.onerror = () => reject(new Error("No se pudo cargar la copia de fotografías."));
      document.head.append(script);
    }).catch(error => { cargaCopia = null; throw error; });
    return cargaCopia;
  }

  function cargarFoto(src) {
    return new Promise((resolve, reject) => {
      const imagen = new Image();
      imagen.onload = () => resolve(imagen);
      imagen.onerror = () => reject(new Error("No se pudo cargar una fotografía."));
      imagen.src = src;
    });
  }

  async function cargarLogo() {
    try {
      const src = location.protocol === "file:"
        ? (await cargarCopiaLocal()).__logo
        : new URL("assets/imgs/logo-mystic.png", document.baseURI).href;
      if (!src) throw new Error("Logo no disponible.");
      return await cargarFoto(src);
    } catch {
      return null;
    }
  }

  function textoAjustado(ctx, texto, x, y, ancho, salto, maxLineas) {
    const palabras = String(texto).split(/\s+/);
    let linea = "", fila = 0;
    for (const palabra of palabras) {
      const siguiente = linea ? linea + " " + palabra : palabra;
      if (linea && ctx.measureText(siguiente).width > ancho) {
        ctx.fillText(linea, x, y + fila * salto, ancho);
        fila++;
        linea = palabra;
        if (fila === maxLineas - 1) break;
      } else linea = siguiente;
    }
    if (fila < maxLineas) ctx.fillText(linea, x, y + fila * salto, ancho);
    return Math.min(fila + 1, maxLineas);
  }

  async function dibujar(productos, usarCopia, formato, fechaPedido) {
    const logo = await cargarLogo();
    const copia = usarCopia ? await cargarCopiaLocal() : null;
    const fotos = [];
    for (const producto of productos) {
      let src = copia ? copia[producto.image] : rutaImagen(producto);
      if (!src) throw new Error("Falta la fotografía de " + producto.name.trim() + ".");
      if (producto.tono && producto.tono !== "original") {
        if (!window.MysticFotoTonos?.renderizar) throw new Error("No se pudo preparar el tono.");
        src = await window.MysticFotoTonos.renderizar(src, producto.tono);
      }
      fotos.push(await cargarFoto(src));
    }
    const ancho = 920, cabecera = 150, fila = 168, pie = 100;
    const alto = cabecera + fila * productos.length + pie;
    const escala = Math.min(1, Math.sqrt(12000000 / (ancho * alto)), 16000 / alto);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(ancho * escala);
    canvas.height = Math.round(alto * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo crear la imagen.");
    ctx.scale(escala, escala);
    ctx.fillStyle = "#fff9f1";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.fillStyle = "#30231d";
    ctx.fillRect(0, 0, ancho, cabecera);
    ctx.fillStyle = "#efbd87";
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("MYSTIC LEATHER", 34, 44);
    ctx.fillStyle = "#fff9f1";
    ctx.font = "bold 38px Arial, sans-serif";
    ctx.fillText("Detalle del pedido", 34, 103);
    const fechaTexto = new Intl.DateTimeFormat("es-CL", {
      weekday: "long", day: "2-digit", month: "long", year: "numeric",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(fechaPedido || new Date());
    ctx.fillStyle = "#60a5fa";
    ctx.font = "bold 18px Arial, sans-serif";
    ctx.fillText("Compra: " + fechaTexto, 34, 139, ancho - 200);
    if (logo) {
      const anchoLogo = 112, altoLogo = 102;
      const factorLogo = Math.min(anchoLogo / logo.width, altoLogo / logo.height);
      const logoAncho = logo.width * factorLogo;
      const logoAlto = logo.height * factorLogo;
      ctx.drawImage(logo, ancho - 34 - logoAncho, (cabecera - logoAlto) / 2, logoAncho, logoAlto);
    }
    let total = 0;
    productos.forEach((producto, i) => {
      const y = cabecera + i * fila;
      const foto = fotos[i];
      const lado = 132;
      const factor = Math.min(lado / foto.width, lado / foto.height);
      const w = foto.width * factor, h = foto.height * factor;
      ctx.fillStyle = "#e9dacc";
      ctx.fillRect(34, y + 18, lado, lado);
      ctx.drawImage(foto, 34 + (lado - w) / 2, y + 18 + (lado - h) / 2, w, h);
      ctx.fillStyle = "#30231d";
      ctx.font = "bold 25px Arial, sans-serif";
      const lineas = textoAjustado(ctx, producto.name.trim(), 188, y + 39, 690, 28, 2);
      const inicio = y + 45 + (lineas - 1) * 28;
      ctx.font = "20px Arial, sans-serif";
      ctx.fillStyle = "#604d40";
      ctx.fillText("Tono " + (producto.tonoNombre || "Original") + "  ·  Cantidad " + producto.cantidad, 188, inicio + 27, 690);
      ctx.fillText("Precio unitario " + formatoPrecio(producto.price), 188, inicio + 53, 690);
      const importe = Number(producto.price) * producto.cantidad;
      total += importe;
      ctx.fillStyle = "#854529";
      ctx.font = "bold 22px Arial, sans-serif";
      ctx.fillText("Subtotal " + formatoPrecio(importe), 188, inicio + 81, 690);
      ctx.fillStyle = "#ddcbbc";
      ctx.fillRect(34, y + fila - 1, ancho - 68, 1);
    });
    ctx.fillStyle = "#30231d";
    ctx.font = "bold 29px Arial, sans-serif";
    ctx.fillText("Total de la compra", 34, alto - 36);
    ctx.textAlign = "right";
    ctx.fillText(formatoPrecio(total), ancho - 34, alto - 36);
    return new Promise((resolve, reject) => {
      try {
        const tipo = formato === "png" ? "image/png" : "image/jpeg";
        canvas.toBlob(blob => {
          if (!blob || blob.type !== tipo) reject(new Error("No se pudo guardar la imagen en ese formato."));
          else resolve(blob);
        }, tipo, .94);
      } catch (error) { reject(error); }
    });
  }

  async function crear(productos, formato = "png", fechaPedido = new Date()) {
    if (!["jpg", "png"].includes(formato)) formato = "png";
    if (location.protocol === "file:") return dibujar(productos, true, formato, fechaPedido);
    try {
      return await dibujar(productos, false, formato, fechaPedido);
    } catch {
      // También permite exportar si el navegador bloquea una imagen del servidor.
      return dibujar(productos, true, formato, fechaPedido);
    }
  }
  async function fuenteLocal(imagen) {
    const copia = await cargarCopiaLocal();
    return copia[imagen] || null;
  }
  return { crear, fuenteLocal };
})();
