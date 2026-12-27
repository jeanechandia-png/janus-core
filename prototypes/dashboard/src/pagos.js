'use strict';
/* ===== Pagos y consumos: qué se paga, cuándo, cuánto y cuánto llevas gastado =====
 * Datos reales de GET /api/payments (sesión del Founder). Sin fecha no se inventa ninguna: se pide. */
const PAGOS = privateSection('/api/payments');
const pagWhen = (p) => (p.daysLeft == null ? rt('sin fecha') : p.daysLeft < 0 ? rt('atrasado') : p.daysLeft === 0 ? rt('hoy') : p.daysLeft === 1 ? rt('mañana') : rt('en ') + p.daysLeft + rt(' días'));
const pagMoney = (minor, currency) => { try { return new Intl.NumberFormat(ft('Hoy') === 'Vandaag' ? 'nl-NL' : 'es-ES', { style: 'currency', currency }).format(minor / 100); } catch (e) { return (minor / 100).toFixed(2) + ' ' + currency; } };
const pagAmount = (p) => (p.sharedWith ? rt('incluido en ') + p.sharedWith : p.amountMinor == null ? rt('importe sin apuntar') : pagMoney(p.amountMinor, p.currency));
const pagRow = (p) => '<div class="rp-row go' + (p.active ? '' : ' off') + (PAGOS.form && PAGOS.form.id === p.id ? ' on' : '') + '"' + act('pagEdit', p.id) + ' aria-label="' + esc(rt('Editar pago') + ': ' + p.name) + '"><span class="bb s">🧾</span><div class="rp-tx"><b>' + esc(p.name) + '</b><small>' + esc([p.next ? rpDay(p.next) : '', p.active ? pagAmount(p) : rt('ya no lo pago')].filter(Boolean).join(' · ')) + '</small></div>' + (p.active ? pill(esc(pagWhen(p)), p.state === 'late' || p.state === 'today' ? 'r' : p.state === 'ok' ? 'g' : p.state === 'soon' ? 'a' : '') : '') + '</div>';
function pagUse(p) {
  const u = p.usage, part = u && u.limit ? clamp(Math.round(u.used / u.limit * 100), 0, 100) : u && u.unit === '%' ? clamp(Math.round(u.used), 0, 100) : null, count = (n) => Number(n).toLocaleString('es-ES');
  return '<div class="rp-use"><div class="rdf1"><b>' + esc(p.name) + '</b>' + (u ? '<span class="mono">' + esc(count(u.used) + (u.limit ? ' / ' + count(u.limit) : '') + ' ' + u.unit) + '</span>' : '') + '</div>' + (part == null ? '' : '<div class="rp-bar" role="img" aria-label="' + part + '%"><i style="width:' + part + '%"' + (part >= 85 ? ' class="hi"' : '') + '></i></div>') +
    (u ? '<small>' + esc(p.live ? rt('leído ahora') : rt('apuntado el ') + rpDay(u.at)) + '</small>' : '') + (p.usageUrl || p.manageUrl ? '<div class="rdb">' + rpLink(p.usageUrl || p.manageUrl, rt('Ver consumo'), p.name) + '</div>' : '') + '</div>';
}
function pagForm(D) {
  const F = PAGOS.form, p = D.items.find((x) => x.id === F.id);
  return panel('rp-form', '✍', p ? p.name : rt('Añadir pago'), '', '<div class="cuf rp-two">' + (p && p.known ? '' : rpInput('pagos', 'name', 'Nombre', F.name, 'type="text" maxlength="60"')) + rpInput('pagos', 'next', 'Próximo pago', F.next, 'type="date"') + rpInput('pagos', 'amount', 'Importe', F.amount, 'type="text" inputmode="decimal" maxlength="12" placeholder="0,00"') +
    rpSelect('pagos', 'currency', 'Moneda', F.currency, [['EUR', 'euros'], ['USD', 'dólares']]) + rpSelect('pagos', 'every', 'Se paga', F.every, [['month', 'cada mes'], ['year', 'cada año']]) + (p && p.live ? '' : rpInput('pagos', 'used', 'Consumo usado', F.used, 'type="text" inputmode="decimal" maxlength="12"') + rpInput('pagos', 'limit', 'De un total de', F.limit, 'type="text" inputmode="decimal" maxlength="12"')) +
    '</div><div class="cuf">' + rpCheck('pagos', 'auto', 'Se cobra solo', F.auto) + rpCheck('pagos', 'active', 'Lo sigo pagando', F.active) + '</div>' + rpSay(PAGOS) +
    '<div class="rdb"><span class="btn go2"' + act('pagSave') + '>' + esc(rt('Guardar')) + '</span>' + (p && p.next ? '<span class="btn"' + act('pagPaid', p.id) + '>✔ ' + esc(rt('Ya está pagado')) + '</span>' : '') + (p && p.manageUrl ? rpLink(p.manageUrl, rt('Página de pago'), p.name) : '') + '<span class="btn"' + act('pagCancel') + '>' + esc(rt('Cancelar')) + '</span></div>');
}
function vPagos(M, X, sub) {
  void PAGOS.load(false);
  const D = PAGOS.data; if (!D) return rpEmpty('pagos', sub, M, '🧾', rt('Pagos'), PAGOS, 'Los pagos son privados: entra con «Identificarme» para verlos.');
  const dated = D.items.filter((p) => p.active && p.next), undated = D.items.filter((p) => p.active && !p.next), old = D.items.filter((p) => !p.active);
  const long = undated.length > 4;
  const next = panel(long ? 'rp-wide' : '', '🧾', rt('Próximos pagos'), D.totals.map((t) => pagMoney(t.minor, t.currency)).join(' + ') + (D.totals.length ? ' ' + rt('por mes') : ''), '<div class="rp-list">' + dated.concat(long ? undated : [], old).map(pagRow).join('') + '</div>' + (long ? '<div class="rdt">' + esc(rt('Toca un pago para poner la fecha o el importe.')) + '</div>' : '') +
    '<div class="note mono">🔔 ' + esc(rt('Janus te avisa dos días antes y un día antes, a las 9:00.')) + '</div><div class="rdb"><span class="btn"' + act('pagNew') + '>＋ ' + esc(rt('Añadir')) + '</span><span class="btn"' + act('pagRefresh') + '>↻ ' + esc(rt('Actualizar')) + '</span></div>' + (PAGOS.form ? '' : rpSay(PAGOS)));
  const miss = undated.length && !long ? panel('', '🗓', rt('Falta la fecha'), String(undated.length), '<div class="rdt">' + esc(rt('Toca un pago para poner la fecha o el importe.')) + '</div>' + undated.map(pagRow).join('')) : '';
  const meters = D.items.filter((p) => p.active && (p.usage || p.usageUrl)), use = panel(long ? 'rp-wide' : '', '📊', rt('Consumo'), '', '<div class="rp-list">' + meters.map(pagUse).join('') + '</div>' + (meters.some((p) => !p.live) ? '<div class="note mono">' + esc(rt('Aquí el consumo no se puede leer solo: míralo en su página o apúntalo.')) + '</div>' : ''));
  return frame('pagos', sub, M, (PAGOS.form ? pagForm(D) : '') + next + miss + use);
}
VIEWS.pagos = vPagos;
/* Facturas no tiene botón propio: es un anexo de Prioridad (Jean, 27-12-2026). El resumen va allí; tocarlo abre todo. */
TABS.splice(TABS.findIndex((t) => t[0] === 'prioridades') + 1, 0, ['pagos', '🧾', 'Facturas', 'anexo']);
let facturasAnexo = () => {
  void PAGOS.load(false); const D = PAGOS.data, open = goAttr('pagos', ft('Facturas'));
  const list = D ? D.items.filter((p) => p.active && p.next).slice(0, 4) : [], rows = list.map((p) => '<div class="rp-row go"' + open + '><span class="bb s">🧾</span><div class="rp-tx"><b>' + esc(p.name) + '</b><small>' + esc(rpDay(p.next) + ' · ' + pagAmount(p)) + '</small></div>' + pill(esc(pagWhen(p)), p.state === 'late' || p.state === 'today' ? 'r' : p.state === 'soon' ? 'a' : 'g') + '</div>').join('');
  return panel('', '🧾', ft('Facturas'), D ? D.totals.map((t) => pagMoney(t.minor, t.currency)).join(' + ') : '', (rows || '<div class="rdt">' + esc(rt(D ? 'sin fecha' : 'Los pagos son privados: entra con «Identificarme» para verlos.')) + '</div>') + '<div class="rdb"><span class="btn go2"' + open + '>' + ecoAll() + '</span></div>');
};
/** Teléfono: las facturas son una fila de Prioridad que abre su pantalla. */
const facturasFila = () => panel('pt-fila', '🧾', ft('Facturas'), PAGOS.data ? PAGOS.data.totals.map((t) => pagMoney(t.minor, t.currency)).join(' + ') : '', '<div class="rdb"><span class="btn go2"' + goAttr('pagos', ft('Facturas')) + '>' + ecoAll() + '</span></div>');
const ecoAll = () => (ft('Hoy') === 'Vandaag' ? 'Alles bekijken' : 'Ver todo');
const PAGOS_ACTS = {
  pagRefresh: () => PAGOS.load('live'),
  pagNew: () => { PAGOS.err = PAGOS.msg = ''; PAGOS.form = { id: '', name: '', next: '', amount: '', currency: 'EUR', every: 'month', used: '', limit: '', auto: true, active: true }; },
  pagEdit: (id) => { const p = PAGOS.data && PAGOS.data.items.find((x) => x.id === id); if (!p) return; PAGOS.err = PAGOS.msg = ''; const u = p.live ? null : p.usage; PAGOS.form = { id, name: p.name, next: p.next || '', amount: p.amountMinor == null ? '' : (p.amountMinor / 100).toFixed(2).replace('.', ','), currency: p.currency, every: p.every, used: u ? u.used : '', limit: u && u.limit ? u.limit : '', auto: p.auto, active: p.active }; },
  pagCancel: () => { PAGOS.form = null; PAGOS.err = ''; },
  pagSave: async () => {
    const F = PAGOS.form, p = PAGOS.data.items.find((x) => x.id === F.id), send = { name: F.name, next: F.next, currency: F.currency, every: F.every, auto: !!F.auto, active: !!F.active };
    if (F.id) send.id = F.id; if (String(F.amount).trim()) send.amount = String(F.amount).trim();
    if (!(p && p.live) && (String(F.used) !== '' || (p && p.usage))) { send.used = String(F.used); if (String(F.limit) !== '') send.limit = String(F.limit); if (p && p.usage) send.unit = p.usage.unit; }
    if (await PAGOS.send('', send)) { PAGOS.form = null; PAGOS.msg = rt('Guardado.'); rerender(); }
  },
  pagPaid: async (id) => { if (await PAGOS.send('/paid', { id })) { PAGOS.form = null; PAGOS.msg = rt('Guardado.'); rerender(); } },
};
