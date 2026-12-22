/* Kapının kurulumu ve güncellenmesi:   node araclar/kur.js
   Betiği Google'da açar, kodu gönderir, dağıtır, adresini uygulamaya yazıp yayınlar. Size yalnız Google'ın izin ekranları kalır.
   Yarıda kesilirse yeniden çalıştırın, kaldığı yerden sürer. Kod.gs değişince aynı komut yeni sürümü dağıtır, adres aynı kalır.
   Google'ın kendi aracı clasp kullanılır. Araç ve Google oturumu depoda değil, bu bilgisayarda durur: <kullanıcı klasörü>/.dolfinproje */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KLASOR = path.join(os.homedir(), '.dolfinproje');
const CLASP = '3.4.1';
const AD = 'Dolfin Proje Kapısı';
const API_AYARI = 'https://script.google.com/home/usersettings';
const UYGULAMA = 'https://thevanerr.github.io/DolfinProje/';
const google = (s) => `https://www.googleapis.com/auth/${s}`;
// clasp'ın kendi listesi Google Cloud yetkisini de ister; burada yalnız gerekenler istenir
const IZINLER = ['script.projects', 'script.deployments', 'script.webapp.deploy', 'drive.metadata.readonly', 'userinfo.email'].map(google);

const oku = (dosya, yoksa) => { try { return JSON.parse(readFileSync(dosya, 'utf8')); } catch { return yoksa; } };
/** Dağıtımdan sonra Google bir süre eski sürümle de yanıt verir: beklenen sürüm aranır */
const calisiyor = (metin, surum) => metin.includes(`kapısı çalışıyor (sürüm ${surum})`) && !metin.includes('izinleri eksik');

/** clasp(args, dizin) → JSON · giris(dizin) · bak(adres) → metin · ac(adres) · yaz(satır) · bekle(ms). Testte taklitleri verilir. @returns { adres, yeni } */
export async function kur({ kok, klasor, clasp, giris, bak, ac, yaz, bekle }) {
  const dizin = path.join(klasor, 'kapi');
  const betikDosyasi = path.join(dizin, '.clasp.json');
  const durumDosyasi = path.join(klasor, 'durum.json');
  mkdirSync(dizin, { recursive: true });

  yaz('1/4  Google hesabı');
  if (!clasp(['show-authorized-user'], dizin).loggedIn) {
    const d = path.join(klasor, 'giris');
    mkdirSync(d, { recursive: true });
    writeFileSync(path.join(d, '.clasp.json'), '{"scriptId":"yok"}');
    writeFileSync(path.join(d, 'appsscript.json'), JSON.stringify({ oauthScopes: IZINLER }));
    yaz('     SİZDE: açılan sayfada fotoğrafların duracağı Google hesabını seçin, bütün kutuları işaretleyip izin verin.');
    giris(d);
  }
  const kim = clasp(['show-authorized-user'], dizin);
  if (!kim.loggedIn) throw new Error('Google girişi tamamlanmadı.');
  yaz(`     ${kim.email || 'giriş yapıldı'}`);

  /** Hesapta Apps Script API kapalıysa ayar sayfasını açar, açılınca kendiliğinden sürer */
  const betikle = async (args) => {
    for (let i = 0; ; i++) {
      try { return clasp(args, dizin); } catch (e) {
        if (!/Apps Script API/i.test(e.message) || i >= 120) throw e;
        if (!i) { yaz('     SİZDE: açılan sayfada "Google Apps Script API" satırına girip düğmeyi açın. Gerisi kendiliğinden sürer.'); ac(API_AYARI); }
        await bekle(5000);
      }
    }
  };

  yaz('2/4  Betik');
  let betik = oku(betikDosyasi, {}).scriptId;
  if (!betik) {
    // İkinci betik açılmaz: Drive izni betiğe bağlıdır, yenisi eskisinin yüklediği fotoğrafları göremez
    const olan = clasp(['list-scripts'], dizin).filter((b) => b.name === AD);
    if (olan.length > 1) throw new Error(`Google hesabında birden çok "${AD}" var. Kullanılmayanları https://script.google.com adresinde silip çöp kutusundan da çıkarın.`);
    betik = olan.length ? olan[0].id : (await betikle(['create-script', '--title', AD])).scriptId;
    writeFileSync(betikDosyasi, JSON.stringify({ scriptId: betik }));
    yaz(olan.length ? '     var olan betik kullanılıyor' : '     açıldı');
  }
  const kaynak = ['Kod.gs', 'appsscript.json'].map((d) => path.join(kok, 'kapi', d));
  for (const d of readdirSync(dizin)) if (!d.startsWith('.')) rmSync(path.join(dizin, d), { recursive: true });
  for (const d of kaynak) cpSync(d, path.join(dizin, path.basename(d)));

  yaz('3/4  Dağıtım');
  const ozet = createHash('sha256').update(kaynak.map((d) => readFileSync(d, 'utf8').replace(/\r\n/g, '\n')).join('\0')).digest('hex');
  const ayarDosyasi = path.join(kok, 'js/ayar.js');
  const ayar = readFileSync(ayarDosyasi, 'utf8');
  const eskiAdres = /KAPI = '([^']*)'/.exec(ayar)[1];
  const dagitimlar = (await betikle(['list-deployments'])).filter((d) => d.versionNumber);
  let dagitim = (dagitimlar.find((d) => eskiAdres.includes(`/${d.deploymentId}/`)) || dagitimlar[0] || {}).deploymentId;
  if (eskiAdres && !eskiAdres.includes(`/${dagitim}/`)) throw new Error('Uygulamadaki kapı bu Google hesabında değil. Kapıyı kuran hesapla girin: önce ' + path.join(klasor, 'google.json') + ' dosyasını silin.');
  if (dagitim && oku(durumDosyasi, {}).ozet === ozet) yaz('     güncel');
  else {
    await betikle(['push', '--force']);
    dagitim = (await betikle(['create-deployment', '--description', AD, ...(dagitim ? ['--deploymentId', dagitim] : [])])).deploymentId;
    writeFileSync(durumDosyasi, JSON.stringify({ ozet }));
    yaz('     dağıtıldı');
  }
  const adres = `https://script.google.com/macros/s/${dagitim}/exec`;

  yaz('4/4  İzin');
  const surum = /const SURUM = (\d+);/.exec(readFileSync(kaynak[0], 'utf8'))[1];
  let acik = false;
  for (let i = 0; i < 20 && !acik; i++) {
    if (i) await bekle(3000);
    const metin = await bak(adres);
    acik = calisiyor(metin, surum);
    if (metin.includes('izinleri eksik') || (i >= 2 && !metin.includes('kapısı çalışıyor'))) break; // izin gerekiyor, beklemek çözmez
  }
  if (!acik) {
    yaz(`     SİZDE: açılan düzenleyicide üstteki Çalıştır'a basın, "İzinleri incele" deyip ${kim.email || 'aynı hesabı'} seçin.`);
    yaz('            Google uygulamayı doğrulamadığını söylerse: Gelişmiş → Dolfin Proje Kapısı\'na git. Bütün kutuları işaretleyip izin verin.');
    ac(`https://script.google.com/home/projects/${betik}/edit`);
    for (let i = 0; i < 180 && !acik; i++) { await bekle(5000); acik = calisiyor(await bak(adres), surum); }
    if (!acik) throw new Error('Kapı henüz yanıt vermiyor. İzni verdikten sonra aynı komutu yeniden çalıştırın.');
  }
  yaz('     kapı çalışıyor');
  if (adres !== eskiAdres) writeFileSync(ayarDosyasi, ayar.replace(/KAPI = '[^']*'/, `KAPI = '${adres}'`));
  return { adres, yeni: adres !== eskiAdres };
}

/* ── Gerçek araçlar ── */

function claspKur() {
  const paket = path.join(KLASOR, 'node_modules/@google/clasp');
  if (oku(path.join(paket, 'package.json'), {}).version !== CLASP) {
    console.log('Google\'ın aracı (clasp) indiriliyor…');
    mkdirSync(KLASOR, { recursive: true });
    writeFileSync(path.join(KLASOR, 'package.json'), '{"private":true}');
    const y = spawnSync(`npm install @google/clasp@${CLASP} --save-exact --ignore-scripts --no-audit --no-fund --loglevel=error`, { cwd: KLASOR, shell: true, stdio: 'inherit' });
    if (y.status) throw new Error('clasp indirilemedi. İnterneti denetleyip yeniden deneyin.');
  }
  return path.join(paket, 'build/src/index.js');
}

function ac(adres) {
  console.log(`     ${adres}`);
  const [komut, ...a] = { win32: ['cmd', '/c', 'start', ''], darwin: ['open'] }[process.platform] || ['xdg-open'];
  spawnSync(komut, [...a, adres], { stdio: 'ignore' });
}

async function calistir() {
  const program = claspKur();
  const kok = path.resolve(import.meta.dirname, '..');
  const git = (...a) => spawnSync('git', a, { cwd: kok, encoding: 'utf8' }).stdout.trim();
  const temizdi = !git('status', '--porcelain') && git('branch', '--show-current') === 'main';
  const oturum = ['--auth', path.join(KLASOR, 'google.json')];
  const { yeni } = await kur({
    kok,
    klasor: KLASOR,
    clasp(args, cwd) {
      const y = spawnSync(process.execPath, [program, ...oturum, '--json', ...args], { cwd, encoding: 'utf8', timeout: 120000 });
      if (y.status) throw new Error((y.stderr || y.stdout || 'clasp yanıt vermedi').trim());
      return JSON.parse(y.stdout);
    },
    giris(cwd) {
      const y = spawnSync(process.execPath, [program, ...oturum, 'login', '--use-project-scopes'], { cwd, stdio: ['ignore', 'inherit', 'inherit'], timeout: 15 * 60000 });
      if (y.status !== 0) throw new Error('Google girişi tamamlanmadı. Komutu yeniden çalıştırın.');
    },
    bak: (adres) => fetch(adres, { signal: AbortSignal.timeout(20000) }).then((y) => y.text()).catch(() => ''),
    ac,
    yaz: console.log,
    bekle: (ms) => new Promise((r) => { setTimeout(r, ms); })
  });
  if (!yeni) { console.log('\nKapı güncel.'); return; }
  if (!temizdi) { console.log('\nKapının adresi js/ayar.js\'e yazıldı. Yayınlanmamış başka değişiklikler var, hepsini birlikte yayınlayın: node araclar/yayinla.js "Kapı bağlandı"'); return; }
  console.log('\nUygulama yayınlanıyor…');
  if (spawnSync(process.execPath, ['araclar/yayinla.js', 'Kapı bağlandı'], { cwd: kok, stdio: 'inherit' }).status) { process.exitCode = 1; return; }
  console.log('\nSİZDE: açılan uygulamaya aynı Gmail ile girin. GitHub anahtarı penceresi kendiliğinden açılır, sonra Kişiler\'den ekibi ekleyin.');
  ac(UYGULAMA);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) calistir().catch((e) => { console.error(`\nKurulum durdu: ${e.message}`); process.exitCode = 1; });
export const kurulu = () => existsSync(path.join(KLASOR, 'kapi/.clasp.json'));
