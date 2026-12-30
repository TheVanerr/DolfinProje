/* Ekranların ortak bağlamı: oturum, kapı, depo, bildirim */

import { KAPI } from './ayar.js';
import { adlariTani, h } from './arac.js';
import { butunUyeler } from './cekirdek.js';
import { hataYaz } from './gunluk.js';
import { kapiKur } from './kapi.js';
import { AD, ADRES, TEST } from './ortam.js';
import { tarayiciYerel } from './yerel.js';
import { depoKur } from './depo.js';

const OTURUM = `${AD}_oturum`;
const ILETI = `${AD}_ileti`;
export const kapili = TEST || !!KAPI;

/** { anahtar, ben: { e: adres, a: ad, y: yetki }, kisiler: [{ e, a }], githubBitis, drive, surum: kapının sürümü } */
export const oturum = (() => { try { return JSON.parse(localStorage.getItem(OTURUM)) || {}; } catch { return {}; } })();
let bosaltma = null;
export function oturumYaz(yama) {
  Object.assign(oturum, yama);
  if (!bosaltma) localStorage.setItem(OTURUM, JSON.stringify(oturum)); // çıkarken yoldan gelen yanıt oturumu geri yazmasın
}
export const yazabilir = () => !oturum.ben || oturum.ben.y !== 'okur';
export const yonetici = () => !!oturum.ben && oturum.ben.y === 'yonetici';
/** Ekip listesi (eşitlenen kayıt); ekranlar beklemesin diye bellekte durur, ekipAl tazeler */
export let ekip = [];
/** Ekipten çıkarılanlar da içinde: onayı onların adıyla gösterir */
export let uyeler = [];
export const ekipAl = async () => {
  uyeler = butunUyeler(await depo.ekip());
  ekip = uyeler.filter((u) => !u.silindi);
  adlariTani(ekip.map((u) => u.ad));
};
/** Ekipte kendini seçmiş kişinin adı oradan gelir, yoksa giriş listesindeki ad */
export const kisiAdi = (adres) => (ekip.find((u) => u.hesap === adres) || {}).ad || ((oturum.kisiler || []).find((k) => k.e === adres) || {}).a || String(adres || '').split('@')[0];

/** Giriş yapanın adresi; ortak kayıt kurulmamışsa '' */
export const benimAdresim = () => (oturum.ben ? oturum.ben.e : '');
export const benimAdim = () => (oturum.ben ? kisiAdi(oturum.ben.e) || oturum.ben.a : '');

/** Test modunda kapının yerine geçen; asıl uygulamada null ve dosyaları hiç yüklenmez */
export const testModu = TEST ? await (await import('./testmodu.js')).testModu({ oturum, oturumYaz }) : null;

const iste = testModu ? testModu.kapi.cagir : kapili ? kapiKur({ adres: KAPI, anahtar: () => oturum.anahtar, yenile: (anahtar) => oturumYaz({ anahtar }) }) : null;
export const cagir = iste && (async (...a) => {
  try {
    return await iste(...a);
  } catch (e) {
    if (e.kod === 'KALDIRILDI') cihaziBosalt('Bu cihazın erişimi kaldırıldı, içindeki kayıtlar silindi.');
    if (e.kod === 'OTURUM') oturumYaz({ anahtar: '' });
    throw e;
  } finally {
    await bosaltma; // cihaz boşaltılıyorsa bekleyen iş sürmesin
  }
});

const yerel = tarayiciYerel(AD);
let sorunBakisi = 0;
export const depo = depoKur({
  yerel, cagir, yazabilir,
  girisVar: () => !!oturum.anahtar,
  tanit: (y) => {
    const yetki = oturum.ben && oturum.ben.y;
    oturumYaz({ ben: y.ben, kisiler: y.kisiler, githubBitis: y.githubBitis, drive: y.drive || '', surum: y.surum });
    if (yetki && yetki !== y.ben.y) location.reload(); // düğmeler yeni yetkiye göre çizilsin
  },
  tanitGerek: () => { // Drive sorunu giderilince uyarı kendiliğinden kalksın; dakikada bir sorulur
    if (!oturum.drive || Date.now() - sorunBakisi < 60000) return false;
    sorunBakisi = Date.now();
    return true;
  },
  kilit: navigator.locks ? (fn) => navigator.locks.request(`${AD}-esitle`, fn) : undefined
});

/** İlk eşitleme bitene kadar boş ekran "proje yok" demez */
export const ilkEsitleme = () => { const s = depo.durum(); return !s.son && (s.durum === 'bosta' || s.durum === 'esitleniyor'); };

async function aboneligiKapat() {
  const kayit = await navigator.serviceWorker.getRegistration();
  const a = kayit && kayit.pushManager && await kayit.pushManager.getSubscription();
  if (a) await a.unsubscribe();
}
/** Çıkışta ve erişim kaldırılınca: bu cihazda hiçbir kayıt kalmaz. Yarıda kesilirse oturum durur, sonraki açılışta yeniden denenir */
export function cihaziBosalt(ileti = '') {
  bosaltma ||= (async () => {
    await yerel.bosalt();
    // Çıkan kişinin bildirimleri bu cihaza gelmesin; kapı, kapanan adresi ilk gönderişte siler
    if (!TEST && navigator.serviceWorker) await Promise.race([aboneligiKapat().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    for (const ad of Object.keys(localStorage)) if (ad.startsWith(`${AD}_`)) localStorage.removeItem(ad);
    if (ileti) localStorage.setItem(ILETI, ileti);
    location.replace(ADRES);
    await new Promise(() => {}); // sayfa yeniden açılana kadar
  })();
  return bosaltma;
}
export function acilisIletisi() {
  const ileti = localStorage.getItem(ILETI) || '';
  localStorage.removeItem(ILETI);
  return ileti;
}
// Başka sekmede çıkış yapıldı
addEventListener('storage', (e) => { if (e.key === OTURUM && !e.newValue) location.replace(ADRES); });

/* ── Bildirim ── */

let saat = null;
export function bildir(metin, { hata = false, dugme, tikla, sure = hata ? 9000 : 5000 } = {}) {
  const b = document.getElementById('bildirim');
  b.className = `bildirim${hata ? ' hata' : ''}`;
  b.replaceChildren(h('span', {}, metin));
  if (dugme) b.append(h('i', { 'aria-hidden': 'true' }, '·'), h('button', { type: 'button', class: 'btn', onclick: () => { b.hidden = true; tikla(); } }, dugme));
  b.hidden = false;
  clearTimeout(saat);
  if (sure) saat = setTimeout(() => { b.hidden = true; }, sure);
}
/** Olay işleyicisindeki hata sessiz kalmasın */
export const guvenli = (fn) => async (...a) => {
  try { await fn(...a); } catch (e) {
    console.error(e);
    hataYaz(e);
    bildir(e && e.name === 'QuotaExceededError' ? 'Bu cihazda yer kalmadı, kaydedilemedi.' : (e && e.message) || 'Beklenmeyen hata', { hata: true });
  }
};
