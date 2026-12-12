# Historial de cambios

Todos los cambios importantes de este proyecto se anotan aquí.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el
proyecto usa [versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

## [1.1.0] - 2026-12-12

### Corregido

- El filtro de fecha «Desde» no se aplicaba: el campo compartía id con el botón de
  minimizar. Ahora los campos de fecha usan `bd-from` y `bd-to`.
- Una expresión regular inválida se ignoraba sin avisar en «Cargar mis mensajes» y se
  listaban todos los mensajes. Ahora se avisa y no se busca ni se borra nada.
- Con la sesión caducada (401) se seguían enviando peticiones. Ahora el trabajo se
  detiene y se explica en el registro.
- La espera mientras Discord indexa un chat (202) no tenía tope en el borrado en bloque.
- Un `retry_after` de 0 en un 429 se trataba como 5 segundos.

### Añadido

- Lectura de las cabeceras `X-RateLimit-Remaining` y `X-RateLimit-Reset-After` para
  esperar antes de llegar al límite, y de `Retry-After` cuando un 429 no trae JSON.
- El script solo se ejecuta en `discord.com`, `ptb.discord.com` y `canary.discord.com`.
- Pruebas del cliente de Discord, del motor y del panel completo (con jsdom).
- CI en Node 18, 20 y 22 con formato, lint, pruebas y comprobación de que los archivos
  generados coinciden con `src/`.
- Publicación automática de la página de activación en GitHub Pages.
- Tipos en JSDoc, configuración de Prettier, `CONTRIBUTING.md` y plantillas de issues y PR.

### Cambiado

- Los enlaces de `SECURITY.md` y `package.json` apuntan al repositorio correcto.
- El README recomienda compartir el enlace de la página oficial en vez del archivo.

## [1.0.0] - 2026-12-04

### Añadido

- Primera versión: panel dentro de Discord para borrar tus propios mensajes, eligiendo
  mensajes concretos o en bloque con filtros, simulación previa y ritmo variable.

[Sin publicar]: https://github.com/gveit-255/borrar-mensajes-discord/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/gveit-255/borrar-mensajes-discord/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/gveit-255/borrar-mensajes-discord/releases/tag/v1.0.0
