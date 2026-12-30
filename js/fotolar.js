/* Fotoğrafların ekranlardaki işleri: küçük resim, ekleme, tam ekran bakıcı */

import { boyutYaz, gunOku, h, simge } from './arac.js';
import { alanYaz, fotograflar, kayitKimligi, simdi, surumDosyalari } from './cekirdek.js';
import { bakiciKur, EN_BUYUK, fotoTuru, kucukResim, pdfMi } from './foto.js';
import { bildir, depo, guvenli, yazabilir } from './baglam.js';
import { eminMisiniz } from './pencere.js';

/* ── Küçük resimler: yalnız ekrana yaklaşan istenir ── */

const adresler = new Map();
export function kucukAdres(pid, foto) {
  const anahtar = `${pid}/${foto.id}`;
  if (!foto.kucuk) return Promise.resolve(null);
  if (!adresler.has(anahtar)) {
    adresler.set(anahtar, depo.kucuk(pid, foto)
      .then((v) => { if (!v) adresler.delete(anahtar); return v ? URL.createObjectURL(new Blob([v], { type: 'image/jpeg' })) : null; })
      .catch((e) => { adresler.delete(anahtar); throw e; }));
  }
  return adresler.get(anahtar);
}

const isler = new WeakMap();
const goz = new IntersectionObserver((girisler) => {
  for (const g of girisler) if (g.isIntersecting) { goz.unobserve(g.target); isler.get(g.target)(); }
}, { rootMargin: '400px' });

const alinamayan = new Map();
/** Alınamayan küçük resimler her eşitlemenin sonunda yeniden istenir */
let sonTamamlama = 0;
export function resimleriTamamla() {
  if (Date.now() - sonTamamlama < 15000) return; // eşitleme birkaç saniyede bir biter, eksik resim o kadar sık istenmez
  sonTamamlama = Date.now();
  for (const [kutu, koy] of [...alinamayan]) {
    alinamayan.delete(kutu);
    if (kutu.isConnected) koy();
  }
}

export function resimKoy(kutu, pid, foto) {
  if (!foto.kucuk) return kutu;
  const koy = () => kucukAdres(pid, foto).catch(() => null).then((a) => {
    if (a) kutu.replaceChildren(h('img', { src: a, alt: '' }));
    else alinamayan.set(kutu, koy);
  });
  if (adresler.has(`${pid}/${foto.id}`)) koy();
  else { isler.set(kutu, koy); goz.observe(kutu); }
  return kutu;
}
const fotoYaz = (pid, id, alanlar) => depo.projeDegistir(pid, (p) => alanYaz(p.fotograflar.find((f) => f.id === id), alanlar));
/** Sorar, siler, geri alma düğmesi gösterir. once: silmeden hemen önce yapılacak */
export const fotoSil = guvenli(async (pid, f, once = () => {}) => {
  if (!await eminMisiniz({ baslik: 'Fotoğraf silinsin mi?', metin: 'Emin misiniz? Fotoğraf projeden ve tutanaktan kalkar.' })) return;
  await once();
  await fotoYaz(pid, f.id, { silindi: true });
  bildir('Fotoğraf silindi', { dugme: 'Geri al', tikla: guvenli(() => fotoYaz(pid, f.id, { silindi: false })), sure: 8000 });
});
/** Fotoğrafın köşesindeki silme düğmesi; yazma yetkisi yoksa çizilmez */
export const fotoSilDugmesi = (pid, f) => yazabilir() && h('button', { type: 'button', class: 'foto-sil', title: 'Fotoğrafı sil', 'aria-label': `Fotoğrafı sil: ${f.ad}`, onclick: () => fotoSil(pid, f) }, simge('sil'));
/** altYazi: fotoğrafın eklendiği kaydın yazısı */
export const fotoKutusu = (pid, f, altYazi) => h('div', { class: 'foto-kutu' }, resimKoy(h('a', { class: 'foto', href: `#/p/${pid}/f/${f.id}`, 'aria-label': `Fotoğrafı aç: ${f.ad}` }, h('span', {}, f.kucuk ? '' : f.ad)), pid, f), fotoSilDugmesi(pid, f), altYazi && h('p', { class: 'foto-ad' }, altYazi));

/** Kayda bağlı olmayan fotoğrafın toplantısı eklendiği gündür */
export const fotoGunu = (f) => gunOku(new Date(f.olusturma));

/* ── Ekleme ── */

export async function fotoEkle(pid, dosyalar, kararId = null) {
  const alinmayan = [];
  let eklenen = 0;
  for (const [i, d] of dosyalar.entries()) {
    const tur = fotoTuru(d);
    if (!tur) { alinmayan.push(`${d.name}: fotoğraf değil`); continue; }
    if (d.size > EN_BUYUK) { alinmayan.push(`${d.name}: ${boyutYaz(d.size)}, en çok ${boyutYaz(EN_BUYUK)}`); continue; }
    bildir(`Fotoğraf kaydediliyor… ${i + 1}/${dosyalar.length}`, { sure: 0 });
    const veri = await d.arrayBuffer();
    const kucuk = await kucukResim(d);
    const an = simdi();
    await depo.fotoEkle(pid, {
      id: kayitKimligi(an), ad: d.name, uzanti: tur.uzanti, tip: tur.tip, boyut: d.size,
      en: kucuk ? kucuk.en : null, boy: kucuk ? kucuk.boy : null, kucuk: !!kucuk, kararId, olusturma: an
    }, veri, kucuk && kucuk.veri);
    eklenen += 1;
  }
  if (alinmayan.length) bildir(`Eklenmedi: ${alinmayan.join('; ')}`, { hata: true });
  else if (eklenen) bildir(eklenen === 1 ? 'Fotoğraf kaydedildi' : `${eklenen} fotoğraf kaydedildi`);
}

/** Telefonda kamera ayrı düğmedir: galeri seçicisi kamerayı göstermeyebilir */
export function fotoDugmeleri(alinca, yazi) {
  const secici = (ek) => {
    const g = h('input', { type: 'file', accept: 'image/*,.heic,.heif', hidden: true, ...ek });
    g.addEventListener('change', () => { const f = [...g.files]; g.value = ''; if (f.length) alinca(f); });
    return g;
  };
  const galeri = secici({ multiple: true });
  const kamera = secici({ capture: 'environment' });
  return [galeri, kamera,
    h('button', { type: 'button', class: 'btn dokunmatik', title: 'Fotoğraf çek', 'aria-label': 'Fotoğraf çek', onclick: () => kamera.click() }, simge('kamera')),
    h('button', { type: 'button', class: 'btn foto-sec', title: 'Fotoğraf seç', 'aria-label': 'Fotoğraf seç', onclick: () => galeri.click() }, simge('resim'), yazi)];
}

export const orijinalIndir = guvenli(async (pid, f) => {
  const veri = await depo.orijinal(pid, f);
  if (!veri) throw new Error('Orijinal, eklendiği cihazdan henüz gönderilmedi.');
  const a = h('a', { href: URL.createObjectURL(new Blob([veri], { type: f.tip })), download: f.ad || `${f.id}.${f.uzanti}` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
});

/* ── Bakıcı ── */

let bakilan = null; // proje kimliği
let geriVar = false;
// Uygulama içinden açıldıysa geri: telefonda geri tuşu fotoğrafa yeniden dönmesin
const bakiciKapan = () => (geriVar ? history.back() : location.replace(`#/p/${bakilan}`));

const bakici = bakiciKur(document.getElementById('bakici'), {
  yazabilir,
  kucukAdres: (f) => kucukAdres(bakilan, f),
  orijinal: (f, ilerleme) => depo.orijinal(bakilan, f, ilerleme),
  kapat: bakiciKapan,
  git: (f) => location.replace(`#/p/${bakilan}/f/${f.id}`),
  // Adres fotoğraftan ayrılınca silinir: yoksa sayfa olmayan fotoğrafı açmaya çalışır
  sil: (f) => fotoSil(bakilan, f, () => new Promise((tamam) => { addEventListener('hashchange', tamam, { once: true }); bakiciKapan(); })),
  kapakYap: guvenli(async (f) => {
    await depo.projeDegistir(bakilan, (p) => alanYaz(p, { kapak: f.id }));
    bildir('Proje kapağı yapıldı');
  }),
  indir: (f) => orijinalIndir(bakilan, f)
});

export const bakiciKapat = () => bakici.gizle();
/** @param projeden proje sayfasından gelindi: kapatınca geri gidilir. @returns fotoğraf bulunduysa true */
export function bakiciAc(proje, fid, projeden) {
  const { surum } = proje.fotograflar.find((f) => f.id === fid) || {};
  const liste = surum ? surumDosyalari(proje, { id: surum }).filter((f) => !pdfMi(f)) : fotograflar(proje); // onay dosyası kendi sürümünün resimleriyle
  const foto = liste.find((f) => f.id === fid);
  if (!foto) return false;
  bakilan = proje.id;
  geriVar = projeden;
  bakici.goster(foto, liste, proje.kapak === fid);
  return true;
}
