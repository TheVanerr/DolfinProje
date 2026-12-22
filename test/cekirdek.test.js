import test from 'node:test';
import assert from 'node:assert/strict';
import { acikIsler, alanYaz, ara, aySayfasi, birlestir, gecikti, isGruplari, kalanSure, kapakFotosu, kararlar, modelinKararlari, katilanlar, kisiListesi, metneCevir, projeKimligi, sade, sonHareket, sorumlular, toplantiGunleri, toplantiSaati, toplantiSil, toplantiYaz, yeniProje } from '../js/cekirdek.js';

const karar = (id, metin, ek) => ({ id, tarih: '2026-01-01', metin, olusturma: '2026-01-01T10:00:00.000Z', ...ek });
const proje = (ek) => ({ ...yeniProje({ seriNo: '1234567', firma: 'Örnek A', model: 'KBN 1B' }), ...ek });

test('Türkçe harfler aramada ve dosya adında sadeleşir', () => {
  assert.equal(sade('IĞDIR Şişe ÇÖZÜM İ'), 'igdir sise cozum i');
  assert.match(projeKimligi('1234567', 'Örnek A.Ş.', 'KBN 1B'), /^1234567-ornek-a-s-kbn-1b-[a-z0-9]{4}$/);
  assert.match(projeKimligi('/', '..', '\\'), /^[a-z0-9]{4}$/);
});

test('yalnız değişen alan damgalanır, damga hep ileri gider', () => {
  const k = karar('x', 'eski', { termin: null });
  alanYaz(k, { metin: 'eski', termin: undefined, sorumlu: null });
  assert.equal(k.an, undefined);
  alanYaz(k, { metin: 'yeni', termin: '2026-02-01' });
  assert.deepEqual(Object.keys(k.an), ['metin', 'termin']);
  k.an.metin = '2099-01-01T00:00:00.000Z'; // saati ileri bir cihaz yazmış
  alanYaz(k, { metin: 'sonraki' });
  assert.equal(k.an.metin, '2099-01-01T00:00:00.001Z');
});

test('birleştirme: kayıt düşmez, her alanın yenisi kalır, iki yönde aynı sonuç', () => {
  const p = proje({ kararlar: [karar('x', 'ilk')] });
  const a = structuredClone(p);
  const b = structuredClone(p);
  alanYaz(a, { firma: 'ornek-b' });
  alanYaz(a.kararlar[0], { metin: 'düzeltildi' });
  a.kararlar.push(karar('a', 'A'));
  alanYaz(b.kararlar[0], { yapildi: '2026-01-05' });
  b.kararlar.push(karar('b', 'B'));
  const s = birlestir(a, b);
  assert.equal(metneCevir(s), metneCevir(birlestir(b, a)));
  assert.equal(s.firma, 'ornek-b');
  assert.deepEqual(kararlar(s).map((k) => [k.metin, k.yapildi]), [['düzeltildi', '2026-01-05'], ['B', undefined], ['A', undefined]]);
});

test('takvim sayfası pazartesiden başlar, altı haftadır', () => {
  const aralik = aySayfasi('2026-12');
  assert.deepEqual([aralik.length, aralik[0], aralik[41]], [42, '2026-11-30', '2027-01-10']);
  assert.equal(aySayfasi('2027-02')[0], '2027-02-01'); // ayın biri pazartesi
  assert.equal(aySayfasi('2026-11')[0], '2026-10-26'); // ayın biri pazar
});

test('toplantı silinir: yalnız o günün kayıtları, fotoğrafları, katılanları ve saati; geri alınır', () => {
  const p = proje({ kararlar: [karar('a', 'A'), karar('b', 'B'), karar('c', 'C', { tarih: '2026-01-08' })],
    fotograflar: [{ id: 'f1', olusturma: '1', kararId: 'a' }, { id: 'f2', olusturma: '2', kararId: null }, { id: 'f3', olusturma: '3', kararId: 'c' }] });
  toplantiYaz(p, '2026-01-01', { katilanlar: 'Ali, Veli', saat: '14:30' });
  alanYaz(p.kararlar[1], { silindi: true }); // önceden silinmiş kayıt geri almada dönmemeli
  const eski = structuredClone(p);
  const geri = toplantiSil(p, '2026-01-01');
  const gorunen = () => [toplantiGunleri(p), kararlar(p).map((k) => k.id), p.fotograflar.filter((f) => !f.silindi).map((f) => f.id), toplantiSaati(p, '2026-01-01'), katilanlar(p, '2026-01-01').length];
  assert.deepEqual(gorunen(), [['2026-01-08'], ['c'], ['f2', 'f3'], '', 0]);
  assert.equal(toplantiGunleri(birlestir(eski, p)).length, 1); // başka cihazın eski kopyası geri getirmez
  geri(p);
  assert.deepEqual(gorunen(), [['2026-01-08', '2026-01-01'], ['c', 'a'], ['f1', 'f2', 'f3'], '14:30', 2]);
});

test('geri sayım termin gününün sonuna kadardır', () => {
  const an = (s) => new Date(s).getTime(); // yerel saat
  const k = (s, t = '2026-12-29') => kalanSure(t, an(s));
  assert.deepEqual(k('2026-12-22T12:56'), { gecti: false, yakin: false, yazi: '7 gün 11 saat 4 dakika kaldı' });
  assert.deepEqual(k('2026-12-28T00:00'), { gecti: false, yakin: false, yazi: '2 gün 0 saat 0 dakika kaldı' });
  assert.deepEqual(k('2026-12-29T22:30'), { gecti: false, yakin: true, yazi: '1 saat 30 dakika kaldı' });
  assert.equal(k('2026-12-29T23:59:40').yazi, '1 dakika kaldı');
  assert.deepEqual(k('2026-12-30T00:00'), { gecti: true, yakin: false, yazi: '1 dakika gecikti' });
  assert.equal(k('2027-01-02T01:05').yazi, '3 gün 1 saat 5 dakika gecikti');
  assert.equal(gecikti({ termin: '2026-12-29' }, '2026-12-29'), false);
  assert.deepEqual([kalanSure('yarın'), kalanSure('2026-99-99'), kalanSure(null)], [null, null, null]);
});

test('yalnız saati seçilen gün de toplantıdır', () => {
  const p = proje();
  toplantiYaz(p, '2026-03-01', { saat: '09:00' });
  assert.deepEqual(toplantiGunleri(p), ['2026-03-01']);
  toplantiYaz(p, '2026-03-01', { saat: null });
  assert.deepEqual(toplantiGunleri(p), []);
});

test('silinen karar eski kopyadan geri gelmez, geri alınırsa gelir', () => {
  const p = proje({ kararlar: [karar('x', 'm')] });
  const silinmis = structuredClone(p);
  alanYaz(silinmis.kararlar[0], { silindi: true });
  for (const s of [birlestir(p, silinmis), birlestir(silinmis, p)]) assert.equal(kararlar(s).length, 0);
  const geri = structuredClone(silinmis);
  alanYaz(geri.kararlar[0], { silindi: false });
  assert.equal(kararlar(birlestir(silinmis, geri)).length, 1);
});

test('dolu kayıt listesinin yerine başka değer geçmez, boş liste damgasına göre değişir', () => {
  const an = { l: '2026-01-02T00:00:00.000Z' };
  const liste = { l: [{ id: 'x' }] };
  for (const kotu of [5, null, ['a'], {}]) for (const s of [birlestir({ l: kotu, an }, liste), birlestir(liste, { l: kotu, an })]) assert.deepEqual(s, liste);
  assert.deepEqual(birlestir({ l: ['a'], an }, { l: [] }), { l: ['a'], an });
});

test('bozuk yazılmış tek bir kayıt ekranları durdurmaz', () => {
  const p = proje({
    olusturma: 5,
    kararlar: [karar('1', 'sağlam', { termin: 7 }), karar('2', 'terminli', { termin: '2026-02-01', sorumlu: { a: 1 } }), { id: '3' }, karar('4', 'x', { tarih: 9 }), karar('5', null), { id: '6', metin: 'x', tarih: '2026-01-01', olusturma: {} }],
    fotograflar: [{ id: 'a', olusturma: '1' }, { id: 'b' }, { id: 'c', olusturma: 4 }]
  });
  assert.deepEqual(kararlar(p).map((k) => k.id), ['1', '2']);
  assert.deepEqual(acikIsler([p])[0].kararlar.map((k) => k.id), ['2', '1']);
  assert.equal(kapakFotosu(p).id, 'a');
  assert.equal(sonHareket(p), '2026-01-01T10:00:00.000Z');
  assert.equal(ara(p, 'saglam').karar.id, '1');
});

test('arama: proje bilgisi, karar metni ve sorumlu birlikte', () => {
  const p = proje({ kararlar: [karar('x', 'Kapı sensörü değişecek', { sorumlu: 'Ayşe' })] });
  assert.deepEqual(ara(p, 'ornek kbn'), { karar: null });
  assert.equal(ara(p, '1234567 sensoru').karar.id, 'x');
  assert.equal(ara(p, 'ayse kapi').karar.id, 'x');
  assert.equal(ara(p, 'pompa'), null);
});

test('açık işler: yapılan, silinen ve tamamlanan proje çıkar; termini yakın olan üstte', () => {
  const a = proje({ id: 'a', kararlar: [karar('1', 'terminsiz', { sorumlu: 'Ali, Veli' }), karar('2', 'geç', { termin: '2026-03-01', sorumlu: 'Veli' }), karar('3', 'yapıldı', { yapildi: 'x' }), karar('4', 'silindi', { silindi: true })] });
  const b = proje({ id: 'b', kararlar: [karar('5', 'yakın', { termin: '2026-02-01', sorumlu: 'ayşe' })] });
  const c = proje({ id: 'c', bitti: 'x', kararlar: [karar('6', 'bitmiş projede')] });
  const ozet = (l) => l.map((g) => [g.proje.id, g.kararlar.map((k) => k.metin)]);
  assert.deepEqual(ozet(acikIsler([a, b, c])), [['b', ['yakın']], ['a', ['geç', 'terminsiz']]]);
  assert.deepEqual(ozet(acikIsler([a, b, c], 'veli')), [['a', ['geç', 'terminsiz']]]);
  assert.deepEqual(ozet(acikIsler([a, b, c], 'Ali')), [['a', ['terminsiz']]]);
  assert.deepEqual(sorumlular({ sorumlu: ' Ali ,, Veli ' }), ['Ali', 'Veli']);
  assert.deepEqual([gecikti(a.kararlar[1], '2026-03-01'), gecikti(a.kararlar[1], '2026-03-02'), gecikti({ termin: '2026-01-01', yapildi: 'x' }, '2026-03-02'), gecikti({}, '2026-03-02')], [false, true, false, false]);
});

test('kapak: seçilen, yoksa ilk fotoğraf; silinen kapak olmaz', () => {
  const f = (id, olusturma, ek) => ({ id, olusturma, ...ek });
  const p = proje({ fotograflar: [f('a', '1'), f('b', '2')] });
  assert.equal(kapakFotosu(p).id, 'a');
  assert.equal(kapakFotosu({ ...p, kapak: 'b' }).id, 'b');
  assert.equal(kapakFotosu({ ...p, kapak: 'b', fotograflar: [f('a', '1'), f('b', '2', { silindi: true })] }).id, 'a');
  assert.equal(kapakFotosu(proje()), null);
});

test('son hareket: en yeni damga ya da kayıt; ilk sürümün kayıtları da okunur', () => {
  const p = { id: 'eski', olusturma: '2026-01-01', guncelleme: '2026-01-02', kararlar: [{ id: 'x', tarih: '2026-01-01', metin: 'm', olusturma: '2026-01-03', guncelleme: '2026-01-03' }], fotograflar: [] };
  assert.equal(sonHareket(p), '2026-01-03');
  alanYaz(p.kararlar[0], { metin: 'n' });
  assert.equal(sonHareket(p), p.kararlar[0].an.metin);
});

test('not ve karar açık iş sayılmaz, gecikmez; türü yazılmamış eski kayıt iştir', () => {
  const p = proje({ kararlar: [karar('1', 'not', { tur: 'not', termin: '2025-01-01' }), karar('2', 'karar', { tur: 'karar' }), karar('3', 'iş', { tur: 'is' }), karar('4', 'eski')] });
  assert.deepEqual(acikIsler([p])[0].kararlar.map((k) => k.id), ['3', '4']);
  assert.equal(gecikti(p.kararlar[0], '2026-01-01'), false);
});

test('toplantı: iki cihaz aynı günü ayrı açarsa tek kayıtta birleşir', () => {
  const p = proje({ kararlar: [karar('x', 'm')] });
  const a = structuredClone(p);
  const b = structuredClone(p);
  toplantiYaz(a, '2026-01-01', { katilanlar: 'Ali' });
  toplantiYaz(a, '2026-01-09', { katilanlar: 'Ali' });
  toplantiYaz(b, '2026-01-01', { katilanlar: 'Ali, Veli' });
  b.toplantilar[0].an.katilanlar = '2098-01-01T00:00:00.000Z';
  const s = birlestir(a, b);
  assert.deepEqual(katilanlar(s, '2026-01-01'), ['Ali', 'Veli']);
  assert.deepEqual(toplantiGunleri(s), ['2026-01-09', '2026-01-01']);
  toplantiYaz(s, '2026-01-09', { katilanlar: null });
  assert.deepEqual(toplantiGunleri(s), ['2026-01-01'], 'kaydı ve katılanı kalmayan gün görünmez');
  assert.deepEqual(katilanlar(p, '2026-01-01'), []);
});

test('kişi listesi: birden çok adres, adıyla ya da adsız', () => {
  assert.deepEqual(kisiListesi('Ali Yılmaz ali@example.com\nayse.kaya@example.com; "Veli Can" <VELI@example.com>, \n bozuk'), [
    { ad: 'Ali Yılmaz', eposta: 'ali@example.com' }, { ad: 'Ayse Kaya', eposta: 'ayse.kaya@example.com' },
    { ad: 'Veli Can', eposta: 'veli@example.com' }, { ad: 'bozuk', eposta: '' }]);
  assert.deepEqual(kisiListesi(''), []);
});

test('iş grupları: dün gecikmiş, 7. gün bu hafta, 8. gün ve terminsiz sonra', () => {
  const p = proje({ kararlar: [['a', '2026-12-29'], ['b', '2027-01-06'], ['c', '2026-12-30'], ['d', null], ['e', '2027-01-07']].map(([id, termin]) => karar(id, id, { termin, sorumlu: id === 'a' ? 'Ali' : 'Veli' })) });
  const g = isGruplari([p], '2026-12-30');
  assert.deepEqual([g.geciken, g.yakin, g.sonra].map((l) => l.map((x) => x.kayit.id)), [['a'], ['c', 'b'], ['e', 'd']]);
  assert.equal(isGruplari([p], '2026-12-30', 'ali').sonra.length, 0);
});

test('aynı modelin öteki projelerdeki kararları, yenisi üstte', () => {
  const p = (id, model, ...l) => ({ id, model, fotograflar: [], kararlar: l.map(([tur, metin, gun]) => ({ id: metin, tur, metin, tarih: gun, olusturma: `${gun}T08:00:00.000Z` })) });
  const bu = p('a', 'KBN 1B', ['karar', 'kendi', '2026-01-05']);
  const hepsi = [bu, p('b', 'kbn-1b', ['karar', 'eski', '2026-01-01'], ['not', 'not', '2026-01-02']), p('c', 'KBN 1B', ['karar', 'yeni', '2026-01-03']), p('d', 'KBN 2', ['karar', 'başka', '2026-01-04'])];
  assert.deepEqual(modelinKararlari(hepsi, bu).map((x) => x.kayit.metin), ['yeni', 'eski']);
});
