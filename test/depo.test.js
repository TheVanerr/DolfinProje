import test from 'node:test';
import assert from 'node:assert/strict';
import { base64, uzakDepo } from '../js/github.js';
import { bellekYerel } from '../js/yerel.js';
import { depoKur } from '../js/depo.js';
import { fotoYolu, kararlar, kucukYolu, projeYolu, yeniProje } from '../js/cekirdek.js';
import { sahteGithub } from './sahte-github.js';

const cihaz = (gh, ek = {}) => {
  const yerel = ek.yerel || bellekYerel();
  return Object.assign(depoKur({ yerel, uzak: uzakDepo({ depo: 'a/b', anahtar: ek.anahtar || 'iyi', getir: gh.getir }), gecikmeMs: 1e8, ...ek }), { yerel });
};
let an = 0;
const karar = (metin) => ({ id: metin, tarih: '2026-01-01', metin, olusturma: String((an += 1)), guncelleme: String(an) });
const yaz = (d, id, metin) => d.projeDegistir(id, (p) => p.kararlar.push(karar(metin)));
const metinler = async (d, id) => kararlar(await d.proje(id)).map((k) => k.metin).sort();
const rastgele = (n) => {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536)));
  return b;
};
const ornek = () => yeniProje({ seriNo: '1', firma: 'ornek-a', model: 'm' });
async function fotoEkle(d, id, bayt, fid = 'f1') {
  const f = { id: fid, uzanti: 'jpg', tip: 'image/jpeg', olusturma: '1', guncelleme: '1' };
  await d.dosyaEkle(fotoYolu(id, f), bayt.buffer, f.tip);
  await d.dosyaEkle(kucukYolu(id, f), rastgele(50).buffer, f.tip);
  await d.projeDegistir(id, (p) => p.fotograflar.push(f));
  return f;
}

test('base64 parça sınırlarında doğru', () => {
  for (const n of [0, 1, 32765, 32766, 32767, 100001]) {
    const b = rastgele(n);
    assert.equal(base64(b), Buffer.from(b).toString('base64'));
  }
});

test('iki cihaz: proje, karar ve fotoğraf karşıya bayt bayt aynı geçer', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh);
  const b = cihaz(gh);
  const p = ornek();
  const bayt = rastgele(300000);
  await a.projeEkle(p);
  await yaz(a, p.id, 'karar1');
  const f = await fotoEkle(a, p.id, bayt);
  assert.equal((await a.esitle()).durum, 'tamam');
  assert.equal(a.durum().bekleyen, 0);
  await b.esitle();
  assert.deepEqual(await metinler(b, p.id), ['karar1']);
  assert.equal(await b.yerel.oku('dosyalar', fotoYolu(p.id, f)), undefined, 'orijinal açılmadan inmemeli');
  assert.deepEqual(new Uint8Array(await b.dosya(fotoYolu(p.id, f), f.tip)), bayt);
});

test('yazılar orijinal fotoğraftan önce gider', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh);
  const p = ornek();
  await a.projeEkle(p);
  const f = await fotoEkle(a, p.id, rastgele(1000));
  const anlar = [];
  gh.olay = (m) => { if (m === 'PATCH') anlar.push(1); if (anlar.length === 1 && m === 'POST') anlar.ilk ??= Object.keys(gh.dosyalar()); };
  await a.esitle();
  assert.ok(anlar.ilk.includes(projeYolu(p.id)) && anlar.ilk.includes(kucukYolu(p.id, f)));
  assert.ok(!anlar.ilk.includes(fotoYolu(p.id, f)));
  assert.ok(gh.dosyalar()[fotoYolu(p.id, f)]);
});

test('aynı projeye aynı anda yazılan kararların hepsi kalır', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh);
  const b = cihaz(gh);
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
  const gh = sahteGithub();
  const a = cihaz(gh);
  const p = ornek();
  await a.projeEkle(p);
  let bir = true;
  gh.olay = async (m, y) => {
    if (bir && m === 'POST' && y === '/git/commits') { bir = false; await yaz(a, p.id, 'arada'); a.esitle(); }
  };
  await a.esitle();
  assert.match(new TextDecoder().decode(gh.icerik(projeYolu(p.id))), /arada/);
  assert.equal(a.durum().bekleyen, 0);
});

test('bağlantı yokken kayıt cihazda bekler, gelince gider', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh);
  const p = ornek();
  gh.kopuk = true;
  await a.projeEkle(p);
  const bayt = rastgele(5000);
  const f = await fotoEkle(a, p.id, bayt);
  assert.equal((await a.esitle()).durum, 'cevrimdisi');
  assert.equal(a.durum().bekleyen, 2);
  gh.kopuk = false;
  // Program kapanıp açıldı: aynı yerel depo, yeni oturum
  const a2 = cihaz(gh, { yerel: a.yerel });
  assert.equal((await a2.esitle()).durum, 'tamam');
  assert.deepEqual(gh.icerik(fotoYolu(p.id, f)), bayt);
});

test('anahtar sonradan girilince yerel kayıtlar gider', async () => {
  const gh = sahteGithub();
  const yerel = bellekYerel();
  const p = ornek();
  await depoKur({ yerel }).projeEkle(p);
  await cihaz(gh, { yerel }).esitle();
  assert.ok(gh.dosyalar()[projeYolu(p.id)]);
});

test('GitHub eski dal başını verirse yeni kayıt geri alınmaz', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh);
  const p = ornek();
  await a.projeEkle(p);
  await a.esitle();
  const eski = gh.bas;
  await yaz(a, p.id, 'yeni');
  await a.esitle();
  const gercek = gh.bas;
  let kez = 0;
  gh.olay = async (m, y) => {
    if (m === 'GET' && y === '/branches/main' && (kez += 1) === 1) {
      gh.bas = eski;
      setImmediate(() => { gh.bas = gercek; });
    }
  };
  await a.esitle();
  gh.olay = null;
  await a.esitle();
  assert.deepEqual(await metinler(a, p.id), ['yeni']);
  assert.match(new TextDecoder().decode(gh.icerik(projeYolu(p.id))), /yeni/);
});

test('GitHub bir fotoğrafı almazsa kararlar ve öteki fotoğraflar yine gider', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh);
  const p = ornek();
  await a.projeEkle(p);
  await fotoEkle(a, p.id, rastgele(9000), 'buyuk');
  const iyi = await fotoEkle(a, p.id, rastgele(100), 'iyi');
  gh.olay = (m, y, g) => (y === '/git/blobs' && g.content.length > 10000 ? new Response('{"message":"input too large"}', { status: 422 }) : null);
  const d = await a.esitle();
  assert.equal(d.durum, 'hata');
  assert.match(d.mesaj, /1 fotoğraf gönderilemedi/);
  assert.ok(gh.dosyalar()[fotoYolu(p.id, iyi)]);
  gh.olay = null;
  await a.hatalariSifirla();
  assert.equal((await a.esitle()).durum, 'tamam');
});

test('geçersiz anahtar: kayıt durur, hata yetki olarak bildirilir', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh, { anahtar: 'kotu' });
  await a.projeEkle(ornek());
  const d = await a.esitle();
  assert.equal(d.yetki, true);
  assert.equal(d.bekleyen, 1);
});

test('cihazda yer açma gönderilmemiş fotoğrafa dokunmaz', async () => {
  const gh = sahteGithub();
  const a = cihaz(gh, { saklanan: 1000 });
  const p = ornek();
  await a.projeEkle(p);
  const f = await fotoEkle(a, p.id, rastgele(5000));
  gh.kopuk = true;
  await a.esitle();
  assert.ok(await a.yerel.oku('dosyalar', fotoYolu(p.id, f)));
  gh.kopuk = false;
  await a.esitle();
  assert.equal(await a.yerel.oku('dosyalar', fotoYolu(p.id, f)), undefined);
  assert.equal((await a.dosya(fotoYolu(p.id, f), f.tip)).byteLength, 5000);
});

test('herkese açık veri deposuna bağlanılmaz', async () => {
  const gh = sahteGithub({ gizli: false });
  await assert.rejects(uzakDepo({ depo: 'a/b', anahtar: 'iyi', getir: gh.getir }).dene(), /herkese açık/);
});
