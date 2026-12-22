/* Tarih ve saat seçimi: dokunulan bir takvim. Saat isteniyorsa günden sonra saat ekranı gelir.
   Tarayıcının kendi tarih kutusu kullanılmaz: her cihazda başka görünür, küçüktür, saati ayrı sorar. */

import { bugun, gunAdi, h, simge } from './arac.js';
import { aySayfasi, gunEkle } from './cekirdek.js';
import { pencere } from './pencere.js';

const GUNLER = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
const iki = (n) => String(n).padStart(2, '0');
const DAKIKALAR = Array.from({ length: 12 }, (_, i) => iki(i * 5));
const saatler = (bas, son) => Array.from({ length: son - bas + 1 }, (_, i) => iki(bas + i));
const GUNDUZ = saatler(8, 19);
const OTEKI = [...saatler(20, 23), ...saatler(0, 7)];
const dugme = (yazi, onclick, sinif = '') => h('button', { type: 'button', class: `btn ${sinif}`, onclick }, yazi);

/** gun: seçili gün · saatOku(gün): o günün saati; verilirse saat de sorulur · adim: hangi ekranla açılsın ('gun' ya da 'saat')
    isaretli: noktayla gösterilen günler · kaldir: tarih boş bırakılabilir · yer: açılan düğme · secildi({ gun, saat }) */
export function takvimAc({ baslik, gun = '', saatOku = null, adim = 'gun', isaretli = [], kaldir = false, yer, secildi }) {
  let secili = gun;
  let odak = gun || bugun();
  let ay = odak.slice(0, 7);
  let saat = saatOku ? saatOku(gun) : '';
  let hepsi = OTEKI.includes(saat.slice(0, 2));
  const kutu = h('div', { class: 'pencere takvim' });
  const bitir = (sonuc) => { d.close(); secildi(sonuc); };

  function gunSec(g) {
    if (!saatOku) { bitir({ gun: g, saat: '' }); return; }
    if (g !== secili) saat = saatOku(g);
    secili = odak = g;
    adim = 'saat';
    ciz();
  }
  function aya(n) {
    odak = `${gunEkle(`${ay}-15`, n * 30).slice(0, 7)}-01`;
    ay = odak.slice(0, 7);
    ciz(`[data-ay="${n}"]`);
  }
  const TUSLAR = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const gunler = () => [
    h('div', { class: 'ay-bas' },
      h('button', { type: 'button', class: 'simge-btn', 'data-ay': '-1', 'aria-label': 'Önceki ay', onclick: () => aya(-1) }, simge('geri')),
      h('strong', { 'aria-live': 'polite' }, new Date(`${ay}-15T12:00`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })),
      h('button', { type: 'button', class: 'simge-btn', 'data-ay': '1', 'aria-label': 'Sonraki ay', onclick: () => aya(1) }, simge('ileri'))),
    h('div', { class: 'gunler', onkeydown: (e) => {
      if (!TUSLAR[e.key]) return;
      e.preventDefault();
      odak = gunEkle(odak, TUSLAR[e.key]);
      ay = odak.slice(0, 7);
      ciz(`[data-gun="${odak}"]`);
    } }, GUNLER.map((g) => h('span', { 'aria-hidden': 'true' }, g)), aySayfasi(ay).map((g) => h('button', {
      type: 'button', 'data-gun': g, class: [!g.startsWith(ay) && 'baska', isaretli.includes(g) && 'dolu'].filter(Boolean).join(' '),
      tabindex: g === odak ? '0' : '-1', 'aria-pressed': String(g === secili), 'aria-current': g === bugun() ? 'date' : null,
      'aria-label': `${gunAdi(g)}${isaretli.includes(g) ? ', toplantı var' : ''}`, onclick: () => gunSec(g)
    }, String(Number(g.slice(8))))))];

  const secenekler = (ad, liste, deger, sec) => h('div', { class: 'saatler', role: 'group', 'aria-label': ad }, liste.map((x) => h('button', { type: 'button', 'aria-pressed': String(x === deger), onclick: () => sec(x) }, x)));
  const saatEkrani = () => {
    const [s, dk] = saat.split(':');
    return [
      h('div', { class: 'saat-yazi', 'aria-live': 'polite' }, h('b', { class: s ? '' : 'bos-saat' }, s || '––'), ':', h('b', { class: dk ? '' : 'bos-saat' }, dk || '––')),
      h('div', { class: 'saat-bas' }, 'Saat', dugme(hepsi ? 'Gündüz saatleri' : 'Diğer saatler', () => { hepsi = !hepsi; ciz(); }, 'sade')),
      secenekler('Saat', hepsi ? OTEKI : GUNDUZ, s, (x) => { saat = `${x}:${dk || '00'}`; ciz(); }),
      h('div', { class: 'saat-bas' }, 'Dakika'),
      secenekler('Dakika', DAKIKALAR, dk, (x) => { saat = `${s || iki(new Date().getHours())}:${x}`; ciz(); })];
  };
  const simdiki = () => { const n = new Date(); saat = `${iki(n.getHours())}:${iki(n.getMinutes() - (n.getMinutes() % 5))}`; hepsi = OTEKI.includes(saat.slice(0, 2)); ciz(); };

  function ciz(odaklan = '') {
    const adimlar = saatOku && h('div', { class: 'secim' }, [['gun', 'takvim', gunAdi(secili)], ['saat', 'saat', saat || 'Saat']].map(([a, s, yazi]) => h('button', {
      type: 'button', 'aria-pressed': String(a === adim), onclick: () => { adim = a; ciz(); }
    }, simge(s), yazi)));
    kutu.replaceChildren(...[h('div', { class: 'takvim-bas' }, h('h2', {}, baslik), h('button', { type: 'button', class: 'simge-btn', 'aria-label': 'Vazgeç', title: 'Vazgeç', onclick: () => d.close() }, simge('kapat'))), adimlar, ...(adim === 'gun' ? gunler() : saatEkrani()),
      h('div', { class: 'pencere-alt' },
        adim === 'gun' ? dugme('Bugün', () => gunSec(bugun()), 'sade') : dugme('Şimdi', simdiki, 'sade'),
        adim === 'gun' ? kaldir && secili && dugme('Tarihi kaldır', () => bitir({ gun: '', saat: '' }), 'sade tehlike') : saat && dugme('Saati kaldır', () => { saat = ''; ciz(); }, 'sade tehlike'),
        saatOku && dugme('Tamam', () => bitir({ gun: secili, saat }), 'ana sagda'))].filter(Boolean));
    if (odaklan) kutu.querySelector(odaklan).focus();
    yerlestir();
  }
  /** Bilgisayarda ve tablette açılan düğmenin yanında, telefonda ortada */
  function yerlestir() {
    if (!d || !yer || innerWidth < 700) return;
    const r = yer.getBoundingClientRect();
    const sigdir = (v, boy, en) => Math.max(12, Math.min(v, en - boy - 12));
    d.style.margin = '0';
    d.style.left = `${sigdir(r.left, d.offsetWidth, innerWidth)}px`;
    d.style.top = `${sigdir(r.bottom + 8, d.offsetHeight, innerHeight)}px`;
  }
  let d = null;
  ciz();
  d = pencere(kutu);
  d.classList.add('kucuk');
  yerlestir();
}

/** Tarihi gösteren düğme; dokununca takvim açılır. value okunur ve yazılır */
export function tarihAlani({ value = '', etiket, bos = 'Tarih seç', kaldir = false, isaretli = () => [], degisti = () => {} }) {
  let deger = value || '';
  const yazi = h('span');
  const kutu = h('button', { type: 'button', class: 'btn tarih', onclick: () => takvimAc({
    baslik: etiket, gun: deger, kaldir, isaretli: isaretli(), yer: kutu, secildi: ({ gun }) => { yaz(gun); degisti(gun); }
  }) }, simge('takvim'), yazi);
  function yaz(v) {
    deger = v || '';
    yazi.textContent = deger ? gunAdi(deger) : bos;
    kutu.classList.toggle('secili', !!deger);
    kutu.setAttribute('aria-label', `${etiket}: ${deger ? gunAdi(deger) : 'seçilmedi'}`);
  }
  yaz(deger);
  return { kutu, get value() { return deger; }, set value(v) { yaz(v); } };
}
