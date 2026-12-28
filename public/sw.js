const C = 'campusmiam-2';
const FILES = ['/', '/index.html', '/style.css', '/commun.js', '/app.js', '/logo.svg', '/icon-192.png', '/manifest.webmanifest', '/facture.html', '/facture.js', ...['ndole', 'poulet', 'poisson', 'eru', 'brochettes', 'gingembre', 'folere', 'beignets', 'plat'].map(n => `/plats/${n}.svg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Réseau d'abord (le menu reste à jour), copie de secours sans connexion. L'administration n'est jamais mise en cache.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/admin') || u.pathname === '/api/order') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: u.pathname === '/facture' || u.pathname === '/api/menu' }).then(r => r || (e.request.mode === 'navigate' ? caches.match('/index.html') : Response.error()))));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { }
  e.waitUntil(self.registration.showNotification(d.title || 'CampusMiam', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', vibrate: [200, 100, 200], data: d.url || '/' }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.openWindow(e.notification.data)); });
