/* Kurulum programı (araclar/kur.js) taklit clasp ve taklit Google ile */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { kur } from '../araclar/kur.js';

const KOK = path.resolve(import.meta.dirname, '..');

function ortam(t, { girisli = false, api = true, izin = false, betikler = [] } = {}) {
  const ust = mkdtempSync(path.join(os.tmpdir(), 'dolfinkur-'));
  t.after(() => rmSync(ust, { recursive: true, force: true }));
  const o = { girisli, api, izin, betikler, dagitimlar: [{ deploymentId: 'HEAD0' }], acilan: [], satirlar: [], cagri: [], gonderilen: null, kok: path.join(ust, 'depo'), klasor: path.join(ust, 'ev') };
  cpSync(path.join(KOK, 'kapi'), path.join(o.kok, 'kapi'), { recursive: true });
  mkdirSync(path.join(o.kok, 'js'));
  writeFileSync(path.join(o.kok, 'js/ayar.js'), "/* not */\nexport const KAPI = '';\n");
  o.ayar = () => /KAPI = '(.*)'/.exec(readFileSync(path.join(o.kok, 'js/ayar.js'), 'utf8'))[1];
  // Google dağıtımdan sonra birkaç kez eski sürümle yanıt verir
  let gecikme = 0;
  const surum = () => Number(/const SURUM = (\d+);/.exec(readFileSync(path.join(o.kok, 'kapi/Kod.gs'), 'utf8'))[1]);
  o.kac = (ad) => o.cagri.filter((c) => c[0] === ad).length;
  o.calis = () => kur({
    kok: o.kok,
    klasor: o.klasor,
    clasp(args, dizin) {
      o.cagri.push(args);
      const [ad] = args;
      if (ad === 'show-authorized-user') return { loggedIn: o.girisli, email: 'yonetici@example.com' };
      if (ad === 'list-scripts') return o.betikler;
      if (!o.api) throw new Error('User has not enabled the Apps Script API. Enable it by visiting https://script.google.com/home/usersettings then retry.');
      if (ad === 'create-script') {
        assert.ok(!existsSync(path.join(dizin, '.clasp.json')), 'clasp var olan dizinde betik açmaz');
        o.betikler.push({ id: 'B1', name: args[2] });
        writeFileSync(path.join(dizin, 'Code.js'), 'function myFunction() {}');
        return { scriptId: 'B1' };
      }
      if (ad === 'push') { o.gonderilen = readdirSync(dizin).filter((d) => !d.startsWith('.')).sort(); return []; }
      if (ad === 'list-deployments') return o.dagitimlar;
      const i = args.indexOf('--deploymentId');
      if (i >= 0) gecikme = 3;
      if (i < 0) o.dagitimlar.push({ deploymentId: 'D1', versionNumber: 1 });
      return { deploymentId: i < 0 ? 'D1' : args[i + 1] };
    },
    giris(dizin) {
      const m = JSON.parse(readFileSync(path.join(dizin, 'appsscript.json'), 'utf8'));
      assert.ok(m.oauthScopes.length && !m.oauthScopes.some((s) => /cloud-platform|\/drive$/.test(s)));
      o.girisli = true;
    },
    bak: async (adres) => (o.izin && adres === 'https://script.google.com/macros/s/D1/exec' ? `Dolfin Proje kapısı çalışıyor (sürüm ${gecikme-- > 0 ? surum() - 1 : surum()}). ${o.izinEksik ? 'Kapının Google izinleri eksik (KURULUM.md).' : ''}` : '<html>Authorization needed</html>'),
    ac: (adres) => { o.acilan.push(adres); if (adres.endsWith('/usersettings')) o.api = true; if (adres.endsWith('/edit')) { o.izin = true; o.izinEksik = false; } },
    yaz: (s) => o.satirlar.push(s),
    bekle: async () => {}
  });
  return o;
}

test('ilk kurulum: yalnız izin sayfaları açılır, adres uygulamaya yazılır', async (t) => {
  const o = ortam(t, { api: false });
  assert.deepEqual(await o.calis(), { adres: 'https://script.google.com/macros/s/D1/exec', yeni: true });
  assert.equal(o.ayar(), 'https://script.google.com/macros/s/D1/exec');
  assert.deepEqual(o.acilan, ['https://script.google.com/home/usersettings', 'https://script.google.com/home/projects/B1/edit']);
  assert.deepEqual(o.gonderilen, ['Kod.gs', 'appsscript.json'], 'Google\'ın örnek dosyası gönderilmez');
});

test('yeniden çalıştırınca hiçbir şey açılmaz; Kod.gs değişince aynı adrese yeni sürüm', async (t) => {
  const o = ortam(t);
  await o.calis();
  o.acilan.length = 0;
  assert.equal((await o.calis()).yeni, false);
  assert.equal(o.kac('create-deployment'), 1);
  const kod = path.join(o.kok, 'kapi/Kod.gs');
  const degistir = () => writeFileSync(kod, readFileSync(kod, 'utf8').replace(/const SURUM = (\d+);/, (_, n) => `const SURUM = ${Number(n) + 1};`));
  degistir();
  assert.equal((await o.calis()).yeni, false);
  assert.equal(o.kac('create-deployment'), 2);
  assert.ok(o.cagri.at(-1).includes('D1'));
  assert.equal(o.kac('create-script'), 1);
  assert.deepEqual(o.acilan, []);
  degistir();
  o.izinEksik = true; // yeni sürüm yeni izin istiyor: eski sürümün "çalışıyor" yanıtına aldanılmaz
  await o.calis();
  assert.deepEqual(o.acilan, ['https://script.google.com/home/projects/B1/edit']);
});

test('bilgisayar değişse de ikinci betik açılmaz', async (t) => {
  const o = ortam(t, { girisli: true, izin: true, betikler: [{ id: 'B1', name: 'Dolfin Proje Kapısı' }, { id: 'X', name: 'Başka' }] });
  await o.calis();
  rmSync(o.klasor, { recursive: true });
  await o.calis();
  assert.equal(o.kac('create-script'), 0);
});

test('uygulamadaki kapı başka hesaptaysa adres değiştirilmez', async (t) => {
  const o = ortam(t, { girisli: true, izin: true });
  writeFileSync(path.join(o.kok, 'js/ayar.js'), "export const KAPI = 'https://script.google.com/macros/s/BASKA/exec';\n");
  await assert.rejects(o.calis(), /bu Google hesabında değil/);
  assert.equal(o.kac('push'), 0);
  assert.match(o.ayar(), /BASKA/);
});

test('izin verilmezse durur, adres yazılmaz', async (t) => {
  const o = ortam(t, { girisli: true });
  Object.defineProperty(o, 'izin', { get: () => false, set() {} });
  await assert.rejects(o.calis(), /yeniden çalıştırın/);
  assert.equal(o.ayar(), '');
});
