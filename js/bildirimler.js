/* Telefona bildirim: açma, kapama, tercih, mesai saatleri. Gönderen kapıdır (kapi/Kod.gs > zamanla), gösteren sw.js.
   Bildirim cihaza bağlıdır: her cihazda bir kez açılır. Test modunda tarayıcının bildirimine dokunulmaz. */

import { h, simge } from './arac.js';
import { sade } from './cekirdek.js';
import { bildir, cagir, ekip, guvenli, kisiAdi, oturum, yonetici } from './baglam.js';
import { baytlar } from './kapi.js';
import { AD, TEST } from './ortam.js';
import { pencere } from './pencere.js';
import { IOS } from './ses.js';
import { kuruluMu, yukle } from './yukle.js';

const ACIK = `${AD}_bildirim`; // { u: kapıdaki bildirim adresi, t: ne zaman yazıldı }
const SONRA = `${AD}_bildirim_sonra`;
const TAZELE_MS = 3 * 864e5;
const destekli = TEST || ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
const once = IOS && !kuruluMu() && !TEST; // iPhone ve iPad bildirimi yalnız ana ekrandaki uygulamaya verir
const izin = () => (TEST ? 'granted' : Notification.permission);

/** Kapı bildirim gönderebiliyor mu: eski kapı bilmez */
export const bildirimVar = () => !!oturum.ben && Number(oturum.surum) >= 2;
function acik() {
  try { return (izin() === 'granted' && JSON.parse(localStorage.getItem(ACIK))) || null; } catch { return null; }
}

const url64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const cozUrl = (s) => baytlar(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice(0, (4 - (s.length % 4)) % 4));

async function abone(anahtar) {
  if (TEST) return { endpoint: `https://test.example.com/${oturum.ben.e}`, keys: {} };
  const { pushManager } = await navigator.serviceWorker.ready;
  let a = await pushManager.getSubscription();
  if (a && url64(a.options.applicationServerKey || []) !== anahtar) { await a.unsubscribe(); a = null; }
  try {
    a ||= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cozUrl(anahtar) });
  } catch (e) {
    console.error(e);
    throw new Error('Tarayıcı bildirimi açamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.');
  }
  return a.toJSON();
}
async function yazdir(anahtar) {
  const eski = acik();
  const a = await abone(anahtar);
  const y = await cagir('bildirimYaz', { ekle: a, sil: eski && eski.u !== a.endpoint ? eski.u : undefined });
  localStorage.setItem(ACIK, JSON.stringify({ u: a.endpoint, t: Date.now() }));
  return y;
}

async function ac() {
  // İzin dokunuşun hemen ardından istenir: araya bekleme girerse iPhone sormaz
  if (!TEST && await Notification.requestPermission() !== 'granted') throw new Error(Notification.permission === 'denied' ? 'Bildirim izni verilmedi.' : 'Bildirim için izin vermeniz gerekiyor.');
  const { anahtar } = await cagir('bildirimDurumu');
  return yazdir(anahtar);
}
async function kapat() {
  const eski = acik();
  if (!TEST) {
    const a = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (a) await a.unsubscribe();
  }
  localStorage.removeItem(ACIK);
  localStorage.setItem(SONRA, '1');
  return cagir('bildirimYaz', { sil: eski ? eski.u : undefined });
}

/** Açılışta: tarayıcı adresi değiştirmiş ya da kapı cihazı düşürmüş olabilir, arada bir yeniden yazılır */
export async function bildirimTazele() {
  const o = acik();
  if (!o || !destekli || !bildirimVar() || Date.now() - o.t < TAZELE_MS) return;
  try { await yazdir((await cagir('bildirimDurumu')).anahtar); } catch { /* bağlantı yok: sonraki açılışta */ }
}

let kart = null;
/** Yapılacaklar sayfasındaki kart: bildirimi olmayan cihazda, kapatılana kadar. Eşitleme sayfayı yeniden çizerken aynı kart durur, izin beklenirken yenilenmesin */
export function bildirimKarti() {
  if (!bildirimVar() || !destekli || once || acik() || izin() === 'denied' || localStorage.getItem(SONRA)) return null;
  kart ||= h('div', { class: 'oneri bildirim-kart' }, h('span', { class: 'ozet-im' }, simge('zil')),
    h('div', {}, h('strong', {}, 'İşleriniz size haber verilsin'), h('p', {}, 'Size iş verilince ve termini yaklaşınca bildirim gelir. Yalnız mesai saatlerinde.')),
    h('button', { type: 'button', class: 'btn', onclick: guvenli(async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Açılıyor…';
      try { await ac(); } finally { btn.disabled = false; btn.textContent = 'Bildirimleri aç'; }
      kart.remove();
      bildirimPenceresi();
    }) }, 'Bildirimleri aç'),
    h('button', { type: 'button', class: 'simge-btn', 'aria-label': 'Kapat', onclick: () => { localStorage.setItem(SONRA, '1'); kart.remove(); } }, simge('kapat')));
  return kart;
}

/* ── Pencere ── */

const GUNLER = [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [0, 'Paz']];
const saatYaz = (n) => `${String(n).padStart(2, '0')}:00`;
export function mesaiYazi({ bas, son, gunler }) {
  const l = GUNLER.filter(([g]) => gunler.includes(g));
  const ard = l.length > 2 && GUNLER.indexOf(l[l.length - 1]) - GUNLER.indexOf(l[0]) === l.length - 1;
  const gun = l.length === 7 ? 'Her gün' : ard && l[0][0] === 1 && l.length === 5 ? 'Hafta içi' : ard ? `${l[0][1]}–${l[l.length - 1][1]}` : l.map(([, ad]) => ad).join(', ');
  return `${gun} ${saatYaz(bas)}–${saatYaz(son)}`;
}

export function bildirimPenceresi() {
  const govde = h('div', { class: 'bildirim-ayar' }, h('p', {}, 'Bakılıyor…'));
  const alt = h('div', { class: 'pencere-alt' });
  const hata = h('p', { class: 'hata-metni', role: 'alert' });
  const d = pencere(h('div', { class: 'pencere' }, h('h2', {}, 'Bildirimler'), govde, hata, alt));
  const dugme = (yazi, onclick, sinif = '') => h('button', { type: 'button', class: `btn ${sinif}`, onclick }, yazi);
  /** Kapının yanıtıyla pencere yeniden çizilir */
  const yap = (fn, tamam) => async () => {
    hata.textContent = '';
    alt.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const y = await fn();
      if (y && y.tercih) durum = y;
      if (tamam) bildir(tamam);
    } catch (e) { hata.textContent = e.message; }
    ciz();
  };
  let durum = null;

  const tercih = (ad, yazi) => {
    const k = h('input', { type: 'checkbox', checked: durum.tercih[ad], onchange: () => yap(() => cagir('bildirimYaz', { tercih: { [ad]: k.checked } }))() });
    return h('label', { class: 'onay' }, k, yazi);
  };

  function mesaiAlani() {
    const m = { ...durum.mesai };
    const yaz = (yama) => yap(() => cagir('mesaiYaz', { ...m, ...yama }), 'Mesai saatleri kaydedildi')();
    const saat = (ad, etiket, ilk, son) => {
      const s = h('select', { class: 'girdi', 'aria-label': etiket, onchange: () => yaz({ [ad]: Number(s.value) }) },
        Array.from({ length: son - ilk + 1 }, (_, i) => h('option', { value: ilk + i }, saatYaz(ilk + i))));
      s.value = m[ad];
      return s;
    };
    return h('div', { class: 'mesai' }, h('h3', {}, 'Mesai saatleri'), h('p', {}, 'Herkes için geçerlidir. Bu saatlerin dışında kimseye bildirim gitmez, bekleyenler ertesi iş günü başında gelir.'),
      h('div', { class: 'cipler' }, GUNLER.map(([g, ad]) => h('button', { type: 'button', class: 'cip', 'aria-pressed': String(m.gunler.includes(g)),
        onclick: () => yaz({ gunler: m.gunler.includes(g) ? m.gunler.filter((x) => x !== g) : [...m.gunler, g] }) }, h('b', {}, ad)))),
      h('div', { class: 'mesai-saat' }, saat('bas', 'Başlangıç', 0, m.son - 1), '–', saat('son', 'Bitiş', m.bas + 1, 24)));
  }

  function kimler() {
    const acan = (e) => durum.cihazlar[e] > 0;
    const l = (oturum.kisiler || []).filter((k) => !k.p);
    const adlar = (s) => s.map((k) => kisiAdi(k.e)).join(', ');
    const [var_, yok] = [l.filter((k) => acan(k.e)), l.filter((k) => !acan(k.e))];
    return h('div', { class: 'mesai' }, h('h3', {}, 'Kim açtı?'),
      var_.length > 0 && h('p', {}, h('strong', {}, 'Açık: '), adlar(var_)), yok.length > 0 && h('p', {}, h('strong', {}, 'Henüz açmadı: '), adlar(yok)));
  }

  function ciz() {
    const { ben } = oturum;
    const o = acik();
    const eslesti = ekip.some((u) => u.hesap === ben.e || sade(u.ad) === sade(ben.a));
    govde.replaceChildren(...[
      once ? [h('p', {}, 'iPhone ve iPad bildirimi yalnız ana ekrana eklenen uygulamaya verir. Önce uygulamayı yükleyin, sonra ana ekrandaki simgeden açıp buraya dönün.')]
        : !destekli ? [h('p', {}, 'Bu tarayıcı bildirim alamıyor. Telefonda Chrome ile, iPhone\'da ana ekrana ekleyerek açın.')]
          : izin() === 'denied' ? [h('p', {}, 'Bu cihazda bildirim izni kapalı. Telefonun ya da tarayıcının ayarlarından Dolfin Proje için bildirimlere izin verin, sonra uygulamayı yeniden açın.')]
            : [h('p', { class: `bildirim-durum${o ? ' acik' : ''}` }, simge('zil'), h('strong', {}, o ? 'Bu cihazda açık' : 'Bu cihazda kapalı'))],
      h('p', {}, 'Size iş verilince, onayınız istenince ve işinizin termini yaklaşınca haber gelir', durum ? [': ', h('strong', {}, mesaiYazi(durum.mesai)), ' arasında.'] : '.'),
      !eslesti && h('p', { class: 'hata-metni' }, 'Gmail adresiniz toplantı ekibinden kimseyle eşleşmiyor, bu yüzden size bildirim gelmez. Yönetici, Toplantı ekibi\'nde adınızın altına adresinizi yazmalı.'),
      durum && o && h('div', { class: 'tercihler' }, tercih('yeni', 'Bana iş verilince, onayım istenince ya da onaya gönderdiğim sonuçlanınca'), tercih('termin', 'Sabahları: yarın biten, bugün biten ve geciken işlerim')),
      durum && yonetici() && [mesaiAlani(), kimler()]
    ].flat(2).filter(Boolean));
    alt.replaceChildren(...[
      o && dugme('Bildirimi kapat', yap(kapat), 'sade solda'),
      dugme('Tamam', () => d.close()),
      once ? dugme('Yükle', () => { d.close(); yukle(); }, 'ana')
        : o ? dugme('Deneme gönder', yap(() => cagir('bildirimDene', { adres: o.u }), TEST ? 'Test modunda bildirim gönderilmez.' : 'Gönderildi, birkaç saniyede gelir.'), 'ana')
          : destekli && izin() !== 'denied' && dugme('Bildirimleri aç', yap(ac, 'Bildirimler açıldı'), 'ana')
    ].filter(Boolean));
  }
  ciz();
  yap(() => cagir('bildirimDurumu'))();
}
