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
  takvim: 'M3.500 5h13v11.500h-13zM3.500 8.500h13M7 3v3.500M13 3v3.500'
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

/** Yerel takvim günü: yyyy-aa-gg */
export function gunOku(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const bugun = () => gunOku(new Date());
export const gunYaz = (gun) => new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
export const kisaGun = (t) => new Date(t.length === 10 ? `${t}T12:00` : t).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const tarihSaat = (t) => new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const boyutYaz = (b) => (b >= 1e6 ? `${(b / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/** Yazı kutusu içeriği kadar uzar */
export const boyla = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
