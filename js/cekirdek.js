/* Proje verisinin kuralları: kimlik, birleştirme, arama. Tarayıcıya bağlı değildir, testler aynı kodu çalıştırır.

   Proje = { id, seriNo, firma, model, kapak, bitti (tamamlandığı an), olusturma, silindi, kararlar: [], fotograflar: [], toplantilar: [], onaylar: [] }
   Karar = { id, tur, tarih (toplantı günü, yyyy-aa-gg), metin, sorumlu, termin, yapildi (an), yapan, olusturma, silindi }
           Toplantıda yazılan her satır budur. tur: 'not' (konuşulan), 'karar', 'is' (yapılacak); sorumlu, termin ve yapildi yalnız işte olur
   Toplantı = { id (günün kendisi), saat ("14:30"), katilanlar ("Ali, Veli"), olusturma }; katılan ya da saat yazılınca oluşur. Kimlik gün olduğu için
           iki cihaz aynı toplantıyı ayrı ayrı açarsa tek kayıtta birleşir
   Foto  = { id, ad, uzanti, tip, boyut, en, boy, kucuk, kararId, olusturma, silindi, drive, sha256 (Drive'a ulaşınca) }
           Onaya gönderilen dosya da buradadır: surum (hangi sürümün dosyası) ve ozet (seçildiği andaki SHA-256) alanları olur
   Onay  = { id: 'kimlik' | 'panel' | 'tasima', olusturma, surumler: [] }; bir projede her türden tek kayıt vardır
   Sürüm = { id, onaylayanlar ("u1, u2": ekip üyelerinin kimlikleri), aciklama, boy, en, yukseklik (mm), agirlik (kg), tasima, olusturma, silindi, cevaplar: [] }
           Gönderildikten sonra içeriği değişmez, düzeltme yeni sürümdür
   Cevap = { id, uye, sonuc: 'onay' | 'duzeltme', metin, icerik (onayladığı içerik, surumImzasi), olusturma, silindi }

   Oluşturulduktan sonra alanlar yalnız alanYaz ile değişir: kayit.an = { alan: değiştiği an } birleştirmenin ölçüsüdür.
   yazan, degistiren ve yapan alanlarını kapı işler. Silme bir işarettir (silindi: true): kayıt dosyada kalır, başka cihazın
   eski kopyası onu geri getiremez. */

let saatFarki = 0;
/** Cihazın saati yanlışsa damgalar sunucunun saatine göre yazılır, yoksa hep o cihaz kazanır ya da kaybeder */
export function saatAyarla(sunucu) {
  const fark = sunucu - Date.now();
  saatFarki = Math.abs(fark) > 30000 ? fark : 0;
}
export const simdi = () => new Date(Date.now() + saatFarki).toISOString();

function kisaKimlik(uzunluk) {
  const harfler = 'abcdefghijkmnpqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint8Array(uzunluk))].map((b) => harfler[b % harfler.length]).join('');
}
export const kayitKimligi = (an) => `${an.slice(0, 19).replace(/\D/g, '')}-${kisaKimlik(6)}`;

const HARF = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

/** Arama ve dosya adı için: küçük harf, Türkçe harfler sade */
export function sade(metin) {
  return String(metin || '').toLocaleLowerCase('tr').replace(/[ığüşöçâîû]/g, (h) => HARF[h]).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Depoda dosya adı da budur: okunur olsun diye seri, firma, model; proje sonradan değişse de aynı kalır */
export function projeKimligi(seriNo, firma, model) {
  const ad = sade(`${seriNo} ${firma} ${model}`).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return [ad, kisaKimlik(4)].filter(Boolean).join('-');
}

export function yeniProje({ seriNo, firma, model }) {
  return { id: projeKimligi(seriNo, firma, model), seriNo, firma, model, olusturma: simdi(), kararlar: [], fotograflar: [] };
}

/** Değişen alanları yazar ve damgalar; aynı kalan alan damgalanmaz */
export function alanYaz(kayit, alanlar) {
  for (const [ad, deger] of Object.entries(alanlar)) {
    if ((kayit[ad] ?? null) === (deger ?? null)) continue;
    const onceki = (kayit.an && kayit.an[ad]) || '';
    let an = simdi();
    if (an <= onceki) an = new Date(Date.parse(onceki) + 1).toISOString(); // saat geri kaysa da son yazılan kalır
    kayit[ad] = deger ?? null;
    kayit.an = { ...kayit.an, [ad]: an };
  }
  return kayit;
}

/** Toplantının bilgisi; kaydı yoksa açar */
export function toplantiYaz(proje, gun, alanlar) {
  proje.toplantilar ||= [];
  let t = proje.toplantilar.find((x) => x.id === gun);
  if (!t) {
    t = { id: gun, olusturma: simdi() };
    proje.toplantilar.push(t);
  }
  return alanYaz(t, alanlar);
}

/** Toplantıyı siler: o günün kayıtları ve onlara eklenmiş fotoğraflar işaretlenir, katılanlar ve saat boşalır.
    @returns geri(proje): silineni projenin o anki hâline geri koyar */
export function toplantiSil(proje, gun) {
  const kayitlar = new Set(proje.kararlar.filter((k) => k.tarih === gun && !k.silindi).map((k) => k.id));
  const fotolar = new Set(proje.fotograflar.filter((f) => !f.silindi && kayitlar.has(f.kararId)).map((f) => f.id));
  const { katilanlar: kimler = null, saat = null } = (proje.toplantilar || []).find((t) => t.id === gun) || {};
  const isaretle = (p, silindi) => {
    for (const k of p.kararlar) if (kayitlar.has(k.id)) alanYaz(k, { silindi });
    for (const f of p.fotograflar) if (fotolar.has(f.id)) alanYaz(f, { silindi });
    if (kimler || saat) toplantiYaz(p, gun, silindi ? { katilanlar: null, saat: null } : { katilanlar: kimler, saat });
  };
  isaretle(proje, true);
  return (p) => isaretle(p, false);
}

/* ── Birleştirme: kapi/Kod.gs ile aynı kural (test/kapi.test.js ikisini karşılaştırır) ── */

const kayitListesi = (v) => Array.isArray(v) && v.every((k) => k && typeof k === 'object' && typeof k.id === 'string');

function listeBirlestir(bizdeki, depodaki) {
  const b = new Map(bizdeki.map((k) => [k.id, k]));
  const d = new Map(depodaki.map((k) => [k.id, k]));
  return [...new Set([...d.keys(), ...b.keys()])].map((id) => birlestir(b.get(id) || {}, d.get(id) || {}));
}

/** Alan alan yeni olan kalır, eşitlikte depodaki kalır. Hiçbir karar ya da fotoğraf düşmez: dolu bir kayıt listesinin
    karşısına gelen başka değer yok sayılır */
export function birlestir(bizdeki, depodaki) {
  const b = { __proto__: null, ...bizdeki.an };
  const d = { __proto__: null, ...depodaki.an };
  const sonuc = {};
  const an = {};
  for (const k of new Set([...Object.keys(bizdeki), ...Object.keys(depodaki)])) {
    if (k === 'an' || !/^[A-Za-z][A-Za-z0-9]{0,30}$/.test(k)) continue;
    const bl = Object.hasOwn(bizdeki, k) && kayitListesi(bizdeki[k]);
    const dl = Object.hasOwn(depodaki, k) && kayitListesi(depodaki[k]);
    const bv = Object.hasOwn(bizdeki, k) && (bl || !dl || !depodaki[k].length);
    const dv = Object.hasOwn(depodaki, k) && (dl || !bl || !bizdeki[k].length);
    const yeni = !dv || (bv && (b[k] || '') > (d[k] || ''));
    const z = yeni ? b[k] : d[k];
    if (z) an[k] = z;
    if ((bl || !bv) && (dl || !dv)) sonuc[k] = listeBirlestir(bv ? bizdeki[k] : [], dv ? depodaki[k] : []);
    else sonuc[k] = yeni ? bizdeki[k] : depodaki[k];
  }
  if (Object.keys(an).length) sonuc.an = an;
  return sonuc;
}

function sirala(v) {
  if (Array.isArray(v)) {
    const l = v.map(sirala);
    return kayitListesi(v) ? l.sort((a, b) => (a.id < b.id ? -1 : 1)) : l;
  }
  if (!v || typeof v !== 'object') return v;
  const anahtarlar = Object.keys(v).sort((a, b) => Array.isArray(v[a]) - Array.isArray(v[b]) || (a < b ? -1 : 1));
  return Object.fromEntries(anahtarlar.map((k) => [k, sirala(v[k])]));
}
/** Depodaki dosyanın metni: aynı içerik hep aynı metni verir */
export const metneCevir = (proje) => `${JSON.stringify(sirala(proje), null, 2)}\n`;

/* ── Okuma ── */

/** Bozuk yazılmış tek bir kayıt ekranları durdurmasın: gereken alanları yazı olmayan kayıt gösterilmez */
const gecerli = (...alanlar) => (k) => !k.silindi && alanlar.every((a) => typeof k[a] === 'string');

/** Türü yazılmamış kayıt ilk sürümdendir: o zaman her kayıt işaretlenebilirdi */
export const turu = (kayit) => (kayit.tur === 'not' || kayit.tur === 'karar' ? kayit.tur : 'is');

/** Yeni toplantı üstte; aynı toplantıda yazılış sırası */
export const kararlar = (proje) => proje.kararlar.filter(gecerli('metin', 'tarih', 'olusturma'))
  .sort((a, b) => b.tarih.localeCompare(a.tarih) || a.olusturma.localeCompare(b.olusturma));

/** Toplantıların fotoğrafları; onaya gönderilen dosyalar surumDosyalari ile okunur */
export const fotograflar = (proje) => proje.fotograflar.filter((f) => !f.surum && gecerli('olusturma')(f))
  .sort((a, b) => b.olusturma.localeCompare(a.olusturma) || b.id.localeCompare(a.id));

export function kapakFotosu(proje) {
  const hepsi = fotograflar(proje);
  return hepsi.find((f) => f.id === proje.kapak) || hepsi[hepsi.length - 1] || null;
}

/** "Ali, Veli" → iki kişi */
export const adlar = (metin) => (typeof metin === 'string' ? metin.split(',').map((s) => s.trim()).filter(Boolean) : []);
export const sorumlular = (karar) => adlar(karar.sorumlu);
export const katilanlar = (proje, gun) => adlar(((proje.toplantilar || []).find((t) => t.id === gun) || {}).katilanlar);

/** "14:30"; yazılmamışsa '' */
export const toplantiSaati = (proje, gun) => {
  const { saat } = (proje.toplantilar || []).find((t) => t.id === gun) || {};
  return /^\d\d:\d\d$/.test(saat) ? saat : '';
};

/** Toplantı günleri, yenisi üstte: kaydı, katılanı ya da saati olan her gün */
export const toplantiGunleri = (proje) => [...new Set([
  ...kararlar(proje).map((k) => k.tarih),
  ...(proje.toplantilar || []).map((t) => t.id).filter((gun) => katilanlar(proje, gun).length || toplantiSaati(proje, gun))
])].sort().reverse();

const surumleri = (proje) => (proje.onaylar || []).flatMap((o) => o.surumler || []);
export const sonHareket = (proje) => [proje, ...proje.kararlar, ...proje.fotograflar, ...(proje.toplantilar || []), ...surumleri(proje), ...surumleri(proje).flatMap((s) => s.cevaplar || [])]
  .flatMap((k) => [k.olusturma, ...Object.values(k.an || {})])
  .filter((an) => typeof an === 'string')
  .reduce((son, an) => (an > son ? an : son), '');

/* ── Ekip: toplantıda ve işte seçilen kişiler. Projelerle birlikte eşitlenen tek bir kayıttır, projelerin arasında görünmez ──
   { id: EKIP, kararlar: [], fotograflar: [], uyeler: [{ id, ad, hesap (giriş yaptığı adres), olusturma, silindi }] } */

export const EKIP = 'ekip-listesi';
export const yeniEkip = () => ({ id: EKIP, olusturma: simdi(), kararlar: [], fotograflar: [], uyeler: [] });
/** Eklenme sırasıyla */
export const ekipUyeleri = (kayit) => butunUyeler(kayit).filter((u) => !u.silindi);
/** Çıkarılanlar da içinde: verdikleri onay adlarıyla görünmeye devam eder */
export const butunUyeler = (kayit) => ((kayit && kayit.uyeler) || []).filter((u) => typeof u.ad === 'string' && typeof u.olusturma === 'string').sort((a, b) => a.olusturma.localeCompare(b.olusturma));

/** Aynı adı bir kez bırakır; ilk görülen yerinde kalır */
export function tekAdlar(liste) {
  const tek = new Map();
  for (const ad of liste) if (ad && !tek.has(sade(ad))) tek.set(sade(ad), ad);
  return [...tek.values()];
}

/** Aynı model makinelerin öteki projelerinde alınmış kararlar, yenisi üstte: [{ proje, kayit }] */
export function modelinKararlari(projeler, proje) {
  const model = sade(proje.model).replace(/[^a-z0-9]/g, '');
  if (!model) return [];
  return projeler.filter((p) => p.id !== proje.id && sade(p.model).replace(/[^a-z0-9]/g, '') === model)
    .flatMap((p) => kararlar(p).filter((k) => turu(k) === 'karar').map((kayit) => ({ proje: p, kayit })))
    .sort((a, b) => b.kayit.olusturma.localeCompare(a.kayit.olusturma));
}

/* ── Onaylar: üretime girmeden önce onaylanacak tasarımlar. Onay projeye değil, o sürümün içeriğine verilir ── */

/** dosya: tasarım dosyası şart · olcu: boyutlar ve taşınma şekli şart */
export const ONAYLAR = [
  { id: 'kimlik', ad: 'Makine kimlik etiketi', kisa: 'Kimlik etiketi', dosya: true },
  { id: 'panel', ad: 'Makine panel etiketi', kisa: 'Panel etiketi', dosya: true },
  { id: 'tasima', ad: 'Makine boyutları ve taşınma şekli', kisa: 'Boyut ve taşıma', olcu: true }
];
export const TASIMALAR = ['Tır', 'Kamyon', '20 ft konteyner', '40 ft konteyner', '40 ft HC konteyner', 'Lowbed'];

const eskiden = (a, b) => a.olusturma.localeCompare(b.olusturma) || a.id.localeCompare(b.id);
export const surumDosyalari = (proje, surum) => proje.fotograflar.filter((f) => f.surum === surum.id && gecerli('olusturma')(f)).sort(eskiden);

/** Onaylananın kendisi: ölçüler, taşıma ve dosyaların parmak izleri. Biri sonradan değişirse verilmiş onaylar sayılmaz */
export const surumImzasi = (proje, surum) => JSON.stringify([
  ...['boy', 'en', 'yukseklik', 'agirlik', 'tasima', 'aciklama'].map((a) => surum[a] ?? null), ...surumDosyalari(proje, surum).map((f) => [f.id, f.ozet ?? null])
]);

/** Yeni sürüm ekler; önceki sürüm geçmişte kalır, onay baştan başlar. kimlik: dosyalarının `surum` alanı */
export function surumEkle(proje, tur, kimlik, alanlar) {
  proje.onaylar ||= [];
  let o = proje.onaylar.find((x) => x.id === tur);
  if (!o) proje.onaylar.push(o = { id: tur, olusturma: simdi(), surumler: [] });
  (o.surumler ||= []).push({ id: kimlik, ...alanlar, olusturma: simdi(), cevaplar: [] });
}

export function cevapEkle(proje, surum, { uye, sonuc, metin }) {
  const an = simdi();
  (surum.cevaplar ||= []).push({ id: kayitKimligi(an), uye, sonuc, metin: metin || null, icerik: surumImzasi(proje, surum), olusturma: an });
}

/** Cevap yalnız sahibinin kendi hesabından ve bu içerik için verildiyse sayılır. yazan'ı kapı işler; henüz gönderilmemiş cevap bu cihazdakinindir */
function gecerliCevap(surum, imza, uye, ben) {
  const l = (surum.cevaplar || []).filter((c) => gecerli('olusturma', 'sonuc')(c) && c.uye === uye.id && c.icerik === imza && uye.hesap
    && (c.yazan || ben) === uye.hesap && (!c.degistiren || c.degistiren === c.yazan));
  return l.sort(eskiden).pop() || null;
}

function surumOku(proje, surum, no, uyeler, ben) {
  const imza = surumImzasi(proje, surum);
  const kisiler = [...new Set(adlar(surum.onaylayanlar))].map((id) => {
    const uye = uyeler.find((u) => u.id === id) || { id, ad: 'Ekipte yok' };
    return { uye, cevap: gecerliCevap(surum, imza, uye, ben) };
  });
  const say = (sonuc) => kisiler.filter((k) => k.cevap && k.cevap.sonuc === sonuc).length;
  const durum = say('duzeltme') ? 'duzeltme' : kisiler.length && say('onay') === kisiler.length ? 'hazir' : 'bekliyor';
  return { surum, no, kisiler, durum, onay: say('onay'), dosyalar: surumDosyalari(proje, surum) };
}

/** Bir türün son sürümü ve durumu. uyeler: ekipten çıkarılanlar dahil bütün üyeler; ben: giriş yapanın adresi.
    @returns { tur, durum: 'yok' | 'bekliyor' | 'duzeltme' | 'hazir', surum, no, kisiler: [{ uye, cevap }], onay (sayısı), dosyalar, eskiler,
               beklenen: 'onay' (benden onay bekleniyor) | 'surum' (düzeltilmiş dosya benden bekleniyor) | '' } */
export function onayDurumu(proje, tur, uyeler, ben = '') {
  const kayit = (proje.onaylar || []).find((o) => o.id === tur.id) || {};
  const hepsi = (kayit.surumler || []).filter((s) => ['onaylayanlar', 'olusturma'].every((a) => typeof s[a] === 'string')).sort(eskiden)
    .map((s, i) => surumOku(proje, s, i + 1, uyeler, ben)).filter((s) => !s.surum.silindi);
  const son = hepsi.pop();
  if (!son) return { tur, durum: 'yok', kisiler: [], onay: 0, dosyalar: [], eskiler: [], beklenen: '' };
  const bekleyen = !!ben && son.durum === 'bekliyor' && son.kisiler.some((k) => k.uye.hesap === ben && !k.cevap);
  const duzeltecek = !!ben && son.durum === 'duzeltme' && (son.surum.yazan || ben) === ben;
  return { tur, ...son, eskiler: hepsi.reverse(), beklenen: bekleyen ? 'onay' : duzeltecek ? 'surum' : '' };
}

/** Süren projeler, üç onayıyla: benden beklenen üstte, sonra son hareket */
export function onayListesi(projeler, uyeler, ben = '') {
  return projeler.filter((p) => !p.bitti).map((proje) => ({ proje, onaylar: ONAYLAR.map((tur) => onayDurumu(proje, tur, uyeler, ben)) }))
    .map((x) => ({ ...x, benden: x.onaylar.filter((o) => o.beklenen).length, hazir: x.onaylar.filter((o) => o.durum === 'hazir').length, an: sonHareket(x.proje) }))
    .sort((a, b) => !!b.benden - !!a.benden || b.an.localeCompare(a.an));
}

/* ── Takvim: günler yazıdır (yyyy-aa-gg), saat dilimine girmez ── */

export function gunEkle(gun, n) {
  const d = new Date(`${gun}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Ayın takvim sayfası (ay: yyyy-aa): pazartesiden başlayan altı hafta */
export function aySayfasi(ay) {
  const ilk = `${ay}-01`;
  const bas = gunEkle(ilk, -((new Date(`${ilk}T12:00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => gunEkle(bas, i));
}

export const acikMi = (kayit) => turu(kayit) === 'is' && !kayit.yapildi;
export const gecikti = (karar, bugun) => !!karar.termin && acikMi(karar) && karar.termin < bugun;

/** Termine kalan ya da termini geçen süre. İşin süresi termin gününün sonunda dolar (gecikti ile aynı an).
    @returns { gecti, yakin (iki günden az kaldı), yazi: "6 gün 11 saat 4 dakika kaldı" }; termin gün değilse null */
export function kalanSure(termin, an = Date.now()) {
  if (!/^\d{4}-\d\d-\d\d$/.test(termin) || Number.isNaN(Date.parse(termin))) return null;
  const fark = new Date(`${gunEkle(termin, 1)}T00:00`).getTime() - an;
  const dk = Math.max(1, Math.ceil(Math.abs(fark) / 60000));
  const gun = Math.floor(dk / 1440);
  const saat = Math.floor((dk % 1440) / 60);
  const gecti = fark <= 0;
  return { gecti, yakin: !gecti && gun < 2, yazi: `${gun ? `${gun} gün ` : ''}${gun || saat ? `${saat} saat ` : ''}${dk % 60} dakika ${gecti ? 'gecikti' : 'kaldı'}` };
}

/** Süren projelerin yapılmamış işleri, proje proje; termini en yakın olan üstte, terminsizler sonda */
export function acikIsler(projeler, sorumlu = '') {
  const aranan = sade(sorumlu);
  const sira = (a, b) => String(a.termin || '9').localeCompare(String(b.termin || '9')) || a.tarih.localeCompare(b.tarih) || a.olusturma.localeCompare(b.olusturma);
  return projeler.filter((p) => !p.bitti)
    .map((proje) => ({ proje, kararlar: kararlar(proje).filter((k) => acikMi(k) && (!aranan || sorumlular(k).some((s) => sade(s) === aranan))).sort(sira) }))
    .filter((g) => g.kararlar.length)
    .sort((a, b) => sira(a.kararlar[0], b.kararlar[0]));
}

/** Açık işler aciliyetine göre: { geciken, yakin (bugünden 7 gün sonrasına kadar), sonra (terminsizler dahil) }, her biri [{ proje, kayit }] */
export function isGruplari(projeler, bugun, sorumlu = '') {
  const sinir = gunEkle(bugun, 7);
  const g = { geciken: [], yakin: [], sonra: [] };
  const hepsi = acikIsler(projeler, sorumlu).flatMap(({ proje, kararlar: l }) => l.map((kayit) => ({ proje, kayit })))
    .sort((a, b) => String(a.kayit.termin || '9').localeCompare(String(b.kayit.termin || '9')));
  for (const x of hepsi) g[gecikti(x.kayit, bugun) ? 'geciken' : x.kayit.termin && x.kayit.termin <= sinir ? 'yakin' : 'sonra'].push(x);
  return g;
}

/** Aramadaki her kelime proje bilgisinde ya da kararda (sorumlusu dahil) geçmeli.
    @returns null (uymuyor) ya da { karar } (kelime yalnız kararda bulunduysa o karar) */
export function ara(proje, sorgu) {
  const baslik = sade(`${proje.seriNo} ${proje.firma} ${proje.model}`);
  const kalan = sade(sorgu).split(/\s+/).filter((k) => !baslik.includes(k));
  if (!kalan.length) return { karar: null };
  const karar = kararlar(proje).find((k) => {
    const metin = sade(`${k.metin} ${k.sorumlu || ''}`);
    return kalan.every((kelime) => metin.includes(kelime));
  });
  return karar ? { karar } : null;
}

/** Yöneticinin yapıştırdığı liste: satır, virgül ya da noktalı virgülle ayrılır, adresin yanında ad olabilir.
    "Ali Yılmaz ali@example.com" → { ad: 'Ali Yılmaz', eposta }. Ad yoksa adresten türetilir: ali.yilmaz@… → Ali Yilmaz.
    Adres bulunamayan parça { ad, eposta: '' } olarak döner */
export function kisiListesi(metin) {
  return String(metin || '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).map((parca) => {
    const eposta = (parca.match(/[^\s<>()"']+@[^\s<>()"']+/) || [''])[0];
    const ad = parca.replace(eposta, '').replace(/[<>()"']/g, '').replace(/\s+/g, ' ').trim();
    const turetilen = eposta.split('@')[0].split('+')[0].split(/[._-]+/).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1)).join(' ');
    return { ad: ad || turetilen, eposta: eposta.toLowerCase() };
  });
}
