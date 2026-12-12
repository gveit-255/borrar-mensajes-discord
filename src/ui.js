import { CONFIG } from './config.js';
import { formatDate, messagePreview, compilePattern } from './core.js';

// Servidor/canal abierto ahora mismo, leído de la URL.
/**
 * Servidor y canal abiertos ahora en Discord, leídos de la URL.
 * @returns {{ guildId?: string, channelId: string, label: string } | null}
 */
export function currentLocation() {
  const m = location.pathname.match(/\/channels\/(@me|\d+)\/(\d+)/);
  if (!m) return null;
  if (m[1] === '@me') return { channelId: m[2], label: 'Este MD / canal' };
  return { guildId: m[1], channelId: m[2], label: 'Este canal del servidor' };
}

// Panel flotante: formulario, selector y registro. Sin lógica de borrado.
/**
 * Crea el panel flotante y lo conecta con el motor por eventos.
 * @param {object} deps
 * @returns {{ toggle: () => void }}
 */
export function createPanel({ engine, browser, store, emit, on, location: loc }) {
  const style = document.createElement('style');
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
    .bd-deleted{color:#9aa0a8}.bd-deleted:before{content:"🗑 "}.bd-preview{color:#8ab4f8}.bd-preview:before{content:"👁 "}
    #bd-hint{font-size:11px;color:#949ba4;margin:4px 0}
    #bd-list{max-height:230px;overflow-y:auto;background:#1e1f22;border-radius:6px;padding:4px;margin:6px 0}
    #bd-list:empty:before{content:"(pulsa «Cargar mis mensajes»)";color:#949ba4;display:block;padding:8px;font-size:12px}
    .bd-item{display:flex;gap:8px;padding:5px 6px;border-radius:5px;cursor:pointer;align-items:flex-start}
    .bd-item:hover{background:#2b2d31}
    .bd-item input{width:auto;margin-top:3px;flex:none}
    .bd-item .bd-meta{flex:1;min-width:0}
    .bd-item .bd-date{color:#949ba4;font-size:11px}
    .bd-item .bd-text{white-space:pre-wrap;word-break:break-word}
  `;

  const ui = document.createElement('div');
  ui.id = 'bd-panel';
  ui.innerHTML = `
    <div id="bd-head"><b>Borrar mis mensajes</b>
      <button id="bd-min" title="Minimizar">–</button>
      <button id="bd-close" title="Cerrar">✕</button></div>
    <div id="bd-who">Conectado como <b id="bd-user">...</b></div>
    <div id="bd-body">
      <h4>Dónde borrar</h4>
      <div class="bd-check"><input type="radio" name="bd-scope" id="bd-scope-here" value="here" ${loc ? 'checked' : ''} ${loc ? '' : 'disabled'}>
        <label style="margin:0" for="bd-scope-here">Lo que tengo abierto ahora ${loc ? `(${loc.label})` : '(abre un canal primero)'}</label></div>
      <div class="bd-check"><input type="radio" name="bd-scope" id="bd-scope-guild" value="guild" ${loc?.guildId ? '' : 'disabled'}>
        <label style="margin:0" for="bd-scope-guild">Todo este servidor</label></div>
      <div class="bd-check"><input type="radio" name="bd-scope" id="bd-scope-manual" value="manual" ${loc ? '' : 'checked'}>
        <label style="margin:0" for="bd-scope-manual">Por ID (manual)</label></div>
      <div class="bd-row">
        <div><label>ID servidor</label><input type="text" id="bd-guild" placeholder="opcional"></div>
        <div><label>ID canal</label><input type="text" id="bd-channel" placeholder="opcional"></div>
      </div>
      <p id="bd-hint">Consejo: abre el chat que quieras limpiar y usa la primera opción. No hay que copiar nada.</p>

      <h4>Filtros (opcionales)</h4>
      <label>Contiene el texto</label><input type="text" id="bd-content" placeholder="palabra o frase">
      <label>Expresión regular</label><input type="text" id="bd-pattern" placeholder="ej: ^hola|adiós$">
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
          <span style="flex:1"><b id="bd-pickcount">0</b> cargados · <b id="bd-selcount">0</b> elegidos<span id="bd-pickof"></span></span>
          <button id="bd-selall" style="background:none;border:0;color:#949ba4;cursor:pointer">todos</button>
          <button id="bd-selnone" style="background:none;border:0;color:#949ba4;cursor:pointer">ninguno</button>
        </div>
        <div id="bd-list"></div>
        <div class="bd-row">
          <button class="bd-btn" id="bd-loadmore" style="background:#4e5058">Cargar más</button>
          <button class="bd-btn" id="bd-delsel" style="background:#da373c">Borrar elegidos</button>
        </div>
      </div>

      <h4>Velocidad</h4>
      <div class="bd-row">
        <div><label>Pausa búsqueda (ms)</label><input type="number" id="bd-sdelay" value="10000" min="1000" step="500"></div>
        <div><label>Pausa borrado (ms)</label><input type="number" id="bd-ddelay" value="2000" min="200" step="100"></div>
      </div>
      <p style="font-size:11px;color:#949ba4;margin:4px 0">La pausa de borrado es orientativa: cada mensaje se borra con un tiempo <b>aleatorio</b> alrededor de ese valor y, cada 15-30 borrados, se toma un <b>descanso largo</b>. Así imita a una persona y reduce el riesgo de baneo. Más pausa = más seguro pero más lento.</p>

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
  const selected = new Map();

  document.head.appendChild(style);
  document.body.appendChild(ui);

  (function makeDraggable() {
    const head = $('#bd-head');
    let dx = 0,
      dy = 0,
      dragging = false;
    head.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      dragging = true;
      dx = e.clientX - ui.offsetLeft;
      dy = e.clientY - ui.offsetTop;
      ui.style.right = 'auto';
    });
    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      ui.style.left = Math.max(0, e.clientX - dx) + 'px';
      ui.style.top = Math.max(0, e.clientY - dy) + 'px';
    });
    document.addEventListener('mouseup', () => {
      dragging = false;
    });
  })();

  function setRunning(running) {
    $('#bd-start').style.display = running ? 'none' : '';
    $('#bd-preview').style.display = running ? 'none' : '';
    $('#bd-stop').style.display = running ? '' : 'none';
    const alwaysOn = new Set(['bd-stop', 'bd-close', 'bd-autoscroll', 'bd-clear']);
    for (const el of ui.querySelectorAll('input,button')) {
      if (!alwaysOn.has(el.id)) el.disabled = running;
    }
  }

  function updateSel() {
    $('#bd-pickcount').textContent = browser.loaded.length;
    $('#bd-selcount').textContent = selected.size;
    $('#bd-pickof').textContent = browser.total ? ` · ${browser.total} en total` : '';
    $('#bd-loadmore').style.display = browser.done ? 'none' : '';
  }

  function addItem(msg) {
    const row = document.createElement('label');
    row.className = 'bd-item';
    row.dataset.id = msg.id;
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = selected.has(msg.id);
    checkbox.onchange = () => {
      checkbox.checked ? selected.set(msg.id, msg) : selected.delete(msg.id);
      updateSel();
    };
    const meta = document.createElement('div');
    meta.className = 'bd-meta';
    const date = document.createElement('div');
    date.className = 'bd-date';
    date.textContent = formatDate(msg.timestamp);
    const text = document.createElement('div');
    text.className = 'bd-text';
    text.textContent = messagePreview(msg);
    meta.append(date, text);
    row.append(checkbox, meta);
    $('#bd-list').appendChild(row);
  }

  // Devuelve null (y avisa) si los IDs no son válidos.
  function collect(dryRun) {
    const scope = ui.querySelector('input[name=bd-scope]:checked')?.value;
    let guildId, channelId, label;
    if (scope === 'here' && loc) {
      guildId = loc.guildId;
      channelId = loc.channelId;
      label = loc.label;
    } else if (scope === 'guild' && loc?.guildId) {
      guildId = loc.guildId;
      label = 'Todo este servidor';
    } else {
      guildId = $('#bd-guild').value.trim() || undefined;
      channelId = $('#bd-channel').value.trim() || undefined;
      label = guildId ? `Servidor ${guildId}` : `Canal ${channelId}`;
    }
    const isId = (v) => !v || /^\d{15,25}$/.test(v);
    if (!isId(guildId) || !isId(channelId) || (!guildId && !channelId)) {
      alert('Indica un ID de servidor o de canal válido.');
      return null;
    }
    const pattern = $('#bd-pattern').value.trim();
    const compiled = compilePattern(pattern);
    if (compiled.error) {
      alert('Expresión regular inválida: ' + compiled.error);
      return null;
    }
    return {
      guildId,
      channelId,
      label,
      content: $('#bd-content').value.trim(),
      pattern,
      minDate: $('#bd-from').value ? new Date($('#bd-from').value).toISOString() : '',
      maxDate: $('#bd-to').value ? new Date($('#bd-to').value).toISOString() : '',
      hasLink: $('#bd-haslink').checked,
      hasFile: $('#bd-hasfile').checked,
      includePinned: $('#bd-pinned').checked,
      searchDelay: Math.max(1000, +$('#bd-sdelay').value || CONFIG.defaults.searchDelay),
      deleteDelay: Math.max(200, +$('#bd-ddelay').value || CONFIG.defaults.deleteDelay),
      dryRun,
    };
  }

  function currentDeleteDelay() {
    return Math.max(200, +$('#bd-ddelay').value || CONFIG.defaults.deleteDelay);
  }

  async function loadMessages(reset) {
    if (!store.state.me) {
      alert('Espera un momento, aún estoy leyendo tu cuenta.');
      return;
    }
    if (store.state.running) return;
    if (reset) {
      const opts = collect(true);
      if (!opts) return;
      browser.reset(opts);
      selected.clear();
      $('#bd-list').innerHTML = '';
      $('#bd-picker').style.display = '';
    }
    if (browser.done) return;
    const load = $('#bd-load');
    const more = $('#bd-loadmore');
    load.disabled = more.disabled = true;
    try {
      const { added } = await browser.next();
      for (const msg of added) addItem(msg);
      if (browser.loaded.length === 0 && browser.done) {
        emit('log', 'info', 'No se encontraron mensajes con esos filtros.');
      }
    } catch (e) {
      emit('log', 'error', 'Error al cargar: ' + e.message);
    } finally {
      load.disabled = more.disabled = false;
      updateSel();
    }
  }

  $('#bd-min').onclick = () => {
    const body = $('#bd-body');
    const who = $('#bd-who');
    const hidden = body.style.display === 'none';
    body.style.display = who.style.display = hidden ? '' : 'none';
  };
  $('#bd-close').onclick = () => {
    if (!store.state.running || confirm('Hay un trabajo en marcha. ¿Cerrar y detener?')) {
      store.abort();
      ui.remove();
      style.remove();
      window.__borradorDiscord = null;
    }
  };
  $('#bd-clear').onclick = () => {
    $('#bd-log').innerHTML = '';
  };
  $('#bd-stop').onclick = () => {
    store.abort();
    emit('log', 'warn', 'Deteniendo...');
  };

  $('#bd-preview').onclick = () => {
    const opts = collect(true);
    if (opts) engine.runBulk(opts);
  };
  $('#bd-start').onclick = () => {
    const opts = collect(false);
    if (!opts) return;
    if (
      confirm(
        `Se borrarán PERMANENTEMENTE tus mensajes en:\n\n${opts.label}\n\nEsto no se puede deshacer.\nConsejo: usa "Simular" primero.\n\n¿Continuar?`,
      )
    ) {
      engine.runBulk(opts);
    }
  };

  $('#bd-load').onclick = () => loadMessages(true);
  $('#bd-loadmore').onclick = () => loadMessages(false);
  $('#bd-delsel').onclick = () => {
    if (store.state.running) return;
    const items = [...selected.values()];
    if (!items.length) {
      alert('No has marcado ningún mensaje.');
      return;
    }
    if (
      confirm(
        `Se borrarán PERMANENTEMENTE los ${items.length} mensaje(s) que has marcado.\nEsto no se puede deshacer. ¿Continuar?`,
      )
    ) {
      engine.runSelection(items, currentDeleteDelay());
    }
  };
  $('#bd-selall').onclick = () => {
    for (const msg of browser.loaded) selected.set(msg.id, msg);
    ui.querySelectorAll('#bd-list input').forEach((c) => {
      c.checked = true;
    });
    updateSel();
  };
  $('#bd-selnone').onclick = () => {
    selected.clear();
    ui.querySelectorAll('#bd-list input').forEach((c) => {
      c.checked = false;
    });
    updateSel();
  };

  on('log', (level, msg) => {
    const box = $('#bd-log');
    const line = document.createElement('div');
    line.className = 'bd-' + level;
    line.textContent = `${new Date().toLocaleTimeString('es-ES')}  ${msg}`;
    box.appendChild(line);
    while (box.childElementCount > 1500) box.firstChild.remove();
    if ($('#bd-autoscroll').checked) box.scrollTop = box.scrollHeight;
  });
  on('stats', () => {
    const s = store.state;
    $('#bd-deleted').textContent = s.deleted;
    $('#bd-failed').textContent = s.failed;
    $('#bd-skipped').textContent = s.skipped;
    $('#bd-total').textContent = s.total;
    $('#bd-bar').style.width = (s.total ? Math.min(100, (s.seen / s.total) * 100) : 0) + '%';
  });
  on('running', setRunning);
  on('me', (me) => {
    $('#bd-user').textContent = me ? `${me.global_name || me.username} (@${me.username})` : 'error';
  });
  on('deleted', (msg) => {
    $(`#bd-list .bd-item[data-id="${msg.id}"]`)?.remove();
    selected.delete(msg.id);
    browser.remove(msg.id);
    updateSel();
  });

  return {
    toggle() {
      ui.style.display = ui.style.display === 'none' ? '' : 'none';
    },
  };
}
