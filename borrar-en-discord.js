/*
 * Borrador de mensajes de Discord — se ejecuta DENTRO de la pestaña de discord.com.
 *
 * Reconoce tu cuenta automáticamente: no hay que pegar ningún token ni instalar
 * nada. Cada persona lo abre en su propio Discord y borra sus propios mensajes.
 *
 * ARCHIVO GENERADO por "node generar.js" a partir de src/. No lo edites a mano.
 * Inspirado en Undiscord (https://github.com/victornpb/undiscord).
 */
(() => {
  // src/emitter.js
  function createEmitter() {
    const listeners = /* @__PURE__ */ new Map();
    return {
      on(event, fn) {
        if (!listeners.has(event)) listeners.set(event, []);
        listeners.get(event).push(fn);
      },
      emit(event, ...args) {
        const fns = listeners.get(event);
        if (fns) for (const fn of fns) fn(...args);
      }
    };
  }

  // src/config.js
  var CONFIG = {
    apiBase: "/api/v9",
    maxRetriesRateLimit: 10,
    maxRetriesIndexing: 12,
    pickerBatchSize: 40,
    defaults: {
      searchDelay: 1e4,
      deleteDelay: 2e3
    },
    pacing: {
      // La pausa real entre borrados varía entre estos múltiplos de deleteDelay.
      variationMin: 0.7,
      variationMax: 1.8,
      distractionChance: 0.1,
      distractionMin: 3e3,
      distractionMax: 8e3,
      // Descanso largo cada N borrados, con N aleatorio en este rango.
      breakEveryMin: 15,
      breakEveryMax: 30,
      breakMin: 25e3,
      breakMax: 7e4,
      rateLimitStep: 400,
      deleteDelayMax: 15e3
    }
  };

  // src/core.js
  var DISCORD_EPOCH = 1420070400000n;
  var MAX_SEARCH_OFFSET = 9975;
  var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  var rand = (min, max) => min + Math.random() * (max - min);
  function dateToSnowflake(dateStr) {
    const ms = BigInt(new Date(dateStr).getTime());
    if (ms < DISCORD_EPOCH) return "0";
    return (ms - DISCORD_EPOCH << 22n).toString();
  }
  function formatDate(ts) {
    return new Date(ts).toLocaleString("es-ES");
  }
  function messagePreview(msg) {
    let text = (msg.content || "").replace(/\s+/g, " ").trim();
    if (text.length > 100) text = text.slice(0, 97) + "...";
    const attachments = msg.attachments?.length ? ` [${msg.attachments.length} adj.]` : "";
    return (text || "(sin texto)") + attachments;
  }
  function compilePattern(pattern) {
    if (!pattern) return { regex: null };
    try {
      return { regex: new RegExp(pattern, "i") };
    } catch (e) {
      return { error: e.message };
    }
  }
  function isDeletable(msg) {
    return msg.type === 0 || msg.type >= 6 && msg.type <= 21;
  }
  function flattenHits(data) {
    return (data.messages || []).map((group) => Array.isArray(group) ? group.find((m) => m.hit) || group[0] : group).filter(Boolean);
  }
  function buildSearchPath(me, opts, offset) {
    const params = new URLSearchParams();
    params.set("author_id", me.id);
    if (opts.guildId && opts.channelId) params.set("channel_id", opts.channelId);
    if (opts.minDate) params.set("min_id", dateToSnowflake(opts.minDate));
    if (opts.maxDate) params.set("max_id", dateToSnowflake(opts.maxDate));
    if (opts.content) params.set("content", opts.content);
    if (opts.hasLink) params.append("has", "link");
    if (opts.hasFile) params.append("has", "file");
    params.set("include_nsfw", "true");
    params.set("sort_by", "timestamp");
    params.set("sort_order", "desc");
    params.set("offset", String(offset));
    const base = opts.guildId ? `/guilds/${opts.guildId}/messages/search` : `/channels/${opts.channelId}/messages/search`;
    return `${base}?${params}`;
  }

  // src/store.js
  function createStore() {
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
      nextBreak: CONFIG.pacing.breakEveryMin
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
        nextBreak: Math.round(rand(CONFIG.pacing.breakEveryMin, CONFIG.pacing.breakEveryMax))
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
      }
    };
  }

  // src/api.js
  function bucketKey(method, path) {
    return method + " " + path.split("?")[0].replace(/\d{15,25}/g, ":id");
  }
  function numberHeader(res, name) {
    const value = res.headers?.get?.(name);
    if (value === null || value === void 0 || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  function createApiClient({ store, emit }) {
    const { state } = store;
    const readyAt = /* @__PURE__ */ new Map();
    async function waitForBucket(key) {
      const until = readyAt.get(key) || 0;
      const wait = until - Date.now();
      if (wait > 0) await sleep(wait);
    }
    function rememberLimits(key, res) {
      const remaining = numberHeader(res, "x-ratelimit-remaining");
      const resetAfter = numberHeader(res, "x-ratelimit-reset-after");
      if (remaining === 0 && resetAfter !== null) {
        readyAt.set(key, Date.now() + Math.ceil(resetAfter * 1e3) + 100);
      }
    }
    async function request(method, path) {
      const key = bucketKey(method, path);
      for (let attempt = 0; attempt < CONFIG.maxRetriesRateLimit; attempt++) {
        if (state.aborted) throw new Error("Cancelado");
        await waitForBucket(key);
        if (state.aborted) throw new Error("Cancelado");
        const res = await fetch(CONFIG.apiBase + path, {
          method,
          headers: { Authorization: state.token, "Content-Type": "application/json" }
        });
        if (res.status === 401) {
          state.aborted = true;
          state.authFailed = true;
          const msg = "Discord rechaz\xF3 la sesi\xF3n (401). Recarga Discord, inicia sesi\xF3n y vuelve a abrir el panel.";
          emit("log", "error", msg);
          throw new Error(msg);
        }
        rememberLimits(key, res);
        if (res.status !== 429) return res;
        const body = await res.json().catch(() => ({}));
        const fromBody = Number(body?.retry_after);
        const seconds = Number.isFinite(fromBody) ? fromBody : numberHeader(res, "retry-after") ?? 5;
        const wait = Math.ceil(seconds * 1e3) + 250;
        emit("log", "warn", `L\xEDmite de velocidad${body.global ? " global" : ""}: esperando ${(wait / 1e3).toFixed(1)}s`);
        state.deleteDelay = Math.min(state.deleteDelay + CONFIG.pacing.rateLimitStep, CONFIG.pacing.deleteDelayMax);
        await sleep(wait);
      }
      throw new Error("Demasiados reintentos por l\xEDmite de velocidad");
    }
    return { request };
  }

  // src/pacer.js
  function createPacer({ store, emit }) {
    const { state } = store;
    const p = CONFIG.pacing;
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
          "log",
          "warn",
          `Descanso de ${Math.round(brk / 1e3)}s tras ${state.sinceBreak} borrados (comportamiento humano, evita baneos)...`
        );
        await sleepAbortable(brk);
        state.sinceBreak = 0;
        state.nextBreak = Math.round(rand(p.breakEveryMin, p.breakEveryMax));
      }
    }
    return { sleepAbortable, waitBetweenDeletes };
  }

  // src/engine.js
  function createEngine({ api, pacer, store, emit }) {
    const { state } = store;
    const notifyStats = () => emit("stats");
    const endMessage = (doneText) => {
      if (state.authFailed) return ["error", "Detenido: la sesi\xF3n de Discord ya no es v\xE1lida."];
      if (state.aborted) return ["warn", "Detenido por el usuario."];
      return ["success", doneText];
    };
    const DELETE_ERRORS = {
      50001: "sin acceso",
      50013: "sin permisos",
      50021: "mensaje de sistema",
      50083: "hilo archivado"
    };
    async function deleteMessage(msg) {
      let res;
      try {
        res = await api.request("DELETE", `/channels/${msg.channel_id}/messages/${msg.id}`);
      } catch (e) {
        if (state.aborted) return true;
        state.failed++;
        emit("log", "error", `Error de red al borrar ${msg.id}: ${e.message}`);
        return false;
      }
      if (res.status === 204 || res.status === 200) {
        state.deleted++;
        emit("log", "deleted", `[${formatDate(msg.timestamp)}] ${messagePreview(msg)}`);
        emit("deleted", msg);
        return true;
      }
      if (res.status === 404) return true;
      const body = await res.json().catch(() => ({}));
      state.failed++;
      const reason = body.code ? ", " + (DELETE_ERRORS[body.code] || "c\xF3digo " + body.code) : "";
      emit("log", "error", `No se pudo borrar ${msg.id} (${res.status}${reason})`);
      return false;
    }
    async function runBulk(opts) {
      if (state.running) return;
      store.startJob(0);
      state.deleteDelay = opts.deleteDelay;
      state.searchDelay = opts.searchDelay;
      const { regex, error } = compilePattern(opts.pattern);
      if (error) {
        alert("Expresi\xF3n regular inv\xE1lida: " + error);
        store.endJob();
        return;
      }
      emit("running", true);
      emit("log", "info", `Inicio${opts.dryRun ? " (SIMULACI\xD3N: no se borra nada)" : ""} en: ${opts.label}`);
      let offset = 0;
      let firstPage = true;
      let emptyRetries = 0;
      let indexingRetries = 0;
      try {
        while (!state.aborted) {
          const res = await api.request("GET", buildSearchPath(state.me, opts, offset));
          if (res.status === 202) {
            if (++indexingRetries > CONFIG.maxRetriesIndexing) {
              emit("log", "error", "Discord no termin\xF3 de indexar este chat. Prueba de nuevo m\xE1s tarde.");
              break;
            }
            const body = await res.json().catch(() => ({}));
            const wait = Math.ceil((body.retry_after || 2) * 1e3) + 500;
            emit("log", "info", `Discord est\xE1 indexando, reintento en ${(wait / 1e3).toFixed(1)}s...`);
            await pacer.sleepAbortable(wait);
            continue;
          }
          indexingRetries = 0;
          if (!res.ok) {
            emit("log", "error", `B\xFAsqueda fall\xF3 (HTTP ${res.status})`);
            break;
          }
          const data = await res.json();
          if (firstPage) {
            state.total = data.total_results || 0;
            emit("log", "info", `Mensajes tuyos encontrados: ${state.total}`);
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
            emit("log", "success", "No quedan m\xE1s mensajes aqu\xED.");
            break;
          }
          emptyRetries = 0;
          const toDelete = [];
          let skippedPage = 0;
          for (const msg of hits) {
            const keep = isDeletable(msg) && !(msg.pinned && !opts.includePinned) && !(regex && !regex.test(msg.content || ""));
            if (keep) toDelete.push(msg);
            else skippedPage++;
          }
          state.skipped += skippedPage;
          let failedPage = 0;
          for (const msg of toDelete) {
            if (state.aborted) break;
            state.seen++;
            if (opts.dryRun) {
              emit("log", "preview", `[${formatDate(msg.timestamp)}] ${messagePreview(msg)}`);
            } else {
              if (!await deleteMessage(msg)) failedPage++;
              await pacer.waitBetweenDeletes();
            }
            notifyStats();
          }
          offset += opts.dryRun ? hits.length : skippedPage + failedPage;
          if (offset >= MAX_SEARCH_OFFSET) {
            emit("log", "warn", "L\xEDmite de b\xFAsqueda de Discord alcanzado. Usa filtros de fecha para continuar.");
            break;
          }
          if (opts.dryRun && offset >= state.total) {
            emit("log", "success", "Fin de la simulaci\xF3n.");
            break;
          }
          await sleep(state.searchDelay);
        }
      } catch (e) {
        if (!state.aborted) emit("log", "error", "Error inesperado: " + e.message);
      }
      emit("log", ...endMessage("Trabajo terminado."));
      emit("log", "info", `Resumen \u2192 borrados: ${state.deleted}, fallidos: ${state.failed}, omitidos: ${state.skipped}`);
      store.endJob();
      emit("running", false);
      notifyStats();
    }
    async function runSelection(items, deleteDelay) {
      if (state.running) return;
      store.startJob(items.length);
      state.deleteDelay = deleteDelay;
      emit("running", true);
      notifyStats();
      emit("log", "info", `Borrando ${items.length} mensaje(s) elegidos...`);
      for (const msg of items) {
        if (state.aborted) break;
        state.seen++;
        await deleteMessage(msg);
        notifyStats();
        await pacer.waitBetweenDeletes();
      }
      emit("log", ...endMessage("Mensajes elegidos borrados."));
      emit("log", "info", `Resumen \u2192 borrados: ${state.deleted}, fallidos: ${state.failed}`);
      store.endJob();
      emit("running", false);
      notifyStats();
    }
    return { deleteMessage, runBulk, runSelection };
  }

  // src/browser.js
  function createMessageBrowser({ api, store, emit }) {
    const { state } = store;
    const loaded = [];
    let opts = null;
    let offset = 0;
    let total = 0;
    let done = false;
    let regex = null;
    async function fetchPage() {
      for (let attempt = 0; attempt < CONFIG.maxRetriesIndexing; attempt++) {
        if (state.aborted) throw new Error("Cancelado");
        const res = await api.request("GET", buildSearchPath(state.me, opts, offset));
        if (res.status === 202) {
          const body = await res.json().catch(() => ({}));
          emit("log", "info", "Discord est\xE1 indexando, espera...");
          await sleep(Math.ceil((body.retry_after || 2) * 1e3) + 500);
          continue;
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        return { total: data.total_results || 0, raw: flattenHits(data) };
      }
      throw new Error("Discord no termin\xF3 de indexar");
    }
    function matches(msg) {
      if (!isDeletable(msg)) return false;
      if (msg.pinned && !opts.includePinned) return false;
      if (regex && !regex.test(msg.content || "")) return false;
      return true;
    }
    function reset(newOpts) {
      opts = newOpts;
      offset = 0;
      total = 0;
      done = false;
      loaded.length = 0;
      const compiled = compilePattern(newOpts.pattern);
      if (compiled.error) throw new Error("Expresi\xF3n regular inv\xE1lida: " + compiled.error);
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
      }
    };
  }

  // src/ui.js
  function currentLocation() {
    const m = location.pathname.match(/\/channels\/(@me|\d+)\/(\d+)/);
    if (!m) return null;
    if (m[1] === "@me") return { channelId: m[2], label: "Este MD / canal" };
    return { guildId: m[1], channelId: m[2], label: "Este canal del servidor" };
  }
  function createPanel({ engine, browser, store, emit, on, location: loc }) {
    const style = document.createElement("style");
    style.textContent = `
    #bd-panel{position:fixed;top:60px;right:20px;width:360px;max-height:85vh;z-index:99999;
      background:#2b2d31;color:#dbdee1;border:1px solid #1e1f22;border-radius:10px;
      font:13px/1.45 system-ui,sans-serif;display:flex;flex-direction:column;box-shadow:0 8px 30px #000a}
    #bd-panel *{box-sizing:border-box}
    #bd-head{display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:move;border-bottom:1px solid #1e1f22}
    #bd-head b{flex:1;font-size:14px}
    #bd-head button{background:none;border:0;color:#949ba4;cursor:pointer;font-size:16px;padding:2px 6px}
    #bd-body{padding:10px 12px;overflow-y:auto}
    #bd-panel h4{margin:10px 0 4px;font-size:12px;color:#949ba4;text-transform:uppercase;letter-spacing:.04em}
    #bd-panel label{display:block;color:#b5bac1;margin:6px 0 2px}
    #bd-panel input[type=text],#bd-panel input[type=number],#bd-panel input[type=datetime-local]{
      width:100%;background:#1e1f22;border:1px solid #1e1f22;border-radius:5px;color:#dbdee1;padding:6px 8px;font:inherit}
    #bd-panel .bd-row{display:flex;gap:6px}
    #bd-panel .bd-row>*{flex:1}
    #bd-panel .bd-check{display:flex;align-items:center;gap:6px;margin:5px 0;color:#dbdee1}
    #bd-panel .bd-check input{width:auto}
    #bd-panel button.bd-btn{border:0;border-radius:5px;color:#fff;padding:8px 10px;font:inherit;font-weight:600;cursor:pointer}
    #bd-start{background:#da373c}#bd-preview{background:#4e5058}#bd-stop{background:#f0b232;color:#111}
    #bd-panel button:disabled{opacity:.5;cursor:not-allowed}
    #bd-who{font-size:12px;color:#949ba4;padding:0 12px 8px}
    #bd-progress{height:6px;background:#1e1f22;border-radius:3px;overflow:hidden;margin:8px 0}
    #bd-bar{height:100%;width:0;background:#23a55a;transition:width .3s}
    #bd-stats{display:flex;flex-wrap:wrap;gap:4px 12px;color:#949ba4;font-size:12px}
    #bd-stats b{color:#dbdee1}
    #bd-loghead{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#949ba4}
    #bd-loghead span{flex:1}
    #bd-log{height:150px;overflow-y:auto;background:#111214;border-radius:6px;padding:6px 8px;margin-top:4px;
      font:11.5px/1.5 Consolas,monospace;white-space:pre-wrap;word-break:break-word}
    .bd-info{color:#dbdee1}.bd-success{color:#23a55a}.bd-warn{color:#f0b232}.bd-error{color:#f23f43}
    .bd-deleted{color:#9aa0a8}.bd-deleted:before{content:"\u{1F5D1} "}.bd-preview{color:#8ab4f8}.bd-preview:before{content:"\u{1F441} "}
    #bd-hint{font-size:11px;color:#949ba4;margin:4px 0}
    #bd-list{max-height:230px;overflow-y:auto;background:#1e1f22;border-radius:6px;padding:4px;margin:6px 0}
    #bd-list:empty:before{content:"(pulsa \xABCargar mis mensajes\xBB)";color:#949ba4;display:block;padding:8px;font-size:12px}
    .bd-item{display:flex;gap:8px;padding:5px 6px;border-radius:5px;cursor:pointer;align-items:flex-start}
    .bd-item:hover{background:#2b2d31}
    .bd-item input{width:auto;margin-top:3px;flex:none}
    .bd-item .bd-meta{flex:1;min-width:0}
    .bd-item .bd-date{color:#949ba4;font-size:11px}
    .bd-item .bd-text{white-space:pre-wrap;word-break:break-word}
  `;
    const ui = document.createElement("div");
    ui.id = "bd-panel";
    ui.innerHTML = `
    <div id="bd-head"><b>Borrar mis mensajes</b>
      <button id="bd-min" title="Minimizar">\u2013</button>
      <button id="bd-close" title="Cerrar">\u2715</button></div>
    <div id="bd-who">Conectado como <b id="bd-user">...</b></div>
    <div id="bd-body">
      <h4>D\xF3nde borrar</h4>
      <div class="bd-check"><input type="radio" name="bd-scope" id="bd-scope-here" value="here" ${loc ? "checked" : ""} ${loc ? "" : "disabled"}>
        <label style="margin:0" for="bd-scope-here">Lo que tengo abierto ahora ${loc ? `(${loc.label})` : "(abre un canal primero)"}</label></div>
      <div class="bd-check"><input type="radio" name="bd-scope" id="bd-scope-guild" value="guild" ${loc?.guildId ? "" : "disabled"}>
        <label style="margin:0" for="bd-scope-guild">Todo este servidor</label></div>
      <div class="bd-check"><input type="radio" name="bd-scope" id="bd-scope-manual" value="manual" ${loc ? "" : "checked"}>
        <label style="margin:0" for="bd-scope-manual">Por ID (manual)</label></div>
      <div class="bd-row">
        <div><label>ID servidor</label><input type="text" id="bd-guild" placeholder="opcional"></div>
        <div><label>ID canal</label><input type="text" id="bd-channel" placeholder="opcional"></div>
      </div>
      <p id="bd-hint">Consejo: abre el chat que quieras limpiar y usa la primera opci\xF3n. No hay que copiar nada.</p>

      <h4>Filtros (opcionales)</h4>
      <label>Contiene el texto</label><input type="text" id="bd-content" placeholder="palabra o frase">
      <label>Expresi\xF3n regular</label><input type="text" id="bd-pattern" placeholder="ej: ^hola|adi\xF3s$">
      <div class="bd-row">
        <div><label>Desde</label><input type="datetime-local" id="bd-from"></div>
        <div><label>Hasta</label><input type="datetime-local" id="bd-to"></div>
      </div>
      <div class="bd-check"><input type="checkbox" id="bd-haslink"><label style="margin:0">Solo con enlaces</label></div>
      <div class="bd-check"><input type="checkbox" id="bd-hasfile"><label style="margin:0">Solo con archivos</label></div>
      <div class="bd-check"><input type="checkbox" id="bd-pinned"><label style="margin:0">Incluir fijados</label></div>

      <h4>Elegir mensajes concretos</h4>
      <p style="font-size:11px;color:#949ba4;margin:4px 0">Carga tus mensajes del sitio elegido arriba y marca <b>solo los que quieras</b> borrar.</p>
      <button class="bd-btn" id="bd-load" style="background:#4e5058;width:100%">Cargar mis mensajes</button>
      <div id="bd-picker" style="display:none">
        <div id="bd-pickhead" style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#949ba4">
          <span style="flex:1"><b id="bd-pickcount">0</b> cargados \xB7 <b id="bd-selcount">0</b> elegidos<span id="bd-pickof"></span></span>
          <button id="bd-selall" style="background:none;border:0;color:#949ba4;cursor:pointer">todos</button>
          <button id="bd-selnone" style="background:none;border:0;color:#949ba4;cursor:pointer">ninguno</button>
        </div>
        <div id="bd-list"></div>
        <div class="bd-row">
          <button class="bd-btn" id="bd-loadmore" style="background:#4e5058">Cargar m\xE1s</button>
          <button class="bd-btn" id="bd-delsel" style="background:#da373c">Borrar elegidos</button>
        </div>
      </div>

      <h4>Velocidad</h4>
      <div class="bd-row">
        <div><label>Pausa b\xFAsqueda (ms)</label><input type="number" id="bd-sdelay" value="10000" min="1000" step="500"></div>
        <div><label>Pausa borrado (ms)</label><input type="number" id="bd-ddelay" value="2000" min="200" step="100"></div>
      </div>
      <p style="font-size:11px;color:#949ba4;margin:4px 0">La pausa de borrado es orientativa: cada mensaje se borra con un tiempo <b>aleatorio</b> alrededor de ese valor y, cada 15-30 borrados, se toma un <b>descanso largo</b>. As\xED imita a una persona y reduce el riesgo de baneo. M\xE1s pausa = m\xE1s seguro pero m\xE1s lento.</p>

      <h4>O borrar en bloque (todo lo que coincide)</h4>
      <div class="bd-row">
        <button class="bd-btn" id="bd-preview">Simular</button>
        <button class="bd-btn" id="bd-start">Borrar todo</button>
        <button class="bd-btn" id="bd-stop" style="display:none">Detener</button>
      </div>
      <div id="bd-progress"><div id="bd-bar"></div></div>
      <div id="bd-stats"><span>Borrados: <b id="bd-deleted">0</b></span><span>Fallidos: <b id="bd-failed">0</b></span>
        <span>Omitidos: <b id="bd-skipped">0</b></span><span>Total: <b id="bd-total">0</b></span></div>
      <div id="bd-loghead"><span>Registro</span>
        <label class="bd-check" style="margin:0"><input type="checkbox" id="bd-autoscroll" checked>auto</label>
        <button id="bd-clear" style="background:none;border:0;color:#949ba4;cursor:pointer">limpiar</button></div>
      <div id="bd-log"></div>
    </div>`;
    const $ = (sel) => ui.querySelector(sel);
    const selected = /* @__PURE__ */ new Map();
    document.head.appendChild(style);
    document.body.appendChild(ui);
    (function makeDraggable() {
      const head = $("#bd-head");
      let dx = 0, dy = 0, dragging = false;
      head.addEventListener("mousedown", (e) => {
        if (e.target.tagName === "BUTTON") return;
        dragging = true;
        dx = e.clientX - ui.offsetLeft;
        dy = e.clientY - ui.offsetTop;
        ui.style.right = "auto";
      });
      document.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        ui.style.left = Math.max(0, e.clientX - dx) + "px";
        ui.style.top = Math.max(0, e.clientY - dy) + "px";
      });
      document.addEventListener("mouseup", () => {
        dragging = false;
      });
    })();
    function setRunning(running) {
      $("#bd-start").style.display = running ? "none" : "";
      $("#bd-preview").style.display = running ? "none" : "";
      $("#bd-stop").style.display = running ? "" : "none";
      const alwaysOn = /* @__PURE__ */ new Set(["bd-stop", "bd-close", "bd-autoscroll", "bd-clear"]);
      for (const el of ui.querySelectorAll("input,button")) {
        if (!alwaysOn.has(el.id)) el.disabled = running;
      }
    }
    function updateSel() {
      $("#bd-pickcount").textContent = browser.loaded.length;
      $("#bd-selcount").textContent = selected.size;
      $("#bd-pickof").textContent = browser.total ? ` \xB7 ${browser.total} en total` : "";
      $("#bd-loadmore").style.display = browser.done ? "none" : "";
    }
    function addItem(msg) {
      const row = document.createElement("label");
      row.className = "bd-item";
      row.dataset.id = msg.id;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(msg.id);
      checkbox.onchange = () => {
        checkbox.checked ? selected.set(msg.id, msg) : selected.delete(msg.id);
        updateSel();
      };
      const meta = document.createElement("div");
      meta.className = "bd-meta";
      const date = document.createElement("div");
      date.className = "bd-date";
      date.textContent = formatDate(msg.timestamp);
      const text = document.createElement("div");
      text.className = "bd-text";
      text.textContent = messagePreview(msg);
      meta.append(date, text);
      row.append(checkbox, meta);
      $("#bd-list").appendChild(row);
    }
    function collect(dryRun) {
      const scope = ui.querySelector("input[name=bd-scope]:checked")?.value;
      let guildId, channelId, label;
      if (scope === "here" && loc) {
        guildId = loc.guildId;
        channelId = loc.channelId;
        label = loc.label;
      } else if (scope === "guild" && loc?.guildId) {
        guildId = loc.guildId;
        label = "Todo este servidor";
      } else {
        guildId = $("#bd-guild").value.trim() || void 0;
        channelId = $("#bd-channel").value.trim() || void 0;
        label = guildId ? `Servidor ${guildId}` : `Canal ${channelId}`;
      }
      const isId = (v) => !v || /^\d{15,25}$/.test(v);
      if (!isId(guildId) || !isId(channelId) || !guildId && !channelId) {
        alert("Indica un ID de servidor o de canal v\xE1lido.");
        return null;
      }
      const pattern = $("#bd-pattern").value.trim();
      const compiled = compilePattern(pattern);
      if (compiled.error) {
        alert("Expresi\xF3n regular inv\xE1lida: " + compiled.error);
        return null;
      }
      return {
        guildId,
        channelId,
        label,
        content: $("#bd-content").value.trim(),
        pattern,
        minDate: $("#bd-from").value ? new Date($("#bd-from").value).toISOString() : "",
        maxDate: $("#bd-to").value ? new Date($("#bd-to").value).toISOString() : "",
        hasLink: $("#bd-haslink").checked,
        hasFile: $("#bd-hasfile").checked,
        includePinned: $("#bd-pinned").checked,
        searchDelay: Math.max(1e3, +$("#bd-sdelay").value || CONFIG.defaults.searchDelay),
        deleteDelay: Math.max(200, +$("#bd-ddelay").value || CONFIG.defaults.deleteDelay),
        dryRun
      };
    }
    function currentDeleteDelay() {
      return Math.max(200, +$("#bd-ddelay").value || CONFIG.defaults.deleteDelay);
    }
    async function loadMessages(reset) {
      if (!store.state.me) {
        alert("Espera un momento, a\xFAn estoy leyendo tu cuenta.");
        return;
      }
      if (store.state.running) return;
      if (reset) {
        const opts = collect(true);
        if (!opts) return;
        browser.reset(opts);
        selected.clear();
        $("#bd-list").innerHTML = "";
        $("#bd-picker").style.display = "";
      }
      if (browser.done) return;
      const load = $("#bd-load");
      const more = $("#bd-loadmore");
      load.disabled = more.disabled = true;
      try {
        const { added } = await browser.next();
        for (const msg of added) addItem(msg);
        if (browser.loaded.length === 0 && browser.done) {
          emit("log", "info", "No se encontraron mensajes con esos filtros.");
        }
      } catch (e) {
        emit("log", "error", "Error al cargar: " + e.message);
      } finally {
        load.disabled = more.disabled = false;
        updateSel();
      }
    }
    $("#bd-min").onclick = () => {
      const body = $("#bd-body");
      const who = $("#bd-who");
      const hidden = body.style.display === "none";
      body.style.display = who.style.display = hidden ? "" : "none";
    };
    $("#bd-close").onclick = () => {
      if (!store.state.running || confirm("Hay un trabajo en marcha. \xBFCerrar y detener?")) {
        store.abort();
        ui.remove();
        style.remove();
        window.__borradorDiscord = null;
      }
    };
    $("#bd-clear").onclick = () => {
      $("#bd-log").innerHTML = "";
    };
    $("#bd-stop").onclick = () => {
      store.abort();
      emit("log", "warn", "Deteniendo...");
    };
    $("#bd-preview").onclick = () => {
      const opts = collect(true);
      if (opts) engine.runBulk(opts);
    };
    $("#bd-start").onclick = () => {
      const opts = collect(false);
      if (!opts) return;
      if (confirm(
        `Se borrar\xE1n PERMANENTEMENTE tus mensajes en:

${opts.label}

Esto no se puede deshacer.
Consejo: usa "Simular" primero.

\xBFContinuar?`
      )) {
        engine.runBulk(opts);
      }
    };
    $("#bd-load").onclick = () => loadMessages(true);
    $("#bd-loadmore").onclick = () => loadMessages(false);
    $("#bd-delsel").onclick = () => {
      if (store.state.running) return;
      const items = [...selected.values()];
      if (!items.length) {
        alert("No has marcado ning\xFAn mensaje.");
        return;
      }
      if (confirm(
        `Se borrar\xE1n PERMANENTEMENTE los ${items.length} mensaje(s) que has marcado.
Esto no se puede deshacer. \xBFContinuar?`
      )) {
        engine.runSelection(items, currentDeleteDelay());
      }
    };
    $("#bd-selall").onclick = () => {
      for (const msg of browser.loaded) selected.set(msg.id, msg);
      ui.querySelectorAll("#bd-list input").forEach((c) => {
        c.checked = true;
      });
      updateSel();
    };
    $("#bd-selnone").onclick = () => {
      selected.clear();
      ui.querySelectorAll("#bd-list input").forEach((c) => {
        c.checked = false;
      });
      updateSel();
    };
    on("log", (level, msg) => {
      const box = $("#bd-log");
      const line = document.createElement("div");
      line.className = "bd-" + level;
      line.textContent = `${(/* @__PURE__ */ new Date()).toLocaleTimeString("es-ES")}  ${msg}`;
      box.appendChild(line);
      while (box.childElementCount > 1500) box.firstChild.remove();
      if ($("#bd-autoscroll").checked) box.scrollTop = box.scrollHeight;
    });
    on("stats", () => {
      const s = store.state;
      $("#bd-deleted").textContent = s.deleted;
      $("#bd-failed").textContent = s.failed;
      $("#bd-skipped").textContent = s.skipped;
      $("#bd-total").textContent = s.total;
      $("#bd-bar").style.width = (s.total ? Math.min(100, s.seen / s.total * 100) : 0) + "%";
    });
    on("running", setRunning);
    on("me", (me) => {
      $("#bd-user").textContent = me ? `${me.global_name || me.username} (@${me.username})` : "error";
    });
    on("deleted", (msg) => {
      $(`#bd-list .bd-item[data-id="${msg.id}"]`)?.remove();
      selected.delete(msg.id);
      browser.remove(msg.id);
      updateSel();
    });
    return {
      toggle() {
        ui.style.display = ui.style.display === "none" ? "" : "none";
      }
    };
  }

  // src/token.js
  function cleanToken(value) {
    if (!value) return null;
    if (typeof value === "string" && value[0] === '"') {
      try {
        value = JSON.parse(value);
      } catch {
      }
    }
    return typeof value === "string" && value.length > 10 ? value : null;
  }
  function tokenFromLocalStorage() {
    try {
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      document.body.appendChild(iframe);
      const storage = iframe.contentWindow.localStorage;
      const token = storage ? storage.getItem("token") : null;
      iframe.remove();
      return cleanToken(token);
    } catch {
      return null;
    }
  }
  function tokenFromWebpack() {
    try {
      const chunk = window.webpackChunkdiscord_app = window.webpackChunkdiscord_app || [];
      let modules;
      chunk.push([
        [Math.random()],
        {},
        (req) => {
          modules = req.c;
        }
      ]);
      for (const id in modules) {
        const exported = modules[id]?.exports;
        const getter = exported?.default?.getToken || exported?.getToken || exported?.Z?.getToken || exported?.ZP?.getToken;
        if (typeof getter === "function") {
          const token = cleanToken(getter());
          if (token) return token;
        }
      }
    } catch {
    }
    return null;
  }
  function readDiscordToken() {
    return tokenFromLocalStorage() || tokenFromWebpack();
  }

  // src/main.js
  var DISCORD_HOSTS = ["discord.com", "ptb.discord.com", "canary.discord.com"];
  function boot() {
    if (!DISCORD_HOSTS.includes(location.hostname)) {
      alert(
        "Este borrador solo funciona dentro de Discord en el navegador.\n\nAbre https://discord.com/app, inicia sesi\xF3n y vuelve a pulsar el marcador."
      );
      return;
    }
    const existing = window.__borradorDiscord;
    if (existing) {
      existing.toggle();
      return;
    }
    const token = readDiscordToken();
    if (!token) {
      alert(
        "No se pudo leer tu sesi\xF3n de Discord.\n\nAseg\xFArate de:\n\u2022 Estar en discord.com/app (la app web) con tu cuenta iniciada.\n\u2022 Ejecutarlo en la pesta\xF1a de Discord, no en otra.\n\nSi usas la app de escritorio de Discord, \xE1brelo en el navegador: discord.com/app"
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
      location: currentLocation()
    });
    window.__borradorDiscord = { toggle: panel.toggle };
    (async () => {
      try {
        const res = await api.request("GET", "/users/@me");
        if (!res.ok) throw new Error("HTTP " + res.status);
        store.state.me = await res.json();
        emitter.emit("me", store.state.me);
        emitter.emit("log", "info", "Sesi\xF3n detectada. Listo.");
      } catch (e) {
        emitter.emit("me", null);
        emitter.emit("log", "error", "No se pudo leer tu usuario: " + e.message);
      }
    })();
  }
  boot();
})();
