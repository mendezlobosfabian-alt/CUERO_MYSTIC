# Carrito de Compras con JavaScript en tiempo REAL 🚀

Este proyecto es una implementación de un carrito de compras dinámico utilizando HTML, CSS, y JavaScript. Incluye funcionalidades como la adición y eliminación de productos, cálculo de subtotales, y envío del pedido por WhatsApp.

## Características principales

1. **Agregar al carrito:**

   - Los productos seleccionados se añaden al carrito con una cantidad inicial de 1.
   - Si el producto ya existe en el carrito, no se duplica; solo se actualiza su cantidad.

2. **Eliminar productos del carrito:**

   - Se puede disminuir la cantidad de productos o eliminarlos por completo si la cantidad llega a 0.

3. **Contador dinámico:**

   - Se actualiza automáticamente para reflejar el número total de unidades en el carrito.

4. **Visualización del carrito:**

   - Panel lateral con productos, controles de cantidad y subtotal.

5. **Fichas de producto:**

   - Las imágenes se inclinan al pasar el cursor sobre ellas.
   - Al pulsar una imagen se abre su descripción y se puede agregar el producto al carrito.

6. **Enviar pedido por WhatsApp:**
   - Función para generar un mensaje con los productos del carrito y abrir WhatsApp Web o la aplicación móvil con el mensaje predefinido.
   - El número de destino se configura en `numeroWhatsApp` en `assets/js/app.js`, con código de país y sin el signo +.

Las descripciones se editan en el campo `description` de `assets/data/data_donas.json`. Son descripciones generales del catálogo. Confirma los ingredientes y alérgenos con el proveedor antes de publicar información alimentaria.

## Instalación y uso

1. **Clona el repositorio:**

   ```bash
   git clone https://github.com/urian121/carrito-de-compras-con-javascript-en-tiempo-real
   ```

2. **Abre el proyecto en el navegador:**

   ```
   En Windows, ejecuta `Abrir Mystic Leather.bat`. Este abre la página por un
   servidor local para que funcionen los módulos 3D y la paleta interactiva.
   Abrir `index.html` directamente con doble clic puede bloquear los módulos 3D
   por las restricciones de seguridad del navegador.

   También puedes iniciar un servidor local desde el directorio del proyecto:

   ```bash
   python -m http.server 8000
   ```

   Abre http://localhost:8000 en el navegador. Si modificas el catálogo JSON y
   quieres abrir el archivo HTML directamente, actualiza su copia local con

   ```bash
   node scripts/sincronizar-catalogo.cjs
   ```
   ```

## Tecnologías utilizadas

- **HTML5**
- **CSS3**
- **JavaScript (ES6)**
- **Bootstrap 5** (estilos de diseño)

## Capturas de pantalla

lista de productos
![](https://raw.githubusercontent.com/urian121/imagenes-proyectos-github/refs/heads/master/carrito-de-compra-con-javascript-lista-products-urian.png)

Carrito de Compras vacio
![](https://raw.githubusercontent.com/urian121/imagenes-proyectos-github/refs/heads/master/carrito-vacio-con-javascript-urian-viera.png)

Carrito de Compras con productos
![](https://raw.githubusercontent.com/urian121/imagenes-proyectos-github/refs/heads/master/carrito-javascript-urian-viera.png)


## 🙌 Cómo puedes apoyar 📢:

✨ **Comparte este proyecto** con otros desarrolladores para que puedan beneficiarse 📢.

☕ **Invítame un café o una cerveza 🍺**:
   - [Paypal](https://www.paypal.me/iamdeveloper86) (`iamdeveloper86@gmail.com`).

### ⚡ ¡No olvides SUSCRIBIRTE a la [Comunidad WebDeveloper](https://www.youtube.com/WebDeveloperUrianViera?sub_confirmation=1)!


#### ⭐ **Déjanos una estrella en GitHub**:
   - Dicen que trae buena suerte 🍀.
**Gracias por tu apoyo 🤓.**


## Galería de cada producto

Al pulsar una foto se abre la galería con miniaturas y zoom. Si el producto
solo tiene una foto, las miniaturas adicionales muestran recortes de detalle.

Para mostrar ángulos reales, guarda las fotos en `assets/img-products/` y
añade al producto del catálogo un campo como este:

```json
"gallery": [
  { "image": "dona_lateral.jpg", "label": "Vista lateral" },
  { "image": "dona_posterior.jpg", "label": "Vista posterior" }
]
```

Después ejecuta `node scripts/sincronizar-catalogo.cjs` para actualizar la copia
local usada al abrir `index.html` directamente.
"# CUERO_MYSTIC" 
"# CUERO_MYSTIC" 
"# CUERO_MYSTIC" 
