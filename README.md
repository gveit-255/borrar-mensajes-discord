# Borrador de mensajes de Discord

[![CI](https://github.com/gveit-255/borrar-mensajes-discord/actions/workflows/ci.yml/badge.svg)](https://github.com/gveit-255/borrar-mensajes-discord/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)
[![Versión](https://img.shields.io/github/v/release/gveit-255/borrar-mensajes-discord?label=versi%C3%B3n)](https://github.com/gveit-255/borrar-mensajes-discord/releases)

> [!WARNING]
> **Automatizar una cuenta de usuario va en contra de los Términos de Servicio de
> Discord** y puede acabar en la suspensión de tu cuenta. Esta herramienta imita el
> comportamiento de una persona para reducir el riesgo, pero no lo elimina ni hace que
> esté permitido. **Borrar es permanente.** Úsala bajo tu responsabilidad.

Una forma sencilla de borrar **tus propios** mensajes de Discord sin instalar nada ni
pegar ningún token. Se ejecuta **dentro de la pestaña de Discord**, reconoce tu cuenta
automáticamente y te deja elegir qué borrar: mensajes sueltos o todo lo que coincida con
unos filtros.

Está pensado para que lo pueda usar cualquiera: compartes el enlace de la
[página de activación](https://gveit-255.github.io/borrar-mensajes-discord/), cada persona lo abre en su propio Discord y borra lo suyo. Inspirado en
[Undiscord](https://github.com/victornpb/undiscord), pero reducido a lo mínimo y con el
código a la vista.

<p align="center">
  <img src="assets/panel.png" alt="Panel del borrador de mensajes dentro de Discord" width="380">
</p>

---

## Índice

- [Cómo activarla](#cómo-activarla)
- [Cómo se usa](#cómo-se-usa)
- [Las dos formas de borrar](#las-dos-formas-de-borrar)
- [Borrado "tipo humano"](#borrado-tipo-humano)
- [Para usarlo entre varias personas](#para-usarlo-entre-varias-personas)
- [Qué hay en el repo](#qué-hay-en-el-repo)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [Preguntas frecuentes](#preguntas-frecuentes)
- [Aviso](#aviso)
- [Contribuir](#contribuir)
- [English (summary)](#english-summary)

---

## Cómo activarla

Abre la **[página de activación](https://gveit-255.github.io/borrar-mensajes-discord/)** y elige una de las dos opciones. Las dos
cargan el mismo código; la diferencia es solo la comodidad.

Esa página se publica automáticamente desde este repositorio, así que siempre tiene la
versión oficial. También puedes descargar `activar.html` de la
[última versión](https://github.com/gveit-255/borrar-mensajes-discord/releases/latest) y
abrirlo con doble clic.

### Opción A — Marcador (recomendada)

Un clic para siempre.

1. Si no ves la barra de marcadores en tu navegador, muéstrala con `Ctrl`+`Shift`+`B`.
2. En `activar.html`, **arrastra** el botón «🗑 Borrar mis mensajes» hasta la barra de
   marcadores.
3. Abre Discord en el navegador e inicia sesión.
4. Haz clic en el marcador: aparece el panel, ya con tu cuenta detectada.

A partir de ahí, cada vez que quieras limpiar un chat, lo abres en Discord y pulsas el
marcador.

### Opción B — Consola

Hay que repetirlo una vez por sesión.

1. En Discord, pulsa `F12` y ve a la pestaña **Console**.
2. Si es la primera vez, escribe `allow pasting` y pulsa Enter (Discord lo pide por
   seguridad).
3. En `activar.html`, pulsa **Copiar código**, pega en la consola (`Ctrl`+`V`) y Enter.

> Tiene que ser Discord **en el navegador** (`discord.com`), no la aplicación de
> escritorio de Discord. La dirección `discord.com/app` te redirige a
> `discord.com/channels/...`; las dos valen.

---

## Cómo se usa

1. Abre en Discord el chat (mensaje directo, grupo o canal) que quieras limpiar.
2. Abre el panel (marcador o consola). Arriba verás **tu cuenta ya detectada**.
3. En **Dónde borrar**, elige el sitio:
   - _Lo que tengo abierto ahora_ — se rellena solo con el canal que tienes abierto.
   - _Todo este servidor_ — todos los canales del servidor en el que estés.
   - _Manual_ — escribes el ID del servidor y/o del canal a mano.
4. Filtros opcionales, para acotar qué cuenta como "mensaje a borrar":
   - **Contiene el texto** — solo mensajes con esa palabra o frase.
   - **Expresión regular** — por ejemplo `^hola|adiós$`.
   - **Fechas** — desde / hasta.
   - **Solo con enlaces** o **solo con archivos**.
   - **Incluir fijados** (por defecto no se tocan).

El panel se puede **mover** arrastrando su barra superior y **minimizar** con el botón `–`.
Puedes **Detener** en cualquier momento, incluso durante un descanso.

---

## Las dos formas de borrar

### Elegir mensajes concretos (recomendada)

Para cuando quieres borrar _algunos_, no todo.

1. Pulsa **Cargar mis mensajes**. Aparece la lista de tus mensajes con su fecha y texto.
2. Marca **solo los que quieras**. «Marcar todos / ninguno» selecciona de golpe.
3. Pulsa **Borrar elegidos**. Según se van borrando, desaparecen de la lista.
4. «Cargar más» trae mensajes más antiguos.

### Borrar en bloque

Borra de una vez **todo** lo que coincide con los filtros.

1. Pulsa **Simular** primero: no borra nada, solo te muestra en el registro qué se
   borraría. Es la red de seguridad.
2. Si te convence, pulsa **Borrar todo**.

El registro y el contador (borrados / fallidos / omitidos) se actualizan en directo.

---

## Borrado "tipo humano"

Para no dejar un rastro de bot (borrados a intervalos exactos, miles seguidos sin
descanso), la herramienta **no borra a ritmo fijo**. Imita a una persona:

- **Ritmo irregular:** cada mensaje se borra con un tiempo aleatorio, entre 0,7× y 1,8×
  la pausa que configures. Nunca el mismo intervalo exacto.
- **Pausas de distracción:** de vez en cuando (≈1 de cada 10 borrados) añade una espera
  extra de 3 a 8 segundos.
- **Descansos largos:** cada 15–30 borrados (número aleatorio) se detiene entre 25 y 70
  segundos, como si te levantaras un momento. Se avisa en el registro.
- **Respeta los límites de Discord:** si Discord responde que vas demasiado rápido
  (error `429`), espera lo que pida y afloja el ritmo automáticamente.

El campo **Pausa de borrado** (por defecto 2000 ms) es orientativo: cuanto más alto, más
seguro y más lento. Con 2 s más los descansos salen unos **20–25 borrados por minuto** de
media. Para limpiezas muy grandes, lo sensato es repartirlas en varios días.

---

## Para usarlo entre varias personas

Comparte el enlace de la [página de activación](https://gveit-255.github.io/borrar-mensajes-discord/). Cada uno la abre, activa el
marcador una vez y listo. No hay nada que configurar por persona y nadie tiene que buscar
ni pegar ningún token: cada quien trabaja sobre su propia cuenta, porque el código lee la
sesión del Discord que esa persona tenga abierto.

> [!CAUTION]
> Comparte el enlace, no el archivo. Un `activar.html` modificado por otra persona podría
> robar el token de quien lo use. Ejecuta solo código de la página oficial o de este
> repositorio.

---

## Qué hay en el repo

| Ruta                   | Para qué sirve                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `src/`                 | El código fuente, en módulos ES (`import`/`export`); ver [Arquitectura](#arquitectura).     |
| `activar.html`         | Página de inicio: genera el marcador y el botón para copiar el código. **Es la que abres.** |
| `borrar-en-discord.js` | El bundle que se ejecuta dentro de Discord. _Generado_ a partir de `src/`.                  |
| `bookmarklet.txt`      | El marcador en texto plano. _Generado_.                                                     |
| `generar.js`           | Empaqueta los módulos de `src/` (con esbuild) en los tres archivos anteriores.              |
| `test/`                | Pruebas del núcleo, del cliente de Discord, del motor y del panel completo (con jsdom).     |
| `package.json`         | Scripts (`build`, `test`, `lint`, `format`…) y dependencias de desarrollo.                  |
| `.github/`             | CI, publicación de la página y plantillas de issues y PR.                                   |
| `CHANGELOG.md`         | Historial de cambios por versión.                                                           |
| `CONTRIBUTING.md`      | Cómo preparar el entorno y proponer cambios.                                                |

Los tres archivos marcados como _generado_ no se editan a mano: salen de `src/` al
ejecutar el empaquetador.

## Desarrollo

Hace falta [Node.js](https://nodejs.org) (v18 o superior). Todas las dependencias son de
desarrollo: [esbuild](https://esbuild.github.io) para compilar, ESLint y Prettier para el
estilo, y jsdom para probar el panel.

```bash
npm install           # instala las dependencias de desarrollo (una vez)
npm run build         # reconstruye activar.html, borrar-en-discord.js y bookmarklet.txt
npm test              # ejecuta todas las pruebas
npm run lint          # revisa el código con ESLint
npm run format        # da formato con Prettier
npm run check:build   # comprueba que los archivos generados coinciden con src/
```

La CI ejecuta formato, lint, pruebas y `check:build` en Node 18, 20 y 22 en cada PR.

Flujo: editas un módulo de `src/`, ejecutas `npm run build` y recargas el marcador (o
vuelves a pegar el código en la consola).

## Arquitectura

El código se escribe en **módulos ES** con `import`/`export` y responsabilidades
separadas. Como un marcador no puede hacer `import` en tiempo de ejecución, `generar.js`
usa **esbuild** para empaquetarlos en un único script (un IIFE) que se pega de una vez. La
lógica no conoce la interfaz: el motor **emite eventos** y la UI reacciona.

| Módulo       | Responsabilidad                                                       |
| ------------ | --------------------------------------------------------------------- |
| `config.js`  | Parámetros (pausas, reintentos, límites).                             |
| `core.js`    | Funciones puras (fechas → snowflake, filtros, parseo de la búsqueda). |
| `emitter.js` | Bus de eventos que desacopla motor e interfaz.                        |
| `token.js`   | Lectura del token de la sesión.                                       |
| `store.js`   | Estado del trabajo (contadores, ritmo, sesión).                       |
| `api.js`     | Cliente HTTP y manejo del límite de velocidad (429).                  |
| `pacer.js`   | Ritmo "tipo humano" (pausas variables y descansos).                   |
| `browser.js` | Paginación de mensajes para el selector.                              |
| `engine.js`  | Motor de borrado (en bloque y por selección).                         |
| `ui.js`      | Panel flotante; recoge opciones y pinta los eventos.                  |
| `main.js`    | Arranque: lee el token, crea los módulos y los conecta.               |

El punto de entrada es `src/main.js`; esbuild sigue los `import` desde ahí.

---

## Cómo funciona por dentro

Todo ocurre en tu navegador; no hay servidor ni nada que se instale.

**El token.** El script lee el token de tu sesión de Discord y lo usa **solo** para hablar
con la API de Discord desde tu propia pestaña. Lo busca en dos sitios:

1. En `localStorage`, a través de un `iframe`. Discord borra `window.localStorage` justo
   para esconder el token, pero reaparece intacto dentro de un iframe del mismo origen.
   Este es el método principal y el más estable.
2. Si eso falla, en los módulos internos de la aplicación (webpack), como respaldo.

El token **no se guarda en disco ni se envía a ningún servidor**. Vive solo en memoria
mientras el panel está abierto.

**La búsqueda y el borrado.** Para encontrar tus mensajes usa la búsqueda de Discord
(`/guilds/{id}/messages/search` o `/channels/{id}/messages/search`) filtrando por tu
`author_id`, y borra cada resultado con `DELETE /channels/{canal}/messages/{id}`. Detalles
que tiene en cuenta:

- **Límites de velocidad:** lee las cabeceras `X-RateLimit-*` de Discord y espera antes
  de agotar el cupo. Si aun así llega un `429`, espera lo que indique Discord (cuerpo o
  cabecera `Retry-After`) y sube la pausa entre borrados.
- **Sesión caducada (401):** detiene el trabajo y avisa, en vez de seguir enviando
  peticiones que fallan.
- **Índice en construcción (202):** si la búsqueda aún no está lista, espera y reintenta,
  con un número máximo de intentos.
- **Solo en Discord:** si se abre en otra web, no hace nada.
- **Offset inteligente:** los mensajes borrados desaparecen de la búsqueda, así que solo
  avanza el desplazamiento por los que se omiten o fallan.
- **Fechas → snowflakes:** las fechas de los filtros se convierten a IDs de Discord
  (`min_id` / `max_id`).
- **Límite de búsqueda:** Discord no deja saltarse más de ~10.000 resultados; si llegas
  ahí, acota con filtros de fecha.
- **Mensajes no borrables** (de sistema, fijados si no los incluyes, los que no cumplen la
  expresión regular) se omiten.

---

## Preguntas frecuentes

**¿Me pueden banear por esto?**
Automatizar la cuenta va contra las normas de Discord, así que el riesgo existe. El borrado
tipo humano lo reduce bastante, pero no lo elimina. Para tandas grandes, ve despacio y
repártelas en varios días.

**No me detecta la cuenta / dice "No se pudo leer tu sesión".**
Asegúrate de estar en `discord.com` **en el navegador** (no en la app de escritorio) y con
la sesión iniciada. Si cambiaste el código, recuerda recargar el marcador o volver a pegar
el código en la consola.

**¿Puedo borrar en chats que ya cerré o servidores que dejé?**
La búsqueda de Discord solo llega a servidores en los que sigues y a mensajes directos
abiertos. Lo demás queda fuera del alcance de esta herramienta.

**¿Hace falta instalar Node.js?**
No para usarla: `activar.html` ya trae el código compilado. Node (y `npm install`) solo se
necesita si editas los módulos de `src/` y quieres recompilar con `npm run build`.

---

## Aviso

- Automatizar tu cuenta va contra las normas de Discord. El riesgo es tuyo.
- **Borrar es permanente.** No hay papelera. Usa _Simular_ antes de una limpieza grande.
- El token da acceso completo a tu cuenta. Este código solo lo usa en tu navegador, pero
  nunca lo pegues en sitios en los que no confíes.

## Contribuir

Las propuestas son bienvenidas. Lee [CONTRIBUTING.md](CONTRIBUTING.md) para preparar el
entorno, y [SECURITY.md](SECURITY.md) si encuentras un problema de seguridad. Los cambios
de cada versión están en [CHANGELOG.md](CHANGELOG.md).

## English (summary)

A small tool to delete **your own** Discord messages, without installing anything or
pasting any token. It runs **inside the Discord browser tab**, detects your account
automatically and lets you delete either selected messages or everything matching some
filters.

- **Activate it** by opening the [activation page](https://gveit-255.github.io/borrar-mensajes-discord/) and dragging the bookmarklet to
  your bookmarks bar (or pasting the code into the console). Then open `discord.com` and
  click it. Share the link, not the file: a modified copy could steal tokens.
- **Two ways to delete:** pick specific messages from a list, or bulk-delete everything
  that matches your filters (use **Simular / dry-run** first — deletion is permanent).
- **Human-like pacing:** randomized delays, occasional short pauses and long breaks every
  15–30 deletions, plus automatic back-off on rate limits, to reduce the ban risk.

Automating a user account is against Discord's Terms of Service; use it at your own risk.

**Development:** `npm install`, then `npm run build` (bundles `src/` with esbuild),
`npm test`, `npm run lint`, `npm run format` and `npm run check:build`. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE).
