/* Test modunun kapısı gerçek kapı gibi davranmalı: aynı işler ikisinde de aynı sonucu verir */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { kapiKur } from '../js/kapi.js';
import { bellekYerel } from '../js/yerel.js';
import { depoKur } from '../js/depo.js';
import { acikIsler, alanYaz, cevapEkle, EKIP, gecikti, metneCevir, onayDurumu, ONAYLAR, surumEkle, toplantiYaz } from '../js/cekirdek.js';
import { KISILER, ornekKayitlar } from '../js/ornek.js';
import { KOD, testKapisi } from '../js/testkapi.js';
import { sahteKapi } from './sahte-google.js';

const [YONETICI, YAZAR, , OKUR] = KISILER.map((k) => k.e);
async function testli() {
  const yerel = bellekYerel();
  await testKapisi({ yerel }).doldur({ kisiler: structuredClone(KISILER), projeler: [] });
  return (e, ek) => testKapisi({ yerel, anahtar: () => `test|${e}`, ...ek }).cagir;
}
async function gercek() {
  const k = sahteKapi({ sahip: YONETICI });
  const oturum = k.kur();
  for (const { e, a, y } of KISILER.slice(1)) k.cagir('kisiYaz', { oturum, eposta: e, ad: a, yetki: y });
  const oturumlar = new Map([[YONETICI, oturum]]);
  return (e) => {
    if (!oturumlar.has(e)) oturumlar.set(e, k.gir(e));
    return kapiKur({ adres: 'https://kapi', anahtar: () => oturumlar.get(e), yenile() {}, getir: k.getir });
  };
}
const cihaz = (cagir) => depoKur({ yerel: bellekYerel(), cagir, gecikmeMs: 1e8 });
const an = '2026-01-01T10:00:00.000Z';

/** İki kişi birlikte çalışır; sonunda depodaki proje döner */
async function senaryo(kisi) {
  const a = cihaz(kisi(YONETICI));
  const b = cihaz(kisi(YAZAR));
  await a.projeEkle({ id: 'proje-1', seriNo: '1', firma: 'ornek-a', model: 'm', olusturma: an, kararlar: [{ id: 'k1', tur: 'is', tarih: '2026-01-01', metin: 'iş', olusturma: an }], fotograflar: [] });
  assert.equal((await a.esitle()).durum, 'tamam');
  await b.esitle();
  await b.projeDegistir('proje-1', (p) => {
    alanYaz(p.kararlar[0], { yapildi: an });
    p.kararlar.push({ id: 'k2', tur: 'not', tarih: '2026-01-01', metin: 'b yazdı', olusturma: an });
    toplantiYaz(p, '2026-01-01', { katilanlar: 'Ali' });
  });
  const veri = new Uint8Array(700000).map((_, i) => i % 251);
  await b.fotoEkle('proje-1', { id: 'f1', ad: 'f.jpg', uzanti: 'jpg', tip: 'image/jpeg', boyut: veri.length, kucuk: true, kararId: 'k2', olusturma: an }, veri.buffer, new Uint8Array([1, 2, 3]).buffer);
  assert.equal((await b.esitle()).durum, 'tamam');
  await a.projeDegistir('proje-1', (p) => alanYaz(p, { firma: 'ornek-b' }));
  assert.equal((await a.esitle()).durum, 'tamam');
  const p = await a.proje('proje-1');
  assert.deepEqual(new Uint8Array(await a.orijinal('proje-1', p.fotograflar[0])), veri);
  assert.deepEqual(new Uint8Array(await a.kucuk('proje-1', p.fotograflar[0])), new Uint8Array([1, 2, 3]));
  return p;
}
/** Anlar ve Drive kimliği her çalıştırmada başkadır */
const sade = (p) => JSON.parse(metneCevir(p), (k, v) => (k === 'an' ? Object.keys(v).sort() : k === 'drive' || (k === 'olusturma' && v !== an) ? 'x' : v === null ? undefined : v));

test('aynı işler iki kapıda aynı projeyi verir', async () => {
  const [t, g] = await Promise.all([testli().then(senaryo), gercek().then(senaryo)]);
  assert.deepEqual(sade(t), sade(g));
  assert.equal(t.kararlar.find((k) => k.id === 'k1').yapan, YAZAR);
});

test('başkasının değişikliği iki kapıda aynı biçimde gelir', async () => {
  const sonuc = async (kisi) => {
    const proje = (id) => ({ id, seriNo: '1', firma: 'ornek-a', model: 'm', olusturma: an, kararlar: [], fotograflar: [] });
    const ad = (y) => [y.liste ? Object.keys(y.liste).sort() : null, y.gelenler ? y.gelenler.map((p) => p.id).sort() : null];
    const a = kisi(YONETICI);
    const b = kisi(YAZAR);
    const { bas } = await a('esitle', { bas: null, fark: true, degisen: [proje('proje-1')] });
    const iki = await a('esitle', { bas, fark: true, degisen: [proje('proje-2')] });
    return [iki, await b('esitle', { bas, fark: true }), await b('esitle', { bas }), await b('esitle', { bas: null, fark: true }), await b('esitle', { bas: iki.bas, fark: true }), await b('esitle', { bas, fark: true, degisen: [proje('proje-2')] })].map(ad);
  };
  const t = await sonuc(await testli());
  assert.deepEqual(t, await sonuc(await gercek()));
  assert.deepEqual(t.slice(0, 3), [[null, null], [null, ['proje-2']], [['proje-1', 'proje-2'], null]]);
});

test('yetkiler iki kapıda aynı', async () => {
  const sonuc = async (kisi) => {
    const kod = (e, ...a) => kisi(e)(...a).then(() => 'tamam', (x) => x.kod);
    const proje = { id: 'proje-2', kararlar: [], fotograflar: [] };
    return Promise.all([
      kod(OKUR, 'esitle', { bas: null }), kod(OKUR, 'esitle', { bas: null, degisen: [proje] }), kod(OKUR, 'kisiler'), kod(YAZAR, 'kisiYaz', { eposta: 'x@example.com', ad: 'x', yetki: 'yazar' }),
      kod(YONETICI, 'kisiYaz', { eposta: YONETICI, ad: 'x', yetki: 'okur' }), kod(YONETICI, 'kisiYaz', { eposta: 'bozuk', ad: 'x', yetki: 'okur' }), kod(YONETICI, 'kodIste', { eposta: 'yok@example.com' }), kod(YONETICI, 'kapiDurumu')
    ]);
  };
  assert.deepEqual(await sonuc(await testli()), await sonuc(await gercek()));
});

/** Yazar, yöneticinin işini yapmaya ve başkasının adına onay vermeye çalışır; sonunda { proje, ekip } döner */
async function yetkiSenaryosu(kisi) {
  const a = cihaz(kisi(YONETICI));
  const b = cihaz(kisi(YAZAR));
  const surum = (p, id) => p.onaylar.find((o) => o.id === 'tasima').surumler.find((s) => s.id === id);
  const esit = async () => { for (const c of [a, b, a]) assert.equal((await c.esitle()).durum, 'tamam'); };
  await a.projeEkle({ id: 'proje-3', seriNo: '3', firma: 'ornek-a', model: 'm', olusturma: an, kararlar: [], fotograflar: [] });
  await a.ekipDegistir((e) => { e.uyeler.push({ id: 'u1', ad: 'Deniz', hesap: YONETICI, olusturma: an }, { id: 'u2', ad: 'Ali', hesap: null, olusturma: an }, { id: 'u3', ad: 'Ayşe', hesap: null, olusturma: an }); });
  await a.projeDegistir('proje-3', (p) => surumEkle(p, 'tasima', 's1', { onaylayanlar: 'u1, u2', boy: 4000, tasima: 'Tır' }));
  await esit();
  await b.ekipDegistir((e) => { // kendi adını seçebilir, başkasının adresini alamaz, ikinci ad seçemez
    alanYaz(e.uyeler.find((u) => u.id === 'u2'), { hesap: YAZAR });
    alanYaz(e.uyeler.find((u) => u.id === 'u1'), { hesap: YAZAR });
  });
  await esit();
  await b.ekipDegistir((e) => alanYaz(e.uyeler.find((u) => u.id === 'u3'), { hesap: YAZAR }));
  await b.projeDegistir('proje-3', (p) => {
    alanYaz(surum(p, 's1'), { boy: 9000, onaylayanlar: 'u2' });
    cevapEkle(p, surum(p, 's1'), { uye: 'u1', sonuc: 'onay' });
    surumEkle(p, 'tasima', 's2', { onaylayanlar: 'u1', boy: 1 });
    alanYaz(surum(p, 's2'), { silindi: true }); // kendi sürümünü geri çekebilir
    alanYaz(p, { silindi: true });
  });
  await esit();
  assert.ok(await b.proje('proje-3'), 'yazarın sildiği proje geri gelmeli');
  await a.projeDegistir('proje-3', (p) => cevapEkle(p, surum(p, 's1'), { uye: 'u1', sonuc: 'onay' }));
  await esit();
  await b.projeDegistir('proje-3', (p) => alanYaz(surum(p, 's1').cevaplar.find((c) => c.yazan === YONETICI), { silindi: true }));
  await esit();
  const son = await b.proje('proje-3');
  const ekip = await b.ekip();
  assert.equal(surum(son, 's1').boy, 4000);
  assert.equal(onayDurumu(son, ONAYLAR[2], ekip.uyeler, YAZAR).onay, 1); // yalnız yöneticinin kendi onayı
  assert.deepEqual(ekip.uyeler.map((u) => u.hesap), [YONETICI, YAZAR, null]);
  await a.projeDegistir('proje-3', (p) => alanYaz(p, { silindi: true }));
  await esit();
  assert.equal(await b.proje('proje-3'), null, 'yöneticinin sildiği proje silinir');
  // Rastgele kimlikler çıkarılır, geri kalanı iki kapıda aynıdır
  return JSON.parse(JSON.stringify({ son: sade(son), ekip: sade(ekip) }, (k, v) => (k === 'cevaplar' ? v.map((c) => ({ ...c, id: 'x' })).sort((x, y) => (x.yazan < y.yazan ? -1 : 1)) : k === 'icerik' ? 'x' : v)));
}

test('yazar proje silemez, başkasının adına onay veremez, sürümünü değiştiremez; iki kapıda aynı', async () => {
  const [t, g] = await Promise.all([testli().then(yetkiSenaryosu), gercek().then(yetkiSenaryosu)]);
  assert.deepEqual(t, g);
});

test('bildirim ayarları iki kapıda aynı', async () => {
  const keys = { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: 'A'.repeat(22) };
  const sonuc = async (kisi) => {
    const l = [];
    for (const [e, ...a] of [
      [OKUR, 'bildirimDurumu'], [OKUR, 'bildirimYaz', { ekle: { endpoint: 'https://fcm.googleapis.com/fcm/send/cihaz-1', keys } }], [YAZAR, 'bildirimYaz', { ekle: { endpoint: 'https://fcm.googleapis.com/fcm/send/cihaz-1', keys }, tercih: { yeni: false } }],
      [OKUR, 'bildirimDene', { adres: 'https://fcm.googleapis.com/fcm/send/cihaz-1' }], [YONETICI, 'bildirimDurumu'], [YAZAR, 'mesaiYaz', { bas: 9, son: 17, gunler: [1] }], [YONETICI, 'mesaiYaz', { bas: 17, son: 9, gunler: [1] }],
      [YONETICI, 'mesaiYaz', { bas: 9, son: 17, gunler: [] }], [YONETICI, 'mesaiYaz', { bas: 9, son: 17, gunler: [5, 1] }], [YAZAR, 'bildirimYaz', { sil: 'https://fcm.googleapis.com/fcm/send/cihaz-1' }], [YONETICI, 'kisiSil', { eposta: YAZAR }], [YONETICI, 'bildirimDurumu']
    ]) l.push(await kisi(e)(...a).then((y) => (a[0] === 'kisiSil' ? 'tamam' : JSON.parse(JSON.stringify({ ...y, anahtar: undefined, tamam: undefined }))), (x) => x.kod));
    return l;
  };
  assert.deepEqual(await sonuc(await testli()), await sonuc(await gercek()));
});

test('giriş, çıkarılan kişi, bağlantı kesme', async () => {
  const kisi = await testli();
  await assert.rejects(kisi('')('esitle', {}), { kod: 'OTURUM' });
  await assert.rejects(kisi('')('kodGir', { eposta: YAZAR, kod: '000000' }), { kod: 'KOD' });
  assert.equal((await kisi('')('kodGir', { eposta: YAZAR, kod: KOD })).ben.y, 'yazar');
  await assert.rejects(kisi(YAZAR, { kopuk: () => true })('esitle', {}), { cevrimdisi: true });
  await kisi(YONETICI)('kisiSil', { eposta: YAZAR });
  await assert.rejects(kisi(YAZAR)('esitle', {}), { kod: 'KALDIRILDI' });
});

test('örnek veride her durum bulunur ve adresler uydurmadır', () => {
  const { projeler, resimler } = ornekKayitlar();
  const bugun = new Date();
  const gun = `${bugun.getFullYear()}-${String(bugun.getMonth() + 1).padStart(2, '0')}-${String(bugun.getDate()).padStart(2, '0')}`;
  const acik = acikIsler(projeler).flatMap((g) => g.kararlar);
  assert.ok(acik.some((k) => gecikti(k, gun)) && acik.some((k) => k.termin > gun) && acik.some((k) => !k.termin));
  assert.ok(projeler.some((p) => p.bitti) && projeler.some((p) => !p.kararlar.length));
  assert.deepEqual(new Set(projeler.flatMap((p) => p.kararlar.map((k) => k.tur))), new Set(['not', 'karar', 'is']));
  for (const r of resimler) assert.ok(!r.kararId || projeler.find((p) => p.id === r.pid).kararlar.some((k) => k.id === r.kararId));
  assert.ok(KISILER.every((k) => k.e.endsWith('@example.com')));
});
