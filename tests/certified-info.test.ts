import assert from 'node:assert/strict';
import test from 'node:test';
import { InfoRuntime } from '../apps/runtime/info-runtime.js';
import { parseHeadlines, parseInfoIntent } from '../packages/modules/certified-info/src/index.js';

const ECB = `<?xml version="1.0"?><gesmes:Envelope><Cube><Cube time='2026-12-18'><Cube currency='USD' rate='1.0704'/><Cube currency='JPY' rate='170.5'/><Cube currency='GBP' rate='0.8500'/><Cube currency='CHF' rate='0.95'/><Cube currency='MXN' rate='20.0'/></Cube></Cube></gesmes:Envelope>`;
const RSS = `<rss><channel><title>Canal</title><item><title><![CDATA[Uno & dos: primera noticia.]]></title></item><item><title>&quot;Segunda&quot; noticia &#225;gil</title></item><item><title>corto</title></item></channel></rss>`;

test('entiende noticias y cambio de moneda, y deja pasar lo demás', () => {
  const cases: Record<string, string> = {
    'noticias de hoy': 'news:es', 'Janus, dime las noticias': 'news:es', '¿qué noticias hay hoy?': 'news:es', '¿qué está pasando en el mundo?': 'news:es', 'noticias de Holanda': 'news:nl', 'noticias de hoy en los Países Bajos': 'news:nl',
    '¿cuánto vale el dólar?': 'USD>EUR:1', '¿a cómo está el dólar hoy?': 'USD>EUR:1', 'cuánto vale el euro': 'EUR>USD:1', '50 dólares en euros': 'USD>EUR:50', '¿cuánto son 1.200 euros en pesos colombianos?': 'EUR>COP:1200', 'convierte 20,5 libras a euros': 'GBP>EUR:20.5',
    'noticias de fútbol': '', '¿cuánto vale la web de APG?': '', '¿cuánto vale un iPhone?': '', 'cambia la portada a azul': '', 'recuérdame ver las noticias a las 8': '', '20 grados en el salón': '',
  };
  for (const [said, want] of Object.entries(cases)) { const got = parseInfoIntent(said); assert.equal(!got ? '' : got.type === 'news' ? `news:${got.place}` : `${got.from}>${got.to}:${got.amount}`, want, said); }
});

test('cada dato lleva su fuente y su fecha; sin fuente no hay cifra', async () => {
  let calls = 0; const net = (async (url: string) => { calls += 1; return new Response(String(url).includes('ecb') ? ECB : String(url).includes('bbci') ? 'caída' : RSS); }) as unknown as typeof fetch;
  const info = new InfoRuntime(net), ask = (text: string) => info.answer(info.intent(text)!);
  assert.equal(await ask('¿cuánto vale el dólar?'), 'Un dólar vale 0,9342 euros. Es el cambio oficial del Banco Central Europeo del 18 de diciembre; tu banco puede cobrar otro.');
  assert.match(await ask('50 libras en dólares'), /^50 libras esterlinas son 62,96 dólares/);
  assert.match(await ask('cuánto son 100 euros en pesos colombianos'), /no publica el cambio del peso colombiano/); assert.equal(calls, 1);
  assert.equal(await ask('noticias'), 'Titulares de DW: Uno & dos: primera noticia. "Segunda" noticia ágil.'); await ask('noticias'); assert.equal(calls, 3);
  const down = new InfoRuntime((async () => { throw new Error('sin red'); }) as unknown as typeof fetch);
  assert.match(await down.answer({ type: 'rate', from: 'USD', to: 'EUR', amount: 1 }), /no te doy una cifra/); assert.match(await down.answer({ type: 'news', place: 'es' }), /no responden ahora/);
  assert.deepEqual(parseHeadlines('<html>'), []);
});
