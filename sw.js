// Service worker do Mova-se: guarda o "esqueleto" da app para abrir rápido e com internet fraca.
// As posições ao vivo (API da Carris Metropolitana, outro domínio) nunca vêm do cache.
const VERSAO = 'movase-v8';
const ESQUELETO = [
  '/', '/index.html', '/manifest.webmanifest',
  '/css/estilo.css', '/js/app.js',
  '/img/icone.svg', '/img/icone-192.png',
  '/data/linhas.json', '/data/trilhos.json', '/data/fonte.json', '/data/barcos.json',
];
// Bibliotecas e fontes de fora que podem ficar guardadas (o mapa base continua vindo da internet).
const DE_FORA = ['https://unpkg.com/maplibre-gl', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESQUELETO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return; // sempre ao vivo
  const nosso = url.origin === location.origin;
  if (!nosso && !DE_FORA.some((p) => req.url.startsWith(p))) return;

  // Abrir o app, código e estilos: rede primeiro (versão nova sempre junta), cache só sem internet.
  if (nosso && req.mode !== 'navigate' && /\.(js|css|html|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req).then((r) => { if (r.ok) guardar(req, r.clone()); return r; }).catch(() => caches.match(req)));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { guardar('/', r.clone()); return r; }).catch(() => caches.match('/')));
    return;
  }
  // Resto: responde do cache na hora e atualiza em segundo plano.
  e.respondWith(caches.match(req).then((cache) => {
    const rede = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') guardar(req, r.clone()); return r; }).catch(() => cache);
    return cache || rede;
  }));
});

function guardar(req, r) { caches.open(VERSAO).then((c) => c.put(req, r)); }
