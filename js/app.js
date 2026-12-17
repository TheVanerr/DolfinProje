/* Dolfin Proje: yön, durum göstergesi, açılış.
   Adres: #/ · #/acik · #/p/<proje> · #/p/<proje>/k/<karar> · #/p/<proje>/f/<foto>  (telefonun geri tuşu bu yüzden çalışır) */

import { bugun, h, tarihSaat } from './arac.js';
import { acikKararlar, gecikti } from './cekirdek.js';
import { acilisIletisi, cihaziBosalt, depo, guvenli, ilkEsitleme, kapili, oturum } from './baglam.js';
import { bakiciAc, bakiciKapat, resimleriTamamla } from './fotolar.js';
import { girisFormu } from './giris.js';
import { acikSayfasi, listeSayfasi } from './liste.js';
import { girisPenceresi, hesapPenceresi, kapiPenceresi, kapiUyarisi } from './pencere.js';
import { projeSayfasi } from './proje.js';

const ARALIK_MS = 45000;
const $ = (id) => document.getElementById(id);

/* ── Yön ── */

let sayfa = null;
let oncekiAdres = ''; // fotoğraf açılmadan önceki adres
const kaydirma = new Map();

function girisSayfasi() {
  document.body.dataset.sayfa = 'giris';
  document.title = 'Giriş · Dolfin Proje';
  $('sayfa').replaceChildren(h('div', { class: 'giris' }, girisFormu({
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
  const adres = location.hash || '#/';
  const [, pid, tur, kid] = adres.match(/^#\/p\/([a-z0-9-]+)(?:\/([fk])\/([A-Za-z0-9-]+))?$/) || [];
  if (tur !== 'f') oncekiAdres = adres;
  const anahtar = pid || (adres === '#/acik' ? 'acik' : 'liste');
  const yeni = !sayfa || sayfa.anahtar !== anahtar;
  if (yeni) {
    if (sayfa) {
      kaydirma.set(sayfa.anahtar, scrollY);
      sayfa.kapandi = true;
    }
    sayfa = pid ? projeSayfasi($('sayfa'), pid) : anahtar === 'acik' ? acikSayfasi($('sayfa')) : listeSayfasi($('sayfa'));
    document.body.dataset.sayfa = pid ? 'proje' : anahtar;
    for (const a of $('nav').children) a.setAttribute('aria-current', a.hash === (pid ? '#/' : adres) ? 'page' : 'false');
  }
  if (tur === 'k') {
    sayfa.vurgula(kid);
    // Bağlantı bir kez kaydırır: fotoğraftan geri dönünce yeniden karara atlamasın
    oncekiAdres = `#/p/${pid}`;
    history.replaceState(null, '', oncekiAdres);
  }
  const bu = sayfa;
  if (yeni || tur === 'k') await bu.ciz();
  if (bu.kapandi) return;
  document.title = bu.baslik;
  if (yeni && tur !== 'k') scrollTo(0, pid ? 0 : kaydirma.get(anahtar) || 0);
  if (tur !== 'f') { bakiciKapat(); return; }
  const p = await depo.proje(pid);
  if (bu.kapandi || location.hash !== adres) return;
  if (!(p && bakiciAc(p, kid, oncekiAdres === `#/p/${pid}`))) {
    bakiciKapat();
    if (p && !ilkEsitleme()) location.replace(`#/p/${pid}`);
  }
}

async function sayiCiz() {
  const acik = acikKararlar(await depo.projeler()).flatMap((g) => g.kararlar);
  $('acik-sayi').textContent = acik.length || '';
  $('acik-sayi').className = acik.some((k) => gecikti(k, bugun())) ? 'gec' : ''; // kırmızı yalnız geciken varken
}

const tazele = guvenli(async (idler) => {
  await sayiCiz();
  if (!sayfa || (document.body.dataset.sayfa === 'proje' && !idler.includes(sayfa.anahtar))) return;
  await sayfa.ciz();
  document.title = sayfa.baslik;
  if (location.hash.includes('/f/')) await yonlendir();
});

/* ── Durum göstergesi ── */

function durumCiz(s) {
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
  d.textContent = yazi;
  d.title = s.mesaj || (s.son ? `Son eşitleme: ${tarihSaat(s.son)}` : 'Hesap ve eşitleme');
  if (s.kod === 'KALDIRILDI') { guvenli(cihaziBosalt)('Bu adresin erişimi kaldırılmış. Bu cihazdaki kayıtlar silindi.'); return; }
  if (s.durum === 'esitleniyor') return; // şerit sonucu bekler, yanıp sönmez
  const uyari = s.durum === 'yerel' ? { yazi: 'Ortak kayıt henüz kurulmadı: kayıtlar yalnız bu cihazda.' }
    : s.durum === 'giris' && oturum.ben ? { yazi: 'Oturum kapanmış: kayıtlar bu cihazda bekliyor.', dugme: 'Giriş yap', tikla: girisPenceresi }
      : oturum.ben ? kapiUyarisi(s) : null;
  $('serit').hidden = !uyari;
  if (uyari) $('serit').replaceChildren(h('span', {}, uyari.yazi), uyari.dugme ? h('button', { type: 'button', class: 'btn', onclick: uyari.tikla }, uyari.dugme) : '');
  if (s.durum === 'tamam') resimleriTamamla();
}

/* ── Açılış ── */

const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('dolfinproje') : null;
depo.veriDinle((idler) => { tazele(idler); if (kanal) kanal.postMessage(idler); });
if (kanal) kanal.onmessage = (e) => tazele(e.data);
depo.durumDinle(durumCiz);

$('durum').addEventListener('click', hesapPenceresi);
addEventListener('hashchange', guvenli(yonlendir));
addEventListener('online', () => depo.esitle());
document.addEventListener('visibilitychange', () => depo.esitle()); // gizlenirken gönder, dönünce al
setInterval(() => { if (!document.hidden) depo.esitle(); }, ARALIK_MS);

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
  if (f.length && sayfa && sayfa.birak) { e.preventDefault(); sayfa.birak(f); }
});

history.scrollRestoration = 'manual';
guvenli(async () => {
  durumCiz(depo.durum());
  await depo.bekleyenSay();
  await sayiCiz();
  const esitleme = depo.esitle();
  await yonlendir();
  await esitleme;
  if (sayfa) await sayfa.ciz();
})();

localStorage.removeItem('dolfinproje_github'); // ilk sürümün anahtarı
// Tarayıcı yer açmak için gönderilmemiş fotoğrafları silmesin
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
