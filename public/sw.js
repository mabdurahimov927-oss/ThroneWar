const CACHE = 'throne-war-v5-animated-3d';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './hero.png',
  './enemy.png',
  './qala.png',
  './dushman_qala.png',
  './archer.svg',
  './models/characters/Knight.glb',
  './models/characters/Barbarian.glb',
  './models/castle/wall.glb',
  './models/castle/wall-doorway.glb',
  './models/castle/tower-square-base.glb',
  './models/castle/tower-square-mid.glb',
  './models/castle/tower-square-top-roof-high.glb',
  './models/castle/tower-square-mid-open.glb',
  './models/castle/tower-square-top-roof.glb',
  './models/castle/gate.glb',
  './models/castle/door.glb',
  './models/castle/Textures/colormap.png',
  './models/licenses/KayKit-Adventurers-CC0.txt',
  './models/licenses/Kenney-Castle-Kit-CC0.txt'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
