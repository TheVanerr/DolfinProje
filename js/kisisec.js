/* Kişi seçimi: ekipteki herkes ekranda durur, dokununca seçilir. Açılır liste yoktur. */

import { avatar, h, simge } from './arac.js';
import { adlar, sade, tekAdlar } from './cekirdek.js';

export const ayniAd = (a, b) => sade(a) === sade(b);

/** buyuk: yuvarlak büyük düğmeler (katılanlar); yoksa küçük (sorumlu) · herkes: hepsini seçen düğme · baska: listede olmayan ad yazılabilir
    degisti(fn): seçili adlar listesini fn ile değiştirir. @returns { kutu, ciz(bilinen adlar, seçili adlar, ekip) } */
export function kisiSecici({ buyuk = false, herkes = false, baska = true, yazi, degisti }) {
  const liste = h('div', { class: buyuk ? 'yuzler' : 'cipler', role: 'group', 'aria-label': yazi });
  const yeni = h('input', { class: 'girdi', maxLength: 120, autocomplete: 'off', placeholder: 'Ad yazıp Enter; birden çoksa virgülle', 'aria-label': 'Listede olmayan kişi' });
  const satir = h('div', { class: 'yeni-kisi', hidden: true }, yeni, h('button', { type: 'button', class: 'btn', onclick: () => ekle() }, 'Ekle'));
  function ekle() {
    const yeniler = adlar(yeni.value);
    yeni.value = '';
    satir.hidden = true;
    if (yeniler.length) degisti((l) => tekAdlar([...l, ...yeniler]));
  }
  yeni.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); ekle(); }
    if (e.key === 'Escape') { yeni.value = ''; satir.hidden = true; }
  });
  yeni.addEventListener('blur', () => { if (yeni.value.trim()) ekle(); });

  /** Küçük düğmede ön ad yeter; aynı ön addan iki kişi varsa tam ad */
  const kisa = (ad, hepsi) => {
    const on = ad.split(' ')[0];
    return on.length > 1 && !/[.()]/.test(ad) && hepsi.filter((x) => ayniAd(x.split(' ')[0], on)).length === 1 ? on : ad;
  };
  function ciz(bilinen, secili, ekip = []) {
    const hepsi = tekAdlar([...bilinen, ...secili]);
    const varMi = (ad) => secili.some((x) => ayniAd(x, ad));
    const tam = ekip.length > 1 && ekip.every(varMi);
    const ek = (ad, ne, tikla, basili) => h('button', { type: 'button', class: buyuk ? 'yuz ek' : 'cip ek', title: ne, 'aria-pressed': basili, onclick: tikla },
      h('span', { class: 'avatar' }, simge(ad)), h('b', {}, ne));
    liste.replaceChildren(...hepsi.map((ad) => {
      const [on, ...soy] = ad.split(' ');
      const s = varMi(ad);
      return h('button', {
        type: 'button', class: buyuk ? 'yuz' : 'cip', title: ad, 'aria-label': ad, 'aria-pressed': String(s),
        onclick: () => degisti((l) => (l.some((x) => ayniAd(x, ad)) ? l.filter((x) => !ayniAd(x, ad)) : [...l, ad]))
      }, s ? h('span', { class: 'avatar' }, simge('tik')) : avatar(ad), buyuk ? [h('b', {}, on), h('small', {}, soy.join(' '))] : h('b', {}, kisa(ad, hepsi)));
    }),
    ...(herkes && ekip.length > 1 ? [ek('kisiler', 'Herkes', () => degisti((l) => (tam ? l.filter((x) => !ekip.some((e) => ayniAd(e, x))) : tekAdlar([...l, ...ekip]))), String(tam))] : []),
    ...(baska ? [ek('arti', 'Başka', () => { satir.hidden = !satir.hidden; if (!satir.hidden) yeni.focus(); })] : []));
  }
  return { kutu: h('div', { class: 'kisi-sec' }, liste, satir), ciz };
}
