export const DISCORD_EPOCH = 1420070400000n;
export const MAX_SEARCH_OFFSET = 9975; // Discord no pagina más allá de ~10.000 resultados.

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const rand = (min, max) => min + Math.random() * (max - min);

export function dateToSnowflake(dateStr) {
  const ms = BigInt(new Date(dateStr).getTime());
  if (ms < DISCORD_EPOCH) return '0';
  return ((ms - DISCORD_EPOCH) << 22n).toString();
}

export function formatDate(ts) {
  return new Date(ts).toLocaleString('es-ES');
}

export function messagePreview(msg) {
  let text = (msg.content || '').replace(/\s+/g, ' ').trim();
  if (text.length > 100) text = text.slice(0, 97) + '...';
  const attachments = msg.attachments?.length ? ` [${msg.attachments.length} adj.]` : '';
  return (text || '(sin texto)') + attachments;
}

// Compila el patrón del filtro. Devuelve { regex } o { error } si no es válido,
// para que nadie lo ignore en silencio y acabe borrando de más.
export function compilePattern(pattern) {
  if (!pattern) return { regex: null };
  try {
    return { regex: new RegExp(pattern, 'i') };
  } catch (e) {
    return { error: e.message };
  }
}

export function isDeletable(msg) {
  return msg.type === 0 || (msg.type >= 6 && msg.type <= 21);
}

// La búsqueda devuelve cada acierto dentro de un grupo con mensajes de contexto.
export function flattenHits(data) {
  return (data.messages || [])
    .map((group) => (Array.isArray(group) ? group.find((m) => m.hit) || group[0] : group))
    .filter(Boolean);
}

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
  const base = opts.guildId
    ? `/guilds/${opts.guildId}/messages/search`
    : `/channels/${opts.channelId}/messages/search`;
  return `${base}?${params}`;
}
