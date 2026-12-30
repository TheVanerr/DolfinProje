/* Program dosyaları cihazda saklanır, bağlantı yokken de açılır. Önce ağ: internet varken hep yeni sürüm gelir.
   Veri (script.google.com) buradan geçmez. Aynı adreste başka Dolfin uygulamaları da var: yalnız kendi önbelleği silinir. */
const ON_EK = 'dolfinproje-';
const ONBELLEK = `${ON_EK}v9`;
const PAYLASILAN = `${ON_EK}paylas`; // galeriden paylaşılan fotoğraflar, js/paylas.js alana kadar
const AG_BEKLEME = 4000;
const DOSYALAR = [
  './', 'manifest.webmanifest', 'css/stil.css',
  'js/app.js', 'js/arac.js', 'js/ayar.js', 'js/baglam.js', 'js/bildirimler.js', 'js/cekirdek.js', 'js/cizim.js', 'js/depo.js', 'js/foto.js', 'js/fotolar.js', 'js/giris.js',
  'js/gunluk.js', 'js/kapi.js', 'js/karar.js', 'js/kisisec.js', 'js/liste.js', 'js/onay.js', 'js/ornek.js', 'js/ortam.js', 'js/paylas.js', 'js/pencere.js', 'js/proje.js', 'js/ses.js', 'js/surum.js', 'js/takvim.js',
  'js/testkapi.js', 'js/testmodu.js', 'js/tutanak.js', 'js/yardim.js', 'js/yerel.js', 'js/yukle.js',
  'assets/font/barlow-regular.woff2', 'assets/font/barlow-medium.woff2', 'assets/font/barlow-semibold.woff2', 'assets/font/barlow-bold.woff2',
  'assets/dolfin.png', 'assets/karekod.svg', 'assets/rozet-96.png', 'assets/simge.svg', 'assets/simge-180.png', 'assets/simge-192.png', 'assets/simge-512.png', 'assets/simge-maskeli-512.png'
];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const o = await caches.open(ONBELLEK);
  await o.addAll(DOSYALAR.map((d) => new Request(d, { cache: 'no-cache' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const ad of await caches.keys()) if (ad.startsWith(ON_EK) && ad !== ONBELLEK && ad !== PAYLASILAN) await caches.delete(ad);
  await self.clients.claim();
})()));

/** Telefonda "Paylaş → Dolfin Proje": dosyalar bekletilir, uygulama hangi projeye gideceğini sorar */
async function paylasilaniAl(istek) {
  const dosyalar = (await istek.formData()).getAll('fotograf').filter((d) => d && d.size);
  await caches.delete(PAYLASILAN);
  const o = await caches.open(PAYLASILAN);
  for (const [i, d] of dosyalar.entries()) await o.put(`paylas/${i}`, new Response(d, { headers: { 'Content-Type': d.type || 'application/octet-stream', 'X-Ad': encodeURIComponent(d.name) } }));
  return Response.redirect('./#/paylas', 303);
}

/* Bildirim: kapı gönderir (kapi/Kod.gs > gonder_). { b: başlık, m: yazı, a: açılacak adres, t: etiket } */
self.addEventListener('push', (e) => {
  let v = {};
  try { v = e.data.json(); } catch { /* yazısız gelen bildirim de gösterilir: göstermemek iznin düşmesine yol açar */ }
  e.waitUntil(self.registration.showNotification(v.b || 'Dolfin Proje', {
    body: v.m || '', lang: 'tr', icon: 'assets/simge-192.png', badge: 'assets/rozet-96.png', data: { adres: v.a }, ...(v.t && { tag: v.t, renotify: true })
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { adres } = e.notification.data || {};
  const hedef = /^#\/[\w/-]*$/.test(adres) ? adres : '#/';
  e.waitUntil((async () => {
    const acik = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.startsWith(self.registration.scope) && !new URL(c.url).search);
    if (acik) {
      try { await acik.focus(); acik.postMessage({ adres: hedef }); return; } catch { /* öne getirilemedi: yeni pencerede açılır */ }
    }
    await self.clients.openWindow(`./${hedef}`);
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.href === new URL('paylas', self.registration.scope).href) { e.respondWith(paylasilaniAl(e.request)); return; }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const sayfa = e.request.mode === 'navigate';
  const anahtar = sayfa ? './' : e.request;
  // no-cache: sunucuya sorulur (GitHub Pages dosyaları 10 dakika saklatır)
  const ag = fetch(sayfa ? url.pathname : e.request, { cache: 'no-cache' }).then(async (y) => {
    if (y.ok) await (await caches.open(ONBELLEK)).put(anahtar, y.clone());
    return y;
  });
  e.waitUntil(ag.catch(() => {}));
  e.respondWith((async () => {
    const ilk = await Promise.race([ag.catch(() => null), new Promise((r) => setTimeout(r, AG_BEKLEME))]);
    if (ilk && ilk.ok) return ilk;
    return (await (await caches.open(ONBELLEK)).match(anahtar)) || ag;
  })());
});
