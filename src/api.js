import { CONFIG } from './config.js';
import { sleep } from './core.js';

/**
 * @typedef {object} ApiClient
 * @property {(method: string, path: string) => Promise<Response>} request
 *   Hace una petición a la API de Discord con la sesión actual.
 */

/**
 * Clave de "cubo" de límite de velocidad: misma ruta y método, sin IDs ni
 * query. Es más amplia que la de Discord, así que peca de prudente.
 * @param {string} method
 * @param {string} path
 * @returns {string}
 */
export function bucketKey(method, path) {
  return method + ' ' + path.split('?')[0].replace(/\d{15,25}/g, ':id');
}

/**
 * Lee un número de una cabecera, o null si no viene.
 * @param {Response} res
 * @param {string} name
 * @returns {number | null}
 */
function numberHeader(res, name) {
  const value = res.headers?.get?.(name);
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Transporte a la API de Discord. Respeta las cabeceras X-RateLimit-* para no
 * llegar al 429, reintenta si aun así llega uno, y se detiene ante un 401. Los
 * 202 (índice en construcción) los gestiona cada caller según su flujo.
 * @param {{ store: ReturnType<typeof import('./store.js').createStore>, emit: Function }} deps
 * @returns {ApiClient}
 */
export function createApiClient({ store, emit }) {
  const { state } = store;
  /** @type {Map<string, number>} momento (ms) a partir del cual se puede volver a llamar */
  const readyAt = new Map();

  async function waitForBucket(key) {
    const until = readyAt.get(key) || 0;
    const wait = until - Date.now();
    if (wait > 0) await sleep(wait);
  }

  function rememberLimits(key, res) {
    const remaining = numberHeader(res, 'x-ratelimit-remaining');
    const resetAfter = numberHeader(res, 'x-ratelimit-reset-after');
    if (remaining === 0 && resetAfter !== null) {
      readyAt.set(key, Date.now() + Math.ceil(resetAfter * 1000) + 100);
    }
  }

  async function request(method, path) {
    const key = bucketKey(method, path);
    for (let attempt = 0; attempt < CONFIG.maxRetriesRateLimit; attempt++) {
      if (state.aborted) throw new Error('Cancelado');
      await waitForBucket(key);
      if (state.aborted) throw new Error('Cancelado');

      const res = await fetch(CONFIG.apiBase + path, {
        method,
        headers: { Authorization: state.token, 'Content-Type': 'application/json' },
      });

      if (res.status === 401) {
        // Token caducado o sesión cerrada: seguir solo acumula peticiones
        // fallidas, y Discord puede bloquear la IP por exceso de errores.
        state.aborted = true;
        state.authFailed = true;
        const msg = 'Discord rechazó la sesión (401). Recarga Discord, inicia sesión y vuelve a abrir el panel.';
        emit('log', 'error', msg);
        throw new Error(msg);
      }

      rememberLimits(key, res);
      if (res.status !== 429) return res;

      // 429: el cuerpo puede no ser JSON (p. ej. un bloqueo de Cloudflare), así
      // que también se mira la cabecera Retry-After.
      const body = await res.json().catch(() => ({}));
      const fromBody = Number(body?.retry_after);
      const seconds = Number.isFinite(fromBody) ? fromBody : (numberHeader(res, 'retry-after') ?? 5);
      const wait = Math.ceil(seconds * 1000) + 250;
      emit('log', 'warn', `Límite de velocidad${body.global ? ' global' : ''}: esperando ${(wait / 1000).toFixed(1)}s`);
      // Subir la pausa entre borrados para no volver a chocar enseguida.
      state.deleteDelay = Math.min(state.deleteDelay + CONFIG.pacing.rateLimitStep, CONFIG.pacing.deleteDelayMax);
      await sleep(wait);
    }
    throw new Error('Demasiados reintentos por límite de velocidad');
  }

  return { request };
}
