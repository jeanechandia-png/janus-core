/*! janus-tareas 1.0.0 — la lista de tareas, hablando o escribiendo. Puro: entiende la frase y encuentra la tarea; quien lo usa la guarda.
 *  JanusTareas.parse('apunta como tarea llamar al gestor') -> { type: 'add', text: 'Llamar al gestor' }
 *  JanusTareas.find(tareas, 'la del gestor') -> las que coinciden (tareas: [{ id, x }]) */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.JanusTareas = api; })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const LEAD = /^\s*[¿¡]?\s*(?:(?:oye|hola|por favor|janus)[\s,.:]+)*/i, plain = (v) => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const VERB = '(?:ap[uú]nta|an[oó]ta|a[ñn][aá]de|agr[eé]ga|p[oó]n|cr[eé]a|m[eé]te)(?:me|la|lo)?';
  const ADD = [new RegExp('^' + VERB + '\\s+(?:como|en|a)\\s+(?:mis\\s+|la\\s+lista\\s+de\\s+)?tareas?\\s*[:,]?\\s*(?:que\\s+)?(.+)$', 'i'), new RegExp('^' + VERB + '\\s+(?:una\\s+)?(?:nueva\\s+)?tarea\\s*(?:nueva)?\\s*[:,]?\\s*(?:de\\s+|para\\s+|que\\s+)?(.+)$', 'i'), new RegExp('^' + VERB + '\\s+(.+?)\\s+(?:como\\s+tarea|(?:a|en)\\s+(?:mis\\s+tareas|la\\s+lista(?:\\s+de\\s+tareas)?))$', 'i'), /^(?:nueva tarea|tarea nueva|tarea)\s*:\s*(.+)$/i];
  const DONE = [/^(?:tarea\s+(?:hecha|terminada|lista)|(?:marca|pon)\s+(?:como\s+)?hecha\s+la\s+tarea|(?:compl[eé]ta|term[ií]na|ci[eé]rra|m[aá]rca)(?:me)?\s+la\s+tarea)\s*[:,]?\s*(?:de\s+|del\s+)?(.+?)(?:\s+como\s+hecha)?$/i, /^(?:ya\s+)?(?:hice|he\s+hecho|termin[eé]|he\s+terminado|acab[eé])\s+la\s+tarea\s+(?:de\s+|del\s+)?(.+)$/i];
  const GONE = /^(?:qu[ií]ta|b[oó]rra|elim[ií]na)(?:me)?\s+la\s+tarea\s*[:,]?\s*(?:de\s+|del\s+)?(.+)$/i;
  const LIST = /^(?:(?:dime|cuales son|que|cuantas|lee|leeme|muestrame|ensename|ver|repasa)\s+)*(?:mis\s+|las\s+)?tareas(?:\s+(?:tengo|hay|me quedan|quedan|pendientes|de hoy|para hoy|por hacer))*$/;
  const tidy = (v) => { const t = v.replace(/[\s.,;:!?]+$/, '').trim(); return t.charAt(0).toUpperCase() + t.slice(1, 160); };
  function parse(said) {
    const text = String(said || '').normalize('NFC').replace(/\s+/g, ' ').replace(LEAD, '').replace(/[\s.!?]+$/, ''); if (!text || text.length > 260 || !/\btareas?\b|\blista\b/i.test(text)) return null;
    if (/\btareas? (?:programad|autom[aá]tic|del? servidor)/i.test(text)) return null;
    // «Tareas» de un proyecto, de un cliente o de la escuela son de otro sitio.
    if (LIST.test(plain(text))) return { type: 'list' };
    for (const re of DONE) { const m = re.exec(text); if (m) return { type: 'done', query: m[1] }; }
    const gone = GONE.exec(text); if (gone) return { type: 'remove', query: gone[1] };
    for (const re of ADD) { const m = re.exec(text); if (m && m[1].trim().length > 1) { if (/\ba las? \d|\bdentro de \d|\ben \d+ (?:min|hora)/i.test(m[1])) return null; /* con hora es un recordatorio: que avise JANUS */ return { type: 'add', text: tidy(m[1]) }; } }
    return null;
  }
  const VACIAS = new Set(['las', 'los', 'del', 'que', 'una', 'para', 'por', 'con', 'tarea']);
  const stems = (v) => plain(v).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !VACIAS.has(w)).map((w) => w.slice(0, 4));
  function find(tasks, query) { const want = stems(query); return want.length ? tasks.filter((t) => { const has = stems(t.x); return want.every((w) => has.includes(w)); }) : []; }
  return { parse, find };
});
