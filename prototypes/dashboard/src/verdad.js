'use strict';
/* ===== Solo lo verdadero =====
 * Con JANUS encendido ninguna pestaña enseña cifras, clientes, citas ni mensajes inventados (Norma 11): o sale el dato
 * real, o se dice qué falta y se da el botón para resolverlo. Los ejemplos quedan solo para la vista previa sin núcleo. */
const coreServed = () => !!document.querySelector('meta[name="janus-runtime"][content="core"]');
const TRUE_NL = () => { try { return localStorage.getItem('janus.language.founder') === 'nl'; } catch (_) { return false; } };
/** En el teléfono, una pestaña no enseña botones de otros temas (Jean, 27-12-2026): solo los suyos o «Pedir a Janus». */
const trueGo = (route, es, nl) => PANT.una() && !/^(trabajo|cuentas)$/.test(route) ? '' : '<button type="button" class="btn" data-go="' + route + '">' + esc(TRUE_NL() ? nl : es) + '</button>';
const trueOpen = (attr, es, nl) => '<button type="button" class="btn" ' + attr + '>' + esc(TRUE_NL() ? nl : es) + '</button>';
const trueLinks = () => trueOpen('data-janus-ecosystem="connections"', 'Abrir Conexiones', 'Verbindingen openen');
const trueCard = (e, es, nl, textEs, textNl, buttons) => panel(PANT.una() ? 'pt-vacia' : '', e, TRUE_NL() ? nl : es, '', '<p class="vt-t">' + esc(TRUE_NL() ? textNl : textEs) + '</p><div class="btns">' + (buttons || trueGo('trabajo', 'Pedir a Janus', 'Vraag Janus')) + '</div>');
/** Lo que el dueño apuntó en este aparato no se esconde nunca. */
function trueLocal(items, name, done, del) {
  if (!items.length) return '';
  return panel('', '📌', TRUE_NL() ? 'Door jou genoteerd op dit apparaat' : 'Apuntado por ti en este dispositivo', items.length, '<div class="lg2">' + items.map((i) => '<div class="li2"><span>' + esc(name(i)) + '</span><span class="btn"' + act(done, i.id, 'Hecho') + '>✔</span>' + (del ? '<span class="btn r"' + act(del, i.id, 'Borrar') + '>✕</span>' : '') + '</div>').join('') + '</div>');
}
const TRUE_VIEWS = {
  dia: () => trueCard('🗓', 'Tu agenda', 'Je agenda', 'Conecta Google y el iPhone una vez.', 'Verbind Google en de iPhone één keer.', trueOpen('data-janus-agenda', 'Ver y añadir recordatorios', 'Herinneringen bekijken en toevoegen') + trueLinks()) +
    trueLocal(ST.localEv.filter((x) => !ST.done[x.id]), (x) => x.h + ' · ' + x.t, 'evDone', 'evDel'),
  familia: () => trueCard('🌟', 'Familia', 'Gezin', 'Calendario familiar sin conectar.', 'Gezinsagenda nog niet verbonden.', trueGo('planes', 'Planes', 'Uitjes') + '<a class="btn" href="/kendra">' + (TRUE_NL() ? 'App van Kendra' : 'App de Kendra') + '</a>' + trueOpen('data-janus-agenda', 'Recordatorios', 'Herinneringen') + trueLinks()),
  prioridades: () => trueLocal(ST.newFollow.filter((f) => !(ST.follow[f.id] || {}).done), (f) => f.x, 'fdone'),
  ingresos: () => trueCard('💶', 'Ingresos', 'Inkomsten', 'Sin cobros conectados.', 'Nog geen betaaldienst verbonden.', trueGo('cuentas', 'Anotar una venta', 'Verkoop noteren')),
  clientes: () => trueCard('🤝', 'Clientes', 'Klanten', 'Sin lista verificada.', 'Geen geverifieerde lijst.', trueGo('trabajo/janus', 'Proyectos', 'Projecten') + trueLinks()),
  chatbots: () => trueCard('🤖', 'Tus chatbots', 'Je chatbots', 'Sin datos de los chatbots.', 'Nog geen gegevens van de chatbots.', trueGo('solicitudes', 'Solicitudes', 'Aanvragen') + trueOpen('data-janus-ecosystem="products"', 'Mi ecosistema', 'Mijn ecosysteem') + trueLinks()),
  alcance: () => trueCard('👁', 'Alcance', 'Bereik', 'Sin datos de Facebook ni Instagram.', 'Nog geen gegevens van Facebook en Instagram.', trueGo('redes', 'Tus redes', 'Je kanalen')),
  contenido: () => trueCard('🎬', 'Contenido', 'Inhoud', 'Sin datos de tus Reels.', 'Nog geen gegevens van je Reels.', trueGo('redes', 'Redes', 'Sociale media')),
  clima: () => trueCard('☀', 'Clima', 'Weer', WX.status === 'loading' ? 'Leyendo el tiempo…' : 'Sin Internet.', WX.status === 'loading' ? 'Weer ophalen…' : 'Geen internet.', '<span class="btn"' + act('wxReload') + '>' + (TRUE_NL() ? 'Opnieuw proberen' : 'Reintentar') + '</span><span class="btn"' + act('geoMe') + '>' + (TRUE_NL() ? 'Mijn locatie gebruiken' : 'Usar mi ubicación') + '</span>' + (UI.geoMsg ? '<p role="status">' + esc(UI.geoMsg) + '</p>' : '')),
};
/** Cuerpo real de la pestaña, o null si la pestaña ya es real tal como está. */
function trueBody(id, M) {
  if (!coreServed() || !Object.prototype.hasOwnProperty.call(TRUE_VIEWS, id)) return null;
  if (id === 'clima' && M.src === 'vivo') return null;
  if (id === 'prioridades' && mailLive()) return null;
  return TRUE_VIEWS[id]();
}
