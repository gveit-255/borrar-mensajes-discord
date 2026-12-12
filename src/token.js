function cleanToken(value) {
  if (!value) return null;
  if (typeof value === 'string' && value[0] === '"') {
    try {
      value = JSON.parse(value);
    } catch {
      /* se deja como está */
    }
  }
  return typeof value === 'string' && value.length > 10 ? value : null;
}

// Discord borra window.localStorage para ocultar el token, pero reaparece
// intacto dentro de un iframe del mismo origen.
function tokenFromLocalStorage() {
  try {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    document.body.appendChild(iframe);
    const storage = iframe.contentWindow.localStorage;
    const token = storage ? storage.getItem('token') : null;
    iframe.remove();
    return cleanToken(token);
  } catch {
    return null;
  }
}

// Respaldo: obtenerlo de los módulos internos (webpack) de la app.
function tokenFromWebpack() {
  try {
    const chunk = (window.webpackChunkdiscord_app = window.webpackChunkdiscord_app || []);
    let modules;
    chunk.push([
      [Math.random()],
      {},
      (req) => {
        modules = req.c;
      },
    ]);
    for (const id in modules) {
      const exported = modules[id]?.exports;
      const getter =
        exported?.default?.getToken || exported?.getToken || exported?.Z?.getToken || exported?.ZP?.getToken;
      if (typeof getter === 'function') {
        const token = cleanToken(getter());
        if (token) return token;
      }
    }
  } catch {
    /* sin suerte */
  }
  return null;
}

/**
 * Lee el token de la sesión de Discord abierta en esta pestaña. No lo guarda
 * ni lo envía a ningún sitio: solo se usa en memoria para hablar con Discord.
 * @returns {string | null}
 */
export function readDiscordToken() {
  return tokenFromLocalStorage() || tokenFromWebpack();
}
