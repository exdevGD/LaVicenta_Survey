'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'data', 'asesores.json');

if (!fs.existsSync(DATA)) {
  console.error('✖ Falta data/asesores.json. Copia data/asesores.example.json y llénalo.');
  process.exit(1);
}

let data;
try {
  data = JSON.parse(fs.readFileSync(DATA, 'utf8').replace(/^\uFEFF/, ''));
} catch (e) {
  // No se imprime el contenido: los logs de Actions pueden ser públicos
  console.error('✖ data/asesores.json no es un JSON válido. Revisa el archivo (o el secreto ASESORES_JSON en GitHub).');
  process.exit(1);
}
const template = fs.readFileSync(path.join(SRC, 'template.html'), 'utf8');

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const render = (vars) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in vars)) throw new Error(`Variable sin valor en la plantilla: {{${key}}}`);
    return escapeHtml(vars[key]);
  });

// Validación básica
const { negocio, asesores } = data;
if (!negocio || !negocio.resenaUrl || !negocio.telefono) throw new Error('negocio.resenaUrl y negocio.telefono son obligatorios');
if (!Array.isArray(asesores) || asesores.length === 0) throw new Error('asesores debe ser una lista con al menos un elemento');
// Rol y frase: cada asesor puede tener los suyos; si no, se usa el del negocio y, si tampoco, el texto por defecto
const DEFAULTS = { rol: 'Asesor gastronómico', frase: 'Te ayudo a elegir el platillo perfecto.' };
const MAX_LEN = { rol: 40, frase: 120 };
const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const elegir = (a, campo) => texto(a[campo]) || texto(negocio[campo]) || DEFAULTS[campo];

const slugs = new Set();
for (const a of asesores) {
  if (!a.nombre || !a.slug) throw new Error(`Cada asesor necesita "slug" y "nombre" (revisa el asesor #${asesores.indexOf(a) + 1})`);
  if (!/^[a-z0-9-]+$/.test(a.slug)) throw new Error(`Slug inválido "${a.slug}" (usa minúsculas, números y guiones)`);
  if (slugs.has(a.slug)) throw new Error(`Slug repetido: ${a.slug}`);
  slugs.add(a.slug);
  for (const campo of ['rol', 'frase']) {
    if (a[campo] != null && typeof a[campo] !== 'string') throw new Error(`"${campo}" del asesor "${a.slug}" debe ser texto`);
    if (elegir(a, campo).length > MAX_LEN[campo]) {
      throw new Error(`"${campo}" del asesor "${a.slug}" es muy largo (máximo ${MAX_LEN[campo]} caracteres) y rompería el diseño`);
    }
  }
  // Acentos dañados por codificación (ej. "GonzÃ¡lez")
  if (/[\u00C3\u00C2\uFFFD]/.test([a.nombre, elegir(a, 'rol'), elegir(a, 'frase')].join(' '))) {
    throw new Error(`Acentos dañados en el asesor "${a.slug}": guarda asesores.json en UTF-8 o usa códigos \\u00e1, \\u00e9, \\u00ed, \\u00f3, \\u00fa, \\u00f1`);
  }
}

// URL oficial del sitio
//  - En GitHub Actions la entrega actions/configure-pages (SITE_URL), incluido un dominio propio.
//  - En local: http://localhost:<PORT>/ y también se permite 127.0.0.1.
const PORT = Number(process.env.PORT) || 5173;
let siteUrl = (process.env.SITE_URL || `http://localhost:${PORT}`).trim();
if (!siteUrl.endsWith('/')) siteUrl += '/';
const siteHost = new URL(siteUrl).hostname.toLowerCase();
const allowedHosts = process.env.SITE_URL ? [siteHost] : [siteHost, 'localhost', '127.0.0.1'];
const siteCfg = Buffer.from(JSON.stringify({ h: [...new Set(allowedHosts)], u: siteUrl })).toString('base64');

// Limpia y regenera dist/
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(SRC, 'css'), path.join(DIST, 'css'), { recursive: true });
fs.mkdirSync(path.join(DIST, 'js'), { recursive: true });
const mainJs = fs.readFileSync(path.join(SRC, 'js', 'main.js'), 'utf8');
const CFG_TOKEN = "'__SITE_CFG__'";
if (mainJs.split(CFG_TOKEN).length !== 2) throw new Error(`src/js/main.js debe contener ${CFG_TOKEN} exactamente una vez`);
fs.writeFileSync(path.join(DIST, 'js', 'main.js'), mainJs.replace(CFG_TOKEN, `'${siteCfg}'`));
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
fs.writeFileSync(path.join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log(`Sitio: ${siteUrl}`);

for (const a of asesores) {
  const dir = path.join(DIST, a.slug);
  fs.mkdirSync(dir, { recursive: true });
  const canonicalUrl = new URL(`${a.slug}/`, siteUrl).href;
  fs.writeFileSync(path.join(dir, 'index.html'), render({ ...negocio, nombre: a.nombre, rol: elegir(a, 'rol'), frase: elegir(a, 'frase'), canonicalUrl }));
  // En CI (GitHub Actions) los logs pueden ser públicos: no se imprimen nombres
  console.log(process.env.CI ? `✔ /${a.slug}/` : `✔ /${a.slug}/  →  ${a.nombre}`);
}
console.log(`\n${asesores.length} página(s) generada(s) en dist/`);