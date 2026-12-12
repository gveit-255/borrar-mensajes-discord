import { CONFIG } from './config.js';
import { rand } from './core.js';

/**
 * Estado compartido del trabajo en curso (contadores, ritmo y sesión).
 */
export function createStore() {
  const state = {
    token: null,
    me: null,
    running: false,
    aborted: false,
    authFailed: false,
    deleted: 0,
    failed: 0,
    skipped: 0,
    seen: 0,
    total: 0,
    deleteDelay: CONFIG.defaults.deleteDelay,
    searchDelay: CONFIG.defaults.searchDelay,
    sinceBreak: 0,
    nextBreak: CONFIG.pacing.breakEveryMin,
  };

  function startJob(total) {
    Object.assign(state, {
      running: true,
      aborted: false,
      authFailed: false,
      deleted: 0,
      failed: 0,
      skipped: 0,
      seen: 0,
      total,
      sinceBreak: 0,
      nextBreak: Math.round(rand(CONFIG.pacing.breakEveryMin, CONFIG.pacing.breakEveryMax)),
    });
  }

  return {
    state,
    startJob,
    endJob() {
      state.running = false;
    },
    abort() {
      state.aborted = true;
    },
  };
}
