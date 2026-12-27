// client/public/sw.js
// Service Worker ringan khusus menampilkan notifikasi pesan di notification bar
// (wajib untuk Chrome Android & PWA) dan membuka ruang obrolan saat diklik.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const peerUid = typeof data.peerUid === 'string' ? data.peerUid : '';
  const targetUrl =
    typeof data.url === 'string' && data.url.startsWith('/')
      ? data.url
      : peerUid
        ? `/chat?user=${encodeURIComponent(peerUid)}`
        : '/chat';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (!client.url) continue;
        try {
          const clientOrigin = new URL(client.url).origin;
          if (clientOrigin === self.location.origin) {
            if ('focus' in client) {
              client.focus();
            }
            client.postMessage({
              type: 'QP_OPEN_CHAT',
              peerUid,
              url: targetUrl,
            });
            return;
          }
        } catch {
          // Lewati client dengan URL tidak valid
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
