// Respuestas falsas de la API de Discord para las pruebas. Nunca se usa un
// token ni una cuenta reales.

/**
 * Crea una respuesta mínima compatible con `fetch`.
 * @param {number} status
 * @param {unknown} [body]
 * @param {Record<string, string>} [headers]
 */
export function fakeResponse(status, body = {}, headers = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => lower[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

/**
 * Un mensaje de búsqueda con el formato de Discord (grupo con un acierto).
 * @param {string} id
 * @param {object} [extra]
 */
export function searchHit(id, extra = {}) {
  return [
    {
      id,
      type: 0,
      content: 'hola',
      channel_id: '234567890123456789',
      timestamp: '2025-06-01T00:00:00Z',
      hit: true,
      ...extra,
    },
  ];
}
