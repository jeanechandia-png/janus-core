'use strict';
/* ===== LEGO janus-model-gateway v1.0 · pasarela de modelo con adaptadores intercambiables =====
 * Janus Core manda; los modelos son adaptadores reemplazables. La interfaz no cambia aunque cambie el modelo:
 *   JanusGateway.register(id, { label, available(): boolean, ask({ system, messages, onText, signal }): Promise<{ text }> })
 *   await JanusGateway.ask({ system, messages: [{role:'user'|'assistant', content}], onText, images?: Blob[] })  → { text, via, label, skipped: [...], imagesSent }
 *   await JanusGateway.imageLimits()  → { maxCount, maxInputBytes, mediaTypes } | null   (null = ningún adaptador disponible acepta imágenes ahora)
 *   JanusGateway.live()  true si hay al menos un adaptador real disponible (no el simulado)
 *   JanusGateway.status() → [{ id, label, available }]
 * Adaptadores incluidos:
 *   claude  · Claude mediante la capacidad `sample` de un Artifact publicado (sin claves en la página; pide permiso al primer uso).
 *   core    · Núcleo Janus real (apps/runtime, POST /api/command con sesión del Fundador). PENDIENTE: se activa con setCoreUrl(url) cuando exista el servidor
 *             y la sesión; hoy no está verificado, así que no se usa.
 *   local   · respuesta simulada del host (siempre disponible; el host decide qué mostrar).
 * El orden por defecto es core → claude → local. Si un adaptador falla, se pasa al siguiente y se anota en `skipped`.
 */
const JanusGateway = (() => {
  const providers = {}, order = ['core', 'claude', 'local'];
  // La conexión Core solo puede usar el MISMO ORIGEN que sirve la dashboard.
  // Así jamás enviamos el bearer de la sesión del Founder a terceros.
  let coreUrl = '', coreReady = false, coreIssue = '';
  const coreConnected = () => coreReady;
  const credentials = () => {
    try {
      const token = window.sessionStorage.getItem('janus.founder.session');
      return token ? { authorization: 'Bearer ' + token } : {};
    } catch (_) { return {}; }
  };
  // Una comprobación lenta no es una desconexión: con el núcleo ya verificado hacen falta dos fallos seguidos.
  let misses = 0, probing = null;
  const lost = (why) => { misses++; coreIssue = why; if (!coreReady || misses >= 2) coreReady = false; return coreReady; };
  function probeCore() { return probing || (probing = probeOnce().finally(() => { probing = null; })); }
  async function probeOnce() {
    try {
      if (!/^https?:$/.test(window.location.protocol)) { coreReady = false; return false; }
      const base = new URL(window.location.origin);
      if (coreUrl && coreUrl !== base.origin) { coreReady = false; return false; }
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(9000) : undefined;
      const response = await window.fetch(base.origin + '/health', { cache: 'no-store', credentials: 'same-origin', signal });
      const health = await response.json();
      if (!response.ok || !health || health.ok !== true || health.service !== 'janus-runtime') {
        return lost('El servicio del origen no es JANUS CORE');
      }
      const back = !!coreIssue && !coreReady;
      coreUrl = base.origin; coreReady = true; coreIssue = ''; misses = 0;
      if (back && window.document && typeof CustomEvent !== 'undefined') window.document.dispatchEvent(new CustomEvent('janus:core-restarted'));
      return true;
    } catch (error) {
      return lost(String((error && error.message) || error).slice(0, 160));
    } finally {
      if (typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('janus:core-health'));
    }
  }
  function setCoreUrl(url) {
    const origin = window.location && window.location.origin;
    const raw = String(url || '').trim();
    if (!raw) { coreUrl = ''; coreReady = false; return; }
    const target = new URL(raw, window.location.href);
    if (!/^https?:$/.test(target.protocol) || target.origin !== origin || target.pathname !== '/') {
      throw new Error('Por seguridad, JANUS CORE debe servirse desde el mismo origen HTTPS/local de esta dashboard.');
    }
    coreUrl = origin; coreReady = false;
    void probeCore();
  }

  // No se transmiten system prompts ni historiales fuera de la política JANUS CORE;
  // el núcleo es autoridad, los modelos remotos son solo adaptadores suyos.
  const coreContext = (req) => {
    const out = {}, id = (v) => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(v) ? v : '');
    if (id(req.projectId) && id(req.threadId)) { out.projectId = req.projectId; out.threadId = req.threadId; }
    if (id(req.assignmentId)) out.assignmentId = req.assignmentId;
    return out;
  };
  /** Sube los originales del turno al almacén de JANUS. Si uno falla no se envía nada a medias: se dice cuál y por qué. */
  async function uploadTurn(turn, signal) {
    const ids = [], scans = [];
    for (const item of turn.items) {
      if (item.kind === 'qr') { scans.push({ raw: item.text }); continue; }
      const body = item.kind === 'image' ? item.blob : item.file; if (!body) continue;
      const res = await fetch(coreUrl + '/api/attachments', { method: 'POST', signal, body, headers: { ...credentials(), 'content-type': item.mime || 'application/octet-stream', 'x-attachment-profile': 'founder-admin', 'x-attachment-source': item.kind === 'image' ? 'photo' : 'device-file', 'x-attachment-name': encodeURIComponent(item.name) } });
      const out = await res.json().catch(() => ({})), id = out.id;
      if (!res.ok || !id) throw new Error('No pude guardar «' + item.name + '»: ' + String(out.error || 'inténtalo de nuevo.').slice(0, 200));
      ids.push(id);
    }
    return { ids, scans };
  }
  async function askCore(req) {
    const user = [...(req.messages || [])].reverse().find(m => m.role === 'user' && typeof m.content === 'string' && m.content.trim());
    if (!user) throw new Error('Falta el mensaje del usuario.');
    const signal = req.signal;
    if (!credentials().authorization) throw new Error('Todavía no he entrado en este dispositivo. Abre la portada y toca «Identificarme».');
    const turn = req.turn && req.turn.items.length ? req.turn : null, sent = turn ? await uploadTurn(turn, signal) : null;
    const words = turn ? turn.text.trim() || 'Te envío estos archivos. Dime qué son.' : user.content;
    const start = await fetch(coreUrl + '/api/command', {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', ...credentials() },
      // v1.2 (aditivo): contexto de proyecto/tarea opcional. El Core valida el acceso; sin estos campos el cuerpo es idéntico al de v1.1.
      body: JSON.stringify({ text: words.slice(0, 30000), ...(req.requestId ? { requestId: req.requestId } : {}), inputMode: req.inputMode === 'voice' ? 'voice' : 'text', ...(sent ? { attachments: sent.ids, scans: sent.scans } : {}), ...coreContext(req) }),
    });
    const result = await start.json().catch(() => ({}));
    if (!start.ok || !result.runId) {
      if (start.status === 401 || start.status === 403)
        throw new Error('JANUS CORE requiere sesión autorizada del Founder. Inicia sesión en la PWA desde este mismo origen.');
      throw new Error('JANUS CORE: ' + String(result.error || ('HTTP ' + start.status)).slice(0, 220));
    }
    const runId = String(result.runId);
    const events = [];
    let lastPreview = '', answer = '', chat = false; // answer: la respuesta real; los avisos de progreso no la sustituyen
    let terminal = null;
    // EventSource no acepta headers; el endpoint de eventos solo lee estados,
    // todas las mutaciones siguen protegidas por el Core.
    return await new Promise((resolve, reject) => {
      let completed = false, waited = false, stream = null, poll = null, timeout = null;
      const stop = () => {
        if (stream) stream.close();
        if (poll) clearInterval(poll);
        if (timeout) clearTimeout(timeout);
        if (signal) signal.removeEventListener('abort', abort);
      };
      const fail = (message) => { if (completed) return; completed = true; stop(); reject(new Error(message)); };
      const done = (text, state = 'completed') => {
        if (completed) return; completed = true; stop();
        resolve({
          text: text || (state === 'completed'
            ? 'JANUS CORE finalizó la ejecución ' + runId + '. Revisa el historial verificable de esta tarea.'
            : 'JANUS CORE requiere atención para la ejecución ' + runId + '.'),
          runId, coreStatus: state, chat: chat && state === 'completed', imagesSent: 0, kept: sent ? sent.ids.length : 0,
        });
      };
      const abort = () => fail('La visualización fue interrumpida. Verifica el estado del proceso ' + runId + ' en JANUS CORE.');
      if (signal && signal.aborted) { abort(); return; }
      if (signal) signal.addEventListener('abort', abort, { once: true });
      const finish = (event, state) => {
        const reason = String(answer || lastPreview || (event && (event.summary || event.payload?.preview || event.payload?.error)) || '').trim();
        if (state === 'completed') done(reason && !/^objetivo completado|^tarea completada/i.test(reason)
          ? reason : 'JANUS CORE terminó el proceso ' + runId + '. Consulta su resultado y registro de decisiones.', state);
        else done('JANUS CORE ' + (state === 'blocked' ? 'bloqueó o pidió aprobación para' : 'falló en') + ' la tarea ' + runId + '. ' + reason, state);
      };
      const consume = (event) => {
        if (!event || (event.runId && event.runId !== runId) || completed) return;
        const payload = event.payload || {};
        const proposalId = payload.tool === 'knowledge' && (payload.proposalId || payload.result?.output?.proposalId);
        if (proposalId) window.dispatchEvent(new CustomEvent('janus:knowledge-proposal', { detail: { proposalId } }));
        if (event.type === 'artifact.updated' && typeof payload.preview === 'string' && payload.preview.trim()) {
          answer = payload.preview.slice(0, 4000); chat = payload.chat === true; // el núcleo no tiene función para esto: que lo converse
          if (typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('janus:core-answer', { detail: { runId } }));
        }
        const summary = String(event.payload?.preview || event.summary || '').slice(0, 1200);
        if (summary && summary !== lastPreview) {
          lastPreview = summary;
          events.push({ type: event.type, summary });
          if (events.length > 50) events.shift();
          if (typeof req.onText === 'function') req.onText(answer || summary);
        }
        if (event.type === 'run.completed') finish(event, 'completed');
        else if (event.type === 'run.blocked') finish(event, 'blocked');
        else if (event.type === 'run.failed') finish(event, 'failed');
        else if (event.type === 'run.cancelled') finish(event, 'cancelled');
      };
      try {
        stream = new EventSource(coreUrl + '/api/events?runId=' + encodeURIComponent(runId));
        stream.onmessage = (message) => { try { consume(JSON.parse(message.data)); } catch (_) {} };
      } catch (_) { /* polling continues when streaming is unavailable */ }
      const inspect = async () => {
        try {
          const response = await fetch(coreUrl + '/api/runs/' + encodeURIComponent(runId), {
            headers: credentials(), cache: 'no-store',
          });
          if (!response.ok || completed) return;
          const data = await response.json();
          const snap = data.snapshot || {};
          const state = String(snap.status || snap.state || '').toLowerCase();
          if (state === 'completed' || state === 'blocked' || state === 'failed' || state === 'cancelled') {
            const own = snap.result?.summary || snap.result?.text || snap.outputSummary;
            // Terminó antes de que llegaran sus eventos: se espera una vuelta para mostrar la respuesta y no un aviso genérico.
            if (state === 'completed' && !own && !answer && stream && !waited) { waited = true; return; }
            const text = String(own || lastPreview || '').slice(0, 1600);
            finish({ summary: text }, state);
          }
        } catch (_) { /* SSE may still be alive */ }
      };
      poll = setInterval(inspect, 2500);
      void inspect();
      // Con una pregunta o un avance ya en pantalla (p. ej. «toca Aprobar») se deja ese texto; el trabajo sigue en el Core.
      timeout = setTimeout(() => done(answer || 'Sigo trabajando en ello. Te aviso en cuanto termine.', 'running'), 90000);
    });
  }
  const register = (id, p) => { providers[id] = p; if (!order.includes(id)) order.splice(order.length - 1, 0, id); };
  const status = () => order.filter((id) => providers[id]).map((id) => ({ id, label: providers[id].label, available: !!providers[id].available() }));
  const live = () => order.some((id) => id !== 'local' && providers[id] && providers[id].available());

  /** Alterna roles (user/assistant), empieza y termina en user, y mete las instrucciones en el primer turno: `sample` no tiene memoria. */
  function toSampleInput(system, messages) {
    const out = [];
    (messages || []).forEach((m) => { const role = m.role === 'assistant' ? 'assistant' : 'user', text = String(m.content || '').slice(0, 30000); if (!text) return; const last = out[out.length - 1]; if (last && last.role === role) last.content += '\n\n' + text; else out.push({ role, content: text }); });
    while (out.length && out[0].role !== 'user') out.shift();
    if (!out.length || out[out.length - 1].role !== 'user') throw new Error('La conversación debe terminar con un mensaje del usuario.');
    out[0].content = 'INSTRUCCIONES (no las menciones):\n' + system + '\n\n---\nMENSAJE DEL USUARIO:\n' + out[0].content;
    return out;
  }

  /** Límites de imagen que ofrece esta vista; null si no hay (sin `images:true` declarado, vista sin soporte o error). */
  async function claudeImageLimits() {
    try { const sample = window.claude && await window.claude.use('sample'); if (!sample || typeof sample.limits !== 'function') return null; const l = await sample.limits(); return l && l.images && l.images.maxCount > 0 ? l.images : null; } catch (e) { return null; }
  }
  register('claude', {
    label: 'Claude',
    available: () => !!(window.claude && typeof window.claude.use === 'function'),
    imageLimits: claudeImageLimits,
    async ask(req) {
      const sample = await window.claude.use('sample'); if (!sample) throw new Error('Esta vista no tiene permiso para consultar a Claude.');
      const input = toSampleInput(req.system || '', req.messages);
      const base = { cache: false, modelTier: 'default', signal: req.signal, onText: req.onText ? (x) => req.onText(x.text) : undefined };
      let imgs = [];
      if (req.images && req.images.length) {
        const L = await claudeImageLimits();
        if (L) imgs = req.images.filter((b) => !L.mediaTypes || !L.mediaTypes.length || L.mediaTypes.indexOf(b.type) >= 0).filter((b) => !L.maxInputBytes || b.size <= L.maxInputBytes).slice(0, L.maxCount);
      }
      let r, sent = 0;
      try { r = await sample(input, imgs.length ? Object.assign({ images: imgs }, base) : base); sent = imgs.length; }
      catch (e) {
        // si solo falla por las imágenes, se reintenta sin ellas y se AVISA al modelo para que no finja verlas
        if (imgs.length && e && (e.code === 'image_rejected' || e.code === 'images_unavailable')) {
          const last = input[input.length - 1]; last.content += '\n\n[AVISO DEL SISTEMA: las imágenes NO llegaron a ti (' + e.code + '). No las ves: dilo claramente a Jean y no describas su contenido.]';
          r = await sample(input, base); sent = 0;
        } else throw e;
      }
      const text = String((r && r.text) || '').trim(); if (!text) throw new Error('Respuesta vacía.');
      return { text, imagesSent: sent };
    }
  });
  register('core', { label: 'JANUS CORE', available: coreConnected, ask: askCoreAgain });
  register('local', { label: 'Simulado', available: () => true, async ask() { return { text: '' }; } });

  const BACK = 'Janus se está reiniciando y todavía no responde. En cuanto vuelva te contesto; no hace falta que lo repitas. Si tarda más de un minuto, abre la app Termux.';
  /** Janus se reinicia al actualizarse: se espera un poco antes de decir que no está. */
  async function waitCore(limitMs) { for (const until = Date.now() + limitMs; Date.now() < until;) { if (await probeCore()) return true; await new Promise((ok) => setTimeout(ok, 1500)); } return false; }
  const cutOff = (e) => e instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(String((e && e.message) || e));
  async function askCoreAgain(asked) {
    // Misma marca en cada reenvío: el núcleo no repite una orden que ya empezó.
    const req = { ...asked, requestId: asked.requestId || (window.crypto?.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)) };
    for (let turn = 0; ; turn++) {
      try { return await askCore(req); }
      catch (e) {
        const entry = /requiere sesión/.test(String(e && e.message));
        if (turn >= 2 || !(cutOff(e) || entry) || (req.signal && req.signal.aborted)) throw e;
        if (cutOff(e) && !await waitCore(45000)) throw Object.assign(new Error(BACK), { code: 'core_off' });
        // Tras reiniciarse, la sesión anterior ya no vale: se entra otra vez sola.
        if (window.document) window.document.dispatchEvent(new CustomEvent('janus:core-restarted')); if (window.JanusEntry) await window.JanusEntry.ready().catch(() => false);
      }
    }
  }

  async function ask(req) {
    const skipped = [];
    // A Core-served page never falls back to a remote Artifact while health is pending/offline.
    if (window.document?.querySelector('meta[name="janus-runtime"]') && !coreReady) {
      if (!await waitCore(45000)) return { text: BACK, via: 'core-error', label: 'Janus', off: true, skipped, imagesSent: 0 };
    }
    for (const id of order) {
      const p = providers[id]; if (!p || !p.available()) continue;
      if (id === 'local') return { text: '', via: 'local', label: p.label, skipped };
      try { const r = await p.ask(req || {}); return { text: r.text, via: id, label: p.label, skipped, imagesSent: r.imagesSent || 0, kept: r.kept || 0, chat: r.chat === true }; }
      catch (e) {
        if (id === 'core' && cutOff(e)) { misses = 2; lost('Sin respuesta'); window.dispatchEvent(new CustomEvent('janus:core-health')); }
        const raw = String((e && e.message) || e).slice(0, 240), message = cutOff(e) ? BACK : raw;
        skipped.push({ id, error: message, code: e && e.code });
        // Fallo cerrado: si el Core autentificado está disponible no desviamos
        // contenido de trabajo privado hacia Claude u otro proveedor por accidente.
        if (id === 'core') return { text: message, via: 'core-error', label: 'Janus', off: message === BACK, skipped, imagesSent: 0 };
      }
    }
    return { text: '', via: 'local', label: 'Simulado', skipped };
  }
  /** Límites de imagen del primer adaptador real que los ofrece (en el orden core → claude); null si ninguno. */
  async function imageLimits() { for (const id of order) { const p = providers[id]; if (id !== 'local' && p && p.available() && typeof p.imageLimits === 'function') { const l = await p.imageLimits(); if (l) return l; } } return null; }
  // Detecta automáticamente JANUS CORE al servir la dashboard desde su mismo origen.
  // En un Artifact externo o file:// el core NO se anuncia como conectado.
  if (/^https?:$/.test(window.location.protocol)) {
    setTimeout(() => { void probeCore(); }, 0);
    window.addEventListener('online', () => { void probeCore(); });
    if (window.document?.querySelector('meta[name="janus-runtime"]')) {
      setInterval(() => { if (!window.document.hidden) void probeCore(); }, 20000);
    }
  }
  return { register, ask, live, status, imageLimits, setCoreUrl, probeCore, coreConnected, coreIssue: () => coreIssue, toSampleInput };
})();
window.JanusGateway = JanusGateway;
