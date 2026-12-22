/* Geliştirme sunucusu:  node araclar/sunucu.js
   http://localhost:8370/?test  test modu (örnek veri)
   http://localhost:8370/       gerçek kapi/Kod.gs, taklit Google ve GitHub üzerinde; giriş kodu bu pencerede yazar
   Dosya kaydedilince açık sayfa yenilenir (yalnız CSS değiştiyse sayfa yenilenmeden). Yalnız bu bilgisayardan açılır. */

import http from 'node:http';
import { watch, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const KOK = path.resolve(import.meta.dirname, '..');
const TIP = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
const YENILE = `const k = new EventSource('/__olay');
let koptu = false;
k.onerror = () => { koptu = true; };
k.onopen = () => { if (koptu) location.reload(); };
k.onmessage = (e) => {
  if (e.data !== 'css') { location.reload(); return; }
  const l = document.querySelector('link[rel=stylesheet]');
  l.href = l.href.split('?')[0] + '?' + Date.now();
};`;

/** canli: dosya değişince yenile · kapi: taklit Google üzerinde gerçek Kod.gs (yoksa uygulama kapısız açılır). @returns { adres, kapat } */
export async function sunucu({ port = 0, canli = false, kapi = null } = {}) {
  const dinleyen = new Set();
  const s = http.createServer(async (istek, yanit) => {
    const { pathname } = new URL(istek.url, 'http://x');
    const ver = (tip, govde) => { yanit.writeHead(200, { 'Content-Type': `${tip}; charset=utf-8`, 'Cache-Control': 'no-cache' }); yanit.end(govde); };
    if (pathname === '/__olay') {
      yanit.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      yanit.write('retry: 500\n\n');
      dinleyen.add(yanit);
      istek.on('close', () => dinleyen.delete(yanit));
      return;
    }
    if (pathname === '/__yenile.js') { ver(TIP.js, YENILE); return; }
    if (pathname === '/__kapi' && kapi) {
      const parcalar = [];
      for await (const p of istek) parcalar.push(p);
      ver('application/json', kapi().doPost(Buffer.concat(parcalar).toString()));
      return;
    }
    if (pathname === '/js/ayar.js') { ver(TIP.js, `export const KAPI = '${kapi ? '/__kapi' : ''}';`); return; }
    const dosya = path.join(KOK, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    const gizli = path.relative(KOK, dosya).split(path.sep).some((p) => p.startsWith('.'));
    try {
      if (gizli) throw new Error('yok');
      let govde = await readFile(dosya);
      if (pathname === '/' && canli) govde = govde.toString().replace('</body>', '<script type="module" src="/__yenile.js"></script></body>');
      ver(TIP[path.extname(dosya).slice(1)] || 'application/octet-stream', govde);
    } catch { yanit.writeHead(404); yanit.end(); }
  });
  await new Promise((tamam, olmadi) => { s.once('error', olmadi); s.listen(port, '127.0.0.1', tamam); });
  return {
    adres: `http://localhost:${s.address().port}/`,
    duyur: (ne) => { for (const y of dinleyen) y.write(`data: ${ne}\n\n`); },
    kapat: () => { s.closeAllConnections(); s.close(); }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { sahteKapi } = await import(pathToFileURL(path.join(KOK, 'test/sahte-google.js')));
  const SAHIP = 'yonetici@example.com';
  const kur = () => {
    const k = sahteKapi({ sahip: SAHIP, kaynak: readFileSync(path.join(KOK, 'kapi/Kod.gs'), 'utf8') });
    k.kur();
    const doPost = k.doPost;
    k.doPost = (govde) => {
      const once = k.postalar.length;
      const y = doPost(govde);
      if (k.postalar.length > once) console.log(`Giriş kodu (${k.postalar.at(-1).to}): ${k.sonKod()}`);
      for (const satir of k.gunluk.splice(0)) console.log(`Kod.gs: ${satir}`);
      return y;
    };
    return k;
  };
  let k = kur();
  const s = await sunucu({ port: Number(process.env.PORT) || 8370, canli: true, kapi: () => k }).catch((e) => {
    console.error(e.code === 'EADDRINUSE' ? 'Sunucu zaten açık: http://localhost:8370/?test' : e);
    process.exit(1);
  });
  let saat = null;
  const degisen = new Set();
  watch(KOK, { recursive: true }, (olay, ad) => {
    if (!ad || !/^(index\.html|sw\.js|manifest\.webmanifest|(js|css|assets|kapi)[\\/].+)$/.test(ad)) return;
    degisen.add(ad);
    clearTimeout(saat);
    saat = setTimeout(() => {
      const l = [...degisen];
      degisen.clear();
      if (l.some((a) => a.endsWith('Kod.gs'))) {
        try { k = kur(); console.log('Kod.gs yeniden yüklendi (veri sıfırlandı, yeniden giriş gerekir)'); } catch (e) { console.error(`Kod.gs çalışmadı: ${e.message}`); }
      }
      console.log(`Değişti: ${l.join(', ')}`);
      s.duyur(l.every((a) => a.endsWith('.css')) ? 'css' : 'hepsi');
    }, 120);
  });
  console.log(`Test modu (örnek veri):  ${s.adres}?test\nGerçek Kod.gs ile:       ${s.adres}   giriş: ${SAHIP}, kod bu pencerede yazar\nDurdurmak için Ctrl+C`);
  if (!process.env.CI && !process.argv.includes('--acma') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', `${s.adres}?test`], { stdio: 'ignore' });
}
