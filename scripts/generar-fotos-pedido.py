"""Actualiza la copia de fotos del catálogo para abrir la tienda con file://."""
import base64
import json
from pathlib import Path

raiz = Path(__file__).resolve().parents[1]
catalogo = json.loads((raiz / "assets/data/data_donas.json").read_text(encoding="utf-8-sig"))
codigo = (raiz / "assets/js/data_donas.js").read_text(encoding="utf-8-sig")
if "window.donasLocales" in codigo:
    catalogo += json.JSONDecoder().raw_decode(codigo.split("=", 1)[1].lstrip())[0]
fotos = {}
for producto in catalogo:
    nombre = producto.get("image")
    if not isinstance(nombre, str) or Path(nombre).name != nombre:
        continue
    archivo = raiz / "assets/img-products" / (nombre + ".jpg")
    if archivo.is_file():
        fotos[nombre] = "data:image/jpeg;base64," + base64.b64encode(archivo.read_bytes()).decode("ascii")
    else:
        print("Fotografía no encontrada:", nombre)

logo = raiz / "assets/imgs/logo-mystic.png"
if logo.is_file():
    fotos["__logo"] = "data:image/png;base64," + base64.b64encode(logo.read_bytes()).decode("ascii")

destino = raiz / "assets/js/pedido-fotos-locales.js"
destino.write_text(
    "// Generado por scripts/generar-fotos-pedido.py\nwindow.MysticFotosLocales = "
    + json.dumps(fotos, ensure_ascii=True, separators=(",", ":")) + ";\n",
    encoding="utf-8",
)
print(f"{len(fotos)} fotografías guardadas en {destino.name}")
