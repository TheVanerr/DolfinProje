/* Sesle yazma: tarayıcının kendi konuşma tanıması (Chrome, Edge, Safari). Ses kaydedilmez, uygulama sesi görmez; tarayıcı onu
   yazıya çevirmek için kendi hizmetine (Google, Microsoft, Apple) gönderir.
   Telefonda tanıma her duraklamada biter ve aynı sözü iki kez verebilir: oturumun sonuçları her seferinde baştan okunur,
   öncekini tekrarlayan parça onun yerine geçer, oturum bitince yenisi açılır. */

import { sade } from './cekirdek.js';

const TARAYICI = globalThis.navigator ? navigator.userAgent : '';
const TANIMA = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
export const IOS = /iPhone|iPad|iPod/.test(TARAYICI) || (/Macintosh/.test(TARAYICI) && navigator.maxTouchPoints > 1);
/** iPhone'da tanıma kapalı olsa da düğme durur: klavyenin mikrofonunu gösterir */
export const sesVar = !!TANIMA || IOS;
const SUREKLI = /Chrome\//.test(TARAYICI) && !/Android/.test(TARAYICI);
const SESSIZ_MS = 120000;

/* ── Sözden yazıya ── */

const NOKTALAMA = [
  [/\s*(?<!\p{L})(?:yeni|alt) satır(?!\p{L})[.,]?\s*/giu, '\n'], [/\s+virgül(?!\p{L})/giu, ','], [/\s+soru işareti(?!\p{L})\.?/giu, '?'],
  [/\s+ünlem işareti(?!\p{L})\.?/giu, '!'], [/(?<=\S)\s+nokta\.?\s*$/iu, '.'] // "nokta" yalnız söz onunla bitiyorsa: cümle içinde sıradan bir sözcüktür
];
const buyut = (s) => s.toLocaleUpperCase('tr');

/** Yazının sonuna söylenen parçaları ekler: boşluk, cümle başında büyük harf, söylenen noktalama */
export function metneEkle(once, parcalar) {
  let metin = once;
  for (const parca of parcalar) {
    let t = parca.trim();
    for (const [ne, neye] of NOKTALAMA) t = t.replace(ne, neye);
    if (!t) continue;
    if (!metin.trim() || /[.!?\n]\s*$/.test(metin)) t = t.replace(/^\s*\p{Ll}/u, buyut);
    t = t.replace(/\n\s*\p{Ll}/gu, buyut);
    metin += (metin && !/\s$/.test(metin) && !/^[\n,.!?]/.test(t) ? ' ' : '') + t;
  }
  return metin;
}

const yalin = (s) => sade(s).replace(/[.,!?]/g, '').trim();
/** Tanımanın sonuç listesi → { parcalar, kaydet }. tekrarli: telefonda sonraki sonuç öncekini içererek gelir */
export function parcala(sonuclar, tekrarli) {
  const l = [];
  for (const s of sonuclar) {
    const t = s[0].transcript.trim();
    if (!t) continue;
    if (tekrarli && l.length && `${yalin(t)} `.startsWith(`${yalin(l[l.length - 1])} `)) l[l.length - 1] = t;
    else l.push(t);
  }
  const kaydet = l.length > 0 && yalin(l[l.length - 1]) === 'kaydet';
  if (kaydet) l.pop();
  return { parcalar: l, kaydet };
}

/* ── Dinleme ── */

const HATA = {
  'not-allowed': 'Mikrofon izni verilmemiş. Adres çubuğundaki kilit simgesinden (telefonda uygulama ayarlarından) mikrofona izin verin.',
  'audio-capture': 'Mikrofon bulunamadı.',
  network: 'Konuşma hizmetine ulaşılamadı. İnterneti denetleyin; Edge kullanıyorsanız Chrome ile deneyin.',
  'language-not-supported': 'Bu tarayıcı Türkçe konuşmayı tanımıyor. Chrome ya da Edge ile deneyin.'
};
const KLAVYE = 'Bu cihazda klavyedeki mikrofona dokunup konuşun; yazı aynı yere gelir.';
let etkin = null; // aynı anda tek kutu dinler

/** Yazı kutusuna bağlı dinleyici. Söylenen, imlecin olduğu yere yazılır; elle yazılırsa oradan sürer.
    degisti(): kutuya yazıldı · kaydet(): "kaydet" dendi · durum(açık mı) · bildir(yazı, hata mı) */
export function dikte({ alan, degisti, kaydet, durum, bildir, Tanima = TANIMA, surekli = SUREKLI, ios = IOS, sessizMs = SESSIZ_MS, beklet = 250 }) {
  let acik = false;
  let ara = false; // kaydedilirken durur
  let oturum = null;
  let once = '';
  let sonra = '';
  let bos = 0;
  let cevapsiz = 0;
  let bitince = null;
  let sessizlik = null;
  let sonraki = null;

  const yerAl = () => { once = alan.value.slice(0, alan.selectionStart); sonra = alan.value.slice(alan.selectionEnd); };
  const sessizSay = () => { clearTimeout(sessizlik); sessizlik = setTimeout(() => { kapat(); bildir('Uzun süre ses gelmedi, sesle yazma kapandı.'); }, sessizMs); };
  const birak = () => { const o = oturum; oturum = null; if (o) try { o.abort(); } catch { /* başlamamış */ } };

  function basla() {
    clearTimeout(sonraki);
    if (!acik || ara || oturum) return;
    if (!alan.isConnected) { kapat(); return; }
    const o = new Tanima();
    oturum = o;
    Object.assign(o, { lang: 'tr-TR', continuous: surekli, interimResults: true, maxAlternatives: 1 });
    let soz = { parcalar: [], kaydet: false };
    let yazilan = once;
    let kesildi = false;
    const komut = () => { if (soz.kaydet && !kesildi) { kesildi = true; kaydet(); } };
    o.onresult = (e) => {
      if (oturum !== o) return;
      soz = parcala(e.results, !surekli);
      if (!soz.parcalar.length && !soz.kaydet) {
        // Edge sesi duyup yazıyı boş gönderebiliyor: kullanıcı boşuna konuşmasın
        if (e.results[e.results.length - 1].isFinal && (cevapsiz += 1) >= 3) { kapat(); bildir('Bu tarayıcı konuşmayı yazıya çeviremedi. Uygulamayı Chrome ile açıp deneyin.', true); }
        return;
      }
      bos = 0;
      cevapsiz = 0;
      sessizSay();
      yazilan = metneEkle(once, soz.parcalar);
      alan.value = yazilan + (sonra && !/\s$/.test(yazilan) && !/^\s/.test(sonra) ? ' ' : '') + sonra;
      degisti();
      if (surekli && e.results[e.results.length - 1].isFinal) komut();
    };
    o.onerror = (e) => {
      if (oturum !== o || e.error === 'no-speech' || e.error === 'aborted') return; // kendiliğinden yeniden dinler
      kapat();
      const klavye = ios && (e.error === 'service-not-allowed' || e.error === 'not-allowed');
      if (klavye) alan.focus();
      bildir(klavye ? KLAVYE : HATA[e.error] || (e.error === 'service-not-allowed' ? HATA['not-allowed'] : 'Sesle yazma çalışmadı, yeniden deneyin.'), true);
    };
    o.onend = () => {
      if (oturum !== o) return;
      oturum = null;
      once = yazilan;
      if (bitince) { bitince(); return; }
      komut();
      if (soz.parcalar.length || soz.kaydet) bos = 0;
      else if ((bos += 1) > 40) { kapat(); bildir('Sesle yazma çalışmadı, yeniden deneyin.', true); return; }
      sonraki = setTimeout(basla, bos > 3 ? beklet * 4 : beklet);
    };
    try { o.start(); } catch { oturum = null; bos += 1; if (bos > 5) kapat(); else sonraki = setTimeout(basla, beklet * 4); }
  }

  function kapat() {
    if (!acik) return;
    acik = false;
    if (etkin === kapat) etkin = null;
    clearTimeout(sessizlik);
    clearTimeout(sonraki);
    const o = oturum;
    if (o) try { o.stop(); } catch { oturum = null; } // son söz yazıya çevrilsin
    durum(false);
  }
  function ac() {
    if (!Tanima) { alan.focus(); bildir(KLAVYE); return; }
    if (etkin) etkin();
    birak();
    etkin = kapat;
    acik = true;
    ara = false;
    bos = 0;
    cevapsiz = 0;
    yerAl();
    sessizSay();
    durum(true);
    basla();
  }

  alan.addEventListener('input', () => {
    if (!acik) return;
    birak();
    yerAl();
    clearTimeout(sonraki);
    sonraki = setTimeout(() => { yerAl(); basla(); }, 700); // elle yazma bitsin
  });

  return {
    acikMi: () => acik,
    degistir: () => (acik ? kapat() : ac()),
    kapat,
    /** Son söz yazıya çevrilene kadar bekler; sonra kutu okunabilir */
    async duraklat() {
      if (ara) return;
      ara = true;
      clearTimeout(sonraki);
      if (!oturum) return;
      await new Promise((tamam) => {
        const saat = setTimeout(() => { birak(); tamam(); }, 1500);
        bitince = () => { clearTimeout(saat); tamam(); };
        try { oturum.stop(); } catch { bitince(); }
      });
      bitince = null;
    },
    surdur() {
      if (!ara) return;
      ara = false;
      yerAl();
      basla();
    }
  };
}
if (globalThis.document) document.addEventListener('visibilitychange', () => { if (document.hidden && etkin) etkin(); });
