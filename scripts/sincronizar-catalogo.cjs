const fs = require("node:fs");
const path = require("node:path");

const raiz = path.resolve(__dirname, "..");
const json = fs.readFileSync(path.join(raiz, "assets/data/data_donas.json"), "utf8");
const donas = JSON.parse(json);
if (!Array.isArray(donas)) throw new Error("El catálogo debe ser una lista");

fs.writeFileSync(
  path.join(raiz, "assets/js/data_donas.js"),
  "// Copia del catálogo para abrir index.html directamente.\nwindow.donasLocales = " +
    json.trim() + ";\n"
);
