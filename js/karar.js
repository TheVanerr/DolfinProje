/* Toplantıda yazılan kaydın (not, karar, iş) bütün ekranlarda ortak parçaları: kaydetme, tür, yapıldı işareti, bilgi satırı, paylaşma */

import { avatar, gunYaz, h, kisaGun, simge } from './arac.js';
import { alanYaz, kalanSure, kararlar, katilanlar, simdi, toplantiSaati, turu } from './cekirdek.js';
import { bildir, depo, guvenli, kisiAdi, oturum, yazabilir } from './baglam.js';

export const TURLER = { not: 'Not', karar: 'Karar', is: 'İş' };

export const kararYaz = (pid, id, alanlar) => depo.projeDegistir(pid, (p) => alanYaz(p.kararlar.find((k) => k.id === id), alanlar));

const isaretle = (pid, k, yapildi) => kararYaz(pid, k.id, { yapildi: yapildi ? simdi() : null, yapan: yapildi ? (oturum.ben || {}).e : null });

/** kaybolur: işaretlenen iş listeden çıkıyorsa yanlış dokunuş geri alınabilsin */
export function tik(pid, k, kaybolur = false) {
  const yapildi = !!k.yapildi;
  return h('button', {
    type: 'button', class: 'tik', role: 'checkbox', 'aria-checked': String(yapildi), 'aria-label': 'Yapıldı', disabled: !yazabilir(),
    title: yapildi ? 'Yapıldı işaretini kaldır' : 'Yapıldı olarak işaretle',
    onclick: guvenli(async () => {
      await isaretle(pid, k, !yapildi);
      if (kaybolur) bildir('Yapıldı olarak işaretlendi', { dugme: 'Geri al', tikla: guvenli(() => isaretle(pid, k, false)), sure: 8000 });
    })
  }, simge('tik'));
}
/** Satırın başı: işte tik kutusu, not ve kararda türün işareti */
export const satirBasi = (pid, k) => (turu(k) === 'is' ? tik(pid, k) : h('span', { class: `im im-${turu(k)}`, title: TURLER[turu(k)] }, simge(turu(k))));

/* Geri sayım: ekran yeniden çizilmeden, yalnız yazısı değişir */
function sayacYaz(e) {
  const k = kalanSure(e.dataset.termin);
  e.className = `sayac${k.gecti ? ' gecti' : k.yakin ? ' yakin' : ''}`;
  if (e.lastChild.textContent !== k.yazi) e.lastChild.textContent = k.yazi;
}
function sayac(termin) {
  if (!kalanSure(termin)) return null;
  const e = h('span', { 'data-termin': termin, title: 'Süre, termin gününün sonunda dolar' }, simge('saat'), h('span'));
  sayacYaz(e);
  return e;
}
export const sayaclariTazele = () => document.querySelectorAll('.sayac').forEach(sayacYaz);
setInterval(sayaclariTazele, 5000);
document.addEventListener('visibilitychange', sayaclariTazele); // arka planda zamanlayıcı yavaşlar

export function kararBilgisi(k, { toplanti = false, yazan = true } = {}) {
  const is = turu(k) === 'is';
  const parcalar = [
    turu(k) === 'karar' && h('span', { class: 'etiket' }, 'Karar'),
    is && k.sorumlu && h('span', { class: 'sorumlu', title: 'Sorumlu' }, simge('kisi'), k.sorumlu),
    is && k.termin && h('span', { title: 'Termin' }, simge('takvim'), kisaGun(k.termin)),
    is && k.termin && !k.yapildi && sayac(k.termin),
    is && k.yapildi && h('span', { class: 'yapildi' }, `Yapıldı: ${[kisaGun(k.yapildi), k.yapan && kisiAdi(k.yapan)].filter(Boolean).join(', ')}`),
    toplanti && h('span', {}, `${kisaGun(k.tarih)} toplantısı`),
    yazan && k.yazan && h('span', { class: 'yazan', title: `Yazan: ${kisiAdi(k.yazan)}${k.degistiren && k.degistiren !== k.yazan ? `, son düzenleyen: ${kisiAdi(k.degistiren)}` : ''}` }, avatar(kisiAdi(k.yazan)), kisiAdi(k.yazan))
  ].filter(Boolean);
  return parcalar.length ? h('div', { class: 'karar-bilgi' }, parcalar) : null;
}

/** "22 Aralık 2026 Salı, 14:30" */
export const toplantiZamani = (proje, gun) => [gunYaz(gun), toplantiSaati(proje, gun)].filter(Boolean).join(', ');

/** Tutanağın bölümleri, önem sırasıyla; boş bölüm gelmez */
export function tutanakBolumleri(proje, gun) {
  const hepsi = kararlar(proje).filter((k) => k.tarih === gun);
  return [['karar', 'Alınan kararlar'], ['is', 'Yapılacak işler'], ['not', 'Görüşülenler']]
    .map(([tur, baslik]) => ({ tur, baslik, kayitlar: hepsi.filter((k) => turu(k) === tur) })).filter((b) => b.kayitlar.length);
}

/** Toplantı düz yazı olarak: telefonda paylaşma penceresi, bilgisayarda pano */
export async function toplantiPaylas(proje, gun) {
  const kisiler = katilanlar(proje, gun);
  const satirlar = tutanakBolumleri(proje, gun).flatMap(({ baslik, kayitlar }) => ['', `${baslik}:`, ...kayitlar.map((k, i) => {
    const ek = turu(k) === 'is' ? [k.sorumlu, k.termin && kisaGun(k.termin), k.yapildi && 'yapıldı'].filter(Boolean).join(', ') : '';
    return `${i + 1}. ${k.metin}${ek ? ` (${ek})` : ''}`;
  })]);
  const text = [`${proje.seriNo} · ${proje.firma} · ${proje.model}`, `Toplantı: ${toplantiZamani(proje, gun)}`, kisiler.length && `Katılanlar: ${kisiler.join(', ')}`, ...satirlar]
    .filter((s) => typeof s === 'string').join('\n');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    return;
  }
  await navigator.clipboard.writeText(text);
  bildir('Toplantı kopyalandı, istediğiniz yere yapıştırın.');
}
