'use strict';
/* ===== Ofertas de verdad (GET /api/offers) · con JANUS encendido sustituyen a los ejemplos =====
 * Tu lista, lo encontrado con su tienda, precio, enlace y fecha, y las ofertas que ya tienes en el correo.
 * Sin internet se ve lo último guardado. Buscar solo se hace cuando se pide. */
Object.assign(RP_NL, {
  'Ofertas': 'Aanbiedingen', 'Las ofertas son privadas: entra con «Identificarme» para verlas.': 'Je aanbiedingen zijn privé: log in om ze te zien.', 'Mi lista': 'Mijn lijst', 'Producto o marca': 'Product of merk', 'Supermercado': 'Supermarkt', 'Marca u otra tienda': 'Merk of andere winkel', 'Tipo': 'Soort',
  'Buscar ofertas': 'Aanbiedingen zoeken', 'Buscando… puede tardar un minuto.': 'Zoeken… dit kan een minuut duren.', 'antes ': 'was ', 'hasta el ': 't/m ', 'visto el ': 'gezien op ', 'Confirma el precio en la tienda.': 'Controleer de prijs in de winkel.', 'Sin ofertas comprobables la última vez.': 'De vorige keer geen controleerbare aanbiedingen.',
  'Mis tallas': 'Mijn maten', 'Talla': 'Maat', 'Marca': 'Merk', 'Guardar talla': 'Maat opslaan', 'Escribe tu número una vez por marca y Janus lo usará al buscar.': 'Vul je maat één keer per merk in en Janus gebruikt die bij het zoeken.', 'Lo que vigilo': 'Wat ik volg', 'En tu correo': 'In je mail', 'Cuando una tienda te escriba con una oferta, saldrá aquí.': 'Zodra een winkel je een aanbieding mailt, zie je die hier.', 'Escribe qué quieres comprar y te enseño dónde está rebajado.': 'Schrijf wat je wilt kopen en ik laat zien waar het in de aanbieding is.',
  'Para que Janus busque y compare solo, conecta «Conversación libre». Las tiendas ya se abren con tu búsqueda hecha.': 'Verbind “Vrij gesprek” om Janus zelf te laten zoeken en vergelijken. De winkels openen al met je zoekopdracht.', 'Conectar': 'Verbinden', 'búsquedas hoy': 'zoekopdrachten vandaag',
});
const OFERTAS = privateSection('/api/offers');
Object.assign(OFERTAS, { form: null, add: { name: '', kind: 'brand' }, wear: { brand: '', size: '' }, looking: '' });
RP_FORMS.ofertas = () => OFERTAS.add; RP_FORMS.tallas = () => OFERTAS.wear;
const ofCount = () => (OF_CORE ? (OFERTAS.data ? OFERTAS.data.items.reduce((n, i) => n + i.offers.length, 0) + OFERTAS.data.mail.length : 0) : OF.digest.alerts.length);
const ofFound = (o) => '<div class="rp-row"><div class="rp-tx"><b>' + esc(o.title) + '</b><small>' + esc([o.store, o.until ? rt('hasta el ') + rpDay(o.until) : ''].filter(Boolean).join(' · ')) + '</small></div><b class="mono of-pr">' + esc(pagMoney(o.priceMinor, 'EUR')) + (o.regularMinor ? '<small>' + esc(rt('antes ') + pagMoney(o.regularMinor, 'EUR')) + '</small>' : '') + '</b><div class="rp-act">' + rpLink(o.url, rt('Abrir'), o.title) + '</div></div>';
function ofItem(D, i) {
  const looking = OFERTAS.looking === i.id;
  return '<div class="of-one"><div class="of-h"><b>' + esc((i.kind === 'grocery' ? '🛒 ' : '🏷 ') + i.name) + '</b><small>' + esc(i.at ? rt('visto el ') + rpDay(i.at.slice(0, 10)) : '') + '</small></div>' + (i.offers.map(ofFound).join('') || (i.at ? '<div class="rdt">' + esc(rt('Sin ofertas comprobables la última vez.')) + '</div>' : '')) + (looking ? '<div class="note mono" role="status">' + esc(rt('Buscando… puede tardar un minuto.')) + '</div>' : '') +
    '<div class="rdb">' + (D.ready && !looking ? '<span class="btn go2"' + act('ofLook', i.id) + ' aria-label="' + esc(rt('Buscar ofertas') + ': ' + i.name) + '">🔎 ' + esc(rt('Buscar ofertas')) + '</span>' : '') + i.links.map((l) => rpLink(l.url, l.label, i.name)).join('') + '<span class="btn"' + act('ofGone', i.id) + ' aria-label="' + esc(rt('Quitar') + ': ' + i.name) + '">' + esc(rt('Quitar')) + '</span></div></div>';
}
function vOfertasVivo(M, X, sub) {
  void OFERTAS.load(false);
  const D = OFERTAS.data; if (!D) return rpEmpty('ofertas', sub, M, '🏷', rt('Ofertas'), OFERTAS, 'Las ofertas son privadas: entra con «Identificarme» para verlas.');
  const add = panel('rp-form', '🔎', rt('Mi lista'), D.ready ? D.left + ' ' + rt('búsquedas hoy') : '', (D.items.length ? '' : '<div class="rdt">' + esc(rt('Escribe qué quieres comprar y te enseño dónde está rebajado.')) + '</div>') +
    '<div class="cuf rp-two">' + rpInput('ofertas', 'name', 'Producto o marca', OFERTAS.add.name, 'type="text" maxlength="80"') + rpSelect('ofertas', 'kind', 'Tipo', OFERTAS.add.kind, [['brand', 'Marca u otra tienda'], ['grocery', 'Supermercado']]) + '</div><div class="rdb"><span class="btn go2"' + act('ofAdd') + '>＋ ' + esc(rt('Añadir')) + '</span></div>' + rpSay(OFERTAS) +
    (D.ready ? '<div class="note mono">' + esc(rt('Confirma el precio en la tienda.')) + '</div>' : '<div class="note mono">' + esc(rt('Para que Janus busque y compare solo, conecta «Conversación libre». Las tiendas ya se abren con tu búsqueda hecha.')) + '</div><div class="rdb"><button type="button" class="btn" data-janus-ecosystem="model">🔌 ' + esc(rt('Conectar')) + '</button></div>'));
  const mail = panel('', '✉', rt('En tu correo'), String(D.mail.length), D.mail.map((m) => '<div class="rp-row"><div class="rp-tx go"' + act('ofMail', m.id) + ' aria-label="' + esc(rt('Abrir') + ': ' + m.subject) + '"><b>' + esc(m.from) + '</b><span>' + esc(m.subject) + '</span><small>' + esc(mailWhen(m.at)) + '</small></div></div>').join('') || '<div class="rdt">' + esc(rt('Cuando una tienda te escriba con una oferta, saldrá aquí.')) + '</div>');
  const wear = panel('', '👟', rt('Mis tallas'), '', '<div class="rp-act">' + (D.sizes.map((w) => '<span class="btn"' + act('ofUnwear', w.brand) + ' aria-label="' + esc(rt('Quitar') + ': ' + w.brand) + '">' + esc(w.brand + ' · ' + w.size) + ' ✕</span>').join('') || '<span class="rdt">' + esc(rt('Escribe tu número una vez por marca y Janus lo usará al buscar.')) + '</span>') + '</div><div class="cuf rp-two">' + rpInput('tallas', 'brand', 'Marca', OFERTAS.wear.brand, 'type="text" maxlength="30"') + rpInput('tallas', 'size', 'Talla', OFERTAS.wear.size, 'type="text" maxlength="12" placeholder="41 o 40,5"') + '</div><div class="rdb"><span class="btn"' + act('ofWear') + '>＋ ' + esc(rt('Guardar talla')) + '</span></div>');
  return frame('ofertas', sub, M, add + (D.items.length ? panel('rp-wide of-list', '🏷', rt('Lo que vigilo'), String(D.items.length), '<div class="of-grid">' + D.items.map((i) => ofItem(D, i)).join('') + '</div>') : '') + '<div class="col3">' + wear + mail + '</div><div class="col3">' + ofTravel() + '</div>');
}
if (OF_CORE) VIEWS.ofertas = vOfertasVivo;
document.addEventListener('janus:connected', (ev) => { if (ev.detail === 'model' || ev.detail === 'mail') void OFERTAS.load(true); });
/** El Core vigila el viento con el dashboard cerrado: sus límites son los mismos en todos los aparatos. */
function tentSync(j) { if (!j || !j.ok) return; WX.tent = { devices: j.devices, iphone: j.iphone }; if (ST.settings.tentWarn !== j.warn || ST.settings.tentBad !== j.danger) { ST.settings.tentWarn = j.warn; ST.settings.tentBad = j.danger; saveState(); } rerender(); }
let tentTimer;
document.addEventListener('change', (ev) => {
  const k = ev.target.getAttribute && ev.target.getAttribute('data-set'), s = ST.settings; if (k !== 'tentWarn' && k !== 'tentBad') return;
  s[k] = +ev.target.value; if (s.tentBad < s.tentWarn) s[k === 'tentWarn' ? 'tentBad' : 'tentWarn'] = s[k]; saveState(); clearTimeout(tentTimer);
  tentTimer = setTimeout(() => { if (cuentasCore()) void fetch('/api/weather/wind', { method: 'POST', headers: cuentasHeaders(), body: JSON.stringify({ warn: s.tentWarn, danger: s.tentBad }), cache: 'no-store' }).then((r) => r.json()).then(tentSync).catch(() => {}); else rerender(); }, 400);
}, true);
/* El lugar elegido en Clima es el que Janus usa al contestar «¿qué tiempo hace?». */
document.addEventListener('janus:weather-place', (ev) => { if (cuentasCore()) void fetch('/api/weather/place', { method: 'POST', headers: cuentasHeaders(), body: JSON.stringify(ev.detail), cache: 'no-store' }).then((r) => r.json()).then(tentSync).catch(() => {}); });
const OFERTAS_ACTS = {
  ofAdd: async () => { if (await OFERTAS.send('/add', OFERTAS.add)) { OFERTAS.add.name = ''; rerender(); } },
  ofWear: async () => { if (await OFERTAS.send('/size', OFERTAS.wear)) { OFERTAS.wear.brand = OFERTAS.wear.size = ''; rerender(); } },
  ofUnwear: (brand) => OFERTAS.send('/size', { brand, size: '' }),
  ofGone: (id) => OFERTAS.send('/remove', { id }),
  ofLook: async (id) => { if (OFERTAS.looking) return; OFERTAS.looking = id; rerender(); await OFERTAS.send('/search', { id }); OFERTAS.looking = ''; rerender(); },
  ofMail: (id) => { location.hash = '#correo'; return CORREO_ACTS.mailOpen(id); },
};
