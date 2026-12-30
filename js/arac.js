/* Ortak küçük araçlar. Kullanıcı metni her yerde textContent ile yazılır, HTML olarak yorumlanmaz. */

export function h(etiket, ozellik = {}, ...cocuk) {
  const e = document.createElement(etiket);
  for (const [ad, deger] of Object.entries(ozellik || {})) {
    if (deger === undefined || deger === null || deger === false) continue;
    if (ad.startsWith('on')) e.addEventListener(ad.slice(2), deger);
    else if (ad === 'class') e.className = deger;
    else if (ad in e && typeof deger !== 'string') e[ad] = deger;
    else e.setAttribute(ad, deger);
  }
  e.append(...cocuk.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}

const CIZIM = {
  geri: 'M12.5 4L6.5 10l6 6', ileri: 'M7.5 4l6 6-6 6', arti: 'M10 4v12M4 10h12', kapat: 'M5 5l10 10M15 5L5 15',
  kalem: 'M4 16l1-4 8.5-8.5 3 3L8 15zM11.5 5.5l3 3', sil: 'M3.5 5.5h13M8 5.5v-2h4v2M5.5 5.5l.8 11h7.4l.8-11M8.6 9v4.5M11.4 9v4.5',
  indir: 'M10 3v10M6 9.5l4 4 4-4M4 16.5h12', yildiz: 'M10 3l2.1 4.5 4.9.6-3.6 3.4.9 4.9L10 14l-4.300 2.400.9-4.900L3 8.100l4.900-.6z',
  kamera: 'M3 6.500h3l1.300-2h5.400l1.300 2h3v9.500H3zM10 8.200a2.900 2.900 0 100 5.800 2.900 2.900 0 000-5.800z',
  resim: 'M3 4h14v12H3zM3 13.500l4-4 3.500 3.500 2.500-2.500 4 4M13 7.200v.01',
  tik: 'M4.500 10.500l3.800 3.800 7.200-8', paylas: 'M10 12.500V3M6.500 6L10 2.500 13.500 6M4.500 9.500v7h11v-7',
  kisi: 'M10 9.500a3.100 3.100 0 100-6.200 3.100 3.100 0 000 6.200zM3.800 16.800c.6-3.100 3-4.600 6.200-4.600s5.600 1.500 6.200 4.600',
  yazdir: 'M6 7.500V3h8v4.500M6 14H3.500V7.500h13V14H14M6 11.500h8V17H6z',
  pano: 'M3.500 3.500h5.500v5.500h-5.500zM11 3.500h5.500v5.500H11zM3.500 11h5.500v5.500h-5.500zM11 11h5.500v5.500H11z',
  liste: 'M3 5.500l1.500 1.500L7 4M3 13l1.500 1.500L7 11.500M10 5.500h7M10 13h7',
  kisiler: 'M7.500 9.500a2.800 2.800 0 100-5.600 2.800 2.800 0 000 5.600zM2.500 16.500c.4-2.900 2.300-4.300 5-4.300s4.600 1.400 5 4.300M13 4.200a2.700 2.700 0 010 5.100M14.500 12.600c1.700.6 2.700 1.900 3 3.900',
  saat: 'M10 3a7 7 0 100 14 7 7 0 000-14zM10 6v4.300l2.800 1.700', ara: 'M9 3.500a5.500 5.500 0 100 11 5.500 5.500 0 000-11zM13 13l4 4',
  not: 'M4 4h12v9H9l-3.500 3.500V13H4zM7 7.200h6M7 9.800h4', karar: 'M10 2.800l5.800 2.200v4.600c0 3.800-2.400 6.300-5.800 7.600-3.400-1.300-5.800-3.800-5.800-7.600V5zM7.300 9.800l2 2 3.500-3.800',
  mikrofon: 'M10 2.500a2.500 2.500 0 00-2.500 2.500v4.500a2.500 2.500 0 005 0V5A2.500 2.500 0 0010 2.500zM5 9.500a5 5 0 0010 0M10 14.500v3M7.500 17.500h5',
  telefon: 'M6 2.500h8v15H6zM9 15h2', tablo: 'M3.500 4h13v12h-13zM3.500 8h13M3.500 12h13M8 4v12',
  yardim: 'M10 3a7 7 0 100 14 7 7 0 000-14zM7.900 8.200a2.100 2.100 0 114.200 0c0 1.400-2.100 1.700-2.100 3.100M10 13.600v.01',
  zil: 'M5 14V9a5 5 0 0110 0v5l1.500 1.500h-13zM8.300 17.200a2 2 0 003.400 0M10 2.500V4',
  takvim: 'M3.500 5h13v11.500h-13zM3.500 8.500h13M7 3v3.500M13 3v3.500',
  onay: 'M7.5 3.5h5v3.5l-1 3.5h4v4h-11v-4h4l-1-3.5zM4.5 17h11'
};
export function simge(ad) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 20 20');
  s.setAttribute('class', 'i');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', CIZIM[ad]);
  s.append(p);
  return s;
}

const adParcalari = (ad) => String(ad || '?').replace(/\(.*?\)/g, '').trim().split(/[\s.]+/);
const basHarfler = (p) => ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] || '' : '')).toLocaleUpperCase('tr');
let ortakHarfler = new Set();
/** Ekipte baş harfleri aynı olanlar (Fatma Gün, Ferit Gök) ilk adlarının iki harfiyle ayrılır: Fa, Fe */
export function adlariTani(adlar) {
  const harfler = adlar.map((ad) => basHarfler(adParcalari(ad)));
  ortakHarfler = new Set(harfler.filter((x, i) => harfler.indexOf(x) !== i));
}
/** Adın baş harfleriyle yuvarlak işaret; ad yanında ayrıca yazmıyorsa title'dan okunur */
export function avatar(ad) {
  const p = adParcalari(ad);
  const harf = basHarfler(p);
  return h('span', { class: 'avatar', title: ad, 'aria-hidden': 'true' }, ortakHarfler.has(harf) ? p[0].slice(0, 2) : harf);
}
/** Üst üste binen avatarlar; fazlası sayıyla. Dar kartta sonuncusu da sayıya katılır (css: .avatarlar.sigdir) */
export const avatarlar = (adlar, en = 4, sigdir = false) => h('span', { class: `avatarlar${sigdir && adlar.length > en ? ' sigdir' : ''}`, title: adlar.join(', ') }, adlar.slice(0, en).map(avatar),
  adlar.length > en && h('span', { class: 'avatar fazla' }, `+${adlar.length - en}`), sigdir && adlar.length > en && h('span', { class: 'avatar fazla dar-sayi' }, `+${adlar.length - en + 1}`));

/** Yerel takvim günü: yyyy-aa-gg */
export function gunOku(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const bugun = () => gunOku(new Date());
export const gunYaz = (gun) => new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
/** Düğmede: "22 Aralık Sal"; yıl yalnız bu yıl değilse */
export const gunAdi = (gun) => (gun ? new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short', year: gun.slice(0, 4) === bugun().slice(0, 4) ? undefined : 'numeric' }) : '');
export const kisaGun = (t) => new Date(t.length === 10 ? `${t}T12:00` : t).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const tarihSaat = (t) => new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const boyutYaz = (b) => (b >= 1e6 ? `${(b / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/** Takvim yaprağı: üstünde ay, altında gün. Bugünün yaprağı koyu, günü olmayan yaprak boştur */
export function yaprak(gun) {
  if (!gun) return h('span', { class: 'yaprak yok' }, simge('takvim'));
  const d = new Date(`${gun}T12:00`);
  return h('time', { class: `yaprak${gun === bugun() ? ' bugun' : ''}`, datetime: gun, title: gunYaz(gun) }, h('i', {}, d.toLocaleDateString('tr-TR', { month: 'short' })), h('b', {}, String(d.getDate())));
}

/** Sayfanın araçları (arama, süzgeç) geniş ekranda üst çubukta, dar ekranda sayfanın başındaki kartta durur.
    Aynı düğüm taşınır: içindeki yazı kaybolmaz */
let genis = null;
let aracYeri = null;
export function ustArac(dugum, kart) {
  genis = genis || matchMedia('(min-width: 1281px)');
  const ust = document.getElementById('ust-arac');
  if (aracYeri) genis.removeEventListener('change', aracYeri);
  ust.replaceChildren();
  aracYeri = dugum && (() => { (genis.matches ? ust : kart).append(dugum); kart.hidden = genis.matches; });
  if (!aracYeri) return;
  genis.addEventListener('change', aracYeri);
  aracYeri();
}

/** Kişi cihazında hareketi azaltmışsa kaydırma ve geçiş yapılmaz */
export const azHareket = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Yazı kutusu içeriği kadar uzar */
export const boyla = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
