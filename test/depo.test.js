/* Uygulamanın eşitlemesi gerçek kapı koduyla (taklit Google üzerinde) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { base64, baytlar, kapiKur } from '../js/kapi.js';
import { bellekYerel } from '../js/yerel.js';
import { depoKur } from '../js/depo.js';
import { alanYaz, ekipUyeleri, kararlar, katilanlar, saatAyarla, simdi, toplantiYaz, yeniProje } from '../js/cekirdek.js';
import { sahteKapi } from './sahte-google.js';

const PARCA = 256 * 1024;
const kurulu = () => { const k = sahteKapi(); return Object.assign(k, { oturum: k.kur() }); };
function cihaz(k, { yerel = bellekYerel(), oturum = k.oturum, sar = (cagir) => cagir, ...ek } = {}) {
  const cagir = sar(kapiKur({ adres: 'https://kapi', anahtar: () => oturum, yenile: (a) => { oturum = a; }, getir: k.getir }));
  return Object.assign(depoKur({ yerel, cagir, gecikmeMs: 1e8, parca: PARCA, ...ek }), { yerel });
}
let say = 0;
const karar = (metin) => ({ id: `k${(say += 1)}`, tarih: '2026-01-01', metin, olusturma: simdi() });
const yaz = (d, id, metin) => d.projeDegistir(id, (p) => p.kararlar.push(karar(metin)));
const metinler = async (d, id) => kararlar(await d.proje(id)).map((k) => k.metin).sort();
const depodaki = (k, id) => k.github.proje(id).kararlar.map((x) => x.metin).sort();
const rastgele = (n) => {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536)));
  return b;
};
const ornek = (seriNo = '1') => yeniProje({ seriNo, firma: 'ornek-a', model: 'm' });
async function fotoEkle(d, pid, bayt, id = `f${(say += 1)}`) {
  const f = { id, ad: `${id}.jpg`, uzanti: 'jpg', tip: 'image/jpeg', boyut: bayt.length, kucuk: true, olusturma: simdi() };
  await d.fotoEkle(pid, f, bayt.slice().buffer, rastgele(50).buffer);
  return f;
}

test('base64 parça sınırlarında doğru', () => {
  for (const n of [0, 1, 32765, 32766, 32767, 100001]) {
    const b = rastgele(n);
    assert.equal(base64(b), Buffer.from(b).toString('base64'));
    assert.deepEqual(baytlar(base64(b)), b);
  }
});

test('süresinde gelmeyen yanıt yavaş bağlantıdır, kopan bağlantı değildir', async () => {
  const cagir = (getir) => kapiKur({ adres: 'https://kapi', anahtar: () => '', yenile() {}, getir })('esitle', {}, 20);
  const bekle = (signal) => new Promise((tamam, olmadi) => { signal.addEventListener('abort', () => olmadi(new Error('kesildi'))); });
  const yavas = { kod: 'BAGLANTI', cevrimdisi: true, yavas: true };
  await assert.rejects(cagir((adres, { signal }) => bekle(signal)), yavas);
  await assert.rejects(cagir(async (adres, { signal }) => ({ text: () => bekle(signal) })), yavas, 'yanıt başlayıp yarıda kalırsa da');
  await assert.rejects(cagir(async () => { throw new TypeError('Failed to fetch'); }), { ...yavas, yavas: false });
});

test('iki cihaz: proje, karar ve fotoğraf karşıya bayt bayt aynı geçer', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  const p = ornek();
  const bayt = rastgele(PARCA * 4 + 77);
  await a.projeEkle(p);
  await yaz(a, p.id, 'karar1');
  const f = await fotoEkle(a, p.id, bayt);
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.equal(a.durum().bekleyen, 0);
  const n = k.drive.istekler.length;
  await b.esitle();
  assert.deepEqual(await metinler(b, p.id), ['karar1']);
  assert.equal((await b.kucuk(p.id, f)).byteLength, 50);
  assert.equal(k.drive.istekler.length, n, 'orijinal açılmadan inmemeli');
  const oranlar = [];
  const [inen] = await Promise.all([b.orijinal(p.id, f, (o) => oranlar.push(o)), b.orijinal(p.id, f)]);
  assert.deepEqual(new Uint8Array(inen), bayt);
  assert.equal(oranlar.at(-1), 1);
  const m = k.drive.istekler.length;
  assert.equal(m - n, 5, 'aynı anda iki kez istenen fotoğraf bir kez inmeli');
  await b.orijinal(p.id, f);
  assert.equal(k.drive.istekler.length, m, 'ikinci açılışta cihazdan gelmeli');
  // Aynı içerik cihazlarda aynı metni verir: gereksiz indirme ve commit olmaz
  const c = k.github.commitler().length;
  await a.esitle();
  await b.esitle();
  assert.equal(k.github.commitler().length, c);
});

test('yazılar fotoğraftan önce gider; fotoğraf giderken yazılan karar beklemez, başkasınınki de gelir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await yaz(a, p.id, 'önce');
  await fotoEkle(a, p.id, rastgele(PARCA * 4));
  const b = cihaz(k);
  const gorulen = [];
  k.olay = async ({ islem, bas }) => {
    if (islem === 'dosyaBasla') gorulen.push(depodaki(k, p.id).join());
    if (islem === 'dosyaParca' && bas === PARCA) { // parça yoldayken
      await yaz(a, p.id, 'arada');
      a.esitle();
      while (!depodaki(k, p.id).includes('arada')) await new Promise((r) => { setTimeout(r, 1); });
      gorulen.push('arada gitti');
      await b.esitle();
      await yaz(b, p.id, 'başkası');
      await b.esitle();
      await new Promise((r) => { setTimeout(r, 5); });
      a.yokla(0);
      while (!(await metinler(a, p.id)).includes('başkası')) await new Promise((r) => { setTimeout(r, 1); });
      gorulen.push('başkasınınki geldi');
    }
  };
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.deepEqual(gorulen, ['önce', 'arada gitti', 'başkasınınki geldi']);
  assert.equal(a.durum().bekleyen, 0);
  assert.deepEqual(depodaki(k, p.id), ['arada', 'başkası', 'önce']);
  assert.equal(k.drive.yollar().length, 1);
});

test('aynı projeye aynı anda yazılan kararların hepsi kalır', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await a.esitle();
  await b.esitle();
  await yaz(a, p.id, 'A');
  await yaz(b, p.id, 'B');
  await Promise.all([a.esitle(), b.esitle()]);
  await Promise.all([a.esitle(), b.esitle()]);
  assert.deepEqual(await metinler(a, p.id), ['A', 'B']);
  assert.deepEqual(await metinler(b, p.id), ['A', 'B']);
});

test('eşitleme sürerken yazılan karar kaybolmaz ve gider', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  let bir = true;
  k.olay = async ({ islem }) => { if (bir && islem === 'esitle') { bir = false; await yaz(a, p.id, 'arada'); a.esitle(); } };
  await a.esitle();
  assert.deepEqual(depodaki(k, p.id), ['arada']);
  assert.equal(a.durum().bekleyen, 0);
});

test('başkasının yazdığı tek istekte gelir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await a.esitle();
  await b.esitle();
  const gelen = [];
  b.veriDinle((idler) => gelen.push(...idler));
  await yaz(b, p.id, 'gönderilmemiş');
  await yaz(a, p.id, 'yeni');
  await a.esitle();
  const istekler = [];
  k.olay = ({ islem }) => { istekler.push(islem); };
  gelen.length = 0;
  await b.esitle();
  assert.deepEqual(istekler, ['esitle']);
  assert.deepEqual(await metinler(b, p.id), ['gönderilmemiş', 'yeni']);
  await a.esitle();
  assert.deepEqual([await metinler(a, p.id), istekler], [['gönderilmemiş', 'yeni'], ['esitle', 'esitle']]);
  assert.ok(gelen.includes(p.id));
  assert.equal(a.durum().bekleyen + b.durum().bekleyen, 0);
});

test('düzenli bakış: süresi gelmeden, bakılırken ve sorun varken sık sık istek göndermez', async () => {
  const k = kurulu();
  const a = cihaz(k);
  let istek = 0;
  k.olay = () => { istek += 1; };
  a.yokla(1000);
  a.yokla(1000);
  a.yokla(0);
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.equal(istek, 2, 'elle istenen eşitleme süren bakışın arkasından bir tur daha döner');
  a.yokla(1000);
  assert.equal(istek, 2);
  k.kopuk = true;
  assert.equal((await a.esitle()).durum, 'cevrimdisi');
  k.kopuk = false;
  a.yokla(0);
  await new Promise((r) => { setTimeout(r, 5); });
  assert.equal(istek, 2, 'sorun varken 15 saniye beklenir');
});

test('eşitleme sürerken istenen eşitleme, süren bitince yapılır', async () => {
  const k = kurulu();
  const a = cihaz(k);
  let bir = true;
  k.yanitKaybolsun = ({ islem }) => {
    if (bir && islem === 'esitle') { bir = false; k.cagir('esitle', { oturum: k.oturum, degisen: [ornek()] }); a.esitle(); } // başka cihaz tam o anda yazdı
    return false;
  };
  await a.esitle();
  assert.equal((await a.projeler()).length, 1);
});

test('yalnız değişen proje iner; indirme yarıda kesilirse eksik kalan sonra gelir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  await a.esitle();
  await a.projeEkle(ornek()); // kendi yazdığı geri inmemeli
  await a.projeEkle(ornek());
  await a.esitle();
  const p = ornek('3');
  await b.projeEkle(p);
  await b.esitle();
  k.ilerlet(301e3); // kapı son değişiklikleri unuttu: liste karşılaştırılır
  const inen = [];
  k.olay = ({ islem, shalar }) => { if (islem === 'projeler') { inen.push(shalar.length); if (inen.length === 1) throw new TypeError('Failed to fetch'); } };
  assert.equal((await a.esitle()).durum, 'cevrimdisi');
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.deepEqual(inen, [1, 1]);
  assert.ok(await a.proje(p.id));
});

test('kapının uzattığı oturum saklanır', async () => {
  const k = kurulu();
  let anahtar = k.oturum;
  const cagir = kapiKur({ adres: 'https://kapi', anahtar: () => anahtar, yenile: (a) => { anahtar = a; }, getir: k.getir });
  k.ilerlet(8 * 864e5);
  await cagir('esitle');
  assert.notEqual(anahtar, k.oturum);
  assert.ok((await cagir('esitle')).tamam);
});

test('kişi ve yetki bilgisi açılışta istenir; kapıda sorun varken her eşitlemede', async () => {
  const k = kurulu();
  let sorun = false;
  const istenen = [];
  k.olay = ({ islem, ilk }) => { if (islem === 'esitle') istenen.push(ilk); };
  const a = cihaz(k, { tanitGerek: () => sorun });
  for (const s of [false, false, true, true, false]) { sorun = s; await a.esitle(); }
  assert.deepEqual(istenen, [true, false, true, true, false]);
});

test('bağlantı yokken kayıt cihazda bekler, program yeniden açılınca gider', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  k.kopuk = true;
  await a.projeEkle(p);
  const bayt = rastgele(5000);
  const f = await fotoEkle(a, p.id, bayt);
  assert.equal((await a.esitle()).durum, 'cevrimdisi');
  assert.equal(a.durum().bekleyen, 2);
  k.kopuk = false;
  const a2 = cihaz(k, { yerel: a.yerel });
  assert.equal((await a2.esitle()).durum, 'tamam');
  assert.deepEqual(new Uint8Array(await cihazdan(k, p.id, f)), bayt);
});
async function cihazdan(k, pid, f) {
  const yeni = cihaz(k);
  await yeni.esitle();
  return yeni.orijinal(pid, f);
}

test('kapı kurulmadan yazılanlar girişten sonra gider', async () => {
  const k = kurulu();
  const yerel = bellekYerel();
  const p = ornek();
  const once = depoKur({ yerel });
  assert.equal((await once.esitle()).durum, 'yerel');
  await once.projeEkle(p);
  const f = await fotoEkle(once, p.id, rastgele(100));
  assert.ok(await once.kucuk(p.id, f));
  await cihaz(k, { yerel }).esitle();
  assert.equal(k.github.proje(p.id).id, p.id);
  assert.equal(k.drive.yollar().length, 1);
});

test('kapının yanıtı yolda kaybolursa kayıt ve fotoğraf iki kez yazılmaz', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await yaz(a, p.id, 'tek');
  await fotoEkle(a, p.id, rastgele(PARCA + 5));
  const kayip = new Set(['esitle', 'dosyaBasla', 'dosyaParca']);
  k.yanitKaybolsun = ({ islem }) => kayip.delete(islem);
  for (let i = 0; i < 3; i++) assert.equal((await a.esitle()).durum, 'cevrimdisi');
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.deepEqual(depodaki(k, p.id), ['tek']);
  assert.equal(k.drive.yollar().length, 1);
});

test('yarıda kesilen fotoğraf kaldığı parçadan sürer', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  const bayt = rastgele(PARCA * 4);
  const f = await fotoEkle(a, p.id, bayt);
  const parcalar = [];
  k.olay = ({ islem, bas }) => { if (islem === 'dosyaParca') { parcalar.push(bas / PARCA); if (parcalar.length === 3) throw new TypeError('Failed to fetch'); } };
  assert.equal((await a.esitle()).durum, 'cevrimdisi');
  assert.equal((await cihaz(k, { yerel: a.yerel }).esitle()).durum, 'tamam');
  assert.deepEqual(parcalar, [0, 1, 2, 2, 3]);
  assert.deepEqual(new Uint8Array(await cihazdan(k, p.id, f)), bayt);
});

test('çekim zayıfsa parça küçülür, fotoğraf yine gider ve iner', async () => {
  const k = kurulu();
  const buyuk = 16 * PARCA; // 4 MB
  const bayt = rastgele(buyuk + 99);
  const giden = [];
  const sar = (cagir) => async (islem, alanlar, ms) => {
    const n = islem === 'dosyaParca' ? baytlar(alanlar.veri).length : alanlar.boy || 0;
    if (n) giden.push(n / PARCA);
    if (n > 5 * PARCA) throw Object.assign(new Error('Bağlantı yavaş'), { kod: 'BAGLANTI', cevrimdisi: true, yavas: true });
    return cagir(islem, alanlar, ms);
  };
  const a = cihaz(k, { parca: buyuk, sar });
  const b = cihaz(k, { parca: buyuk, sar });
  const p = ornek();
  await a.projeEkle(p);
  const f = await fotoEkle(a, p.id, bayt);
  assert.equal((await a.esitle()).durum, 'cevrimdisi');
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.deepEqual(giden.slice(0, 5), [16, 4, 4, 4, 4]);
  await b.esitle();
  giden.length = 0;
  await assert.rejects(b.orijinal(p.id, f), /yavaş/);
  assert.deepEqual(new Uint8Array(await b.orijinal(p.id, f)), bayt);
  assert.deepEqual(giden, [16, 16, 4, 4, 4, 4, 4]);
});

test('Drive yüklemeyi unutursa baştan gönderilir; hiç ilerlemezse sonsuza dek denenmez', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await fotoEkle(a, p.id, rastgele(PARCA * 3));
  let bir = true;
  k.olay = ({ islem, bas }) => { if (bir && islem === 'dosyaParca' && bas === PARCA) { bir = false; k.ilerlet(7 * 3600e3); } };
  assert.equal((await a.esitle()).durum, 'tamam');
  k.olay = null;
  await fotoEkle(a, p.id, rastgele(PARCA * 3));
  k.drive.olay = (yontem) => (yontem === 'put' ? { status: 308, headers: {}, body: Buffer.alloc(0) } : null);
  const d = await a.esitle();
  assert.deepEqual([d.durum, d.kod], ['hata', 'GECICI']);
});

test('alınmayan bir fotoğraf kararları ve öteki fotoğrafları durdurmaz', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  const kotu = await fotoEkle(a, p.id, rastgele(900));
  await fotoEkle(a, p.id, rastgele(100));
  const doPost = k.doPost;
  k.doPost = (g) => { const i = JSON.parse(g); return i.islem === 'dosyaBasla' && i.id === kotu.id ? '{"tamam":false,"kod":"GECERSIZ","mesaj":"olmaz"}' : doPost(g); };
  const d = await a.esitle();
  assert.equal(d.durum, 'hata');
  assert.match(d.mesaj, /1 dosya gönderilemedi: olmaz/);
  assert.equal(k.drive.yollar().length, 1);
  k.doPost = doPost;
  await a.hatalariSifirla();
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.equal(k.drive.yollar().length, 2);
});

test('Drive dolunca fotoğraf bekler, kararlar gitmeye devam eder', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await fotoEkle(a, p.id, rastgele(900));
  k.drive.dolu = true;
  const d = await a.esitle();
  assert.deepEqual([d.durum, d.kod, d.bekleyen], ['hata', 'DRIVE', 1]);
  await yaz(a, p.id, 'yazı gider');
  await a.esitle();
  assert.deepEqual(depodaki(k, p.id), ['yazı gider']);
  k.drive.dolu = false;
  assert.equal((await a.esitle()).bekleyen, 0);
});

test('gönderilmeden silinen fotoğraf yüklenmez, geri alınırsa yüklenir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  const f = await fotoEkle(a, p.id, rastgele(900));
  const isaretle = (silindi) => a.projeDegistir(p.id, (x) => alanYaz(x.fotograflar.find((y) => y.id === f.id), { silindi }));
  await isaretle(true);
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.equal(k.drive.yollar().length, 0);
  await isaretle(false);
  await a.esitle();
  assert.equal(k.drive.yollar().length, 1);
});

test('çok fotoğraf: kimlikler az commit ile yazılır', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  for (let i = 0; i < 12; i++) await fotoEkle(a, p.id, rastgele(100));
  const n = k.github.commitler().length;
  await a.esitle();
  assert.equal(k.drive.yollar().length, 12);
  assert.ok(k.github.proje(p.id).fotograflar.every((f) => f.drive && f.sha256.length === 64));
  assert.ok(k.github.commitler().length - n <= 6, `${k.github.commitler().length - n} commit`);
});

test('100 proje toplu iner, küçük resimler toplu istenir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  for (let i = 0; i < 99; i++) await a.yerel.yaz('projeler', { id: `p-${i}-x`, proje: { ...ornek(), id: `p-${i}-x` }, kirli: true, taban: null });
  await a.projeEkle(p);
  const fotolar = [];
  for (let i = 0; i < 30; i++) fotolar.push(await fotoEkle(a, p.id, rastgele(10)));
  await a.esitle();
  const istekler = [];
  k.olay = ({ islem }) => { istekler.push(islem); };
  const b = cihaz(k);
  await b.esitle();
  assert.equal((await b.projeler()).length, 100);
  await Promise.all(fotolar.map((f) => b.kucuk(p.id, f)));
  assert.deepEqual(istekler, ['esitle', ...Array(4).fill('projeler'), 'kucukler', 'kucukler']);
});

test('depodan elle silinen proje cihazdaki kopyadan geri gelir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  const q = ornek('2');
  await a.projeEkle(p);
  await a.projeEkle(q);
  await a.esitle();
  k.github.disaridan(`projeler/${p.id}.json`, null);
  k.ilerlet(301e3);
  await a.esitle();
  assert.equal(k.github.proje(p.id).id, p.id);
  assert.equal(a.durum().bekleyen, 0);
});

test('yalnız gören kişi alır, göndermez', async () => {
  const k = kurulu();
  k.cagir('kisiYaz', { oturum: k.oturum, eposta: 'okur@example.com', ad: 'Okur', yetki: 'okur' });
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await a.esitle();
  const gelen = [];
  const b = cihaz(k, { oturum: k.gir('okur@example.com'), yazabilir: () => false, tanit: (y) => gelen.push(y) });
  assert.equal((await b.esitle()).durum, 'tamam');
  assert.equal((await b.proje(p.id)).id, p.id);
  assert.equal(gelen[0].ben.y, 'okur');
  k.github.disaridan(`projeler/${p.id}.json`, null);
  k.ilerlet(301e3);
  assert.equal((await b.esitle()).bekleyen, 0);
  // Yetkisi düşmeden önce yazdığı gitmez ama başkalarının yazdığı gelmeye devam eder
  await yaz(b, p.id, 'gitmeyen');
  await yaz(a, p.id, 'gelen');
  await a.esitle();
  assert.equal((await b.esitle()).durum, 'tamam');
  assert.deepEqual(await metinler(b, p.id), ['gelen', 'gitmeyen']);
  assert.deepEqual(depodaki(k, p.id), ['gelen']);
});

test('yazma yetkisi kaldırılan kişi yeni yetkisini öğrenir, eşitlemesi durmaz', async () => {
  const k = kurulu();
  const yetkiVer = (yetki) => k.cagir('kisiYaz', { oturum: k.oturum, eposta: 'ali@example.com', ad: 'Ali', yetki });
  yetkiVer('yazar');
  let yetki = 'yazar';
  const a = cihaz(k);
  const b = cihaz(k, { oturum: k.gir('ali@example.com'), yazabilir: () => yetki !== 'okur', tanit: (y) => { yetki = y.ben.y; } });
  const p = ornek();
  await a.projeEkle(p);
  await a.esitle();
  await b.esitle();
  yetkiVer('okur');
  await yaz(b, p.id, 'gitmeyen');
  await fotoEkle(b, p.id, rastgele(100));
  await yaz(a, p.id, 'gelen');
  await a.esitle();
  assert.equal((await b.esitle()).durum, 'tamam');
  assert.equal(yetki, 'okur');
  assert.deepEqual(await metinler(b, p.id), ['gelen', 'gitmeyen']);
  assert.deepEqual(depodaki(k, p.id), ['gelen']);
  // Yeniden yazar olunca bekleyenler gider
  yetkiVer('yazar');
  yetki = 'yazar';
  assert.equal((await b.esitle()).bekleyen, 0);
  assert.deepEqual(depodaki(k, p.id), ['gelen', 'gitmeyen']);
});

test('oturumu düşen ya da çıkarılan kişi: kayıt cihazda durur, kapıya yeniden gidilmez', async () => {
  const k = kurulu();
  k.cagir('kisiYaz', { oturum: k.oturum, eposta: 'ali@example.com', ad: 'Ali', yetki: 'yazar' });
  const ali = k.gir('ali@example.com');
  let giris = true;
  const a = cihaz(k, { oturum: ali, girisVar: () => giris });
  await a.projeEkle(ornek());
  k.cagir('kisiSil', { oturum: k.oturum, eposta: 'ali@example.com' });
  const d = await a.esitle();
  assert.deepEqual([d.durum, d.kod, d.bekleyen], ['giris', 'KALDIRILDI', 1]);
  giris = false;
  k.olay = () => assert.fail('giriş yokken istek gitmemeli');
  assert.equal((await a.esitle()).durum, 'giris');
  const b = cihaz(kurulu(), { oturum: 'bozuk' });
  assert.equal((await b.esitle()).kod, 'OTURUM');
});

test('kapı HTML hata sayfası dönerse kayıtlar bekler', async () => {
  const k = kurulu();
  const a = cihaz(k);
  await a.projeEkle(ornek());
  k.getir = async () => new Response('<html>Sorry</html>');
  const b = cihaz(k, { yerel: a.yerel });
  const d = await b.esitle();
  assert.deepEqual([d.durum, d.kod, d.bekleyen], ['hata', 'KAPI', 1]);
});

test('cihazda yer açma gönderilmemiş fotoğrafa dokunmaz', async () => {
  const k = kurulu();
  const a = cihaz(k, { saklanan: 1000 });
  const duran = async () => (await a.yerel.hepsi('dosyalar')).filter((d) => d.yol.includes('/fotograflar/')).map((d) => d.yol.split('/').at(-1)).sort();
  const p = ornek();
  await a.projeEkle(p);
  const f = await fotoEkle(a, p.id, rastgele(5000));
  const alinmayan = await fotoEkle(a, p.id, rastgele(7000));
  const silinen = await fotoEkle(a, p.id, rastgele(6000));
  await a.projeDegistir(p.id, (x) => alanYaz(x.fotograflar.find((y) => y.id === silinen.id), { silindi: true }));
  k.kopuk = true;
  await a.esitle();
  assert.equal((await duran()).length, 3);
  k.kopuk = false;
  const doPost = k.doPost;
  k.doPost = (g) => { const i = JSON.parse(g); return i.islem === 'dosyaBasla' && i.id === alinmayan.id ? '{"tamam":false,"kod":"GECERSIZ","mesaj":"olmaz"}' : doPost(g); };
  await a.esitle();
  assert.deepEqual(await duran(), [alinmayan, silinen].map((x) => `${x.id}.jpg`).sort());
  assert.equal((await a.orijinal(p.id, f)).byteLength, 5000);
});

test('bozuk inen fotoğraf gösterilmez ve saklanmaz', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  const f = await fotoEkle(a, p.id, rastgele(5000));
  await a.esitle();
  const b = cihaz(k);
  await b.esitle();
  for (const d of k.drive.dosyalar.values()) if (d.veri) d.veri = Buffer.from(d.veri).fill(0, 10, 20);
  await assert.rejects(b.orijinal(p.id, f), /eksik indi/);
  assert.equal((await b.yerel.hepsi('dosyalar')).filter((d) => d.yol.includes('/fotograflar/')).length, 0);
});

test('saati ileri cihazın yazdığı gider; alanı sonra başkası değiştirebilir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await yaz(a, p.id, 'ilk');
  await a.projeDegistir(p.id, (x) => Object.assign(x.kararlar[0], { metin: 'ileriden', an: { metin: '2099-01-01T00:00:00.000Z' } }));
  let istek = 0;
  k.olay = ({ islem }) => { istek += islem === 'esitle'; };
  assert.deepEqual([(await a.esitle()).durum, a.durum().bekleyen, istek], ['tamam', 0, 1]);
  await b.esitle();
  await b.projeDegistir(p.id, (x) => alanYaz(x.kararlar[0], { metin: 'düzeltildi' }));
  await b.esitle();
  await a.esitle();
  assert.deepEqual(await metinler(a, p.id), ['düzeltildi']);
});

test('kapının yanıtı eksikse cihazdaki kayıt silinmez', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await yaz(a, p.id, 'duran');
  const doPost = k.doPost;
  for (const boz of [(y) => { y.projeler[0].kararlar = []; }, (y) => { y.projeler[0] = { id: 'baska', kararlar: [] }; }, (y) => { y.projeler = [null]; }, (y) => { delete y.projeler; }]) {
    k.doPost = (g) => { const y = JSON.parse(doPost(g)); if (y.projeler) boz(y); return JSON.stringify(y); };
    assert.equal((await a.esitle()).durum, 'hata');
    assert.deepEqual(await metinler(a, p.id), ['duran']);
    assert.equal((await a.projeler()).length, 1);
  }
  k.doPost = doPost;
  assert.equal((await a.esitle()).bekleyen, 0);
});

test('saati yanlış cihaz sunucunun saatiyle damgalar', async () => {
  const k = kurulu();
  k.ilerlet(3 * 864e5); // sunucuya göre bu cihaz 3 gün geride
  const a = cihaz(k);
  await a.esitle();
  try {
    assert.ok(Math.abs(Date.parse(simdi()) - Date.now() - 3 * 864e5) < 5000);
  } finally {
    saatAyarla(Date.now());
  }
  assert.ok(Math.abs(Date.parse(simdi()) - Date.now()) < 50);
});

test('kayıt türü ve katılanlar kapı yeniden dağıtılmadan karşıya geçer', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  const p = ornek();
  await a.projeEkle(p);
  await a.projeDegistir(p.id, (x) => { x.kararlar.push({ ...karar('konuşuldu'), tur: 'not' }); toplantiYaz(x, '2026-01-01', { katilanlar: 'Ali' }); });
  await a.esitle();
  await b.esitle();
  const gelen = await b.proje(p.id);
  assert.equal(gelen.kararlar[0].tur, 'not');
  assert.deepEqual(katilanlar(gelen, '2026-01-01'), ['Ali']);
  await b.projeDegistir(p.id, (x) => toplantiYaz(x, '2026-01-01', { katilanlar: 'Ali, Veli' }));
  await b.esitle();
  await a.esitle();
  assert.deepEqual(katilanlar(await a.proje(p.id), '2026-01-01'), ['Ali', 'Veli']);
  assert.equal(k.github.proje(p.id).toplantilar.length, 1);
  assert.equal(a.durum().bekleyen, 0);
});

test('ekip listesi projelerle eşitlenir, projelerin arasında görünmez; iki cihazın eklediği birleşir', async () => {
  const k = kurulu();
  const a = cihaz(k);
  const b = cihaz(k);
  const ekle = (d, ad, i) => d.ekipDegistir((e) => e.uyeler.push({ id: `u${i}`, ad, olusturma: `2026-01-01T00:00:0${i}.000Z` }));
  await ekle(a, 'Ali Yılmaz', 1);
  await ekle(b, 'Ayşe Kaya', 2);
  await a.esitle();
  await b.esitle();
  await a.esitle();
  for (const d of [a, b]) {
    assert.deepEqual(ekipUyeleri(await d.ekip()).map((u) => u.ad), ['Ali Yılmaz', 'Ayşe Kaya']);
    assert.deepEqual(await d.projeler(), []);
    assert.equal(d.durum().bekleyen, 0);
  }
  await b.ekipDegistir((e) => { alanYaz(e.uyeler.find((u) => u.id === 'u1'), { silindi: true }); alanYaz(e.uyeler.find((u) => u.id === 'u2'), { hesap: 'ayse@example.com' }); });
  await b.esitle();
  await a.esitle();
  assert.deepEqual(ekipUyeleri(await a.ekip()).map((u) => [u.ad, u.hesap]), [['Ayşe Kaya', 'ayse@example.com']]);
});
