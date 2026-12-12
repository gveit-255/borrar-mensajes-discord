import { CONFIG } from './config.js';
import {
  sleep,
  buildSearchPath,
  flattenHits,
  isDeletable,
  compilePattern,
  formatDate,
  messagePreview,
  MAX_SEARCH_OFFSET,
} from './core.js';

// Motor de borrado. No toca el DOM: informa por eventos y la UI reacciona.
/**
 * @param {{
 *   api: import('./api.js').ApiClient,
 *   pacer: ReturnType<typeof import('./pacer.js').createPacer>,
 *   store: ReturnType<typeof import('./store.js').createStore>,
 *   emit: Function,
 * }} deps
 */
export function createEngine({ api, pacer, store, emit }) {
  const { state } = store;
  const notifyStats = () => emit('stats');
  const endMessage = (doneText) => {
    if (state.authFailed) return ['error', 'Detenido: la sesión de Discord ya no es válida.'];
    if (state.aborted) return ['warn', 'Detenido por el usuario.'];
    return ['success', doneText];
  };

  const DELETE_ERRORS = {
    50001: 'sin acceso',
    50013: 'sin permisos',
    50021: 'mensaje de sistema',
    50083: 'hilo archivado',
  };

  async function deleteMessage(msg) {
    let res;
    try {
      res = await api.request('DELETE', `/channels/${msg.channel_id}/messages/${msg.id}`);
    } catch (e) {
      if (state.aborted) return true;
      state.failed++;
      emit('log', 'error', `Error de red al borrar ${msg.id}: ${e.message}`);
      return false;
    }
    if (res.status === 204 || res.status === 200) {
      state.deleted++;
      emit('log', 'deleted', `[${formatDate(msg.timestamp)}] ${messagePreview(msg)}`);
      emit('deleted', msg);
      return true;
    }
    if (res.status === 404) return true; // ya no existía
    const body = await res.json().catch(() => ({}));
    state.failed++;
    const reason = body.code ? ', ' + (DELETE_ERRORS[body.code] || 'código ' + body.code) : '';
    emit('log', 'error', `No se pudo borrar ${msg.id} (${res.status}${reason})`);
    return false;
  }

  async function runBulk(opts) {
    if (state.running) return;
    store.startJob(0);
    state.deleteDelay = opts.deleteDelay;
    state.searchDelay = opts.searchDelay;

    const { regex, error } = compilePattern(opts.pattern);
    if (error) {
      alert('Expresión regular inválida: ' + error);
      store.endJob();
      return;
    }

    emit('running', true);
    emit('log', 'info', `Inicio${opts.dryRun ? ' (SIMULACIÓN: no se borra nada)' : ''} en: ${opts.label}`);

    let offset = 0;
    let firstPage = true;
    let emptyRetries = 0;
    let indexingRetries = 0;
    try {
      while (!state.aborted) {
        const res = await api.request('GET', buildSearchPath(state.me, opts, offset));
        if (res.status === 202) {
          if (++indexingRetries > CONFIG.maxRetriesIndexing) {
            emit('log', 'error', 'Discord no terminó de indexar este chat. Prueba de nuevo más tarde.');
            break;
          }
          const body = await res.json().catch(() => ({}));
          const wait = Math.ceil((body.retry_after || 2) * 1000) + 500;
          emit('log', 'info', `Discord está indexando, reintento en ${(wait / 1000).toFixed(1)}s...`);
          await pacer.sleepAbortable(wait);
          continue;
        }
        indexingRetries = 0;
        if (!res.ok) {
          emit('log', 'error', `Búsqueda falló (HTTP ${res.status})`);
          break;
        }

        const data = await res.json();
        if (firstPage) {
          state.total = data.total_results || 0;
          emit('log', 'info', `Mensajes tuyos encontrados: ${state.total}`);
          firstPage = false;
          notifyStats();
        }

        const hits = flattenHits(data);
        if (hits.length === 0) {
          if ((data.total_results || 0) > offset && emptyRetries < 2) {
            emptyRetries++;
            await sleep(state.searchDelay);
            continue;
          }
          emit('log', 'success', 'No quedan más mensajes aquí.');
          break;
        }
        emptyRetries = 0;

        const toDelete = [];
        let skippedPage = 0;
        for (const msg of hits) {
          const keep =
            isDeletable(msg) && !(msg.pinned && !opts.includePinned) && !(regex && !regex.test(msg.content || ''));
          if (keep) toDelete.push(msg);
          else skippedPage++;
        }
        state.skipped += skippedPage;

        let failedPage = 0;
        for (const msg of toDelete) {
          if (state.aborted) break;
          state.seen++;
          if (opts.dryRun) {
            emit('log', 'preview', `[${formatDate(msg.timestamp)}] ${messagePreview(msg)}`);
          } else {
            if (!(await deleteMessage(msg))) failedPage++;
            await pacer.waitBetweenDeletes();
          }
          notifyStats();
        }

        // Los borrados desaparecen de la búsqueda, así que el offset solo
        // avanza por los que se omiten o fallan.
        offset += opts.dryRun ? hits.length : skippedPage + failedPage;
        if (offset >= MAX_SEARCH_OFFSET) {
          emit('log', 'warn', 'Límite de búsqueda de Discord alcanzado. Usa filtros de fecha para continuar.');
          break;
        }
        if (opts.dryRun && offset >= state.total) {
          emit('log', 'success', 'Fin de la simulación.');
          break;
        }
        await sleep(state.searchDelay);
      }
    } catch (e) {
      if (!state.aborted) emit('log', 'error', 'Error inesperado: ' + e.message);
    }

    emit('log', ...endMessage('Trabajo terminado.'));
    emit('log', 'info', `Resumen → borrados: ${state.deleted}, fallidos: ${state.failed}, omitidos: ${state.skipped}`);
    store.endJob();
    emit('running', false);
    notifyStats();
  }

  async function runSelection(items, deleteDelay) {
    if (state.running) return;
    store.startJob(items.length);
    state.deleteDelay = deleteDelay;
    emit('running', true);
    notifyStats();
    emit('log', 'info', `Borrando ${items.length} mensaje(s) elegidos...`);

    for (const msg of items) {
      if (state.aborted) break;
      state.seen++;
      await deleteMessage(msg);
      notifyStats();
      await pacer.waitBetweenDeletes();
    }

    emit('log', ...endMessage('Mensajes elegidos borrados.'));
    emit('log', 'info', `Resumen → borrados: ${state.deleted}, fallidos: ${state.failed}`);
    store.endJob();
    emit('running', false);
    notifyStats();
  }

  return { deleteMessage, runBulk, runSelection };
}
