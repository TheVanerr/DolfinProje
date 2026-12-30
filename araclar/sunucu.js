/* Geliştirme sunucusu:  node araclar/sunucu.js          tarayıcıda test modunu açar (--acma: açmaz)
                         node araclar/sunucu.js --gizli  gizli pencerede açar, kapanınca denenenler silinir (dene.cmd bunu çağırır)
                         node araclar/sunucu.js --gercek  gerçek kayıtların kopyasıyla açar, denenenler tarayıcıda kalır (dene-gercek.cmd)
   http://localhost:8370/?test  test modu (örnek veri)
   http://localhost:8370/?test=gercek  gerçek kayıtların kopyası (araclar/gercek.js); hiçbir yere yazılmaz
   http://localhost:8370/       gerçek kapi/Kod.gs, taklit Google ve GitHub üzerinde; giriş kodu bu pencerede yazar
   Dosya kaydedilince açık sayfa yenilenir (yalnız CSS değiştiyse sayfa yenilenmeden). Yalnız bu bilgisayardan açılır. */

import http from 'node:http';
import { watch, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const KOK = path.resolve(import.meta.dirname, '..');
const TIP = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const YENILE = `const k = new EventSource('/__olay');
let koptu = false;
k.onerror = () => { koptu = true; };
k.onopen = () => { if (koptu) location.reload(); };
k.onmessage = (e) => {
  if (e.data !== 'css') { location.reload(); return; }
  const l = document.querySelector('link[rel=stylesheet]');
  l.href = l.href.split('?')[0] + '?' + Date.now();
};`;

/** canli: dosya değişince yenile · kapi: taklit Google üzerinde gerçek Kod.gs (yoksa uygulama kapısız açılır) · gercek: gerçek kayıtların kopyasını veren işlev. @returns { adres, kapat } */
export async function sunucu({ port = 0, canli = false, kapi = null, gercek = null } = {}) {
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
    if (pathname === '/__gercek' && gercek) {
      // Müşteri kaydıdır: yalnız bu bilgisayardaki uygulamanın kendisine verilir, başka bir sitenin isteğine değil
      if (!/^(localhost|127\.0\.0\.1):\d+$/.test(istek.headers.host || '') || !['same-origin', undefined].includes(istek.headers['sec-fetch-site'])) { yanit.writeHead(403); yanit.end(); return; }
      try { ver('application/json', JSON.stringify(await gercek())); } catch (e) { console.error(e.message); yanit.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); yanit.end(e.message); }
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
  const gizli = process.argv.includes('--gizli');
  const deneme = process.argv.includes('--gercek');
  const acilis = deneme ? '?test=gercek' : '?test';
  /** Gizli pencerede her açılış örnek veriyle başlar, tarayıcıda bir şey kalmaz */
  const ac = (adres) => new Promise((tamam) => {
    if (process.env.CI || process.argv.includes('--acma') || process.platform !== 'win32') { tamam(); return; }
    spawn('cmd', ['/c', 'start', '', ...(gizli ? ['msedge', '--inprivate'] : []), adres], { stdio: 'ignore' }).on('close', tamam);
  });
  const { gercekKopya } = await import('./gercek.js');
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
  const port = Number(process.env.PORT) || 8370;
  const s = await sunucu({ port, canli: true, kapi: () => k, gercek: gercekKopya }).catch(async (e) => {
    const acik = e.code === 'EADDRINUSE';
    console.error(acik ? `Sunucu zaten açık: http://localhost:${port}/${acilis}` : e);
    if (acik && (gizli || deneme)) await ac(`http://localhost:${port}/${acilis}`);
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
  console.log(deneme
    ? `Gerçek kayıtların kopyası tarayıcıda açıldı: ${s.adres}${acilis}\nYazdıklarınız bu tarayıcıda kalır; asıl kayıtlara, git'e ve Google'a hiçbir şey gitmez.\nBitince bu siyah pencereyi kapatın.`
    : gizli
    ? 'Test modu gizli pencerede açıldı. Gerçek kayıtlara dokunmaz, pencere kapanınca denedikleriniz silinir.\nBitince bu siyah pencereyi de kapatın.'
    : `Test modu (örnek veri):  ${s.adres}?test\nGerçek Kod.gs ile:       ${s.adres}   giriş: ${SAHIP}, kod bu pencerede yazar\nDurdurmak için Ctrl+C`);
  ac(`${s.adres}${acilis}`);
}
