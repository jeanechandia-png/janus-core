# janus-app · JANUS como app, con el logo aprobado

Orden de Jean (27-12-2026): «Necesito la opción de descarga con el logo aprobado, tipo app».

| Aparato | Cómo se instala |
|---|---|
| Computador (Mac, Windows, Linux) | App de Claude → la página → «Más» → «Instalar». Después, el mismo botón dice «Abrir app». |
| iPhone y iPad | Se genera el acceso con `node lego/janus-app/perfil.cjs <dirección https> JANUS.mobileconfig`, se abre el archivo y se instala en Ajustes → Perfil descargado. |
| Tablet Samsung | JANUS Core sirve su propia app (`apps/pwa/manifest.webmanifest`) con el mismo logo. |

- **Logo:** `apps/pwa/icons/janus-icon-{180,192,512}.png`. Se copia byte a byte; nunca se redibuja, recorta ni recomprime. En otro producto se pasa su icono como cuarto argumento.
- **Privacidad:** la dirección es de cada persona. Se pasa al generar; el archivo se guarda en `local/`, fuera del repositorio.
- **Sin botones muertos:** donde no se puede instalar, el botón no sale.
- **Sin comprobar:** iPhone y computador reales. iOS enseña el perfil como «No verificado» porque no lleva firma comercial.
