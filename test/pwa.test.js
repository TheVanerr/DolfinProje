import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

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
