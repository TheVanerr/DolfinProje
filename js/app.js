/* Dolfin Proje: yön, durum göstergesi, açılış.
   Adres: #/ · #/onay (onaylar) · #/acik · #/benim (açık işlerde "Benim işlerim") · #/yeni (yeni proje) · #/paylas (paylaşılan fotoğraf) · #/yardim · #/p/<proje> · #/p/<proje>/k/<karar> · #/p/<proje>/f/<foto> · #/p/<proje>/t/<gün> · #/p/<proje>/o/<onay türü>
   (telefonun geri tuşu bu yüzden çalışır) */

import { avatar, azHareket, bugun, h, simge, tarihSaat, ustArac } from './arac.js';
import { acikIsler, EKIP, gecikti } from './cekirdek.js';
import { acilisIletisi, benimAdim, depo, ekipAl, guvenli, ilkEsitleme, bildir, cihaziBosalt, kapili, oturum, testModu, yazabilir, yonetici } from './baglam.js';
import { bildirimTazele } from './bildirimler.js';
import { bakiciAc, bakiciKapat, resimleriTamamla } from './fotolar.js';
import { girisFormu } from './giris.js';
import { acikSayfasi, benimIslerim, listeSayfasi, projeEklendi } from './liste.js';
import { onayBekleyen, onaySayfasi } from './onay.js';
import { AD, TEST } from './ortam.js';
import { paylasSayfasi } from './paylas.js';
import { girisPenceresi, hesapPenceresi, kapiPenceresi, kapiUyarisi, kisilerPenceresi, KURULUM, projePenceresi } from './pencere.js';
import { projeSayfasi } from './proje.js';
import { SURUM } from './surum.js';
import { tutanakSayfasi } from './tutanak.js';
import { yardimSayfasi } from './yardim.js';
import { simgeSayisi } from './yukle.js';

/* Toplantıda birkaç kişi birlikte yazar: proje açıkken 2 saniyede bir, öteki sayfalarda daha seyrek bakılır.
   Ekran açık unutulduysa (yarım saat ne dokunulmuş ne bir şey gelmişse) ikisi de yavaşlar */
const BAK_MS = 2000;
const SEYREK = 4;
const UNUTULDU_MS = 30 * 60000;
const YAVAS = 8;
const SURUM_MS = 5 * 60000;
const $ = (id) => document.getElementById(id);

/* ── Yön ── */

let sekmeYeri = null; // ilk açılışta soldan gelmesin
/** Aktif sekmenin zemini: sekme değişince yeni yerine kayar, ekran boyu değişince yerine oturur */
function sekmeCiz(kayarak) {
  const a = $('nav').querySelector('[aria-current="page"]');
  const im = $('nav-im');
  im.hidden = !a || !a.offsetWidth;
  if (im.hidden) { sekmeYeri = null; return; }
  const yer = { x: a.offsetLeft, en: a.offsetWidth };
  im.style.width = `${yer.en}px`;
  im.style.transform = `translateX(${yer.x}px)`;
  if (kayarak && sekmeYeri && sekmeYeri.x !== yer.x && !azHareket()) {
    im.animate([{ transform: `translateX(${sekmeYeri.x}px) scaleX(${sekmeYeri.en / yer.en})` }, { transform: `translateX(${yer.x}px)` }], { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }
  sekmeYeri = yer;
}

/* Proje, geldiği sayfanın (projeler, onaylar ya da yapılacaklar) üstünde pencere olarak açılır; arkadaki sayfa yerinde kalır */
let arka = null; // #sayfa'daki sayfa
let pencerede = null; // #ayrinti'daki proje
const etkin = () => pencerede || arka;
let oncekiAdres = ''; // fotoğraf açılmadan önceki adres
const kaydirma = new Map();
const ARKA_ADRES = { liste: '#/', onay: '#/onay', acik: '#/acik' };

function arkaKur(anahtar, kur) {
  if (arka && arka.anahtar === anahtar) return false;
  if (arka) {
    kaydirma.set(arka.anahtar, scrollY);
    arka.kapandi = true;
  }
  ustArac(null);
  arka = kur($('sayfa'));
  return true;
}

const ARKADAKILER = () => document.querySelectorAll('.ust, #yeni-surum, #serit, #sayfa');
/** Pencere açıkken arkadaki sayfa kaymaz. Yer tutan kaydırma çubuğu varsa yeri boş kalır, sayfa yana oynamasın */
function kilitle() {
  const sayfa = document.documentElement;
  sayfa.classList.remove('kilit', 'kayar');
  sayfa.classList.toggle('kayar', innerWidth > sayfa.clientWidth);
  sayfa.classList.add('kilit');
}
function pencereAc(pid) {
  const kok = $('ayrinti');
  const ilk = !pencerede;
  if (pencerede) pencerede.kapat();
  pencerede = projeSayfasi(kok, pid, ARKA_ADRES[arka.anahtar]);
  for (const e of ARKADAKILER()) e.inert = true;
  kilitle();
  kok.getAnimations().forEach((a) => a.cancel());
  kok.hidden = false;
  if (ilk && !azHareket()) kok.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
}
function pencereKapat() {
  if (!pencerede) return;
  const { anahtar } = pencerede;
  pencerede.kapat();
  pencerede = null;
  for (const e of ARKADAKILER()) e.inert = false;
  document.documentElement.classList.remove('kilit', 'kayar');
  const kok = $('ayrinti');
  const bitir = () => { if (!pencerede) { kok.hidden = true; kok.replaceChildren(); } };
  if (azHareket()) bitir(); else kok.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }).finished.then((a) => { bitir(); a.cancel(); }, () => {});
  const kart = $('sayfa').querySelector(`a[href^="#/p/${anahtar}"]`);
  if (kart) kart.focus({ preventScroll: true });
}

function girisSayfasi() {
  document.body.dataset.sayfa = 'giris';
  document.title = 'Giriş · Dolfin Proje';
  $('sayfa').replaceChildren(h('div', { class: 'giris' }, h('div', { class: 'giris-ust' }, h('img', { src: 'assets/dolfin.png', alt: 'Dolfin' }), h('p', {}, 'Toplantılar, kararlar ve fotoğraflar tek yerde.')), girisFormu({
    ileti: acilisIletisi(),
    tamam: guvenli(async () => {
      const esitleme = depo.esitle();
      await yonlendir();
      await esitleme;
      await arka.ciz();
      if (pencerede) await pencerede.ciz();
      if (depo.durum().kod === 'GITHUB' && oturum.ben.y === 'yonetici') kapiPenceresi(); // ilk kurulum
    })
  })));
}

async function yonlendir() {
  if (kapili && !oturum.ben) { girisSayfasi(); return; }
  const benim = location.hash === '#/benim'; // bildirimden gelinir
  if (benim) { benimIslerim(); history.replaceState(null, '', '#/acik'); }
  const adres = location.hash || '#/';
  const [, pid, tur, kid] = adres.match(/^#\/p\/([a-z0-9-]+)(?:\/([fkot])\/([A-Za-z0-9-]+))?$/) || [];
  if (tur !== 'f') oncekiAdres = adres;
  const proje = pid && tur !== 't' ? pid : ''; // pencerede açılacak proje
  let arkaAnahtar = tur === 't' ? `${pid}/${kid}` : { '#/onay': 'onay', '#/acik': 'acik', '#/paylas': 'paylas', '#/yardim': 'yardim' }[adres] || (tur === 'o' ? 'onay' : 'liste');
  if (proje && arka && ARKA_ADRES[arka.anahtar]) arkaAnahtar = arka.anahtar;
  if (!proje) pencereKapat();
  const arkaYeni = arkaKur(arkaAnahtar, (kok) => (tur === 't' ? tutanakSayfasi(kok, pid, kid) : ({ onay: onaySayfasi, acik: acikSayfasi, paylas: paylasSayfasi, yardim: yardimSayfasi }[arkaAnahtar] || listeSayfasi)(kok)));
  const pencereYeni = !!proje && !(pencerede && pencerede.anahtar === proje);
  if (pencereYeni) pencereAc(proje);
  document.body.dataset.sayfa = tur === 't' ? 'tutanak' : proje ? 'proje' : arkaAnahtar;
  for (const a of $('nav').querySelectorAll('a')) a.setAttribute('aria-current', a.hash === (ARKA_ADRES[arkaAnahtar] || (tur === 't' ? '#/' : adres)) ? 'page' : 'false');
  if (arkaYeni) sekmeCiz(true);
  if (tur === 'k' || tur === 'o') {
    oncekiAdres = `#/p/${pid}`;
    if (tur === 'o') pencerede.onayAc(kid);
    else { // bağlantı bir kez götürür: fotoğraftan geri dönünce yeniden karara atlamasın
      pencerede.vurgula(kid);
      history.replaceState(null, '', oncekiAdres);
    }
  }
  const bu = etkin();
  if (pencereYeni || tur === 'k' || tur === 'o') await pencerede.ciz();
  if (arkaYeni || benim) {
    const altta = arka;
    await altta.ciz();
    if (!altta.kapandi) scrollTo(0, tur === 't' ? 0 : kaydirma.get(arkaAnahtar) || 0);
  }
  if (bu.kapandi) return;
  document.title = bu.baslik;
  if (pencereYeni) {
    kilitle();
    if (!$('ayrinti').contains(document.activeElement)) $('ayrinti').firstElementChild.focus({ preventScroll: true });
  }
  if (adres === '#/yeni') { // ana ekran kısayolu
    history.replaceState(null, '', '#/');
    if (yazabilir()) projePenceresi(null, projeEklendi);
  }
  if (tur !== 'f') { bakiciKapat(); return; }
  const p = await depo.proje(pid);
  if (bu.kapandi || location.hash !== adres) return;
  if (!(p && bakiciAc(p, kid, oncekiAdres === `#/p/${pid}`))) {
    bakiciKapat();
    if (p && !ilkEsitleme()) location.replace(`#/p/${pid}`);
  }
}

/* Pencere Esc ile ve dışına dokununca kapanır; yarım kalan düzenleme bununla kaybolmaz */
function pencereyiBirak() {
  if (!pencerede || document.querySelector('dialog[open]') || !$('bakici').hidden) return;
  if (pencerede.duzenleniyor()) { bildir('Önce açık kaydı kaydedin ya da vazgeçin.'); return; }
  location.hash = ARKA_ADRES[arka.anahtar];
}
$('ayrinti').addEventListener('pointerdown', (e) => { if (e.target === $('ayrinti')) { e.preventDefault(); pencereyiBirak(); } });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (pencerede && document.activeElement && document.activeElement.matches('textarea, input')) document.activeElement.blur();
  else pencereyiBirak();
});

async function sayiCiz() {
  const projeler = await depo.projeler();
  const onay = onayBekleyen(projeler);
  $('onay-sayi').textContent = onay || '';
  $('onay-sayi').title = onay ? `Sizden beklenen ${onay} onay` : '';
  const acik = acikIsler(projeler).flatMap((g) => g.kararlar);
  const geciken = acik.filter((k) => gecikti(k, bugun())).length;
  simgeSayisi(geciken);
  $('acik-sayi').textContent = acik.length || '';
  $('acik-sayi').className = geciken ? 'gec' : ''; // koyu kehribar yalnız geciken varken
  $('acik-sayi').title = acik.length ? [`${acik.length} açık iş`, geciken && `${geciken} gecikmiş`].filter(Boolean).join(', ') : '';
}

const tazele = guvenli(async (idler) => {
  const ekipDegisti = idler.includes(EKIP);
  if (ekipDegisti) { await ekipAl(); durumCiz(depo.durum()); }
  await sayiCiz();
  if (!arka) return;
  const ilgili = (sayfa) => ekipDegisti || idler.includes(sayfa.anahtar.split('/')[0]);
  if (!arka.anahtar.includes('/') || ilgili(arka)) await arka.ciz();
  if (pencerede && ilgili(pencerede)) await pencerede.ciz();
  document.title = etkin().baslik;
  if (location.hash.includes('/f/')) await yonlendir();
});

/* ── Durum göstergesi ── */

let durumIzi = '';
function durumCiz(s) {
  $('kisiler').hidden = !yonetici();
  const d = $('durum');
  const bekleyen = s.bekleyen ? ` (${s.bekleyen})` : '';
  // Arka plandaki düzenli yoklama göstergeyi yanıp söndürmesin
  if (s.durum === 'esitleniyor' && s.son && !s.bekleyen && d.classList.contains('tamam')) return;
  const [sinif, yazi] = {
    yerel: ['uyari', 'Bu cihazda'],
    bosta: ['', 'Hazır'],
    esitleniyor: ['suruyor', `Eşitleniyor${bekleyen}`],
    tamam: s.bekleyen ? ['suruyor', `Gönderilecek${bekleyen}`] : ['tamam', 'Kayıtlı'],
    cevrimdisi: ['uyari', `Çevrimdışı${bekleyen}`],
    giris: ['hata', 'Giriş gerekli'],
    hata: s.kod === 'GECICI' || s.kod === 'KAPI' ? ['uyari', `Bekliyor${bekleyen}`] : ['hata', `Gönderilemedi${bekleyen}`]
  }[s.durum];
  const iz = JSON.stringify([sinif, yazi, oturum.ben ? benimAdim() : null]);
  if (iz !== durumIzi) { // her bakışta yeniden çizilse o anda basılan düğme çalışmazdı
    durumIzi = iz;
    d.className = `durum ${sinif}`;
    d.replaceChildren(h('span', { class: 'durum-yazi' }, yazi), oturum.ben ? avatar(benimAdim()) : '');
  }
  d.title = s.mesaj || (s.son ? `Son eşitleme: ${tarihSaat(s.son)}` : 'Hesap ve eşitleme');
  if (s.durum === 'esitleniyor') return; // şerit sonucu bekler, yanıp sönmez
  const uyari = s.durum === 'yerel' ? { yazi: 'Ortak kayıt henüz kurulmadı: kayıtlar yalnız bu cihazda.', dugme: 'Nasıl kurulur?', tikla: () => open(KURULUM, '_blank', 'noopener') }
    : s.durum === 'giris' && oturum.ben ? { yazi: 'Oturum kapanmış: kayıtlar bu cihazda bekliyor.', dugme: 'Giriş yap', tikla: girisPenceresi }
      : oturum.ben ? kapiUyarisi(s) : null;
  $('serit').hidden = !uyari;
  if (uyari && $('serit').textContent !== uyari.yazi + (uyari.dugme || '')) $('serit').replaceChildren(h('span', {}, uyari.yazi), uyari.dugme ? h('button', { type: 'button', class: 'btn', onclick: uyari.tikla }, uyari.dugme) : '');
  if (s.durum === 'tamam') resimleriTamamla();
}

/* ── Açılış ── */

const kanal = 'BroadcastChannel' in window ? new BroadcastChannel(AD) : null;
depo.veriDinle((idler) => { tazele(idler); if (kanal) kanal.postMessage(idler); });
if (kanal) kanal.onmessage = (e) => tazele(e.data);
depo.durumDinle(durumCiz);

$('durum').addEventListener('click', hesapPenceresi);
$('kisiler').addEventListener('click', kisilerPenceresi);
addEventListener('hashchange', guvenli(yonlendir));
addEventListener('online', () => depo.esitle());
document.addEventListener('visibilitychange', () => depo.esitle()); // gizlenirken gönder, dönünce al
let sonHareket = Date.now();
const hareket = () => { sonHareket = Date.now(); };
for (const olay of ['pointerdown', 'keydown', 'visibilitychange']) addEventListener(olay, hareket, { capture: true, passive: true });
depo.veriDinle(hareket);
setInterval(() => {
  if (!document.hidden) depo.yokla(BAK_MS * (document.body.dataset.sayfa === 'proje' ? 1 : SEYREK) * (Date.now() - sonHareket > UNUTULDU_MS ? YAVAS : 1));
}, 500);

const dosyaVar = (t) => t && [...t.types].includes('Files');
addEventListener('dragover', (e) => {
  if (!dosyaVar(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.toggle('surukle', !!(etkin() && etkin().birak));
});
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('surukle'); });
addEventListener('drop', (e) => {
  if (!dosyaVar(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.remove('surukle');
  if (etkin() && etkin().birak) etkin().birak([...e.dataTransfer.files]);
});
addEventListener('paste', (e) => {
  const f = [...e.clipboardData.files];
  if (f.length && etkin() && etkin().yapistir && !document.querySelector('dialog[open]')) { e.preventDefault(); etkin().yapistir(f); }
});

/* ── Yeni sürüm: yayınlanınca açık kalmış ekran haber verir, yenilemeye kişi karar verir (yarım yazı kesilmesin) ── */

let sonBakis = Date.now();
async function surumBak() {
  if (document.hidden || Date.now() - sonBakis < SURUM_MS) return;
  sonBakis = Date.now();
  const metin = await fetch('js/surum.js', { cache: 'no-cache' }).then((y) => (y.ok ? y.text() : '')).catch(() => '');
  const [, yayinda] = metin.match(/SURUM = '([^']+)'/) || [];
  $('yeni-surum').hidden = !yayinda || yayinda === SURUM;
}
$('yeni-surum').addEventListener('click', () => location.reload());
document.addEventListener('visibilitychange', surumBak);
setInterval(surumBak, 60000);

history.scrollRestoration = 'manual';
guvenli(async () => {
  if (testModu) document.body.prepend(await testModu.cubuk({ depo, bildir, guvenli, cihaziBosalt }));
  for (const [i, ad] of ['pano', 'onay', 'liste', 'kisiler', 'yardim'].entries()) $('nav').children[i].prepend(simge(ad));
  const olcu = new ResizeObserver(() => sekmeCiz(false));
  for (const e of [$('nav'), ...$('nav').querySelectorAll('a, button')]) olcu.observe(e);
  await ekipAl();
  durumCiz(depo.durum());
  await depo.bekleyenSay();
  await sayiCiz();
  const esitleme = depo.esitle();
  await yonlendir();
  await esitleme;
  if (arka) await arka.ciz();
  if (pencerede) await pencerede.ciz();
  await bildirimTazele();
})();

if (!TEST) localStorage.removeItem('dolfinproje_github'); // ilk sürümün anahtarı
// Tarayıcı yer açmak için gönderilmemiş fotoğrafları silmesin
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Bildirime dokunulunca açık olan uygulama o işe gider
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (TEST || !e.data || !/^#\/[\w/-]*$/.test(e.data.adres)) return;
    document.querySelectorAll('dialog').forEach((d) => d.close());
    location.hash = e.data.adres;
    depo.esitle();
  });
}
