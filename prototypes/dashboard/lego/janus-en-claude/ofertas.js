'use strict';
/* ---- Ofertas: su lista, buscada en Internet ---- */
const EC_LOOK = 15;
const ecOffers = () => ecKeep.get('offers', { items: [], sizes: [], day: '', used: 0 });
const ecLinks = (i) => { const q = encodeURIComponent(i.name); return (i.kind === 'grocery' ? [{ label: 'Albert Heijn', url: 'https://www.ah.nl/zoeken?query=' + q }] : []).concat({ label: 'Google Shopping', url: 'https://www.google.com/search?udm=28&hl=nl&gl=nl&q=' + q }); };
const ecOffersView = () => { const o = ecOffers(), used = o.day === ecDay() ? o.used : 0; return { items: o.items.map((i) => ({ ...i, offers: (i.offers || []).filter((x) => !x.until || x.until >= ecDay()), links: ecLinks(i) })), mail: (EC.promo.data || []).filter((m) => /%|korting|sale|aanbieding|oferta|deal|actie|descuento|gratis/i.test(m.subject + ' ' + m.snippet)).slice(0, 12).map((m) => ({ id: m.id, from: m.from.name, subject: m.subject, at: m.at })), sizes: o.sizes, ready: true, left: Math.max(0, EC_LOOK - used) }; };
async function ecSearchOffer(id) {
  const o = ecOffers(), i = o.items.find((x) => x.id === id); if (!i) throw new Error('No está en tu lista.'); if (o.day !== ecDay()) { o.day = ecDay(); o.used = 0; } if (o.used >= EC_LOOK) throw new Error('Por hoy ya no quedan búsquedas.');
  const size = o.sizes.find((s) => i.name.toLowerCase().includes(s.brand.toLowerCase()));
  const r = await ecWeb('Busca ofertas vigentes hoy (' + ecDay() + ') en tiendas de los Países Bajos para: «' + i.name + '»' + (size ? ', talla ' + size.size : '') + (i.kind === 'grocery' ? ' (supermercados)' : '') + '. Solo ofertas que aparezcan en las fuentes, con precio en euros y enlace a la tienda. No inventes precios ni enlaces; si no hay, devuelve [].\nDevuelve solo JSON: [{"titulo":"…","tienda":"…","precio":n,"antes":n|null,"hasta":"AAAA-MM-DD"|null,"url":"https://…"}]');
  const minor = (v) => (typeof v === 'number' && v > 0 && v < 100000 ? Math.round(v * 100) : null), list = ecJson(r.text);
  i.offers = (Array.isArray(list) ? list : []).map((x) => ({ title: String(x.titulo || '').slice(0, 120), store: String(x.tienda || '').slice(0, 40), priceMinor: minor(x.precio), regularMinor: minor(x.antes), until: /^\d{4}-\d\d-\d\d$/.test(x.hasta) ? x.hasta : null, url: ecHttps(x.url) })).filter((x) => x.title && x.store && x.priceMinor && x.url).slice(0, 6).map((x) => (x.regularMinor > x.priceMinor ? x : { ...x, regularMinor: null }));
  i.at = new Date().toISOString(); o.used++; ecKeep.set('offers', o);
}
function ecAddOffer(name, kind) { const o = ecOffers(), n = String(name || '').trim().slice(0, 80); if (!n) throw new Error('Escribe qué quieres comprar.'); let i = o.items.find((x) => x.name.toLowerCase() === n.toLowerCase()); if (!i) { i = { id: 'o' + Date.now().toString(36), name: n, kind: kind === 'grocery' ? 'grocery' : 'brand', at: null, offers: [] }; o.items.unshift(i); ecKeep.set('offers', o); } return i.id; }
