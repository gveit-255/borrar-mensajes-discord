import { createEmitter } from './emitter.js';
import { createStore } from './store.js';
import { createApiClient } from './api.js';
import { createPacer } from './pacer.js';
import { createEngine } from './engine.js';
import { createMessageBrowser } from './browser.js';
import { createPanel, currentLocation } from './ui.js';
import { readDiscordToken } from './token.js';

/** Dominios oficiales de la app web de Discord. */
const DISCORD_HOSTS = ['discord.com', 'ptb.discord.com', 'canary.discord.com'];

function boot() {
  // Solo dentro de Discord: en otra web no hay sesión de Discord que leer, y
  // no queremos mandar a esa web nada que se parezca a un token.
  if (!DISCORD_HOSTS.includes(location.hostname)) {
    alert(
      'Este borrador solo funciona dentro de Discord en el navegador.\n\nAbre https://discord.com/app, inicia sesión y vuelve a pulsar el marcador.',
    );
    return;
  }

  // Segundo clic en el marcador: solo muestra u oculta el panel ya creado.
  const existing = window.__borradorDiscord;
  if (existing) {
    existing.toggle();
    return;
  }

  const token = readDiscordToken();
  if (!token) {
    alert(
      'No se pudo leer tu sesión de Discord.\n\nAsegúrate de:\n' +
        '• Estar en discord.com/app (la app web) con tu cuenta iniciada.\n' +
        '• Ejecutarlo en la pestaña de Discord, no en otra.\n\n' +
        'Si usas la app de escritorio de Discord, ábrelo en el navegador: discord.com/app',
    );
    return;
  }

  const emitter = createEmitter();
  const store = createStore();
  store.state.token = token;

  const api = createApiClient({ store, emit: emitter.emit });
  const pacer = createPacer({ store, emit: emitter.emit });
  const engine = createEngine({ api, pacer, store, emit: emitter.emit });
  const messageBrowser = createMessageBrowser({ api, store, emit: emitter.emit });
  const panel = createPanel({
    engine,
    browser: messageBrowser,
    store,
    emit: emitter.emit,
    on: emitter.on,
    location: currentLocation(),
  });

  window.__borradorDiscord = { toggle: panel.toggle };

  // La búsqueda se filtra por author_id, así que primero identificamos la cuenta.
  (async () => {
    try {
      const res = await api.request('GET', '/users/@me');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      store.state.me = await res.json();
      emitter.emit('me', store.state.me);
      emitter.emit('log', 'info', 'Sesión detectada. Listo.');
    } catch (e) {
      emitter.emit('me', null);
      emitter.emit('log', 'error', 'No se pudo leer tu usuario: ' + e.message);
    }
  })();
}

boot();
