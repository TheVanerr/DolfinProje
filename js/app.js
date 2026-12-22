/* Dolfin Proje: yön, durum göstergesi, açılış.
   Adres: #/ · #/acik · #/benim (açık işlerde "Benim işlerim") · #/yeni (yeni proje) · #/paylas (paylaşılan fotoğraf) · #/yardim · #/p/<proje> · #/p/<proje>/k/<karar> · #/p/<proje>/f/<foto> · #/p/<proje>/t/<gün>
   (telefonun geri tuşu bu yüzden çalışır) */

import { avatar, bugun, h, simge, tarihSaat } from './arac.js';
import { acikIsler, EKIP, gecikti } from './cekirdek.js';
import { acilisIletisi, benimAdim, depo, ekipAl, guvenli, ilkEsitleme, bildir, cihaziBosalt, kapili, oturum, testModu, yazabilir, yonetici } from './baglam.js';
import { bildirimTazele } from './bildirimler.js';
import { bakiciAc, bakiciKapat, resimleriTamamla } from './fotolar.js';
import { girisFormu } from './giris.js';
import { acikSayfasi, benimIslerim, listeSayfasi } from './liste.js';
import { AD, TEST } from './ortam.js';
import { paylasSayfasi } from './paylas.js';
import { girisPenceresi, hesapPenceresi, kapiPenceresi, kapiUyarisi, kisilerPenceresi, KURULUM, projePenceresi } from './pencere.js';
import { projeSayfasi } from './proje.js';
import { SURUM } from './surum.js';
import { tutanakSayfasi } from './tutanak.js';
import { yardimSayfasi } from './yardim.js';
import { simgeSayisi } from './yukle.js';

/* Toplantıda birkaç kişi birlikte yazar: proje açıkken sık, öteki sayfalarda seyrek bakılır */
const ARALIK_MS = 15000;
const SEYREK = 3;
const SURUM_MS = 5 * 60000;
const $ = (id) => document.getElementById(id);

/* ── Yön ── */

let sayfa = null;
let oncekiAdres = ''; // fotoğraf açılmadan önceki adres
const kaydirma = new Map();

function girisSayfasi() {
  document.body.dataset.sayfa = 'giris';
  document.title = 'Giriş · Dolfin Proje';
  $('sayfa').replaceChildren(h('div', { class: 'giris' }, h('div', { class: 'giris-ust' }, h('img', { src: 'assets/dolfin.png', alt: '' }), h('p', {}, 'Toplantılar, kararlar ve işler tek yerde.')), girisFormu({
    ileti: acilisIletisi(),
    tamam: guvenli(async () => {
      const esitleme = depo.esitle();
      await yonlendir();
      await esitleme;
      await sayfa.ciz();
      if (depo.durum().kod === 'GITHUB' && oturum.ben.y === 'yonetici') kapiPenceresi(); // ilk kurulum
    })
  })));
}

async function yonlendir() {
  if (kapili && !oturum.ben) { girisSayfasi(); return; }
  const benim = location.hash === '#/benim'; // bildirimden gelinir
  if (benim) { benimIslerim(); history.replaceState(null, '', '#/acik'); }
  const adres = location.hash || '#/';
  const [, pid, tur, kid] = adres.match(/^#\/p\/([a-z0-9-]+)(?:\/([fkt])\/([A-Za-z0-9-]+))?$/) || [];
  if (tur !== 'f') oncekiAdres = adres;
  const anahtar = tur === 't' ? `${pid}/${kid}` : pid || ({ '#/acik': 'acik', '#/paylas': 'paylas', '#/yardim': 'yardim' }[adres] || 'liste');
  const yeni = !sayfa || sayfa.anahtar !== anahtar;
  if (yeni) {
    if (sayfa) {
      kaydirma.set(sayfa.anahtar, scrollY);
      sayfa.kapandi = true;
    }
    sayfa = tur === 't' ? tutanakSayfasi($('sayfa'), pid, kid) : pid ? projeSayfasi($('sayfa'), pid) : anahtar === 'acik' ? acikSayfasi($('sayfa')) : anahtar === 'paylas' ? paylasSayfasi($('sayfa')) : anahtar === 'yardim' ? yardimSayfasi($('sayfa')) : listeSayfasi($('sayfa'));
    document.body.dataset.sayfa = tur === 't' ? 'tutanak' : pid ? 'proje' : anahtar;
    for (const a of $('nav').querySelectorAll('a')) a.setAttribute('aria-current', a.hash === (pid ? '#/' : adres) ? 'page' : 'false');
  }
  if (tur === 'k') {
    sayfa.vurgula(kid);
    // Bağlantı bir kez kaydırır: fotoğraftan geri dönünce yeniden karara atlamasın
    oncekiAdres = `#/p/${pid}`;
    history.replaceState(null, '', oncekiAdres);
  }
  const bu = sayfa;
  if (yeni || benim || tur === 'k') await bu.ciz();
  if (bu.kapandi) return;
  document.title = bu.baslik;
  if (yeni && tur !== 'k') scrollTo(0, pid ? 0 : kaydirma.get(anahtar) || 0);
  if (adres === '#/yeni') { // ana ekran kısayolu
    history.replaceState(null, '', '#/');
    if (yazabilir()) projePenceresi();
  }
  if (tur !== 'f') { bakiciKapat(); return; }
  const p = await depo.proje(pid);
  if (bu.kapandi || location.hash !== adres) return;
  if (!(p && bakiciAc(p, kid, oncekiAdres === `#/p/${pid}`))) {
    bakiciKapat();
    if (p && !ilkEsitleme()) location.replace(`#/p/${pid}`);
  }
}

async function sayiCiz() {
  const acik = acikIsler(await depo.projeler()).flatMap((g) => g.kararlar);
  const geciken = acik.filter((k) => gecikti(k, bugun())).length;
  simgeSayisi(geciken);
  $('acik-sayi').textContent = acik.length || '';
  $('acik-sayi').className = geciken ? 'gec' : ''; // kırmızı yalnız geciken varken
}

const tazele = guvenli(async (idler) => {
  const ekipDegisti = idler.includes(EKIP);
  if (ekipDegisti) { await ekipAl(); durumCiz(depo.durum()); }
  await sayiCiz();
  if (!sayfa || (!ekipDegisti && location.hash.startsWith('#/p/') && !idler.includes(sayfa.anahtar.split('/')[0]))) return;
  await sayfa.ciz();
  document.title = sayfa.baslik;
  if (location.hash.includes('/f/')) await yonlendir();
});

/* ── Durum göstergesi ── */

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
  d.className = `durum ${sinif}`;
  d.replaceChildren(h('span', { class: 'durum-yazi' }, yazi), oturum.ben ? avatar(benimAdim()) : '');
  d.title = s.mesaj || (s.son ? `Son eşitleme: ${tarihSaat(s.son)}` : 'Hesap ve eşitleme');
  if (s.durum === 'esitleniyor') return; // şerit sonucu bekler, yanıp sönmez
  const uyari = s.durum === 'yerel' ? { yazi: 'Ortak kayıt henüz kurulmadı: kayıtlar yalnız bu cihazda.', dugme: 'Nasıl kurulur?', tikla: () => open(KURULUM, '_blank', 'noopener') }
    : s.durum === 'giris' && oturum.ben ? { yazi: 'Oturum kapanmış: kayıtlar bu cihazda bekliyor.', dugme: 'Giriş yap', tikla: girisPenceresi }
      : oturum.ben ? kapiUyarisi(s) : null;
  $('serit').hidden = !uyari;
  if (uyari) $('serit').replaceChildren(h('span', {}, uyari.yazi), uyari.dugme ? h('button', { type: 'button', class: 'btn', onclick: uyari.tikla }, uyari.dugme) : '');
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
let tur = 0;
setInterval(() => { tur += 1; if (!document.hidden && (document.body.dataset.sayfa === 'proje' || tur % SEYREK === 0)) depo.esitle(); }, ARALIK_MS);

const dosyaVar = (t) => t && [...t.types].includes('Files');
addEventListener('dragover', (e) => {
  if (!dosyaVar(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.toggle('surukle', !!(sayfa && sayfa.birak));
});
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('surukle'); });
addEventListener('drop', (e) => {
  if (!dosyaVar(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.remove('surukle');
  if (sayfa && sayfa.birak) sayfa.birak([...e.dataTransfer.files]);
});
addEventListener('paste', (e) => {
  const f = [...e.clipboardData.files];
  if (f.length && sayfa && sayfa.yapistir && !document.querySelector('dialog[open]')) { e.preventDefault(); sayfa.yapistir(f); }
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
  for (const [i, ad] of ['pano', 'liste', 'kisiler', 'yardim'].entries()) $('nav').children[i].prepend(simge(ad));
  await ekipAl();
  durumCiz(depo.durum());
  await depo.bekleyenSay();
  await sayiCiz();
  const esitleme = depo.esitle();
  await yonlendir();
  await esitleme;
  if (sayfa) await sayfa.ciz();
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
