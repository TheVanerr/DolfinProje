/* Onaylar: makine kimlik etiketi, panel etiketi, boyut ve taşınma şekli. Üretime girmeden önce seçilen herkes onaylar.
   #/onay bütün projeleri gösterir; proje penceresindeki "Onaylar" sekmesinde bakılır, onaylanır ya da düzeltme istenir.
   Onay o sürümün içeriğine verilir: düzeltilen tasarım yeni sürümdür, onayı baştan başlar (kurallar js/cekirdek.js'te) */

import { avatar, boyla, boyutYaz, h, simge, ustArac } from './arac.js';
import { adlar, alanYaz, cevapEkle, kayitKimligi, ONAYLAR, onayDurumu, onayListesi, sade, simdi, surumEkle, surumImzasi, TASIMALAR } from './cekirdek.js';
import { benimAdresim, bildir, depo, ekip, guvenli, ilkEsitleme, kisiAdi, uyeler, yazabilir, yonetici } from './baglam.js';
import { belgeCizimi, bosCizim, kutuCizimi, olcuYaz, sayiYaz } from './cizim.js';
import { EN_BUYUK, kucukResim, pdfMi, tasarimTuru } from './foto.js';
import { orijinalIndir, resimKoy } from './fotolar.js';
import { ozet } from './kapi.js';
import { kisiSecici } from './kisisec.js';
import { benKimim } from './liste.js';
import { eminMisiniz, pencere } from './pencere.js';

const zaman = (t) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const gonderen = (surum) => surum.yazan || benimAdresim();
const surumBul = (proje, id) => (proje.onaylar || []).flatMap((o) => o.surumler || []).find((s) => s.id === id);
const surumDegistir = (pid, id, alanlar) => depo.projeDegistir(pid, (p) => alanYaz(surumBul(p, id), alanlar));
/** Sürümü geri çekmek ve onaylayacakları değiştirmek: gönderen ya da yönetici (kapı da aynı kuralı uygular) */
const surumSahibi = (surum) => yazabilir() && (yonetici() || gonderen(surum) === benimAdresim());

/** Benden beklenen onay ve düzeltmelerin sayısı */
export const onayBekleyen = (projeler) => onayListesi(projeler, uyeler, benimAdresim()).reduce((n, x) => n + x.benden, 0);

/** Onayın durumu tek satırda; renk tek başına anlatmaz, hep yazıyla */
function hal(o) {
  const [sinif, yazi, im] = o.beklenen === 'onay' ? ['benden', 'Onayınız bekleniyor', 'onay']
    : o.beklenen === 'surum' ? ['duzeltme', 'Düzeltmeniz bekleniyor', 'kalem']
      : { yok: ['yok', o.tur.olcu ? 'Girilmedi' : 'Yüklenmedi'], hazir: ['hazir', 'Üretime hazır', 'tik'], duzeltme: ['duzeltme', 'Düzeltme istendi', 'kalem'], bekliyor: ['bekliyor', `${o.onay}/${o.kisiler.length} onay`, 'saat'] }[o.durum];
  return h('span', { class: `o-hal ${sinif}` }, im && simge(im), yazi);
}

function gorunum(pid, o) {
  const kutu = h('span', { class: 'o-resim' });
  if (o.durum === 'yok') kutu.append(bosCizim(o.tur.id));
  else if (o.surum.boy) kutu.append(kutuCizimi(o.surum));
  else {
    const f = o.dosyalar.find((x) => x.kucuk);
    if (f) resimKoy(kutu, pid, f);
    else kutu.append(o.dosyalar.length ? belgeCizimi() : bosCizim(o.tur.id));
  }
  return kutu;
}
/** Görünüşü belirleyen her şey: değişmediyse yeniden çizilmez */
const gorunumBilgisi = (o) => [o.tur.id, o.durum, o.beklenen, o.onay, o.kisiler.length, o.surum && [o.surum.id, o.surum.boy, o.surum.en, o.surum.yukseklik], o.dosyalar.map((f) => [f.id, !!f.kucuk])];

const imzalar = new WeakMap();
/** Eşitleme ekranı sık sık yeniden çizer: bilgisi değişmeyen kutuya dokunulmaz, değişende klavye odağı aynı düğmeye döner */
function degisince(kutu, bilgi, icerik) {
  const imza = JSON.stringify([bilgi, yazabilir(), benimAdresim()]);
  if (imzalar.get(kutu) === imza) return;
  imzalar.set(kutu, imza);
  const odak = kutu.contains(document.activeElement) && document.activeElement.dataset.odak;
  kutu.replaceChildren(...[icerik()].flat(2).filter(Boolean));
  const yeni = odak && kutu.querySelector(`[data-odak="${odak}"]`);
  if (yeni) yeni.focus({ preventScroll: true });
}

/* ── Bütün projelerin onayları ── */

let sorgu = '';
let suzgec = 'hepsi';
const SUZGECLER = [['hepsi', 'Bütün projeler', 'Hepsi'], ['benden', 'Sizden beklenen', 'Sizden'], ['hazir', 'Üretime hazır', 'Hazır']];
const BOS = {
  hepsi: ['Süren proje yok', 'Proje eklenince etiketleri ve boyutları burada onaya gönderilir.'],
  benden: ['Sizden beklenen onay yok', 'Onayınız istenince burada görünür.'],
  hazir: ['Üretime hazır tasarım yok', 'Seçilen herkes onaylayınca tasarım burada görünür.']
};

const levha = (p, o) => h('a', { class: `levha ${o.durum}${o.beklenen ? ' benden' : ''}`, href: `#/p/${p.id}/o/${o.tur.id}`, 'data-odak': o.tur.id },
  gorunum(p.id, o), h('span', { class: 'levha-yazi' }, h('b', {}, o.tur.kisa), hal(o)));

export function onaySayfasi(kok) {
  const oneri = h('div', { class: 'oneriler' });
  const girdi = h('input', { type: 'search', class: 'girdi', placeholder: 'Proje ya da firma ara', 'aria-label': 'Ara', oninput: () => { sorgu = girdi.value; guvenli(sayfa.ciz)(); } });
  girdi.value = sorgu;
  const dugmeler = SUZGECLER.map(([ad]) => h('button', { type: 'button', onclick: () => { suzgec = ad; guvenli(sayfa.ciz)(); } }));
  const secim = h('div', { class: 'secim kayan uclu', role: 'group', 'aria-label': 'Onaylar' }, h('i', { class: 'secim-im' }), dugmeler);
  const arac = h('div', { class: 'arac' }, h('label', { class: 'arama' }, simge('ara'), girdi), secim);
  const aracKarti = h('div', { class: 'arac-kart' });
  const liste = h('ul', { class: 'o-kartlar' });
  const bos = h('div', { class: 'bos', hidden: true });
  const kartlar = new Map(); // proje kimliği → li
  const sayfa = {
    anahtar: 'onay',
    baslik: 'Onaylar · Dolfin Proje',
    async ciz() {
      const hepsi = onayListesi(await depo.projeler(), uyeler, benimAdresim());
      if (sayfa.kapandi) return;
      const aliniyor = !hepsi.length && ilkEsitleme();
      const sayi = { hepsi: hepsi.length, benden: hepsi.reduce((n, x) => n + x.benden, 0), hazir: hepsi.reduce((n, x) => n + x.hazir, 0) };
      oneri.replaceChildren(benKimim());
      secim.dataset.secili = suzgec;
      SUZGECLER.forEach(([ad, yazi, kisa], i) => {
        dugmeler[i].replaceChildren(kisa, h('b', {}, String(sayi[ad])));
        dugmeler[i].title = yazi;
        dugmeler[i].setAttribute('aria-pressed', String(suzgec === ad));
      });
      const aranan = sade(sorgu);
      const uyan = hepsi.filter((x) => (suzgec === 'hepsi' || x[suzgec]) && [x.proje.seriNo, x.proje.firma, x.proje.model].some((a) => sade(a).includes(aranan)));
      const kalan = new Set(uyan.map((x) => x.proje.id));
      for (const [id, li] of kartlar) if (!kalan.has(id)) { li.remove(); kartlar.delete(id); }
      uyan.forEach(({ proje: p, onaylar }, i) => {
        let li = kartlar.get(p.id);
        if (!li) kartlar.set(p.id, li = h('li'));
        // Üretim yalnız onaylanmış olanı görsün: "Üretime hazır" süzgecinde ötekiler çizilmez
        const gorunen = suzgec === 'hazir' ? onaylar.filter((o) => o.durum === 'hazir') : onaylar;
        degisince(li, [p.seriNo, p.firma, p.model, gorunen.map(gorunumBilgisi)], () => h('div', { class: 'kart o-kart' },
          h('a', { class: 'kart-ust', href: `#/p/${p.id}/o/${gorunen[0].tur.id}`, 'data-odak': 'proje' }, h('strong', { class: `kart-seri${p.seriNo.length > 11 ? ' uzun' : ''}` }, p.seriNo), h('span', { class: 'model' }, p.model), h('span', { class: 'kart-firma' }, p.firma)),
          h('div', { class: 'levhalar' }, gorunen.map((o) => levha(p, o)))));
        if (liste.children[i] !== li) liste.insertBefore(li, liste.children[i] || null);
      });
      bos.hidden = !!uyan.length;
      degisince(bos, [aliniyor, suzgec, aranan, !!uyan.length], () => {
        const [baslik, metin] = aliniyor ? ['Onaylar alınıyor…', ''] : aranan ? ['Sonuç yok', `“${sorgu.trim()}” adında bir proje ya da firma bulunamadı.`] : BOS[suzgec];
        return [h('strong', {}, baslik), metin];
      });
    }
  };
  kok.replaceChildren(aracKarti, oneri, liste, bos);
  ustArac(arac, aracKarti);
  return sayfa;
}

/* ── Onaya gönderme paneli ── */

let acikPanel = null; // sürüklenen dosya açık panele eklenir
const rakam = (metin) => Number(String(metin).replace(/\D/g, '')) || 0;
const OLCULER = [['boy', 'Boy'], ['en', 'En'], ['yukseklik', 'Yükseklik']];
const EN_AZ = 100; // mm: daha küçüğü santimetre ya da metre yazılmıştır
const EN_COK = 40000;

/** Bu türde en son seçilen kişiler: önce bu projede, yoksa öteki projelerde */
function sonOnaylayanlar(projeler, proje, tur) {
  const son = (p) => ((p.onaylar || []).find((o) => o.id === tur.id) || { surumler: [] }).surumler;
  const surumler = son(proje).length ? son(proje) : projeler.flatMap(son);
  const surum = [...surumler].sort((a, b) => a.olusturma.localeCompare(b.olusturma)).pop();
  return surum ? ekip.filter((u) => adlar(surum.onaylayanlar).includes(u.id)).map((u) => u.ad) : [];
}
const kimlikleri = (secili) => ekip.filter((u) => secili.some((ad) => sade(ad) === sade(u.ad))).map((u) => u.id).join(', ');

/** Ekipten kişi seçimi; Gmail adresi olmayan giremeyeceği için uyarır */
function onaylayanSecici(ilk, sabit = []) {
  let secili = ilk;
  const uyari = h('p', { class: 'o-uyari' });
  const secici = kisiSecici({ buyuk: true, herkes: true, baska: false, yazi: 'Onaylayacaklar', degisti: (fn) => { secili = fn(secili); ciz(); } });
  function ciz() {
    const adaylar = ekip.map((u) => u.ad).filter((ad) => !sabit.includes(ad));
    secici.ciz(adaylar, secili, adaylar);
    const adressiz = ekip.filter((u) => !u.hesap && secili.includes(u.ad)).map((u) => u.ad);
    uyari.hidden = !adressiz.length;
    uyari.textContent = `Gmail adresi eklenmemiş: ${adressiz.join(', ')}. Adresi eklenince girip onaylayabilir.`;
  }
  ciz();
  return { kutu: h('div', { class: 'alan' }, h('span', {}, 'Onaylayacaklar'), ekip.length ? secici.kutu : h('p', {}, 'Toplantı ekibi boş. Önce hesap penceresinden ekibi ekleyin.'), uyari), oku: () => kimlikleri([...sabit, ...secili]) };
}

async function gonderPaneli(proje, tur, ilkDosyalar = []) {
  const projeler = await depo.projeler();
  const once = onayDurumu(proje, tur, uyeler, benimAdresim());
  const hata = h('p', { class: 'hata-metni', role: 'alert' });

  let dosyalar = [];
  const dosyaListesi = h('div', { class: 'o-dosyalar' });
  const girdi = h('input', { type: 'file', accept: 'image/*,.heic,.heif,.pdf,application/pdf', multiple: true, hidden: true, onchange: () => { al([...girdi.files]); girdi.value = ''; } });
  const dosyaCiz = () => {
    dosyaListesi.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    dosyaListesi.replaceChildren(...dosyalar.map((d) => h('div', { class: 'o-dosya' },
      h('span', { class: 'o-resim' }, pdfMi(d.tur) ? belgeCizimi() : h('img', { src: URL.createObjectURL(d.dosya), alt: '' })), h('div', {}, h('b', {}, d.dosya.name), h('span', {}, boyutYaz(d.dosya.size))),
      h('button', { type: 'button', class: 'simge-btn', title: 'Çıkar', 'aria-label': `Çıkar: ${d.dosya.name}`, onclick: () => { dosyalar = dosyalar.filter((x) => x !== d); dosyaCiz(); } }, simge('kapat')))));
  };
  function al(l) {
    const alinmayan = [];
    for (const dosya of l) {
      const bu = tasarimTuru(dosya);
      if (!bu) alinmayan.push(`${dosya.name}: PDF ya da resim değil`);
      else if (dosya.size > EN_BUYUK) alinmayan.push(`${dosya.name}: ${boyutYaz(dosya.size)}, en çok ${boyutYaz(EN_BUYUK)}`);
      else dosyalar.push({ dosya, tur: bu });
    }
    hata.textContent = alinmayan.length ? `Eklenmedi: ${alinmayan.join('; ')}` : '';
    dosyaCiz();
  }

  /* Boyutlar yazıldıkça makine ölçekli çizilir */
  const eski = once.surum || {};
  const sayiAlani = (ad, etiket, birim) => {
    const g = h('input', { class: 'girdi', name: ad, inputMode: 'numeric', autocomplete: 'off', maxLength: 9, oninput: () => cizimCiz(), onblur: () => { g.value = rakam(g.value) ? sayiYaz(rakam(g.value)) : ''; } });
    g.value = eski[ad] ? sayiYaz(eski[ad]) : '';
    return { ad, etiket, g, kutu: h('label', { class: 'alan' }, h('span', {}, `${etiket} (${birim})`), g) };
  };
  const olculer = OLCULER.map(([ad, etiket]) => sayiAlani(ad, etiket, 'mm'));
  const agirlik = sayiAlani('agirlik', 'Ağırlık', 'kg');
  const cizim = h('div', { class: 'o-cizim' });
  const cizimCiz = () => {
    const v = Object.fromEntries(olculer.map((o) => [o.ad, rakam(o.g.value)]));
    const tamam = Object.values(v).every((n) => n >= EN_AZ && n <= EN_COK);
    cizim.replaceChildren(tamam ? kutuCizimi(v, { olculu: true }) : bosCizim('tasima'));
  };
  let tasima = eski.tasima || '';
  const digeri = h('input', { class: 'girdi', maxLength: 80, autocomplete: 'off', placeholder: 'Taşınma şeklini yazın', 'aria-label': 'Başka taşınma şekli', oninput: () => { tasima = digeri.value.trim(); } });
  const DIGER = 'Diğer';
  const tasimaSec = h('div', { class: 'cipler', role: 'group', 'aria-label': 'Taşınma şekli' }, [...TASIMALAR, DIGER].map((ad) => h('button', {
    type: 'button', class: 'cip', onclick: () => { tasima = ad === DIGER ? digeri.value.trim() : ad; tasimaCiz(ad); if (ad === DIGER) digeri.focus(); }
  }, h('b', {}, ad))));
  const tasimaCiz = (secili) => {
    for (const b of tasimaSec.children) b.setAttribute('aria-pressed', String(b.textContent === secili));
    digeri.hidden = secili !== DIGER;
  };
  if (tasima && !TASIMALAR.includes(tasima)) digeri.value = tasima;
  tasimaCiz(!tasima || TASIMALAR.includes(tasima) ? tasima : DIGER);
  if (tur.olcu) cizimCiz();

  const not = h('textarea', { class: 'girdi', rows: 2, maxLength: 1000, placeholder: 'İsteğe bağlı', oninput: () => boyla(not) });
  const secici = onaylayanSecici(sonOnaylayanlar(projeler, proje, tur));

  /** @returns { alanlar } ya da eksik olan */
  function oku() {
    const alanlar = { onaylayanlar: secici.oku(), aciklama: not.value.trim() || null };
    if (tur.dosya && !dosyalar.length) return { eksik: 'Etiketin tasarımını PDF ya da resim olarak ekleyin.' };
    if (tur.olcu) {
      for (const { ad, etiket, g } of olculer) {
        alanlar[ad] = rakam(g.value);
        if (!alanlar[ad]) return { eksik: `${etiket} yazın.`, yer: g };
        if (alanlar[ad] < EN_AZ || alanlar[ad] > EN_COK) return { eksik: `${etiket} milimetre olarak yazılır: ${sayiYaz(alanlar[ad])} mm olamaz.`, yer: g };
      }
      alanlar.agirlik = rakam(agirlik.g.value) || null;
      if (!tasima) return { eksik: 'Taşınma şeklini seçin.' };
      alanlar.tasima = tasima;
    }
    if (!alanlar.onaylayanlar) return { eksik: 'Onaylayacak en az bir kişi seçin.' };
    return { alanlar };
  }
  const gonderBtn = h('button', { class: 'btn kirmizi' }, 'Onaya gönder');
  const gonder = guvenli(async (e) => {
    e.preventDefault();
    if (gonderBtn.disabled) return;
    const { alanlar, eksik, yer } = oku();
    hata.textContent = eksik || '';
    if (eksik) { (yer || hata).scrollIntoView({ block: 'nearest' }); if (yer) yer.focus(); return; }
    gonderBtn.disabled = true;
    try {
      const kimlik = kayitKimligi(simdi());
      const hazir = [];
      for (const { dosya, tur: { tip, uzanti } } of dosyalar) {
        const veri = await dosya.arrayBuffer();
        const kucuk = uzanti === 'pdf' ? null : await kucukResim(dosya);
        const an = simdi();
        hazir.push({
          veri, kucuk: kucuk && kucuk.veri,
          foto: { id: kayitKimligi(an), ad: dosya.name, uzanti, tip, boyut: dosya.size, en: kucuk ? kucuk.en : null, boy: kucuk ? kucuk.boy : null, kucuk: !!kucuk, surum: kimlik, ozet: await ozet(new Uint8Array(veri)), olusturma: an }
        });
      }
      await depo.dosyalarEkle(proje.id, hazir, (p) => surumEkle(p, tur.id, kimlik, alanlar));
      d.kapat();
      bildir(`${tur.ad} onaya gönderildi`);
    } catch (x) {
      gonderBtn.disabled = false;
      throw x;
    }
  });

  const istek = once.durum === 'duzeltme' ? once.kisiler.filter((k) => k.cevap && k.cevap.sonuc === 'duzeltme') : [];
  const dosyaAlani = h('div', { class: 'alan' }, h('span', {}, tur.dosya ? 'Tasarım' : 'Çizim ya da teknik resim (isteğe bağlı)'), dosyaListesi, girdi,
    h('button', { type: 'button', class: 'o-birak', onclick: () => girdi.click() }, simge('arti'), h('span', {}, h('b', {}, 'Dosya seçin ya da buraya bırakın'), 'PDF ya da resim')));
  const d = pencere(h('form', {
    class: 'pencere o-gonder', onsubmit: gonder,
    onpaste: (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); al(f); } }
  },
  h('div', { class: 'yan-bas' }, h('div', {}, h('h2', {}, tur.ad), h('p', {}, [proje.seriNo, once.no ? `, sürüm ${once.no + 1}` : ''])), h('button', { type: 'button', class: 'simge-btn', title: 'Kapat', 'aria-label': 'Kapat', onclick: () => d.kapat() }, simge('kapat'))),
  istek.map((k) => h('div', { class: 'o-istek' }, h('b', {}, `${k.uye.ad} düzeltme istedi`), h('p', {}, k.cevap.metin))),
  tur.olcu ? [h('div', { class: 'o-olculer' }, olculer.map((o) => o.kutu)), cizim, agirlik.kutu, h('div', { class: 'alan' }, h('span', {}, 'Taşınma şekli'), tasimaSec, digeri)] : dosyaAlani,
  h('label', { class: 'alan' }, h('span', {}, 'Açıklama'), not), tur.olcu && dosyaAlani, secici.kutu, hata,
  h('div', { class: 'pencere-alt' }, h('button', { type: 'button', class: 'btn', onclick: () => d.kapat() }, 'Vazgeç'), gonderBtn)), { yan: true });
  acikPanel = { al };
  d.addEventListener('close', () => { acikPanel = null; dosyaListesi.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src)); });
  if (ilkDosyalar.length) al(ilkDosyalar);
}

/* ── Proje penceresindeki "Onaylar" ── */

const secilenTur = new Map(); // proje → tür: pencere kapanıp açılınca aynı onay görünsün
export const onayTuru = (pid, tur) => secilenTur.set(pid, tur);
const BUYUK_RESIM = 12e6; // bayt; daha büyüğü yalnız tam ekranda iner

/** yenile: sayfayı yeniden çizer. @returns { sol (üç onayın listesi), panel, dosyaAl(dosyalar), ciz(proje, sekme açık mı), bekleyen(), secili() (türü), birak() } */
export function onayBolumu(pid, yenile) {
  let proje = null;
  let durumlar = [];
  let cizim = 0;
  const sol = h('div', { class: 'p-onaylar', role: 'group', 'aria-label': 'Onaylanacaklar' });
  const bas = h('div', { class: 'gun-bas' });
  const resim = h('div', { class: 'o-gorunum' });
  const karar = h('div');
  const kisiler = h('section', { class: 'o-kisiler' });
  const alt = h('div', { class: 'o-alt' });
  const duzen = h('div', { class: 'o-duzen' }, resim, h('div', { class: 'o-yan' }, karar, kisiler), alt);
  const bos = h('div', { class: 'o-bos' });
  const panel = h('section', { class: 'p-panel o-panel', 'aria-label': 'Onaylar' }, bas, duzen, bos);

  const tur = () => ONAYLAR.find((t) => t.id === secilenTur.get(pid)) || (durumlar.find((o) => o.beklenen) || durumlar.find((o) => o.durum !== 'hazir') || { tur: ONAYLAR[0] }).tur;
  const sec = (id) => { onayTuru(pid, id); return yenile(); };
  const gonder = guvenli((dosyalar) => gonderPaneli(proje, tur(), dosyalar));
  const gonderDugmesi = (yazi, sinif = '') => h('button', { type: 'button', class: `btn ${sinif}`, 'data-odak': 'gonder', onclick: () => gonder([]) }, simge('arti'), yazi);

  /* Büyük görünüm: önce küçük resim, ardından dosyanın aslı */
  let adresler = [];
  const birak = () => { adresler.forEach((a) => URL.revokeObjectURL(a)); adresler = []; };
  async function asil(f, tip) {
    const veri = await depo.orijinal(pid, f);
    if (!veri) return '';
    const a = URL.createObjectURL(new Blob([veri], { type: tip }));
    adresler.push(a);
    return a;
  }
  const gomulu = navigator.pdfViewerEnabled && matchMedia('(pointer: fine)').matches; // telefon PDF'i sayfanın içinde açamaz
  function dosyaKutusu(f) {
    const buyuk = h('div', { class: `o-buyuk${pdfMi(f) ? ' belge' : ''}` });
    if (pdfMi(f)) {
      buyuk.append(belgeCizimi());
      asil(f, 'application/pdf').then((a) => {
        if (!a) { buyuk.append(h('p', {}, 'Dosyanın aslı, eklendiği cihazdan henüz gönderilmedi.')); return; }
        if (gomulu) buyuk.replaceChildren(h('iframe', { title: f.ad, src: `${a}#toolbar=0&navpanes=0&view=Fit` }));
        else buyuk.append(h('a', { class: 'btn', href: a, target: '_blank', rel: 'noopener' }, 'PDF’i aç'));
      }).catch((e) => buyuk.append(h('p', {}, e.message)));
    } else {
      const bag = h('a', { href: `#/p/${pid}/f/${f.id}`, 'aria-label': `Tam ekran aç: ${f.ad}` }, resimKoy(h('span', {}, !f.kucuk && f.ad), pid, f));
      buyuk.append(bag);
      if (f.boyut <= BUYUK_RESIM) {
        asil(f, f.tip).then(async (a) => {
          const img = h('img', { src: a, alt: '' });
          if (a) await img.decode().then(() => bag.replaceChildren(img), () => {});
        }).catch(() => {}); // küçük resim kalır, tam ekranda yeniden denenir
      }
    }
    return h('figure', {}, buyuk, h('figcaption', {}, h('span', {}, f.ad), h('span', {}, boyutYaz(f.boyut)),
      h('button', { type: 'button', class: 'simge-btn', title: 'Dosyanın aslını indir', 'aria-label': `İndir: ${f.ad}`, onclick: () => orijinalIndir(pid, f) }, simge('indir'))));
  }
  const olcuTablosu = (s) => h('dl', { class: 'o-olcu' }, [...OLCULER.map(([ad, etiket]) => [etiket, `${sayiYaz(s[ad])} mm`]), s.agirlik && ['Ağırlık', `${sayiYaz(s.agirlik)} kg`], ['Taşınma şekli', s.tasima]]
    .filter(Boolean).map(([ad, deger]) => h('div', {}, h('dt', {}, ad), h('dd', {}, deger))));

  /* Karar */
  /** gorulen: onaylayanın ekranındaki içerik. Araya değişiklik girdiyse onay ona verilmiş olmasın */
  const cevapla = async (o, gorulen, sonuc, metin) => {
    const ben = uyeler.find((u) => u.hesap === benimAdresim() && o.kisiler.some((k) => k.uye.id === u.id));
    await depo.projeDegistir(pid, (p) => {
      const s = surumBul(p, o.surum.id);
      if (surumImzasi(p, s) !== gorulen) throw new Error('Onaylanacak içerik az önce değişti. Yeniden bakın.');
      cevapEkle(p, s, { uye: ben.id, sonuc, metin });
    });
  };
  const cevapYaz = (o, id, alanlar) => depo.projeDegistir(pid, (p) => alanYaz(surumBul(p, o.surum.id).cevaplar.find((c) => c.id === id), alanlar));
  const geriAl = guvenli(async (o, cevap) => {
    if (o.durum === 'hazir' && !await eminMisiniz({ baslik: 'Onayınız geri alınsın mı?', metin: `${o.tur.ad} üretime hazır olmaktan çıkar, yeniden onayınızı bekler.`, sil: 'Geri al', im: 'kapat' })) return;
    await cevapYaz(o, cevap.id, { silindi: true });
  });
  const onayla = guvenli(async (o, gorulen) => {
    await cevapla(o, gorulen, 'onay');
    const kalan = o.kisiler.length - o.onay - 1;
    bildir(kalan ? `Onayladınız. ${kalan} kişinin onayı kaldı.` : `${o.tur.ad} üretime hazır`);
  });
  function duzeltmeIste(o, gorulen) {
    const hata = h('p', { class: 'hata-metni', role: 'alert' });
    const metin = h('textarea', { class: 'girdi', rows: 3, maxLength: 2000, autofocus: true, 'aria-label': 'Ne düzeltilsin?', placeholder: 'Örn. gerilim 380 değil 400 V olacak', oninput: () => { boyla(metin); hata.textContent = ''; } });
    const d = pencere(h('form', { class: 'pencere', onsubmit: guvenli(async (e) => {
      e.preventDefault();
      if (!metin.value.trim()) { hata.textContent = 'Neyin düzeltileceğini yazın.'; metin.focus(); return; }
      d.close();
      await cevapla(o, gorulen, 'duzeltme', metin.value.trim());
      bildir('Düzeltme isteği gönderildi');
    }) }, h('h2', {}, 'Ne düzeltilsin?'), h('p', {}, `${o.tur.ad}, sürüm ${o.no}. Düzeltilmiş sürüm yüklenince yeniden onayınız istenir.`), metin, hata,
    h('div', { class: 'pencere-alt' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Vazgeç'), h('button', { class: 'btn ana' }, 'Düzeltme iste'))));
  }

  function kararKarti(o, gelmedi) {
    const gorulen = surumImzasi(proje, o.surum);
    const benimki = (o.kisiler.find((k) => k.cevap && k.uye.hesap === benimAdresim()) || {}).cevap;
    const geri = benimki && h('button', { type: 'button', class: 'btn sade', 'data-odak': 'geri', onclick: () => geriAl(o, benimki) }, benimki.sonuc === 'onay' ? 'Onayımı geri al' : 'İsteğimi geri al');
    if (o.durum === 'hazir') {
      const son = o.kisiler.map((k) => k.cevap.olusturma).sort().pop();
      return h('div', { class: 'o-karar hazir' }, h('i', {}, simge('tik')), h('strong', {}, 'Üretime hazır'), h('p', {}, `Seçilen herkes onayladı, son onay ${zaman(son)}.`), geri);
    }
    if (o.durum === 'duzeltme') {
      return h('div', { class: 'o-karar duzeltme' }, h('strong', {}, o.beklenen === 'surum' ? 'Düzeltmeniz bekleniyor' : 'Düzeltme istendi'), h('p', {}, 'Düzeltilmiş sürüm yüklenince onay baştan başlar.'), yazabilir() && gonderDugmesi('Yeni sürüm yükle', o.beklenen === 'surum' ? 'kirmizi' : ''), geri);
    }
    if (o.beklenen === 'onay') {
      const metin = !yazabilir() ? 'Onaylamak için yazar yetkisi gerekir.' : gelmedi ? 'Dosyanın aslı, eklendiği cihazdan henüz gönderilmedi. Gelince onaylayabilirsiniz.' : 'Tasarımı kontrol edin. Onayınız bu sürüm içindir.';
      return h('div', { class: 'o-karar benden' }, h('strong', {}, 'Onayınız bekleniyor'), h('p', {}, metin), yazabilir() && [
        h('button', { type: 'button', class: 'btn ana', 'data-odak': 'onayla', disabled: gelmedi, onclick: () => onayla(o, gorulen) }, simge('tik'), 'Onayla'),
        h('button', { type: 'button', class: 'btn', 'data-odak': 'duzelt', disabled: gelmedi, onclick: () => duzeltmeIste(o, gorulen) }, 'Düzeltme iste')]);
    }
    return h('div', { class: 'o-karar' }, h('strong', {}, benimki ? 'Onayladınız' : 'Onay bekleniyor'), h('p', {}, `${o.kisiler.length} kişiden ${o.onay} kişi onayladı.`), geri);
  }

  /** Cevap verenler çıkarılamaz: düzeltme isteyen listeden silinip onay tamamlanmış sayılmasın */
  function kisileriDegistir(o) {
    const cevapli = o.kisiler.filter((k) => k.cevap).map((k) => k.uye.ad);
    const secici = onaylayanSecici(o.kisiler.filter((k) => !k.cevap).map((k) => k.uye.ad), cevapli);
    const hata = h('p', { class: 'hata-metni', role: 'alert' });
    const d = pencere(h('div', { class: 'pencere' }, h('h2', {}, 'Onaylayacakları değiştir'), cevapli.length > 0 && h('p', {}, `Cevap verenler listede kalır: ${cevapli.join(', ')}.`), secici.kutu, hata,
      h('div', { class: 'pencere-alt' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Vazgeç'), h('button', { type: 'button', class: 'btn ana', onclick: guvenli(async () => {
        const onaylayanlar = secici.oku();
        if (!onaylayanlar) { hata.textContent = 'En az bir kişi seçin.'; return; }
        d.close();
        await surumDegistir(pid, o.surum.id, { onaylayanlar });
      }) }, 'Kaydet'))));
  }
  const cevapSatiri = ({ uye, cevap }) => h('div', { class: `o-kisi ${cevap ? cevap.sonuc : ''}` }, cevap ? h('span', { class: 'avatar' }, simge(cevap.sonuc === 'onay' ? 'tik' : 'kalem')) : avatar(uye.ad),
    h('div', {}, h('b', {}, uye.ad), h('span', {}, !cevap ? (uye.hesap ? 'Bekleniyor' : 'Gmail adresi eklenmemiş') : `${cevap.sonuc === 'onay' ? 'Onayladı' : 'Düzeltme istedi'}, ${zaman(cevap.olusturma)}`), cevap && cevap.metin && h('q', {}, cevap.metin)));

  const geriCek = guvenli(async (o) => {
    if (!await eminMisiniz({ baslik: `Sürüm ${o.no} geri çekilsin mi?`, metin: `${o.tur.ad} için verilen cevaplar da kalkar.${o.eskiler.length ? ' Önceki sürüm geçerli olur.' : ''}`, sil: 'Geri çek' })) return;
    await surumDegistir(pid, o.surum.id, { silindi: true });
    bildir(`Sürüm ${o.no} geri çekildi`, { dugme: 'Geri al', tikla: guvenli(() => surumDegistir(pid, o.surum.id, { silindi: false })), sure: 10000 });
  });
  const eskiSurum = (o) => h('div', { class: 'o-eski' }, o.surum.boy ? h('span', { class: 'o-resim' }, kutuCizimi(o.surum)) : gorunum(pid, { ...o, tur: tur() }),
    h('div', {}, h('b', {}, `Sürüm ${o.no}`), h('span', {}, `${kisiAdi(gonderen(o.surum))}, ${zaman(o.surum.olusturma)}`), o.surum.boy && h('span', {}, `${olcuYaz(o.surum)} mm, ${o.surum.tasima}`),
      o.kisiler.filter((k) => k.cevap).map((k) => h('span', { class: k.cevap.sonuc }, `${k.uye.ad} ${k.cevap.sonuc === 'onay' ? 'onayladı' : `düzeltme istedi: ${k.cevap.metin}`}`)),
      o.dosyalar.length > 0 && h('div', { class: 'o-eski-dosya' }, o.dosyalar.map((f) => (pdfMi(f) ? h('button', { type: 'button', class: 'btn sade', onclick: () => orijinalIndir(pid, f) }, simge('indir'), f.ad) : h('a', { class: 'btn sade', href: `#/p/${pid}/f/${f.id}` }, simge('resim'), f.ad))))));

  return {
    sol, panel,
    /** Pencereye bırakılan ya da yapıştırılan dosya */
    dosyaAl: (dosyalar) => (acikPanel ? acikPanel.al(dosyalar) : gonder(dosyalar)),
    birak,
    async ciz(p, acik) {
      const bu = cizim += 1;
      proje = p;
      durumlar = ONAYLAR.map((t) => onayDurumu(p, t, uyeler, benimAdresim()));
      if (!acik) return; // dosyanın aslı yalnız bakılırken iner
      const secili = tur();
      const o = durumlar.find((x) => x.tur === secili);
      const kisiBilgisi = (x) => x.kisiler.map((k) => [k.uye.id, k.uye.ad, k.uye.hesap, k.cevap && [k.cevap.id, k.cevap.sonuc]]);
      degisince(sol, [secili.id, durumlar.map(gorunumBilgisi)], () => durumlar.map((x) => h('button', { type: 'button', class: 'o-sec', 'data-odak': x.tur.id, 'aria-pressed': String(x.tur === secili), onclick: () => sec(x.tur.id) },
        gorunum(pid, x), h('span', {}, h('b', {}, x.tur.kisa), hal(x)))));
      const yok = o.durum === 'yok';
      duzen.hidden = yok;
      bos.hidden = !yok;
      const yeniYazi = secili.olcu ? 'Yeni sürüm gir' : 'Yeni sürüm yükle';
      degisince(bas, [secili.id, o.durum, o.beklenen, o.surum && [o.surum.id, o.surum.yazan, kisiAdi(gonderen(o.surum))]], () => [
        h('div', {}, h('h2', {}, secili.ad), !yok && h('p', {}, `Sürüm ${o.no}, ${kisiAdi(gonderen(o.surum))} ${zaman(o.surum.olusturma)} tarihinde gönderdi`)),
        !yok && o.durum !== 'duzeltme' && yazabilir() && h('div', { class: 'gun-dugme' }, gonderDugmesi(yeniYazi))]);
      if (yok) {
        birak();
        imzalar.delete(resim);
        degisince(bos, secili.id, () => [bosCizim(secili.id), h('strong', {}, secili.olcu ? 'Boyutlar henüz girilmedi' : 'Tasarım henüz yüklenmedi'),
          h('p', {}, yazabilir() ? `${secili.olcu ? 'Boyutları ve taşınma şeklini yazın' : 'Tasarımı PDF ya da resim olarak yükleyin'}, onaylayacak kişileri seçin. Herkes onaylayınca üretime hazır olur.` : 'Yüklenince burada görünür.'),
          yazabilir() && gonderDugmesi(secili.olcu ? 'Boyutları gir' : 'Tasarımı yükle', 'kirmizi')]);
        return;
      }
      const gelmedi = (await Promise.all(o.dosyalar.map((f) => depo.orijinalVar(pid, f)))).some((v) => !v);
      if (bu !== cizim) return; // arada daha yenisi çizildi
      degisince(resim, [o.surum.id, o.dosyalar.map((f) => [f.id, !!f.kucuk]), gelmedi], () => {
        birak();
        return [o.surum.boy && h('div', { class: 'o-buyuk olcu' }, kutuCizimi(o.surum, { olculu: true })), o.surum.boy && olcuTablosu(o.surum), ...o.dosyalar.map(dosyaKutusu)];
      });
      degisince(karar, [o.surum.id, o.durum, o.beklenen, gelmedi, kisiBilgisi(o)], () => kararKarti(o, gelmedi));
      degisince(kisiler, [o.surum.id, o.durum, kisiBilgisi(o), surumSahibi(o.surum), ekip.map((u) => u.ad)], () => [
        h('div', { class: 'o-kisi-bas' }, h('h3', {}, 'Onaylayacaklar'), surumSahibi(o.surum) && o.durum !== 'hazir' && h('button', { type: 'button', class: 'btn sade', 'data-odak': 'kisiler', onclick: () => kisileriDegistir(o) }, 'Değiştir')),
        o.kisiler.map(cevapSatiri)]);
      degisince(alt, [o.surum.id, o.surum.aciklama, surumSahibi(o.surum), o.eskiler.map((x) => [x.no, kisiBilgisi(x), x.dosyalar.map((f) => f.id)])], () => [
        o.surum.aciklama && h('div', { class: 'o-not' }, h('b', {}, 'Açıklama'), h('p', {}, o.surum.aciklama)),
        o.eskiler.length > 0 && h('details', { class: 'kalan' }, h('summary', {}, simge('saat'), 'Önceki sürümler ', h('b', {}, String(o.eskiler.length))), o.eskiler.map(eskiSurum)),
        surumSahibi(o.surum) && h('div', { class: 'toplanti-alt' }, h('button', { type: 'button', class: 'btn sade tehlike', onclick: () => geriCek(o) }, simge('sil'), 'Bu sürümü geri çek'))]);
    },
    bekleyen: () => durumlar.filter((o) => o.beklenen).length,
    secili: () => tur().id
  };
}
