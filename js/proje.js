/* Proje penceresi: solda proje ve toplantı günleri; sağda seçili toplantı, bütün kararlar, fotoğraflar ve onaylar (js/onay.js).
   Yazma kutusu istenince açılır: önce okunur (kullanıcı kararı: ekran iş takibi değil, konuşulanların kaydıdır) */

import { avatarlar, boyla, bugun, gunAdi, gunOku, gunYaz, h, simge, yaprak } from './arac.js';
import { acikIsler, adlar, fotograflar, kapakFotosu, kararlar, katilanlar, kayitKimligi, modelinKararlari, simdi, sorumlular, tekAdlar, toplantiGunleri, toplantiSaati, toplantiSil, toplantiYaz, turu } from './cekirdek.js';
import { bildir, depo, ekip, guvenli, ilkEsitleme, kisiAdi, oturum, yazabilir } from './baglam.js';
import { fotoDugmeleri, fotoEkle, fotoGunu, fotoKutusu, resimKoy } from './fotolar.js';
import { kisiSecici } from './kisisec.js';
import { kararBilgisi, kararYaz, tik, toplantiPaylas, TURLER, yazanAdi } from './karar.js';
import { onayBolumu, onayTuru } from './onay.js';
import { AD } from './ortam.js';
import { cumleyleSil, projePenceresi } from './pencere.js';
import { dikte, sesVar } from './ses.js';
import { takvimAc, tarihAlani } from './takvim.js';
import { uyanikTut } from './yukle.js';

/** Ekip boşsa giriş listesindeki adlar seçilir */
const ekipAdlari = () => (ekip.length ? ekip.map((u) => u.ad) : (oturum.kisiler || []).filter((k) => !k.p).map((k) => k.a));
/** Seçilebilecekler: önce ekip, sonra bu projede adı geçen ötekiler (ör. müşteri). Sıra değişmez: düğmeler dokununca yer değiştirmesin */
const bilinenAdlar = (p) => tekAdlar([...ekipAdlari(), ...(p.toplantilar || []).flatMap((t) => katilanlar(p, t.id)), ...kararlar(p).flatMap(sorumlular)]);

const TERMINLER = [[1, 'Yarın'], [7, '1 hafta'], [14, '2 hafta'], [30, '1 ay']];
const gunSonra = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return gunOku(d); };

/** Tür seçimi ve yalnız işte görünen sorumlu ile termin */
export function turAlanlari(k, degisince = () => {}) {
  let tur = turu(k);
  let sorumlu = adlar(k.sorumlu);
  let bilinen = ekipAdlari();
  const secici = kisiSecici({ yazi: 'Sorumlu', degisti: (fn) => { sorumlu = fn(sorumlu); kisiCiz(); } });
  const kisiCiz = () => secici.ciz(bilinen, sorumlu);
  const termin = tarihAlani({ value: k.termin, etiket: 'Termin', bos: 'Başka tarih', kaldir: true, degisti: () => terminCiz() });
  const hizli = TERMINLER.map(([n, yazi]) => h('button', { type: 'button', class: 'cip', onclick: () => { termin.value = termin.value === gunSonra(n) ? '' : gunSonra(n); terminCiz(); } }, h('b', {}, yazi)));
  const terminCiz = () => hizli.forEach((b, i) => b.setAttribute('aria-pressed', String(termin.value === gunSonra(TERMINLER[i][0]))));
  terminCiz();
  kisiCiz();
  const ek = h('div', { class: 'ek-alanlar' }, h('div', { class: 'alan' }, h('span', {}, 'Sorumlu'), secici.kutu),
    h('div', { class: 'alan' }, h('span', {}, 'Termin'), h('div', { class: 'cipler' }, hizli, termin.kutu)));
  const sec = h('div', { class: 'tur-sec', role: 'group', 'aria-label': 'Kaydın türü' }, Object.entries(TURLER).map(([ad, yazi]) => h('button', {
    type: 'button', 'data-tur': ad, onclick: () => { tur = ad; ciz(); degisince(tur); }
  }, simge(ad === 'is' ? 'tik' : ad), yazi)));
  function ciz() {
    for (const b of sec.children) b.setAttribute('aria-pressed', String(b.dataset.tur === tur));
    ek.hidden = tur !== 'is';
  }
  ciz();
  return {
    sec, ek,
    oku: () => ({ tur, sorumlu: (tur === 'is' && sorumlu.join(', ')) || null, termin: (tur === 'is' && termin.value) || null }),
    bosalt: () => { sorumlu = []; termin.value = ''; kisiCiz(); terminCiz(); },
    adlar: (l) => { bilinen = l; kisiCiz(); }
  };
}

/** Bilgisayarda Enter kaydeder, Shift+Enter alt satıra geçer; telefonda Enter alt satırdır, düğmeyle kaydedilir */
export const enterKaydet = (fn) => (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
  if (e.ctrlKey || e.metaKey || matchMedia('(pointer: fine)').matches) { e.preventDefault(); fn(); }
};

/** Sesle yazma düğmesi ve dinlerken görünen satır */
function sesle(alan, degisti, kaydet) {
  const yazi = h('span', {}, 'Sesle yaz');
  const dugme = h('button', { type: 'button', class: 'btn mikrofon', 'aria-pressed': 'false', title: 'Konuşun, yazıya çevrilsin', 'aria-label': 'Sesle yaz', hidden: !sesVar, onclick: () => ses.degistir() }, simge('mikrofon'), yazi);
  const bilgi = h('p', { class: 'dinliyor', role: 'status', hidden: true }, h('i'), 'Dinliyor, konuşun. ', h('span', {}, '“Virgül”, “nokta”, “yeni satır” yazılır; “kaydet” deyince kaydedilir.'));
  const ses = dikte({ alan, degisti, kaydet, bildir: (m, hata) => bildir(m, { hata, sure: 9000 }), durum: (acik) => {
    dugme.setAttribute('aria-pressed', String(acik));
    yazi.textContent = acik ? 'Durdur' : 'Sesle yaz';
    bilgi.hidden = !acik;
  } });
  return { dugme, bilgi, duraklat: ses.duraklat, surdur: ses.surdur, kapat: ses.kapat };
}

let sonTur = 'not'; // art arda aynı tür yazılır: seçim projeden projeye de kalır

const taslakAdi = (pid) => `${AD}_taslak_${pid}`;

/** Yazma kutusu. Hangi toplantıya yazıldığını sayfa söyler (tazele), kutudan değiştirilen gün gunSec ile sayfaya gider.
    Yazılan metin cihazda taslak olarak durur, pencere kapansa da kaybolmaz */
function toplantiKutusu(pid, { gunSec, kapat }) {
  const TASLAK = taslakAdi(pid);
  let fotolar = [];
  let proje = null;
  let acilisGunu = bugun();
  let gun = acilisGunu;
  const gunTazele = () => { // pencere ertesi güne açık kalmış olabilir
    if (acilisGunu === bugun()) return;
    const eski = acilisGunu;
    acilisGunu = bugun();
    if (gun === eski) { gun = acilisGunu; gunSec(gun); }
  };

  /* Tarih, ardından saat */
  const zamanAc = (adim) => (e) => proje && takvimAc({
    baslik: 'Toplantı zamanı', gun, adim, yer: e.currentTarget, isaretli: toplantiGunleri(proje), saatOku: (g) => toplantiSaati(proje, g),
    secildi: guvenli(async (s) => {
      gun = s.gun;
      if (s.saat !== toplantiSaati(proje, gun)) await depo.projeDegistir(pid, (p) => toplantiYaz(p, s.gun, { saat: s.saat || null }));
      await gunSec(gun);
    })
  });
  const gunYazi = h('span');
  const saatYazi = h('span');
  const gunBtn = h('button', { type: 'button', class: 'btn tarih secili', title: 'Toplantı tarihi', onclick: zamanAc('gun') }, simge('takvim'), gunYazi);
  const saatBtn = h('button', { type: 'button', class: 'btn tarih', title: 'Toplantı saati', onclick: zamanAc('saat') }, simge('saat'), saatYazi);
  function zamanCiz() {
    const saat = toplantiSaati(proje, gun);
    gunYazi.textContent = gunAdi(gun);
    saatYazi.textContent = saat || 'Saat seç';
    saatBtn.classList.toggle('secili', !!saat);
  }

  /* Katılanlar */
  const ozet = h('span', { class: 'katilan-ozet' });
  const katilanYaz = guvenli((degistir) => depo.projeDegistir(pid, (p) => {
    const g = gun;
    toplantiYaz(p, g, { katilanlar: degistir(katilanlar(p, g)).join(', ') || null });
  }));
  const secici = kisiSecici({ buyuk: true, herkes: true, yazi: 'Katılanlar', degisti: katilanYaz });
  function katilanCiz() {
    if (!proje) return;
    zamanCiz();
    const var_ = katilanlar(proje, gun);
    ozet.textContent = var_.length ? `${var_.length} kişi` : 'seçin';
    ozet.classList.toggle('yok', !var_.length);
    const bilinen = bilinenAdlar(proje);
    secici.ciz(bilinen, var_, ekipAdlari());
    alan.adlar(bilinen);
  }

  /* Yazı, tür, fotoğraf */
  const metin = h('textarea', { class: 'girdi', 'aria-label': 'Yeni kayıt', oninput: () => yazildi() });
  const yazildi = () => { boyla(metin); localStorage.setItem(TASLAK, metin.value); };
  metin.value = localStorage.getItem(TASLAK) || '';
  const ipucu = (tur) => { metin.placeholder = { not: 'Konuşulanı yazın', karar: 'Alınan kararı yazın', is: 'Yapılacak işi yazın' }[tur]; };
  const alan = turAlanlari({ tur: sonTur }, (tur) => { sonTur = tur; ipucu(tur); if (matchMedia('(pointer: fine)').matches) metin.focus(); });
  ipucu(sonTur);
  const serit = h('div', { class: 'yaz-foto' });
  const seritCiz = () => {
    serit.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    serit.replaceChildren(...fotolar.map((f) => h('button', { type: 'button', title: `Çıkar: ${f.name}`, 'aria-label': `Çıkar: ${f.name}`, onclick: () => { fotolar = fotolar.filter((x) => x !== f); seritCiz(); } },
      h('img', { src: URL.createObjectURL(f), alt: f.name }), h('i', {}, '×'))));
  };
  const fotoAl = (f) => { fotolar.push(...f); seritCiz(); };
  const dugme = h('button', { type: 'button', class: 'btn ana sagda', title: 'Enter' }, 'Kaydet');
  const kaydet = guvenli(async () => {
    if (dugme.disabled) return;
    dugme.disabled = true;
    try {
      await ses.duraklat();
      const yazi = metin.value.trim();
      if (!yazi) { metin.focus(); if (fotolar.length) bildir('Fotoğraf hazır, yanına bir şey de yazın.'); return; }
      const an = simdi();
      const karar = { id: kayitKimligi(an), tarih: gun, metin: yazi, ...alan.oku(), olusturma: an };
      await depo.projeDegistir(pid, (p) => p.kararlar.push(karar));
      const ekli = fotolar;
      fotolar = [];
      metin.value = '';
      alan.bosalt();
      localStorage.removeItem(TASLAK);
      boyla(metin);
      seritCiz();
      if (ekli.length) await fotoEkle(pid, ekli, karar.id);
    } finally {
      dugme.disabled = false;
      ses.surdur();
    }
    if (matchMedia('(pointer: fine)').matches) metin.focus(); // telefonda klavye kaydı kapatmasın
  });
  const ses = sesle(metin, yazildi, kaydet);
  dugme.addEventListener('click', kaydet);
  metin.addEventListener('keydown', enterKaydet(kaydet));

  const kutu = h('div', { class: 'yaz', onfocusin: gunTazele, onpointerdown: uyanikTut },
    h('div', { class: 'yaz-bas' }, h('div', { class: 'zaman' }, gunBtn, saatBtn), h('div', { class: 'katilan' }, simge('kisiler'), h('span', {}, 'Katılanlar:'), ozet),
      h('button', { type: 'button', class: 'simge-btn yaz-kapat', title: 'Yazmayı bitir', 'aria-label': 'Yazmayı bitir', onclick: () => { ses.kapat(); kapat(); } }, simge('kapat'))),
    secici.kutu, alan.sec, metin, ses.bilgi, alan.ek, serit,
    h('div', { class: 'yaz-alt' }, ses.dugme, fotoDugmeleri(fotoAl, 'Fotoğraf'), h('span', { class: 'ipucu' }, 'Enter: kaydet · Shift+Enter: alt satır'), dugme));
  return { kutu, fotoAl, tazele(p, g) { proje = p; gun = g; katilanCiz(); }, odakla() { boyla(metin); metin.focus({ preventScroll: true }); } };
}

/** Kayda eklenmiş fotoğraf o kaydın toplantısınındır; ötekiler eklendikleri günün */
const fotoToplantisi = (p, f) => (kararlar(p).find((k) => k.id === f.kararId) || { tarih: fotoGunu(f) }).tarih;
const gunBasligi = (gun) => new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', year: gun.slice(0, 4) === bugun().slice(0, 4) ? undefined : 'numeric' });
const BOLUMLER = [['karar', 'Kararlar'], ['not', 'Konuşulanlar'], ['is', 'Yapılacaklar']];
const SEKMELER = [['toplanti', 'Toplantı'], ['kararlar', 'Bütün kararlar', 'Kararlar'], ['fotograflar', 'Fotoğraflar'], ['onaylar', 'Onaylar']];

const kalinan = new Map(); // proje → { gun, sekme }: tutanaktan ya da fotoğraftan dönünce aynı yerde açılır

/** geri: pencere kapanınca dönülecek adres (arkadaki sayfa) */
export function projeSayfasi(kok, id, geri = '#/') {
  let parca = null;
  let gun = (kalinan.get(id) || {}).gun || ''; // seçili toplantı; boşsa en yenisi
  let ilkSekme = (kalinan.get(id) || {}).sekme || 'toplanti';
  if (ilkSekme === 'onaylar') ilkSekme = 'toplanti'; // onaylara yalnız kendi adresiyle gelinir: karttan açılan proje toplantıyı gösterir
  let yaziyor = yazabilir() && !gun && !!localStorage.getItem(taslakAdi(id)); // yarım kalan yazı kapalı kutuda unutulmasın
  if (yaziyor) gun = bugun();
  let duzenlenen = null;
  let duzenlemeyiBitir = null;
  let vurgulanacak = null;

  function kararSatiri(p, k) {
    const ekli = fotograflar(p).filter((f) => f.kararId === k.id).reverse();
    const satir = h('div', { class: `karar tur-${turu(k)}${turu(k) === 'is' && k.yapildi ? ' bitmis' : ''}`, id: `k-${k.id}` }, turu(k) === 'is' && tik(id, k),
      h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k)),
      ekli.length > 0 && h('a', { class: 'karar-foto', href: `#/p/${id}/f/${ekli[0].id}`, title: 'Kaydın fotoğrafını aç', 'aria-label': `Kaydın fotoğrafını aç (${ekli.length})` }, simge('resim'), String(ekli.length)),
      yazanAdi(k), yazabilir() && h('button', { type: 'button', class: 'simge-btn', title: 'Düzenle', 'aria-label': 'Kaydı düzenle', onclick: () => kararDuzenle(k, satir) }, simge('kalem')));
    return satir;
  }

  function kararDuzenle(k, satir) {
    if (duzenlenen) { duzenlenen.focus(); return; }
    const metin = h('textarea', { class: 'girdi', 'aria-label': 'Kayıt', oninput: () => boyla(metin) });
    metin.value = k.metin;
    const gun = tarihAlani({ value: k.tarih, etiket: 'Toplantı tarihi', isaretli: () => (parca.proje ? toplantiGunleri(parca.proje) : []) });
    const alan = turAlanlari(k);
    if (parca.proje) alan.adlar(bilinenAdlar(parca.proje));
    const bitir = async () => { ses.kapat(); duzenlenen = null; parca.imzalar.clear(); await sayfa.ciz(); };
    duzenlemeyiBitir = bitir;
    const kaydet = guvenli(async () => {
      await ses.duraklat();
      if (!metin.value.trim()) { ses.surdur(); metin.focus(); return; }
      const yeni = alan.oku();
      if (k.tur === undefined && yeni.tur === 'is') delete yeni.tur; // eski kayıt zaten iş sayılır
      await kararYaz(id, k.id, { metin: metin.value.trim(), tarih: gun.value, ...yeni });
      await bitir();
    });
    const sil = guvenli(async () => {
      await kararYaz(id, k.id, { silindi: true });
      await bitir();
      bildir('Kayıt silindi', { dugme: 'Geri al', tikla: guvenli(() => kararYaz(id, k.id, { silindi: false })), sure: 8000 });
    });
    const ses = sesle(metin, () => boyla(metin), kaydet);
    duzenlenen = metin;
    satir.className = 'karar yazilan';
    satir.replaceChildren(alan.sec, metin, ses.bilgi, alan.ek, h('div', { class: 'yaz-alt' }, h('span', { class: 'toplanti-gunu' }, 'Toplantı', gun.kutu), ses.dugme,
      fotoDugmeleri(guvenli((f) => fotoEkle(id, f, k.id))),
      h('button', { type: 'button', class: 'btn sade tehlike', onclick: sil }, 'Sil'),
      h('button', { type: 'button', class: 'btn sagda', onclick: guvenli(bitir) }, 'Vazgeç'),
      h('button', { type: 'button', class: 'btn ana', onclick: kaydet }, 'Kaydet')));
    metin.addEventListener('keydown', enterKaydet(kaydet));
    boyla(metin);
    metin.focus();
  }

  /** Kazara silinmesin diye onay cümlesi yazdırılır; silindikten sonra bir süre geri alınabilir */
  const toplantiyiSil = guvenli(async (p) => {
    const kayitlar = kararlar(p).filter((k) => k.tarih === gun);
    const silinecek = gun;
    const foto = fotograflar(p).filter((f) => kayitlar.some((k) => k.id === f.kararId)).length;
    const ad = new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
    if (!await cumleyleSil({
      baslik: 'Toplantı silinsin mi?', cumle: `${ad} toplantısını sil`,
      metin: `${p.seriNo} projesinin ${ad} toplantısı: ${[`${kayitlar.length} kayıt`, foto && `kayıtlara eklenmiş ${foto} fotoğraf`].filter(Boolean).join(', ')} silinir. Projenin öteki toplantıları durur.`
    })) return;
    if (duzenlenen) await duzenlemeyiBitir();
    let geriAl = null;
    gun = '';
    yaziyor = false;
    await depo.projeDegistir(id, (q) => { geriAl = toplantiSil(q, silinecek); });
    bildir('Toplantı silindi', { dugme: 'Geri al', tikla: guvenli(async () => { gun = silinecek; await depo.projeDegistir(id, geriAl); }), sure: 15000 });
  });

  /** Yazarken bakılır: önceki toplantılardan kalan işler */
  function kalanCiz(p) {
    const kalan = yaziyor ? acikIsler([p]).flatMap((g) => g.kararlar).filter((k) => k.tarih < gun) : [];
    parca.kalan.hidden = !kalan.length;
    parca.kalan.replaceChildren(
      h('summary', {}, simge('saat'), 'Önceki toplantılardan açık işler ', h('b', {}, String(kalan.length))),
      ...kalan.map((k) => h('div', { class: 'karar tur-is' }, tik(id, k, true), h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k, { toplanti: true })))));
  }

  /** Aynı model makinede daha önce ne kararlaştırılmış */
  function eskiCiz(p, projeler) {
    const l = modelinKararlari(projeler, p);
    parca.eski.hidden = !l.length;
    parca.eski.replaceChildren(h('summary', {}, simge('karar'), `Önceki ${p.model} projelerinde alınan kararlar `, h('b', {}, String(l.length))),
      ...l.slice(0, 50).map(({ proje: q, kayit: k }) => h('a', { class: 'karar-satiri', href: `#/p/${q.id}/k/${k.id}` }, yaprak(k.tarih),
        h('span', { class: 'karar-metin' }, k.metin), h('span', { class: 'is-proje' }, h('strong', {}, q.seriNo), ` ${q.firma}`))));
  }

  /** Kapak değişmedikçe aynı kutu kalır, her çizimde yanıp sönmesin */
  let kapak = null;
  function kapakResmi(p) {
    const f = kapakFotosu(p);
    if (!f) return '';
    if (!kapak || kapak.id !== f.id) kapak = { id: f.id, kutu: resimKoy(h('a', { class: 'proje-kapak', href: `#/p/${id}/f/${f.id}`, 'aria-label': 'Kapak fotoğrafını aç' }), id, f) };
    return kapak.kutu;
  }

  const ciz = guvenli(() => sayfa.ciz());
  /** Başka toplantıya bakılınca yazma kutusu kapanır: yazılan yanlış güne gitmesin (yazı taslakta durur) */
  function gunSec(yeni, yazarak = false) {
    if (duzenlenen && duzenlenen.isConnected) { duzenlenen.focus(); return null; }
    if (yeni !== gun && parca) parca.icerik.scrollTop = 0;
    gun = yeni;
    yaziyor = yazarak;
    if (parca) parca.sekmeSec('toplanti');
    return ciz();
  }
  async function yazmayaBasla(yeni) {
    await gunSec(yeni, true);
    if (!parca || !parca.kutu || !yaziyor) return;
    parca.kutu.kutu.scrollIntoView({ block: 'nearest' });
    parca.kutu.odakla();
  }

  function kur() {
    const ekle = guvenli((dosyalar) => fotoEkle(id, dosyalar));
    const bas = h('div', { class: 'p-bas' });
    const gunler = h('div', { class: 'p-gunler', role: 'group', 'aria-label': 'Toplantılar' });
    const kalan = h('details', { class: 'kalan', hidden: true });
    const eski = h('details', { class: 'kalan', hidden: true });
    const kutu = yazabilir() ? toplantiKutusu(id, { gunSec: (g) => gunSec(g, true), kapat: () => gunSec(gun) }) : null;
    const yazBtn = kutu && h('button', { type: 'button', class: 'btn koyu p-yaz', onclick: () => yazmayaBasla(bugun()) }, simge('not'), 'Bugünkü toplantıya yaz');
    const gunBasi = h('div', { class: 'gun-bas' });
    const toplanti = h('div', { class: 'toplanti' });
    const kararBasi = h('div', { class: 'gun-bas' });
    const butun = h('div', { class: 'butun' });
    const fotoBasi = h('h2');
    const izgara = h('div');
    const onay = onayBolumu(id, ciz);
    const paneller = {
      toplanti: h('section', { class: 'p-panel', 'aria-label': 'Toplantı' }, gunBasi, kutu ? kutu.kutu : '', kalan, toplanti),
      kararlar: h('section', { class: 'p-panel', 'aria-label': 'Bütün kararlar' }, kararBasi, butun, eski),
      fotograflar: h('section', { class: 'p-panel', 'aria-label': 'Fotoğraflar' }, h('div', { class: 'gun-bas' }, h('div', {}, fotoBasi, h('p', {}, 'Orijinal kalitesinde saklanır')), kutu && h('div', { class: 'gun-dugme' }, fotoDugmeleri(ekle, 'Fotoğraf ekle'))), izgara),
      onaylar: onay.panel
    };
    const sekmeler = h('div', { class: 'sekmeler', role: 'tablist' }, SEKMELER.map(([ad, yazi, kisa]) => h('button', { type: 'button', role: 'tab', 'data-ad': ad, onclick: () => { sekmeSec(ad); adresYaz(); parca.icerik.scrollTop = 0; if (ad === 'onaylar') ciz(); } },
      h('span', { class: kisa && 'genis' }, yazi), kisa && h('span', { class: 'dar' }, kisa))));
    const icerik = h('div', { class: 'p-icerik' }, Object.values(paneller));
    const kutuNe = h('div', { class: 'proje', role: 'dialog', 'aria-modal': 'true', tabIndex: -1 },
      h('div', { class: 'p-sol' }, bas, gunler, onay.sol, yazBtn),
      h('div', { class: 'p-sag' }, h('div', { class: 'p-ust' }, sekmeler, h('a', { class: 'simge-btn p-kapat', href: geri, title: 'Kapat (Esc)', 'aria-label': 'Projeyi kapat' }, simge('kapat'))), icerik));
    function sekmeSec(ad) {
      kutuNe.dataset.sekme = ad;
      for (const b of sekmeler.children) b.setAttribute('aria-selected', String(b.dataset.ad === ad));
      for (const [a, panel] of Object.entries(paneller)) panel.hidden = a !== ad;
      kalinan.set(id, { gun, sekme: ad });
    }
    sekmeSec(ilkSekme);
    kok.replaceChildren(kutuNe);
    const onayda = () => kutuNe.dataset.sekme === 'onaylar';
    sayfa.birak = kutu ? (f) => (onayda() ? onay.dosyaAl(f) : ekle(f)) : null;
    // Yazarken yapıştırılan fotoğraf yazılan kayda eklenir
    sayfa.yapistir = kutu ? (f) => (kutu.kutu.contains(document.activeElement) ? kutu.fotoAl(f) : sayfa.birak(f)) : null;
    return { kutuNe, bas, gunler, gunBasi, toplanti, kararBasi, butun, fotoBasi, izgara, icerik, kalan, eski, onay, sekmeler, kutu, yazBtn, sekmeSec, proje: null, imzalar: new Map() };
  }

  /** Eşitleme ekranı sık sık yeniden çizer: bilgisi değişmeyen bölüme dokunulmaz, klavye odağı ve kaydırma kaybolmaz */
  function degisince(kutu, bilgi, icerik) {
    const imza = JSON.stringify([bilgi, bugun(), ekip.map((u) => u.ad), yazabilir()]);
    if (parca.imzalar.get(kutu) === imza) return;
    parca.imzalar.set(kutu, imza);
    kutu.replaceChildren(...[icerik()].flat().filter(Boolean));
  }

  function gunlerCiz(p, gunler, fotolar) {
    const bilgi = gunler.map((g) => {
      const l = kararlar(p).filter((k) => k.tarih === g);
      const karar = l.filter((k) => turu(k) === 'karar').length;
      const foto = fotolar.filter((f) => fotoToplantisi(p, f) === g).length;
      const d = new Date(`${g}T12:00`);
      return {
        g, secili: g === gun,
        ad: [g === bugun() ? 'Bugün' : d.toLocaleDateString('tr-TR', { weekday: 'long' }), toplantiSaati(p, g), g.slice(0, 4) !== bugun().slice(0, 4) && g.slice(0, 4)].filter(Boolean).join(', '),
        sayi: [karar && `${karar} karar`, foto && `${foto} fotoğraf`].filter(Boolean).join(', ') || (l.length ? `${l.length} kayıt` : 'Henüz kayıt yok')
      };
    });
    const odak = parca.gunler.contains(document.activeElement) && document.activeElement.dataset.gun;
    degisince(parca.gunler, bilgi, () => bilgi.map((b) => h('button', { type: 'button', class: 'gun', 'data-gun': b.g, 'aria-pressed': String(b.secili), onclick: () => gunSec(b.g) },
      yaprak(b.g), h('span', {}, h('b', {}, b.ad), h('span', {}, b.sayi)))));
    const secili = parca.gunler.querySelector('[aria-pressed="true"]');
    if (odak && !parca.gunler.contains(document.activeElement)) (parca.gunler.querySelector(`[data-gun="${odak}"]`) || secili).focus();
    // Telefonda günler yana kayar: seçili olan görünür kalsın
    if (secili && parca.gunler.scrollWidth > parca.gunler.clientWidth) parca.gunler.scrollLeft = secili.offsetLeft - (parca.gunler.clientWidth - secili.offsetWidth) / 2;
  }

  function gunCiz(p, liste, fotolar) {
    const gelen = katilanlar(p, gun);
    const saat = toplantiSaati(p, gun);
    const kayitlar = liste.filter((k) => k.tarih === gun);
    const gununFotolari = fotolar.filter((f) => fotoToplantisi(p, f) === gun);
    const altYazi = (f) => (kayitlar.find((k) => k.id === f.kararId) || {}).metin; // kayda eklenmiş fotoğrafın altında o kayıt yazar
    const kayitli = kayitlar.length > 0;
    degisince(parca.gunBasi, [gun, saat, gelen, kayitli, yaziyor], () => gun && [
      h('div', {}, h('h2', {}, gunBasligi(gun), saat && h('span', { class: 'saat' }, saat)), gelen.length > 0 && h('div', { class: 'gelenler' }, avatarlar(gelen, 6), h('p', {}, gelen.join(', ')))),
      h('div', { class: 'gun-dugme' },
        yazabilir() && !yaziyor && h('button', { type: 'button', class: 'btn', title: 'Bu toplantıya yaz', 'aria-label': `Bu toplantıya yaz: ${gunYaz(gun)}`, onclick: () => yazmayaBasla(gun) }, simge('kalem'), 'Yaz'),
        kayitli && h('a', { class: 'btn', href: `#/p/${id}/t/${gun}`, title: 'Yazdırılabilir tutanak' }, simge('yazdir'), 'Tutanak'),
        kayitli && h('button', { type: 'button', class: 'simge-btn', title: 'Paylaş', 'aria-label': `Paylaş: ${gunYaz(gun)}`, onclick: guvenli(() => toplantiPaylas(parca.proje, gun)) }, simge('paylas')))
    ]);
    // Son yazılan üstte, kutunun hemen altında; tutanakta ve paylaşımda yazılış sırası
    const fotoBilgisi = gununFotolari.map((f) => [f.id, f.kararId, !!f.kucuk]);
    degisince(parca.toplanti, [gun, kayitlar, fotoBilgisi, gelen.length, yaziyor], () => (!gun || (!kayitli && !gununFotolari.length)
      ? h('div', { class: 'bos' }, h('strong', {}, gun ? 'Bu toplantıda henüz kayıt yok' : 'Henüz toplantı yok'),
        h('p', {}, !yazabilir() ? 'Toplantıda yazılanlar burada görünür.' : yaziyor ? 'Yukarıya yazdığınız her satır buraya eklenir.' : 'Konuşulanları, kararları ve fotoğrafları toplantı sırasında yazın.'))
      : [...BOLUMLER.map(([tur, baslik]) => [tur, baslik, kayitlar.filter((k) => turu(k) === tur).reverse()]).filter(([, , l]) => l.length)
        .map(([tur, baslik, l]) => h('section', { class: `bolum bolum-${tur}` }, h('h3', {}, baslik), h('div', { class: 'kayitlar' }, l.map((k) => kararSatiri(p, k))))),
      gununFotolari.length > 0 && h('section', { class: 'bolum bolum-foto' }, h('h3', {}, 'Fotoğraflar'), h('div', { class: 'fotolar' }, gununFotolari.map((f) => fotoKutusu(id, f, altYazi(f))))),
      yazabilir() && kayitli && h('div', { class: 'toplanti-alt' }, h('button', { type: 'button', class: 'btn sade tehlike', 'aria-label': `Toplantıyı sil: ${gunYaz(gun)}`, onclick: () => toplantiyiSil(parca.proje) }, simge('sil'), 'Toplantıyı sil'))]));
  }

  function kararlarCiz(p, liste) {
    const l = liste.filter((k) => turu(k) === 'karar').sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma.localeCompare(a.olusturma));
    degisince(parca.kararBasi, l.length, () => h('div', {}, h('h2', {}, l.length ? `${l.length} karar` : 'Henüz karar yok'),
      h('p', {}, l.length ? 'Bütün toplantılardan, en yenisi üstte' : 'Toplantıda “Karar” olarak yazılanlar burada toplanır.')));
    degisince(parca.butun, l, () => l.map((k) => h('a', { class: 'karar-satiri', href: `#/p/${id}/k/${k.id}` }, yaprak(k.tarih), h('span', { class: 'karar-metin' }, k.metin), k.yazan && h('span', { class: 'yazan' }, kisiAdi(k.yazan)))));
  }

  /** Açık onay adreste de durur: sayfa yenilenince ve bağlantısı gönderilince aynı yer açılır */
  function adresYaz() {
    const adres = `#/p/${id}`;
    if (sayfa.kapandi || (location.hash !== adres && !location.hash.startsWith(`${adres}/o/`))) return;
    history.replaceState(null, '', parca.kutuNe.dataset.sekme === 'onaylar' ? `${adres}/o/${parca.onay.secili()}` : adres);
  }
  const sayfa = {
    anahtar: id,
    baslik: 'Dolfin Proje',
    birak: null,
    yapistir: null,
    /** Kaydedilmemiş düzenleme varsa pencere yanlış dokunuşla kapanmasın */
    duzenleniyor: () => !!(duzenlenen && duzenlenen.isConnected),
    /** Bağlantıyla gelinen kayıt: toplantısı açılır, görünür yere kaydırılır */
    vurgula(kararId) { vurgulanacak = kararId; },
    /** Bağlantıyla gelinen onay */
    onayAc(tur) {
      onayTuru(id, tur);
      ilkSekme = 'onaylar';
      if (parca) parca.sekmeSec('onaylar');
    },
    kapat() {
      sayfa.kapandi = true;
      if (parca) parca.onay.birak();
    },
    async ciz() {
      const p = await depo.proje(id);
      if (sayfa.kapandi) return;
      if (!p) {
        parca = null;
        sayfa.birak = sayfa.yapistir = null;
        kok.replaceChildren(h('div', { class: 'proje yok', role: 'dialog', 'aria-modal': 'true', tabIndex: -1 }, h('div', { class: 'bos' }, ...(ilkEsitleme()
          ? [h('p', {}, 'Proje alınıyor…')]
          : [h('strong', {}, 'Proje bulunamadı'), h('p', {}, 'Silinmiş ya da bu cihaza henüz gelmemiş olabilir.'), h('a', { class: 'btn', href: geri }, 'Projelere dön')]))));
        return;
      }
      parca ||= kur();
      parca.proje = p;
      sayfa.baslik = `${p.seriNo} ${p.model} · Dolfin Proje`;
      parca.kutuNe.setAttribute('aria-label', `${p.seriNo} ${p.firma}`);
      const liste = kararlar(p);
      const fotolar = fotograflar(p);
      const hedefKayit = vurgulanacak && liste.find((k) => k.id === vurgulanacak);
      if (hedefKayit && !sayfa.duzenleniyor()) {
        if (gun !== hedefKayit.tarih) yaziyor = false;
        gun = hedefKayit.tarih;
        parca.sekmeSec('toplanti');
      }
      const gunler = toplantiGunleri(p);
      if (!yaziyor && !gunler.includes(gun)) gun = gunler[0] || '';
      if (yaziyor && !gunler.includes(gun)) { gunler.push(gun); gunler.sort().reverse(); }
      kalinan.set(id, { gun, sekme: parca.kutuNe.dataset.sekme });
      const { kapak: kapakKimligi } = p;
      degisince(parca.bas, [p.seriNo, p.firma, p.model, p.bitti, kapakKimligi, (kapakFotosu(p) || {}).id], () => [
        h('h1', { class: p.seriNo.length > 11 ? 'uzun' : null }, p.seriNo), h('span', { class: 'model' }, p.model),
        h('p', { class: 'p-firma' }, p.firma, p.bitti && h('span', { class: 'rozet' }, 'Tamamlandı')),
        yazabilir() && h('button', { type: 'button', class: 'simge-btn duzenle', title: 'Proje bilgilerini düzenle', 'aria-label': 'Proje bilgilerini düzenle', onclick: () => projePenceresi(parca.proje) }, simge('kalem')),
        kapakResmi(p)
      ]);
      gunlerCiz(p, gunler, fotolar);
      if (parca.kutu) {
        parca.kutu.kutu.hidden = !yaziyor;
        parca.yazBtn.hidden = yaziyor && gun === bugun();
        if (yaziyor) parca.kutu.tazele(p, gun);
      }
      kalanCiz(p);
      eskiCiz(p, await depo.projeler());
      if (sayfa.kapandi) return;
      kararlarCiz(p, liste);
      parca.fotoBasi.textContent = fotolar.length ? `${fotolar.length} fotoğraf` : 'Henüz fotoğraf yok';
      degisince(parca.izgara, fotolar.map((f) => [f.id, !!f.kucuk]), () => {
        parca.izgara.className = fotolar.length ? 'fotolar' : 'birak';
        return fotolar.length ? fotolar.map((f) => fotoKutusu(id, f)) : yazabilir() ? 'Sürükleyip bırakın, yapıştırın ya da “Fotoğraf ekle” düğmesini kullanın.' : 'Eklenen fotoğraflar burada görünür.';
      });
      await parca.onay.ciz(p, parca.kutuNe.dataset.sekme === 'onaylar');
      if (sayfa.kapandi) return;
      adresYaz();
      const beklenen = parca.onay.bekleyen();
      parca.sekmeler.lastElementChild.toggleAttribute('data-bekleyen', beklenen > 0);
      parca.sekmeler.lastElementChild.title = beklenen ? `Sizden beklenen: ${beklenen}` : '';
      // Bir kayıt düzenlenirken başka cihazdan gelen değişiklik yazılanı silmesin
      if (sayfa.duzenleniyor()) return;
      duzenlenen = null;
      gunCiz(p, liste, fotolar);
      const hedef = vurgulanacak && document.getElementById(`k-${vurgulanacak}`);
      if (hedef) {
        vurgulanacak = null;
        hedef.classList.add('vurgu');
        hedef.scrollIntoView({ block: 'center' });
      }
    }
  };
  return sayfa;
}
