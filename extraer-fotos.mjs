// extraer-fotos.mjs — corre UNA VEZ antes de reemplazar daro.html:
//   node extraer-fotos.mjs
// Lee el daro.html ORIGINAL (del repo) y guarda las fotos embebidas como archivos.
// Después subí daro.jpg y daro-keeper.jpg junto al nuevo daro.html.
import {readFileSync, writeFileSync} from 'node:fs';

const html = readFileSync('daro.html', 'utf8'); // el archivo ORIGINAL, antes de reemplazarlo
const re = /data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/g;
const found = [...html.matchAll(re)];
if (!found.length) { console.log('No encontré fotos embebidas en daro.html'); process.exit(1); }
const names = ['daro.jpg', 'daro-keeper.jpg'];
found.slice(0, 2).forEach((m, i) => {
  const name = names[i] || `daro-extra-${i}.jpg`;
  writeFileSync(name, Buffer.from(m[1], 'base64'));
  console.log('✅', name, Math.round(m[1].length * 3 / 4 / 1024) + ' KB');
});
console.log('Listo. Ahora sí reemplazá daro.html por la versión nueva.');
