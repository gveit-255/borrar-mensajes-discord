export const CONFIG = {
  apiBase: '/api/v9',
  maxRetriesRateLimit: 10,
  maxRetriesIndexing: 12,
  pickerBatchSize: 40,
  defaults: {
    searchDelay: 10000,
    deleteDelay: 2000,
  },
  pacing: {
    // La pausa real entre borrados varía entre estos múltiplos de deleteDelay.
    variationMin: 0.7,
    variationMax: 1.8,
    distractionChance: 0.1,
    distractionMin: 3000,
    distractionMax: 8000,
    // Descanso largo cada N borrados, con N aleatorio en este rango.
    breakEveryMin: 15,
    breakEveryMax: 30,
    breakMin: 25000,
    breakMax: 70000,
    rateLimitStep: 400,
    deleteDelayMax: 15000,
  },
};
