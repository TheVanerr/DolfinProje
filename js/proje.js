/* Proje sayfası: üstte toplantı kutusu (yazılan yer), altında geçmiş toplantılar, yanında fotoğraflar */

import { avatarlar, boyla, bugun, gunAdi, gunOku, gunYaz, h, kisaGun, simge } from './arac.js';
import { acikIsler, acikMi, adlar, fotograflar, gecikti, kapakFotosu, kararlar, katilanlar, kayitKimligi, modelinKararlari, simdi, sorumlular, tekAdlar, toplantiGunleri, toplantiSaati, toplantiSil, toplantiYaz, turu } from './cekirdek.js';
import { bildir, depo, ekip, guvenli, ilkEsitleme, oturum, yazabilir } from './baglam.js';
import { fotoDugmeleri, fotoEkle, fotoKutusu, resimKoy } from './fotolar.js';
import { kisiSecici } from './kisisec.js';
import { kararBilgisi, kararYaz, satirBasi, tik, toplantiPaylas, toplantiZamani, TURLER } from './karar.js';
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

/** Takvim yaprağı: gün ve ay */
const gunKutusu = (gun) => h('span', { class: 'yaprak', 'aria-hidden': 'true' }, h('b', {}, String(Number(gun.slice(8)))), new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { month: 'short' }));

let sonTur = 'not'; // art arda aynı tür yazılır: seçim projeden projeye de kalır

/** Toplantı kutusu. Yazılan metin cihazda taslak olarak durur, sayfa kapansa da kaybolmaz */
function toplantiKutusu(pid, gunDegisti) {
  const TASLAK = `${AD}_taslak_${pid}`;
  let fotolar = [];
  let proje = null;
  let acilisGunu = bugun();
  let gun = acilisGunu;
  const gunTazele = () => { if (gun === acilisGunu && acilisGunu !== bugun()) { gun = acilisGunu = bugun(); katilanCiz(); } }; // sayfa ertesi güne açık kalmış olabilir

  /* Tarih, ardından saat */
  const zamanAc = (adim) => (e) => proje && takvimAc({
    baslik: 'Toplantı zamanı', gun, adim, yer: e.currentTarget, isaretli: toplantiGunleri(proje), saatOku: (g) => toplantiSaati(proje, g),
    secildi: guvenli(async (s) => {
      gun = s.gun;
      if (s.saat !== toplantiSaati(proje, gun)) await depo.projeDegistir(pid, (p) => toplantiYaz(p, s.gun, { saat: s.saat || null }));
      await gunDegisti();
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
    h('div', { class: 'yaz-bas' }, h('strong', {}, 'Toplantı'), h('div', { class: 'zaman' }, gunBtn, saatBtn), h('div', { class: 'katilan' }, simge('kisiler'), h('span', {}, 'Katılanlar:'), ozet)),
    secici.kutu, alan.sec, metin, ses.bilgi, alan.ek, serit,
    h('div', { class: 'yaz-alt' }, ses.dugme, fotoDugmeleri(fotoAl, 'Fotoğraf'), h('span', { class: 'ipucu' }, 'Enter: kaydet · Shift+Enter: alt satır'), dugme));
  return { kutu, fotoAl, gun: () => gun, tazele(p) { proje = p; gunTazele(); katilanCiz(); }, boyla: () => boyla(metin) };
}

export function projeSayfasi(kok, id) {
  let parca = null;
  let duzenlenen = null;
  let duzenlemeyiBitir = null;
  let vurgulanacak = null;

  function kararSatiri(p, k) {
    const ekli = fotograflar(p).filter((f) => f.kararId === k.id).reverse();
    const satir = h('div', { class: `karar tur-${turu(k)}${turu(k) === 'is' && k.yapildi ? ' bitmis' : ''}`, id: `k-${k.id}` }, satirBasi(id, k),
      h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k),
        ekli.length > 0 && h('div', { class: 'karar-foto' }, ekli.map((f) => fotoKutusu(id, f)))),
      yazabilir() && h('button', { type: 'button', class: 'simge-btn', title: 'Düzenle', 'aria-label': 'Kaydı düzenle', onclick: () => kararDuzenle(k, satir) }, simge('kalem')));
    return satir;
  }

  function kararDuzenle(k, satir) {
    if (duzenlenen) { duzenlenen.focus(); return; }
    const metin = h('textarea', { class: 'girdi', 'aria-label': 'Kayıt', oninput: () => boyla(metin) });
    metin.value = k.metin;
    const gun = tarihAlani({ value: k.tarih, etiket: 'Toplantı tarihi', isaretli: () => (parca.proje ? toplantiGunleri(parca.proje) : []) });
    const alan = turAlanlari(k);
    if (parca.proje) alan.adlar(bilinenAdlar(parca.proje));
    const bitir = async () => { ses.kapat(); duzenlenen = null; await sayfa.ciz(); };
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
  const toplantiyiSil = guvenli(async (p, gun, bolum) => {
    const kayitlar = kararlar(p).filter((k) => k.tarih === gun);
    const foto = fotograflar(p).filter((f) => kayitlar.some((k) => k.id === f.kararId)).length;
    const ad = new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
    if (!await cumleyleSil({
      baslik: 'Toplantı silinsin mi?', cumle: `${ad} toplantısını sil`,
      metin: `${p.seriNo} projesinin ${ad} toplantısı: ${[`${kayitlar.length} kayıt`, foto && `kayıtlara eklenmiş ${foto} fotoğraf`].filter(Boolean).join(', ')} silinir. Projenin öteki toplantıları durur.`
    })) return;
    if (duzenlenen && bolum.contains(duzenlenen)) await duzenlemeyiBitir();
    let geri = null;
    await depo.projeDegistir(id, (q) => { geri = toplantiSil(q, gun); });
    bildir('Toplantı silindi', { dugme: 'Geri al', tikla: guvenli(() => depo.projeDegistir(id, geri)), sure: 15000 });
  });

  /** Toplantının başında bakılır: önceki toplantılardan kalan işler */
  function kalanCiz(p) {
    const gun = parca.kutu ? parca.kutu.gun() : bugun();
    const kalan = acikIsler([p]).flatMap((g) => g.kararlar).filter((k) => k.tarih < gun);
    const geciken = kalan.filter((k) => gecikti(k, bugun())).length;
    parca.kalan.hidden = !kalan.length;
    parca.kalan.replaceChildren(
      h('summary', {}, simge('saat'), 'Önceki toplantılardan açık işler ', h('b', {}, String(kalan.length)), geciken > 0 && h('span', { class: 'gec' }, `${geciken} gecikmiş`)),
      ...kalan.map((k) => h('div', { class: 'karar is' }, tik(id, k, true), h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k, { toplanti: true })))));
  }

  /** Aynı model makinede daha önce ne kararlaştırılmış */
  function eskiCiz(p, projeler) {
    const l = modelinKararlari(projeler, p);
    parca.eski.hidden = !l.length;
    parca.eski.replaceChildren(h('summary', {}, simge('karar'), `Önceki ${p.model} projelerinde alınan kararlar `, h('b', {}, String(l.length))),
      ...l.slice(0, 50).map(({ proje: q, kayit: k }) => h('div', { class: 'karar' }, h('span', { class: 'im im-karar' }, simge('karar')),
        h('div', {}, h('a', { class: 'karar-metin', href: `#/p/${q.id}/k/${k.id}` }, k.metin), h('span', { class: 'is-proje' }, h('strong', {}, q.seriNo), ` ${q.firma} · ${kisaGun(k.tarih)}`)))));
  }

  /** Toplantılardaki satırları türüne göre süzer */
  let gosterilen = '';
  function suzgecCiz(liste) {
    const say = (tur) => liste.filter((k) => turu(k) === tur).length;
    if (gosterilen && !say(gosterilen)) gosterilen = '';
    parca.suzgec.hidden = Object.keys(TURLER).filter(say).length < 2;
    parca.suzgec.replaceChildren(...[['', 'Hepsi'], ['karar', 'Kararlar'], ['is', 'İşler'], ['not', 'Notlar']].filter(([tur]) => !tur || say(tur)).map(([tur, yazi]) => h('button', {
      type: 'button', 'aria-pressed': String(gosterilen === tur), onclick: () => { gosterilen = tur; guvenli(sayfa.ciz)(); }
    }, tur ? `${yazi} ${say(tur)}` : yazi)));
  }

  /** Kapak değişmedikçe aynı kutu kalır, her çizimde yanıp sönmesin */
  let kapak = null;
  function kapakResmi(p) {
    const f = kapakFotosu(p);
    if (!f) return '';
    if (!kapak || kapak.id !== f.id) kapak = { id: f.id, kutu: resimKoy(h('a', { class: 'proje-kapak', href: `#/p/${id}/f/${f.id}`, 'aria-label': 'Kapak fotoğrafını aç' }), id, f) };
    return kapak.kutu;
  }

  function kur() {
    const ekle = guvenli((dosyalar) => fotoEkle(id, dosyalar));
    const bas = h('div', { class: 'proje-bas' });
    const toplantilar = h('div');
    const izgara = h('div');
    const fotoSayi = h('span');
    const kalan = h('details', { class: 'kalan', hidden: true });
    const eski = h('details', { class: 'kalan', hidden: true });
    const suzgec = h('div', { class: 'secim', role: 'group', 'aria-label': 'Göster', hidden: true });
    const iki = h('div', { class: 'iki' });
    const sekmeler = h('div', { class: 'sekmeler', role: 'tablist' });
    const sekme = (ad) => {
      iki.dataset.sekme = ad;
      for (const b of sekmeler.children) b.setAttribute('aria-selected', String(b.dataset.ad === ad));
    };
    for (const ad of ['kararlar', 'fotograflar']) sekmeler.append(h('button', { type: 'button', role: 'tab', 'data-ad': ad, onclick: () => sekme(ad) }));
    sekme('kararlar');
    const kutu = yazabilir() ? toplantiKutusu(id, () => sayfa.ciz()) : null;
    iki.append(
      h('section', { class: 'karar-bolum', 'aria-label': 'Toplantılar' }, kalan, eski, kutu ? kutu.kutu : '', suzgec, toplantilar),
      h('section', { class: 'foto-bolum', 'aria-label': 'Fotoğraflar' }, h('div', { class: 'bolum-bas' }, h('h2', {}, 'Fotoğraflar', fotoSayi), yazabilir() && fotoDugmeleri(ekle, 'Ekle')), izgara));
    kok.replaceChildren(bas, sekmeler, iki);
    if (kutu) kutu.boyla();
    sayfa.birak = kutu ? ekle : null;
    // Yazarken yapıştırılan fotoğraf yazılan kayda eklenir
    sayfa.yapistir = kutu ? (f) => (kutu.kutu.contains(document.activeElement) ? kutu.fotoAl(f) : ekle(f)) : null;
    return { bas, sekmeler, sekme, toplantilar, izgara, fotoSayi, kalan, eski, suzgec, kutu, proje: null };
  }

  const sayfa = {
    anahtar: id,
    baslik: 'Dolfin Proje',
    birak: null,
    yapistir: null,
    /** Bağlantıyla gelinen kayıt: görünür yere kaydırılır */
    vurgula(kararId) { vurgulanacak = kararId; },
    async ciz() {
      const p = await depo.proje(id);
      if (sayfa.kapandi) return;
      if (!p) {
        parca = null;
        sayfa.birak = sayfa.yapistir = null;
        kok.replaceChildren(h('div', { class: 'bos' }, ilkEsitleme()
          ? 'Proje alınıyor…'
          : [h('strong', {}, 'Proje bulunamadı'), 'Silinmiş ya da bu cihaza henüz gelmemiş olabilir.', h('br'), h('a', { class: 'btn', href: '#/' }, 'Projelere dön')]));
        return;
      }
      parca ||= kur();
      sayfa.baslik = `${p.seriNo} ${p.model} · Dolfin Proje`;
      parca.bas.replaceChildren(
        h('a', { class: 'simge-btn geri', href: '#/', title: 'Projeler', 'aria-label': 'Projelere dön' }, simge('geri')),
        kapakResmi(p),
        h('div', { class: 'proje-ad' }, h('h1', {}, p.seriNo), h('p', {}, h('strong', {}, p.firma), h('span', { class: 'cizgi' }, p.model), p.bitti && h('span', { class: 'rozet' }, 'Tamamlandı'))),
        h('div', { class: 'proje-sayi' }, [[toplantiGunleri(p).length, 'toplantı'], [p.bitti ? 0 : kararlar(p).filter(acikMi).length, 'açık iş'], [fotograflar(p).length, 'fotoğraf']].map(([n, yazi]) => h('div', {}, h('b', {}, String(n)), yazi))),
        yazabilir() ? h('button', { type: 'button', class: 'simge-btn duzenle', title: 'Proje bilgilerini düzenle', 'aria-label': 'Proje bilgilerini düzenle', onclick: () => projePenceresi(p) }, simge('kalem')) : '');
      const liste = kararlar(p);
      const fotolar = fotograflar(p);
      parca.fotoSayi.textContent = fotolar.length || '';
      parca.sekmeler.children[0].textContent = 'Toplantı';
      parca.sekmeler.children[1].textContent = `Fotoğraflar ${fotolar.length || ''}`;
      parca.proje = p;
      if (parca.kutu) parca.kutu.tazele(p);
      kalanCiz(p);
      eskiCiz(p, await depo.projeler());
      parca.izgara.className = fotolar.length ? 'fotolar' : 'birak';
      parca.izgara.replaceChildren(...(fotolar.length ? fotolar.map((f) => fotoKutusu(id, f))
        : [yazabilir() ? 'Fotoğraflar orijinal kalitesinde saklanır. Ekleyin, sürükleyip bırakın ya da yapıştırın.' : 'Henüz fotoğraf yok.']));
      // Bir kayıt düzenlenirken başka cihazdan gelen değişiklik yazılanı silmesin
      if (duzenlenen && duzenlenen.isConnected) return;
      duzenlenen = null;
      const hedefKayit = vurgulanacak && liste.find((k) => k.id === vurgulanacak);
      if (hedefKayit && gosterilen && turu(hedefKayit) !== gosterilen) gosterilen = '';
      suzgecCiz(liste);
      const satirlar = (gun) => liste.filter((k) => k.tarih === gun && (!gosterilen || turu(k) === gosterilen));
      const gunler = toplantiGunleri(p).filter((gun) => !gosterilen || satirlar(gun).length);
      // Son yazılan üstte, kutunun hemen altında; tutanakta ve paylaşımda yazılış sırası
      const bolumCiz = (gun) => {
        const bolum = h('section', { class: 'toplanti' }, h('div', { class: 'toplanti-bas' }, gunKutusu(gun), h('div', {}, h('h3', {}, toplantiZamani(p, gun)), katilanlar(p, gun).length > 0 && h('div', { class: 'gelenler' }, avatarlar(katilanlar(p, gun), 5), h('p', {}, katilanlar(p, gun).join(', ')))),
          h('button', { type: 'button', class: 'simge-btn', title: 'Paylaş', 'aria-label': `Paylaş: ${gunYaz(gun)}`, onclick: guvenli(() => toplantiPaylas(p, gun)) }, simge('paylas')),
          h('a', { class: 'btn', href: `#/p/${id}/t/${gun}`, title: 'Yazdırılabilir tutanak' }, simge('yazdir'), 'Tutanak')),
        satirlar(gun).reverse().map((k) => kararSatiri(p, k)),
        yazabilir() && h('div', { class: 'toplanti-alt' }, h('button', { type: 'button', class: 'btn sade tehlike', 'aria-label': `Toplantıyı sil: ${gunYaz(gun)}`, onclick: () => toplantiyiSil(p, gun, bolum) }, simge('sil'), 'Toplantıyı sil')));
        return bolum;
      };
      parca.toplantilar.replaceChildren(...(gunler.length ? gunler.map(bolumCiz)
        : [h('div', { class: 'bos' }, h('strong', {}, 'Henüz toplantı yok'), yazabilir() ? 'Yukarıya yazdığınız her satır buraya eklenir.' : 'Toplantıda yazılanlar burada görünür.')]));
      const hedef = vurgulanacak && document.getElementById(`k-${vurgulanacak}`);
      if (hedef) {
        vurgulanacak = null;
        parca.sekme('kararlar');
        hedef.classList.add('vurgu');
        hedef.scrollIntoView({ block: 'center' });
      }
    }
  };
  return sayfa;
}
