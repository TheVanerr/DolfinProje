/* Dolfin Proje: projeler listesi, proje sayfası (kararlar ve fotoğraflar), veri bağlantısı.
   Adres: #/ · #/p/<proje> · #/p/<proje>/f/<foto>  (telefonun geri tuşu da bu yüzden çalışır) */

import { ara, fotograflar, fotoYolu, kapakFotosu, kararlar, kisaKimlik, kucukYolu, simdi, sonHareket, yeniProje } from './cekirdek.js';
import { uzakDepo } from './github.js';
import { tarayiciYerel } from './yerel.js';
import { depoKur } from './depo.js';
import { bakiciKur, EN_BUYUK, fotoTuru, kucukResim } from './foto.js';
import { boyla, boyutYaz, bugun, gunYaz, h, kisaGun, simge, tarihSaat } from './arac.js';

const VERI_DEPOSU = 'TheVanerr/DolfinProje-veri';
const ANAHTAR = 'dolfinproje_github';
const DOCX_ANAHTARI = 'docx_github'; // DOCX'in ortak anahtarı: aynı sitede durur, izni varsa yeniden anahtar istenmez
const ARALIK_MS = 45000;
const $ = (id) => document.getElementById(id);
const sayfa = $('sayfa');

/* ── Anahtar ── */

const oku = (ad) => { try { return (JSON.parse(localStorage.getItem(ad)) || {}).token || ''; } catch { return ''; } };
const kendiAnahtari = oku(ANAHTAR);
const anahtar = kendiAnahtari || oku(DOCX_ANAHTARI);

const depo = depoKur({
  yerel: tarayiciYerel('dolfinproje'),
  uzak: anahtar ? uzakDepo({ depo: VERI_DEPOSU, anahtar }) : null,
  kilit: navigator.locks ? (fn) => navigator.locks.request('dolfinproje-esitle', fn) : undefined
});

/* ── Bildirim ── */

let bildirimSaati = null;
function bildir(metin, { hata = false, dugme, tikla, sure = hata ? 9000 : 5000 } = {}) {
  const b = $('bildirim');
  b.className = `bildirim${hata ? ' hata' : ''}`;
  b.replaceChildren(h('span', {}, metin));
  if (dugme) b.append(h('button', { type: 'button', class: 'btn', onclick: () => { b.hidden = true; tikla(); } }, dugme));
  b.hidden = false;
  clearTimeout(bildirimSaati);
  if (sure) bildirimSaati = setTimeout(() => { b.hidden = true; }, sure);
}
const hataBildir = (e) => {
  console.error(e);
  bildir(e && e.name === 'QuotaExceededError' ? 'Bu cihazda yer kalmadı, kaydedilemedi.' : (e && e.message) || 'Beklenmeyen hata', { hata: true });
};
/** Olay işleyicisindeki hata sessiz kalmasın */
const guvenli = (fn) => async (...a) => { try { await fn(...a); } catch (e) { hataBildir(e); } };

/* ── Küçük resim adresleri ── */

const adresler = new Map();
function kucukAdres(pid, foto) {
  if (!foto.kucuk) return Promise.resolve(null);
  const yol = kucukYolu(pid, foto);
  if (!adresler.has(yol)) {
    adresler.set(yol, depo.dosya(yol, 'image/jpeg', 100000)
      .then((v) => { if (!v) adresler.delete(yol); return v ? URL.createObjectURL(new Blob([v], { type: 'image/jpeg' })) : null; })
      .catch((e) => { adresler.delete(yol); throw e; }));
  }
  return adresler.get(yol);
}
function resimKoy(kutu, pid, foto) {
  kucukAdres(pid, foto).then((a) => { if (a) kutu.replaceChildren(h('img', { src: a, alt: '' })); }).catch(() => {});
  return kutu;
}

/* ── Projeler ── */

let sorgu = '';

function projeKarti(p, bulunan) {
  const liste = kararlar(p);
  const kapak = kapakFotosu(p);
  const resim = h('div', { class: 'kart-resim' }, simge('resim'));
  if (kapak) resimKoy(resim, p.id, kapak);
  return h('a', { class: 'kart', href: `#/p/${p.id}` }, resim,
    h('div', { class: 'kart-ic' },
      h('div', { class: 'kart-seri' }, p.seriNo),
      h('div', { class: 'kart-model' }, p.model),
      h('div', { class: 'kart-firma' }, p.firma),
      bulunan && h('div', { class: 'kart-bulunan' }, bulunan.metin),
      h('div', { class: 'kart-alt' },
        h('span', {}, `${liste.length} karar · ${fotograflar(p).length} fotoğraf`),
        liste.length ? h('span', { title: 'Son toplantı' }, kisaGun(liste[0].tarih)) : null)));
}

async function listeyiCiz() {
  const hepsi = (await depo.projeler()).sort((a, b) => sonHareket(b).localeCompare(sonHareket(a)));
  const kutu = $('kartlar');
  if (!kutu) return;
  const uyan = hepsi.map((p) => ({ p, s: ara(p, sorgu) })).filter((x) => x.s);
  if (uyan.length) {
    kutu.className = 'kartlar';
    kutu.replaceChildren(...uyan.map((x) => projeKarti(x.p, x.s.karar)));
    return;
  }
  kutu.className = 'bos';
  if (hepsi.length) kutu.replaceChildren(h('strong', {}, 'Sonuç yok'), `“${sorgu}” hiçbir projede ya da kararda geçmiyor.`);
  else if (ilkTur && anahtar) kutu.replaceChildren('Projeler alınıyor…');
  else {
    kutu.replaceChildren(h('strong', {}, 'Henüz proje yok'), 'Seri no, firma ve makine modeliyle ilk projeyi açın.', h('br'),
      h('button', { type: 'button', class: 'btn ana', onclick: () => projePenceresi() }, simge('arti'), 'Yeni proje'));
  }
}

function listeSayfasi() {
  document.title = 'Dolfin Proje';
  sayfa.replaceChildren(
    h('div', { class: 'arac' },
      h('input', { type: 'search', class: 'girdi', value: sorgu, placeholder: 'Proje ya da karar ara', 'aria-label': 'Ara', oninput: (e) => { sorgu = e.target.value; guvenli(listeyiCiz)(); } }),
      h('button', { type: 'button', class: 'btn ana', onclick: () => projePenceresi() }, simge('arti'), 'Yeni proje')),
    h('div', { id: 'kartlar' }));
  return listeyiCiz();
}

/* ── Pencereler ── */

function pencere(icerik) {
  let yazildi = false;
  const d = h('dialog', {
    onclose: () => d.remove(),
    onclick: (e) => { if (e.target === d && !yazildi) d.close(); },
    oninput: () => { yazildi = true; }
  }, icerik);
  $('pencereler').append(d);
  d.showModal();
  return d;
}

function projePenceresi(proje) {
  const alan = (ad, etiket, ek) => h('label', { class: 'alan' }, h('span', {}, etiket),
    h('input', { class: 'girdi', name: ad, value: (proje && proje[ad]) || '', required: true, maxLength: 80, autocomplete: 'off', ...ek }));
  const hata = h('p', { class: 'hata-metni', role: 'alert' });
  let onay = '';
  let d = null;
  const kaydet = guvenli(async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const v = Object.fromEntries(['seriNo', 'firma', 'model'].map((a) => [a, String(f.get(a)).trim()]));
    if (!v.seriNo || !v.firma || !v.model) { hata.textContent = 'Üç alanı da doldurun.'; return; }
    const ayni = (await depo.projeler()).find((p) => p.seriNo === v.seriNo && (!proje || p.id !== proje.id));
    if (ayni && onay !== v.seriNo) {
      onay = v.seriNo;
      hata.textContent = `Bu seri no zaten var: ${ayni.firma} ${ayni.model}. Yine de kaydetmek için bir daha basın.`;
      return;
    }
    if (proje) await depo.projeDegistir(proje.id, (p) => Object.assign(p, v, { guncelleme: simdi() }));
    else {
      const yeni = yeniProje(v);
      await depo.projeEkle(yeni);
      location.hash = `#/p/${yeni.id}`;
    }
    d.close();
  });
  const sil = guvenli(async () => {
    if (!confirm(`${proje.seriNo} ${proje.model} projesi, kararları ve fotoğraflarıyla silinsin mi?`)) return;
    const isaretle = (silindi) => depo.projeDegistir(proje.id, (p) => Object.assign(p, { silindi, guncelleme: simdi() }));
    await isaretle(true);
    d.close();
    location.hash = '#/';
    bildir('Proje silindi', { dugme: 'Geri al', tikla: guvenli(() => isaretle(false)), sure: 10000 });
  });
  d = pencere(h('form', { class: 'pencere', onsubmit: kaydet },
    h('h2', {}, proje ? 'Proje bilgileri' : 'Yeni proje'),
    alan('seriNo', 'Seri no', { autofocus: !proje }), alan('firma', 'Firma adı'), alan('model', 'Makine modeli'), hata,
    h('div', { class: 'pencere-alt' },
      proje && h('button', { type: 'button', class: 'btn sade tehlike solda', onclick: sil }, 'Projeyi sil'),
      h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Vazgeç'),
      h('button', { class: 'btn ana' }, proje ? 'Kaydet' : 'Proje aç'))));
}

function baglantiPenceresi() {
  const s = depo.durum();
  const bagli = anahtar && !s.yetki;
  const hata = h('p', { class: 'hata-metni', role: 'alert' });
  const girdi = h('input', { class: 'girdi', type: 'password', autocomplete: 'off', placeholder: 'github_pat_…', 'aria-label': 'GitHub anahtarı' });
  const yeniAnahtar = 'https://github.com/settings/personal-access-tokens/new?name=DolfinProje&target_name=TheVanerr&expires_in=365&contents=write';
  let d = null;
  const kaydet = async (e) => {
    e.preventDefault();
    const token = girdi.value.trim();
    if (!token) { hata.textContent = 'Anahtarı yapıştırın.'; return; }
    const dugme = e.target.querySelector('.ana');
    dugme.disabled = true;
    hata.textContent = '';
    try {
      await uzakDepo({ depo: VERI_DEPOSU, anahtar: token }).dene();
      localStorage.setItem(ANAHTAR, JSON.stringify({ token }));
      location.reload();
    } catch (x) {
      hata.textContent = x.message;
      dugme.disabled = false;
    }
  };
  const anahtariSil = () => {
    const uyari = s.bekleyen ? `${s.bekleyen} kayıt henüz gönderilmedi, yalnız bu cihazda kalacak. ` : '';
    if (!confirm(`${uyari}Anahtar bu cihazdan silinsin mi?`)) return;
    localStorage.removeItem(ANAHTAR);
    location.reload();
  };
  d = pencere(h('form', { class: 'pencere', onsubmit: kaydet },
    h('h2', {}, 'Veri bağlantısı'),
    bagli
      ? h('p', {}, `Kayıtlar ${VERI_DEPOSU} deposunda.${s.son ? ` Son eşitleme: ${tarihSaat(s.son)}.` : ''}${s.bekleyen ? ` Gönderilmeyi bekleyen: ${s.bekleyen}.` : ''}`)
      : h('p', {}, 'Kayıtların bütün cihazlarda görünmesi için bu cihaza bir kez GitHub anahtarı girin. O zamana kadar kayıtlar yalnız bu tarayıcıda durur.'),
    s.mesaj && h('p', { class: 'hata-metni' }, s.mesaj),
    !bagli && h('ol', {},
      h('li', {}, h('a', { href: yeniAnahtar, target: '_blank', rel: 'noopener' }, 'GitHub anahtar sayfasını açın'), '.'),
      h('li', {}, 'Repository access: ', h('code', {}, 'Only select repositories'), ' → ', h('code', {}, 'DolfinProje-veri'), '.'),
      h('li', {}, 'Permissions: ', h('code', {}, 'Contents'), ' → ', h('code', {}, 'Read and write'), '.'),
      h('li', {}, 'Oluşan anahtarı buraya yapıştırın.')),
    !bagli && girdi, hata,
    h('div', { class: 'pencere-alt' },
      bagli && kendiAnahtari && h('button', { type: 'button', class: 'btn sade tehlike solda', onclick: anahtariSil }, 'Anahtarı sil'),
      h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Kapat'),
      bagli
        ? h('button', { type: 'button', class: 'btn ana', onclick: guvenli(async () => { d.close(); await depo.hatalariSifirla(); await depo.esitle(); }) }, 'Şimdi eşitle')
        : h('button', { class: 'btn ana' }, 'Bağlan'))));
}

/* ── Fotoğraf ekleme, kayıt değiştirme ve silme ── */

const kayitKimligi = (an) => `${an.slice(0, 19).replace(/\D/g, '')}-${kisaKimlik()}`;

async function fotoEkle(pid, dosyalar, kararId = null) {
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
    const foto = {
      id: kayitKimligi(an), ad: d.name, uzanti: tur.uzanti, tip: tur.tip, boyut: d.size,
      en: kucuk ? kucuk.en : null, boy: kucuk ? kucuk.boy : null, kucuk: !!kucuk, kararId, olusturma: an, guncelleme: an
    };
    await depo.dosyaEkle(fotoYolu(pid, foto), veri, foto.tip);
    if (kucuk) await depo.dosyaEkle(kucukYolu(pid, foto), kucuk.veri, 'image/jpeg');
    await depo.projeDegistir(pid, (p) => p.fotograflar.push(foto));
    eklenen += 1;
  }
  if (alinmayan.length) bildir(`Eklenmedi: ${alinmayan.join('; ')}`, { hata: true });
  else if (eklenen) bildir(eklenen === 1 ? 'Fotoğraf kaydedildi' : `${eklenen} fotoğraf kaydedildi`);
}

const kayitDegistir = (pid, liste, id, yama) => depo.projeDegistir(pid, (p) => {
  const k = p[liste].find((x) => x.id === id);
  if (k) Object.assign(k, yama, { guncelleme: simdi() });
});
async function kayitSil(pid, liste, id, ileti) {
  await kayitDegistir(pid, liste, id, { silindi: true });
  bildir(ileti, { dugme: 'Geri al', tikla: guvenli(() => kayitDegistir(pid, liste, id, { silindi: false })), sure: 8000 });
}

/** Telefonda kamera ayrı düğmedir: galeri seçicisi kamerayı göstermeyebilir */
function fotoDugmeleri(alinca, yazi) {
  const secici = (ek) => {
    const g = h('input', { type: 'file', accept: 'image/*,.heic,.heif', hidden: true, ...ek });
    g.addEventListener('change', () => { const f = [...g.files]; g.value = ''; if (f.length) alinca(f); });
    return g;
  };
  const galeri = secici({ multiple: true });
  const kamera = secici({ capture: 'environment' });
  return [galeri, kamera,
    h('button', { type: 'button', class: 'btn dokunmatik', title: 'Fotoğraf çek', 'aria-label': 'Fotoğraf çek', onclick: () => kamera.click() }, simge('kamera')),
    h('button', { type: 'button', class: 'btn', title: 'Fotoğraf seç', 'aria-label': 'Fotoğraf seç', onclick: () => galeri.click() }, simge('resim'), yazi)];
}

/* ── Proje sayfası ── */

let acikProje = null; // { id, ciz, birak, duzenlenen }

function fotoKutusu(pid, f) {
  return resimKoy(h('a', { class: 'foto', href: `#/p/${pid}/f/${f.id}`, 'aria-label': `Fotoğrafı aç: ${f.ad}` }, h('span', {}, f.kucuk ? '' : f.ad)), pid, f);
}

function kararSatiri(p, k) {
  const ekli = fotograflar(p).filter((f) => f.kararId === k.id).reverse();
  const satir = h('div', { class: 'karar' },
    h('div', { class: 'karar-metin' }, k.metin),
    h('button', { type: 'button', class: 'simge-btn', title: 'Düzenle', 'aria-label': 'Kararı düzenle', onclick: () => kararDuzenle(p.id, k, satir) }, simge('kalem')),
    ekli.length > 0 && h('div', { class: 'karar-foto' }, ekli.map((f) => fotoKutusu(p.id, f))));
  return satir;
}

function kararDuzenle(pid, k, satir) {
  const acik = acikProje;
  if (acik.duzenlenen) { acik.duzenlenen.focus(); return; }
  const metin = h('textarea', { class: 'girdi', 'aria-label': 'Karar', oninput: () => boyla(metin) });
  metin.value = k.metin;
  const gun = h('input', { type: 'date', class: 'girdi gun', value: k.tarih, 'aria-label': 'Toplantı tarihi' });
  const bitir = async () => { acik.duzenlenen = null; if (acikProje === acik) await acik.ciz(); };
  const kaydet = guvenli(async () => {
    if (!metin.value.trim() || !gun.value) { metin.focus(); return; }
    await kayitDegistir(pid, 'kararlar', k.id, { metin: metin.value.trim(), tarih: gun.value });
    await bitir();
  });
  acik.duzenlenen = metin;
  satir.className = 'karar yazilan';
  satir.replaceChildren(metin, h('div', { class: 'yaz-alt' }, gun,
    h('button', { type: 'button', class: 'btn sade tehlike', onclick: guvenli(async () => { await kayitSil(pid, 'kararlar', k.id, 'Karar silindi'); await bitir(); }) }, 'Sil'),
    h('button', { type: 'button', class: 'btn sagda', onclick: guvenli(bitir) }, 'Vazgeç'),
    h('button', { type: 'button', class: 'btn ana', onclick: kaydet }, 'Kaydet')));
  metin.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) kaydet(); });
  boyla(metin);
  metin.focus();
}

/** Yeni karar kutusu. Yazılan metin cihazda taslak olarak durur, sayfa kapansa da kaybolmaz */
function kararKutusu(pid) {
  const TASLAK = `dolfinproje_taslak_${pid}`;
  let fotolar = [];
  const metin = h('textarea', { class: 'girdi', placeholder: 'Alınan kararı yazın', 'aria-label': 'Yeni karar', oninput: () => { boyla(metin); localStorage.setItem(TASLAK, metin.value); } });
  metin.value = localStorage.getItem(TASLAK) || '';
  const gun = h('input', { type: 'date', class: 'girdi gun', value: bugun(), title: 'Toplantı tarihi', 'aria-label': 'Toplantı tarihi' });
  const serit = h('div', { class: 'yaz-foto' });
  const seritCiz = () => {
    serit.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    serit.replaceChildren(...fotolar.map((f) => h('button', { type: 'button', title: `Çıkar: ${f.name}`, 'aria-label': `Çıkar: ${f.name}`, onclick: () => { fotolar = fotolar.filter((x) => x !== f); seritCiz(); } },
      h('img', { src: URL.createObjectURL(f), alt: f.name }), h('i', {}, '×'))));
  };
  const dugme = h('button', { type: 'button', class: 'btn ana sagda', title: 'Ctrl+Enter' }, 'Kararı kaydet');
  const kaydet = guvenli(async () => {
    const yazi = metin.value.trim();
    if (dugme.disabled) return;
    if (!yazi) { metin.focus(); if (fotolar.length) bildir('Fotoğraf hazır, kararı da yazın.'); return; }
    dugme.disabled = true;
    try {
      const an = simdi();
      const karar = { id: kayitKimligi(an), tarih: gun.value || bugun(), metin: yazi, olusturma: an, guncelleme: an };
      await depo.projeDegistir(pid, (p) => p.kararlar.push(karar));
      const ekli = fotolar;
      fotolar = [];
      metin.value = '';
      localStorage.removeItem(TASLAK);
      boyla(metin);
      seritCiz();
      if (ekli.length) await fotoEkle(pid, ekli, karar.id);
    } finally {
      dugme.disabled = false;
    }
    if (matchMedia('(pointer: fine)').matches) metin.focus(); // telefonda klavye kaydı kapatmasın
  });
  dugme.addEventListener('click', kaydet);
  metin.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) kaydet(); });
  return h('div', { class: 'yaz' }, metin, serit, h('div', { class: 'yaz-alt' }, gun, fotoDugmeleri((f) => { fotolar.push(...f); seritCiz(); }), dugme));
}

function projeYok(id) {
  sayfa.replaceChildren(h('div', { class: 'bos' }, ilkTur && anahtar
    ? 'Proje alınıyor…'
    : [h('strong', {}, 'Proje bulunamadı'), 'Silinmiş ya da bu cihaza henüz gelmemiş olabilir.', h('br'), h('a', { class: 'btn', href: '#/' }, 'Projelere dön')]));
  acikProje = { id, ciz: async () => { if (await depo.proje(id)) await yonlendir(true); } };
}

async function projeSayfasi(id) {
  if (!(await depo.proje(id))) { projeYok(id); return; }
  const ekle = guvenli((dosyalar) => fotoEkle(id, dosyalar));
  const bas = h('div', { class: 'proje-bas' });
  const toplantilar = h('div');
  const izgara = h('div');
  const kararSayi = h('span');
  const fotoSayi = h('span');
  const iki = h('div', { class: 'iki', 'data-sekme': 'kararlar' });
  const sekme = (ad) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(ad === 'kararlar'), onclick: (e) => {
    iki.dataset.sekme = ad;
    for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-selected', String(b === e.currentTarget));
  } });
  const sekmeK = sekme('kararlar');
  const sekmeF = sekme('fotograflar');
  const kutu = kararKutusu(id);
  iki.append(
    h('section', { class: 'karar-bolum', 'aria-label': 'Kararlar' }, h('div', { class: 'bolum-bas' }, h('h2', {}, 'Kararlar', kararSayi)), kutu, toplantilar),
    h('section', { class: 'foto-bolum', 'aria-label': 'Fotoğraflar' }, h('div', { class: 'bolum-bas' }, h('h2', {}, 'Fotoğraflar', fotoSayi), fotoDugmeleri(ekle, 'Ekle')), izgara));
  sayfa.replaceChildren(bas, h('div', { class: 'sekmeler', role: 'tablist' }, sekmeK, sekmeF), iki);
  boyla(kutu.querySelector('textarea'));

  const acik = {
    id,
    birak: ekle,
    duzenlenen: null,
    async ciz() {
      const p = await depo.proje(id);
      if (acikProje !== acik) return;
      if (!p) { location.hash = '#/'; return; }
      document.title = `${p.seriNo} ${p.model} · Dolfin Proje`;
      bas.replaceChildren(
        h('a', { class: 'simge-btn geri', href: '#/', title: 'Projeler', 'aria-label': 'Projelere dön' }, simge('geri')),
        h('div', {}, h('h1', {}, p.seriNo), h('p', {}, `${p.firma} · ${p.model}`)),
        h('button', { type: 'button', class: 'simge-btn duzenle', title: 'Proje bilgilerini düzenle', 'aria-label': 'Proje bilgilerini düzenle', onclick: () => projePenceresi(p) }, simge('kalem')));
      const liste = kararlar(p);
      const fotolar = fotograflar(p);
      kararSayi.textContent = liste.length || '';
      fotoSayi.textContent = fotolar.length || '';
      sekmeK.textContent = `Kararlar ${liste.length || ''}`;
      sekmeF.textContent = `Fotoğraflar ${fotolar.length || ''}`;
      izgara.className = fotolar.length ? 'fotolar' : 'birak';
      izgara.replaceChildren(...(fotolar.length ? fotolar.map((f) => fotoKutusu(id, f)) : ['Fotoğraflar orijinal kalitesinde saklanır. Ekleyin, sürükleyip bırakın ya da yapıştırın.']));
      // Bir karar düzenlenirken başka cihazdan gelen değişiklik yazılanı silmesin
      if (acik.duzenlenen && acik.duzenlenen.isConnected) return;
      const gunler = [...new Set(liste.map((k) => k.tarih))];
      toplantilar.replaceChildren(...gunler.map((gun) => h('section', { class: 'toplanti' },
        h('h3', {}, gunYaz(gun)), liste.filter((k) => k.tarih === gun).map((k) => kararSatiri(p, k)))));
    }
  };
  acikProje = acik;
  await acik.ciz();
}

/* ── Fotoğraf bakıcı ── */

let bakilan = null;
let oncekiAdres = null;
const bakici = bakiciKur($('bakici'), {
  kucukAdres: (f) => kucukAdres(bakilan, f),
  orijinal: (f) => depo.dosya(fotoYolu(bakilan, f), f.tip, f.boyut),
  // Uygulama içinden açıldıysa geri: telefonda geri tuşu fotoğrafa yeniden dönmesin
  kapat: () => (oncekiAdres === `#/p/${bakilan}` ? history.back() : location.replace(`#/p/${bakilan}`)),
  git: (f) => location.replace(`#/p/${bakilan}/f/${f.id}`),
  sil: guvenli(async (f) => {
    const pid = bakilan;
    bakici.kapat();
    await kayitSil(pid, 'fotograflar', f.id, 'Fotoğraf silindi');
  }),
  kapakYap: guvenli(async (f) => {
    await depo.projeDegistir(bakilan, (p) => Object.assign(p, { kapak: f.id, guncelleme: simdi() }));
    bildir('Proje kapağı yapıldı');
  }),
  indir: guvenli(async (f) => {
    const veri = await depo.dosya(fotoYolu(bakilan, f), f.tip, f.boyut);
    if (!veri) throw new Error('Orijinal, eklendiği cihazdan henüz gönderilmedi.');
    const a = h('a', { href: URL.createObjectURL(new Blob([veri], { type: f.tip })), download: f.ad || `${f.id}.${f.uzanti}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  })
});

/* ── Yön ── */

let sonAdres = null;
async function yonlendir(zorla) {
  const adres = location.hash || '#/';
  const [, pid, fid] = adres.match(/^#\/p\/([a-z0-9-]+)(?:\/f\/([a-z0-9-]+))?$/) || [];
  if (adres !== sonAdres) {
    if (sonAdres && !sonAdres.includes('/f/')) oncekiAdres = sonAdres;
    sonAdres = adres;
  }
  if (!pid) {
    bakici.gizle();
    if (acikProje || !$('kartlar')) { acikProje = null; await listeSayfasi(); scrollTo(0, 0); }
    return;
  }
  if (zorla === true || !acikProje || acikProje.id !== pid) { await projeSayfasi(pid); scrollTo(0, 0); }
  const p = await depo.proje(pid);
  const foto = p && fid && fotograflar(p).find((f) => f.id === fid);
  if (!foto) {
    bakici.gizle();
    if (p && fid && !ilkTur) location.replace(`#/p/${pid}`);
    return;
  }
  bakilan = pid;
  await bakici.goster(foto, fotograflar(p), p.kapak === fid);
}

const tazele = guvenli(async (idler) => {
  if (!acikProje) await listeyiCiz();
  else if (idler.includes(acikProje.id)) {
    await acikProje.ciz();
    if (location.hash.includes('/f/')) await yonlendir();
  }
});

/* ── Durum göstergesi ── */

function durumCiz(s) {
  const d = $('durum');
  const bekleyen = s.bekleyen ? ` (${s.bekleyen})` : '';
  // Arka plandaki düzenli yoklama göstergeyi yanıp söndürmesin
  if (s.durum === 'esitleniyor' && s.son && !s.bekleyen && d.classList.contains('tamam')) return;
  const [sinif, yazi] = {
    yerel: ['uyari', 'Bağlı değil'],
    bosta: ['', 'Hazır'],
    esitleniyor: ['suruyor', `Eşitleniyor${bekleyen}`],
    tamam: s.bekleyen ? ['suruyor', `Gönderilecek${bekleyen}`] : ['tamam', 'Kayıtlı'],
    cevrimdisi: ['uyari', `Çevrimdışı${bekleyen}`],
    hata: ['hata', s.yetki ? 'Bağlantı gerekli' : 'Gönderilemedi']
  }[s.durum];
  d.className = `durum ${sinif}`;
  d.textContent = yazi;
  d.title = s.mesaj || (s.son ? `Son eşitleme: ${tarihSaat(s.son)}` : 'Veri bağlantısı');
  const serit = $('serit');
  const uyari = s.durum === 'yerel' ? 'Veri deposuna bağlı değil: kayıtlar yalnız bu cihazda.' : s.yetki ? `${s.mesaj} Yeni kayıtlar yalnız bu cihazda.` : '';
  serit.hidden = !uyari;
  if (uyari) serit.replaceChildren(h('span', {}, uyari), h('button', { type: 'button', class: 'btn', onclick: baglantiPenceresi }, 'Bağlan'));
}

/* ── Açılış ── */

const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('dolfinproje') : null;
depo.veriDinle((idler) => { tazele(idler); if (kanal) kanal.postMessage(idler); });
if (kanal) kanal.onmessage = (e) => tazele(e.data);
depo.durumDinle(durumCiz);

$('durum').addEventListener('click', baglantiPenceresi);
addEventListener('hashchange', () => guvenli(yonlendir)());
addEventListener('online', () => depo.esitle());
document.addEventListener('visibilitychange', () => depo.esitle()); // gizlenirken gönder, dönünce al
setInterval(() => { if (!document.hidden) depo.esitle(); }, ARALIK_MS);

const dosyaVar = (t) => t && [...t.types].includes('Files');
addEventListener('dragover', (e) => {
  if (!dosyaVar(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.toggle('surukle', !!(acikProje && acikProje.birak));
});
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('surukle'); });
addEventListener('drop', (e) => {
  if (!dosyaVar(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.remove('surukle');
  if (acikProje && acikProje.birak) acikProje.birak([...e.dataTransfer.files]);
});
addEventListener('paste', (e) => {
  const f = [...e.clipboardData.files];
  if (f.length && acikProje && acikProje.birak) { e.preventDefault(); acikProje.birak(f); }
});

/** İlk eşitleme bitene kadar boş liste "proje yok" demez */
let ilkTur = true;
guvenli(async () => {
  durumCiz(depo.durum());
  await depo.bekleyenSay();
  const esitleme = depo.esitle();
  await yonlendir();
  await esitleme;
  ilkTur = false;
  if (!acikProje) await listeyiCiz();
  else if (!acikProje.birak) await yonlendir(true);
})();

// Tarayıcı yer açmak için gönderilmemiş fotoğrafları silmesin
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
