// Service Worker for Color Clash, Stay Alive, 5-in-a-Row & Donkey Clash (4-in-1 Card Arcade)
// Supports 100% Offline Mode & Online Multiplayer across WebAPK, PWA, and Capacitor Android APK.

const CACHE_NAME = 'hero-card-arcade-v28';
const isCapacitorLocalhost =
  (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') &&
  !self.location.port;

const CORE_STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png?v=4in1mania',
  '/icon-512.png?v=4in1mania',
  '/icon-maskable-512.png?v=4in1mania',
  '/apple-touch-icon.png?v=4in1mania',
  '/icon.svg?v=4in1mania',
  '/fonts/Bangers-Regular.woff2',
  '/fonts/PlusJakartaSans-Variable.woff2',
  '/assets/aistudio/file_00000000590c820ba59c0c07964ac1d3_ec34bcc4.webp',
  '/assets/aistudio/2d_color_clash_logo_56adc03a.webp',
  '/assets/aistudio/3d_color_clash_logo_ae7a609b.webp',
  '/assets/aistudio/Stay_Alive_2d_icon_94d33971.webp',
  '/assets/aistudio/Stay_Alive_3d_icon_ee15b2fc.webp',
  '/assets/aistudio/5-in-a-Row_2d_icon_60d4cd41.webp',
  '/assets/aistudio/5-in-a-Row_3d_icon_4899a6e8.webp',
  '/assets/aistudio/Donkey_clash_3d_icon_8db7c263.webp',
  '/assets/aistudio/Donkey_clash_2d_icon_08afebc1.webp',
  '/assets/aistudio/Stay_alive_2d_icon_07e8c0e8.webp',
  '/assets/aistudio/Stay_alive_3d_icon_9355e0cd.webp',
  '/assets/aistudio/5_in_a_row_2d_icon_84a20e55.webp',
  '/assets/aistudio/5_in_a_row_3d_icon_59a70815.webp',
  '/assets/aistudio/Donkey_clash_2d_icon_3a46855c.webp',
  '/assets/aistudio/Donkey_clash_3d_icon_a2b3f1f3.webp',
  '/assets/aistudio/2d_emoji_pack_8ad468eb.png',
  '/assets/aistudio/3d_emoji_pack_86aac385.png',
  '/assets/aistudio/Donkey_Sound__animals__N4hwAcAZBJ4__5fb9d487.mp3',
  '/assets/aistudio/Despicable_me_6d8d4700.png',
  '/assets/aistudio/Hotel_Transylvania_2fd5bce7.png',
  '/assets/aistudio/Inside_out_019ca06c.png',
];

const FALLBACK_MANIFEST = {
  id: '/',
  name: 'Color Clash, Stay Alive, 5-in-a-Row & Donkey Clash: 4-in-1 Card Arcade',
  short_name: '4in1 Arcade',
  description:
    '4-in-1 Hero Card Arcade! Play #1: Color Clash, #2: Stay Alive, #3: 5-in-a-Row, and #4: Donkey Clash in Offline Solo vs Smart AI or Online Multiplayer.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  lang: 'en',
  dir: 'ltr',
  background_color: '#0f172a',
  theme_color: '#1e293b',
  categories: ['games', 'card', 'strategy', 'board', 'entertainment'],
  icons: [
    {
      src: '/icon.svg?v=4in1mania',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    },
    {
      src: '/icon-192.png?v=4in1mania',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/icon-512.png?v=4in1mania',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/icon-maskable-512.png?v=4in1mania',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  prefer_related_applications: false,
};

// Helper: Fetch /index.html and pre-cache both the HTML shell AND its bundled JS/CSS assets
async function cacheAppShellAndBundles() {
  if (isCapacitorLocalhost) return;
  try {
    const cache = await caches.open(CACHE_NAME);
    const htmlRes = await fetch('/index.html', { credentials: 'same-origin', cache: 'no-cache' });
    if (htmlRes && htmlRes.ok && !htmlRes.redirected) {
      const htmlText = await htmlRes.clone().text();
      await cache.put('/', htmlRes.clone());
      await cache.put('/index.html', htmlRes.clone());

      // Extract hashed Vite bundle URLs (/assets/index-*.js and /assets/index-*.css) from index.html
      const assetMatches = htmlText.match(/\/assets\/[a-zA-Z0-9_.-]+\.(?:js|css)/g) || [];
      const uniqueBundles = Array.from(new Set(assetMatches));
      await Promise.allSettled(
        uniqueBundles.map(async (bundleUrl) => {
          try {
            const bRes = await fetch(bundleUrl, { credentials: 'same-origin' });
            if (bRes && bRes.ok && !bRes.redirected) {
              await cache.put(bundleUrl, bRes);
            }
          } catch (_) {}
        })
      );
    }
  } catch (_) {
    // Ignore when offline
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  if (isCapacitorLocalhost) return;
  event.waitUntil(cacheAppShellAndBundles());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // If running inside Capacitor Android APK (https://localhost), unregister SW so native APK assets load directly
      if (isCapacitorLocalhost) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
        await self.registration.unregister();
        const clients = await self.clients.matchAll({ type: 'window' });
        for (const c of clients) {
          try {
            await c.navigate(c.url);
          } catch (_) {}
        }
        return;
      }

      const cacheNames = await caches.keys();
      let deletedOldCache = false;
      await Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map(async (name) => {
            deletedOldCache = true;
            await caches.delete(name);
          })
      );
      await self.clients.claim();

      // Ensure app shell & bundles are cached immediately upon activation
      await cacheAppShellAndBundles();

      // Background non-blocking warm-up of fonts, icons & game art for 100% offline play
      caches.open(CACHE_NAME).then((cache) => {
        CORE_STATIC_ASSETS.forEach((assetUrl) => {
          fetch(assetUrl, { credentials: 'same-origin' })
            .then((res) => {
              if (res && res.ok && !res.redirected) {
                cache.put(assetUrl, res.clone());
              }
            })
            .catch(() => {});
        });
      });

      if (deletedOldCache) {
        const windowClients = await self.clients.matchAll({ type: 'window' });
        for (const client of windowClients) {
          try {
            await client.navigate(client.url);
          } catch (_) {}
        }
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'CACHE_URLS' && Array.isArray(event.data.urls)) {
    caches.open(CACHE_NAME).then((cache) => {
      event.data.urls.forEach((u) => {
        fetch(u, { credentials: 'same-origin' })
          .then((res) => {
            if (res && res.ok && !res.redirected) {
              cache.put(u, res);
            }
          })
          .catch(() => {});
      });
    });
  }
});

self.addEventListener('fetch', (event) => {
  // Never intercept requests inside Capacitor Android APK (files are already on disk in the APK)
  if (isCapacitorLocalhost) {
    return;
  }

  const url = new URL(event.request.url);

  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  // Skip Socket.IO polling/websocket and API requests
  if (url.pathname.startsWith('/socket.io/') || url.pathname.startsWith('/api/')) {
    return;
  }

  // Cache Google Fonts stylesheets & font files for offline typography
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Only handle same-origin requests below
  if (url.origin !== self.location.origin) {
    return;
  }

  // 1. Guaranteed valid response for /manifest.json
  if (url.pathname === '/manifest.json') {
    event.respondWith(
      fetch('/manifest.json', { credentials: 'same-origin', cache: 'no-cache' })
        .then((res) => {
          if (res && res.status === 200 && !res.redirected) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/manifest.json', clone));
            return res;
          }
          throw new Error('Manifest redirected or non-200');
        })
        .catch(async () => {
          const cached = await caches.match('/manifest.json');
          if (cached) return cached;
          return new Response(JSON.stringify(FALLBACK_MANIFEST), {
            status: 200,
            headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' },
          });
        })
    );
    return;
  }

  // 2. HTML Navigation requests: Network-First with guaranteed Offline App Shell Fallback
  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && !res.redirected) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => {
              c.put('/', clone.clone());
              c.put('/index.html', clone);
            });
          }
          return res;
        })
        .catch(async () => {
          const cachedPage =
            (await caches.match('/index.html', { ignoreSearch: true })) ||
            (await caches.match('/', { ignoreSearch: true })) ||
            (await caches.match(event.request, { ignoreSearch: true }));
          if (cachedPage) {
            return cachedPage;
          }
          return new Response(
            `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>4-in-1 Card Arcade</title></head><body style="background:#020617;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;"><h2 style="color:#fbbf24;margin-bottom:8px;">4-in-1 Hero Card Arcade</h2><p style="color:#cbd5e1;font-size:14px;max-width:320px;line-height:1.5;margin-bottom:20px;">Initializing game files. Tap below to launch the arena.</p><button onclick="window.location.replace('/')" style="background:#10b981;color:#020617;border:none;padding:12px 24px;border-radius:12px;font-weight:800;font-size:14px;cursor:pointer;">Launch Game</button></body></html>`,
            {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          );
        })
    );
    return;
  }

  // 3. All App Bundles (/assets/*, /src/*), Fonts (.woff2), Icons, Audio (.mp3), and Images:
  // Network-First with automatic caching & instant Offline Fallback (ignoring query string mismatches)
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && !res.redirected) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(async () => {
        const cached =
          (await caches.match(event.request)) ||
          (await caches.match(url.pathname)) ||
          (await caches.match(event.request, { ignoreSearch: true })) ||
          (await caches.match(url.pathname, { ignoreSearch: true }));
        return cached || new Response('', { status: 404 });
      })
  );
});
