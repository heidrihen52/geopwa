const CACHE_NAME = 'geopwa-v6';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  // Se guarda cada archivo por separado: si uno falla, no se cancela toda la instalación
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) => Promise.all(ASSETS.map((a) => c.add(a).catch(() => {}))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Safari rechaza (pantalla en blanco) las páginas que un service worker entrega con redirecciones,
// como las que hace un túnel. Si la respuesta fue redirigida, se reconstruye sin esa marca.
async function sinRedireccion(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Network first (las actualizaciones llegan); la caché es respaldo sin conexión.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Mapa (OpenStreetMap) y Leaflet (CDN) son de otro origen: los maneja el navegador directamente
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(async (res) => {
        const limpia = await sinRedireccion(res);
        if (limpia.ok && (limpia.type === 'basic' || limpia.type === 'cors')) {
          const copy = limpia.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
        }
        return limpia;
      })
      .catch(async () => {
        const hit = await caches.match(e.request);
        if (hit) return hit;
        if (e.request.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
        return Response.error();
      })
  );
});
