/* Test modunun kapısı gerçek kapı gibi davranmalı: aynı işler ikisinde de aynı sonucu verir */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { kapiKur } from '../js/kapi.js';
import { bellekYerel } from '../js/yerel.js';
import { depoKur } from '../js/depo.js';
import { acikIsler, alanYaz, gecikti, metneCevir, toplantiYaz } from '../js/cekirdek.js';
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
