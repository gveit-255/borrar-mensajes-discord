# Seguridad

## Cómo se trata tu token de Discord

Esta herramienta se ejecuta **dentro de tu propia pestaña de Discord** (como marcador o
pegada en la consola). Para hablar con la API de Discord necesita el token de tu sesión, y
lo maneja así:

- Se **lee** de tu sesión ya iniciada (de `localStorage` o, como respaldo, de los módulos
  internos de la aplicación).
- Se usa **solo** para hacer peticiones a `discord.com` desde tu propio navegador.
- **No se guarda** en disco, cookies ni almacenamiento de ningún tipo.
- **No se envía** a ningún servidor externo. El proyecto no tiene backend.

El token vive únicamente en memoria mientras el panel está abierto y desaparece al cerrarlo
o recargar la página.

## Buenas prácticas

- Un token da acceso completo a tu cuenta. **Nunca lo copies ni lo pegues** en páginas o
  herramientas en las que no confíes.
- Usa siempre Discord **en el navegador** (`discord.com`), con tu propia sesión.
- Antes de ejecutar el código, puedes revisarlo: el fuente está en `src/` y el bundle en
  `borrar-en-discord.js`.
- Usa solo la [página oficial](https://gveit-255.github.io/borrar-mensajes-discord/) o los
  archivos de este repositorio. Una copia de `activar.html` que te pase otra persona podría
  estar modificada para robar tu token.

## Versiones con soporte

Solo la última versión publicada recibe correcciones de seguridad.

## Reportar un problema

Si encuentras un fallo de seguridad, **no lo publiques en una issue**. Infórmalo en
privado desde la pestaña
[Security → Report a vulnerability](https://github.com/gveit-255/borrar-mensajes-discord/security/advisories/new)
del repositorio. Si esa opción no está disponible, abre una
[issue](https://github.com/gveit-255/borrar-mensajes-discord/issues) sin detalles y pide un
canal privado.
