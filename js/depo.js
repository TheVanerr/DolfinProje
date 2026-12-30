/* Veritabanı: her kayıt önce bu cihaza yazılır, sonra kapıya gider.
   Yazılar ve küçük resimler önce gönderilir; orijinal fotoğraflar arkadan, parça parça. Fotoğraf giderken yazılar
   beklemez, yanından gidip gelir. Orijinal fotoğraf başka cihaza yalnız açılınca iner. */

import { alanYaz, birlestir, EKIP, metneCevir, saatAyarla, yeniEkip } from './cekirdek.js';
import { base64, baytlar, gitKimligi, ozet } from './kapi.js';

const TOPLU = 10; // bir istekte giden proje ve küçük resim sayısı
const PROJE_INDIR = 30;
const KUCUK_INDIR = 24;
const PARCA = 4 * 1024 * 1024; // 256 KB'nin katı olmalı (Drive kuralı)
const PARCA_AZ = 256 * 1024;
const SAKLANAN_BAYT = 500e6;
const YENIDEN_MS = 60000;
const SORUN_MS = 15000; // sorun varken kapıya bundan sık bakılmaz
const ISTEK_MS = 90000;
const PARCA_MS = 120000;
const TANIT_MS = 6 * 3600e3;

const orijinalYolu = (pid, foto) => `projeler/${pid}/fotograflar/${foto.id}.${foto.uzanti}`;
const kucukYolu = (pid, foto) => `projeler/${pid}/kucuk/${foto.id}.jpg`;
const gecici = (mesaj) => Object.assign(new Error(mesaj), { kod: 'GECICI' });

/** cagir: kapıya istek (yoksa kayıtlar yalnız bu cihazda kalır) · tanit: kapının kişi ve yetki bilgisi gelince çağrılır ·
    tanitGerek: kapıda bilinen bir sorun var, bilgi her eşitlemede yeniden istensin */
export function depoKur({
  yerel, cagir = null, girisVar = () => true, yazabilir = () => true, tanit = () => {}, tanitGerek = () => false,
  kilit = (fn) => fn(), gecikmeMs = 300, saklanan = SAKLANAN_BAYT, parca = PARCA
}) {
  const durum = { durum: cagir ? 'bosta' : 'yerel', kod: '', mesaj: '', bekleyen: 0, son: null };
  const durumDinleyen = new Set();
  const veriDinleyen = new Set();
  let zamanlayici = null;
  let suren = null;
  let yeniden = false;
  let yaziSuren = null; // süren yazı turu; aynı anda tek tane olur
  let yaziYeniden = false;
  let fotoda = false; // süren eşitlemenin yazıları bitti, orijinaller gidiyor
  let sonYazi = 0; // son bakışın bittiği an
  let sonTanitim = 0;
  let boy = parca;

  function bildir(yama) {
    Object.assign(durum, yama);
    for (const fn of durumDinleyen) fn({ ...durum });
  }
  const veriBildir = (idler) => { if (idler.length) for (const fn of veriDinleyen) fn(idler); };

  function planla(ms = gecikmeMs) {
    if (!cagir) return;
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(() => esitle(), ms);
    zamanlayici.unref?.();
  }

  /** Fotoğraf parçası isteği. Çekim zayıfsa parça süresine yetişemez: sonraki denemeler küçük parçayla sürer */
  async function parcaIste(islem, alanlar, bu) {
    try { return await cagir(islem, alanlar, PARCA_MS); } catch (e) {
      if (e.yavas) boy = Math.min(boy, Math.max(PARCA_AZ, bu / 4));
      throw e;
    }
  }

  /* ── Yazma ── */

  async function yazildi(id) {
    veriBildir([id]);
    await bekleyenSay();
    planla();
  }

  async function projeEkle(proje) {
    await yerel.yaz('projeler', { id: proje.id, proje, kirli: true, taban: null });
    await yazildi(proje.id);
  }

  /** fn projeyi yerinde değiştirir; alanlar alanYaz ile yazılmalıdır */
  async function projeDegistir(id, fn) {
    const kayit = await yerel.degistir('projeler', id, (k) => {
      if (!k) return null;
      fn(k.proje);
      return { ...k, kirli: true };
    });
    if (!kayit) throw new Error('Proje bulunamadı');
    await yazildi(id);
  }

  async function ekipDegistir(fn) {
    if (!await yerel.oku('projeler', EKIP)) await yerel.yaz('projeler', { id: EKIP, proje: yeniEkip(), kirli: true, taban: null });
    await projeDegistir(EKIP, fn);
  }

  const dosyaYaz = async (yol, veri, bekliyor) => {
    await yerel.yaz('dosyalar', { yol, veri });
    await yerel.yaz('dosyaBilgi', { yol, boyut: veri.byteLength, bekliyor, zaman: Date.now() });
  };

  /** Baytlar olduğu gibi saklanır, hiçbir işlemden geçmez. Önce dosyalar, sonra kayıt: kayıt hep dosyasıyla gelir.
      dosyalar: [{ foto, veri, kucuk }] · fn: projede aynı anda yapılacak başka değişiklik */
  async function dosyalarEkle(pid, dosyalar, fn = () => {}) {
    for (const { foto, veri, kucuk } of dosyalar) {
      await dosyaYaz(orijinalYolu(pid, foto), veri, true);
      if (kucuk) await dosyaYaz(kucukYolu(pid, foto), kucuk, true);
    }
    await projeDegistir(pid, (p) => { p.fotograflar.push(...dosyalar.map((d) => d.foto)); fn(p); });
  }
  const fotoEkle = (pid, foto, veri, kucuk) => dosyalarEkle(pid, [{ foto, veri, kucuk }]);

  /* ── Bekleyenler ── */

  const bekleyenDosyalar = async (klasor) => (await yerel.hepsi('dosyaBilgi'))
    .filter((b) => b.bekliyor && !b.hata && b.yol.split('/')[2] === klasor).sort((a, b) => a.zaman - b.zaman);

  /** Silinen fotoğraf gönderilmez; geri alınırsa sıraya döner */
  async function bekleyenOrijinaller() {
    const bilgiler = await bekleyenDosyalar('fotograflar');
    if (!bilgiler.length) return [];
    const projeler = new Map((await yerel.hepsi('projeler')).map((k) => [k.id, k.proje]));
    return bilgiler.map((b) => {
      const [, pid, , dosya] = b.yol.split('/');
      const proje = projeler.get(pid);
      return { yol: b.yol, proje, foto: proje && !proje.silindi && proje.fotograflar.find((f) => !f.silindi && `${f.id}.${f.uzanti}` === dosya) };
    }).filter((b) => b.foto);
  }

  async function bekleyenSay() {
    const proje = (await yerel.hepsi('projeler')).filter((k) => k.kirli).length;
    bildir({ bekleyen: proje + (await bekleyenOrijinaller()).length });
  }

  /* ── Eşitleme: yazılar ve küçük resimler ── */

  const durumOku = async (ad) => ((await yerel.oku('durum', ad)) || {}).deger || null;

  /** Gönderilen her kayıt yanıtta var mı */
  const eksiksiz = (yanit, giden) => ['kararlar', 'fotograflar', 'toplantilar', 'onaylar'].every((liste) => {
    const gelenler = new Set((yanit[liste] || []).map((r) => r.id));
    return (giden[liste] || []).every((r) => gelenler.has(r.id));
  });

  /** Yerel kayıt ezilmez, birleştirilir; gönderirken yeniden değiştiyse kirli kalır, sonraki turda gider.
      giden: kapıya gönderilen hâli. Yerel kayıt hâlâ oysa ve hiçbir kaydı eksilmediyse yanıt olduğu gibi alınır: kapı ileri
      tarihli bir damgayı düzeltmiş olabilir, birleştirilse o damga hep kazanır ve proje hiç gönderilmiş sayılmazdı */
  async function gelenYaz(gelen, { taban, giden } = {}) {
    const p = { ...gelen, kararlar: gelen.kararlar || [], fotograflar: gelen.fotograflar || [] };
    const metin = metneCevir(p);
    const sha = taban || (await gitKimligi(metin));
    const gidenMetin = giden && eksiksiz(p, giden) && metneCevir(giden);
    await yerel.degistir('projeler', p.id, (k) => {
      const proje = !k || metneCevir(k.proje) === gidenMetin ? p : birlestir(k.proje, p);
      return { id: p.id, proje, taban: sha, kirli: metneCevir(proje) !== metin };
    });
  }

  /** liste: depodaki projeler (kimlik → dosya kimliği); bu cihazdakinden farklı olanlar indirilir */
  async function listeAl(liste) {
    const bizdeki = new Map((await yerel.hepsi('projeler')).map((k) => [k.id, k]));
    const eksik = Object.entries(liste).filter(([id, sha]) => (bizdeki.get(id) || {}).taban !== sha);
    const isci = async () => {
      while (eksik.length) {
        const grup = eksik.splice(0, PROJE_INDIR);
        const { projeler } = await cagir('projeler', { shalar: grup.map(([, sha]) => sha) }, ISTEK_MS);
        const gelenler = projeler.map((p, i) => [p, grup[i][1]]).filter(([p], i) => p && p.id === grup[i][0]);
        for (const [p, taban] of gelenler) await gelenYaz(p, { taban });
        veriBildir(gelenler.map(([p]) => p.id));
      }
    };
    await Promise.all([isci(), isci(), isci()]);
    // Depoda dosyası olmayan proje (ör. elle silinmiş): bu cihazdaki kopya yeniden gönderilir
    if (yazabilir()) for (const k of bizdeki.values()) if (!k.kirli && !(k.id in liste)) await yerel.degistir('projeler', k.id, (s) => ({ ...s, kirli: true, taban: null }));
  }

  /** Yazılar sürerken istenirse bitince bir tur daha döner */
  function yazilar() {
    if (yaziSuren) {
      yaziYeniden = true;
      return yaziSuren;
    }
    yaziSuren = (async () => {
      do {
        yaziYeniden = false;
        await yaziTurlari();
      } while (yaziYeniden);
    })().finally(() => { yaziSuren = null; sonYazi = Date.now(); });
    return yaziSuren;
  }

  async function yaziTurlari() {
    for (let tur = 0; tur < 50; tur += 1) {
      const kirli = yazabilir() ? (await yerel.hepsi('projeler')).filter((k) => k.kirli).slice(0, TOPLU) : [];
      const kucuk = yazabilir() ? (await bekleyenDosyalar('kucuk')).slice(0, TOPLU) : [];
      if (tur && !kirli.length && !kucuk.length) return;
      const kucukler = [];
      for (const b of kucuk) {
        const k = await yerel.oku('dosyalar', b.yol);
        const [, p, , dosya] = b.yol.split('/');
        if (k) kucukler.push({ p, f: dosya.replace(/\.jpg$/, ''), v: base64(new Uint8Array(k.veri)) });
      }
      const ilk = tanitGerek() || Date.now() - sonTanitim > TANIT_MS;
      const y = await cagir('esitle', { bas: await durumOku('bas'), fark: true, ilk, degisen: kirli.map((k) => k.proje), kucukler }, ISTEK_MS);
      saatAyarla(y.saat);
      if (ilk) { sonTanitim = Date.now(); tanit(y); }
      for (const [i, k] of kirli.entries()) {
        const p = (y.projeler || [])[i];
        if (!p || p.id !== k.id) throw new Error('Kapının yanıtı anlaşılamadı, yeniden denenecek.');
        await gelenYaz(p, { giden: k.proje });
      }
      for (const b of kucuk) await yerel.degistir('dosyaBilgi', b.yol, (k) => ({ ...k, bekliyor: false }));
      const gelenler = y.gelenler || [];
      for (const p of gelenler) await gelenYaz(p);
      if (y.liste) await listeAl(y.liste);
      await yerel.yaz('durum', { ad: 'bas', deger: y.bas }); // en son: yarıda kesilirse değişenler yeniden istenir
      veriBildir([...kirli, ...gelenler].map((k) => k.id));
      await bekleyenSay();
    }
    throw gecici('Kayıtların bir kısmı gönderildi, devamı birazdan.');
  }

  /* ── Eşitleme: orijinal fotoğraflar ── */

  /** @returns { drive, sha256 }; dosyanın kendi sorunuysa işaretlenir ve null döner, ötekiler beklemez */
  async function yukle({ yol, proje, foto }) {
    const ayir = async (hata) => { await yerel.degistir('dosyaBilgi', yol, (k) => ({ ...k, hata })); return null; };
    const k = await yerel.oku('dosyalar', yol);
    if (!k) return ayir('Dosya bu cihazda bulunamadı');
    const bayt = new Uint8Array(k.veri);
    const sha256 = await ozet(bayt);
    const basla = () => cagir('dosyaBasla', {
      id: foto.id, proje: proje.id, klasor: `${proje.seriNo} ${proje.firma} ${proje.model}`,
      ad: foto.ad, tip: foto.tip, boyut: bayt.length, sha256, olusturma: foto.olusturma
    }, ISTEK_MS);
    try {
      let y = await basla();
      let yerinde = 0;
      while (!y.bitti) {
        const bas = y.alinan;
        try {
          y = await parcaIste('dosyaParca', { id: foto.id, bas, veri: base64(bayt.subarray(bas, bas + boy)) }, boy);
        } catch (e) {
          if (e.kod !== 'YENIDEN') throw e;
          y = await basla();
        }
        if (!y.bitti && y.alinan <= bas && (yerinde += 1) >= 3) throw gecici('Fotoğraf gönderilemedi, yeniden denenecek.');
      }
      return { drive: y.drive, sha256 };
    } catch (e) {
      if (e.kod === 'GECERSIZ') return ayir(e.message);
      throw e;
    }
  }

  async function orijinaller() {
    if (!yazabilir()) return;
    let yeni = 0;
    for (;;) {
      const [b] = await bekleyenOrijinaller();
      if (!b) break;
      const sonuc = await yukle(b);
      if (!sonuc) continue;
      await yerel.degistir('projeler', b.proje.id, (k) => {
        alanYaz(k.proje.fotograflar.find((f) => f.id === b.foto.id), sonuc);
        return { ...k, kirli: true };
      });
      await yerel.degistir('dosyaBilgi', b.yol, (k) => ({ ...k, bekliyor: false }));
      await bekleyenSay();
      if ((yeni += 1) % 5 === 0) await yazilar(); // her fotoğraf ayrı commit olmasın
    }
    if (yeni % 5) await yazilar();
  }

  /** Drive'da duran orijinaller cihazda sınırsız birikmez; gönderilmeyi bekleyen asla silinmez */
  async function yerAc() {
    const eski = (await yerel.hepsi('dosyaBilgi')).filter((b) => !b.bekliyor && b.yol.split('/')[2] === 'fotograflar').sort((a, b) => a.zaman - b.zaman);
    let toplam = eski.reduce((t, b) => t + b.boyut, 0);
    for (const b of eski) {
      if (toplam <= saklanan) break;
      await yerel.sil('dosyalar', b.yol);
      await yerel.sil('dosyaBilgi', b.yol);
      toplam -= b.boyut;
    }
  }

  const tur = () => kilit(async () => {
    await yazilar();
    fotoda = true;
    try { await orijinaller(); } finally { fotoda = false; }
  });
  /** Yazma yetkisi kaldırıldıysa yeni yetki öğrenilir: yazdıkları cihazda kalır, başkalarının yazdıkları gelmeyi sürdürür */
  async function turla() {
    try { await tur(); } catch (e) {
      if (e.kod !== 'YETKI') throw e;
      tanit(await cagir('esitle', { bas: null, ilk: true }, ISTEK_MS));
      await tur();
    }
  }

  function esitle() {
    if (!cagir) return Promise.resolve({ ...durum });
    if (suren) { // süren tur bu değişikliği görmemiş olabilir
      if (yaziSuren || fotoda) yazilar().catch(() => { yeniden = true; });
      else yeniden = true;
      return suren;
    }
    clearTimeout(zamanlayici);
    if (!girisVar()) {
      bildir({ durum: 'giris' });
      return Promise.resolve({ ...durum });
    }
    suren = (async () => {
      bildir({ durum: 'esitleniyor', kod: '', mesaj: '' });
      try {
        do {
          yeniden = false;
          await turla();
        } while (yeniden);
        await yerAc();
        await bekleyenSay();
        const ayrilan = (await yerel.hepsi('dosyaBilgi')).filter((b) => b.hata);
        bildir(ayrilan.length
          ? { durum: 'hata', kod: 'DOSYA', mesaj: `${ayrilan.length} dosya gönderilemedi: ${ayrilan[0].hata}`, son: Date.now() }
          : { durum: 'tamam', son: Date.now() });
      } catch (e) {
        await bekleyenSay();
        const giris = e.kod === 'OTURUM' || e.kod === 'KALDIRILDI';
        bildir({ durum: giris ? 'giris' : e.cevrimdisi ? 'cevrimdisi' : 'hata', kod: e.kod || 'HATA', mesaj: e.message || 'Eşitleme hatası' });
        if (!giris) planla(YENIDEN_MS);
      }
      return { ...durum };
    })().finally(() => { suren = null; sonYazi = Date.now(); });
    return suren;
  }

  /** Düzenli bakış: başkası yazdıysa alınır. Son bakış biteli ms geçmediyse ya da şu an bakılıyorsa bir şey yapmaz */
  function yokla(ms) {
    if (!cagir || !girisVar() || yaziSuren || (suren && !fotoda)) return;
    const sorunlu = durum.durum === 'hata' || durum.durum === 'cevrimdisi';
    if (Date.now() - sonYazi >= (sorunlu ? Math.max(ms, SORUN_MS) : ms)) esitle();
  }

  /** "Şimdi eşitle": kendi sorunu yüzünden ayrılan fotoğraflar da sıraya döner */
  async function hatalariSifirla() {
    for (const b of await yerel.hepsi('dosyaBilgi')) if (b.hata) await yerel.yaz('dosyaBilgi', { ...b, hata: undefined });
  }

  /* ── Okuma ── */

  const projeler = async () => (await yerel.hepsi('projeler')).map((k) => k.proje).filter((p) => !p.silindi && p.id !== EKIP);
  async function proje(id) {
    const k = await yerel.oku('projeler', id);
    return k && !k.proje.silindi ? k.proje : null;
  }

  const suruyor = new Map();
  /** Aynı dosya aynı anda iki kez istenmez */
  function tekIs(yol, fn) {
    if (!suruyor.has(yol)) suruyor.set(yol, fn().finally(() => suruyor.delete(yol)));
    return suruyor.get(yol);
  }
  async function sakla(yol, veri) {
    try { await dosyaYaz(yol, veri, false); } catch { /* cihazda yer yok: fotoğraf yine gösterilir, saklanmaz */ }
    return veri;
  }

  /* Küçük resim istekleri kısa süre toplanır, kapıya birlikte gider */
  const kucukSira = new Map();
  let kucukSaat = null;
  async function kucukGetir() {
    kucukSaat = null;
    while (kucukSira.size) {
      const grup = [...kucukSira].slice(0, KUCUK_INDIR);
      for (const [anahtar] of grup) kucukSira.delete(anahtar);
      try {
        const { veriler } = await cagir('kucukler', { liste: grup.map(([anahtar]) => anahtar) }, ISTEK_MS);
        grup.forEach(([, soz], i) => soz.tamam(veriler[i]));
      } catch (e) {
        for (const [, soz] of grup) soz.olmadi(e);
      }
    }
  }

  /** @returns ArrayBuffer; depoya henüz ulaşmadıysa null */
  async function kucuk(pid, foto) {
    const yol = kucukYolu(pid, foto);
    const k = await yerel.oku('dosyalar', yol);
    if (k) return k.veri;
    if (!cagir || !girisVar()) return null;
    return tekIs(yol, async () => {
      const metin = await new Promise((tamam, olmadi) => {
        kucukSira.set(`${pid}/${foto.id}`, { tamam, olmadi });
        kucukSaat ||= setTimeout(kucukGetir, 30);
      });
      return metin ? sakla(yol, baytlar(metin).buffer) : null;
    });
  }

  async function indir(yol, foto, ilerleme) {
    const bayt = new Uint8Array(foto.boyut);
    let sirada = 0;
    let inen = 0;
    const isci = async () => {
      while (sirada < bayt.length) {
        const bas = sirada;
        const bu = boy;
        sirada += bu;
        const gelen = baytlar((await parcaIste('dosyaOku', { drive: foto.drive, bas, boy: bu }, bu)).veri);
        bayt.set(gelen.subarray(0, bayt.length - bas), bas);
        inen += gelen.length;
        ilerleme(inen / bayt.length);
      }
    };
    await Promise.all([isci(), isci(), isci()]);
    if ((await ozet(bayt)) !== foto.sha256) throw new Error('Dosya eksik indi, yeniden deneyin.');
    return sakla(yol, bayt.buffer);
  }

  /** Orijinalin baytları. @returns ArrayBuffer; eklendiği cihazdan henüz gönderilmediyse null */
  /** Dosyanın aslı açılabilir mi: ya bu cihazda ya Drive'da */
  const orijinalVar = async (pid, foto) => !!foto.drive || !!(await yerel.oku('dosyaBilgi', orijinalYolu(pid, foto)));
  async function orijinal(pid, foto, ilerleme = () => {}) {
    const yol = orijinalYolu(pid, foto);
    const k = await yerel.oku('dosyalar', yol);
    if (k) return k.veri;
    const p = await proje(pid); // ekrandaki kayıt eski olabilir: Drive kimliği sonradan gelir
    const son = p && p.fotograflar.find((f) => f.id === foto.id);
    if (!cagir || !son || !son.drive) return null;
    return tekIs(yol, () => indir(yol, son, ilerleme));
  }

  return {
    projeler, proje, projeEkle, projeDegistir, ekip: () => proje(EKIP), ekipDegistir, fotoEkle, dosyalarEkle, kucuk, orijinal, orijinalVar, esitle, yokla, hatalariSifirla, bekleyenSay,
    durum: () => ({ ...durum }),
    durumDinle: (fn) => durumDinleyen.add(fn),
    veriDinle: (fn) => veriDinleyen.add(fn)
  };
}
