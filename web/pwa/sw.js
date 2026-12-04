// Gipfel & Gasse als installierte Web-App (angemeldet in web/src/80-start.js, nur über https und nicht in der Android-App): die Seite startet auch ohne Netz.
// Nur Dateien unter seinem Bereich (auf Pages: index.html, Manifest, Symbole), zuerst aus dem Netz (Seitenaufrufe am
// HTTP-Zwischenspeicher vorbei nachgefragt, so kommt eine neue Fassung beim nächsten Öffnen), ohne
// Netz aus dem Zwischenspeicher. Kacheln, Routing, Suche und andere Dienste fasst er nicht an: sie gehen wie bisher
// direkt ans Netz (ohne Netz also keine Karte, aber Touren, Tagebuch und Sicherung sind da).
const ABLAGE = 'gug-seite-1';
const DATEIEN = ['./', 'manifest.webmanifest', 'symbol.svg', 'symbol-192.png', 'symbol-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(ABLAGE).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('gug-seite-') && n !== ABLAGE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  // nur Dateien dieser Seite (nicht andere Projekte auf demselben github.io)
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(r, r.mode === 'navigate' ? { cache: 'no-cache' } : undefined).then(antwort => {
    if (antwort.status === 200) { const kopie = antwort.clone(); caches.open(ABLAGE).then(c => c.put(r, kopie)); }
    return antwort;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(x => x || (r.mode === 'navigate' ? caches.match('./') : undefined))
    .then(x => x || Response.error())));
});
