/* Test modu (?test): kapının yerine test kapısını koyar, ekranın üstüne test çubuğunu çizer. Yalnız test modunda yüklenir.
   Gerçek kayıtlar yalnız istenince ve yalnız okunarak kopyalanır; test modundan gerçeğe hiçbir şey yazılmaz. */

import { bugun, h } from './arac.js';
import { alanYaz, kayitKimligi, simdi, sonHareket } from './cekirdek.js';
import { kucukResim } from './foto.js';
import { ozet } from './kapi.js';
import { AD, GELISTIRME } from './ortam.js';
import { KISILER, ornekVeri } from './ornek.js';
import { KOD, testKapisi } from './testkapi.js';
import { tarayiciYerel } from './yerel.js';

const GERCEK = 'dolfinproje';
const KOPUK = `${AD}_kopuk`;
const KAYNAK = `${AD}_kaynak`; // sayfa yenilenince hangi veriyle dolacağı: ornek, gercek ya da bos (düğmesi yok, ekran denetimi boş listeye bununla bakar)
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

/** @returns { kapi, cubuk }; boşsa kapıyı doldurur ve yönetici olarak girer */
export async function testModu({ oturum, oturumYaz }) {
  const yerel = tarayiciYerel(`${AD}kapi`);
  const kapi = testKapisi({ yerel, anahtar: () => oturum.anahtar, kopuk, kilit: kilit('kapi'), gecikmeMs: 120 });
  const gir = (k, kisiler) => oturumYaz({ anahtar: `test|${k.e}`, ben: { e: k.e, a: k.a, y: k.y }, kisiler: kisiler.map(({ e, a, p }) => ({ e, a, p })) });
  await kilit('hazirla')(async () => {
    if (await kapi.dolu()) return;
    const kaynak = sessionStorage.getItem(KAYNAK);
    const veri = kaynak === 'gercek' ? await gercekVeri() : kaynak === 'bos' ? { kisiler: KISILER, projeler: [], dosyalar: [] } : await ornekVeri(kucukResim, ozet, GELISTIRME);
    await kapi.doldur(veri);
    gir(veri.kisiler[0], veri.kisiler);
  });

  /** Test verisini siler; sayfa açılınca seçilen kaynaktan yeniden dolar */
  async function sifirla(kaynak, cihaziBosalt) {
    sessionStorage.setItem(KAYNAK, kaynak);
    await yerel.bosalt();
    await cihaziBosalt();
  }

  async function cubuk({ depo, bildir, guvenli, cihaziBosalt }) {
    const kisiler = (await kapi.kisiler()).filter((k) => !k.p);
    const kim = h('select', { 'aria-label': 'Kim olarak', onchange: () => { gir(kisiler.find((k) => k.e === kim.value), kisiler); location.reload(); } },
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
