/* Onay ekranlarının çizimleri: makinenin ölçekli kutusu, PDF yaprağı ve henüz yüklenmemiş tasarımın yerini tutan çizgi resimler.
   Renkler css/stil.css > .cizim'dedir: güvenlik ilkesi satır içi biçime izin vermez */

const NS = 'http://www.w3.org/2000/svg';
function s(etiket, ozellik, ...cocuk) {
  const e = document.createElementNS(NS, etiket);
  for (const [ad, deger] of Object.entries(ozellik)) e.setAttribute(ad, deger);
  e.append(...cocuk.flat());
  return e;
}
const yol = (sinif, d) => s('path', { class: sinif, d });
const yazi = (x, y, metin, yer = 'middle') => s('text', { x, y, 'text-anchor': yer }, metin);

/** Türkçe binlik ayırıcıyla: 4.200 */
export const sayiYaz = (n) => Number(n).toLocaleString('tr-TR');
export const olcuYaz = ({ boy, en, yukseklik }) => [boy, en, yukseklik].map(sayiYaz).join(' × ');

const INSAN = 1750; // mm; yanındaki kişi makinenin büyüklüğünü gösterir
const DERIN = { x: 0.42, y: 0.3 }; // derinliğin (en) ekrandaki payı

/** Makine, ölçüleriyle orantılı kutu olarak. olculu: kenarlarına boy, en ve yükseklik yazılır */
export function kutuCizimi({ boy, en, yukseklik }, { olculu = false } = {}) {
  const [G, Y] = [480, 270];
  const pay = olculu ? { sol: 92, sag: 16, ust: 16, alt: 46, ara: 66 } : { sol: 16, sag: 12, ust: 14, alt: 18, ara: 16 };
  const o = Math.min((G - pay.sol - pay.sag - pay.ara) / (boy + en * DERIN.x + INSAN * 0.3), (Y - pay.ust - pay.alt) / Math.max(yukseklik + en * DERIN.y, INSAN));
  const [b, d, e, y] = [boy * o, en * o * DERIN.x, en * o * DERIN.y, yukseklik * o];
  const insan = INSAN * o;
  // Çizim ortada dursun
  const x0 = pay.sol + (G - pay.sol - pay.sag - pay.ara - b - d - insan * 0.3) / 2;
  const y0 = Y - pay.alt - Math.max(0, (Y - pay.ust - pay.alt - Math.max(y + e, insan)) / 2);
  const kisiX = x0 + b + d + pay.ara + insan * 0.15;
  const n = (v) => Math.round(v * 10) / 10;
  const k = (x, z) => `${n(kisiX + x * insan)} ${n(y0 + z * insan)}`;
  return s('svg', { class: `cizim kutu${olculu ? ' olculu' : ''}`, viewBox: `0 0 ${G} ${Y}`, role: 'img', 'aria-label': `Boy ${sayiYaz(boy)}, en ${sayiYaz(en)}, yükseklik ${sayiYaz(yukseklik)} mm` },
    yol('zemin', `M${n(x0 - 14)} ${n(y0)}H${n(kisiX + insan * 0.15 + 8)}`),
    yol('ust-yuz', `M${n(x0)} ${n(y0 - y)}l${n(d)} ${n(-e)}h${n(b)}l${n(-d)} ${n(e)}z`),
    yol('yan-yuz', `M${n(x0 + b)} ${n(y0)}v${n(-y)}l${n(d)} ${n(-e)}v${n(y)}z`),
    yol('on-yuz', `M${n(x0)} ${n(y0)}v${n(-y)}h${n(b)}v${n(y)}z`),
    s('circle', { class: 'insan', cx: n(kisiX), cy: n(y0 - 0.925 * insan), r: n(0.07 * insan) }),
    yol('insan', `M${k(-0.13, -0.83)}L${k(0.13, -0.83)}L${k(0.145, -0.45)}L${k(0.085, -0.45)}L${k(0.075, 0)}L${k(0.012, 0)}L${k(0, -0.4)}L${k(-0.012, 0)}L${k(-0.075, 0)}L${k(-0.085, -0.45)}L${k(-0.145, -0.45)}z`),
    ...(olculu ? [
      yol('olcu', `M${n(x0)} ${n(y0 + 7)}v10M${n(x0 + b)} ${n(y0 + 7)}v10M${n(x0)} ${n(y0 + 12)}h${n(b)}`), yazi(n(x0 + b / 2), n(y0 + 34), `Boy ${sayiYaz(boy)}`),
      yol('olcu', `M${n(x0 - 7)} ${n(y0)}h-10M${n(x0 - 7)} ${n(y0 - y)}h-10M${n(x0 - 12)} ${n(y0)}v${n(-y)}`), yazi(n(x0 - 21), n(y0 - y / 2 - 3), 'Yükseklik', 'end'), yazi(n(x0 - 21), n(y0 - y / 2 + 14), sayiYaz(yukseklik), 'end'),
      yol('olcu', `M${n(x0 + b + 8)} ${n(y0 + 3)}l${n(d)} ${n(-e)}`), yazi(n(Math.max(x0 + b + 18, x0 + b / 2 + 52)), n(y0 + 21), `En ${sayiYaz(en)}`, 'start')
    ] : []));
}

const cizgi = (...d) => s('svg', { class: 'cizim bos-cizim', viewBox: '0 0 120 84', 'aria-hidden': 'true' }, d.map((x) => (typeof x === 'string' ? yol('cizgi', x) : x)));
const daire = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const BOS = {
  // Dört köşesinden vidalanan tip etiketi
  kimlik: () => cizgi('M20 15h80a5 5 0 015 5v44a5 5 0 01-5 5H20a5 5 0 01-5-5V20a5 5 0 015-5z', [[21, 21], [99, 21], [21, 63], [99, 63]].map(([x, y]) => daire(x, y, 1.6)).join(''), 'M30 29h24M30 40h16M54 40h36M30 48h16M54 48h36M30 56h16M54 56h22', 'M80 25h10v8H80z'),
  // Ekran, düğmeler ve altlarındaki yazı şeritleri
  panel: () => cizgi('M20 10h80a5 5 0 015 5v54a5 5 0 01-5 5H20a5 5 0 01-5-5V15a5 5 0 015-5z', 'M25 19h34v20H25z', [[73, 27], [91, 27], [31, 54], [51, 54]].map(([x, y]) => daire(x, y, 5.5)).join(''), daire(83, 54, 9), 'M68 38h10M86 38h10M26 65h10M46 65h10M76 68h14'),
  tasima: () => cizgi('M8 22h72v34H8z', 'M84 32h13l11 12v12H84z', [[22, 61], [35, 61], [94, 61]].map(([x, y]) => daire(x, y, 5)).join(''), 'M3 66h114', 'M96 37v8h10')
};
export const bosCizim = (tur) => BOS[tur]();
export const belgeCizimi = () => cizgi('M40 8h27l15 15v53H40z', 'M67 8v15h15', 'M48 34h26M48 42h26M48 50h18', s('text', { x: 61, y: 67, 'text-anchor': 'middle' }, 'PDF'));
