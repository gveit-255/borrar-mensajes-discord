// Pruebas del cliente HTTP (src/api.js) con fetch simulado.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert';
import { createApiClient, bucketKey } from '../src/api.js';
import { createStore } from '../src/store.js';
import { fakeResponse } from './helpers/fake-discord.js';

let calls;
let logs;
const emit = (event, ...args) => {
  if (event === 'log') logs.push(args.join(' | '));
};

function client(responses) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init.method, at: Date.now() });
    return responses.shift() ?? fakeResponse(204);
  };
  const store = createStore();
  store.state.token = 'TOKEN_FALSO_DE_PRUEBA';
  return { store, api: createApiClient({ store, emit }) };
}

beforeEach(() => {
  logs = [];
});

test('bucketKey quita IDs y query', () => {
  assert.strictEqual(
    bucketKey('DELETE', '/channels/234567890123456789/messages/900000000000000001'),
    'DELETE /channels/:id/messages/:id',
  );
  assert.strictEqual(
    bucketKey('GET', '/guilds/123456789012345678/messages/search?offset=0'),
    'GET /guilds/:id/messages/search',
  );
});

test('envía el token en la cabecera Authorization', async () => {
  let headers;
  globalThis.fetch = async (url, init) => {
    headers = init.headers;
    return fakeResponse(200);
  };
  const store = createStore();
  store.state.token = 'TOKEN_FALSO_DE_PRUEBA';
  await createApiClient({ store, emit }).request('GET', '/users/@me');
  assert.strictEqual(headers.Authorization, 'TOKEN_FALSO_DE_PRUEBA');
});

test('ante un 401 se detiene y avisa', async () => {
  const { store, api } = client([fakeResponse(401, { message: '401: Unauthorized' })]);
  await assert.rejects(api.request('GET', '/users/@me'), /401/);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(store.state.aborted, true);
  assert.strictEqual(store.state.authFailed, true);
  assert.ok(logs.some((l) => l.includes('Discord rechazó la sesión')));
});

test('ante un 429 espera retry_after, sube la pausa y reintenta', async () => {
  const { store, api } = client([fakeResponse(429, { retry_after: 0.05 }), fakeResponse(204)]);
  const before = store.state.deleteDelay;
  const res = await api.request('DELETE', '/channels/1/messages/2');
  assert.strictEqual(res.status, 204);
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[1].at - calls[0].at >= 250, 'debe esperar antes de reintentar');
  assert.ok(store.state.deleteDelay > before);
});

test('un 429 sin JSON usa la cabecera Retry-After', async () => {
  const bad = fakeResponse(429, null, { 'Retry-After': '0.05' });
  bad.json = async () => {
    throw new Error('no es JSON');
  };
  const { api } = client([bad, fakeResponse(204)]);
  await api.request('DELETE', '/channels/1/messages/2');
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[1].at - calls[0].at >= 250);
  assert.ok(calls[1].at - calls[0].at < 2000, 'no debe usar los 5 s por defecto');
});

test('si X-RateLimit-Remaining llega a 0, espera antes de la siguiente petición', async () => {
  const { api } = client([
    fakeResponse(204, {}, { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset-After': '0.3' }),
    fakeResponse(204),
  ]);
  await api.request('DELETE', '/channels/234567890123456789/messages/900000000000000001');
  await api.request('DELETE', '/channels/234567890123456789/messages/900000000000000002');
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[1].at - calls[0].at >= 300, 'debe respetar Reset-After sin llegar al 429');
});

test('el límite de una ruta no frena a otra', async () => {
  const { api } = client([
    fakeResponse(204, {}, { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset-After': '5' }),
    fakeResponse(200),
  ]);
  await api.request('DELETE', '/channels/1/messages/2');
  const start = Date.now();
  await api.request('GET', '/users/@me');
  assert.ok(Date.now() - start < 1000);
});

test('se rinde tras demasiados 429 seguidos', async () => {
  const many = Array.from({ length: 20 }, () => fakeResponse(429, { retry_after: 0 }));
  const { api } = client(many);
  await assert.rejects(api.request('GET', '/users/@me'), /Demasiados reintentos/);
});
