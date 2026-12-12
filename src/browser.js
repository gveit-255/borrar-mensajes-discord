import { CONFIG } from './config.js';
import { sleep, buildSearchPath, flattenHits, isDeletable, compilePattern, MAX_SEARCH_OFFSET } from './core.js';

// Paginador para el selector: pide páginas a la búsqueda y entrega en tandas
// solo los mensajes que pasan los filtros del cliente.
/**
 * @param {{
 *   api: import('./api.js').ApiClient,
 *   store: ReturnType<typeof import('./store.js').createStore>,
 *   emit: Function,
 * }} deps
 */
export function createMessageBrowser({ api, store, emit }) {
  const { state } = store;
  const loaded = [];
  let opts = null;
  let offset = 0;
  let total = 0;
  let done = false;
  let regex = null;

  async function fetchPage() {
    for (let attempt = 0; attempt < CONFIG.maxRetriesIndexing; attempt++) {
      if (state.aborted) throw new Error('Cancelado');
      const res = await api.request('GET', buildSearchPath(state.me, opts, offset));
      if (res.status === 202) {
        const body = await res.json().catch(() => ({}));
        emit('log', 'info', 'Discord está indexando, espera...');
        await sleep(Math.ceil((body.retry_after || 2) * 1000) + 500);
        continue;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      return { total: data.total_results || 0, raw: flattenHits(data) };
    }
    throw new Error('Discord no terminó de indexar');
  }

  function matches(msg) {
    if (!isDeletable(msg)) return false;
    if (msg.pinned && !opts.includePinned) return false;
    if (regex && !regex.test(msg.content || '')) return false;
    return true;
  }

  function reset(newOpts) {
    opts = newOpts;
    offset = 0;
    total = 0;
    done = false;
    loaded.length = 0;
    const compiled = compilePattern(newOpts.pattern);
    // Nunca ignorar un patrón inválido: listaría todos los mensajes.
    if (compiled.error) throw new Error('Expresión regular inválida: ' + compiled.error);
    regex = compiled.regex;
  }

  async function next() {
    const added = [];
    while (!done && added.length < CONFIG.pickerBatchSize) {
      const page = await fetchPage();
      total = page.total;
      if (page.raw.length === 0) {
        done = true;
        break;
      }
      offset += page.raw.length;
      for (const msg of page.raw) {
        if (matches(msg)) {
          loaded.push(msg);
          added.push(msg);
        }
      }
      if (offset >= total || offset >= MAX_SEARCH_OFFSET) {
        done = true;
        break;
      }
    }
    return { added, total, done };
  }

  function remove(id) {
    const i = loaded.findIndex((m) => m.id === id);
    if (i >= 0) loaded.splice(i, 1);
  }

  return {
    loaded,
    reset,
    next,
    remove,
    get done() {
      return done;
    },
    get total() {
      return total;
    },
  };
}
