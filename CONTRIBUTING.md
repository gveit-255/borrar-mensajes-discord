# Cómo contribuir

Gracias por querer mejorar el borrador. Esta guía explica cómo preparar el entorno y
qué se espera de un cambio.

## Antes de empezar

- Para fallos o ideas, abre una [issue](https://github.com/gveit-255/borrar-mensajes-discord/issues/new/choose)
  con la plantilla que corresponda.
- Si es un problema de seguridad, sigue [SECURITY.md](SECURITY.md) en lugar de abrir una
  issue con los detalles.
- **Nunca pegues tu token de Discord** en una issue, un PR, una prueba o un registro.

## Entorno

Hace falta [Node.js](https://nodejs.org) 18 o superior.

```bash
npm install
npm test
```

## Flujo de trabajo

1. Edita los módulos de `src/`. Los archivos `borrar-en-discord.js`, `bookmarklet.txt` y
   `activar.html` se generan: no los edites a mano.
2. Ejecuta `npm run build` y prueba el cambio en Discord recargando el marcador.
3. Antes de abrir el PR, ejecuta:

   ```bash
   npm run format        # Prettier
   npm run lint          # ESLint
   npm test              # pruebas
   npm run check:build   # los archivos generados coinciden con src/
   ```

4. Incluye en el PR los archivos generados junto con los cambios de `src/`.
5. Añade una línea en la sección «Sin publicar» de [CHANGELOG.md](CHANGELOG.md).

## Pruebas

- `test/core.test.js`: funciones puras.
- `test/api.test.js` y `test/engine.test.js`: cliente y motor con la API de Discord
  simulada.
- `test/panel.test.js`: el panel completo, cargando el archivo compilado en jsdom.

Las pruebas nunca usan una cuenta ni un token reales. Si añades un comportamiento,
añade también su prueba.

## Estilo

- Prettier decide el formato (`.prettierrc.json`) y ESLint revisa el código.
- Documenta las funciones exportadas con JSDoc.
- Los textos de la interfaz y los comentarios van en español.

## Publicar una versión

1. Mueve las entradas de «Sin publicar» a una nueva sección con la versión y la fecha.
2. Actualiza `version` en `package.json` (`npm version X.Y.Z --no-git-tag-version`).
3. Fusiona en `main`, crea la etiqueta `vX.Y.Z` y una release en GitHub adjuntando
   `activar.html`.

## Recordatorio

Automatizar una cuenta de usuario va contra los Términos de Servicio de Discord. No se
aceptan cambios cuyo fin sea borrar mensajes de otras personas ni usar la herramienta
sobre cuentas ajenas.
