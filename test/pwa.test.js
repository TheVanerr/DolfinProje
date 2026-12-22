import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const kok = new URL('../', import.meta.url);
const oku = (yol) => readFileSync(new URL(yol, kok), 'utf8');
const liste = [...oku('sw.js').match(/DOSYALAR = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('çevrimdışı listesi eksiksiz ve her dosya var', () => {
  for (const d of liste) assert.ok(d === './' || existsSync(new URL(d, kok)), `${d} yok`);
  const gereken = [
    ...readdirSync(new URL('js/', kok)).map((d) => `js/${d}`),
    ...[...oku('index.html').matchAll(/(?:href|src)="((?:assets|css|js)\/[^"]+|manifest[^"]+)"/g)].map((m) => m[1]),
    ...JSON.parse(oku('manifest.webmanifest')).icons.map((i) => i.src)
  ];
  for (const d of gereken) assert.ok(liste.includes(d), `${d} sw.js listesinde yok`);
});

test('bildirim gösterilir, dokununca açık uygulama o işe gider, açık değilse açılır', async () => {
  const dinleyen = {};
  const olan = { gosterilen: [], acilan: [], iletiler: [] };
  let pencereler = [];
  const scope = 'https://ornek.example.com/DolfinProje/';
  vm.runInNewContext(oku('sw.js'), {
    URL, self: {
      addEventListener: (ad, fn) => { dinleyen[ad] = fn; }, location: new URL(scope),
      registration: { scope, showNotification: async (b, o) => { olan.gosterilen.push([b, o]); } },
      clients: { matchAll: async () => pencereler, openWindow: async (a) => { olan.acilan.push(a); } }
    }
  });
  const calistir = async (ad, olay) => { let is; dinleyen[ad]({ ...olay, waitUntil: (s) => { is = s; } }); await is; };
  await calistir('push', { data: { json: () => ({ b: 'Size bir iş verildi', m: 'Sac', a: '#/p/x-1/k/k1', t: 'ozet' }) } });
  await calistir('push', { data: null });
  assert.deepEqual(olan.gosterilen.map(([b, o]) => [b, o.body, o.data.adres, o.tag]), [['Size bir iş verildi', 'Sac', '#/p/x-1/k/k1', 'ozet'], ['Dolfin Proje', '', undefined, undefined]]);
  for (const yol of [olan.gosterilen[0][1].icon, olan.gosterilen[0][1].badge]) assert.ok(liste.includes(yol));

  const dokun = (adres) => calistir('notificationclick', { notification: { close() {}, data: { adres } } });
  const pencere = (url, focus = async () => {}) => ({ url, focus, postMessage: (v) => olan.iletiler.push(v.adres) });
  await dokun('#/p/x-1/k/k1');
  await dokun('https://kotu.example.com');
  pencereler = [pencere(`${scope}?test#/`)];
  await dokun('#/benim'); // test modu açıksa ona değil, asıl uygulamaya
  assert.deepEqual(olan.acilan.splice(0), ['./#/p/x-1/k/k1', './#/', './#/benim']);
  pencereler.push(pencere(`${scope}#/acik`));
  await dokun('#/benim');
  assert.deepEqual([olan.iletiler, olan.acilan], [['#/benim'], []]);
  pencereler = [pencere(scope, async () => { throw new Error('izin yok'); })];
  await dokun('#/benim');
  assert.deepEqual(olan.acilan, ['./#/benim']);
});
