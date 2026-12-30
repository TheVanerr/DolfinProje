/* Kapının bildirimleri: imza ve şifre Node'un kendi kriptosuyla doğrulanır; kime, ne zaman, ne gittiği taklit Google'da denenir */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createHmac, createPublicKey, randomBytes, verify } from 'node:crypto';
import { sahteKapi } from './sahte-google.js';
import { alanYaz, cevapEkle, sade, surumEkle, yeniProje } from '../js/cekirdek.js';

const SAHIP = 'sahip@example.com';
const DK = 60000;
const hmac = (k, v) => createHmac('sha256', k).update(v).digest();

/** Tarayıcının yaptığı: abonelik açar, gelen gövdeyi çözer */
function telefon(ad, sunucu = 'https://fcm.googleapis.com/fcm/send/') {
  const e = createECDH('prime256v1');
  const acik = e.generateKeys();
  const gizli = randomBytes(16);
  const adres = `${sunucu}${ad}-0123456789`;
  return {
    adres,
    abonelik: { endpoint: adres, keys: { p256dh: acik.toString('base64url'), auth: gizli.toString('base64url') } },
    coz(b) {
      const [tuz, sunucuAnahtari, sifreli] = [b.subarray(0, 16), b.subarray(21, 86), b.subarray(86)];
      assert.deepEqual([b.readUInt32BE(16), b[20]], [4096, 65]);
      const ikm = hmac(hmac(gizli, e.computeSecret(sunucuAnahtari)), Buffer.concat([Buffer.from('WebPush: info\0'), acik, sunucuAnahtari, Buffer.from([1])]));
      const prk = hmac(tuz, ikm);
      const d = createDecipheriv('aes-128-gcm', hmac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16), hmac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12));
      d.setAuthTag(sifreli.subarray(-16));
      const acilan = Buffer.concat([d.update(sifreli.subarray(0, -16)), d.final()]);
      assert.equal(acilan.at(-1), 2);
      return JSON.parse(acilan.subarray(0, -1));
    }
  };
}

/** Kurulu kapı; saat İstanbul'da verilen güne ve saate ayarlanır (2026-12-22 salı) */
function kapi(ne = '2026-12-22T07:00') {
  const k = sahteKapi();
  k.saateGetir = (t) => k.ilerlet(Date.parse(`${t}:00+03:00`) - k.saat());
  k.saateGetir(ne);
  k.yonetici = k.kur();
  k.kisi = (ad, eposta) => {
    assert.ok(k.cagir('kisiYaz', { oturum: k.yonetici, eposta, ad, yetki: 'yazar' }).tamam);
    const t = telefon(sade(ad).split(' ')[0]);
    t.oturum = k.gir(eposta);
    const y = k.cagir('bildirimYaz', { oturum: t.oturum, ekle: t.abonelik });
    assert.ok(y.tamam, y.mesaj);
    /** Zamanlayıcı çalışınca bu telefona gelenler */
    t.gelen = () => k.itme.gelen.splice(0).filter((g) => g.url === t.adres).map((g) => t.coz(g.govde));
    return t;
  };
  k.calis = (t) => { if (t) k.saateGetir(t); k.calistir('zamanla()'); assert.ok(!k.gunluk.some((s) => s.startsWith('HATA')), k.gunluk.join('\n')); };
  k.yaz = (p, oturum = k.yonetici) => { const y = k.cagir('esitle', { oturum, bas: null, degisen: [p] }); assert.ok(y.tamam, y.mesaj); [k.p] = y.projeler; return k.p; };
  k.is = (metin, sorumlu, termin, ek) => ({ id: `is-${sade(metin).replace(/[^a-z0-9]+/g, '-')}`, tur: 'is', tarih: '2026-12-22', metin, sorumlu, termin, olusturma: new Date(k.saat()).toISOString(), ...ek });
  k.proje = (...kararlar) => k.yaz({ ...yeniProje({ seriNo: '2600101', firma: 'Örnek', model: 'M' }), kararlar });
  return k;
}
const degistir = (k, id, alanlar) => k.yaz((() => {
  const p = structuredClone(k.p);
  const r = p.kararlar.find((x) => x.id === id);
  alanYaz(r, alanlar);
  for (const a of Object.keys(alanlar)) r.an[a] = new Date(k.saat()).toISOString(); // testin saati ileri alınmıştır
  return p;
})());

test('imza doğrulanır, yazıyı yalnız o telefon açar', () => {
  const k = kapi();
  const t = k.kisi('Ali Örnek', 'ali@example.com');
  for (const ek of ['', 'ş'.repeat(5), 'x'.repeat(16), 'uzun ğüşiöç '.repeat(60)]) {
    const govde = Buffer.from(k.calistir(`sifrele_(${JSON.stringify(JSON.stringify({ b: ek }))}, ${JSON.stringify({ p: t.abonelik.keys.p256dh, a: t.abonelik.keys.auth })})`).map((x) => x & 255));
    assert.deepEqual(t.coz(govde), { b: ek });
  }
  assert.ok(k.cagir('bildirimDene', { oturum: t.oturum, adres: t.adres }).tamam);
  const [g] = k.itme.gelen;
  const [, jeton, anahtar] = /^vapid t=([\w.-]+), k=([\w-]+)$/.exec(g.basliklar.Authorization);
  assert.equal(anahtar, k.cagir('bildirimDurumu', { oturum: t.oturum }).anahtar);
  const [bas, ic, imza] = jeton.split('.');
  const acik = Buffer.from(anahtar, 'base64url');
  const jwk = { kty: 'EC', crv: 'P-256', x: acik.subarray(1, 33).toString('base64url'), y: acik.subarray(33).toString('base64url') };
  assert.ok(verify('sha256', Buffer.from(`${bas}.${ic}`), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(imza, 'base64url')));
  const v = JSON.parse(Buffer.from(ic, 'base64url'));
  assert.equal(v.aud, 'https://fcm.googleapis.com');
  assert.ok(v.exp * 1000 > k.saat() && v.exp * 1000 < k.saat() + 864e5);
  assert.ok(!JSON.stringify(v).includes('@'), 'kişinin adresi bildirim sunucusuna gitmez');
});

test('sabah özeti: mesai başlamadan gelmez, günde bir kez gelir, herkese yalnız kendi işi', () => {
  const k = kapi('2026-12-21T20:00');
  const ali = k.kisi('Ali Örnek', 'ali@example.com');
  const ayse = k.kisi('Ayşe Kaya', 'ayse@example.com');
  k.proje(k.is('Sac çizilecek', 'Ali Örnek', '2026-12-22'), k.is('Motor alınacak', 'ALİ ÖRNEK, Ayşe Kaya', '2026-12-23'), k.is('Uzak iş', 'Ali Örnek', '2027-01-20'), k.is('Gecikti', 'Ali Örnek', '2026-12-21'), k.is('Eski', 'Ali Örnek', '2026-12-18'), k.is('Bitmiş', 'Ali Örnek', '2026-12-22', { yapildi: '2026-12-21T10:00:00.000Z' }));
  k.ozellikler.set('SIRA', '[]');
  for (const t of ['2026-12-21T21:00', '2026-12-22T00:10', '2026-12-22T07:59']) { k.calis(t); assert.equal(k.itme.gelen.length, 0, t); }
  k.calis('2026-12-22T08:04');
  const gelen = k.itme.gelen.slice();
  assert.deepEqual(ali.gelen(), [{ b: 'İşleriniz: bugün 1, yarın 1, geciken 1', m: 'Bugün son gün: Sac çizilecek\nYarın son gün: Motor alınacak\nTermini geçti: Gecikti', a: '#/benim', t: 'ozet' }]);
  k.itme.gelen.push(...gelen);
  assert.deepEqual(ayse.gelen(), [{ b: 'Yarın son gün', m: 'Motor alınacak\n2600101 Örnek', a: `#/p/${k.p.id}/k/is-motor-alinacak`, t: 'ozet' }]);
  assert.equal(gelen[0].basliklar.TTL, String((18 * 60 - 8 * 60 - 4) * 60), 'telefon akşam açılırsa artık gelmez');
  for (const t of ['2026-12-22T08:14', '2026-12-22T12:00', '2026-12-22T17:50', '2026-12-22T18:05']) { k.calis(t); assert.equal(k.itme.gelen.length, 0, t); }
});

test('hafta sonu gelmez: pazartesi biten iş cuma, hafta sonu geciken pazartesi haber verilir', () => {
  const k = kapi('2026-12-24T19:00');
  const ali = k.kisi('Ali Örnek', 'ali@example.com');
  k.proje(k.is('Pazartesi biten', 'Ali Örnek', '2026-12-28'), k.is('Cumartesi biten', 'Ali Örnek', '2026-12-26'));
  k.ozellikler.set('SIRA', '[]');
  k.calis('2026-12-25T08:00');
  assert.equal(ali.gelen()[0].m, 'Yarın son gün: Cumartesi biten\nSon gün 28 Aralık: Pazartesi biten');
  for (const t of ['2026-12-26T10:00', '2026-12-27T10:00']) { k.calis(t); assert.equal(k.itme.gelen.length, 0, t); }
  k.calis('2026-12-28T08:00');
  assert.equal(ali.gelen()[0].m, 'Bugün son gün: Pazartesi biten\nTermini geçti: Cumartesi biten');
});

test('verilen iş: mesaide birkaç dakikada, akşam verilen ertesi sabah; kendine yazan haber almaz', () => {
  const k = kapi('2026-12-22T08:00');
  const ali = k.kisi('Ali Örnek', 'ali@example.com');
  k.calis();
  k.proje(k.is('Sac çizilecek', 'Ali Örnek', '2026-12-30'), k.is('Sahibi olmayan', null, null), { ...k.is('Not', 'Ali Örnek', null), tur: 'not' });
  k.calis('2026-12-22T10:00');
  assert.deepEqual(ali.gelen(), [{ b: 'Size bir iş verildi', m: 'Sac çizilecek\nSon gün 30 Aralık · 2600101 Örnek', a: `#/p/${k.p.id}/k/is-sac-cizilecek` }]);
  k.calis('2026-12-22T10:10');
  assert.equal(k.itme.gelen.length, 0);

  degistir(k, 'is-sac-cizilecek', { metin: 'Sac çizimi bitecek' });
  k.calis('2026-12-22T10:20');
  assert.equal(k.itme.gelen.length, 0, 'yazım düzeltmesi haber verilmez');
  degistir(k, 'is-sac-cizilecek', { termin: '2027-01-08' });
  k.calis('2026-12-22T10:30');
  assert.equal(ali.gelen()[0].b, 'İşinizin termini değişti');
  degistir(k, 'is-sac-cizilecek', { yapildi: '2026-12-22T08:00:00.000Z' });
  degistir(k, 'is-sac-cizilecek', { yapildi: null });
  k.calis('2026-12-22T10:40');
  assert.equal(k.itme.gelen.length, 0, 'yanlış tıklanıp geri alınan iş yeniden verilmiş sayılmaz');

  k.saateGetir('2026-12-22T19:30');
  k.yaz({ ...k.p, kararlar: [...k.p.kararlar, k.is('Akşam işi', 'Ali Örnek', null), k.is('İkinci', 'Ali Örnek', '2027-01-05'), k.is('Vazgeçilen', 'Ali Örnek', null)] });
  degistir(k, 'is-vazgecilen', { silindi: true });
  k.calis('2026-12-22T19:40');
  assert.equal(k.itme.gelen.length, 0);
  k.calis('2026-12-23T08:00');
  const [g] = ali.gelen();
  assert.equal(g.b, '2 yeni işiniz var');
  assert.equal(g.m.split('\n').sort().join('|'), 'Akşam işi (Termin yok)|İkinci (Son gün 5 Ocak)');

  k.saateGetir('2026-12-23T09:00');
  k.yaz({ ...k.p, kararlar: [...k.p.kararlar, k.is('Kendime', 'Ali Örnek', null)] }, ali.oturum);
  k.calis('2026-12-23T09:10');
  assert.equal(k.itme.gelen.length, 0);
});

test('ekipte seçilen hesap, girişteki addan önce gelir', () => {
  const k = kapi('2026-12-22T08:00');
  const ali = k.kisi('ali', 'ali@example.com'); // Kişiler'de ad kısa yazılmış
  k.calis();
  k.yaz({ id: 'ekip-listesi', olusturma: '2026-12-22T00:00:00.000Z', kararlar: [], fotograflar: [], uyeler: [{ id: 'u1', ad: 'Ali İhsan ÇĞÜ', hesap: 'ali@example.com', olusturma: '2026-12-22T00:00:00.000Z' }] });
  k.proje(k.is('Bir iş', 'Ali İhsan ÇĞÜ', null));
  k.calis('2026-12-22T09:00');
  assert.equal(ali.gelen()[0].b, 'Size bir iş verildi');
  for (const ad of ['Ali İhsan ÇĞÜ', 'IŞIK ığdır', 'Pınar ŞÖÂÎÛ é']) assert.equal(k.calistir(`sade_(${JSON.stringify(ad)})`), sade(ad));
});

test('tercih, mesai ayarı, kapatma, çıkarılan kişi, ölü cihaz', () => {
  const k = kapi('2026-12-22T08:00');
  const ali = k.kisi('Ali Örnek', 'ali@example.com');
  assert.deepEqual(k.tetikler, ['zamanla']);
  k.kisi('Ayşe Kaya', 'ayse@example.com');
  assert.deepEqual(k.tetikler, ['zamanla'], 'zamanlayıcı bir tane');
  const durum = (o = k.yonetici) => k.cagir('bildirimDurumu', { oturum: o });
  assert.deepEqual(durum().cihazlar, { 'ali@example.com': 1, 'ayse@example.com': 1 });
  assert.equal(durum(ali.oturum).cihazlar, undefined);

  assert.equal(k.cagir('mesaiYaz', { oturum: ali.oturum, bas: 9, son: 17, gunler: [1] }).kod, 'YETKI');
  for (const m of [{ bas: 18, son: 8, gunler: [1] }, { bas: 8, son: 18, gunler: [] }, { bas: 8, son: 25, gunler: [1] }]) assert.equal(k.cagir('mesaiYaz', { oturum: k.yonetici, ...m }).kod, 'GECERSIZ');
  assert.deepEqual(k.cagir('mesaiYaz', { oturum: k.yonetici, bas: 9, son: 13, gunler: [6, 2, 2] }).mesai, { bas: 9, son: 13, gunler: [2, 6] });
  k.proje(k.is('Sac', 'Ali Örnek', '2026-12-22'));
  k.calis('2026-12-22T08:30');
  assert.equal(k.itme.gelen.length, 0);
  k.cagir('bildirimYaz', { oturum: ali.oturum, tercih: { yeni: false } });
  k.calis('2026-12-22T09:00');
  assert.deepEqual(ali.gelen().map((g) => g.t), ['ozet'], 'yalnız istenen tür');

  // Aynı cihaza başkası girerse eskisinin bildirimi gelmez
  k.cagir('bildirimYaz', { oturum: k.yonetici, ekle: ali.abonelik });
  assert.deepEqual(durum().cihazlar, { 'ali@example.com': 0, 'ayse@example.com': 1, [SAHIP]: 1 });
  k.itme.yanit = () => 410;
  assert.equal(k.cagir('bildirimDene', { oturum: k.yonetici, adres: ali.adres }).kod, 'GECICI');
  assert.equal(durum().cihazlar[SAHIP], 0);
  k.cagir('kisiSil', { oturum: k.yonetici, eposta: 'ayse@example.com' });
  assert.equal('ayse@example.com' in durum().cihazlar, false);

  for (const ekle of [{ ...ali.abonelik, endpoint: 'https://kotu.example.com/0123456789' }, { ...ali.abonelik, endpoint: 'http://fcm.googleapis.com/0123456789' }, { endpoint: ali.adres, keys: { ...ali.abonelik.keys, p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url') } }, { endpoint: ali.adres }]) {
    assert.equal(k.cagir('bildirimYaz', { oturum: k.yonetici, ekle }).kod, 'GECERSIZ');
  }
});

test('GitHub yanıt vermezse özet kaybolmaz; günlük üst sınır aşılmaz; zamanlayıcı izni yoksa söylenir', () => {
  const k = kapi('2026-12-22T07:30');
  const ali = k.kisi('Ali Örnek', 'ali@example.com');
  k.proje(k.is('Sac', 'Ali Örnek', '2026-12-22'));
  k.ilerlet(6 * DK);
  k.github.kopuk = true;
  k.saateGetir('2026-12-22T08:00');
  k.calistir('zamanla()');
  assert.equal(k.itme.gelen.length, 0);
  k.github.kopuk = false;
  k.gunluk.length = 0;
  k.calis('2026-12-22T08:10');
  assert.equal(ali.gelen().length, 2);

  k.ozellikler.set('GIDEN', '2026-12-22|400');
  assert.equal(k.cagir('bildirimDene', { oturum: ali.oturum, adres: ali.adres }).kod, 'GECICI');
  assert.equal(k.itme.gelen.length, 0);

  const y = sahteKapi();
  y.eksikIzin = 'script.scriptapp';
  assert.match(y.doGet(), /izinleri eksik/);
  assert.ok(y.kur(), 'bildirim izni olmadan da giriş çalışır');
});

test('onay: istenen kişiye, sonucu gönderene haber gider; tek tek onaylar haber verilmez', () => {
  const k = kapi('2026-12-22T09:00');
  const [ali, ayse, murat] = [['Ali Örnek', 'ali@example.com'], ['Ayşe Örnek', 'ayse@example.com'], ['Murat Örnek', 'murat@example.com']].map((x) => k.kisi(...x));
  const an = () => new Date(k.saat()).toISOString();
  k.yaz({ id: 'ekip-listesi', olusturma: an(), kararlar: [], fotograflar: [], uyeler: [['u1', 'ali'], ['u2', 'ayse'], ['u3', 'murat']].map(([id, ad]) => ({ id, ad, hesap: `${ad}@example.com`, olusturma: an() })) });
  k.proje();
  let no = 0;
  const surum = (oturum, onaylayanlar, tur = 'kimlik') => { const p = structuredClone(k.p); surumEkle(p, tur, `s${no += 1}`, { onaylayanlar }); const s = p.onaylar.find((o) => o.id === tur).surumler.at(-1); s.olusturma = an(); k.yaz(p, oturum); };
  const cevap = (oturum, uye, sonuc, tur = 'kimlik') => { const p = structuredClone(k.p); const s = p.onaylar.find((o) => o.id === tur).surumler.at(-1); cevapEkle(p, s, { uye, sonuc }); Object.assign(s.cevaplar.at(-1), { id: `c${no += 1}`, olusturma: an() }); k.yaz(p, oturum); };
  const calis = () => { k.ilerlet(10 * DK); k.itme.gelen.length = 0; k.calis(); const g = [...k.itme.gelen]; const al = (t) => g.filter((x) => x.url === t.adres).map((x) => t.coz(x.govde)); return { ali: al(ali), ayse: al(ayse), murat: al(murat) }; };
  calis(); // sabah özeti

  surum(murat.oturum, 'u1, u2, u3');
  let g = calis();
  assert.deepEqual([g.ali.length, g.ayse.length, g.murat.length], [1, 1, 0]);
  assert.deepEqual(g.ali[0], { b: 'Onayınız bekleniyor', m: 'Makine kimlik etiketi\n2600101 Örnek', a: `#/p/${k.p.id}/o/kimlik` });
  cevap(ali.oturum, 'u1', 'onay');
  assert.deepEqual(calis(), { ali: [], ayse: [], murat: [] });
  cevap(ayse.oturum, 'u2', 'duzeltme');
  g = calis();
  assert.deepEqual([g.ali.length, g.ayse.length, g.murat.map((x) => x.b)], [0, 0, ['Düzeltme istendi']]);
  // Düzeltilen sürüm; bildirim gitmeden onaylayana sorulmaz
  surum(murat.oturum, 'u1, u2');
  cevap(ali.oturum, 'u1', 'onay');
  surum(murat.oturum, 'u2', 'panel');
  g = calis();
  assert.equal(g.ali.length, 0);
  assert.deepEqual([g.ayse[0].b, g.ayse[0].a, g.ayse[0].m.split('\n').length], ['Onaylar: 2 yeni haber', '#/onay', 2]);
  // Başkasının adına verilen cevap sonucu değiştirmez
  cevap(ali.oturum, 'u2', 'onay');
  assert.deepEqual(calis().murat, []);
  cevap(ayse.oturum, 'u2', 'onay');
  assert.deepEqual(calis().murat.map((x) => x.b), ['Üretime hazır']);
});
