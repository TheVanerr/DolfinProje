/* Test modu (?test): kapının yerine test kapısını koyar, ekranın üstüne test çubuğunu çizer. Yalnız test modunda yüklenir.
   Gerçek kayıtlar yalnız istenince ve yalnız okunarak kopyalanır; test modundan gerçeğe hiçbir şey yazılmaz.
   ?test=gercek (dene-gercek.cmd): kopyayı yerel sunucu verir (araclar/gercek.js). */

import { bugun, h } from './arac.js';
import { alanYaz, kayitKimligi, simdi, sonHareket } from './cekirdek.js';
import { kucukResim } from './foto.js';
import { ozet } from './kapi.js';
import { AD, DENEME, GELISTIRME } from './ortam.js';
import { KISILER, ornekVeri } from './ornek.js';
import { KOD, testKapisi } from './testkapi.js';
import { tarayiciYerel } from './yerel.js';

const GERCEK = 'dolfinproje';
const KOPUK = `${AD}_kopuk`;
const KAYNAK = `${AD}_kaynak`; // sayfa yenilenince hangi veriyle dolacağı: ornek, gercek ya da bos (düğmesi yok, ekran denetimi boş listeye bununla bakar)
const KOPYA = `${AD}_kopya`; // gerçek verilerle denemede kopyanın tarihi ve geri getirilen projeler
const kilit = (ad) => (navigator.locks ? (fn) => navigator.locks.request(`${AD}-${ad}`, fn) : (fn) => fn());
const kopuk = () => localStorage.getItem(KOPUK) === '1';

/** Bu cihazdaki gerçek kayıtların kopyası: yazılar ve küçük resimler. Orijinal fotoğraflar kopyalanmaz (yer kaplar) */
async function gercekVeri() {
  const yerel = tarayiciYerel(GERCEK);
  const projeler = (await yerel.hepsi('projeler')).map((k) => k.proje);
  let oturum = {};
  try { oturum = JSON.parse(localStorage.getItem(`${GERCEK}_oturum`)) || {}; } catch { /* oturum okunamadı: yalnız adlar eksik kalır */ }
  const ben = oturum.ben || KISILER[0];
  const kisiler = [{ e: ben.e, a: ben.a, y: 'yonetici', sahip: true },
    ...(oturum.kisiler || []).filter((k) => k.e !== ben.e).map((k) => ({ ...k, y: 'yazar' })),
    ...KISILER.filter((k) => k.y === 'okur')];
  const dosyalar = [];
  for (const { yol } of await yerel.hepsi('dosyaBilgi')) {
    const [, pid, klasor, ad] = yol.split('/');
    const d = klasor === 'kucuk' && await yerel.oku('dosyalar', yol);
    if (d) dosyalar.push({ yol: `kucuk/${pid}/${ad.replace(/\.jpg$/, '')}`, veri: d.veri });
  }
  return { kisiler, projeler, dosyalar };
}

/** Gerçek verilerle deneme: kopyayı yerel sunucu gizli depodan okur, hiçbir yere yazılmaz */
async function yerelKopya() {
  const y = await fetch('/__gercek').catch(() => { throw new Error('Yerel sunucu kapalı. dene-gercek.cmd ile yeniden başlatın.'); });
  if (!y.ok) throw new Error(y.status === 404 ? 'Çalışan sunucu eski. Siyah pencereyi kapatıp dene-gercek.cmd ile yeniden başlatın.' : await y.text());
  const { tarih, geriGelen, kisiler, projeler, dosyalar } = await y.json();
  localStorage.setItem(KOPYA, JSON.stringify({ tarih, geriGelen }));
  return { kisiler, projeler, dosyalar: dosyalar.map((d) => ({ yol: d.yol, veri: Uint8Array.from(atob(d.veri), (c) => c.charCodeAt(0)).buffer })) };
}

/** @returns { kapi, cubuk }; boşsa kapıyı doldurur ve yönetici olarak girer */
export async function testModu({ oturum, oturumYaz }) {
  const yerel = tarayiciYerel(`${AD}kapi`);
  const kapi = testKapisi({ yerel, anahtar: () => oturum.anahtar, kopuk, kilit: kilit('kapi'), gecikmeMs: 120 });
  const gir = (k, kisiler) => oturumYaz({ anahtar: `test|${k.e}`, ben: { e: k.e, a: k.a, y: k.y }, kisiler: kisiler.map(({ e, a, p }) => ({ e, a, p })) });
  await kilit('hazirla')(async () => {
    if (await kapi.dolu()) return;
    const kaynak = sessionStorage.getItem(KAYNAK);
    const veri = DENEME ? await yerelKopya() : kaynak === 'gercek' ? await gercekVeri() : kaynak === 'bos' ? { kisiler: KISILER, projeler: [], dosyalar: [] } : await ornekVeri(kucukResim, ozet, GELISTIRME);
    await kapi.doldur(veri);
    gir(veri.kisiler[0], veri.kisiler);
  }).catch((e) => {
    document.getElementById('sayfa').replaceChildren(h('div', { class: 'bos' }, h('strong', {}, 'Deneme açılamadı'), e.message));
    throw e;
  });

  /** Test verisini siler; sayfa açılınca seçilen kaynaktan yeniden dolar */
  async function sifirla(kaynak, cihaziBosalt) {
    sessionStorage.setItem(KAYNAK, kaynak);
    await yerel.bosalt();
    await cihaziBosalt();
  }

  async function cubuk({ depo, bildir, guvenli, cihaziBosalt }) {
    const kisiler = (await kapi.kisiler()).filter((k) => !k.p);
    /** Yazılanlar yazanın adıyla gitsin: bekleyen kalmadan kişi değişmez (başkasının adıyla giden onay sayılmaz) */
    async function kisiDegis() {
      const yeni = kisiler.find((k) => k.e === kim.value);
      for (let i = 0; i < 5 && oturum.ben; i += 1) {
        await depo.esitle();
        await depo.bekleyenSay();
        if (!depo.durum().bekleyen) break;
      }
      if (oturum.ben && depo.durum().bekleyen) {
        kim.value = oturum.ben.e;
        bildir('Gönderilmeyi bekleyen kayıt var. Önce bağlantıyı açın, sonra kişi değiştirin.');
        return;
      }
      gir(yeni, kisiler);
      location.reload();
    }
    const kim = h('select', { 'aria-label': 'Kim olarak', onchange: guvenli(kisiDegis) },
      !oturum.ben && h('option', { value: '' }, 'Giriş yapılmadı'),
      kisiler.map((k) => h('option', { value: k.e }, `${k.a} (${{ okur: 'yalnız görür', yazar: 'yazar', yonetici: 'yönetici' }[k.y]})`)));
    kim.value = (oturum.ben || { e: '' }).e;
    const dugme = (yazi, title, fn) => h('button', { type: 'button', title, onclick: guvenli(fn) }, yazi);
    const baglanti = dugme('', 'İnternet yokmuş gibi davranır: yazılanlar bekler, açınca gider', async () => {
      localStorage.setItem(KOPUK, kopuk() ? '' : '1');
      baglantiCiz();
      await depo.esitle();
    });
    const baglantiCiz = () => { baglanti.textContent = kopuk() ? 'Bağlantıyı aç' : 'Bağlantıyı kes'; };
    baglantiCiz();
    const baskasi = dugme('Başkası yazsın', 'Açık projeye başka bir cihazdan not yazılmış gibi yapar', async () => {
      const [, acik] = location.hash.match(/^#\/p\/([a-z0-9-]+)/) || [];
      const projeler = (await kapi.projeler()).filter((p) => p.seriNo && !p.silindi && !p.bitti).sort((a, b) => sonHareket(b).localeCompare(sonHareket(a)));
      const p = projeler.find((x) => x.id === acik) || projeler[0];
      const yazan = kisiler.find((k) => k.y !== 'okur' && k.e !== (oturum.ben || {}).e);
      if (!p || !yazan) { bildir('Bunun için bir proje ve yazabilen ikinci bir kişi gerekir.'); return; }
      const an = simdi();
      p.kararlar.push({ id: kayitKimligi(an), tur: 'not', tarih: bugun(), metin: `${yazan.a} başka cihazdan yazdı.`, olusturma: an });
      await kapi.baskasiYazsin(alanYaz(p, {}), yazan.e);
      bildir(`${p.seriNo}: ${yazan.a} bir not yazdı.`);
      await depo.esitle();
    });
    if (DENEME) {
      const { tarih, geriGelen = [] } = JSON.parse(localStorage.getItem(KOPYA) || '{}');
      return h('details', { class: 'test-cubuk', open: matchMedia('(min-width: 861px)').matches },
        h('summary', {}, h('strong', {}, 'DENEME'), h('span', {}, 'gerçek verilerin kopyası')),
        h('div', {}, kim, baglanti, baskasi,
          dugme('Gerçek verileri yeniden al', 'Denemede yazılanları siler, gerçek kayıtların son halini alır', async () => { if (confirm('Denemede yazdıklarınız silinip gerçek kayıtların son hali alınsın mı? Asıl kayıtlar değişmez.')) await sifirla('gercek', cihaziBosalt); }),
          !oturum.ben && h('span', {}, `Giriş kodu: ${KOD}`),
          tarih && h('span', {}, `Asıl kayıtlara yazılmaz. Kayıtların ${new Date(tarih).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} hali.${geriGelen.length ? ` Silinmiş ${geriGelen.length} proje yalnız burada geri getirildi.` : ''}`)));
    }
    return h('details', { class: 'test-cubuk', open: matchMedia('(min-width: 861px)').matches },
      h('summary', {}, h('strong', {}, 'TEST MODU'), h('span', {}, 'gerçek kayıtlara dokunmaz')),
      h('div', {}, kim, baglanti, baskasi,
        dugme('Örnek veriye dön', 'Testte yazılanları siler, örnek veriyi yeniden kurar', async () => { if (confirm('Testte yazdıklarınız silinip örnek veri yeniden kurulsun mu?')) await sifirla('ornek', cihaziBosalt); }),
        dugme('Gerçek verilerimi kopyala', 'Bu cihazdaki gerçek kayıtların kopyasıyla dener', async () => {
          const sayi = (await tarayiciYerel(GERCEK).hepsi('projeler')).filter((k) => k.proje.seriNo && !k.proje.silindi).length;
          if (!sayi) { bildir('Bu cihazda gerçek proje yok. Önce asıl uygulamayı bu tarayıcıda açıp giriş yapın.'); return; }
          if (confirm(`${sayi} gerçek proje test moduna kopyalansın mı? Testte yazdıklarınız silinir, gerçek kayıtlar değişmez.`)) await sifirla('gercek', cihaziBosalt);
        }),
        h('a', { href: location.pathname }, 'Testten çık'), !oturum.ben && h('span', {}, `Giriş kodu: ${KOD}`)));
  }
  return { kapi, cubuk };
}
