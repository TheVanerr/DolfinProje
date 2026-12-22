/* Listeler: projeler (#/) ve bütün projelerin açık işleri (#/acik) */

import { avatarlar, bugun, gunYaz, h, kisaGun, simge } from './arac.js';
import { acikIsler, acikMi, ara, fotograflar, gecikti, isGruplari, kapakFotosu, kararlar, sade, sonHareket, sorumlular, toplantiGunleri, turu } from './cekirdek.js';
import { depo, guvenli, ilkEsitleme, oturum, yazabilir } from './baglam.js';
import { resimKoy } from './fotolar.js';
import { kararBilgisi, tik } from './karar.js';
import { yeniProjeDugmesi } from './pencere.js';

/* ── Projeler ── */

let sorgu = '';
let bitenler = false;

function projeKarti(p, bulunan) {
  const isler = kararlar(p).filter((k) => turu(k) === 'is');
  const acik = isler.filter(acikMi);
  const geciken = acik.filter((k) => gecikti(k, bugun())).length;
  const [sonToplanti] = toplantiGunleri(p);
  const kapak = kapakFotosu(p);
  const resim = h('div', { class: 'kart-resim' }, simge('resim'));
  if (kapak) resimKoy(resim, p.id, kapak);
  const rozet = p.bitti ? ['bitti', 'Tamamlandı'] : geciken ? ['gec', `${geciken} gecikmiş`] : acik.length ? ['', `${acik.length} açık iş`] : null;
  const kisiler = [...new Map(acik.flatMap(sorumlular).map((s) => [sade(s), s])).values()];
  return h('a', { class: 'kart', href: `#/p/${p.id}${bulunan ? `/k/${bulunan.id}` : ''}` },
    h('div', { class: 'kart-ust' }, resim, rozet && h('span', { class: `kart-rozet ${rozet[0]}` }, rozet[1]), h('div', { class: 'kart-seri' }, p.seriNo)),
    h('div', { class: 'kart-ic' },
      h('div', { class: 'kart-firma' }, p.firma),
      h('div', { class: 'kart-model' }, p.model),
      bulunan && h('div', { class: 'kart-bulunan' }, bulunan.metin),
      isler.length > 0 && h('div', { class: 'ilerleme', title: 'Yapılan işler' },
        h('span', {}, `${isler.length - acik.length}/${isler.length} iş yapıldı`), h('progress', { max: isler.length, value: isler.length - acik.length })),
      h('div', { class: 'kart-alt' },
        h('span', { title: 'Son toplantı' }, simge('takvim'), sonToplanti ? kisaGun(sonToplanti) : 'Toplantı yok'),
        h('span', { title: 'Fotoğraf' }, simge('resim'), String(fotograflar(p).length)),
        kisiler.length > 0 && avatarlar(kisiler))));
}

function ozetKartlari(hepsi) {
  const g = isGruplari(hepsi, bugun());
  const kart = (sinif, ad, sayi, yazi, href) => h(href ? 'a' : 'div', { class: `ozet ${sinif}`, href }, h('span', { class: 'ozet-im' }, simge(ad)), h('strong', {}, String(sayi)), h('span', {}, yazi));
  return [
    kart('ilk', 'pano', hepsi.filter((p) => !p.bitti).length, 'devam eden proje'),
    kart('', 'liste', g.geciken.length + g.yakin.length + g.sonra.length, 'açık iş', '#/acik'),
    kart('', 'takvim', g.yakin.length, 'iş bu hafta', '#/acik'),
    kart(g.geciken.length ? 'gec' : '', 'saat', g.geciken.length, 'gecikmiş iş', '#/acik')
  ];
}

export function listeSayfasi(kok) {
  const kutu = h('div');
  const ozetler = h('div', { class: 'ozetler' });
  const selam = h('h1');
  const secim = h('div', { class: 'secim', role: 'group', 'aria-label': 'Projeler' });
  const sayfa = {
    anahtar: 'liste',
    baslik: 'Dolfin Proje',
    async ciz() {
      const hepsi = (await depo.projeler()).sort((a, b) => sonHareket(b).localeCompare(sonHareket(a)));
      if (sayfa.kapandi) return;
      const ad = ((oturum.ben || {}).a || '').split(' ')[0];
      selam.textContent = ad ? `Merhaba ${ad}` : 'Projeler';
      ozetler.hidden = !hepsi.length;
      ozetler.replaceChildren(...ozetKartlari(hepsi));
      const aranan = sorgu.trim();
      const biten = hepsi.filter((p) => p.bitti).length;
      if (!biten) bitenler = false;
      secim.hidden = !biten || !!aranan;
      secim.replaceChildren(...[[false, `Devam eden ${hepsi.length - biten}`], [true, `Tamamlanan ${biten}`]].map(([deger, yazi]) => h('button', {
        type: 'button', 'aria-pressed': String(bitenler === deger), onclick: () => { bitenler = deger; guvenli(sayfa.ciz)(); }
      }, yazi)));
      const uyan = aranan
        ? hepsi.map((p) => ({ p, s: ara(p, aranan) })).filter((x) => x.s)
        : hepsi.filter((p) => !!p.bitti === bitenler).map((p) => ({ p, s: {} }));
      if (uyan.length) {
        kutu.className = 'kartlar';
        kutu.replaceChildren(...uyan.map((x) => projeKarti(x.p, x.s.karar)));
        return;
      }
      kutu.className = 'bos';
      if (aranan) kutu.replaceChildren(h('strong', {}, 'Sonuç yok'), `“${aranan}” hiçbir projede ya da toplantıda geçmiyor.`);
      else if (hepsi.length) kutu.replaceChildren(h('strong', {}, 'Devam eden proje yok'), 'Bütün projeler tamamlanmış.');
      else if (ilkEsitleme()) kutu.replaceChildren('Projeler alınıyor…');
      else kutu.replaceChildren(h('strong', {}, 'Henüz proje yok'), yazabilir() ? 'Yeni proje düğmesine basıp seri no, firma ve makine modelini yazın.' : 'Açılan projeler burada görünür.');
    }
  };
  kok.replaceChildren(
    h('div', { class: 'sayfa-bas' }, h('div', {}, selam, h('p', {}, gunYaz(bugun()))), yeniProjeDugmesi()),
    ozetler,
    h('div', { class: 'arac' },
      h('label', { class: 'arama' }, simge('ara'), h('input', { type: 'search', class: 'girdi', value: sorgu, placeholder: 'Proje ya da toplantı ara', 'aria-label': 'Ara', oninput: (e) => { sorgu = e.target.value; guvenli(sayfa.ciz)(); } })),
      secim),
    kutu);
  return sayfa;
}

/* ── Yapılacaklar: aciliyetine göre üç sütun ── */

let secilen = '';

export function acikSayfasi(kok) {
  const sec = h('select', { class: 'girdi', 'aria-label': 'Sorumlu', onchange: () => { secilen = sec.value; guvenli(sayfa.ciz)(); } });
  const alt = h('p');
  const kutu = h('div');
  const isKarti = ({ proje: p, kayit: k }) => h('div', { class: 'karar is' }, tik(p.id, k, true),
    h('div', {}, h('a', { class: 'karar-metin', href: `#/p/${p.id}/k/${k.id}` }, k.metin), kararBilgisi(k, { yazan: false }),
      h('a', { class: 'is-proje', href: `#/p/${p.id}` }, h('strong', {}, p.seriNo), ` ${p.firma}`)));
  const sayfa = {
    anahtar: 'acik',
    baslik: 'Yapılacaklar · Dolfin Proje',
    async ciz() {
      const projeler = await depo.projeler();
      if (sayfa.kapandi) return;
      const kisiler = new Map(acikIsler(projeler).flatMap((g) => g.kararlar.flatMap(sorumlular)).map((s) => [sade(s), s]));
      if (!kisiler.has(sade(secilen))) secilen = '';
      sec.hidden = !kisiler.size;
      const benim = kisiler.get(sade((oturum.ben || {}).a));
      if (benim) kisiler.delete(sade(benim));
      sec.replaceChildren(h('option', { value: '' }, 'Bütün sorumlular'), benim ? h('option', { value: benim }, 'Benim işlerim') : '', ...[...kisiler.values()].sort((a, b) => a.localeCompare(b, 'tr')).map((s) => h('option', { value: s }, s)));
      sec.value = secilen;
      const g = isGruplari(projeler, bugun(), secilen);
      const toplam = g.geciken.length + g.yakin.length + g.sonra.length;
      alt.textContent = toplam ? `${toplam} açık iş` : '';
      kutu.className = toplam ? 'pano' : 'bos';
      kutu.replaceChildren(...(toplam
        ? [['gec', 'Gecikmiş', g.geciken], ['yakin', 'Bu hafta', g.yakin], ['sonra', 'Daha sonra', g.sonra]].map(([sinif, baslik, l]) => h('section', { class: `sutun ${sinif}` },
          h('h2', {}, baslik, h('span', {}, String(l.length))), l.length ? l.map(isKarti) : h('p', { class: 'sutun-bos' }, 'İş yok')))
        : ilkEsitleme() && !projeler.length ? ['İşler alınıyor…'] : [h('strong', {}, 'Açık iş yok'), 'Toplantılarda “İş” olarak yazılanlar bütün projelerden burada toplanır.']));
    }
  };
  kok.replaceChildren(h('div', { class: 'sayfa-bas' }, h('div', {}, h('h1', {}, 'Yapılacaklar'), alt), sec), kutu);
  return sayfa;
}
