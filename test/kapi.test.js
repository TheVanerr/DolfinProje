/* Kapının kendisi (kapi/Kod.gs), taklit Google üzerinde */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gitSha, sahteGithub, sahteKapi } from './sahte-google.js';
import { alanYaz, birlestir, metneCevir, yeniProje } from '../js/cekirdek.js';
import { gitKimligi } from '../js/kapi.js';

const GUN = 864e5;
const SAHIP = 'sahip@example.com';
const kisiEkle = (k, yonetici, eposta, yetki = 'yazar', ad = 'Ali Örnek') => {
  const y = k.cagir('kisiYaz', { oturum: yonetici, eposta, ad, yetki });
  assert.ok(y.tamam, y.mesaj);
  return k.gir(eposta);
};
const ornek = (ek) => ({ ...yeniProje({ seriNo: '1234567', firma: 'ornek-a', model: 'KBN 1B' }), ...ek });
const karar = (id, metin, ek) => ({ id, tarih: '2026-01-01', metin, olusturma: '2026-01-01T10:00:00.000Z', ...ek });
const esitle = (k, oturum, ek) => k.cagir('esitle', { oturum, bas: null, ...ek });
const olmadi = (y, kod) => { assert.equal(y.tamam, false); assert.equal(y.kod, kod, y.mesaj); };

test('Kod.gs Apps Script\'in tanımayabileceği yeni yazımları kullanmaz', () => {
  const kod = readFileSync(new URL('../kapi/Kod.gs', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(kod, /\?\.[a-zA-Z[(]|\?\?|\.at\(|replaceAll|Object\.hasOwn\(|structuredClone|TextEncoder|\bfetch\(.*then/);
});

/* ── Giriş ── */

test('ilk açılışta kuran kişi yöneticidir ve koduyla girer', () => {
  const k = sahteKapi({ sahip: 'Sahip@Example.com' });
  assert.match(k.doGet(), /çalışıyor.*GitHub anahtarı henüz girilmedi/);
  assert.equal(k.cagir('kodIste', { eposta: ' sahip@example.com ' }).tamam, true);
  assert.equal(k.postalar[0].to, SAHIP);
  assert.match(k.postalar[0].subject, /^\d{6} Dolfin Proje giriş kodunuz$/);
  const y = k.cagir('kodGir', { eposta: SAHIP, kod: `${k.sonKod().slice(0, 3)} ${k.sonKod().slice(3)}` });
  assert.deepEqual(y.ben, { e: SAHIP, a: 'sahip', y: 'yonetici' });
  assert.ok(y.oturum);
  olmadi(k.cagir('kodGir', { eposta: SAHIP, kod: k.sonKod() }), 'KOD'); // kod tek kullanımlık
});

test('listede olmayan adrese kod gitmez', () => {
  const k = sahteKapi();
  olmadi(k.cagir('kodIste', { eposta: 'baskasi@example.com' }), 'TANIMSIZ');
  olmadi(k.cagir('kodIste', { eposta: '' }), 'TANIMSIZ');
  olmadi(k.cagir('kodIste', { eposta: { a: 1 } }), 'TANIMSIZ');
  assert.equal(k.postalar.length, 0);
});

test('Gmail noktası ve +eki aynı kutudur, posta tanımlı adrese gider', () => {
  const k = sahteKapi();
  const y = k.kur();
  k.cagir('kisiYaz', { oturum: y, eposta: 'ornek.kisi.deneme@gmail.com', ad: 'Ali', yetki: 'yazar' });
  assert.ok(k.cagir('kodIste', { eposta: 'OrnekKisiDeneme+is@gmail.com' }).tamam);
  assert.equal(k.postalar.at(-1).to, 'ornek.kisi.deneme@gmail.com');
  olmadi(k.cagir('kodIste', { eposta: 'ornekkisideneme@example.com' }), 'TANIMSIZ');
});

test('kod denenerek bulunamaz: 10 yanlıştan sonra doğru kod da geçmez, 6 saat sonra açılır', () => {
  const k = sahteKapi();
  k.cagir('kodIste', { eposta: SAHIP });
  const kod = k.sonKod();
  const yanlis = kod === '000000' ? '111111' : '000000';
  for (let i = 0; i < 10; i++) olmadi(k.cagir('kodGir', { eposta: SAHIP, kod: yanlis }), 'KOD');
  olmadi(k.cagir('kodGir', { eposta: SAHIP, kod }), 'COK');
  k.ilerlet(6 * 3600e3 + 1000);
  k.cagir('kodIste', { eposta: SAHIP });
  assert.ok(k.cagir('kodGir', { eposta: SAHIP, kod: k.sonKod() }).tamam);
});

test('kod 10 dakikada ölür; yeniden istenince aynı kod gelir; saatte 5 e-posta', () => {
  const k = sahteKapi();
  k.cagir('kodIste', { eposta: SAHIP });
  const ilk = k.sonKod();
  k.ilerlet(5 * 60e3);
  k.cagir('kodIste', { eposta: SAHIP });
  assert.equal(k.sonKod(), ilk);
  k.ilerlet(11 * 60e3);
  olmadi(k.cagir('kodGir', { eposta: SAHIP, kod: ilk }), 'KOD');
  for (let i = 0; i < 3; i++) assert.ok(k.cagir('kodIste', { eposta: SAHIP }).tamam);
  olmadi(k.cagir('kodIste', { eposta: SAHIP }), 'COK');
  assert.equal(k.postalar.length, 5);
});

test('e-posta gönderilemezse anlaşılır hata; gitmeyen e-posta sınırdan sayılmaz', () => {
  const k = sahteKapi();
  k.postaBozuk = true;
  for (let i = 0; i < 8; i++) olmadi(k.cagir('kodIste', { eposta: SAHIP }), 'GECICI');
  k.postaBozuk = false;
  assert.ok(k.gir(SAHIP));
});

test('adresi bilen biri girişi kilitlerse: kişiyi yönetici açar, kapıyı kuran günlükteki kodla girer', () => {
  const k = sahteKapi();
  const y = k.kur();
  const ALI = 'ali@example.com';
  kisiEkle(k, y, ALI);
  for (const eposta of [ALI, SAHIP]) {
    for (let i = 0; i < 5; i++) k.cagir('kodIste', { eposta });
    const kod = k.sonKod();
    for (let i = 0; i < 10; i++) k.cagir('kodGir', { eposta, kod: 'x' });
    olmadi(k.cagir('kodIste', { eposta }), 'COK');
    olmadi(k.cagir('kodGir', { eposta, kod }), 'COK');
  }
  assert.ok(k.cagir('kisiYaz', { oturum: y, eposta: ALI, ad: 'Ali', yetki: 'yazar' }).tamam);
  assert.ok(k.gir(ALI));
  k.postaBozuk = true;
  k.calistir('denetle()');
  const [, kod] = /Giriş kodunuz \(sahip@example\.com, 10 dakika geçerli\): (\d{6})/.exec(k.gunluk.join('\n'));
  assert.ok(k.cagir('kodGir', { eposta: SAHIP, kod }).tamam);
});

test('kurulumda verilmemiş izin adıyla söylenir, yarım kurulum kaydedilmez', () => {
  for (const izin of ['script.send_mail', 'userinfo.email']) {
    const k = sahteKapi();
    k.eksikIzin = izin;
    assert.match(k.doGet(), /Google izinleri eksik/);
    for (let i = 0; i < 6; i++) olmadi(k.cagir('kodIste', { eposta: SAHIP }), 'IZIN');
    assert.throws(() => k.calistir('denetle()'), /eksik izni soruyor/);
    k.eksikIzin = '';
    assert.ok(k.kur());
    k.eksikIzin = 'script.external_request';
    olmadi(esitle(k, k.gir(SAHIP), { degisen: [ornek()] }), 'IZIN');
  }
  const k = sahteKapi({ sahip: '' }); // Google adresi boş döndürdü
  olmadi(k.cagir('kodIste', { eposta: SAHIP }), 'IZIN');
  assert.equal(k.ozellikler.has('KISILER'), false);
  k.sahip = SAHIP;
  assert.ok(k.gir(SAHIP));
});

test('oturum taklit edilemez', () => {
  const k = sahteKapi();
  const y = k.kur();
  const [adres, an, imza] = y.split('|');
  for (const sahte of [undefined, '', 'x', `${adres}|${an}|`, `${adres}|${Number(an) + 1}|${imza}`, `baskasi@example.com|${an}|${imza}`, `${adres}|${an}|${imza}x`, { a: 1 }]) olmadi(esitle(k, sahte), 'OTURUM');
  assert.ok(esitle(k, y).tamam);
});

test('kullanılan oturum uzar, 180 gün kullanılmayan düşer', () => {
  const k = sahteKapi();
  let o = k.kur();
  assert.equal(esitle(k, o).oturum, undefined);
  k.ilerlet(170 * GUN);
  o = esitle(k, o).oturum;
  assert.ok(o);
  k.ilerlet(170 * GUN);
  assert.ok(esitle(k, o).tamam);
  k.ilerlet(11 * GUN);
  olmadi(esitle(k, o), 'OTURUM');
});

test('IMZA silinince bütün oturumlar düşer; kişiler, GitHub anahtarı ve kayıtlar durur', () => {
  const k = sahteKapi();
  const y = k.kur();
  const ali = kisiEkle(k, y, 'ali@example.com');
  const p = ornek();
  esitle(k, ali, { degisen: [p] });
  k.ozellikler.delete('IMZA');
  k.ilerlet(61e3); // elle değişen ayar bir dakika içinde geçer
  for (const o of [y, ali]) olmadi(esitle(k, o), 'OTURUM');
  assert.ok(esitle(k, k.gir('ali@example.com')).liste[p.id]);
});

/* ── Kişiler ve yetki ── */

test('yetkiler: okur yazamaz, yazar yönetemez', () => {
  const k = sahteKapi();
  const y = k.kur();
  const yazar = kisiEkle(k, y, 'yazar@example.com');
  const okur = kisiEkle(k, y, 'okur@example.com', 'okur');
  const p = ornek();
  assert.ok(esitle(k, yazar, { degisen: [p] }).tamam);
  assert.ok(esitle(k, okur).liste[p.id]);
  olmadi(esitle(k, okur, { degisen: [p] }), 'YETKI');
  olmadi(k.cagir('dosyaBasla', { oturum: okur }), 'YETKI');
  for (const islem of ['kisiler', 'kisiYaz', 'kisiSil', 'kapiDurumu', 'anahtarYaz']) olmadi(k.cagir(islem, { oturum: yazar }), 'YETKI');
  olmadi(k.cagir('kisiler'), 'OTURUM');
  k.ozellikler.set('KISILER', k.ozellikler.get('KISILER').replace('"okur"', '"kral"')); // elle yanlış yazılmış
  k.ilerlet(61e3);
  olmadi(esitle(k, okur), 'YETKI');
});

test('çıkarılan kişi hemen dışarıda; yeniden eklense de eski cihazı boşaltılır, adı eski kararlarda kalır', () => {
  const k = sahteKapi();
  const y = k.kur();
  const ali = kisiEkle(k, y, 'ali@example.com');
  assert.ok(k.cagir('kisiSil', { oturum: y, eposta: 'ali@example.com' }).tamam);
  olmadi(esitle(k, ali), 'KALDIRILDI');
  olmadi(k.cagir('kodIste', { eposta: 'ali@example.com' }), 'TANIMSIZ');
  assert.equal(esitle(k, y, { ilk: true }).kisiler.find((x) => x.e === 'ali@example.com').a, 'Ali Örnek');
  k.ilerlet(1000);
  const yeni = kisiEkle(k, y, 'ali@example.com');
  olmadi(esitle(k, ali), 'KALDIRILDI');
  assert.ok(esitle(k, yeni).tamam);
});

test('kapıyı kuran çıkarılamaz, yetkisi düşürülemez; yanlış kişi bilgisi alınmaz', () => {
  const k = sahteKapi();
  const y = k.kur();
  olmadi(k.cagir('kisiSil', { oturum: y, eposta: SAHIP }), 'GECERSIZ');
  olmadi(k.cagir('kisiYaz', { oturum: y, eposta: SAHIP, ad: 'S', yetki: 'okur' }), 'GECERSIZ');
  assert.ok(k.cagir('kisiYaz', { oturum: y, eposta: SAHIP, ad: 'Yeni Ad', yetki: 'yonetici' }).tamam);
  for (const ek of [{ eposta: 'x' }, { ad: ' ' }, { yetki: 'kral' }, { yetki: 'constructor' }]) olmadi(k.cagir('kisiYaz', { oturum: y, eposta: 'a@example.com', ad: 'A', yetki: 'okur', ...ek }), 'GECERSIZ');
});

test('tanınmayan istek ve beklenmeyen hata da JSON yanıt verir', () => {
  const k = sahteKapi();
  for (const islem of ['yok', '__proto__', 'constructor', undefined]) olmadi(k.cagir(islem), 'GECERSIZ');
  assert.equal(JSON.parse(k.doPost('bozuk')).kod, 'HATA');
  k.mesgul = true;
  olmadi(k.cagir('kodIste', { eposta: SAHIP }), 'GECICI');
});

/* ── GitHub anahtarı ── */

test('GitHub anahtarı denenmeden saklanmaz', () => {
  const k = sahteKapi();
  const y = k.gir(SAHIP);
  const yaz = (anahtar) => k.cagir('anahtarYaz', { oturum: y, anahtar });
  olmadi(esitle(k, y), 'GITHUB');
  olmadi(yaz('kalitex'), 'GECERSIZ');
  olmadi(yaz('github_pat_baskabaskabaskabaska'), 'GITHUB');
  k.github.gizli = false;
  olmadi(yaz(k.github.anahtar), 'GECERSIZ');
  k.github.gizli = true;
  k.github.yazma = false;
  olmadi(yaz(k.github.anahtar), 'GITHUB');
  k.github.yazma = true;
  assert.equal(yaz(k.github.anahtar).githubBitis, '2027-12-01 09:00:00 UTC');
  assert.ok(esitle(k, y).tamam);
  const d = k.cagir('kapiDurumu', { oturum: y });
  assert.deepEqual([d.github, d.driveDolu, d.driveToplam], [true, 6442450944, 16106127360]);
  assert.ok(!JSON.stringify([d, esitle(k, y, { ilk: true })]).includes(k.github.anahtar), 'anahtar dışarı sızmamalı');
  assert.ok(sahteKapi({ github: sahteGithub({ anahtar: `github_pat_${'aB3_'.repeat(150)}.-` }) }).kur(), 'GitHub anahtar biçimini uzatırsa da alınmalı');
});

/* ── Eşitleme ── */

test('yeni proje giren kişinin adıyla commit edilir; değişmeyen kayıt commit açmaz', () => {
  const k = sahteKapi();
  const ali = kisiEkle(k, k.kur(), 'ali@example.com');
  const p = ornek({ kararlar: [karar('k1', 'pano sağa')] });
  const y = esitle(k, ali, { degisen: [p] });
  const [son] = k.github.commitler();
  assert.equal(son.message, '1234567 KBN 1B: yeni proje');
  assert.deepEqual(son.author, { name: 'Ali Örnek', email: 'ali@example.com' });
  assert.equal(y.projeler[0].yazan, 'ali@example.com');
  assert.equal(y.projeler[0].kararlar[0].yazan, 'ali@example.com');
  assert.equal(y.bas, k.github.bas);
  const n = k.github.commitler().length;
  const y2 = esitle(k, ali, { bas: y.bas, degisen: [y.projeler[0]] });
  assert.equal(k.github.commitler().length, n);
  assert.equal(y2.liste, undefined, 'başka değişiklik yoksa liste gönderilmez');
  assert.equal(esitle(k, ali, { bas: y.bas }).bas, y.bas);
});

test('yazan taklit edilemez; düzelten ayrıca işlenir', () => {
  const k = sahteKapi();
  const yon = k.kur();
  const ali = kisiEkle(k, yon, 'ali@example.com');
  const sahte = { yazan: 'patron@example.com', degistiren: 'patron@example.com', yapan: 'patron@example.com' };
  const adlar = (x) => [x, ...x.kararlar].map((r) => { assert.equal(r.yapan, undefined); return [r.yazan, r.degistiren]; });
  const gonder = (p) => esitle(k, ali, { degisen: [{ ...p, ...sahte, kararlar: p.kararlar.map((r) => ({ ...r, ...sahte })) }] }).projeler[0];
  const s = gonder(ornek({ kararlar: [karar('k1', 'eski'), karar('k2', 'durur')] }));
  assert.deepEqual(adlar(s), Array(3).fill(['ali@example.com', undefined]));
  assert.deepEqual(adlar(gonder(s)), Array(3).fill(['ali@example.com', undefined]), 'değişmeyen kayıtta da');
  k.github.disaridan('projeler/elle-1.json', '{"id":"elle-1","kararlar":[]}');
  assert.deepEqual(adlar(gonder({ id: 'elle-1', kararlar: [] })), [[undefined, undefined]], 'yazanı bilinmeyen kayıtta da');
  alanYaz(s.kararlar[0], { metin: 'yeni' });
  const s2 = esitle(k, yon, { degisen: [s] }).projeler[0];
  assert.deepEqual(s2.kararlar.map((x) => [x.metin, x.yazan, x.degistiren]), [['yeni', 'ali@example.com', SAHIP], ['durur', 'ali@example.com', undefined]]);
  assert.equal(s2.degistiren, undefined, 'karar değişince proje değişmiş sayılmaz');
});

test('"yapıldı" diyenin adı taklit edilemez', () => {
  const k = sahteKapi();
  const yon = k.kur();
  const ali = kisiEkle(k, yon, 'ali@example.com');
  const yapan = (oturum, p, alanlar) => {
    alanYaz(p.kararlar[0], alanlar);
    const s = esitle(k, oturum, { degisen: [p] }).projeler[0];
    return [s, s.kararlar[0].yapan];
  };
  let [p, kim] = yapan(ali, ornek({ kararlar: [karar('k1', 'm')] }), { yapildi: 'x', yapan: SAHIP });
  assert.equal(kim, 'ali@example.com');
  [p, kim] = yapan(ali, p, { yapan: SAHIP });
  assert.equal(kim, 'ali@example.com', 'işaret değişmeden yalnız ad değişmez');
  [p, kim] = yapan(yon, p, { yapildi: null, yapan: 'x' });
  assert.equal(kim, null);
  [p, kim] = yapan(yon, p, { yapildi: 'y' });
  assert.equal(kim, SAHIP);
  [p, kim] = yapan(ali, p, { metin: 'düzeltme' });
  assert.equal(kim, SAHIP);
});

test('bozuk kayıt listesi başkasının kararını silemez, başkasının adını taşıyamaz', () => {
  const k = sahteKapi();
  const ali = kisiEkle(k, k.kur(), 'ali@example.com');
  const p = ornek({ kararlar: [karar('k1', 'asıl')], toplantilar: [{ id: 't1', gundem: 'kapının bilmediği bir liste' }] });
  esitle(k, k.gir(SAHIP), { degisen: [p] });
  const gonder = (ek) => esitle(k, ali, { degisen: [{ id: p.id, ...ek }] }).projeler[0];
  const an = { kararlar: new Date(Date.now() + 1000).toISOString(), toplantilar: new Date(Date.now() + 1000).toISOString() };
  for (const kotu of [5, null, 'x', {}, ['x'], [5], [{ id: 0 }], [{ id: '../x' }], [{ metin: 'kimliksiz' }], [[]]]) {
    const s = gonder({ an, kararlar: kotu, toplantilar: kotu });
    assert.deepEqual([s.kararlar.map((x) => x.metin), s.toplantilar[0].id], [['asıl'], 't1'], JSON.stringify(kotu));
  }
  const yeni = esitle(k, ali, { degisen: [{ id: 'yeni-1', kararlar: 5, fotograflar: 'x' }] }).projeler[0];
  assert.deepEqual([yeni.kararlar, yeni.fotograflar], [undefined, undefined], 'yeni projede de liste olmayan alınmaz: cihazlar listeye güvenir');
  const sahte = { ...karar('k2', 'sahte', { yazan: SAHIP, degistiren: SAHIP }), yorumlar: [{ id: 'y1', metin: 'iç içe', yazan: SAHIP }] };
  const s = gonder({ kararlar: [{ id: 0, silindi: true }, sahte, 5], toplantilar: [{ id: 't2', yazan: SAHIP }, { gundem: 'kimliksiz' }] });
  assert.deepEqual(s.kararlar.map((x) => [x.metin, x.yazan, x.degistiren]), [['asıl', SAHIP, undefined], ['sahte', 'ali@example.com', undefined]]);
  assert.equal(s.kararlar[1].yorumlar[0].yazan, 'ali@example.com');
  assert.deepEqual(s.toplantilar.map((x) => x.yazan), [SAHIP, 'ali@example.com']);
});

test('uydurma ya da ileri tarihli damga alanı kilitleyemez', () => {
  for (const damga of ['zzz', 9, { a: 1 }, 'Dec 17, 2025', '2099-12-17', '2099-02-30T00:00:00.000Z', '2099-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z', '+010000-01-01T00:00:00.000Z']) {
    const k = sahteKapi();
    const y = k.kur();
    const ali = kisiEkle(k, y, 'ali@example.com');
    const p = ornek({ kararlar: [karar('k1', 'asıl')] });
    esitle(k, y, { degisen: [p] });
    assert.ok(esitle(k, ali, { degisen: [{ id: p.id, kararlar: [{ id: 'k1', metin: 'bozuldu', an: { metin: damga } }] }] }).tamam);
    const s = k.github.proje(p.id);
    alanYaz(s.kararlar[0], { metin: 'düzeltildi' });
    assert.equal(esitle(k, y, { degisen: [s] }).projeler[0].kararlar[0].metin, 'düzeltildi', JSON.stringify(damga));
  }
});

test('GitHub son kaydı henüz göstermiyorsa proje yeni sanılıp ezilmez', () => {
  const k = sahteKapi();
  const y = k.kur();
  assert.deepEqual(esitle(k, y).liste, {}, 'hiç proje yokken liste boştur');
  const p = ornek({ kararlar: [karar('k1', 'duran')] });
  esitle(k, y, { degisen: [p] });
  const yeni = { ...p, kararlar: [karar('k2', 'yeni')] };
  k.ilerlet(301e3);
  k.github.geride = k.github.bas;
  olmadi(esitle(k, y, { degisen: [yeni] }), 'GECICI');
  olmadi(esitle(k, y), 'GECICI');
  olmadi(k.cagir('projeler', { oturum: y, shalar: ['0'.repeat(40)] }), 'GECICI');
  k.github.geride = '';
  assert.deepEqual(esitle(k, y, { degisen: [yeni] }).projeler[0].kararlar.map((x) => x.metin), ['duran', 'yeni']);
});

test('kapıda geçen süre cihazın saat farkı sayılmaz', () => {
  const k = sahteKapi();
  const y = k.kur();
  k.github.olay = () => { k.ilerlet(20e3); };
  assert.ok(Math.abs(esitle(k, y, { degisen: [ornek()] }).saat - k.saat()) < 1000);
});

test('aynı karara iki cihazdan ayrı ayrı dokunulursa ikisi de kalır', () => {
  const k = sahteKapi();
  const y = k.kur();
  const p = ornek({ kararlar: [karar('k1', 'ilk')] });
  const s = esitle(k, y, { degisen: [p] }).projeler[0];
  const a = structuredClone(s);
  const b = structuredClone(s);
  alanYaz(a.kararlar[0], { metin: 'düzeltildi' });
  alanYaz(b.kararlar[0], { yapildi: '2026-02-02' });
  b.kararlar.push(karar('k2', 'ikinci'));
  esitle(k, y, { degisen: [a] });
  const son = esitle(k, y, { degisen: [b] }).projeler[0];
  assert.deepEqual(son.kararlar.map((x) => [x.metin, x.yapildi]), [['düzeltildi', '2026-02-02'], ['ikinci', undefined]]);
  assert.deepEqual(k.github.proje(p.id), son);
  assert.equal(k.github.commitler()[0].message, '1234567 KBN 1B: +1 kararlar');
});

test('başkasının değişikliği: yalnız görülmeyen durum için liste gelir', () => {
  const k = sahteKapi();
  const y = k.kur();
  const p1 = ornek();
  const p2 = ornek();
  const bas1 = esitle(k, y, { degisen: [p1] }).bas;
  const bas2 = esitle(k, y, { bas: bas1, degisen: [p2] }).bas;
  assert.equal(esitle(k, y, { bas: bas2 }).liste, undefined);
  const { liste } = esitle(k, y, { bas: bas1 });
  assert.deepEqual(Object.keys(liste).sort(), [p1.id, p2.id].sort());
  // Yazarken de: arada başkası yazdıysa liste gelir
  assert.ok(esitle(k, y, { bas: bas1, degisen: [ornek()] }).liste[p2.id]);
  const { projeler } = k.cagir('projeler', { oturum: y, shalar: [liste[p2.id]] });
  assert.equal(projeler[0].id, p2.id);
  olmadi(k.cagir('projeler', { oturum: y, shalar: ['../../x'] }), 'GECERSIZ');
});

test('değişen proje öteki cihaza tek yanıtta gelir', () => {
  const k = sahteKapi();
  const y = k.kur();
  const ali = kisiEkle(k, y, 'ali@example.com');
  const p1 = ornek({ kararlar: [karar('k1', 'bir')] });
  const p2 = ornek();
  const bas1 = esitle(k, y, { degisen: [p1, p2] }).bas;
  const n = k.github.istekler.length;
  const iki = esitle(k, y, { bas: bas1, fark: true, degisen: [{ ...p1, kararlar: [karar('k2', 'iki')] }] });
  assert.deepEqual([iki.liste, iki.gelenler], [undefined, undefined], 'kendi yazdığı geri gelmez');
  assert.deepEqual(k.github.istekler.slice(n), ['post /git/trees', 'post /git/commits', 'patch /git/refs/heads/main'], 'aynı projeye yazarken GitHub\'dan okunmaz');
  esitle(k, y, { bas: iki.bas, degisen: [{ ...p1, kararlar: [karar('k3', 'üç')] }] });
  const m = k.github.istekler.length;
  const gelen = esitle(k, ali, { bas: bas1, fark: true });
  assert.deepEqual([gelen.liste, gelen.gelenler], [undefined, [k.github.proje(p1.id)]], 'iki adımın toplamı');
  assert.equal(k.github.istekler.length, m, 'bakan cihaz GitHub\'a gitmez');
  assert.equal(esitle(k, ali, { bas: gelen.bas, fark: true }).gelenler, undefined);
  // Yazarken gelen: yazdığı projenin son hâli projeler'de, ötekininki gelenler'de
  const yazan = esitle(k, ali, { bas: bas1, fark: true, degisen: [{ ...p2, firma: 'ornek-b', an: { firma: '2026-01-02T00:00:00.000Z' } }] });
  assert.deepEqual([yazan.projeler.map((p) => p.id), yazan.gelenler.map((p) => p.id)], [[p2.id], [p1.id]]);
  // Eski uygulama, ilk açılış ve akıldan düşen adım listeyi alır
  for (const istek of [{ bas: bas1 }, { fark: true }, { bas: '0'.repeat(40), fark: true }]) assert.equal(Object.keys(esitle(k, ali, istek).liste).length, 2);
  k.ilerlet(301e3);
  assert.equal(Object.keys(esitle(k, ali, { bas: bas1, fark: true }).liste).length, 2);
});

test('akılda tutulamayacak kadar büyük proje yine yazılır, öteki cihaz listeden alır', () => {
  const k = sahteKapi();
  const y = k.kur();
  const { bas } = esitle(k, y);
  const p = ornek({ kararlar: [karar('k1', 'ş'.repeat(60000))] });
  assert.ok(esitle(k, y, { bas, fark: true, degisen: [p] }).tamam);
  assert.ok(esitle(k, y, { bas, fark: true }).liste[p.id]);
  assert.equal(esitle(k, y, { degisen: [{ ...p, kararlar: [karar('k2', 'iki')] }] }).projeler[0].kararlar.length, 2);
});

test('depo elle değişmişken akıldaki commit\'in üstüne yazılmaz', () => {
  const k = sahteKapi();
  const y = k.kur();
  const p = ornek({ kararlar: [karar('k1', 'bir')] });
  const { bas } = esitle(k, y, { degisen: [p] });
  k.github.disaridan(`projeler/${p.id}.json`, JSON.stringify({ ...k.github.proje(p.id), kararlar: [karar('k1', 'bir'), karar('k9', 'elle')] }));
  esitle(k, y, { bas, fark: true, degisen: [{ ...p, kararlar: [karar('k2', 'iki')] }] });
  assert.deepEqual(k.github.proje(p.id).kararlar.map((x) => x.metin).sort(), ['bir', 'elle', 'iki']);
  assert.ok(esitle(k, y, { bas, fark: true }).liste, 'elle değişen adım bilinmez, liste gelir');
  // Ağaç o sunucuya henüz ulaşmadıysa baştan okunur
  let bir = true;
  k.github.olay = (yontem, yol) => { if (bir && yol === '/git/trees') { bir = false; return { status: 404, headers: {}, body: Buffer.from('{"message":"Not Found"}') }; } return null; };
  assert.ok(esitle(k, y, { degisen: [{ ...p, kararlar: [karar('k3', 'üç')] }] }).tamam);
  assert.equal(k.github.proje(p.id).kararlar.length, 4);
});

test('depo o sırada elle değişirse yeniden birleştirilir, değişiklik ezilmez', () => {
  const k = sahteKapi();
  const y = k.kur();
  const p = ornek();
  let bir = true;
  k.github.olay = (yontem) => { if (bir && yontem === 'patch') { bir = false; k.github.disaridan('not.txt', 'elle'); } };
  assert.ok(esitle(k, y, { degisen: [p] }).tamam);
  assert.equal(k.github.oku('not.txt').toString(), 'elle');
  assert.equal(k.github.proje(p.id).id, p.id);
  k.github.olay = (yontem) => { if (yontem === 'patch') k.github.disaridan('not.txt', String(Math.random())); };
  olmadi(esitle(k, y, { degisen: [ornek()] }), 'GECICI');
});

test('düzenli yoklama GitHub\'a gitmez, ayarları dakikada bir okur', () => {
  const k = sahteKapi();
  const y = k.kur();
  const { bas } = esitle(k, y, { degisen: [ornek()] });
  const n = k.github.istekler.length;
  const okuma = k.ozellikOkuma;
  for (let i = 0; i < 40; i++) { k.ilerlet(3e3); esitle(k, y, { bas }); }
  assert.equal(k.github.istekler.length, n);
  assert.ok(k.ozellikOkuma - okuma <= 3, `${k.ozellikOkuma - okuma} özellik okuması`);
  k.ilerlet(301e3);
  esitle(k, y, { bas });
  assert.equal(k.github.istekler.length, n + 1);
});

test('küçük resimler aynı commit\'te gider, toplu okunur', () => {
  const k = sahteKapi();
  const y = k.kur();
  const p = ornek();
  const resim = Buffer.from([0, 255, 128, 127, 1, 2]);
  const n = k.github.commitler().length;
  esitle(k, y, { degisen: [p], kucukler: [{ p: p.id, f: 'f1', v: resim.toString('base64') }] });
  assert.equal(k.github.commitler().length, n + 1);
  assert.deepEqual(k.github.oku(`kucuk/${p.id}/f1.jpg`), resim);
  assert.deepEqual(k.cagir('kucukler', { oturum: y, liste: [`${p.id}/f1`, `${p.id}/yok`] }).veriler, [resim.toString('base64'), null]);
  for (const liste of [['../x'], [`${p.id}/../../README`], 'x', Array(25).fill(`${p.id}/f1`)]) olmadi(k.cagir('kucukler', { oturum: y, liste }), 'GECERSIZ');
  for (const r of [null, { p: p.id, f: 'f2' }, { p: '../projeler', f: 'f2', v: '' }, { p: p.id, f: '../../README', v: '' }]) olmadi(esitle(k, y, { kucukler: [r] }), 'GECERSIZ');
});

test('bozuk kayıt kabul edilmez, tehlikeli alan adı düşer', () => {
  const k = sahteKapi();
  const y = k.kur();
  for (const p of [null, {}, { id: '../x' }, { id: 'ÜÜÜÜÜ' }, ornek({ firma: 'x'.repeat(3e6) })]) olmadi(esitle(k, y, { degisen: [p] }), 'GECERSIZ');
  const p = JSON.parse(`{"id":"iyi-proje","__proto__":{"a":1},"a b":1,"kararlar":[],"etiketler":["x","y"],"yeniAlan":5}`);
  const s = esitle(k, y, { degisen: [p] }).projeler[0];
  assert.deepEqual(Object.keys(s).sort(), ['etiketler', 'id', 'kararlar', 'yazan', 'yeniAlan']);
  assert.deepEqual(s.etiketler, ['x', 'y'], 'ileride eklenecek alanlar kapıyı yeniden dağıtmadan çalışmalı');
  esitle(k, y, { degisen: [ornek({ seriNo: '12\n34\u0000', model: 'M\t1' })] });
  assert.equal(k.github.commitler()[0].message, '12 34 M 1: yeni proje');
});

test('elle bozulmuş proje dosyası ötekileri durdurmaz', () => {
  const k = sahteKapi();
  const y = k.kur();
  const p = ornek();
  esitle(k, y, { degisen: [p] });
  k.github.disaridan('projeler/bozuk.json', '{bozuk');
  k.ilerlet(301e3);
  const { liste } = esitle(k, y);
  assert.deepEqual(k.cagir('projeler', { oturum: y, shalar: [liste.bozuk, liste[p.id]] }).projeler.map((x) => x && x.id), [null, p.id]);
  // Bozulan dosya, Git geçmişindeki son sağlam hâliyle onarılır: kararlar ve yazanları durur
  const ali = kisiEkle(k, y, 'ali@example.com');
  esitle(k, ali, { degisen: [{ ...p, kararlar: [karar('k0', 'duran')] }] });
  for (const bozuk of ['{bozuk', '', '[]', '5']) k.github.disaridan(`projeler/${p.id}.json`, bozuk || '{');
  const onarilan = esitle(k, y, { degisen: [{ ...p, kararlar: [karar('k1', 'cihazdaki')] }] }).projeler[0];
  assert.deepEqual(onarilan.kararlar.map((x) => [x.metin, x.yazan]), [['duran', 'ali@example.com'], ['cihazdaki', SAHIP]]);
  assert.deepEqual(k.github.proje(p.id), onarilan);
  // Geçmişte de okunabilen hâli yoksa cihazdaki kopya yazılır
  k.github.disaridan('projeler/elle-1.json', 'x');
  assert.equal(esitle(k, y, { degisen: [{ id: 'elle-1', kararlar: [karar('k1', 'cihazdaki')] }] }).projeler[0].kararlar[0].metin, 'cihazdaki');
  p.kararlar = [karar('k1', 'cihazdaki')];
  // Elle eklenmiş kimliksiz kayıt öteki kayıtları düşürmez, cihazlara da gitmez
  k.github.disaridan(`projeler/${p.id}.json`, JSON.stringify({ ...p, id: 'baska', kararlar: [{ metin: 'kimliksiz' }, karar('k2', 'elle')] }));
  k.ilerlet(301e3);
  const sha = gitSha(k.github.oku(`projeler/${p.id}.json`));
  assert.deepEqual(k.cagir('projeler', { oturum: y, shalar: [sha] }).projeler[0].kararlar.map((x) => x.metin), ['elle']);
  const s = esitle(k, y, { degisen: [p] }).projeler[0];
  assert.deepEqual([s.id, ...s.kararlar.map((x) => x.metin)], [p.id, 'elle', 'cihazdaki']);
});

test('GitHub hataları: kopuk, sınır, süresi dolmuş anahtar', () => {
  const k = sahteKapi();
  const y = k.kur();
  k.ilerlet(301e3);
  k.github.kopuk = true;
  olmadi(esitle(k, y, { degisen: [ornek()] }), 'GECICI');
  k.github.kopuk = false;
  k.github.olay = () => ({ status: 403, headers: {}, body: Buffer.from('{"message":"You have exceeded a secondary rate limit"}') });
  olmadi(esitle(k, y), 'GECICI');
  k.github.olay = null;
  k.github.anahtar = 'degisti';
  olmadi(esitle(k, y), 'GITHUB');
});

/* ── Uygulamayla aynı birleştirme ── */

test('kapı ve uygulama aynı sonucu ve aynı metni üretir', async () => {
  const k = sahteKapi();
  const kapida = k.calistir('(function (a, b) { const s = birlestir_(JSON.parse(a), JSON.parse(b)); return metneCevir_(s); })');
  const sec = (l) => l[Math.floor(Math.random() * l.length)];
  const alanlar = ['metin', 'yapildi', 'sorumlu', 'termin', 'silindi', 'x', 'constructor', 'liste', 'a b'];
  const deger = () => sec([null, '', 'a', 'Ş ığ 😀', 1, true, [], ['a'], [{ id: 'z', metin: 'iç' }], { b: 1, a: 2 }]);
  const damga = () => sec(['', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z', '2026-01-03T00:00:00.000Z']);
  const kayit = (id) => {
    const r = { id, an: {} };
    for (const a of alanlar) if (Math.random() < 0.6) { r[a] = deger(); const d = damga(); if (d) r.an[a] = d; }
    return r;
  };
  const doluListe = (v) => Array.isArray(v) && v.length > 0 && !!v[0].id;
  const uret = () => ({ ...kayit('proje'), kararlar: ['k1', 'k2', 'k3'].filter(() => Math.random() < 0.7).map(kayit) });
  for (let i = 0; i < 400; i++) {
    const a = uret();
    const b = uret();
    const metin = metneCevir(birlestir(a, b));
    assert.equal(kapida(JSON.stringify(a), JSON.stringify(b)), metin);
    const s = birlestir(a, b);
    for (const ad of alanlar.slice(0, -1)) if (doluListe(a[ad]) || doluListe(b[ad])) assert.ok(doluListe(s[ad]), 'kayıt listesinin yerine başka değer geçmemeli');
    assert.equal(metneCevir(birlestir(s, s)), metin, 'sonuç kendisiyle birleşince değişmemeli');
    assert.equal(metneCevir(birlestir(a, s)), metin, 'aynı değişiklik ikinci kez gelince sonuç değişmemeli');
  }
  assert.equal(await gitKimligi('ığ\n'), gitSha(Buffer.from('ığ\n')));
});

/* ── Fotoğraflar ── */

const PARCA = 512 * 1024;
const rastgele = (n) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); return b; };
const bilgi = (bayt, ek) => ({ id: 'f1', proje: 'proje-1', klasor: '1234567 ornek-a KBN/1B', ad: 'IMG_1.jpg', tip: 'image/jpeg', boyut: bayt.length, sha256: createHash('sha256').update(bayt).digest('hex'), olusturma: '2026-12-17T08:30:00.000Z', ...ek });
function gonder(k, oturum, bayt, y, son = Infinity) {
  for (let n = 0; !y.bitti && n < son; n++) {
    y = k.cagir('dosyaParca', { oturum, id: 'f1', bas: y.alinan, veri: bayt.subarray(y.alinan, y.alinan + PARCA).toString('base64') });
    assert.ok(y.tamam, y.mesaj);
  }
  return y;
}

test('fotoğraf parça parça gider, proje klasörüne yazılır, bayt bayt aynı okunur', () => {
  const k = sahteKapi();
  const y = k.kur();
  const bayt = rastgele(PARCA * 2 + 12345);
  const s = gonder(k, y, bayt, k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) }));
  assert.deepEqual(k.drive.yollar(), ['Dolfin Proje/1234567 ornek-a KBN 1B/2026-12-17 11.30.00 IMG_1.jpg']);
  const parcalar = [];
  for (let bas = 0; bas < bayt.length; bas += PARCA) parcalar.push(Buffer.from(k.cagir('dosyaOku', { oturum: y, drive: s.drive, bas, boy: PARCA }).veri, 'base64'));
  assert.ok(Buffer.concat(parcalar).equals(bayt));
  assert.ok(k.drive.istekler.length < 20);
});

test('yarım kalan yükleme kaldığı yerden sürer', () => {
  const k = sahteKapi();
  const y = k.kur();
  const bayt = rastgele(PARCA * 3);
  const yarim = gonder(k, y, bayt, k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) }), 2);
  assert.equal(yarim.alinan, PARCA * 2);
  const devam = k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) });
  assert.equal(devam.alinan, PARCA * 2);
  // Drive yarım yüklemeyi unutmuş: baştan başlanır
  k.drive.olay = (yontem) => (yontem === 'put' ? { status: 404, headers: {}, body: Buffer.alloc(0) } : null);
  olmadi(k.cagir('dosyaParca', { oturum: y, id: 'f1', bas: devam.alinan, veri: bayt.subarray(devam.alinan).toString('base64') }), 'YENIDEN');
  k.drive.olay = null;
  const bastan = k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) });
  assert.equal(bastan.alinan, 0);
  assert.ok(gonder(k, y, bayt, bastan).bitti);
  assert.equal(k.drive.yollar().length, 1);
});

test('yükleme sürerken yer biterse: adıyla söylenir, yer açılınca baştan gider; hız sınırında kaldığı yerden', () => {
  const k = sahteKapi();
  const y = k.kur();
  const bayt = rastgele(PARCA * 3);
  const basla = () => k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) });
  const { alinan } = gonder(k, y, bayt, basla(), 1);
  const ret = (reason) => (yontem) => (yontem === 'put' ? { status: 403, headers: {}, body: Buffer.from(JSON.stringify({ error: { errors: [{ reason }] } })) } : null);
  const parca = () => k.cagir('dosyaParca', { oturum: y, id: 'f1', bas: alinan, veri: bayt.subarray(alinan, alinan + PARCA).toString('base64') });
  k.drive.olay = ret('userRateLimitExceeded');
  olmadi(parca(), 'GECICI');
  k.drive.olay = null;
  assert.equal(basla().alinan, alinan);
  k.drive.olay = ret('storageQuotaExceeded');
  assert.match(parca().mesaj, /yer kalmadı/);
  k.drive.olay = null;
  const bastan = basla();
  assert.equal(bastan.alinan, 0, 'kapanmış yükleme sürdürülmeye çalışılmamalı');
  assert.ok(gonder(k, y, bayt, bastan).bitti);
});

test('Google gövdesiz durum sorusunu kabul etmezse (411) yükleme son bilinen yerden sürer', () => {
  const k = sahteKapi();
  const y = k.kur();
  const bayt = rastgele(PARCA * 3);
  k.drive.olay = (yontem, u, b, govde) => (yontem === 'put' && !govde ? { status: 411, headers: {}, body: Buffer.from('Length Required') } : null);
  const basla = () => k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) });
  basla();
  assert.equal(basla().alinan, 0);
  gonder(k, y, bayt, { alinan: 0 }, 2);
  const devam = basla();
  assert.equal(devam.alinan, PARCA * 2);
  assert.ok(gonder(k, y, bayt, devam).bitti);
});

test('biten yüklemenin yanıtı kaybolursa ikinci kopya oluşmaz', () => {
  const k = sahteKapi();
  k.drive.aramaGeride = true; // Drive araması yeni dosyayı hemen göstermeyebilir
  const y = k.kur();
  const bayt = rastgele(1000);
  const s = gonder(k, y, bayt, k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) }));
  const yeniden = k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) });
  assert.deepEqual([yeniden.bitti, yeniden.drive], [true, s.drive]);
  // Önbellek boşalsa da (arama artık gösteriyor)
  for (const f of k.drive.dosyalar.values()) f.geride = false;
  k.ilerlet(7 * 3600e3);
  assert.equal(k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) }).drive, s.drive);
  assert.equal(k.drive.yollar().length, 1);
  // Drive'daki dosya gönderilenden farklıysa hazır sayılmaz
  k.drive.dosyalar.get(s.drive).sha256Checksum = 'b'.repeat(64);
  assert.equal(k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) }).alinan, 0);
});

test('eksik giden dosya Drive\'da bırakılmaz, yeniden istenir', () => {
  const k = sahteKapi();
  const y = k.kur();
  const bayt = rastgele(1000);
  k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt, { sha256: 'a'.repeat(64) }) });
  olmadi(k.cagir('dosyaParca', { oturum: y, id: 'f1', bas: 0, veri: bayt.toString('base64') }), 'YENIDEN');
  assert.equal(k.drive.yollar().length, 0);
  // Drive özeti hemen vermezse boyuta bakılır
  k.drive.ozetVer = false;
  assert.ok(gonder(k, y, bayt, k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) })).bitti);
});

test('proje klasörü bir kez açılır, proje bilgisi değişince adı değişir, çöpe atılırsa yenisi açılır', () => {
  const k = sahteKapi();
  k.drive.aramaGeride = true;
  const y = k.kur();
  const yukle = (id, klasor, proje = 'proje-1') => {
    const bayt = rastgele(100);
    k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt, { id, klasor, proje }) });
    assert.ok(k.cagir('dosyaParca', { oturum: y, id, bas: 0, veri: bayt.toString('base64') }).bitti);
  };
  const klasorler = () => [...k.drive.dosyalar.values()].filter((f) => f.appProperties.proje);
  yukle('f1', 'A');
  yukle('f2', 'A');
  yukle('f3', 'B');
  assert.deepEqual(klasorler().map((f) => f.name), ['B']);
  klasorler()[0].trashed = true;
  yukle('f4', 'B');
  assert.equal(klasorler().length, 2);
  k.drive.dosyalar.delete(klasorler()[1].id);
  yukle('f5', 'B');
  assert.equal(klasorler().filter((f) => !f.trashed).length, 1);
  // Ana klasör de: çöpteki klasöre yazılan fotoğraf 30 gün sonra silinirdi
  const ana = () => [...k.drive.dosyalar.values()].filter((f) => f.appProperties.tur === 'kok' && !f.trashed);
  const eski = ana()[0];
  eski.trashed = true;
  yukle('f6', 'C', 'proje-2');
  assert.equal(ana().length, 1);
  assert.equal(klasorler().find((f) => f.name === 'C').parents[0], ana()[0].id);
});

test('Drive sorunları: yer yok, izin yok, dosya silinmiş, sınır dışı istek', () => {
  const k = sahteKapi();
  const y = k.kur();
  const bayt = rastgele(10);
  k.drive.dolu = true;
  const dolu = k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt) });
  olmadi(dolu, 'DRIVE');
  assert.match(dolu.mesaj, /yer kalmadı/);
  k.drive.dolu = false;
  olmadi(k.cagir('dosyaOku', { oturum: y, drive: 'yokyokyokyok', bas: 0, boy: 10 }), 'YOK');
  olmadi(k.cagir('dosyaOku', { oturum: y, drive: "x' or 1=1", bas: 0, boy: 10 }), 'GECERSIZ');
  olmadi(k.cagir('dosyaOku', { oturum: y, drive: 'yokyokyokyok', bas: 0, boy: 1e9 }), 'GECERSIZ');
  for (const ek of [{ boyut: 0 }, { boyut: 1e12 }, { proje: "a' or" }, { id: "x'" }, { tip: 'x' }, { sha256: 'x' }]) olmadi(k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt, ek) }), 'GECERSIZ');
  k.drive.olay = () => ({ status: 403, headers: {}, body: Buffer.from('{"error":{"message":"Google Drive API has not been used in project 1 before or it is disabled."}}') });
  assert.match(k.cagir('dosyaBasla', { oturum: y, ...bilgi(bayt, { id: 'f9' }) }).mesaj, /Drive API hizmeti açık değil/);
  // İzin eksikse yönetici bunu ilk girişte görür
  const k2 = sahteKapi({ github: sahteGithub() });
  const y2 = k2.kur();
  k2.drive.olay = k.drive.olay;
  assert.match(esitle(k2, y2, { ilk: true }).drive, /Drive API/);
  k2.drive.olay = null;
  assert.equal(esitle(k2, y2, { ilk: true }).drive, undefined);
});

test('denetle: kurulum durumunu günlüğe yazar', () => {
  const k = sahteKapi();
  k.calistir('denetle()');
  assert.match(k.gunluk.join('\n'), /Yönetici: sahip@example\.com[\s\S]*Drive: tamam[\s\S]*GitHub: .*henüz girilmedi/);
});
