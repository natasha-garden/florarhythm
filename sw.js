const CACHE_NAME = 'florarhythm-v1.0.7';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './push.js',
  './manifest.json',
  './icon.png'
];

// Установка Service Worker и кэширование файлов
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Очистка старых версий кэша при обновлении приложения
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Стратегия Stale-While-Revalidate: мгновенный запуск из кэша + фоновое обновление
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Игнорируем запросы аналитики Google, чтобы не кэшировать их
  if (event.request.url.includes('googletagmanager.com') || event.request.url.includes('google-analytics.com')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
// Прием фонового Push-уведомления, даже когда приложение закрыто
self.addEventListener('push', (event) => {
  const title = '🌱 FloraRhythm';
  const options = {
    body: 'Пора заглянуть в календарь — некоторым растениям нужен полив! / Time to check your plants!',
    icon: './icon.png',
    badge: './icon.png',
    data: { url: './' }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// Открытие приложения при нажатии на уведомление в шторке
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (clientList.length > 0) return clientList[0].focus();
      return clients.openWindow('./');
    })
  );
});
