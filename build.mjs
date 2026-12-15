// Bundle local modules without runtime imports so file:// works offline.
import { readFileSync, writeFileSync } from "node:fs";
import { example } from "./engine.mjs";
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const bundle = (file, names) =>
  "const {" +
  names +
  "}=(()=>{\n" +
  read(file)
    .replace(/^import .*from ["'].*?["'];?\s*$/gm, "")
    .replace(/\bexport\s+(?=(?:const|function|let|class)\b)/g, "") +
  "\nreturn {" +
  names +
  "};})();\n";
let code =
  '"use strict";\nconst meta=' +
  read("product.json") +
  ";\nconst scenario=" +
  read("scenario.json") +
  ";\n" +
  bundle("engine.mjs", "example,analyze") +
  bundle(
    "workspace.mjs",
    "calculate,validate,columns,checkPrintSize,csv,readTable,convert,serialize,gridText,differences,handoffText,handoffDocument,orderedRows,parseGrid,mapGrid",
  ) +
  read("app.js");
let html = read("shell.html")
  .replace("/*STYLE*/", () => read("style.css"))
  .replace("/*SCRIPT*/", () => code.replace(/<\/script/gi, "<\\/script"));
let files = { "index.html": html, "example.json": JSON.stringify(example, null, 2) + "\n" };
for (let [f, text] of Object.entries(files)) {
  if (process.argv.includes("--check")) {
    if (read(f) !== text) throw Error(f + " is stale. Run npm run build.");
  } else writeFileSync(new URL(f, import.meta.url), text);
}
