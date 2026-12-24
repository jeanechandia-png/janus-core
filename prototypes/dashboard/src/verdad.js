'use strict';
/* ===== Solo lo verdadero =====
 * Con JANUS encendido ninguna pestaña enseña cifras, clientes, citas ni mensajes inventados (Norma 11): o sale el dato
 * real, o se dice qué falta y se da el botón para resolverlo. Los ejemplos quedan solo para la vista previa sin núcleo. */
const coreServed = () => !!document.querySelector('meta[name="janus-runtime"][content="core"]');
const TRUE_NL = () => { try { return localStorage.getItem('janus.language.founder') === 'nl'; } catch (_) { return false; } };
const trueGo = (route, es, nl) => '<button type="button" class="btn" data-go="' + route + '">' + esc(TRUE_NL() ? nl : es) + '</button>';
const trueOpen = (attr, es, nl) => '<button type="button" class="btn" ' + attr + '>' + esc(TRUE_NL() ? nl : es) + '</button>';
const trueLinks = () => trueOpen('data-janus-ecosystem="connections"', 'Abrir Conexiones', 'Verbindingen openen');
const trueCard = (e, es, nl, textEs, textNl, buttons) => panel('', e, TRUE_NL() ? nl : es, '', '<p class="vt-t">' + esc(TRUE_NL() ? textNl : textEs) + '</p><div class="btns">' + buttons + '</div>');
/** Lo que el dueño apuntó en este aparato no se esconde nunca. */
function trueLocal(items, name, done, del) {
  if (!items.length) return '';
  return panel('', '📌', TRUE_NL() ? 'Door jou genoteerd op dit apparaat' : 'Apuntado por ti en este dispositivo', items.length, '<div class="lg2">' + items.map((i) => '<div class="li2"><span>' + esc(name(i)) + '</span><span class="btn"' + act(done, i.id, 'Hecho') + '>✔</span>' + (del ? '<span class="btn r"' + act(del, i.id, 'Borrar') + '>✕</span>' : '') + '</div>').join('') + '</div>');
}
const TRUE_VIEWS = {
  dia: () => trueCard('🗓', 'Tu agenda', 'Je agenda', 'Aquí salen tus citas y recordatorios. Para ver también las de Google y el iPhone, conéctalos una vez.', 'Hier staan je afspraken en herinneringen. Verbind Google en de iPhone één keer om ook die te zien.', trueOpen('data-janus-agenda', 'Ver y añadir recordatorios', 'Herinneringen bekijken en toevoegen') + trueLinks()) +
    trueLocal(ST.localEv.filter((x) => !ST.done[x.id]), (x) => x.h + ' · ' + x.t, 'evDone', 'evDel'),
  familia: () => trueCard('🌟', 'Familia', 'Gezin', 'Todavía no hay un calendario familiar conectado. Los planes y la app de Kendra ya funcionan.', 'Er is nog geen gezinsagenda verbonden. De uitjes en de app van Kendra werken al.', trueGo('planes', 'Planes', 'Uitjes') + '<a class="btn" href="/kendra">' + (TRUE_NL() ? 'App van Kendra' : 'App de Kendra') + '</a>' + trueOpen('data-janus-agenda', 'Recordatorios', 'Herinneringen') + trueLinks()),
  prioridades: () => trueLocal(ST.newFollow.filter((f) => !(ST.follow[f.id] || {}).done), (f) => f.x, 'fdone'),
  ingresos: () => trueCard('💶', 'Cómo se llena', 'Zo wordt dit gevuld', 'Los ingresos salen de los asientos con justificante de Contabilidad. Todavía no hay un servicio de cobros conectado.', 'De inkomsten komen uit geboekte posten met bewijs. Er is nog geen betaaldienst verbonden.', trueGo('cuentas', 'Anotar una venta', 'Verkoop noteren')),
  clientes: () => trueCard('🤝', 'Clientes por proyecto', 'Klanten per project', 'No hay una lista de clientes verificada. Las solicitudes de cada producto salen cuando conectas su clave.', 'Er is geen geverifieerde klantenlijst. Aanvragen per product verschijnen zodra je de sleutel verbindt.', trueGo('trabajo/janus', 'Proyectos', 'Projecten') + trueLinks()),
  chatbots: () => trueCard('🤖', 'Tus chatbots', 'Je chatbots', 'Las conversaciones y la satisfacción de los chatbots no llegan todavía a JANUS, así que no se enseña ninguna cifra. Las solicitudes de IBA y ChatBox sí se pueden leer al conectar su clave.', 'Gesprekken en tevredenheid van de chatbots komen nog niet binnen bij JANUS, dus er staat geen cijfer. Aanvragen van IBA en ChatBox zijn wel te lezen zodra je de sleutel verbindt.', trueGo('solicitudes', 'Solicitudes', 'Aanvragen') + trueOpen('data-janus-ecosystem="products"', 'Mi ecosistema', 'Mijn ecosysteem') + trueLinks()),
  alcance: () => trueCard('👁', 'Alcance', 'Bereik', 'JANUS todavía no lee las estadísticas de Facebook ni de Instagram. No se enseñan cifras hasta que sean reales.', 'JANUS leest de statistieken van Facebook en Instagram nog niet. Er staan geen cijfers tot ze echt zijn.', trueGo('redes', 'Tus redes', 'Je kanalen')),
  contenido: () => trueCard('🎬', 'Contenido', 'Inhoud', 'JANUS todavía no lee tus Reels ni sus resultados. Desde Redes puedes abrir cada cuenta y preparar publicaciones.', 'JANUS leest je Reels en resultaten nog niet. Via Sociale media open je elk account en bereid je berichten voor.', trueGo('redes', 'Redes', 'Sociale media')),
  clima: () => trueCard('☀', 'Clima', 'Weer', WX.status === 'loading' ? 'Leyendo el tiempo…' : 'Ahora no llega el tiempo. Se pone al día solo en cuanto vuelva internet.', WX.status === 'loading' ? 'Weer ophalen…' : 'Het weer komt nu niet binnen. Het werkt zichzelf bij zodra er internet is.', '<span class="btn"' + act('wxReload') + '>' + (TRUE_NL() ? 'Opnieuw proberen' : 'Reintentar') + '</span><span class="btn"' + act('geoMe') + '>' + (TRUE_NL() ? 'Mijn locatie gebruiken' : 'Usar mi ubicación') + '</span>' + (UI.geoMsg ? '<p role="status">' + esc(UI.geoMsg) + '</p>' : '')),
};
/** Cuerpo real de la pestaña, o null si la pestaña ya es real tal como está. */
function trueBody(id, M) {
  if (!coreServed() || !Object.prototype.hasOwnProperty.call(TRUE_VIEWS, id)) return null;
  if (id === 'clima' && M.src === 'vivo') return null;
  if (id === 'prioridades' && mailLive()) return null;
  return TRUE_VIEWS[id]();
}
