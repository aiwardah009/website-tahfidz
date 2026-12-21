const CACHE_NAME = "tahfidz-cache-v49";
const URLS_TO_CACHE = [
  "index.html", "manifest.json", "css_frontend.css", "tema-kaca.css", "latar-quran.jpg", "apple-touch-icon.png", "icon-192.png", "icon-512.png",
  "dashboard-admin.html", "dashboard-ustadz.html", "dashboard-santri.html",
  "input-setoran.html", "draft-belum-tersinkron.html", "mutabaah.html", "profil-santri.html",
  "laporan.html", "pemberitahuan.html", "pengaturan.html", "kelola-santri.html", "kelola-ustadz.html",
  "ubah-password.html", "kunci.html",
  "js/supabase-client.js", "js/auth.js", "js/ui.js", "js/pengaturan.js", "js/realtime.js"
];
// Library CDN yang dibutuhkan halaman agar tetap bisa dibuka saat offline.
const CDN_CACHE = "tahfidz-cdn-v1";
const CDN_HOSTS = ["cdn.jsdelivr.net", "cdnjs.cloudflare.com"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // satu file gagal tidak menggagalkan seluruh instalasi
      Promise.all(URLS_TO_CACHE.map((u) => cache.add(u).catch(() => null)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== CDN_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET") return;

  // Library CDN: cache-first, supaya halaman tetap jalan tanpa internet.
  if (CDN_HOSTS.includes(requestUrl.hostname)) {
    event.respondWith(
      caches.open(CDN_CACHE).then((cache) =>
        cache.match(event.request).then((hit) =>
          hit || fetch(event.request).then((res) => {
            if (res && (res.ok || res.type === "opaque")) cache.put(event.request, res.clone());
            return res;
          })
        )
      )
    );
    return;
  }

  if (
    requestUrl.origin !== self.location.origin ||
    event.request.headers.has("Authorization") ||
    requestUrl.pathname.includes("/rest/v1/") ||
    requestUrl.pathname.includes("/auth/v1/") ||
    requestUrl.pathname.includes("/functions/v1/")
  ) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
