// Pruebas del panel completo: carga el archivo compilado (borrar-en-discord.js),
// el mismo que ejecuta el marcador, en un navegador simulado con jsdom.
// La sesión es falsa y Discord se simula: nunca se usa un token ni una cuenta reales.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { fakeResponse, searchHit } from './helpers/fake-discord.js';

const bundle = fs.readFileSync(new URL('../borrar-en-discord.js', import.meta.url), 'utf8');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const GUILD = '123456789012345678';
const CHANNEL = '234567890123456789';

async function openPanel({ searchStatus = 200, host = 'discord.com' } = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: `https://${host}/channels/${GUILD}/${CHANNEL}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const w = dom.window;
  const t = { fetches: [], alerts: [] };
  w.alert = (m) => t.alerts.push(m);
  w.confirm = () => true;
  // Sesión falsa a través del mismo respaldo (webpack) que usa el script.
  w.webpackChunkdiscord_app = {
    push: ([, , cb]) => cb({ c: { 1: { exports: { getToken: () => 'TOKEN_FALSO_DE_PRUEBA' } } } }),
  };
  w.fetch = async (url, init = {}) => {
    t.fetches.push(`${init.method || 'GET'} ${url}`);
    if (url.endsWith('/users/@me')) return fakeResponse(200, { id: '42', username: 'prueba' });
    if (url.includes('/messages/search')) {
      if (searchStatus !== 200) return fakeResponse(searchStatus, {});
      return fakeResponse(200, { total_results: 1, messages: [searchHit('900000000000000001')] });
    }
    return fakeResponse(204);
  };
  w.eval(bundle);
  await sleep(50);
  const $ = (s) => w.document.querySelector(s);
  const log = () => [...w.document.querySelectorAll('#bd-log div')].map((d) => d.textContent).join('\n');
  const searches = () => t.fetches.filter((f) => f.includes('/messages/search'));
  return { w, t, $, log, searches, close: () => w.close() };
}

test('se abre, detecta la cuenta y no repite ids', async () => {
  const p = await openPanel();
  const ids = [...p.w.document.querySelectorAll('[id^="bd-"]')].map((e) => e.id);
  assert.deepStrictEqual(
    ids.filter((id, i) => ids.indexOf(id) !== i),
    [],
  );
  assert.match(p.$('#bd-user').textContent, /prueba/);
  p.close();
});

test('fuera de Discord no se abre ni hace peticiones', async () => {
  const p = await openPanel({ host: 'example.com' });
  assert.strictEqual(p.$('#bd-user'), null);
  assert.strictEqual(p.t.fetches.length, 0);
  assert.match(p.t.alerts[0], /solo funciona dentro de Discord/);
  p.close();
});

test('el botón de minimizar oculta y vuelve a mostrar el panel', async () => {
  const p = await openPanel();
  p.$('#bd-min').click();
  assert.strictEqual(p.$('#bd-body').style.display, 'none');
  p.$('#bd-min').click();
  assert.strictEqual(p.$('#bd-body').style.display, '');
  p.close();
});

test('las fechas «Desde» y «Hasta» llegan a la búsqueda al simular', async () => {
  const p = await openPanel();
  p.$('#bd-from').value = '2025-01-01T00:00';
  p.$('#bd-to').value = '2025-12-31T23:59';
  p.$('#bd-preview').click();
  await sleep(300);
  assert.match(p.searches()[0], /min_id=\d+/);
  assert.match(p.searches()[0], /max_id=\d+/);
  assert.strictEqual(p.t.fetches.filter((f) => f.startsWith('DELETE')).length, 0, 'simular no borra');
  p.close();
});

test('«Cargar mis mensajes» aplica la fecha y lista los mensajes', async () => {
  const p = await openPanel();
  p.$('#bd-from').value = '2025-01-01T00:00';
  p.$('#bd-load').click();
  await sleep(300);
  assert.match(p.searches()[0], /min_id=\d+/);
  assert.ok(p.$('#bd-list .bd-item'));
  p.close();
});

test('una expresión regular inválida avisa y no busca ni borra', async () => {
  const p = await openPanel();
  p.$('#bd-pattern').value = '(sin cerrar';
  const before = p.t.fetches.length;
  for (const id of ['#bd-load', '#bd-start', '#bd-preview']) {
    p.$(id).click();
    await sleep(100);
  }
  assert.strictEqual(p.t.alerts.filter((a) => a.includes('Expresión regular inválida')).length, 3);
  assert.strictEqual(p.t.fetches.length, before);
  p.close();
});

test('una expresión regular válida filtra la lista', async () => {
  const p = await openPanel();
  p.$('#bd-pattern').value = '^adios';
  p.$('#bd-load').click();
  await sleep(300);
  assert.strictEqual(p.$('#bd-list .bd-item'), null);
  p.close();
});

test('con la sesión caducada (401) para tras una búsqueda y lo explica', async () => {
  const p = await openPanel({ searchStatus: 401 });
  p.$('#bd-start').click();
  await sleep(500);
  assert.strictEqual(p.searches().length, 1);
  assert.match(p.log(), /Discord rechazó la sesión \(401\)/);
  assert.match(p.log(), /ya no es válida/);
  assert.strictEqual(p.$('#bd-start').style.display, '', 'el botón vuelve a estar disponible');
  p.close();
});
