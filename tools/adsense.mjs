// Conecta el juego con tu cuenta de AdSense.
//   node tools/adsense.mjs ca-pub-XXXXXXXXXXXXXXXX           (anuncios de prueba)
//   node tools/adsense.mjs ca-pub-XXXXXXXXXXXXXXXX --vivo    (anuncios reales)
import { readFileSync, writeFileSync } from "node:fs";

const [client, mode] = process.argv.slice(2);
if (!/^ca-pub-\d{16}$/.test(client || "")) {
  console.error("Uso: node tools/adsense.mjs ca-pub-(16 dígitos) [--vivo]");
  process.exit(1);
}
const file = (path) => new URL(`../public/${path}`, import.meta.url);
const edit = (path, fn) => writeFileSync(file(path), fn(readFileSync(file(path), "utf8")));

edit("js/ads.js", (s) => s
  .replace(/const CLIENT = "[^"]*";/, `const CLIENT = "${client}";`)
  .replace(/const TEST = (true|false);/, `const TEST = ${mode !== "--vivo"};`));

// Verificación del sitio en AdSense + versión nueva de ads.js
edit("index.html", (s) => s
  .replace(/\n<meta name="google-adsense-account"[^>]*>/, "")
  .replace("</title>", `</title>\n<meta name="google-adsense-account" content="${client}" />`)
  .replace(/js\/ads\.js\?v=(\d+)/, (_, v) => `js/ads.js?v=${Number(v) + 1}`));

writeFileSync(file("ads.txt"), `google.com, ${client.slice(3)}, DIRECT, f08c47fec0942fa0\n`);
console.log("Listo. Revisa con `git diff` y vuelve a desplegar.");
