# START HERE — Janus

> **Antes de diseñar o cambiar una pantalla, leer en la biblioteca (`jeanechandia-png/infinityseed-library`) `LEER_ANTES_DE_DISENAR__ERRORES_Y_DISENOS_RECHAZADOS.md`.** Son los errores ya cometidos y los diseños que el titular rechazó. Todo rechazo nuevo se añade allí el mismo día. El estado vigente está al principio de `docs/STATE.md`.

## CONTINUIDAD DE DESARROLLO — 14 diciembre 2026

Última fase (22-12-2026): recordatorios del Founder por voz/texto y panel, actividades conjuntas con Kendra y gestos que se preparan desde la app; detalle y pendientes en el primer bloque de `docs/STATE.md`. Frente activo: PR #98 (`chatgpt/approved-tablet-layout-20261124`), única rama vigente; descendiente directa de main `480a0b9`. Fase anterior: gestos con la mano en la tablet (host de navegador del módulo LEGO `vision-gesture`) sobre la fase Vision 0.2.0 del 13-12. Leer primero el bloque superior de `docs/STATE.md`. La tablet solo recibe cambios de `main`: no darlos por instalados mientras la PR #98 siga sin integrar. Orden local reproducible: `npm ci`, `npm run dashboard:build`, `npm test`.

## CONTINUIDAD DE DESARROLLO — 01 diciembre 2026

**Producto único:** `jeanechandia-png/janus-core`. La actualización #97 está fusionada en main `480a0b9` (24-nov). La PR #98 existente contiene la evolución posterior de Founder/Kendra, 3D, localización y pruebas; su HEAD entrante `5363f41` pasó Core CI 45663431794 y Dashboard CI 45663431421. Esta es una referencia histórica, no un HEAD fijo. Antes de trabajar, recuperar el HEAD actual de la PR #98 y comprobar que contiene el main actual; leer el primer bloque de `docs/STATE.md`. No crear otra rama ni otra dashboard para este frente. No confundir CI con aprobación visual, instalación física, conexión real o autorización de merge. La PR sigue en borrador hasta superar sus filtros.


## ÚLTIMO MAIN CERTIFICADO — 20 noviembre 2026, después de PR #88

**Un solo JANUS:** `jeanechandia-png/janus-core`, siempre desde `origin/main` remoto vigente. PR #88 **fusionada** (`1cca7df31333cb2ff10fdf6393c96b54c81e1dcb`) sobre PR #87 y visuales Claude aprobados; CI Core de main `44693093002` SUCCESS; CI A/B `44691655974` SUCCESS. Se portaron selectivamente los módulos de verdad, voz Janus/Melanie, contratos 538, Forge GLB, Termux y seguridad infantil, **sin copiar dashboards**. No confundir CI con aceptación acústica/dispositivo real ni contratos inventariados con verificados: 536 todavía carecen de evidencia individual. PR #83 histórica sigue abierta/conflictiva, no fusionarla entera. Ver `docs/STATE.md` y `docs/handoffs/2026-11-20-janus-selective-pr83-reconciliation.md`. Los SHAs aquí son historia, no HEAD permanente.


## ESTADO VIGENTE — 20 noviembre 2026 (posterior a PR #87)

**ÚNICO producto:** `jeanechandia-png/janus-core`, `origin/main` remoto **actual al iniciar cada sesión**; no checkout del viejo SHA de este documento, ZIP ni HTML de vista previa. PR #81/#82 Claude, #84/#85 verificación factual, #86 estética A/B/Kendra/Work y #87 cobertura de acciones A/B **fusionadas**. Commit de referencia previo a reconciliación #83: `d4893e9a1a5c93588f95f4b282d68dadae24ca00`, **histórico, NO fijarlo como HEAD**. Toda integración posterior debe actualizar este bloque y su handoff con evidencia.

**Continuidad en curso:** PR #83 conserva avances de voz/GLB/tablet/contratos, pero es divergente y no se puede fusionar completa sin riesgo. Consultar `docs/handoffs/2026-11-20-janus-selective-pr83-reconciliation.md`; integrar **piezas probadas selectivamente** sobre `main` sin sobrescribir visuales ni eliminar la Norma 11. Ejecutar `npm run continuity`, `npm run continuity:guard`, `npm run instructions:audit`, pruebas y CI. Validaciones de hardware, audio, GLB y 536 correspondencias contractuales **aún pendientes**. Nunca declarar instalaciones físicas por un navegador simulado.


## ESTADO VIGENTE — 17 de noviembre de 2026
**Producto único:** `jeanechandia-png/janus-core`, evolución desde el SHA actual de `origin/main` (NO desde una PR histórica, prototipo aislado, ZIP ni copia de otro agente).
**PR #82 Claude + PR #81 Core/Kendra: fusionadas en main** (fusión de referencia `2fe56e06946a0747fef8074cf21c466ee70da7e3`). No todas las PR históricas están incorporadas: lista de pendientes, normas de verificación, voz y GLB en `docs/handoffs/2026-11-17-janus-main-unified.md`.
**Objetivo transversal vigente:** JANUS debe poder **por voz o texto y con archivos adjuntos** actualizar por sí mismo las criaturas y robots, dashboards, webs, landings y productos autorizados del ecosistema, sobre sus repositorios reales (sin duplicar el producto). Consultar `docs/VOICE_DRIVEN_PRODUCT_EVOLUTION_CONTRACT.md` y Norma 10 de `docs/operating-norms.md`. La recepción/planificación/publicación de extremo a extremo sigue POR VERIFICAR: no anunciarla como terminada.
**Preflight obligatorio antes de modificar:** sincronizar y proteger el trabajo local de otros agentes, revisar `npm run continuity`, crear una rama de trabajo dentro del MISMO repositorio desde el `origin/main` más reciente y ejecutar `npm run continuity:guard`. Este guard bloquea edición directa de main a propósito. Finalizar cada ciclo con pruebas, commit, reconciliación y handoff; nunca reconstruir lo validado.


Previous snapshot: 2026-10-21 (histórico; prevalece ESTADO VIGENTE)
Owner: InfinitySeed Group
Canonical operating identity: `jean.echandia@gmail.com`

## Agent entry protocol (mandatory, any agent: Claude, ChatGPT, Codex…)
1. Run `npm run continuity` (branch, LEGO modules, open-PR stack, ADR collisions, current handoff).
2. Read `docs/PROJECT_MAP.md`, `docs/STATE.md` and `docs/operating-norms.md`.
3. Continue from the previous agent's last commit. Never restart, copy or rebuild what exists.
4. Finish with branch/commit, tests, changes, pending items and a reproducible handoff in `docs/STATE.md`.

## Canonical location
- Repository: `jeanechandia-png/janus-core`
- Default branch: `main`
- This is Janus, a separate assistant architecture. It is NOT Infinity Business Assistant (IBA) and must not be used as an IBA tenant-data store or product fork.

## Cross-project navigation
Canonical InfinitySeed project registry: `jeanechandia-png/infinity-chatbox-platform/INFINITYSEED_PROJECT_REGISTRY.md` on `main`.

## Security / privacy rule
Repository visibility observed 2026-09-17: **public**.

Therefore:
- never commit passwords, API keys, service-role keys, tokens or private credentials;
- never commit personal/private user data or tenant/customer data;
- never copy IBA/ChatBox production secrets here;
- if Janus later requires private operational context, keep that data in an authorised private backend or change repository/access architecture first.

## Mandatory collaborator workflow
1. Verify you are authorised.
2. Read this file and the cross-project registry before work.
3. Verify the active branch/commit/issue or PR before edits.
4. Preserve existing validated functionality; add rather than silently remove.
5. Record exact commit/test/blocker/next-action evidence before ending the session.
