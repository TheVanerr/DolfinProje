import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gercekKopya } from '../araclar/gercek.js';
import { sunucu } from '../araclar/sunucu.js';

/** Gizli veri deposunun benzeri: "origin/main" dalı olan bir klasör */
function depo(t, dosyalar) {
  const yer = mkdtempSync(path.join(tmpdir(), 'dolfin-gercek-'));
  t.after(() => rmSync(yer, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-C', yer, '-c', 'user.name=ornek', '-c', 'user.email=ornek@example.com', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' }).trim();
  git('init', '-q');
  for (const [yol, icerik] of Object.entries(dosyalar)) {
    mkdirSync(path.join(yer, path.dirname(yol)), { recursive: true });
    writeFileSync(path.join(yer, yol), typeof icerik === 'string' || Buffer.isBuffer(icerik) ? icerik : JSON.stringify(icerik));
  }
  git('add', '.');
  git('commit', '-qm', 'veri');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { yer, git };
}
const RESIM = Buffer.from([0xff, 0xd8, 10, 0, 10, 255, 13, 10]); // içinde satır sonu olan baytlar bozulmadan gelsin
const EKIP = { id: 'ekip-listesi', kararlar: [], fotograflar: [], uyeler: [{ id: 'u1', ad: 'Şule Işık' }, { id: 'u2', ad: 'Ali Yılmaz', hesap: 'ali@example.com' }, { id: 'u3', ad: 'Şule Işık' }, { id: 'u4', ad: 'Eski Üye', silindi: true }] };

test('gerçek kayıtların kopyası: süren proje yoksa silinmişler gelir, herkesin yerine geçilebilir, depo değişmez', async (t) => {
  const { yer, git } = depo(t, { 'README.md': 'x', 'projeler/ornek-a.json': { id: 'ornek-a', seriNo: 'A-1', silindi: true }, 'projeler/ekip-listesi.json': EKIP, 'kucuk/ornek-a/f1.jpg': RESIM });
  const k = await gercekKopya({ yer, tazele: false });
  assert.deepEqual(k.geriGelen, ['A-1']);
  assert.equal(k.projeler.find((p) => p.id === 'ornek-a').silindi, false);
  assert.deepEqual(k.dosyalar, [{ yol: 'kucuk/ornek-a/f1', veri: RESIM.toString('base64') }]);
  assert.deepEqual(k.kisiler, [{ e: 'ali@example.com', a: 'Ali Yılmaz', y: 'yonetici', sahip: true }, { e: 'sule.isik@example.com', a: 'Şule Işık', y: 'yazar' }, { e: 'sule.isik2@example.com', a: 'Şule Işık', y: 'yazar' }]);
  assert.deepEqual(k.projeler.find((p) => p.id === 'ekip-listesi').uyeler.map((u) => u.hesap), ['sule.isik@example.com', 'ali@example.com', 'sule.isik2@example.com', undefined]);
  assert.equal(git('status', '--porcelain'), '');
  assert.match(k.tarih, /^\d{4}-\d\d-\d\dT/);
});

test('süren proje varsa silinmiş olan silinmiş kalır; klasör yoksa ne eksik olduğu söylenir', async (t) => {
  const { yer } = depo(t, { 'projeler/ornek-a.json': { id: 'ornek-a', seriNo: 'A-1', silindi: true }, 'projeler/ornek-b.json': { id: 'ornek-b', seriNo: 'B-1' } });
  const k = await gercekKopya({ yer, tazele: false });
  assert.deepEqual([k.geriGelen, k.projeler.map((p) => !!p.silindi)], [[], [true, false]]);
  assert.deepEqual(k.kisiler.map((x) => x.y), ['yonetici']);
  await assert.rejects(gercekKopya({ yer: path.join(yer, 'yok') }), /klasörü bulunamadı/);
});

test('kopya yalnız bu bilgisayardaki uygulamaya verilir', async () => {
  const s = await sunucu({ gercek: async () => ({ projeler: [] }) });
  const kapali = await sunucu();
  const iste = (adres, headers) => new Promise((tamam, olmadi) => { http.get(`${adres}__gercek`, { headers }, (y) => { y.resume(); tamam(y.statusCode); }).on('error', olmadi); });
  try {
    assert.equal(await iste(s.adres, { 'sec-fetch-site': 'same-origin' }), 200);
    assert.equal(await iste(s.adres, { 'sec-fetch-site': 'cross-site' }), 403);
    assert.equal(await iste(s.adres, { host: 'kotu.example.com' }), 403);
    assert.equal(await iste(kapali.adres, {}), 404);
  } finally { s.kapat(); kapali.kapat(); }
});
