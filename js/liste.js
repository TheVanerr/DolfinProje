/* Listeler: projeler (#/) ve bütün projelerin açık işleri (#/acik) */

import { avatar, avatarlar, azHareket, bugun, h, kisaGun, simge, ustArac, yaprak } from './arac.js';
import { acikIsler, ara, alanYaz, fotograflar, isGruplari, kararlar, katilanlar, sade, sonHareket, sorumlular, tekAdlar, toplantiGunleri, turu } from './cekirdek.js';
import { benimAdim, bildir, depo, ekip, guvenli, ilkEsitleme, oturum, yazabilir } from './baglam.js';
import { bildirimKarti } from './bildirimler.js';
import { kararBilgisi, tik } from './karar.js';
import { AD } from './ortam.js';
import { projePenceresi, yeniProjeDugmesi } from './pencere.js';
import { yuklemeDinle, yuklemeKarti } from './yukle.js';

/* ── Projeler ── */

let sorgu = '';
let bitenler = false;
let acikListe = null; // ekrandaki projeler sayfası
let eklenen = ''; // az önce kaydedilen proje: süzgeç yüzünden sonradan görünse de kartı yumuşakça girer

const GECIS = { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' };
const PANEL_PAYI_MS = 140; // kart, üstündeki panel kapanırken değil çekilince girsin

/** Yeni proje panelinden kaydedilince: liste ekranda kalır, yeni kart görünsün diye arama ve süzgeç kalkar */
export function projeEklendi(p) {
  sorgu = '';
  bitenler = false;
  eklenen = p.id;
  if (acikListe && !acikListe.kapandi) guvenli(acikListe.ciz)();
  bildir(`${p.seriNo} eklendi`, { dugme: 'Projeyi aç', tikla: () => { location.hash = `#/p/${p.id}`; }, sure: 8000 });
}

/** Kartta yalnız genel bilgi durur (kullanıcı kararı): konuşulanlar kart açılınca okunur. Aramada bulunan kayıt bunun dışındadır */
function kartBilgisi(p, bulunan) {
  const gunler = toplantiGunleri(p);
  const karar = kararlar(p).filter((k) => turu(k) === 'karar').length;
  const foto = fotograflar(p).length;
  return {
    seri: p.seriNo, firma: p.firma, model: p.model, bitti: !!p.bitti,
    bulunan: bulunan ? bulunan.metin : '',
    gun: bulunan ? bulunan.tarih : gunler[0] || '',
    toplanti: gunler.length ? `${gunler.length} toplantı` : 'Toplantı yok',
    sayi: [karar && `${karar} karar`, foto && `${foto} fotoğraf`].filter(Boolean).join(', ').replace(/(\d) /g, '$1\u00a0') || (gunler.length ? 'Karar yok' : 'İlk toplantı bekleniyor'),
    kisiler: tekAdlar(gunler.flatMap((gun) => katilanlar(p, gun)))
  };
}
const kartIci = (b) => [
  h('span', { class: 'kart-ust' },
    h('strong', { class: `kart-seri${b.seri.length > 11 ? ' uzun' : ''}` }, b.seri), h('span', { class: 'model' }, b.model),
    h('span', { class: 'kart-firma' }, b.firma), b.bitti && h('span', { class: 'kart-bitti' }, 'Tamamlandı')),
  h('span', { class: 'kart-alt' }, yaprak(b.gun), b.bulunan
    ? h('span', { class: 'kart-bulunan' }, b.bulunan)
    : [h('span', { class: 'kart-sayi' }, h('b', {}, b.toplanti), h('span', {}, b.sayi)), b.kisiler.length > 0 && avatarlar(b.kisiler, 3, true)])
];
/** Yardımdaki örnek: gerçek kartın dokunulmayanı */
export const ornekKart = (p) => h('div', { class: 'kart' }, kartIci(kartBilgisi(p)));

const iskelet = () => h('div', { class: 'iskelet', role: 'status' }, h('span', { class: 'yalniz-okuyucu' }, 'Projeler alınıyor…'),
  h('ul', { class: 'kartlar', 'aria-hidden': 'true' }, Array.from({ length: 8 }, () => h('li', {}, h('div', { class: 'kart' },
    h('span', { class: 'kart-ust' }, h('i', { class: 'kart-seri' }), h('i', { class: 'kart-firma' })), h('span', { class: 'kart-alt' }, h('i', { class: 'yaprak' }), h('i', { class: 'kart-sayi' })))))));

const BEN_DEGIL = `${AD}_ekipte_yok`;
/** Ekipte adını henüz seçmemiş kişiye bir kez sorulur: yazdıklarında ve "Benim işlerim"de o ad kullanılır */
export function benKimim() {
  const { ben } = oturum;
  const bos = ekip.filter((u) => !u.hesap);
  if (!ben || !yazabilir() || !bos.length || ekip.some((u) => u.hesap === ben.e || sade(u.ad) === sade(ben.a)) || localStorage.getItem(BEN_DEGIL)) return '';
  const kart = h('div', { class: 'oneri ben-kimim' }, h('div', {}, h('strong', {}, 'Siz hangisisiniz?'), h('p', {}, 'Bir kez seçin; yazdıklarınızda ve işlerinizde bu ad görünür.')),
    h('div', { class: 'cipler' }, bos.map((u) => h('button', { type: 'button', class: 'cip', onclick: guvenli(async () => {
      await depo.ekipDegistir((e) => alanYaz(e.uyeler.find((x) => x.id === u.id), { hesap: ben.e }));
      bildir(`Merhaba ${u.ad}`);
    }) }, avatar(u.ad), h('b', {}, u.ad))),
    h('button', { type: 'button', class: 'cip', onclick: () => { localStorage.setItem(BEN_DEGIL, '1'); kart.remove(); } }, h('b', {}, 'Listede yokum'))));
  return kart;
}

/** Kartları yerinde günceller: eşitleme listeyi sık sık yeniden çizer, bilgisi değişmeyen karta dokunulmaz ve klavye odağı kaybolmaz.
    Liste değişince (yeni proje, sıra) kartlar yeni yerine kayar */
function kartListesi(ilk) {
  const liste = h('ul', { class: 'kartlar' }, ilk);
  const kartlar = new Map(); // proje kimliği → { li, a, imza }
  let gorunum = null; // son çizimdeki arama ve süzgeç
  const yaz = (s, p, bulunan) => {
    const href = `#/p/${p.id}${bulunan ? `/k/${bulunan.id}` : ''}`;
    const bilgi = kartBilgisi(p, bulunan);
    const imza = JSON.stringify([href, bilgi, bugun()]);
    if (s.imza === imza) return;
    s.imza = imza;
    s.a.setAttribute('href', href);
    s.a.replaceChildren(...kartIci(bilgi));
  };
  const yeri = (li) => { const { left, top } = li.getBoundingClientRect(); return { left, top }; };
  function ciz(uyan) {
    const [oncekiSorgu, oncekiSuzgec] = gorunum || [];
    const ayni = oncekiSorgu === sorgu.trim() && oncekiSuzgec === bitenler;
    const kayar = !azHareket();
    const yerler = new Map(ayni && kayar ? [...kartlar].map(([id, s]) => [id, yeri(s.li)]) : []);
    const kalan = new Set(uyan.map(({ p }) => p.id));
    for (const [id, s] of kartlar) if (!kalan.has(id)) { s.li.remove(); kartlar.delete(id); }
    const giren = [];
    const bas = ilk ? 1 : 0;
    uyan.forEach(({ p, s: { karar } }, i) => {
      let s = kartlar.get(p.id);
      const yeni = p.id === eklenen;
      if (yeni) eklenen = '';
      if (!s) {
        const a = h('a', { class: 'kart' });
        s = { a, li: h('li', {}, a) };
        kartlar.set(p.id, s);
        if (ayni || yeni) giren.push(s.li);
      }
      yaz(s, p, karar);
      if (liste.children[i + bas] !== s.li) liste.insertBefore(s.li, liste.children[i + bas] || null);
    });
    if (kayar) {
      const gecis = { ...GECIS, delay: document.querySelector('dialog.yan[open]') ? PANEL_PAYI_MS : 0 };
      for (const li of giren) li.animate([{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], gecis);
      for (const [id, once] of yerler) {
        const s = kartlar.get(id);
        if (!s) continue;
        const { left, top } = yeri(s.li);
        if (once.left !== left || once.top !== top) s.li.animate([{ transform: `translate(${once.left - left}px, ${once.top - top}px)` }, { transform: 'none' }], gecis);
      }
      if (gorunum && oncekiSuzgec !== bitenler && !giren.length) for (const { li } of kartlar.values()) li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    }
    gorunum = [sorgu.trim(), bitenler];
  }
  return { liste, ciz };
}

export function listeSayfasi(kok) {
  const oneri = h('div', { class: 'oneriler' });
  const oneriCiz = () => oneri.replaceChildren(benKimim() || yuklemeKarti() || '');
  yuklemeDinle(oneriCiz);
  const yeni = yazabilir() ? h('li', { class: 'yeni-kart' }, h('button', { type: 'button', onclick: () => projePenceresi(null, projeEklendi) },
    h('strong', {}, 'Yeni proje'), h('span', { class: 'kart-alt' }, h('i', { class: 'yaprak' }, simge('arti')), h('span', {}, 'Seri no, firma ve model yeter')))) : null;
  const girdi = h('input', { type: 'search', class: 'girdi', placeholder: 'Proje, firma ya da konuşulan ara', 'aria-label': 'Ara', oninput: () => { sorgu = girdi.value; guvenli(sayfa.ciz)(); } });
  const suzgec = [false, true].map((deger) => h('button', { type: 'button', onclick: () => { bitenler = deger; guvenli(sayfa.ciz)(); } }));
  const secim = h('div', { class: 'secim kayan', role: 'group', 'aria-label': 'Projeler' }, h('i', { class: 'secim-im' }), suzgec);
  const arac = h('div', { class: 'arac' }, h('label', { class: 'arama' }, simge('ara'), girdi), secim);
  const aracKarti = h('div', { class: 'arac-kart' });
  const kartlar = kartListesi(yeni);
  const bos = h('div', { class: 'liste-bos', hidden: true });
  let bosHali = ''; // aynı yazı yeniden çizilmez: eşitleme sırasında düğme odağını yitirmesin
  const bekle = iskelet();
  const sayfa = {
    anahtar: 'liste',
    baslik: 'Dolfin Proje',
    async ciz() {
      const hepsi = (await depo.projeler()).sort((a, b) => sonHareket(b).localeCompare(sonHareket(a)));
      if (sayfa.kapandi) return;
      const dolu = hepsi.length > 0;
      const aliniyor = !dolu && ilkEsitleme();
      const hicYok = !dolu && !aliniyor;
      oneriCiz();
      arac.hidden = hicYok;
      aracKarti.classList.toggle('bos', hicYok);
      girdi.disabled = aliniyor;
      if (girdi.value !== sorgu) girdi.value = sorgu;
      const aranan = sorgu.trim();
      if (yeni) yeni.hidden = !dolu || !!aranan; // boş ekranda aynı düğme yazının altındadır
      const biten = hepsi.filter((p) => p.bitti).length;
      if (!biten) bitenler = false;
      secim.hidden = !biten || !!aranan;
      secim.dataset.secili = bitenler ? 'biten' : 'devam';
      [['Devam eden', hepsi.length - biten], ['Tamamlanan', biten]].forEach(([yazi, sayi], i) => { suzgec[i].replaceChildren(yazi, ' ', h('b', {}, String(sayi))); suzgec[i].setAttribute('aria-pressed', String(bitenler === !!i)); });
      const uyan = aranan
        ? hepsi.map((p) => ({ p, s: ara(p, aranan) })).filter((x) => x.s)
        : hepsi.filter((p) => !!p.bitti === bitenler).map((p) => ({ p, s: {} }));
      kartlar.ciz(uyan);
      kartlar.liste.hidden = !uyan.length && (!yeni || yeni.hidden);
      if (!aliniyor) bekle.remove();
      const hal = hicYok ? 'yok' : aranan || ' ';
      bos.hidden = !!uyan.length || aliniyor;
      if (bos.hidden || hal === bosHali) return;
      bosHali = hal;
      bos.replaceChildren(...(!hicYok
        ? aranan ? [h('strong', {}, 'Sonuç yok'), h('p', {}, `“${aranan}” hiçbir projede ya da toplantıda geçmiyor.`)] : [h('strong', {}, 'Devam eden proje yok'), h('p', {}, 'Bütün projeler tamamlanmış.')]
        : [h('strong', {}, 'Henüz proje yok'), ...(yazabilir()
          ? [h('p', {}, 'Seri no, firma ve makine modelini yazıp ilk projeyi ekleyin. Toplantılar, kararlar ve fotoğraflar projenin içinde toplanır.'), h('div', {}, yeniProjeDugmesi(projeEklendi), h('a', { class: 'btn', href: '#/yardim' }, 'Nasıl kullanılır?'))]
          : [h('p', {}, 'Açılan projeler burada görünür.')])]));
    }
  };
  acikListe = sayfa;
  kok.replaceChildren(aracKarti, oneri, kartlar.liste, bos, bekle);
  ustArac(arac, aracKarti);
  return sayfa;
}

/* ── Yapılacaklar: aciliyetine göre üç kart ── */

/** Türkçe Excel'in çift tıklayınca düzgün açtığı biçim: noktalı virgül, UTF-8 işareti */
export function isTablosu(liste) {
  // Formül gibi başlayan yazı Excel'de çalışmasın
  const hucre = (v) => `"${String(v || '').replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
  return `\ufeff${[['Seri no', 'Firma', 'Model', 'İş', 'Sorumlu', 'Termin', 'Toplantı'], ...liste.map(({ proje: p, kayit: k }) => [p.seriNo, p.firma, p.model, k.metin, k.sorumlu, k.termin && kisaGun(k.termin), kisaGun(k.tarih)])]
    .map((s) => s.map(hucre).join(';')).join('\r\n')}\r\n`;
}
function indir(ad, metin) {
  const a = h('a', { href: URL.createObjectURL(new Blob([metin], { type: 'text/csv' })), download: ad });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

let secilen = '';
export const benimIslerim = () => { secilen = benimAdim(); };

export function acikSayfasi(kok) {
  const sec = h('select', { class: 'girdi', 'aria-label': 'Sorumlu', onchange: () => { secilen = sec.value; guvenli(sayfa.ciz)(); } });
  const oneri = h('div', { class: 'oneriler' });
  const kutu = h('div');
  let gosterilen = [];
  const excel = h('button', { type: 'button', class: 'btn', title: 'Görünen işleri Excel dosyası olarak indir', onclick: () => indir(`Yapılacaklar ${bugun()}.csv`, isTablosu(gosterilen)) }, simge('tablo'), 'Excel');
  const arac = h('div', { class: 'arac' }, sec, excel);
  const aracKarti = h('div', { class: 'arac-kart' });
  const isKarti = ({ proje: p, kayit: k }) => h('div', { class: 'is-kart' }, tik(p.id, k, true),
    h('div', {}, h('a', { class: 'karar-metin', href: `#/p/${p.id}/k/${k.id}` }, k.metin), kararBilgisi(k, { yazan: false, sayacli: true }),
      h('a', { class: 'is-proje', href: `#/p/${p.id}` }, h('strong', {}, p.seriNo), ` ${p.firma}`)),
    k.termin ? yaprak(k.termin) : '');
  const sayfa = {
    anahtar: 'acik',
    baslik: 'Yapılacaklar · Dolfin Proje',
    async ciz() {
      const projeler = await depo.projeler();
      if (sayfa.kapandi) return;
      const kisiler = new Map(acikIsler(projeler).flatMap((g) => g.kararlar.flatMap(sorumlular)).map((s) => [sade(s), s]));
      const sorumlu = kisiler.has(sade(secilen)) ? secilen : '';
      sec.hidden = !kisiler.size;
      const gercekAd = kisiler.get(sade(sorumlu)) || '';
      const benim = kisiler.get(sade(benimAdim()));
      if (benim) kisiler.delete(sade(benim));
      sec.replaceChildren(h('option', { value: '' }, 'Bütün sorumlular'), benim ? h('option', { value: benim }, 'Benim işlerim') : '', ...[...kisiler.values()].sort((a, b) => a.localeCompare(b, 'tr')).map((s) => h('option', { value: s }, s)));
      sec.value = gercekAd;
      const g = isGruplari(projeler, bugun(), sorumlu);
      gosterilen = [...g.geciken, ...g.yakin, ...g.sonra];
      excel.hidden = !gosterilen.length;
      const toplam = g.geciken.length + g.yakin.length + g.sonra.length;
      aracKarti.classList.toggle('bos', sec.hidden && excel.hidden);
      oneri.replaceChildren((toplam && bildirimKarti()) || '');
      kutu.className = toplam ? 'pano' : 'bos';
      kutu.replaceChildren(...(toplam
        ? [['gec', 'Gecikmiş', g.geciken], ['yakin', 'Bu hafta', g.yakin], ['sonra', 'Daha sonra', g.sonra]].map(([sinif, baslik, l]) => h('section', { class: `sutun ${sinif}` },
          h('h2', {}, baslik, h('span', {}, String(l.length))), l.length ? l.map(isKarti) : h('p', { class: 'sutun-bos' }, 'İş yok')))
        : ilkEsitleme() && !projeler.length ? ['İşler alınıyor…'] : [h('strong', {}, 'Açık iş yok'), 'Toplantılarda “İş” olarak yazılanlar bütün projelerden burada toplanır.']));
    }
  };
  kok.replaceChildren(aracKarti, oneri, kutu);
  ustArac(arac, aracKarti);
  return sayfa;
}
