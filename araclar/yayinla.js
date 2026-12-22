/* Yayınlama:   node araclar/yayinla.js "ne değişti"
   Denetleme:   node araclar/yayinla.js --denetle      hiçbir şey göndermez
   Geri alma:   node araclar/yayinla.js --geri         son yayını geri alır ve yayınlar
   Testler ya da ekran denetimi geçmezse, değişikliklerde anahtar ya da gerçek adres varsa hiçbir şey gönderilmez. */

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { kurulu } from './kur.js';

const KOK = path.resolve(import.meta.dirname, '..');
const CANLI = 'https://thevanerr.github.io/DolfinProje/js/surum.js';
const SURUM_DOSYASI = path.join(KOK, 'js/surum.js');
const git = (...a) => execFileSync('git', a, { cwd: KOK, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
const dur = (mesaj) => { console.error(`\nYayınlanmadı: ${mesaj}`); process.exit(1); };

function calistir(ad, ...a) {
  return new Promise((tamam) => {
    const s = spawn(process.execPath, a, { cwd: KOK });
    let metin = '';
    for (const k of [s.stdout, s.stderr]) k.on('data', (d) => { metin += d; });
    s.on('close', (kod) => { console.log(`${kod ? '✖' : '✔'} ${ad}`); tamam({ kod, metin }); });
  });
}
async function denetle() {
  console.log('Denetleniyor…');
  const sonuclar = await Promise.all([calistir('Testler', '--test'), calistir('Ekran denetimi', 'araclar/ekran.js')]);
  for (const s of sonuclar) if (s.kod) console.log(s.metin.split('\n').filter((l) => !/^✔/.test(l)).join('\n'));
  return sonuclar.every((s) => !s.kod);
}

/** Depo herkese açık: eklenen satırlarda anahtar ya da uydurma olmayan e-posta adresi varsa söyler */
function sizinti() {
  const satirlar = git('diff', '--cached', '-U0', '--no-color').split('\n');
  const bulunan = [];
  let dosya = '';
  for (const s of satirlar) {
    if (s.startsWith('+++ ')) { dosya = s.slice(6); continue; }
    if (!s.startsWith('+')) continue;
    if (/(github_pat_|gh[pousr]_)(?!iyi)[A-Za-z0-9_]{20,}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(s)) bulunan.push(`${dosya}: erişim anahtarı`);
    for (const [adres] of s.replace(/\\[nrt]/g, ' ').matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
      if (!/@example\.(com|org)$/i.test(adres) && !/^(adiniz|adres\d*|ad|ad\.soyad|adsoyad)@gmail\.com$/i.test(adres)) bulunan.push(`${dosya}: ${adres}`);
    }
  }
  return [...new Set(bulunan)];
}

function surumYaz() {
  const d = new Date();
  const iki = (n) => String(n).padStart(2, '0');
  const surum = `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())} ${iki(d.getHours())}:${iki(d.getMinutes())}:${iki(d.getSeconds())}`;
  writeFileSync(SURUM_DOSYASI, readFileSync(SURUM_DOSYASI, 'utf8').replace(/SURUM = '[^']*'/, `SURUM = '${surum}'`));
  return surum;
}

async function yayindaMi(surum) {
  process.stdout.write('GitHub Pages bekleniyor');
  for (const son = Date.now() + 5 * 60000; Date.now() < son;) {
    const metin = await fetch(`${CANLI}?${Date.now()}`, { cache: 'no-store' }).then((y) => y.text()).catch(() => '');
    if (metin.includes(`'${surum}'`)) return true;
    process.stdout.write('.');
    await new Promise((r) => { setTimeout(r, 5000); });
  }
  return false;
}

const [ilk] = process.argv.slice(2);
if (ilk === '--denetle') process.exit((await denetle()) ? 0 : 1);
const geri = ilk === '--geri';
if (!geri && (!ilk || ilk.startsWith('--'))) dur('ne değiştiğini yazın, ör. node araclar/yayinla.js "Tutanağa imza alanı eklendi"');
if (git('branch', '--show-current') !== 'main') dur('main dalında değilsiniz.');
git('fetch', '-q', 'origin', 'main');
if (Number(git('rev-list', '--count', 'HEAD..origin/main'))) dur('GitHub\'da bu bilgisayarda olmayan değişiklik var. Önce: git pull --rebase');
const degisen = git('status', '--porcelain');

let mesaj = ilk;
if (geri) {
  if (degisen) dur('Yayınlanmamış değişiklikler var, geri almadan önce onları yayınlayın ya da saklayın.');
  mesaj = `Geri alındı: ${git('log', '-1', '--format=%s')}`;
  try { git('revert', '--no-commit', 'HEAD'); } catch (e) { try { git('revert', '--abort'); } catch { /* başlamamış */ } dur(`geri alınamadı: ${e.stderr || e.message}`); }
} else if (!degisen && !Number(git('rev-list', '--count', 'origin/main..HEAD'))) dur('değişiklik yok.');

if (!(await denetle())) {
  if (geri) git('reset', '--hard', '-q', 'HEAD'); // çalışma alanı başta temizdi: yalnız geri alma denemesi silinir
  dur('denetim geçmedi.');
}
if (degisen || geri) {
  git('add', '-A');
  const s = sizinti();
  if (s.length) { git('reset', '-q'); dur(`depo herkese açık, şunlar gönderilmemeli:\n- ${s.join('\n- ')}`); }
}
const surum = surumYaz();
git('add', '-A');
console.log(git('diff', '--cached', '--stat'));
try { git('commit', '-q', '-m', mesaj); } catch (e) { git('reset', '-q'); dur(`commit yapılamadı: ${e.stderr || e.message}`); }
const kapiDegisti = git('diff', '--name-only', 'origin/main', 'HEAD').split('\n').some((d) => d === 'kapi/Kod.gs' || d === 'kapi/appsscript.json');
try { git('push', '-q', 'origin', 'main'); } catch (e) { dur(`gönderilemedi, kayıt bu bilgisayarda duruyor; aynı komutla yeniden deneyin.\n${e.stderr || e.message}`); }
console.log((await yayindaMi(surum)) ? `\nYayında: ${surum}\nTest modu: https://thevanerr.github.io/DolfinProje/?test` : '\nGönderildi, ama 5 dakikada yayına çıkmadı. Bakın: https://github.com/TheVanerr/DolfinProje/actions');
if (kapiDegisti && kurulu()) {
  console.log('\nkapi/ değişti, Google\'daki kapı da güncelleniyor.');
  process.exitCode = spawnSync(process.execPath, ['araclar/kur.js'], { cwd: KOK, stdio: 'inherit' }).status;
} else if (kapiDegisti) console.log('\nDİKKAT: kapi/ değişti. Kapı bu bilgisayardan kurulmadıysa Google\'da da yeni sürüm dağıtın: kapi/KURULUM.md, "Elle güncelleme".');
