// Empaqueta los módulos de src/ (con import/export) en un único archivo
// (borrar-en-discord.js) y genera a partir de él el marcador (bookmarklet.txt)
// y la página activar.html.
//
//   node generar.js   (o: npm run build)
//
// El bundle es un solo IIFE porque tiene que poder pegarse de una vez en la
// consola de Discord o cargarse como marcador; no hay imports en runtime.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));

const BANNER = `/*
 * Borrador de mensajes de Discord — se ejecuta DENTRO de la pestaña de discord.com.
 *
 * Reconoce tu cuenta automáticamente: no hay que pegar ningún token ni instalar
 * nada. Cada persona lo abre en su propio Discord y borra sus propios mensajes.
 *
 * ARCHIVO GENERADO por "node generar.js" a partir de src/. No lo edites a mano.
 * Inspirado en Undiscord (https://github.com/victornpb/undiscord).
 */`;

const result = await esbuild.build({
  entryPoints: [path.join(dir, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  banner: { js: BANNER },
  legalComments: 'none',
  write: false,
});
const bundle = result.outputFiles[0].text;

fs.writeFileSync(path.join(dir, 'borrar-en-discord.js'), bundle);

// Marcador: el bundle entero codificado como URL javascript:
const bookmarklet = 'javascript:' + encodeURIComponent(bundle);
fs.writeFileSync(path.join(dir, 'bookmarklet.txt'), bookmarklet);

// Página de activación con el botón-marcador y el botón de copiar.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Activar borrador de Discord</title>
<style>
body{background:#1e1f22;color:#dbdee1;font:16px/1.6 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:30px 20px}
h1{font-size:22px}h2{font-size:17px;margin-top:28px}
a.bm{display:inline-block;background:#5865f2;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:700;font-size:18px;cursor:grab}
.card{background:#2b2d31;border-radius:10px;padding:18px 22px;margin:16px 0}
.muted{color:#949ba4;font-size:14px}code,kbd{background:#111214;padding:2px 6px;border-radius:4px}
button{background:#4e5058;color:#fff;border:0;border-radius:6px;padding:10px 16px;font:inherit;font-weight:600;cursor:pointer}
button:hover{filter:brightness(1.15)}ol{padding-left:22px}li{margin:6px 0}
.ok{color:#23a55a}.warn{background:#3a2a0e;border-left:3px solid #f0b232;padding:10px 14px;border-radius:6px;font-size:14px}
textarea{width:100%;height:90px;background:#111214;color:#9aa0a8;border:1px solid #1e1f22;border-radius:6px;font:12px monospace;padding:8px}
</style></head><body>
<h1>Activar el borrador de mensajes en Discord</h1>
<p class="muted">Sin instalar nada y sin pegar ningún token. Cada persona lo abre en <b>su propio</b> Discord y borra <b>sus propios</b> mensajes. Reconoce la cuenta automáticamente.</p>

<h2>Opción A — Marcador (recomendado, un clic para siempre)</h2>
<div class="card">
<ol>
<li>Si no ves la barra de marcadores en tu navegador: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd>.</li>
<li><b>Arrastra</b> este botón a la barra de marcadores:</li>
</ol>
<p style="text-align:center"><a class="bm" href="${esc(bookmarklet)}">🗑 Borrar mis mensajes</a></p>
<ol start="3">
<li>Abre <code>discord.com/app</code> e inicia sesión.</li>
<li>Haz clic en el marcador. Aparecerá el panel, ya con tu cuenta detectada.</li>
</ol>
<p class="muted">A partir de ahí: cada vez que quieras limpiar un chat, ábrelo en Discord y pulsa el marcador.</p>
</div>

<h2>Opción B — Pegar en la consola (una vez por sesión)</h2>
<div class="card">
<ol>
<li>En Discord (<code>discord.com/app</code>), pulsa <kbd>F12</kbd> y ve a la pestaña <b>Console</b>.</li>
<li>Si es la primera vez, escribe <code>allow pasting</code> y pulsa Enter (Discord lo pide por seguridad).</li>
<li>Pulsa el botón, pega en la consola (<kbd>Ctrl</kbd>+<kbd>V</kbd>) y Enter:</li>
</ol>
<p><button id="copy">Copiar código</button> <span id="done" class="ok"></span></p>
<textarea id="code" readonly spellcheck="false"></textarea>
</div>

<div class="warn">Automatizar una cuenta de usuario va en contra de los Términos de Servicio de Discord. Úsalo con pausas razonables y bajo tu responsabilidad. El código solo habla con Discord desde tu navegador; no envía nada a ningún otro sitio.</div>

<p class="muted">Código fuente y versión oficial: <a style="color:#00a8fc" href="https://github.com/gveit-255/borrar-mensajes-discord">github.com/gveit-255/borrar-mensajes-discord</a>. Comparte este enlace, no el archivo: una copia modificada podría robar tu token.</p>

<script>
const code=${JSON.stringify(bundle)};
document.getElementById("code").value=code;
document.getElementById("copy").onclick=async()=>{
  try{await navigator.clipboard.writeText(code);}catch(e){const t=document.getElementById("code");t.select();document.execCommand("copy");}
  document.getElementById("done").textContent="¡Copiado!";
  setTimeout(()=>document.getElementById("done").textContent="",2500);
};
</script>
</body></html>`;

fs.writeFileSync(path.join(dir, 'activar.html'), html);

const kb = (bundle.length / 1024).toFixed(1);
console.log(`Empaquetado con esbuild → borrar-en-discord.js (${kb} KB), activar.html, bookmarklet.txt`);
