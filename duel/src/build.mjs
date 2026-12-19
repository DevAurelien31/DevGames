// Reconstruit la page 3D à partir des sources.
// usage : node build.mjs [fichier de sortie]   (par défaut ../3d/index.html)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const read = (p) => readFileSync(at(p), 'utf8');

const page = read('template.html').replace(/\{\{([\w.-]+)\}\}/g, (_, name) => {
  if (name.endsWith('.json')) return JSON.stringify(JSON.parse(readFileSync(at('../data/' + name), 'utf8')));
  const loader = name.endsWith('.css') ? 'css' : 'js';
  const { code } = transformSync(read(name), { loader, minify: true, charset: 'utf8', legalComments: 'inline' });
  return code.trim().replace(/<\/(script|style)/gi, '<\\/$1');
});
const out = process.argv[2] ?? at('../3d/index.html');
writeFileSync(out, page);
console.log('écrit', out, Buffer.byteLength(page), 'octets');
