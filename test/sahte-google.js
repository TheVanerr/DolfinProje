/* Kapıyı (kapi/Kod.gs) Google olmadan çalıştırır: Apps Script hizmetleri, GitHub ve Drive bellekte taklit edilir.
   Taklit, gerçeğin kapıyı bozabilecek kurallarını uygular: baytlar imzalıdır (-128…127), önbellek süreli ve
   yazıdır, kilit iç içe alınmaz, Drive parçaları 256 KB'nin katıdır, dal yalnız ileri gider, verilmemiş izin hata olur. */
import vm from 'node:vm';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const KAYNAK = readFileSync(new URL('../kapi/Kod.gs', import.meta.url), 'utf8');
const imzali = (b) => Array.from(b, (x) => (x << 24) >> 24);
const tampon = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.map((x) => x & 255)));
const json = (veri, status = 200, headers = {}) => ({ status, headers, body: Buffer.from(JSON.stringify(veri)) });
export const gitSha = (bayt) => createHash('sha1').update(`blob ${bayt.length}\0`).update(bayt).digest('hex');
const sha256 = (bayt) => createHash('sha256').update(bayt).digest('hex');

/* ── GitHub: kapının kullandığı uçlar ── */

export function sahteGithub({ gizli = true, anahtar = 'github_pat_iyiiyiiyiiyiiyiiyiiyi', yazma = true } = {}) {
  const bloblar = new Map();
  const agaclar = new Map();
  const commitler = new Map();
  const g = { gizli, anahtar, yazma, bitis: '2027-12-01 09:00:00 UTC', kopuk: false, geride: '', olay: null, istekler: [] };
  const agacYaz = (yollar) => {
    const sirali = Object.fromEntries(Object.entries(yollar).sort(([a], [b]) => (a < b ? -1 : 1)));
    const sha = createHash('sha1').update(JSON.stringify(sirali)).digest('hex');
    agaclar.set(sha, sirali);
    return sha;
  };
  const blobYaz = (bayt) => { const sha = gitSha(bayt); bloblar.set(sha, bayt); return sha; };
  const commitYaz = (c) => { const sha = createHash('sha1').update(JSON.stringify(c) + commitler.size).digest('hex'); commitler.set(sha, c); return sha; };
  g.bas = commitYaz({ tree: agacYaz({ 'README.md': blobYaz(Buffer.from('veri')) }), parents: [], message: 'ilk' });

  g.dosyalar = () => agaclar.get(commitler.get(g.bas).tree);
  g.oku = (yol) => { const sha = g.dosyalar()[yol]; return sha ? bloblar.get(sha) : null; };
  g.proje = (id) => JSON.parse(g.oku(`projeler/${id}.json`).toString());
  g.commitler = () => { const l = []; for (let c = g.bas; c; c = commitler.get(c).parents[0]) l.push(commitler.get(c)); return l; };
  /** Kapının dışından bir değişiklik (ör. GitHub sitesinden) */
  g.disaridan = (yol, icerik) => {
    const yollar = { ...g.dosyalar() };
    if (icerik === null) delete yollar[yol]; else yollar[yol] = blobYaz(Buffer.from(icerik));
    g.bas = commitYaz({ tree: agacYaz(yollar), parents: [g.bas], message: 'dışarıdan' });
  };

  g.iste = (yontem, url, basliklar, govde) => {
    if (g.kopuk) throw new Error('Address unavailable: https://api.github.com');
    const u = new URL(url);
    const yol = decodeURIComponent(u.pathname).replace(/^\/repos\/[^/]+\/[^/]+/, '');
    const v = govde ? JSON.parse(govde.toString()) : null;
    g.istekler.push(`${yontem} ${yol}`);
    const ozel = g.olay && g.olay(yontem, yol, v);
    if (ozel) return ozel;
    if (basliklar.Authorization !== `Bearer ${g.anahtar}`) return json({ message: 'Bad credentials' }, 401);
    const ham = basliklar.Accept.includes('raw');
    const ek = { 'GitHub-Authentication-Token-Expiration': g.bitis };
    const blob = (sha) => (bloblar.has(sha) ? { status: 200, headers: ek, body: bloblar.get(sha) } : yok());
    const commit = (ref) => (ref === g.geride ? null : commitler.get(ref === 'main' ? g.bas : ref)); // geride: okuma sunucusuna henüz ulaşmamış commit
    const yok = (message = 'Not Found') => json({ message, status: '404' }, 404);
    if (yontem !== 'get' && !g.yazma) return json({ message: 'Resource not accessible by personal access token' }, 403);
    if (yontem === 'get') {
      if (yol === '') return json({ private: g.gizli }, 200, ek);
      if (yol === '/branches/main') return json({ commit: { sha: g.bas, commit: { tree: { sha: commitler.get(g.bas).tree } } } }, 200, ek);
      if (yol.startsWith('/git/blobs/') && ham) return blob(yol.slice(11));
      if (yol.startsWith('/git/trees/')) {
        const [ref, klasor] = yol.slice(11).split(':');
        const icinde = Object.entries(commit(ref) ? agaclar.get(commit(ref).tree) : {}).filter(([y]) => y.startsWith(`${klasor}/`));
        return icinde.length ? json({ truncated: false, tree: icinde.map(([y, sha]) => ({ path: y.slice(klasor.length + 1), sha, type: 'blob' })) }) : yok();
      }
      if (yol === '/commits') {
        const dosya = u.searchParams.get('path');
        const icerik = (sha) => (sha ? agaclar.get(commitler.get(sha).tree)[dosya] : undefined);
        const l = [];
        for (let c = g.bas; c; [c] = commitler.get(c).parents) if (icerik(c) !== icerik(commitler.get(c).parents[0])) l.push({ sha: c });
        return json(l.slice(0, Number(u.searchParams.get('per_page'))));
      }
      if (yol.startsWith('/git/commits/')) return commit(yol.slice(13)) ? json({ sha: yol.slice(13) }) : yok();
      if (yol.startsWith('/contents/') && ham) {
        const ref = u.searchParams.get('ref');
        return commit(ref) ? blob(agaclar.get(commit(ref).tree)[yol.slice(10)]) : yok(`No commit found for the ref ${ref}`);
      }
    }
    if (yontem === 'post' && yol === '/git/blobs') return json({ sha: blobYaz(Buffer.from(v.content, v.encoding === 'base64' ? 'base64' : 'utf8')) }, 201);
    if (yontem === 'post' && yol === '/git/trees') {
      const yollar = { ...agaclar.get(v.base_tree) };
      for (const e of v.tree) {
        if (e.sha && !bloblar.has(e.sha)) return json({ message: 'tree.sha is not valid' }, 422);
        yollar[e.path] = e.sha || blobYaz(Buffer.from(e.content));
      }
      return json({ sha: agacYaz(yollar) }, 201);
    }
    if (yontem === 'post' && yol === '/git/commits') return json({ sha: commitYaz(v) }, 201);
    if (yontem === 'patch' && yol === '/git/refs/heads/main') {
      if (v.force || commitler.get(v.sha).parents[0] !== g.bas) return json({ message: 'Update is not a fast forward' }, 422);
      g.bas = v.sha;
      return json({});
    }
    throw new Error(`Taklit GitHub bu isteği bilmiyor: ${yontem} ${yol}`);
  };
  return g;
}

/* ── Google Drive ── */

export function sahteDrive() {
  const dosyalar = new Map();
  const oturumlar = new Map();
  const d = { dosyalar, kopuk: false, olay: null, istekler: [], aramaGeride: false, ozetVer: true, dolu: false, say: 0 };
  const yeniKimlik = () => `drv${String((d.say += 1)).padStart(12, '0')}`;
  const goster = (f, alanlar) => Object.fromEntries((alanlar || 'id').split(',').filter((a) => f[a] !== undefined && (a !== 'sha256Checksum' || d.ozetVer)).map((a) => [a, f[a]]));
  const yok = () => json({ error: { code: 404, message: 'File not found' } }, 404);
  /** Klasör/dosya yolları: "Dolfin Proje/1 ornek-a m/2026-… foto.jpg" */
  d.yollar = () => [...dosyalar.values()].filter((f) => f.veri && !f.trashed).map((f) => {
    const p = [f.name];
    for (let u = dosyalar.get(f.parents[0]); u; u = u.parents && dosyalar.get(u.parents[0])) p.unshift(u.name);
    return p.join('/');
  });

  d.iste = (yontem, url, b, govde) => {
    if (d.kopuk) throw new Error('Address unavailable: https://www.googleapis.com');
    const u = new URL(url);
    d.istekler.push(`${yontem} ${u.pathname}`);
    const ozel = d.olay && d.olay(yontem, u, b, govde);
    if (ozel) return ozel;
    if (u.pathname === '/upload/oturum') {
      const o = oturumlar.get(u.searchParams.get('id'));
      if (!o) return yok();
      const [, bas, son, toplam] = /^bytes (?:(\d+)-(\d+)|\*)\/(\d+)$/.exec(b['Content-Range']);
      if (Number(toplam) !== o.boyut) return json({ error: {} }, 400);
      if (bas !== undefined) {
        if (Number(bas) !== o.veri.length || Number(son) - Number(bas) + 1 !== govde.length) return json({ error: {} }, 400);
        if (Number(son) + 1 < o.boyut && govde.length % 262144) return json({ error: {} }, 400);
        o.veri = Buffer.concat([o.veri, govde]);
      }
      // 308'in durum başlığı yönlendirmeye benzer; ilk parçadan önce Range gelmez
      if (o.veri.length < o.boyut) return { status: 308, headers: o.veri.length ? { range: `bytes=0-${o.veri.length - 1}` } : {}, body: Buffer.alloc(0) };
      const f = { ...o.ust, id: yeniKimlik(), veri: o.veri, size: String(o.veri.length), sha256Checksum: sha256(o.veri), geride: d.aramaGeride };
      dosyalar.set(f.id, f);
      oturumlar.delete(u.searchParams.get('id'));
      return json(goster(f, o.alanlar));
    }
    if (b.Authorization !== 'Bearer drive-jetonu') return json({ error: { message: 'Invalid Credentials' } }, 401);
    if (yontem === 'post' && u.pathname === '/upload/drive/v3/files') {
      const ust = JSON.parse(govde.toString());
      if (d.dolu) return json({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403);
      if (!dosyalar.has(ust.parents[0])) return yok();
      const id = randomUUID();
      oturumlar.set(id, { ust, boyut: Number(b['X-Upload-Content-Length']), veri: Buffer.alloc(0), alanlar: u.searchParams.get('fields') });
      return { status: 200, headers: { Location: `https://www.googleapis.com/upload/oturum?id=${id}` }, body: Buffer.alloc(0) };
    }
    if (u.pathname === '/drive/v3/about') return json({ storageQuota: { limit: '16106127360', usage: '6442450944' } });
    const kimlik = (/^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname) || [])[1];
    const alanlar = u.searchParams.get('fields');
    if (!kimlik && yontem === 'get') {
      const [, ad, deger] = /^appProperties has \{ key='([a-z]+)' and value='([^']+)' \} and trashed=false$/.exec(u.searchParams.get('q'));
      const bulunan = [...dosyalar.values()].filter((f) => f.appProperties[ad] === deger && !f.trashed && !f.geride);
      return json({ files: bulunan.slice(0, 1).map((f) => goster(f, /^files\((.*)\)$/.exec(alanlar)[1])) });
    }
    if (!kimlik && yontem === 'post') {
      const f = { trashed: false, parents: ['kok'], ...JSON.parse(govde.toString()), id: yeniKimlik(), geride: d.aramaGeride };
      dosyalar.set(f.id, f);
      return json(goster(f, alanlar));
    }
    const f = dosyalar.get(kimlik);
    if (!f) return yok();
    if (yontem === 'delete') { dosyalar.delete(kimlik); return { status: 204, headers: {}, body: Buffer.alloc(0) }; }
    if (yontem === 'patch') { Object.assign(f, JSON.parse(govde.toString())); return json(goster(f, alanlar)); }
    if (u.searchParams.get('alt') === 'media') {
      const [, bas, son] = /^bytes=(\d+)-(\d+)$/.exec(b.Range);
      return { status: 206, headers: {}, body: f.veri.subarray(Number(bas), Number(son) + 1) };
    }
    return json(goster(f, alanlar));
  };
  return d;
}

/* ── Apps Script ── */

/* ── Tarayıcıların bildirim sunucuları ── */

export function sahteItme() {
  const i = { gelen: [], yanit: () => 201 };
  i.iste = (yontem, url, basliklar, govde) => { i.gelen.push({ url, basliklar, govde }); return { status: i.yanit(url), headers: {}, body: Buffer.alloc(0) }; };
  return i;
}

export function sahteKapi({ sahip = 'sahip@example.com', github = sahteGithub(), drive = sahteDrive(), kaynak = KAYNAK, iste } = {}) {
  let kayma = 0;
  const saat = () => Date.now() + kayma;
  const ozellikler = new Map();
  const onbellek = new Map();
  let kilitli = false;
  const itme = sahteItme();
  const k = { github, drive, itme, ozellikOkuma: 0, tetikler: [], ozellikler, postalar: [], gunluk: [], postaBozuk: false, mesgul: false, sahip, eksikIzin: '' };
  /** Kurulumda kutucuğu işaretlenmemiş izin: hizmet çağrılınca Google bu iletiyi verir (dili hesaba göre değişir, adres değişmez) */
  const izin = (ad, hizmet) => { if (k.eksikIzin === ad) throw new Error(`${hizmet} işlevini çağırma izniniz yok. Gerekli izinler: https://www.googleapis.com/auth/${ad}`); };

  const yazi = (v, enCok, ne) => { if (typeof v !== 'string' || Buffer.byteLength(v) > enCok) throw new Error(`${ne} en çok ${enCok} bayt yazı olabilir`); return v; };
  const ag = iste || ((yontem, url, basliklar, govde) => (url.startsWith('https://api.github.com/') ? github : url.includes('googleapis.com/drive') || url.includes('googleapis.com/upload') ? drive : itme).iste(yontem, url, basliklar, govde));
  const getir = (url, o = {}) => {
    if (Array.isArray(o.payload) && o.payload.some((x) => x < -128 || x > 127)) throw new Error('Bayt imzalı olmalı');
    izin('script.external_request', 'UrlFetchApp.fetch');
    if (!(o.timeoutSeconds > 0 && o.timeoutSeconds <= 60)) throw new Error('Süre sınırı yok: Google 6 dakika bekler');
    const yontem = o.method || 'get';
    if (!['get', 'delete', 'patch', 'post', 'put'].includes(yontem)) throw new Error(`Geçersiz yöntem: ${yontem}`);
    if (url.length > 2048) throw new Error('URL çok uzun');
    for (const b of Object.keys(o.headers || {})) if (/^(content-length|host)$/i.test(b)) throw new Error(`Attribute provided with invalid value: Header:${b}`);
    const y = ag(yontem, url, { ...o.headers, ...(o.contentType ? { 'Content-Type': o.contentType } : {}) }, o.payload === undefined ? null : tampon(o.payload));
    if (y.status === 308 && o.followRedirects !== false) throw new Error('308 yönlendirme sayıldı');
    if (y.status >= 400 && !o.muteHttpExceptions) throw new Error(`Request failed returned code ${y.status}`);
    return { getResponseCode: () => y.status, getHeaders: () => y.headers, getContent: () => imzali(y.body), getContentText: () => y.body.toString('utf8') };
  };

  const ozet = (b) => imzali(b);
  const ortam = vm.createContext({
    console: { log: (...a) => k.gunluk.push(a.join(' ')), error: (...a) => k.gunluk.push(`HATA ${a.join(' ')}`) },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (metin) => ({ metin, setMimeType() { return this; } })
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (a) => { k.ozellikOkuma += 1; return ozellikler.get(a) ?? null; },
      setProperty: (a, v) => { ozellikler.set(a, yazi(v, 9000, 'Özellik')); },
      deleteProperty: (a) => { ozellikler.delete(a); },
      getProperties: () => { k.ozellikOkuma += 1; return Object.fromEntries(ozellikler); }
    }) },
    CacheService: { getScriptCache: () => ({
      get: (a) => { const v = onbellek.get(a); return v && v.son > saat() ? v.deger : null; },
      put: (a, v, sn) => { if (!(sn >= 1 && sn <= 21600) || a.length > 250) throw new Error('Geçersiz önbellek kaydı'); onbellek.set(a, { deger: yazi(v, 100000, 'Önbellek'), son: saat() + sn * 1000 }); },
      remove: (a) => { onbellek.delete(a); },
      removeAll: (l) => { for (const a of l) onbellek.delete(a); }
    }) },
    LockService: { getScriptLock: () => ({
      tryLock: () => { if (k.mesgul) return false; if (kilitli) throw new Error('Kilit iç içe alındı'); kilitli = true; return true; },
      releaseLock: () => { kilitli = false; }
    }) },
    MailApp: {
      sendEmail: (p) => { izin('script.send_mail', 'MailApp.sendEmail'); if (k.postaBozuk) throw new Error('Service invoked too many times for one day: email.'); k.postalar.push(p); },
      getRemainingDailyQuota: () => { izin('script.send_mail', 'MailApp.getRemainingDailyQuota'); return 100 - k.postalar.length; }
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => { izin('userinfo.email', 'Session.getEffectiveUser'); return k.sahip; } }) },
    ScriptApp: {
      AuthMode: { FULL: 'FULL' },
      getOAuthToken: () => 'drive-jetonu',
      getProjectTriggers: () => { izin('script.scriptapp', 'ScriptApp.getProjectTriggers'); return k.tetikler.map((ad) => ({ getHandlerFunction: () => ad })); },
      newTrigger: (ad) => ({ timeBased: () => ({ everyMinutes: (dk) => { if (![1, 5, 10, 15, 30].includes(dk)) throw new Error('Geçersiz aralık'); return { create: () => { k.tetikler.push(ad); } }; } }) }),
      requireAllScopes: (kip) => { if (kip !== 'FULL') throw new Error('Geçersiz kip'); if (k.eksikIzin) throw new Error('Google eksik izni soruyor'); }
    },
    UrlFetchApp: { fetch: getir, fetchAll: (l) => l.map((i) => getir(i.url, i)) },
    Utilities: {
      Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' },
      getUuid: () => randomUUID(),
      sleep: () => {},
      base64Encode: (v) => tampon(v).toString('base64'),
      base64EncodeWebSafe: (v) => tampon(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode: (s) => { if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error('Could not decode string.'); return imzali(Buffer.from(s, 'base64')); },
      computeDigest: (a, v) => ozet(createHash(a).update(tampon(v)).digest()),
      newBlob: (s) => ({ getBytes: () => imzali(Buffer.from(s, 'utf8')) }),
      computeHmacSha256Signature: (v, anahtar, charset) => {
        if (typeof v !== typeof anahtar || (typeof v !== 'string' && [...v, ...anahtar].some((x) => x < -128 || x > 127))) throw new Error('İkisi de yazı ya da ikisi de imzalı bayt olmalı');
        return ozet(createHmac('sha256', tampon(anahtar)).update(tampon(v)).digest());
      },
      formatDate: (t, dilim, bicim) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: dilim, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(Number(t))).map((x) => [x.type, x.value]));
        return bicim.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
      }
    }
  });
  k.calistir = (kod) => vm.runInContext(kod, ortam);
  // Kapının saati testte ileri alınabilir
  ortam.sahteSaat_ = saat;
  k.calistir('Date.now = sahteSaat_;');
  k.calistir(kaynak);

  k.saat = saat;
  k.ilerlet = (ms) => { kayma += ms; };
  k.doGet = () => ortam.doGet().metin;
  k.doPost = (govde) => {
    const c = ortam.doPost({ postData: { contents: govde } }).metin;
    if (kilitli) throw new Error('Kilit bırakılmadı');
    return c;
  };
  k.cagir = (islem, alanlar = {}) => JSON.parse(k.doPost(JSON.stringify({ islem, ...alanlar })));
  k.sonKod = () => /^(\d{6}) /.exec(k.postalar[k.postalar.length - 1].subject)[1];
  /** Adrese gelen kodla girer, oturum anahtarını döndürür */
  k.gir = (eposta) => {
    const i = k.cagir('kodIste', { eposta });
    if (!i.tamam) throw Object.assign(new Error(i.mesaj), i);
    return k.cagir('kodGir', { eposta, kod: k.sonKod() }).oturum;
  };
  /** Kurulu kapı: sahip girdi, GitHub anahtarını yazdı */
  k.kur = () => {
    const oturum = k.gir(sahip);
    const y = k.cagir('anahtarYaz', { oturum, anahtar: github.anahtar });
    if (!y.tamam) throw new Error(y.mesaj);
    return oturum;
  };
  /** Uygulamanın fetch'i yerine geçer */
  k.getir = async (url, { body }) => {
    if (k.kopuk) throw new TypeError('Failed to fetch');
    if (k.olay) await k.olay(JSON.parse(body));
    const c = k.doPost(body);
    if (k.yanitKaybolsun && k.yanitKaybolsun(JSON.parse(body))) throw new TypeError('Failed to fetch');
    return new Response(c);
  };
  return k;
}
