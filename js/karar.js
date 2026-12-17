/* Kararın bütün ekranlarda ortak parçaları: kaydetme, yapıldı işareti, bilgi satırı, paylaşma */

import { bugun, gunYaz, h, kisaGun, simge } from './arac.js';
import { alanYaz, gecikti, kararlar, simdi } from './cekirdek.js';
import { bildir, depo, guvenli, kisiAdi, oturum, yazabilir } from './baglam.js';

export const kararYaz = (pid, id, alanlar) => depo.projeDegistir(pid, (p) => alanYaz(p.kararlar.find((k) => k.id === id), alanlar));

const isaretle = (pid, k, yapildi) => kararYaz(pid, k.id, { yapildi: yapildi ? simdi() : null, yapan: yapildi ? (oturum.ben || {}).e : null });

/** kaybolur: işaretlenen karar listeden çıkıyorsa yanlış dokunuş geri alınabilsin */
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

export function kararBilgisi(k, { toplanti = false } = {}) {
  const gec = gecikti(k, bugun());
  const parcalar = [
    k.sorumlu && h('span', { title: 'Sorumlu' }, simge('kisi'), k.sorumlu),
    k.termin && h('span', { class: gec ? 'gec' : '', title: 'Termin' }, simge('takvim'), `${kisaGun(k.termin)}${gec ? ', gecikti' : ''}`),
    k.yapildi && h('span', { class: 'yapildi' }, `Yapıldı: ${[kisaGun(k.yapildi), k.yapan && kisiAdi(k.yapan)].filter(Boolean).join(', ')}`),
    toplanti && h('span', {}, `${kisaGun(k.tarih)} toplantısı`),
    k.yazan && h('span', { title: k.degistiren && k.degistiren !== k.yazan ? `Son düzenleyen: ${kisiAdi(k.degistiren)}` : '' }, `Yazan: ${kisiAdi(k.yazan)}`)
  ].filter(Boolean);
  return parcalar.length ? h('div', { class: 'karar-bilgi' }, parcalar) : null;
}

/** Toplantının kararları düz yazı olarak: telefonda paylaşma penceresi, bilgisayarda pano */
export async function toplantiPaylas(proje, gun) {
  const satirlar = kararlar(proje).filter((k) => k.tarih === gun).map((k, i) => {
    const ek = [k.sorumlu, k.termin && kisaGun(k.termin), k.yapildi && 'yapıldı'].filter(Boolean).join(', ');
    return `${i + 1}. ${k.metin}${ek ? ` (${ek})` : ''}`;
  });
  const text = [`${proje.seriNo} · ${proje.firma} · ${proje.model}`, `Toplantı: ${gunYaz(gun)}`, '', ...satirlar].join('\n');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    return;
  }
  await navigator.clipboard.writeText(text);
  bildir('Toplantının kararları kopyalandı, istediğiniz yere yapıştırın.');
}
