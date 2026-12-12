/**
 * Mensaje de Discord tal como lo devuelve la API (solo los campos que usamos).
 * @typedef {object} DiscordMessage
 * @property {string} id
 * @property {string} channel_id
 * @property {number} type
 * @property {string} [content]
 * @property {string} timestamp
 * @property {boolean} [pinned]
 * @property {boolean} [hit]
 * @property {unknown[]} [attachments]
 */

/**
 * Opciones de un trabajo (borrado en bloque o carga del selector).
 * @typedef {object} JobOptions
 * @property {string} [guildId]
 * @property {string} [channelId]
 * @property {string} [label]
 * @property {string} [content]
 * @property {string} [pattern]
 * @property {string} [minDate] Fecha ISO.
 * @property {string} [maxDate] Fecha ISO.
 * @property {boolean} [hasLink]
 * @property {boolean} [hasFile]
 * @property {boolean} [includePinned]
 * @property {number} [searchDelay] ms
 * @property {number} [deleteDelay] ms
 * @property {boolean} [dryRun]
 */

/** Inicio de la época de Discord (1 de enero de 2015) en ms, como BigInt. */
export const DISCORD_EPOCH = 1420070400000n;
export const MAX_SEARCH_OFFSET = 9975; // Discord no pagina más allá de ~10.000 resultados.

/** @type {(ms: number) => Promise<void>} */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @type {(min: number, max: number) => number} Número aleatorio en [min, max). */
export const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Convierte una fecha en el ID (snowflake) mínimo de Discord para ese instante.
 * @param {string} dateStr Fecha que entienda `new Date()`.
 * @returns {string} El snowflake, o '0' si es anterior a 2015.
 */
export function dateToSnowflake(dateStr) {
  const ms = BigInt(new Date(dateStr).getTime());
  if (ms < DISCORD_EPOCH) return '0';
  return ((ms - DISCORD_EPOCH) << 22n).toString();
}

/**
 * @param {string | number} ts Fecha ISO o milisegundos.
 * @returns {string} Fecha legible en español.
 */
export function formatDate(ts) {
  return new Date(ts).toLocaleString('es-ES');
}

/**
 * Texto corto de un mensaje para la lista y el registro.
 * @param {DiscordMessage} msg
 * @returns {string}
 */
export function messagePreview(msg) {
  let text = (msg.content || '').replace(/\s+/g, ' ').trim();
  if (text.length > 100) text = text.slice(0, 97) + '...';
  const attachments = msg.attachments?.length ? ` [${msg.attachments.length} adj.]` : '';
  return (text || '(sin texto)') + attachments;
}

/**
 * Compila el patrón del filtro. Devuelve `{ regex }` o `{ error }` si no es
 * válido, para que nadie lo ignore en silencio y acabe borrando de más.
 * @param {string} [pattern]
 * @returns {{ regex: RegExp | null, error?: undefined } | { regex?: undefined, error: string }}
 */
export function compilePattern(pattern) {
  if (!pattern) return { regex: null };
  try {
    return { regex: new RegExp(pattern, 'i') };
  } catch (e) {
    return { error: e.message };
  }
}

/**
 * Indica si el tipo de mensaje se puede borrar (normales, respuestas, etc.).
 * @param {DiscordMessage} msg
 * @returns {boolean}
 */
export function isDeletable(msg) {
  return msg.type === 0 || (msg.type >= 6 && msg.type <= 21);
}

/**
 * La búsqueda devuelve cada acierto dentro de un grupo con mensajes de
 * contexto; esto se queda solo con el acierto de cada grupo.
 * @param {{ messages?: (DiscordMessage | DiscordMessage[])[] }} data
 * @returns {DiscordMessage[]}
 */
export function flattenHits(data) {
  return (data.messages || [])
    .map((group) => (Array.isArray(group) ? group.find((m) => m.hit) || group[0] : group))
    .filter(Boolean);
}

/**
 * Ruta de la búsqueda de Discord para los mensajes del usuario.
 * @param {{ id: string }} me Usuario actual.
 * @param {JobOptions} opts
 * @param {number} offset
 * @returns {string}
 */
export function buildSearchPath(me, opts, offset) {
  const params = new URLSearchParams();
  params.set('author_id', me.id);
  if (opts.guildId && opts.channelId) params.set('channel_id', opts.channelId);
  if (opts.minDate) params.set('min_id', dateToSnowflake(opts.minDate));
  if (opts.maxDate) params.set('max_id', dateToSnowflake(opts.maxDate));
  if (opts.content) params.set('content', opts.content);
  if (opts.hasLink) params.append('has', 'link');
  if (opts.hasFile) params.append('has', 'file');
  params.set('include_nsfw', 'true');
  params.set('sort_by', 'timestamp');
  params.set('sort_order', 'desc');
  params.set('offset', String(offset));
  const base = opts.guildId ? `/guilds/${opts.guildId}/messages/search` : `/channels/${opts.channelId}/messages/search`;
  return `${base}?${params}`;
}
