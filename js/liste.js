/* Listeler: projeler (#/) ve bütün projelerin açık kararları (#/acik) */

import { h, kisaGun, simge } from './arac.js';
import { acikKararlar, ara, fotograflar, kapakFotosu, kararlar, sade, sonHareket, sorumlular } from './cekirdek.js';
import { depo, guvenli, ilkEsitleme, yazabilir } from './baglam.js';
import { resimKoy } from './fotolar.js';
import { kararBilgisi, tik } from './karar.js';
import { yeniProjeDugmesi } from './pencere.js';

/* ── Projeler ── */

let sorgu = '';
let bitenler = false;

function projeKarti(p, bulunan) {
  const liste = kararlar(p);
  const acik = p.bitti ? 0 : liste.filter((k) => !k.yapildi).length;
  const kapak = kapakFotosu(p);
  const resim = h('div', { class: 'kart-resim' }, simge('resim'));
  if (kapak) resimKoy(resim, p.id, kapak);
  return h('a', { class: 'kart', href: `#/p/${p.id}${bulunan ? `/k/${bulunan.id}` : ''}` }, resim,
    h('div', { class: 'kart-ic' },
      h('div', { class: 'kart-seri' }, p.seriNo),
      h('div', { class: 'kart-model' }, p.model),
      h('div', { class: 'kart-firma' }, p.firma),
      bulunan && h('div', { class: 'kart-bulunan' }, bulunan.metin),
      h('div', { class: 'kart-alt' },
        h('span', {}, `${liste.length} karar${acik ? ` (${acik} açık)` : ''} · ${fotograflar(p).length} fotoğraf`),
        liste.length ? h('span', { title: 'Son toplantı' }, kisaGun(liste[0].tarih)) : null)));
}

export function listeSayfasi(kok) {
  const kutu = h('div');
  const secim = h('div', { class: 'secim', role: 'group', 'aria-label': 'Projeler' });
  const sayfa = {
    anahtar: 'liste',
    baslik: 'Dolfin Proje',
    async ciz() {
      const hepsi = (await depo.projeler()).sort((a, b) => sonHareket(b).localeCompare(sonHareket(a)));
      if (sayfa.kapandi) return;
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
      if (aranan) kutu.replaceChildren(h('strong', {}, 'Sonuç yok'), `“${aranan}” hiçbir projede ya da kararda geçmiyor.`);
      else if (hepsi.length) kutu.replaceChildren(h('strong', {}, 'Devam eden proje yok'), 'Bütün projeler tamamlanmış.');
      else if (ilkEsitleme()) kutu.replaceChildren('Projeler alınıyor…');
      else kutu.replaceChildren(h('strong', {}, 'Henüz proje yok'), yazabilir() ? h('div', {}, 'Seri no, firma ve makine modeliyle ilk projeyi açın.', h('br'), yeniProjeDugmesi()) : 'Açılan projeler burada görünür.');
    }
  };
  kok.replaceChildren(
    h('div', { class: 'arac' },
      h('input', { type: 'search', class: 'girdi', value: sorgu, placeholder: 'Proje ya da karar ara', 'aria-label': 'Ara', oninput: (e) => { sorgu = e.target.value; guvenli(sayfa.ciz)(); } }),
      yeniProjeDugmesi()),
    secim, kutu);
  return sayfa;
}

/* ── Açık kararlar ── */

let secilen = '';

export function acikSayfasi(kok) {
  const sec = h('select', { class: 'girdi', 'aria-label': 'Sorumlu', onchange: () => { secilen = sec.value; guvenli(sayfa.ciz)(); } });
  const sayi = h('span');
  const kutu = h('div');
  const sayfa = {
    anahtar: 'acik',
    baslik: 'Açık kararlar · Dolfin Proje',
    async ciz() {
      const projeler = await depo.projeler();
      if (sayfa.kapandi) return;
      const hepsi = acikKararlar(projeler);
      const kisiler = new Map(hepsi.flatMap((g) => g.kararlar.flatMap(sorumlular)).map((s) => [sade(s), s]));
      if (!kisiler.has(sade(secilen))) secilen = '';
      sec.hidden = !kisiler.size;
      sec.replaceChildren(h('option', { value: '' }, 'Bütün sorumlular'), ...[...kisiler.values()].sort((a, b) => a.localeCompare(b, 'tr')).map((s) => h('option', { value: s }, s)));
      sec.value = secilen;
      const gruplar = secilen ? acikKararlar(projeler, secilen) : hepsi;
      sayi.textContent = gruplar.reduce((t, g) => t + g.kararlar.length, 0) || '';
      kutu.className = gruplar.length ? '' : 'bos';
      kutu.replaceChildren(...(gruplar.length
        ? gruplar.map(({ proje: p, kararlar: l }) => h('section', { class: 'toplanti' },
          h('h3', {}, h('a', { href: `#/p/${p.id}` }, h('strong', {}, p.seriNo), ` ${p.firma} · ${p.model}`)),
          l.map((k) => h('div', { class: 'karar' }, tik(p.id, k, true),
            h('div', {}, h('a', { class: 'karar-metin', href: `#/p/${p.id}/k/${k.id}` }, k.metin), kararBilgisi(k, { toplanti: true }))))))
        : ilkEsitleme() && !projeler.length ? ['Kararlar alınıyor…'] : [h('strong', {}, 'Açık karar yok'), 'Yapılmayı bekleyen kararlar bütün projelerden burada toplanır.']));
    }
  };
  kok.replaceChildren(h('div', { class: 'arac acik-bas' }, h('h1', {}, 'Açık kararlar', sayi), sec), kutu);
  return sayfa;
}
