/* Gerçek kayıtların deneme kopyası (araclar/sunucu.js --gercek, dene-gercek.cmd). Yan klasördeki gizli veri deposunu yalnız OKUR:
   ne depoya ne Google'a bir şey yazılır, kopya da dosyaya kaydedilmez; tarayıcıya /__gercek adresinden gider, orada durur. */

import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { sade } from '../js/cekirdek.js';

const YER = process.env.DOLFIN_VERI || path.resolve(import.meta.dirname, '../../DolfinProje-veri');
const DAL = 'origin/main';
const EKIP = 'ekip-listesi';

const git = (yer, ...arg) => new Promise((tamam, olmadi) => {
  // Parola sormaz, pencere açmaz: internet ya da izin yoksa bilgisayardaki son hali kullanılır
  execFile('git', ['-C', yer, ...arg], { timeout: 15000, maxBuffer: 1 << 26, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } }, (e, cikan) => (e ? olmadi(e) : tamam(cikan)));
});

/** @returns Map: yol → Buffer */
async function dosyalariOku(yer) {
  const liste = (await git(yer, 'ls-tree', '-r', '-z', DAL, 'projeler', 'kucuk')).split('\0').filter(Boolean).map((s) => { const [bilgi, yol] = s.split('\t'); return { yol, sha: bilgi.split(' ')[2] }; });
  const hepsi = await new Promise((tamam, olmadi) => {
    const s = spawn('git', ['-C', yer, 'cat-file', '--batch'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const parcalar = [];
    s.stdout.on('data', (p) => parcalar.push(p));
    s.on('error', olmadi);
    s.on('close', (kod) => (kod ? olmadi(new Error(`git cat-file: ${kod}`)) : tamam(Buffer.concat(parcalar))));
    s.stdin.end(liste.map((d) => `${d.sha}\n`).join(''));
  });
  let yer2 = 0;
  return new Map(liste.map(({ yol }) => {
    const satirSonu = hepsi.indexOf(10, yer2);
    const boy = Number(hepsi.toString('latin1', yer2, satirSonu).split(' ')[2]);
    yer2 = satirSonu + 1 + boy + 1;
    return [yol, hepsi.subarray(satirSonu + 1, satirSonu + 1 + boy)];
  }));
}

/** Denemede herkesin yerine geçilebilsin: Gmail adresi eklenmemiş üyeye yalnız bu kopyada geçerli uydurma adres verilir */
function kisileriKur(ekip) {
  const uyeler = ((ekip && ekip.uyeler) || []).filter((u) => !u.silindi);
  const sahip = uyeler.find((u) => u.hesap);
  const kullanilan = new Set(uyeler.map((u) => u.hesap).filter(Boolean));
  for (const u of uyeler) {
    if (u.hesap) continue;
    const kok = sade(u.ad).replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'kisi';
    let adres = `${kok}@example.com`;
    for (let i = 2; kullanilan.has(adres); i += 1) adres = `${kok}${i}@example.com`;
    kullanilan.add(adres);
    u.hesap = adres;
  }
  const kisi = (u, y) => ({ e: u.hesap, a: u.ad, y });
  return [sahip ? { ...kisi(sahip, 'yonetici'), sahip: true } : { e: 'yonetici@example.com', a: 'Yönetici', y: 'yonetici', sahip: true },
    ...uyeler.filter((u) => u !== sahip).map((u) => kisi(u, 'yazar'))];
}

const taze = new Map(); // klasör → süren tazeleme: aynı anda açılan iki sayfa birbirinin kilidine takılmasın
function sonHaliniAl(yer) {
  if (!taze.has(yer)) {
    taze.set(yer, git(yer, 'fetch', '--quiet', 'origin').catch(() => console.log('Kayıtların son hali internetten alınamadı, bu bilgisayardaki kopya kullanılıyor.')).finally(() => taze.delete(yer)));
  }
  return taze.get(yer);
}

/** @returns { tarih, geriGelen, kisiler, projeler, dosyalar: [{ yol, veri (base64) }] }; js/testmodu.js okur */
export async function gercekKopya({ yer = YER, tazele = true } = {}) {
  if (!existsSync(path.join(yer, '.git'))) throw new Error(`Gerçek kayıtların klasörü bulunamadı: ${yer}`);
  if (tazele) await sonHaliniAl(yer);
  const [tarih, okunan] = await Promise.all([git(yer, 'log', '-1', '--format=%cI', DAL), dosyalariOku(yer)]);
  const projeler = [];
  const dosyalar = [];
  for (const [yol, veri] of okunan) {
    if (/^projeler\/[^/]+\.json$/.test(yol)) projeler.push(JSON.parse(veri.toString()));
    const k = yol.match(/^kucuk\/([^/]+)\/([^/]+)\.jpg$/);
    if (k) dosyalar.push({ yol: `kucuk/${k[1]}/${k[2]}`, veri: veri.toString('base64') });
  }
  const kisiler = kisileriKur(projeler.find((p) => p.id === EKIP));
  // Süren proje kalmadıysa denenecek bir şey olsun: silinmişler yalnız bu kopyada geri gelir
  const asil = projeler.filter((p) => p.id !== EKIP);
  const silinen = asil.every((p) => p.silindi) ? asil : [];
  for (const p of silinen) p.silindi = false;
  return { tarih: tarih.trim(), geriGelen: silinen.map((p) => p.seriNo), kisiler, projeler, dosyalar };
}
