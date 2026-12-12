import { CONFIG } from './config.js';
import { sleep, rand } from './core.js';

// Ritmo "tipo humano": pausa variable entre borrados, distracciones cortas y
// descansos largos periódicos, para no borrar a intervalos fijos de bot.
/**
 * @param {{ store: ReturnType<typeof import('./store.js').createStore>, emit: Function }} deps
 * @returns {{ sleepAbortable: (ms: number) => Promise<void>, waitBetweenDeletes: () => Promise<void> }}
 */
export function createPacer({ store, emit }) {
  const { state } = store;
  const p = CONFIG.pacing;

  // Espera que se corta si el usuario pulsa Detener.
  async function sleepAbortable(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end && !state.aborted) {
      await sleep(Math.min(400, end - Date.now()));
    }
  }

  async function waitBetweenDeletes() {
    let wait = state.deleteDelay * rand(p.variationMin, p.variationMax);
    if (Math.random() < p.distractionChance) wait += rand(p.distractionMin, p.distractionMax);
    await sleepAbortable(Math.round(wait));
    if (state.aborted) return;

    if (++state.sinceBreak >= state.nextBreak) {
      const brk = Math.round(rand(p.breakMin, p.breakMax));
      emit(
        'log',
        'warn',
        `Descanso de ${Math.round(brk / 1000)}s tras ${state.sinceBreak} borrados (comportamiento humano, evita baneos)...`,
      );
      await sleepAbortable(brk);
      state.sinceBreak = 0;
      state.nextBreak = Math.round(rand(p.breakEveryMin, p.breakEveryMax));
    }
  }

  return { sleepAbortable, waitBetweenDeletes };
}
