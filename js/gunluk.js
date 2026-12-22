/* Son hatalar bu cihazda tutulur; "Sorun bildir" bunları sürüm ve cihaz bilgisiyle kopyalar.
   Proje adı, adres ve kişi rapora yazılmaz: rapor başka yere yapıştırılacaktır. */

import { AD, TEST } from './ortam.js';
import { SURUM } from './surum.js';

const YER = `${AD}_hatalar`;
const EN = 20;
const oku = () => { try { return JSON.parse(localStorage.getItem(YER)) || []; } catch { return []; } };
const gizle = (s) => String(s).replace(/#\/p\/[a-z0-9-]+/g, '#/p/…').replace(/[^\s<>"'|]+@[^\s<>"'|]+\.[a-z]{2,}/gi, '…@…');

export function hataYaz(e) {
  if (!e || e.cevrimdisi || e.name === 'AbortError') return;
  const metin = gizle(e.stack && e.stack.includes(e.message) ? e.stack : `${e.message || e}\n${e.stack || ''}`).split('\n').slice(0, 5).join('\n').slice(0, 700);
  try { localStorage.setItem(YER, JSON.stringify([...oku(), { an: new Date().toISOString(), surum: SURUM, sayfa: document.body.dataset.sayfa || '', metin }].slice(-EN))); } catch { /* yer yok: hata günlüğü uygulamayı durdurmasın */ }
}
addEventListener('error', (e) => hataYaz(e.error || { message: e.message }));
addEventListener('unhandledrejection', (e) => hataYaz(e.reason));

export function sorunRaporu({ durum, yetki }) {
  const l = oku();
  return ['Dolfin Proje sorun bildirimi', '', 'Ne oldu: ', 'Ne bekliyordum: ', '',
    `Sürüm: ${SURUM}${TEST ? ' (test modu)' : ''}`, `Sayfa: ${document.body.dataset.sayfa || ''} · ${innerWidth}×${innerHeight} · yetki: ${yetki || 'yok'}`,
    `Eşitleme: ${durum.durum} ${durum.kod} · bekleyen ${durum.bekleyen}`, `Cihaz: ${navigator.userAgent}`, '',
    `Son hatalar (${l.length}):`, ...l.reverse().map((x) => `[${x.an} · ${x.surum} · ${x.sayfa}] ${x.metin}`)].join('\n');
}
