/* Sesle yazma (js/ses.js): söz yazıya nasıl geçer, tarayıcıların bilinen huylarında ne olur. Tanıma taklittir */
import test from 'node:test';
import assert from 'node:assert/strict';
import { dikte, metneEkle, parcala } from '../js/ses.js';

const sonuc = (transcript, isFinal = true) => Object.assign([{ transcript }], { isFinal });
const bekle = (ms) => new Promise((r) => { setTimeout(r, ms); });

test('söz yazıya: boşluk, büyük harf, noktalama', () => {
  assert.equal(metneEkle('', ['ısıtıcı değişecek']), 'Isıtıcı değişecek');
  assert.equal(metneEkle('', ['ilk söz', 'devamı']), 'İlk söz devamı');
  assert.equal(metneEkle('Kabin büyüyecek', ['fan virgül pompa nokta', 'sonra sac']), 'Kabin büyüyecek fan, pompa. Sonra sac');
  assert.equal(metneEkle('', ['bu nokta önemli']), 'Bu nokta önemli', 'cümle içindeki nokta sözcüktür');
  assert.equal(metneEkle('', ['birinci yeni satır ikinci']), 'Birinci\nİkinci');
  assert.equal(metneEkle('', ['olur mu soru işareti']), 'Olur mu?');
  assert.equal(metneEkle('Ölçü ', ['2,5 mm']), 'Ölçü 2,5 mm');
});

test('Android: tekrarlayan ve uzayarak gelen sonuç bir kez yazılır', () => {
  const l = [sonuc('sepet'), sonuc('sepet ölçüsü'), sonuc('Sepet ölçüsü büyüyecek'), sonuc('Sepet ölçüsü büyüyecek')];
  assert.deepEqual(parcala(l, true), { parcalar: ['Sepet ölçüsü büyüyecek'], kaydet: false });
  assert.deepEqual(parcala([sonuc('kap'), sonuc('kapak')], true).parcalar, ['kap', 'kapak'], 'yalnız sözcük sınırında');
  assert.deepEqual(parcala([sonuc('evet'), sonuc('evet')], false).parcalar, ['evet', 'evet']);
  assert.deepEqual(parcala([sonuc('kapı sağda'), sonuc('Kaydet.')], false), { parcalar: ['kapı sağda'], kaydet: true });
});

function ortam(t, ek = {}) {
  const o = { oturumlar: [], bildirim: [], kayit: [], acik: [] };
  class Tanima {
    constructor() { o.oturumlar.push(this); }
    start() { this.basladi = true; }
    stop() { this.durdu = true; setTimeout(() => this.onend(), 1); }
    abort() { this.kesildi = true; setTimeout(() => this.onend(), 1); }
    de(...l) { this.onresult({ results: l }); }
  }
  const dinleyen = {};
  const alan = { value: '', isConnected: true, odak: 0, selectionStart: 0, selectionEnd: 0, addEventListener: (ad, fn) => { dinleyen[ad] = fn; }, focus() { this.odak += 1; } };
  const imlec = (n = alan.value.length) => { alan.selectionStart = alan.selectionEnd = n; };
  const ses = dikte({
    alan, Tanima, degisti() {}, surekli: false, ios: false, beklet: 1, durum: (a) => o.acik.push(a), bildir: (m) => o.bildirim.push(m),
    async kaydet() { await ses.duraklat(); o.kayit.push(alan.value); alan.value = ''; imlec(); ses.surdur(); }, ...ek
  });
  t.after(() => ses.kapat());
  return Object.assign(o, { alan, ses, imlec, son: () => o.oturumlar.at(-1), elle(metin) { alan.value = metin; imlec(); dinleyen.input(); } });
}

test('telefon: duraklayınca yeniden dinler, "kaydet" deyince kaydeder ve sürer', async (t) => {
  const o = ortam(t);
  o.ses.degistir();
  o.son().de(sonuc('yükleme', false));
  assert.equal(o.alan.value, 'Yükleme');
  o.son().de(sonuc('yükleme kapısı'));
  o.son().onend();
  await bekle(10);
  assert.equal(o.oturumlar.length, 2);
  o.son().de(sonuc('sağda olacak'));
  o.son().onend();
  await bekle(10);
  o.son().de(sonuc('kaydet'));
  assert.equal(o.alan.value, 'Yükleme kapısı sağda olacak', 'komut yazıya karışmaz');
  o.son().onend();
  await bekle(20);
  assert.deepEqual(o.kayit, ['Yükleme kapısı sağda olacak']);
  o.son().de(sonuc('ikinci kayıt'));
  assert.equal(o.alan.value, 'İkinci kayıt');
  assert.deepEqual(o.acik, [true]);
});

test('bilgisayar: sürekli dinlerken "kaydet" bir kez kaydeder', async (t) => {
  const o = ortam(t, { surekli: true });
  o.ses.degistir();
  o.son().de(sonuc('fan büyüyecek'), sonuc('kaydet'));
  o.son().de(sonuc('fan büyüyecek'), sonuc('kaydet'), sonuc('ı', false));
  await bekle(20);
  assert.equal(o.kayit.length, 1);
  assert.equal(o.oturumlar.length, 2, 'yeni kayıt temiz oturumla başlar');
});

test('Kaydet düğmesine basınca son söz beklenir', async (t) => {
  const o = ortam(t, { surekli: true });
  o.ses.degistir();
  const s = o.son();
  s.de(sonuc('pompa', false));
  s.stop = () => setTimeout(() => { s.de(sonuc('pompa değişecek')); s.onend(); }, 5);
  await o.ses.duraklat();
  assert.equal(o.alan.value, 'Pompa değişecek');
});

test('imlecin yerine yazar; elle yazılınca oradan sürer', async (t) => {
  const o = ortam(t);
  o.alan.value = 'Kabin büyüyecek.';
  o.imlec(5);
  o.ses.degistir();
  o.son().de(sonuc('80 mm'));
  assert.equal(o.alan.value, 'Kabin 80 mm büyüyecek.');
  const eski = o.son();
  o.elle('Elle yazıldı.');
  eski.de(sonuc('geç gelen'));
  assert.equal(o.alan.value, 'Elle yazıldı.');
  await bekle(720);
  o.son().de(sonuc('sonra söylendi'));
  assert.equal(o.alan.value, 'Elle yazıldı. Sonra söylendi');
});

test('izin yoksa kapanır ve ne yapılacağını söyler; iPhone uygulamasında klavyeye yönlendirir', (t) => {
  const o = ortam(t);
  o.ses.degistir();
  o.son().onerror({ error: 'no-speech' });
  assert.equal(o.bildirim.length, 0);
  o.son().onerror({ error: 'not-allowed' });
  assert.match(o.bildirim[0], /Mikrofon izni/);
  assert.deepEqual(o.acik, [true, false]);
  const i = ortam(t, { ios: true });
  i.ses.degistir();
  i.son().onerror({ error: 'service-not-allowed' });
  assert.match(i.bildirim[0], /klavyedeki mikrofon/);
  assert.equal(i.alan.odak, 1);
  const yok = ortam(t, { Tanima: null });
  yok.ses.degistir();
  assert.equal(yok.alan.odak, 1);
});

test('tarayıcı hep boş yazı gönderirse durur ve söyler; arada söz geldiyse sürer', (t) => {
  const o = ortam(t, { surekli: true });
  o.ses.degistir();
  o.son().de(sonuc(''));
  o.son().de(sonuc(''), sonuc('fan'));
  for (let i = 0; i < 2; i += 1) o.son().de(sonuc(''));
  assert.equal(o.ses.acikMi(), true);
  o.son().de(sonuc(''));
  assert.equal(o.ses.acikMi(), false);
  assert.match(o.bildirim[0], /Chrome/);
});

test('uzun sessizlikte ve sayfa kapanınca durur', async (t) => {
  const o = ortam(t, { sessizMs: 15 });
  o.ses.degistir();
  await bekle(30);
  assert.deepEqual(o.acik, [true, false]);
  const p = ortam(t);
  p.ses.degistir();
  p.alan.isConnected = false;
  p.son().onend();
  await bekle(10);
  assert.equal(p.ses.acikMi(), false);
});
