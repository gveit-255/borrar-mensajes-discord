// Pruebas del motor de borrado (src/engine.js) con la API de Discord simulada.
import { test } from 'node:test';
import assert from 'node:assert';
import { createApiClient } from '../src/api.js';
import { createStore } from '../src/store.js';
import { createEngine } from '../src/engine.js';
import { CONFIG } from '../src/config.js';
import { fakeResponse, searchHit } from './helpers/fake-discord.js';

/**
 * Monta el motor con un fetch falso. `onSearch(url, n)` decide la respuesta de
 * cada búsqueda; los DELETE responden 204 salvo que `onDelete` diga otra cosa.
 */
function setup({ onSearch, onDelete = () => fakeResponse(204) }) {
  const calls = [];
  const logs = [];
  let searches = 0;
  globalThis.fetch = async (url, init) => {
    calls.push(`${init.method} ${url}`);
    if (url.includes('/messages/search')) return onSearch(url, searches++);
    if (init.method === 'DELETE') return onDelete(url);
    return fakeResponse(200);
  };
  const emit = (event, ...args) => {
    if (event === 'log') logs.push(args.join(' | '));
  };
  const store = createStore();
  store.state.token = 'TOKEN_FALSO_DE_PRUEBA';
  store.state.me = { id: '42' };
  const api = createApiClient({ store, emit });
  // Ritmo sin esperas para que las pruebas sean rápidas.
  const pacer = { sleepAbortable: async () => {}, waitBetweenDeletes: async () => {} };
  const engine = createEngine({ api, pacer, store, emit });
  const deletes = () => calls.filter((c) => c.startsWith('DELETE'));
  const searchUrls = () => calls.filter((c) => c.includes('/messages/search'));
  return { engine, store, logs, deletes, searchUrls };
}

const opts = (extra = {}) => ({
  channelId: '234567890123456789',
  label: 'prueba',
  deleteDelay: 200,
  searchDelay: 0,
  ...extra,
});

test('simular no borra nada y lista lo que borraría', async () => {
  const { engine, logs, deletes } = setup({
    onSearch: () => fakeResponse(200, { total_results: 2, messages: [searchHit('1'), searchHit('2')] }),
  });
  await engine.runBulk(opts({ dryRun: true }));
  assert.strictEqual(deletes().length, 0);
  assert.ok(logs.some((l) => l.includes('SIMULACIÓN')));
  assert.ok(logs.some((l) => l.includes('Fin de la simulación')));
});

test('borra lo que coincide, omite fijados y lo que no cumple la regex', async () => {
  const page = [searchHit('1'), searchHit('2', { pinned: true }), searchHit('3', { content: 'adiós' })];
  const { engine, store, deletes, searchUrls } = setup({
    onSearch: (url, n) =>
      n === 0
        ? fakeResponse(200, { total_results: 3, messages: page })
        : fakeResponse(200, { total_results: 2, messages: [] }),
  });
  await engine.runBulk(opts({ pattern: '^hola' }));
  assert.deepStrictEqual(deletes(), ['DELETE /api/v9/channels/234567890123456789/messages/1']);
  assert.strictEqual(store.state.deleted, 1);
  assert.strictEqual(store.state.skipped, 2);
  // Lo borrado desaparece de la búsqueda: el offset solo avanza por lo omitido.
  assert.ok(searchUrls()[1].includes('offset=2'));
});

test('una regex inválida no busca ni borra', async () => {
  const alerts = [];
  globalThis.alert = (m) => alerts.push(m);
  const { engine, searchUrls } = setup({ onSearch: () => fakeResponse(200, { total_results: 0, messages: [] }) });
  await engine.runBulk(opts({ pattern: '(sin cerrar' }));
  assert.strictEqual(searchUrls().length, 0);
  assert.ok(alerts[0].includes('Expresión regular inválida'));
  delete globalThis.alert;
});

test('la espera por indexación tiene tope', async () => {
  const { engine, logs, searchUrls } = setup({ onSearch: () => fakeResponse(202, { retry_after: 0 }) });
  await engine.runBulk(opts());
  assert.strictEqual(searchUrls().length, CONFIG.maxRetriesIndexing + 1);
  assert.ok(logs.some((l) => l.includes('no terminó de indexar')));
});

test('se detiene si la sesión caduca a mitad', async () => {
  const { engine, logs, deletes } = setup({
    onSearch: () => fakeResponse(200, { total_results: 2, messages: [searchHit('1'), searchHit('2')] }),
    onDelete: () => fakeResponse(401),
  });
  await engine.runBulk(opts());
  assert.strictEqual(deletes().length, 1);
  assert.ok(logs.some((l) => l.includes('ya no es válida')));
});

test('borrar elegidos: cuenta borrados y fallos, y un 404 cuenta como ya borrado', async () => {
  const { engine, store, deletes } = setup({
    onSearch: () => fakeResponse(200, {}),
    onDelete: (url) =>
      url.endsWith('/2')
        ? fakeResponse(404)
        : url.endsWith('/3')
          ? fakeResponse(403, { code: 50013 })
          : fakeResponse(204),
  });
  const items = ['1', '2', '3'].map((id) => searchHit(id)[0]);
  await engine.runSelection(items, 200);
  assert.strictEqual(deletes().length, 3);
  assert.strictEqual(store.state.deleted, 1);
  assert.strictEqual(store.state.failed, 1);
});
