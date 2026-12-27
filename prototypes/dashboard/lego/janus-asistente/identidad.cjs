'use strict';
/* ===== Pieza Lego janus-asistente · un asistente personalizado sale de un archivo de configuración =====
 * Janus es el modelo base. Aquí se cambia de quién es y qué enseña, sin tocar el resto de las piezas.
 *   lee(ruta)              → configuración comprobada; falla con un mensaje claro si algo no vale.
 *   nombra(código, cfg)    → el mismo código con los nombres del cliente. Solo toca textos y órdenes de voz, nunca nombres del programa.
 *   ajustes(cfg)           → la pieza que elige pestañas, proyectos y marca al arrancar. */
const fs = require('fs'), path = require('path'), ts = require('typescript');
const TEXTO = /^[\p{L}\p{N} .,&'’·-]{1,60}$/u, ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
/** Lo que es del titular de Janus y nunca viaja a un cliente. */
const DEL_TITULAR = ['src/projects.js'];
function lee(ruta) {
  const c = JSON.parse(fs.readFileSync(ruta, 'utf8')), mal = (m) => { throw new Error('ASISTENTE_CONFIG: ' + m); };
  if (!ID.test(c.id || '')) mal('«id» en minúsculas, números y guiones');
  for (const k of ['asistente', 'titular', 'empresa']) if (!TEXTO.test(c[k] || '')) mal('falta «' + k + '» o tiene signos no admitidos');
  if (!['a', 'b'].includes(c.piel || 'a')) mal('«piel» es "a" (oscura) o "b" (clara)');
  if (!Array.isArray(c.pestanas) || !c.pestanas.length || !c.pestanas.every((x) => ID.test(x))) mal('«pestanas» es la lista de pestañas que contrata');
  for (const p of c.proyectos || []) if (!ID.test(p.id || '') || !TEXTO.test(p.n || '')) mal('cada proyecto lleva «id» y «n»');
  const s = JSON.stringify(c); if (/sk[-_][A-Za-z0-9]{8}|agent_[0-9a-z]{12}|@[a-z0-9-]+\.[a-z]{2,}/i.test(s)) mal('aquí no van claves, agentes ni correos: se ponen en ☰ → Conexiones');
  return { piel: 'a', proyectos: [], ...c };
}
function nombra(codigo, c) {
  const src = ts.createSourceFile('x.js', codigo, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS), cambios = [], simple = c.asistente.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '');
  const texto = (t) => t.replace(/\bInfinitySeed(?: Group)?\b/g, () => c.empresa).replace(/\bJanus\b/g, () => c.asistente).replace(/\bJANUS\b/g, () => c.asistente.toUpperCase()).replace(/\bJean\b/g, () => c.titular).replace(/ \(Patrón\)/g, '').replace(/App (de|van) Kendra/g, '').replace(/\bKendra\b/g, 'Familia').replace(/\bkendra\b/g, 'familiar').replace(/, Patrón\b\.?/g, '.').replace(/https:\/\/github\.com\/jeanechandia-png\/[^"']*/g, '#sin-enlace').replace(/<a class="b3d jh-cta" href="\/kendra">Kendra<\/a>/g, '');
  const visita = (n) => {
    const k = n.kind, S = ts.SyntaxKind;
    if (k === S.StringLiteral || k === S.NoSubstitutionTemplateLiteral || k === S.TemplateHead || k === S.TemplateMiddle || k === S.TemplateTail || k === S.RegularExpressionLiteral) {
      const a = n.getStart(src), b = n.end, t = codigo.slice(a, b), x = k === S.RegularExpressionLiteral ? t.replace(/(^|[^\w.-])janus(?![\w.-])/g, (m, p) => p + simple) : k === S.StringLiteral ? t[0] + texto(t.slice(1, -1)).replace(new RegExp('(?<!\\\\)' + t[0], 'g'), '\\' + t[0]) + t[0] : texto(t);
      if (x !== t) cambios.push([a, b, x]);
    }
    ts.forEachChild(n, visita);
  };
  visita(src); let out = codigo; for (const [a, b, x] of cambios.sort((p, q) => q[0] - p[0])) out = out.slice(0, a) + x + out.slice(b); return out;
}
const ajustes = (c) => "'use strict';\n{\n  const A = " + JSON.stringify({ asistente: c.asistente, pestanas: c.pestanas }) + ", deja = new Set([...A.pestanas, 'trabajo', 'inicio', 'proyectos', 'janus']);\n" +
  "  for (const t of TABS) if (!deja.has(t[0])) { delete VIEWS[t[0]]; t[3] = 'anexo'; }\n" +
  "  HOME_KEYS.splice(0, HOME_KEYS.length, ...HOME_KEYS.filter((k) => deja.has(k[0].split('/')[0])));\n" +
  "  const fuera = TABS.map((t) => t[0]).filter((x) => !deja.has(x)); const e = document.createElement('style'); e.textContent = fuera.map((x) => '.jh-shell [data-go=\"' + x + '\"]').concat('.jh-shell a[href=\"/kendra\"]').join() + '{display:none!important}@media (min-width:47.51em) and (min-aspect-ratio:1/1){.jh-shell.jh-shell>.jh-nav.jh-nav.jh-nav{grid-template-columns:repeat(' + (Math.min(HOME_KEYS.length, 7) + 1) + ',var(--bw))!important}}'; document.head.append(e);\n" +
  "  PANT.marca = () => '<span class=\"jh-wordmark\" data-jg=\"' + esc(A.asistente) + '\" role=\"img\" aria-label=\"' + esc(A.asistente) + '\"></span>';\n}\n";
/** Los proyectos del cliente ocupan el sitio de los del titular; el primero es siempre su asistente. */
const proyectos = (codigo, c) => { const a = codigo.indexOf('const PROJECTS = ['), b = codigo.indexOf('\n];', a); if (a < 0 || b < 0) throw new Error('ASISTENTE: no encuentro PROJECTS'); const base = { e: '📁', amb: 'e', grp: 'activo', decl: null, repo: null, next: 'Por definir' }; return codigo.slice(0, a) + 'const PROJECTS = ' + JSON.stringify([{ ...base, id: 'janus', e: '⚙', n: c.asistente, s: c.asistente, amb: 'p' }, ...c.proyectos.map((p) => ({ ...base, ...p }))]) + codigo.slice(b + 2); };
const comentarios = (codigo) => { const p = ts.createPrinter({ removeComments: true }); return p.printFile(ts.createSourceFile('x.js', codigo, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)); };
/** Un archivo del dashboard, listo para el cliente: sin comentarios internos, con sus nombres y sin lo del titular. */
const pieza = (f, codigo, c) => comentarios(nombra(DEL_TITULAR.includes(f) ? proyectos(codigo, c) : codigo, c));
/** El estilo, sin los apuntes internos. */
const estilo = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
module.exports = { estilo, lee, nombra, ajustes, pieza, medalla: (c, raiz) => (c.logo ? path.resolve(raiz, c.logo) : null) };
