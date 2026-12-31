// Pamięć podręczna do pracy bez internetu.
// Przy dodaniu nowej aplikacji dopisz jej pliki do listy FILES i zmień numer wersji.
const CACHE = "aplikacje-v93";
const FILES = [
  "./", "index.html", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "lib/jspdf.umd.min.js", "lib/html2canvas.min.js", "lib/pdf.min.js", "lib/pdf.worker.min.js",
  "apps/oswietlenie/", "apps/oswietlenie/index.html", "apps/oswietlenie/icon.png",
  "apps/zestawienie-ofert/", "apps/zestawienie-ofert/index.html", "apps/zestawienie-ofert/icon.png", "apps/zestawienie-ofert/protokol/", "apps/zestawienie-ofert/protokol/index.html", "apps/awizacje/", "apps/awizacje/index.html", "apps/awizacje/icon.png", "apps/inwentaryzacja/", "apps/inwentaryzacja/index.html", "apps/inwentaryzacja/icon.png", "apps/protokoly/", "apps/protokoly/index.html", "apps/protokoly/icon.png", "apps/protokoly/przepisy.js", "lib/fonty-carlito.js", "lib/xlsx.full.min.js", "lib/fonty-oferta.js", "lib/ikony.js", "lib/folder-pdf.js", "lib/filtry.js", "lib/adresaci.js", "lib/kopia.js", "lib/podpis-pdf.js", "lib/raporty.js", "lib/pdf-lib.min.js", "lib/jspdf.umd.min.js"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: "reload" })).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Najpierw internet (zawsze najnowsza wersja – z pominięciem 10-minutowej pamięci GitHub Pages),
// bez internetu – kopia z pamięci.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === "navigate" ? caches.match("index.html") : undefined)))
  );
});
