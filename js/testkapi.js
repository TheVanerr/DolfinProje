/* Test modunun kapısı: kapi/Kod.gs'in yanıtlarını bu tarayıcıda, ayrı bir veritabanından verir. İnternete hiçbir şey göndermez.
   Uygulamanın geri kalanı bunu gerçek kapıdan ayıramaz; test/testkapi.test.js ikisini aynı işlerle karşılaştırır.
   Oturum "test|adres"tir, giriş kodu hep KOD'dur. Fotoğrafın orijinali Drive yerine 'drive/<foto>' yolunda durur. */

import { birlestir, EKIP, metneCevir } from './cekirdek.js';
import { base64, baytlar, gitKimligi } from './kapi.js';

export const KOD = '123456';
const SIRA = { okur: 1, yazar: 2, yonetici: 3 };
const GEREKEN = { dosyaBasla: 'yazar', dosyaParca: 'yazar', kisiler: 'yonetici', kisiYaz: 'yonetici', kisiSil: 'yonetici', mesaiYaz: 'yonetici', kapiDurumu: 'yonetici', anahtarYaz: 'yonetici' };
const hata = (kod, mesaj, ek) => Object.assign(new Error(mesaj), { kod, ...ek });

const kayitListesi = (v) => Array.isArray(v) && v.length > 0 && v.every((k) => k && typeof k === 'object' && k.id);
const icerik = (r) => metneCevir(Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== 'yazan' && k !== 'degistiren' && !Array.isArray(v))));
function damgala(yeni, eski, adres) {
  yeni.yazan = eski ? eski.yazan : adres;
  yeni.degistiren = eski && icerik(yeni) !== icerik(eski) ? adres : eski && eski.degistiren;
  if (yeni.yapildi !== (eski || {}).yapildi) yeni.yapan = yeni.yapildi ? adres : null;
  for (const v of Object.values(yeni).filter(kayitListesi)) {
    const once = new Map(Object.values(eski || {}).filter(kayitListesi).flat().map((r) => [r.id, r]));
    for (const r of v) damgala(r, once.get(r.id), adres);
  }
  return JSON.parse(JSON.stringify(yeni)); // boş alanlar düşer
}

/** Yönetici olmayanın değiştiremeyeceği alanlar eski hâline döner (Kod.gs > yetkiKisitla_ ile aynı kural) */
function kisitla(yeni, eski, ben) {
  if (ben.y === 'yonetici') return yeni;
  const esler = (y, e, ad, fn) => {
    const once = new Map(((e || {})[ad] || []).map((r) => [r.id, r]));
    for (const r of y[ad] || []) fn(r, once.get(r.id));
  };
  const geriAl = (r, e) => {
    for (const k of Object.keys(r)) if (!Array.isArray(r[k])) delete r[k];
    for (const k of Object.keys(e)) if (!Array.isArray(e[k])) r[k] = e[k];
  };
  if (yeni.id === EKIP) {
    esler(yeni, eski, 'uyeler', (u, e) => {
      const once = (e || {}).hesap || null;
      const baska = yeni.uyeler.some((x) => x !== u && !x.silindi && x.hesap === ben.e);
      if ((u.hesap || null) !== once && !(once === ben.e && !u.hesap) && !(!once && u.hesap === ben.e && !baska)) u.hesap = once;
    });
    return yeni;
  }
  if (!eski) return yeni;
  if (!yeni.silindi !== !eski.silindi) yeni.silindi = !!eski.silindi;
  esler(yeni, eski, 'onaylar', (o, eo) => esler(o, eo, 'surumler', (s, es) => {
    if (es && es.yazan !== ben.e) geriAl(s, es);
    esler(s, es, 'cevaplar', (c, ec) => { if (ec && ec.yazan !== ben.e) geriAl(c, ec); });
  }));
  return yeni;
}

/** yerel: kapının kendi veritabanı · kopuk(): bağlantı yokmuş gibi davransın · kilit: iki sekme aynı anda yazmasın */
export function testKapisi({ yerel, anahtar = () => '', kopuk = () => false, kilit = (fn) => fn(), gecikmeMs = 0 }) {
  const oku = async (ad, yoksa) => ((await yerel.oku('durum', ad)) || { deger: yoksa }).deger;
  const yaz = (ad, deger) => yerel.yaz('durum', { ad, deger });
  const adlar = (l) => l.map(({ e, a, p }) => ({ e, a, p }));
  const goster = (l) => ({ kisiler: l.map((k) => ({ ...k, sahip: k.sahip || undefined })) });
  const bul = async (e) => (await oku('kisiler', [])).find((k) => !k.p && k.e === String(e || '').trim().toLowerCase());
  const yuklenen = new Map();

  async function projeYaz(p, ben) {
    const k = await yerel.oku('projeler', p.id);
    const proje = damgala(kisitla(birlestir(p, k ? k.proje : {}), k && k.proje, ben), k && k.proje, ben.e);
    await yerel.yaz('projeler', { id: p.id, proje, sha: await gitKimligi(metneCevir(proje)), adim: Number(await oku('bas', '0')) + 1 });
    return proje;
  }
  const ilerlet = async () => { const bas = String(Number(await oku('bas', '0')) + 1); await yaz('bas', bas); return bas; };

  async function bildirimDurumu(ben) {
    const b = await oku('bildirimler', {});
    const { yeni = true, termin = true } = b[ben.e] || {};
    return { anahtar: 'test', tercih: { yeni, termin }, mesai: await oku('mesai', { bas: 8, son: 18, gunler: [1, 2, 3, 4, 5] }),
      ...(ben.y === 'yonetici' && { cihazlar: Object.fromEntries(Object.entries(b).map(([e, x]) => [e, x.c.length])) }) };
  }

  const islemler = {
    bildirimDurumu: (_, ben) => bildirimDurumu(ben),
    async bildirimYaz({ ekle, sil, tercih = {} }, ben) {
      if (ekle && !String(ekle.endpoint).startsWith('https://')) throw hata('GECERSIZ', 'Bu tarayıcının bildirim adresi tanınmadı.');
      const b = await oku('bildirimler', {});
      for (const x of Object.values(b)) x.c = x.c.filter((u) => u !== sil && u !== (ekle || {}).endpoint);
      const k = b[ben.e] ||= { c: [] };
      if (ekle) k.c.push(ekle.endpoint);
      for (const t of ['yeni', 'termin']) if (typeof tercih[t] === 'boolean') k[t] = tercih[t];
      await yaz('bildirimler', b);
      return bildirimDurumu(ben);
    },
    async bildirimDene({ adres }, ben) {
      if (!((await oku('bildirimler', {}))[ben.e] || { c: [] }).c.includes(adres)) throw hata('GECERSIZ', 'Bu cihazda bildirim açık değil, kapatıp yeniden açın.');
      return {};
    },
    async mesaiYaz({ bas, son, gunler = [] }, ben) {
      if (!(bas >= 0 && son <= 24 && bas < son)) throw hata('GECERSIZ', 'Mesai bitişi başlangıcından sonra olmalı.');
      if (!gunler.length) throw hata('GECERSIZ', 'En az bir gün seçin.');
      await yaz('mesai', { bas, son, gunler: [...gunler].sort() });
      return bildirimDurumu(ben);
    },
    async kodIste({ eposta }) { if (!await bul(eposta)) throw hata('TANIMSIZ', 'Bu adres tanımlı değil. Yöneticiden sizi eklemesini isteyin.'); return {}; },
    async kodGir({ eposta, kod }) {
      const k = await bul(eposta);
      if (!k || String(kod).replace(/\D/g, '') !== KOD) throw hata('KOD', `Kod yanlış. Test modunda kod ${KOD}.`);
      return { oturum: `test|${k.e}`, ben: { e: k.e, a: k.a, y: k.y }, kisiler: adlar(await oku('kisiler', [])) };
    },
    async esitle({ bas, fark, ilk, degisen = [], kucukler = [] }, ben) {
      if ((degisen.length || kucukler.length) && SIRA[ben.y] < 2) throw hata('YETKI', 'Yalnız görme yetkiniz var.');
      const cevap = ilk ? { ben: { e: ben.e, a: ben.a, y: ben.y }, kisiler: adlar(await oku('kisiler', [])), githubBitis: '' } : {};
      cevap.surum = 2;
      const onceki = await oku('bas', '0');
      cevap.projeler = [];
      for (const p of degisen) cevap.projeler.push(await projeYaz(p, ben));
      for (const { p, f, v } of kucukler) await yerel.yaz('dosyalar', { yol: `kucuk/${p}/${f}`, veri: baytlar(v).buffer });
      cevap.bas = degisen.length ? await ilerlet() : onceki;
      if (onceki !== bas) {
        const hepsi = await yerel.hepsi('projeler');
        if (fark && bas) cevap.gelenler = hepsi.filter((k) => k.adim > Number(bas) && !degisen.some((p) => p.id === k.id)).map((k) => k.proje);
        else cevap.liste = Object.fromEntries(hepsi.map((k) => [k.id, k.sha]));
      }
      cevap.saat = Date.now();
      return cevap;
    },
    async projeler({ shalar }) {
      const hepsi = new Map((await yerel.hepsi('projeler')).map((k) => [k.sha, k.proje]));
      return { projeler: shalar.map((s) => hepsi.get(s) || null) };
    },
    async kucukler({ liste }) {
      return { veriler: await Promise.all(liste.map(async (y) => { const k = await yerel.oku('dosyalar', `kucuk/${y}`); return k ? base64(new Uint8Array(k.veri)) : null; })) };
    },
    async dosyaBasla({ id, boyut }) {
      if (await yerel.oku('dosyalar', `drive/${id}`)) return { bitti: true, drive: id };
      if (!yuklenen.has(id)) yuklenen.set(id, { bayt: new Uint8Array(boyut), alinan: 0 });
      return { alinan: yuklenen.get(id).alinan };
    },
    async dosyaParca({ id, bas, veri }) {
      const y = yuklenen.get(id);
      if (!y || y.alinan !== bas) throw hata('YENIDEN', 'Yükleme yeniden başlıyor.');
      const parca = baytlar(veri);
      y.bayt.set(parca, bas);
      y.alinan += parca.length;
      if (y.alinan < y.bayt.length) return { alinan: y.alinan };
      await yerel.yaz('dosyalar', { yol: `drive/${id}`, veri: y.bayt.buffer });
      yuklenen.delete(id);
      return { bitti: true, drive: id };
    },
    async dosyaOku({ drive, bas, boy }) {
      const k = await yerel.oku('dosyalar', `drive/${drive}`);
      if (!k) throw hata('YOK', 'Test modunda bu fotoğrafın yalnız küçük resmi var.');
      return { veri: base64(new Uint8Array(k.veri).subarray(bas, bas + boy)) };
    },
    kisiler: async () => goster(await oku('kisiler', [])),
    async kisiYaz({ eposta, ad, yetki }) {
      const e = String(eposta || '').trim().toLowerCase();
      const l = await oku('kisiler', []);
      if (!/^\S+@\S+\.[a-z]{2,}$/.test(e)) throw hata('GECERSIZ', 'Gmail adresini kontrol edin.');
      if (!String(ad || '').trim()) throw hata('GECERSIZ', 'Ad yazın.');
      let k = l.find((x) => x.e === e);
      if (k && k.sahip && yetki !== 'yonetici') throw hata('GECERSIZ', 'Kapıyı kuran hesap yönetici kalır.');
      if (!k) { k = { e }; l.push(k); }
      Object.assign(k, { a: String(ad).trim(), y: yetki, p: undefined });
      await yaz('kisiler', l);
      return goster(l);
    },
    async kisiSil({ eposta }) {
      const l = await oku('kisiler', []);
      const k = l.find((x) => x.e === eposta);
      if (!k || k.sahip) throw hata('GECERSIZ', 'Bu kişi çıkarılamaz.');
      k.p = true;
      await yaz('kisiler', l);
      const b = await oku('bildirimler', {});
      delete b[k.e];
      await yaz('bildirimler', b);
      return goster(l);
    },
    kapiDurumu: async () => ({ github: true, githubBitis: '', driveDolu: 6 * 2 ** 30, driveToplam: 15 * 2 ** 30 }),
    anahtarYaz: async () => { throw hata('GECERSIZ', 'Test modunda GitHub anahtarı girilmez.'); }
  };

  return {
    async cagir(islem, alanlar = {}) {
      if (gecikmeMs) await new Promise((r) => setTimeout(r, gecikmeMs));
      if (kopuk()) throw hata('BAGLANTI', 'Bağlantı yok: kayıtlar bu cihazda bekliyor.', { cevrimdisi: true });
      let ben = null;
      if (islem !== 'kodIste' && islem !== 'kodGir') {
        const adres = String(anahtar() || '').split('|')[1];
        if (!adres) throw hata('OTURUM', 'Giriş yapmanız gerekiyor.');
        ben = await bul(adres);
        if (!ben) throw hata('KALDIRILDI', 'Bu cihazın erişimi kaldırıldı.');
        if (SIRA[ben.y] < SIRA[GEREKEN[islem] || 'okur']) throw hata('YETKI', 'Bu işlem için yetkiniz yok.');
      }
      // IndexedDB'den ayrı kopya gelsin, uygulama kapının kaydını yerinde değiştiremesin
      return kilit(() => islemler[islem](JSON.parse(JSON.stringify(alanlar)), ben));
    },
    kisiler: () => oku('kisiler', []),
    /** Başka bir cihazdan yazılmış gibi */
    baskasiYazsin: (proje, adres) => kilit(async () => { await projeYaz(proje, await bul(adres)); await ilerlet(); }),
    projeler: async () => (await yerel.hepsi('projeler')).map((k) => k.proje),
    dolu: () => oku('hazir', false),
    /** Boş kapıyı doldurur: { kisiler, projeler, dosyalar: [{ yol, veri }] } */
    async doldur({ kisiler, projeler, dosyalar = [] }) {
      await yaz('kisiler', kisiler);
      for (const d of dosyalar) await yerel.yaz('dosyalar', d);
      for (const p of projeler) await yerel.yaz('projeler', { id: p.id, proje: p, sha: await gitKimligi(metneCevir(p)) });
      await ilerlet();
      await yaz('hazir', true);
    }
  };
}
