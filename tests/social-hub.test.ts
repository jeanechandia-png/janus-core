import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPost, chronological, mergeAccount, parseSocialIntent, readSocialUrl, type SocialAccount } from '../packages/modules/social-hub/src/index.js';
import { SocialRuntime, type SocialRuntimeOptions } from '../apps/runtime/social-runtime.js';
import type { AuthorityPrincipal } from '../packages/core/src/authority.js';

const TODAY = '2026-12-23', FOUNDER = { id: 'founder' } as unknown as AuthorityPrincipal;

test('reconoce la red por el enlace, quita el rastreo y rechaza lo que no es una web', () => {
  assert.deepEqual(readSocialUrl('https://www.instagram.com/una.marca/?igsh=abc&utm_source=x'), { platform: 'instagram', url: 'https://www.instagram.com/una.marca/', handle: 'una.marca' });
  assert.deepEqual(readSocialUrl('threads.com/@una_marca'), { platform: 'threads', url: 'https://threads.com/@una_marca', handle: 'una_marca' });
  assert.equal(readSocialUrl('https://www.facebook.com/share/AbC123/?mibextid=1').handle, undefined);
  for (const bad of ['http://instagram.com/a', 'javascript:alert(1)', 'https://a:b@instagram.com/x', 'hola']) assert.throws(() => readSocialUrl(bad), Error, bad);
  assert.equal(readSocialUrl('https://instagram.com.malo.example/x').platform, 'other', 'un dominio parecido no se hace pasar por la red');
});

test('orden cronológico: lo más nuevo primero y lo cerrado aparte', () => {
  const make = (id: string, extra: Partial<SocialAccount>): SocialAccount => ({ id, platform: 'instagram', name: id, url: `https://www.instagram.com/${id}/`, brand: '', state: 'current', ...extra });
  const out = chronological([make('vieja', { opened: '2024-01-01' }), make('nueva', { opened: '2026-10-01' }), make('cerrada', { state: 'closed', closed: '2026-09-01' }), make('sin-fecha', { state: 'unconfirmed' })]);
  assert.deepEqual(out.open.map((item) => item.id), ['nueva', 'vieja', 'sin-fecha']); assert.deepEqual(out.closed.map((item) => item.id), ['cerrada']);
});

test('marcar cerrada conserva el resto y las fechas imposibles se rechazan', () => {
  const base = mergeAccount(undefined, { url: 'https://www.instagram.com/una_marca/', brand: 'Marca', opened: '2025-02-01' }, 'mia-1', TODAY);
  assert.equal(base.name, '@una_marca');
  const closed = mergeAccount(base, { state: 'closed', closed: '2026-09-10' }, 'mia-1', TODAY);
  assert.deepEqual([closed.state, closed.closed, closed.opened, closed.url], ['closed', '2026-09-10', '2025-02-01', base.url]);
  assert.equal(mergeAccount(closed, { state: 'current' }, 'mia-1', TODAY).closed, undefined, 'al reabrirla se quita el cierre');
  assert.throws(() => mergeAccount(base, { state: 'closed', closed: '2024-01-01' }, 'mia-1', TODAY)); assert.throws(() => mergeAccount(base, { opened: '2027-01-01' }, 'mia-1', TODAY));
});

test('voz: publicar solo prepara; preguntar da el estado', () => {
  assert.deepEqual(parseSocialIntent('Publica en Threads: Hoy abrimos'), { type: 'draft', platform: 'threads', text: 'Hoy abrimos' });
  assert.equal(parseSocialIntent('¿Cómo van mis redes?')?.type, 'status');
  for (const other of ['publica la web', 'hola', 'abre Instagram', '¿qué tiempo hace?']) assert.equal(parseSocialIntent(other), null, other);
});

function rig(extra: Partial<SocialRuntimeOptions> = {}) {
  let book: string | null = null; const tokens = new Map<string, string>(), calls: Array<{ url: string; method: string; auth: string | null; body: string }> = [], allowed: string[] = [];
  const reply = (url: URL, method: string): unknown => {
    const path = url.pathname;
    if (path.endsWith('/me/accounts')) return { data: [{ id: '11', name: 'Una Marca', access_token: 'page-key', instagram_business_account: { id: '22', username: 'una_marca' } }] };
    if (path.endsWith('/11/posts')) return { data: [{ message: 'Hola', created_time: '2026-12-20T10:00:00+0000', permalink_url: 'https://www.facebook.com/11/posts/1', reactions: { summary: { total_count: 4 } }, comments: { summary: { total_count: 2 } } }] };
    if (path.endsWith('/11/feed') && method === 'POST') return { id: '11_99' };
    if (path.endsWith('/22/media') && method === 'GET') return { data: [] };
    if (path.endsWith('/11')) return { name: 'Una Marca', link: 'https://www.facebook.com/unamarca', followers_count: 120, instagram_business_account: { id: '22', username: 'una_marca', followers_count: 340 } };
    return { permalink_url: 'https://www.facebook.com/11/posts/99' };
  };
  const social = new SocialRuntime({
    load: () => book, save: (value) => { book = value; }, today: () => TODAY,
    library: () => [{ id: 'ig-marca', label: 'Instagram — Una Marca', url: 'https://www.instagram.com/una_marca/', tags: ['added:2026-10-01'] }, { id: 'fb-x', label: 'Facebook reference 1', url: 'https://www.facebook.com/share/zz/', tags: [] }],
    token: async (service) => tokens.get(service), storeToken: async (service, token) => { tokens.set(service, token); },
    exchangeThreads: async () => { throw new Error('no'); }, authorize: (operation) => { allowed.push(operation); return 'ok'; }, sleep: async () => {},
    fetchImpl: (async (input: URL | string, init?: RequestInit) => {
      const url = new URL(String(input)), method = init?.method ?? 'GET'; calls.push({ url: String(url), method, auth: new Headers(init?.headers).get('authorization'), body: String(init?.body ?? '') });
      return new Response(JSON.stringify(reply(url, method)), { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch, ...extra,
  });
  return { social, calls, tokens, allowed, book: () => book };
}
const ON = { meta: true, threads: false };

test('sin conectar: las cuentas de la biblioteca salen «por confirmar» y se pueden cerrar sin borrarlas', () => {
  const { social } = rig(), first = social.view({ meta: false, threads: false });
  assert.deepEqual(first.open.map((item) => [item.id, item.state]), [['ig-marca', 'unconfirmed'], ['fb-x', 'unconfirmed']]);
  social.save({ id: 'ig-marca', state: 'closed' });
  const after = social.view({ meta: false, threads: false });
  assert.deepEqual(after.closed.map((item) => item.id), ['ig-marca']); assert.equal(after.open.length, 1);
  assert.throws(() => social.save({ url: 'https://www.facebook.com/share/zz/' }), /ya está/);
});

test('conectado: lee seguidores, la clave no viaja en la dirección y la cuenta que responde figura abierta', async () => {
  const { social, calls } = rig();
  assert.match(await social.connectMeta('user-key'), /Una Marca/); await social.refresh(true);
  const view = social.view(ON);
  assert.deepEqual(view.channels.map((item) => [item.id, item.followers]), [['facebook:11', 120], ['instagram:22', 340]]);
  assert.equal(view.open.find((item) => item.id === 'ig-marca')?.state, 'current');
  assert.ok(calls.every((call) => !/user-key|page-key/.test(call.url))); assert.doesNotMatch(JSON.stringify(view), /user-key|page-key/);
});

test('publicar son dos pasos, con autoridad y una sola vez', async () => {
  const { social, calls, allowed } = rig(); await social.connectMeta('user-key'); await social.refresh(true);
  const draft = social.prepare({ targets: ['facebook:11'], text: 'Abrimos hoy' });
  assert.equal(calls.filter((call) => call.method === 'POST').length, 0, 'preparar no publica');
  await assert.rejects(social.publish('otro', FOUNDER));
  const out = await social.publish(draft.id, FOUNDER);
  assert.equal(out.results[0]?.ok, true); assert.equal(allowed.length, 1); assert.equal(calls.filter((call) => call.method === 'POST').length, 1);
  await assert.rejects(social.publish(draft.id, FOUNDER), /preparada/);
  assert.equal(social.view(ON).published[0]?.text, 'Abrimos hoy');
});

test('sin permiso no sale nada; Instagram exige foto y Threads respeta su límite', async () => {
  const { social, calls } = rig({ authorize: () => { throw new Error('denegado'); } }); await social.connectMeta('user-key'); await social.refresh(true);
  const draft = social.prepare({ targets: ['facebook:11'], text: 'x' }); await assert.rejects(social.publish(draft.id, FOUNDER), /denegado/);
  assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
  assert.throws(() => social.prepare({ targets: ['instagram:22'], text: 'x' }), /foto/);
  assert.throws(() => checkPost({ targets: ['t'], text: 'a'.repeat(501) }, [{ id: 't', platform: 'threads' }]), /500/);
});
