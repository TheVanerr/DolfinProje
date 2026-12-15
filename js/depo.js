/* Veritabanı: her kayıt önce bu cihaza yazılır, sonra gizli Git deposuna gönderilir.
   Yazılar (proje.json) ve küçük resimler bir commit'te önce gider; orijinal fotoğraflar arkadan,
   böylece büyük fotoğraf yüklenirken kararlar beklemez.
   Orijinal fotoğraf başka cihaza yalnız açılınca iner. */

import { birlestir, metindenOku, metneCevir, projeYolu } from './cekirdek.js';
import { gitKimligi } from './github.js';

const DENEME = 6;
const PARALEL = 6;
const COMMIT_DOSYA = 5;
const COMMIT_BAYT = 25e6;
const SAKLANAN_BAYT = 500e6;
const YENIDEN_MS = 60000;

export function depoKur({ yerel, uzak = null, kilit = (fn) => fn(), gecikmeMs = 1200, saklanan = SAKLANAN_BAYT }) {
  const durum = { durum: uzak ? 'bosta' : 'yerel', mesaj: '', yetki: false, bekleyen: 0, son: null };
  const durumDinleyen = new Set();
  const veriDinleyen = new Set();
  const inenler = new Map();
  let zamanlayici = null;
  let suren = null;
  let yeniden = false;

  function bildir(yama) {
    Object.assign(durum, yama);
    for (const fn of durumDinleyen) fn({ ...durum });
  }
  const veriBildir = (idler) => { for (const fn of veriDinleyen) fn(idler); };

  const bekleyenDosyalar = async () => (await yerel.hepsi('dosyaBilgi')).filter((b) => b.bekliyor && !b.hata);
  async function bekleyenSay() {
    const proje = (await yerel.hepsi('projeler')).filter((k) => k.kirli).length;
    const foto = (await bekleyenDosyalar()).filter((b) => b.yol.includes('/fotograflar/')).length;
    bildir({ bekleyen: proje + foto });
  }

  function planla(ms = gecikmeMs) {
    if (!uzak) return;
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(() => esitle(), ms);
    zamanlayici.unref?.();
  }

  /* ── Yazma ── */

  async function projeEkle(proje) {
    await yerel.yaz('projeler', { id: proje.id, proje, kirli: true, taban: null });
    veriBildir([proje.id]);
    await bekleyenSay();
    planla();
  }

  /** fn projeyi yerinde değiştirir */
  async function projeDegistir(id, fn) {
    const kayit = await yerel.degistir('projeler', id, (k) => {
      if (!k) return null;
      fn(k.proje);
      return { ...k, kirli: true };
    });
    if (!kayit) throw new Error('Proje bulunamadı');
    veriBildir([id]);
    await bekleyenSay();
    planla();
    return kayit.proje;
  }

  /** Baytlar olduğu gibi saklanır, hiçbir işlemden geçmez */
  async function dosyaEkle(yol, veri, tip) {
    await yerel.yaz('dosyalar', { yol, veri });
    await yerel.yaz('dosyaBilgi', {
      yol, tip, boyut: veri.byteLength, sha: await gitKimligi(new Uint8Array(veri)), bekliyor: true, yuklendi: false, zaman: Date.now()
    });
  }

  /* ── Okuma ── */

  async function projeler() {
    return (await yerel.hepsi('projeler')).map((k) => k.proje).filter((p) => !p.silindi);
  }
  async function proje(id) {
    const k = await yerel.oku('projeler', id);
    return k && !k.proje.silindi ? k.proje : null;
  }

  async function dosyaIndir(yol, tip, boyut) {
    const agac = ((await yerel.oku('durum', 'agac')) || {}).deger || {};
    const sha = agac[yol];
    if (!uzak || !sha) return null;
    const bayt = await uzak.indir(sha, boyut);
    if ((await gitKimligi(bayt)) !== sha) throw new Error('Fotoğraf eksik indi, yeniden deneyin.');
    const veri = bayt.buffer;
    try {
      await yerel.yaz('dosyalar', { yol, veri });
      await yerel.yaz('dosyaBilgi', { yol, tip, boyut: veri.byteLength, sha, bekliyor: false, yuklendi: true, zaman: Date.now() });
    } catch { /* cihazda yer yok: fotoğraf yine gösterilir, saklanmaz */ }
    return veri;
  }

  /** @returns ArrayBuffer; dosya henüz depoya ulaşmadıysa null */
  async function dosya(yol, tip, boyut) {
    const k = await yerel.oku('dosyalar', yol);
    if (k) return k.veri;
    if (!inenler.has(yol)) inenler.set(yol, dosyaIndir(yol, tip, boyut).finally(() => inenler.delete(yol)));
    return inenler.get(yol);
  }

  /** Depoda duran orijinaller cihazda sınırsız birikmez; gönderilmeyi bekleyen asla silinmez */
  async function yerAc() {
    const orijinal = (await yerel.hepsi('dosyaBilgi')).filter((b) => !b.bekliyor && b.yol.includes('/fotograflar/')).sort((a, b) => a.zaman - b.zaman);
    let toplam = orijinal.reduce((t, b) => t + b.boyut, 0);
    for (const b of orijinal) {
      if (toplam <= saklanan) break;
      await yerel.sil('dosyalar', b.yol);
      await yerel.sil('dosyaBilgi', b.yol);
      toplam -= b.boyut;
    }
  }

  /* ── Eşitleme ── */

  /** Depodaki değişiklikler. Yerel kayıt hiç ezilmez, birleştirilir: GitHub kısa süre eski hâli verse de kayıp olmaz */
  async function al(bas) {
    const bilinen = ((await yerel.oku('durum', 'bas')) || {}).deger;
    if (bilinen && bilinen.commit === bas.commit) return;
    const agac = await uzak.agac(bas.agac);
    const taban = new Map((await yerel.hepsi('projeler')).map((k) => [k.id, k.taban]));
    const sira = Object.entries(agac)
      .map(([yol, sha]) => ({ sha, id: (yol.match(/^projeler\/([^/]+)\/proje\.json$/) || [])[1] }))
      .filter((s) => s.id && taban.get(s.id) !== s.sha);
    const degisen = [];
    const isci = async () => {
      for (let s = sira.shift(); s; s = sira.shift()) {
        const { id, sha } = s;
        let gelen;
        try {
          gelen = metindenOku(new TextDecoder().decode(await uzak.indir(sha)), id);
        } catch (e) {
          if (e.gecici || e.yetki || e.durum) throw e;
          console.error(e);
          continue;
        }
        const gelenMetin = metneCevir(gelen);
        await yerel.degistir('projeler', id, (k) => {
          const sonuc = k ? birlestir(k.proje, gelen) : gelen;
          return { id, proje: sonuc, taban: sha, kirli: metneCevir(sonuc) !== gelenMetin };
        });
        degisen.push(id);
      }
    };
    await Promise.all(Array.from({ length: PARALEL }, isci));
    await yerel.yaz('durum', { ad: 'agac', deger: agac });
    await yerel.yaz('durum', { ad: 'bas', deger: bas });
    if (degisen.length) veriBildir(degisen);
  }

  async function basKaydet(bas, eklenen) {
    await yerel.degistir('durum', 'agac', (k) => ({ ad: 'agac', deger: { ...((k || {}).deger || {}), ...eklenen } }));
    await yerel.yaz('durum', { ad: 'bas', deger: bas });
  }

  /** Bir dosyanın kendi hatası (ör. GitHub çok büyük buldu) ötekileri durdurmaz */
  async function yukle(bilgi) {
    if (bilgi.yuklendi) return true;
    const k = await yerel.oku('dosyalar', bilgi.yol);
    if (!k) {
      await yerel.yaz('dosyaBilgi', { ...bilgi, hata: 'Dosya bu cihazda bulunamadı' });
      return false;
    }
    try {
      const sha = await uzak.dosyaYukle(new Uint8Array(k.veri));
      if (sha !== bilgi.sha) throw Object.assign(new Error('Fotoğraf eksik gitti, yeniden denenecek.'), { gecici: true });
    } catch (e) {
      if (e.gecici || e.yetki) throw e;
      await yerel.yaz('dosyaBilgi', { ...bilgi, hata: e.message });
      return false;
    }
    await yerel.yaz('dosyaBilgi', { ...bilgi, yuklendi: true });
    return true;
  }

  /** Bir commit gönderir. @returns yeni baş; gönderilecek bir şey kalmadıysa null; arada başka cihaz yazdıysa 'cakisma' */
  async function gonder(bas) {
    const projeler = (await yerel.hepsi('projeler')).filter((k) => k.kirli);
    const bekleyen = await bekleyenDosyalar();
    const kucuk = bekleyen.filter((b) => b.yol.includes('/kucuk/'));
    let secilen = kucuk.slice(0, 40);
    if (!projeler.length && !secilen.length) {
      let toplam = 0;
      for (const b of bekleyen) {
        if (secilen.length && (secilen.length >= COMMIT_DOSYA || toplam + b.boyut > COMMIT_BAYT)) break;
        secilen.push(b);
        toplam += b.boyut;
      }
    }
    if (!projeler.length && !secilen.length) return null;

    const giden = [];
    for (const b of secilen) if (await yukle(b)) giden.push(b);
    const metinler = projeler.map((k) => ({ id: k.id, yol: projeYolu(k.id), metin: metneCevir(k.proje) }));
    if (!metinler.length && !giden.length) return bas;

    const ad = projeler.length ? `${projeler[0].proje.seriNo} ${projeler[0].proje.model}`.trim() : giden[0].yol.split('/')[1];
    const mesaj = projeler.length ? `Kayıt: ${ad}${projeler.length > 1 ? ` ve ${projeler.length - 1} proje` : ''}` : `Fotoğraf: ${ad} (${giden.length})`;
    let yeni;
    try {
      yeni = await uzak.commit(bas, [...metinler, ...giden.map((b) => ({ yol: b.yol, sha: b.sha }))], mesaj);
    } catch (e) {
      // Yüklenip commit'e girmeden uzun süre bekleyen dosyayı GitHub silmiş olabilir: yeniden yüklensin
      if (e.durum === 422) for (const b of giden) await yerel.yaz('dosyaBilgi', { ...b, yuklendi: false });
      throw e;
    }
    if (!yeni) return 'cakisma';

    const eklenen = Object.fromEntries(giden.map((b) => [b.yol, b.sha]));
    for (const m of metinler) {
      const sha = await gitKimligi(new TextEncoder().encode(m.metin));
      eklenen[m.yol] = sha;
      // Gönderirken yeniden değiştiyse kirli kalır, sonraki turda gider
      await yerel.degistir('projeler', m.id, (k) => ({ ...k, taban: sha, kirli: metneCevir(k.proje) !== m.metin }));
    }
    for (const b of giden) await yerel.degistir('dosyaBilgi', b.yol, (k) => ({ ...k, bekliyor: false, yuklendi: true }));
    await basKaydet(yeni, eklenen);
    await bekleyenSay();
    return yeni;
  }

  async function tur() {
    let cakisma = 0;
    for (;;) {
      let bas = await uzak.bas();
      await al(bas);
      for (;;) {
        const sonuc = await gonder(bas);
        if (sonuc === null) return;
        if (sonuc === 'cakisma') break;
        bas = sonuc;
      }
      cakisma += 1;
      if (cakisma >= DENEME) throw Object.assign(new Error('Depo o sırada değişiyordu, yeniden denenecek.'), { gecici: true });
      await new Promise((r) => setTimeout(r, 300 * cakisma * Math.random()));
    }
  }

  function esitle() {
    if (!uzak) return Promise.resolve({ ...durum });
    if (suren) {
      yeniden = true; // süren tur bu değişikliği görmemiş olabilir
      return suren;
    }
    clearTimeout(zamanlayici);
    suren = (async () => {
      bildir({ durum: 'esitleniyor', mesaj: '', yetki: false });
      try {
        do {
          yeniden = false;
          await kilit(tur);
        } while (yeniden);
        await yerAc();
        await bekleyenSay();
        const bozuk = (await yerel.hepsi('dosyaBilgi')).filter((b) => b.hata);
        bildir(bozuk.length
          ? { durum: 'hata', mesaj: `${bozuk.length} fotoğraf gönderilemedi: ${bozuk[0].hata}`, son: Date.now() }
          : { durum: 'tamam', son: Date.now() });
      } catch (e) {
        await bekleyenSay();
        bildir({ durum: e.cevrimdisi ? 'cevrimdisi' : 'hata', mesaj: e.message || 'Eşitleme hatası', yetki: !!e.yetki });
        if (!e.yetki) planla(Math.max(YENIDEN_MS, e.bekleMs || 0));
      }
      return { ...durum };
    })().finally(() => { suren = null; });
    return suren;
  }

  /** "Yeniden dene": kendi hatası yüzünden ayrılan fotoğraflar da sıraya döner */
  async function hatalariSifirla() {
    for (const b of await yerel.hepsi('dosyaBilgi')) if (b.hata) await yerel.yaz('dosyaBilgi', { ...b, hata: undefined });
  }

  return {
    projeler, proje, projeEkle, projeDegistir, dosyaEkle, dosya, esitle, hatalariSifirla, bekleyenSay,
    dosyaBekliyor: async (yol) => !!((await yerel.oku('dosyaBilgi', yol)) || {}).bekliyor,
    durum: () => ({ ...durum }),
    durumDinle: (fn) => durumDinleyen.add(fn),
    veriDinle: (fn) => veriDinleyen.add(fn)
  };
}
