import assert from 'node:assert/strict';
import { EcosystemToolAdapter } from '../../packages/adapters/src/ecosystem-tool-adapter.js';
import type { EcosystemProduct } from '../../packages/core/src/ecosystem.js';

/** Un Hostinger, un GitHub y una web de mentira, con el mismo contrato que los reales. */
export function ecosystemWorld(product: Partial<EcosystemProduct> = {}) {
  const site = new Map([['index.html', '<html><head><title>Demo</title><script src="/a.js?v=2"></script></head><body><a href="/en/">EN</a><a href="/respaldo/">x</a>Reserva ahora</body></html>'], ['en/index.html', '<html><title>Demo</title>Book now</html>'], ['a.js', 'const t="Reserva ahora";'], ['respaldo/index.html', 'Reserva ahora']]);
  const repo = new Map([['index.html', '<script src="/a.js?v=2"></script>Reserva ahora'], ['src/a.js', 'const t="Reserva ahora";'], ['docs/x.html', 'Reserva ahora']]);
  const calls: string[] = [], flags = { breakSite: false, rejectCommit: false }; let pending = new Map<string, string>(), committed: Record<string, string> = {};
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
  const fetchImpl = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input)), method = init.method ?? 'GET', path = decodeURIComponent(url.pathname); if (method !== 'GET') calls.push(`${method} ${url.host}${path}`);
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    const bearer = new Headers(init.headers).get('authorization') ?? '', secret = new Headers(init.headers).get('x-api-key') ?? '';
    if (/mala/.test(bearer + secret)) return json({ error: { message: 'bad key' } }, 401);
    if (url.host === 'openapi.tuyaeu.com') {
      // Clave única de tuya.ai: las mismas rutas que publican sus repositorios oficiales.
      if (url.pathname.startsWith('/v1.0/end-user/')) {
        if (new Headers(init?.headers).get('authorization') !== 'Bearer sk-EUfixtureclave01') return json({ success: false, code: 1010 });
        if (url.pathname.endsWith('/devices/all')) return json({ success: true, result: { devices: [{ device_id: 'a1', name: 'Luz terraza', category: 'dj', online: true }, { device_id: 'a2', name: 'Lamp 2', category: 'dj', online: true }] } });
        if (url.pathname.endsWith('/model')) return json({ success: true, result: { model: JSON.stringify({ services: [{ properties: [{ code: 'switch_led', accessMode: 'rw', typeSpec: { type: 'bool' } }] }] }) } });
        return json({ success: true, result: {} });
      }
      if (path === '/v1.0/token') return json(new Headers(init.headers).get('client_id') === 'accesodeprueba01' ? { success: true, result: { access_token: 't', expire_time: 7200 } } : { success: false, code: 1004 });
      if (path.endsWith('/functions')) return json({ success: true, result: { functions: [{ code: 'switch_led', values: '{}' }] } });
      return json({ success: true, result: { devices: [{ id: 'l1', name: 'Luz terraza', category: 'dj', online: true, status: [{ code: 'switch_led', value: true }] }], has_more: false } });
    }
    if (url.host === 'openapi-weaz.tuyaeu.com') return json({ success: false, code: 2007 });
    if (url.host === 'api.vercel.com') return json({ teams: [] });
    if (url.host === 'api.anthropic.com') return path.endsWith('/models') ? json({ data: [{ id: 'modelo-opus-prueba' }] }) : json({ content: [{ type: 'text', text: 'sí' }] });
    if (url.host === 'api.elevenlabs.io') return path === '/v1/voices' ? json({ voices: [{ voice_id: 'FixtureJean01234567', name: 'Jean', category: 'cloned' }] }) : path === '/v1/convai/agents' ? json({ agents: [{ agent_id: 'a1', name: 'Asesora · Melanie' }] })
      : path.startsWith('/v1/convai/agents/') ? json({ conversation_config: { tts: { voice_id: 'FixtureMelanie01234' } } }) : new Response(new Uint8Array(4800));
    if (url.host === 'api.github.com') {
      if (/^\/repos\/[^/]+\/[^/]+$/.test(path)) return json({});
      if (path.endsWith('/commits/main')) return json({ sha: 'head', commit: { tree: { sha: 'tree' } } });
      if (path.endsWith('/git/trees/tree')) return json({ tree: [...repo].map(([name, content]) => ({ path: name, type: 'blob', sha: Buffer.from(name).toString('hex'), size: content.length })) });
      if (method === 'GET' && path.includes('/git/blobs/')) return json({ content: Buffer.from(repo.get(Buffer.from(path.split('/').pop()!, 'hex').toString())!).toString('base64') });
      if (path.endsWith('/git/blobs')) { const sha = `b${pending.size}`; pending.set(sha, Buffer.from(body.content, 'base64').toString()); return json({ sha }); }
      if (path.endsWith('/git/trees')) { committed = Object.fromEntries(body.tree.map((item: { path: string; sha: string }) => [item.path, pending.get(item.sha)])); return json({ sha: 't2' }); }
      if (path.endsWith('/git/commits')) return json({ sha: 'c2' });
      if (flags.rejectCommit) return json({ message: 'not a fast forward' }, 422);
      assert.equal(body.force, false); for (const [name, content] of Object.entries(committed)) repo.set(name, content); return json({});
    }
    if (url.host === 'developers.hostinger.com') return path.endsWith('/websites') ? json({ data: [{ domain: 'demo.example', username: 'u1' }] }) : path.endsWith('/upload-urls') ? json({ url: 'https://files.example/tus/public_html', auth_key: 'a', rest_auth_key: 'r' }) : json({});
    if (url.host === 'files.example') { if (method === 'PATCH') { site.set(path.replace('/tus/public_html/', ''), flags.breakSite ? 'roto' : Buffer.from(init.body as Uint8Array).toString()); flags.breakSite = false; return new Response(null, { status: 204 }); } return new Response(null, { status: 201 }); }
    const name = path === '/' ? 'index.html' : path.endsWith('/') ? `${path.slice(1)}index.html` : path.slice(1), content = site.get(name);
    return content === undefined ? new Response('no', { status: 404 }) : new Response(content, { headers: { 'content-type': name.endsWith('.js') ? 'text/javascript' : 'text/html', 'cache-control': name.endsWith('.js') ? 'public, max-age=604800' : 'no-cache' } });
  }) as typeof fetch;
  const demo: EcosystemProduct = { id: 'demo', name: 'Demo', icon: '🌐', kind: 'Web', aliases: ['demo'], url: 'https://demo.example/', repo: 'o/r', branch: 'main', publish: { type: 'hostinger', domain: 'demo.example' }, ...product };
  const adapter = (token: string | undefined = 'x') => new EcosystemToolAdapter({ products: [demo], tokenProvider: async () => token, fetchImpl, waitMs: 0 });
  const publish = (from: string, to: string) => adapter().execute({ tool: 'ecosystem', action: 'text.publish', input: { productId: 'demo', from, to } }, () => {});
  return { site, repo, calls, flags, demo, adapter, publish, fetchImpl };
}
