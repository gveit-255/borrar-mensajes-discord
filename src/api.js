import { CONFIG } from './config.js';
import { sleep } from './core.js';

// Transporte a la API de Discord con reintento ante 429. Los 202 (índice en
// construcción) los gestiona cada caller según su flujo.
export function createApiClient({ store, emit }) {
  const { state } = store;

  async function request(method, path) {
    for (let attempt = 0; attempt < CONFIG.maxRetriesRateLimit; attempt++) {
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
      if (res.status !== 429) return res;

      const body = await res.json().catch(() => ({}));
      const wait = Math.ceil((Number(body.retry_after) || 5) * 1000) + 250;
      emit('log', 'warn', `Límite de velocidad: esperando ${(wait / 1000).toFixed(1)}s`);
      // Subir la pausa entre borrados para no volver a chocar enseguida.
      state.deleteDelay = Math.min(state.deleteDelay + CONFIG.pacing.rateLimitStep, CONFIG.pacing.deleteDelayMax);
      await sleep(wait);
    }
    throw new Error('Demasiados reintentos por límite de velocidad');
  }

  return { request };
}
