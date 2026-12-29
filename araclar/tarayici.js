/* Görünmez Chrome ya da Edge'i paket kurmadan yönetir (Chrome DevTools protokolü) */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ADAYLAR = [
  process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];
export const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

/** YAVAS=6: işlemciyi altıda bire düşürür; GitHub'ın yavaş makinesinde çıkan hatayı burada yakalamak için.
    once: sayfanın kendi kodundan önce çalışacak betik · ek: tarayıcıya verilecek ek seçenekler · gorunur: ekran dışında gerçek pencere (konuşma tanıma görünmezde çalışmaz) */
export async function tarayici({ en, boy, telefon = false, once = '', ek = [], gorunur = false }) {
  const program = ADAYLAR.find((a) => a && existsSync(a));
  if (!program) throw new Error('Chrome ya da Edge bulunamadı (CHROME değişkeniyle yolu verilebilir)');
  const klasor = mkdtempSync(path.join(tmpdir(), 'dolfin-ekran-'));
  const surec = spawn(program, [gorunur ? '--window-position=-3000,0' : '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${klasor}`, '--no-first-run', '--hide-scrollbars', ...ek, ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const kapi = await new Promise((tamam, olmadi) => {
    let metin = '';
    const saat = setTimeout(() => olmadi(new Error('Tarayıcı açılmadı')), 20000);
    surec.stderr.on('data', (d) => {
      metin += d;
      const m = metin.match(/ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(saat); tamam(m[1]); }
    });
    surec.on('error', olmadi);
  });
  let hedef;
  for (let i = 0; i < 50 && !hedef; i += 1) {
    hedef = (await (await fetch(`http://127.0.0.1:${kapi}/json`)).json()).find((t) => t.type === 'page');
    if (!hedef) await bekle(100);
  }
  const ws = new WebSocket(hedef.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let no = 0;
  const bekleyen = new Map();
  const hatalar = [];
  const g = (method, params = {}) => new Promise((tamam, olmadi) => { no += 1; bekleyen.set(no, { tamam, olmadi }); ws.send(JSON.stringify({ id: no, method, params })); });
  const OLAY = {
    'Runtime.exceptionThrown': (p) => hatalar.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text),
    'Runtime.consoleAPICalled': (p) => { if (p.type === 'error') hatalar.push(p.args.map((a) => a.description || a.value).join(' ')); },
    'Log.entryAdded': (p) => { if (p.entry.level === 'error') hatalar.push(`${p.entry.text} ${p.entry.url || ''}`); },
    'Page.javascriptDialogOpening': () => g('Page.handleJavaScriptDialog', { accept: true })
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (!m.id) { OLAY[m.method]?.(m.params); return; }
    const b = bekleyen.get(m.id);
    bekleyen.delete(m.id);
    if (m.error) b.olmadi(new Error(m.error.message)); else b.tamam(m.result);
  };
  for (const a of ['Page', 'Runtime', 'Log']) await g(`${a}.enable`);
  if (process.env.YAVAS) await g('Emulation.setCPUThrottlingRate', { rate: Number(process.env.YAVAS) });
  if (once) await g('Page.addScriptToEvaluateOnNewDocument', { source: once });
  await g('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: 1, mobile: telefon });
  await g('Emulation.setTouchEmulationEnabled', { enabled: telefon });
  await g('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); // görüntü animasyonun ortasında çekilmesin

  const js = async (kod) => {
    const y = await g('Runtime.evaluate', { expression: `(async () => { ${kod} })()`, awaitPromise: true, returnByValue: true });
    if (y.exceptionDetails) throw new Error(y.exceptionDetails.exception?.description || y.exceptionDetails.text);
    return y.result.value;
  };
  /** Koşul gerçekleşene kadar bekler; gerçekleşmezse ne beklendiğini söyler */
  async function olana(kosul, ne = kosul) {
    const son = Date.now() + 10000;
    // Sayfa o sırada yenileniyorsa sorgu düşer, yeniden sorulur
    while (!(await js(`return !!(${kosul})`).catch(() => false))) {
      if (Date.now() > son) throw new Error(`Beklenen olmadı: ${ne}`);
      await bekle(50);
    }
  }
  return {
    g, js, olana, hatalar,
    git: (adres) => g('Page.navigate', { url: adres }),
    async tikla(secici) {
      const s = JSON.stringify(secici);
      await olana(`document.querySelector(${s})`, secici);
      await js(`const e = document.querySelector(${s}); e.focus(); e.click();`);
    },
    yaz: (metin) => g('Input.insertText', { text: metin }),
    async enter() { for (const type of ['keyDown', 'keyUp']) await g('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined }); },
    async esc() { for (const type of ['keyDown', 'keyUp']) await g('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); },
    resim: async (butunSayfa = true) => Buffer.from((await g('Page.captureScreenshot', { format: 'png', captureBeyondViewport: butunSayfa })).data, 'base64'),
    pdf: async () => Buffer.from((await g('Page.printToPDF', { preferCSSPageSize: true, printBackground: true })).data, 'base64'),
    async kapat() {
      const bitti = new Promise((r) => { surec.once('exit', r); });
      await Promise.race([g('Browser.close').catch(() => {}), bekle(2000)]);
      await Promise.race([bitti, bekle(3000)]);
      surec.kill();
      try { rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* geçici klasör, kalabilir */ }
    }
  };
}
