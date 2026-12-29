const CACHE = 'janus-shell-v77';
const SHELL = [
  '/',
  '/index.html',
  '/dashboard/a',
  '/dashboard/b',
  '/styles.css',
  '/app.js',
  '/attach.js',
  '/app-install.js',
  '/assistant-voice.js',
  '/glow-emblem.js',
  '/founder-session.js',
  '/founder-face.js',
  '/knowledge-review.js',
  '/dashboard-access.js',
  '/founder-home-data.js',
  '/founder-agenda.js',
  '/founder-casa.js',
  '/founder-ecosystem.js',
  '/founder-voces.js',
  '/pwa-update.js',
  '/team-panel.js',
  '/icons-3d.js',
  '/icons-3d/map.json',
  '/icons-3d/users.webp',
  '/icons-3d/mic.webp',
  '/icons-3d/octopus.webp',
  '/icons-3d/globe.webp',
  '/icons-3d/rocket.webp',
  '/icons-3d/bot.webp',
  '/icons-3d/brain.webp',
  '/icons-3d/map-pin.webp',
  '/icons-3d/car.webp',
  '/icons-3d/scissors.webp',
  '/icons-3d/scale.webp',
  '/icons-3d/link.webp',
  '/icons-3d/house.webp',
  '/icons-3d/message-circle.webp',
  '/icons-3d/clapperboard.webp',
  '/icons-3d/notebook-pen.webp',
  '/icons-3d/play.webp',
  '/icons-3d/bulb.webp',
  '/icons-3d/star.webp',
  '/icons-3d/pray.webp',
  '/icons-3d/backpack.webp',
  '/icons-3d/music.webp',
  '/icons-3d/speaker.webp',
  '/icons-3d/mute.webp',
  '/icons-3d/lock.webp',
  '/icons-3d/unicorn.webp',
  '/icons-3d/sun.webp',
  '/approval-chip.js',
  '/phone-entry.js',
  '/vision-tablet.js',
  '/vision-tablet-worker.js',
  '/face-tablet.js',
  '/face-tablet-worker.js',
  '/vision-gesture.js',
  '/dashboard-access.css',
  '/language-buttons.js',
  '/language-buttons.css',
  '/approved-presence.js',
  '/character-sync.js',
  '/approved-presence.css',
  '/approved-3d/vendor/three-r160.min.js',
  '/approved-3d/vendor/gltf-kit.js',
  '/approved-3d/janus-creature-slot.js',
  '/approved-3d/janus-oraciones.js',
  '/language-art/nederland.webp.b64',
  '/language-art/espana.webp.b64',
  '/pcm-capture-worklet.js',
  '/pcm-tts-player.js',
  '/janus-live.js',
  '/manifest.webmanifest',
  '/kendra',
  '/kendra.html',
  '/kendra.css',
  '/kendra.js',
  '/guardian-angel.js',
  '/guardian-angel-ui.js',
  '/kendra-parent.js',
  '/kendra-creatures.js',
  '/kendra.webmanifest',
  '/icons/kendra-180.png',
  '/icons/kendra-192.png',
  '/icons/kendra-512.png',
  '/icons/janus-icon-180.png',
  '/icons/janus-icon-192.png',
  '/icons/janus-icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

// Recordatorios con la app cerrada. El aviso no elige destino: siempre abre la dashboard.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(self.registration.showNotification(typeof data.title === 'string' && data.title ? data.title : 'JANUS', {
    body: typeof data.body === 'string' ? data.body : '',
    ...(typeof data.tag === 'string' ? { tag: data.tag } : {}),
    icon: '/icons/janus-icon-192.png',
    badge: '/icons/janus-icon-192.png',
    vibrate: [200, 100, 200],
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((client) => new URL(client.url).pathname.startsWith('/dashboard'));
    return open ? open.focus() : self.clients.openWindow('/dashboard/a');
  }));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== 'GET'
    || url.origin !== self.location.origin
    || url.pathname.startsWith('/api/')
    || url.pathname === '/health'
  ) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && !/no-store/i.test(response.headers.get('cache-control') || '')) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then(async (cached) => {
        if (cached) return cached;
        if (request.mode !== 'navigate') return Response.error();
        // Una navegación con parámetros (p. ej. /dashboard/a?x=1) abre la copia guardada de esa misma página.
        const same = await caches.match(url.pathname);
        if (same) return same;
        const shell = await caches.match(url.pathname === '/kendra' || url.pathname.startsWith('/kendra/') ? '/kendra' : '/');
        return shell || new Response('JANUS está sin conexión. Vuelve a abrir la app cuando el servidor esté disponible.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      })),
  );
});
