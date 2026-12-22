/* Uygulama olarak çalışma: ana ekrana yükleme, telefonda açma, simgedeki sayı, toplantıda ekranın açık kalması */

import { h, simge } from './arac.js';
import { bildir } from './baglam.js';
import { AD, TEST } from './ortam.js';
import { pencere } from './pencere.js';
import { IOS } from './ses.js';

const KAPATILDI = `${AD}_yukleme_kapatildi`;
export const kuruluMu = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let istek = null; // Chrome ve Edge'in yükleme penceresi; hazır olunca gelir
const dinleyen = new Set();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); istek = e; dinleyen.forEach((fn) => fn()); });
addEventListener('appinstalled', () => { istek = null; bildir('Dolfin Proje yüklendi, artık ana ekrandan açabilirsiniz.', { sure: 8000 }); dinleyen.forEach((fn) => fn()); });
export const yuklemeDinle = (fn) => dinleyen.add(fn);

const adim = (...yazi) => h('li', {}, ...yazi);
export async function yukle() {
  if (istek) {
    const i = istek;
    istek = null;
    await i.prompt();
    return;
  }
  const d = pencere(h('div', { class: 'pencere' }, h('h2', {}, 'Ana ekrana yükleyin'),
    IOS ? h('ol', {}, adim('Bu sayfayı ', h('strong', {}, 'Safari'), ' ile açın.'), adim('Alttaki (iPad\'de üstteki) ', h('strong', {}, 'Paylaş'), ' simgesine dokunun ', simge('paylas')), adim(h('strong', {}, 'Ana Ekrana Ekle'), '\'yi seçip ', h('strong', {}, 'Ekle'), ' deyin.'))
      : h('ol', {}, adim('Bu sayfayı ', h('strong', {}, 'Chrome'), ' ya da ', h('strong', {}, 'Edge'), ' ile açın.'), adim('Tarayıcının sağ üstündeki menüyü (⋮ ya da …) açın.'), adim(h('strong', {}, 'Uygulamayı yükle'), ' ya da ', h('strong', {}, 'Ana ekrana ekle'), ' deyin.')),
    h('div', { class: 'pencere-alt' }, h('button', { type: 'button', class: 'btn ana', onclick: () => d.close() }, 'Tamam'))));
}

/** Projeler sayfasındaki kart: yalnız telefon ve tablette, yüklenmemişse, kapatılana kadar */
export function yuklemeKarti() {
  if (TEST || kuruluMu() || localStorage.getItem(KAPATILDI) || !matchMedia('(pointer: coarse)').matches) return null;
  const kart = h('div', { class: 'oneri' }, h('img', { src: 'assets/simge-192.png', alt: '' }),
    h('div', {}, h('strong', {}, 'Uygulama olarak yükleyin'), h('p', {}, 'Ana ekrandan tek dokunuşla, tam ekran açılır.')),
    h('button', { type: 'button', class: 'btn ana', onclick: yukle }, 'Yükle'),
    h('button', { type: 'button', class: 'simge-btn', 'aria-label': 'Kapat', onclick: () => { localStorage.setItem(KAPATILDI, '1'); kart.remove(); } }, simge('kapat')));
  return kart;
}

/** Bilgisayarda: karekodu telefon ya da tabletin kamerasıyla okutunca uygulama açılır */
export function telefondaAc() {
  const d = pencere(h('div', { class: 'pencere' }, h('h2', {}, 'Telefonda ya da tablette açın'),
    h('p', {}, 'Kamerayla karekodu okutun, açılan sayfada Gmail adresinizle girin. Sonra “Yükle” ile ana ekrana ekleyin.'),
    h('img', { class: 'karekod', src: 'assets/karekod.svg', alt: 'Uygulamanın karekodu' }),
    h('p', { class: 'orta' }, 'thevanerr.github.io/DolfinProje'),
    h('div', { class: 'pencere-alt' }, h('button', { type: 'button', class: 'btn ana', onclick: () => d.close() }, 'Tamam'))));
}

/** Ana ekrandaki simgede geciken iş sayısı */
export function simgeSayisi(n) {
  if (TEST || !navigator.setAppBadge) return;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* Toplantı kutusu kullanılırken telefonun ve tabletin ekranı kararmasın; son dokunuştan on dakika sonra bırakılır */
const UYANIK_MS = 10 * 60000;
let kilit = null;
let saat = null;
export async function uyanikTut() {
  clearTimeout(saat);
  saat = setTimeout(() => { if (kilit) kilit.release().catch(() => {}); }, UYANIK_MS);
  if (kilit || !navigator.wakeLock || !matchMedia('(pointer: coarse)').matches) return;
  try {
    kilit = await navigator.wakeLock.request('screen');
    kilit.addEventListener('release', () => { kilit = null; });
  } catch { kilit = null; /* pil tasarrufu izin vermeyebilir */ }
}
