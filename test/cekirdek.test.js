import test from 'node:test';
import assert from 'node:assert/strict';
import { ara, birlestir, kararlar, kapakFotosu, metneCevir, projeKimligi, sade, yeniProje } from '../js/cekirdek.js';

const karar = (id, metin, guncelleme, ek) => ({ id, tarih: '2026-01-01', metin, olusturma: guncelleme, guncelleme, ...ek });

test('Türkçe harfler aramada ve klasör adında sadeleşir', () => {
  assert.equal(sade('IĞDIR Şişe ÇÖZÜM İ'), 'igdir sise cozum i');
  assert.match(projeKimligi('1234567', 'Örnek A.Ş.', 'KBN 1B'), /^1234567-ornek-a-s-kbn-1b-[a-z0-9]{4}$/);
  assert.match(projeKimligi('/', '..', '\\'), /^[a-z0-9]{4}$/);
});

test('birleştirme sıradan bağımsız, karar düşmez, yeni hâl kazanır', () => {
  const p = { ...yeniProje({ seriNo: '1', firma: 'ornek-a', model: 'm' }), guncelleme: '2026-01-01' };
  const a = { ...p, kararlar: [karar('x', 'eski', '1'), karar('a', 'A', '1')] };
  const b = { ...p, firma: 'ornek-b', guncelleme: '2026-01-02', kararlar: [karar('x', 'yeni', '2'), karar('b', 'B', '1')] };
  assert.equal(metneCevir(birlestir(a, b)), metneCevir(birlestir(b, a)));
  const s = birlestir(a, b);
  assert.equal(s.firma, 'ornek-b');
  assert.deepEqual(s.kararlar.map((k) => k.metin).sort(), ['A', 'B', 'yeni']);
  // Aynı ana düşen iki değişiklik: iki cihaz da aynı sonucu bulmalı
  const c = { ...p, kararlar: [karar('x', 'bir', '1')] };
  const d = { ...p, kararlar: [karar('x', 'iki', '1')] };
  assert.equal(metneCevir(birlestir(c, d)), metneCevir(birlestir(d, c)));
});

test('silinen karar eski kopyadan geri gelmez', () => {
  const p = yeniProje({ seriNo: '1', firma: 'f', model: 'm' });
  const eski = { ...p, kararlar: [karar('x', 'm', '1')] };
  const silinmis = { ...p, kararlar: [karar('x', 'm', '2', { silindi: true })] };
  assert.equal(kararlar(birlestir(eski, silinmis)).length, 0);
});

test('arama: proje bilgisi ve karar metni birlikte', () => {
  const p = { ...yeniProje({ seriNo: '1234567', firma: 'Örnek A', model: 'KBN 1B' }), kararlar: [karar('x', 'Kapı sensörü değişecek', '1')] };
  assert.deepEqual(ara(p, 'ornek kbn'), { karar: null });
  assert.equal(ara(p, '1234567 sensoru').karar.id, 'x');
  assert.equal(ara(p, 'pompa'), null);
});

test('kapak: seçilen, yoksa ilk fotoğraf; silinen kapak olmaz', () => {
  const f = (id, olusturma, ek) => ({ id, olusturma, guncelleme: olusturma, ...ek });
  const p = { ...yeniProje({ seriNo: '1', firma: 'f', model: 'm' }), fotograflar: [f('a', '1'), f('b', '2')] };
  assert.equal(kapakFotosu(p).id, 'a');
  assert.equal(kapakFotosu({ ...p, kapak: 'b' }).id, 'b');
  assert.equal(kapakFotosu({ ...p, kapak: 'b', fotograflar: [f('a', '1'), f('b', '2', { silindi: true })] }).id, 'a');
});
