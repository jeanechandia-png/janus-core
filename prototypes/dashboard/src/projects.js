'use strict';
/* ===== Proyectos (sala de trabajo y tarjeta del dashboard) =====
 * Estado «declarado»: lo dijo Jean el 13-oct-2026 (catálogo del Centro de mando, PR #36 de janus-core).
 * Agrupación activo/pendiente/próximo y siguiente paso: PROPUESTA de Janus, POR CONFIRMAR con Jean.
 * Fuente canónica de proyectos: infinity-chatbox-platform/INFINITYSEED_PROJECT_REGISTRY.md.
 * «eco»: producto del ecosistema real (config/ecosystem.json); su estado en vivo lo pinta /founder-ecosystem.js.
 */
const PROJECTS = [
  { id: 'janus', e: '⚙', n: 'Janus', s: 'Janus', amb: 'p', grp: 'activo', decl: 'En desarrollo', repo: 'janus-core', next: 'Conectar las claves en ☰ → Conexiones', real: 'prs' },
  { id: 'chatbox', e: '🤖', n: 'Infinity ChatBox', s: 'ChatBox', amb: 'e', grp: 'activo', decl: 'Terminado', repo: 'infinity-chatbox-platform', eco: 1, next: 'infinitychatbox.nl' },
  { id: 'web', e: '🌐', n: 'Web InfinitySeed Group', s: 'Web', amb: 'e', grp: 'activo', decl: null, repo: 'infinityseed-group-website', eco: 1, next: 'infinityseed.group' },
  { id: 'iba', e: '🧠', n: 'Infinity Business Assistant', s: 'IBA', amb: 'e', grp: 'activo', decl: 'Terminado', repo: 'infinity-chatbox-platform', eco: 1, next: 'infinitybusinessassistant.nl' },
  { id: 'rutago', e: '📍', n: 'RutaGo', s: 'RutaGo', amb: 'e', grp: 'activo', decl: null, repo: 'mobility-platform', eco: 1, next: 'rutago.infinityseed.group' },
  { id: 'apg', e: '🚗', n: 'APG Taxi Barcelona', s: 'APG', amb: 'e', grp: 'activo', decl: null, repo: 'apg-taxi-landing', eco: 1, next: 'apg.infinityseed.group' },
  { id: '3kings', e: '✂', n: '3 Kings Barbershop', s: '3 Kings', amb: 'e', grp: 'activo', decl: null, repo: 'infinity-chatbox-platform', eco: 1, next: 'barberias--infinity-chatbox.netlify.app/3-kings' },
  { id: 'jp', e: '✂', n: 'JP CLIPRZ', s: 'JP CLIPRZ', amb: 'e', grp: 'activo', decl: null, repo: 'infinity-chatbox-platform', eco: 1, next: 'jpcliprz.infinityseed.group' },
  { id: 'ralegal', e: '⚖', n: 'RA Legal Solutions', s: 'RA Legal', amb: 'e', grp: 'activo', decl: null, repo: null, eco: 1, next: 'ra-legal.infinityseed.group' },
  { id: 'tribuna', e: '🏆', n: 'La Tribuna Virtual', amb: 'e', grp: 'pendiente', decl: 'Parcial', repo: 'la_tribuna_virtual', next: 'F1, MotoGP y vóley en desarrollo' },
  { id: 'api', e: '🔌', n: 'API Infinity', amb: 'e', grp: 'pendiente', decl: 'En desarrollo', repo: null, next: 'Por definir' },
  { id: 'potensic', e: '🚁', n: 'Patrocinio Potensic', amb: 'e', grp: 'proximo', decl: null, repo: null, next: 'Propuesta de patrocinio (Atom 2): enviar y hacer seguimiento' },
  { id: 'gumroad', e: '🛍', n: 'Productos Gumroad', amb: 'e', grp: 'proximo', decl: null, repo: null, next: 'Línea de productos digitales: priorizar el primero' }
];
/** Lo declarado de un proyecto: su página en Internet o su siguiente paso. */
const projNext = (p) => (p.eco ? 'página: ' : 'siguiente paso: ') + p.next;
const PGRP = [['todos', 'Todos'], ['activo', 'Activos'], ['pendiente', 'Pendientes'], ['proximo', 'Próximos']];
const PGRP_TXT = { activo: 'Activo', pendiente: 'Pendiente', proximo: 'Próximo' };
const projById = (id) => PROJECTS.find((p) => p.id === id) || PROJECTS[0];

const miniJano = (cls) => JanusActivity.robotSvg(cls);
const medallion = (cls) => JanusActivity.medallionHtml(IMG.medal, cls);
const JSTATE = { listo: ['Listo', 'Esperando tu próxima orden'], escuchando: ['Escuchando', 'Habla: Janus transcribe'], pensando: ['Pensando', 'Entiende y planifica'], ejecutando: ['Ejecutando', 'Trabajando en el proyecto'], aprobacion: ['Espera tu visto bueno', 'Necesita tu aprobación para seguir'] };
