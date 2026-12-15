/* Proje verisinin kuralları: kimlik, birleştirme, arama. Tarayıcıya bağlı değildir, testler aynı kodu çalıştırır.

   Proje = { id, seriNo, firma, model, kapak, olusturma, guncelleme, silindi, kararlar: [], fotograflar: [] }
   Karar = { id, tarih (toplantı günü, yyyy-aa-gg), metin, olusturma, guncelleme, silindi }
   Foto  = { id, ad, uzanti, tip, boyut, en, boy, kararId, olusturma, guncelleme, silindi }

   Silme bir işarettir (silindi: true): kayıt dosyada kalır, başka cihazın eski kopyası onu geri getiremez. */

export const simdi = () => new Date().toISOString();

export function kisaKimlik(uzunluk = 6) {
  const harfler = 'abcdefghijkmnpqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint8Array(uzunluk))].map((b) => harfler[b % harfler.length]).join('');
}

const HARF = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

/** Arama ve dosya adı için: küçük harf, Türkçe harfler sade */
export function sade(metin) {
  return String(metin || '').toLocaleLowerCase('tr').replace(/[ığüşöçâîû]/g, (h) => HARF[h]).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const dosyaAdi = (metin) => sade(metin).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** Depoda klasör adı da budur: okunur olsun diye seri, firma, model; proje sonradan değişse de aynı kalır */
export function projeKimligi(seriNo, firma, model) {
  return [dosyaAdi(`${seriNo} ${firma} ${model}`), kisaKimlik(4)].filter(Boolean).join('-');
}

export const projeYolu = (id) => `projeler/${id}/proje.json`;
export const fotoYolu = (id, foto) => `projeler/${id}/fotograflar/${foto.id}.${foto.uzanti}`;
export const kucukYolu = (id, foto) => `projeler/${id}/kucuk/${foto.id}.jpg`;

export function yeniProje({ seriNo, firma, model }) {
  const an = simdi();
  return {
    id: projeKimligi(seriNo, firma, model), seriNo, firma, model,
    kapak: null, olusturma: an, guncelleme: an, kararlar: [], fotograflar: []
  };
}

/** Depoya yazılan metin. Aynı içerik her cihazda aynı metni vermeli: anahtarlar ve kayıtlar sıralanır */
export function metneCevir(proje) {
  const sirali = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  const liste = (l) => [...(l || [])].sort((a, b) => (a.id < b.id ? -1 : 1)).map(sirali);
  const { kararlar, fotograflar, ...ust } = proje;
  return `${JSON.stringify({ ...sirali(ust), kararlar: liste(kararlar), fotograflar: liste(fotograflar) }, null, 2)}\n`;
}

/** Son değiştirilen kazanır; aynı ansa metni büyük olan (iki cihaz da aynı sonucu bulur) */
function yenisi(a, b) {
  const ga = a.guncelleme || '';
  const gb = b.guncelleme || '';
  if (ga !== gb) return ga > gb ? a : b;
  const sirala = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  return sirala(a) >= sirala(b) ? a : b;
}

function listeBirlestir(a = [], b = []) {
  const sonuc = new Map(a.map((k) => [k.id, k]));
  for (const k of b) sonuc.set(k.id, sonuc.has(k.id) ? yenisi(sonuc.get(k.id), k) : k);
  return [...sonuc.values()];
}

/** İki cihazın aynı projesi: hiçbir karar ya da fotoğraf düşmez, her kaydın yeni hâli kalır */
export function birlestir(a, b) {
  const { kararlar: ka, fotograflar: fa, ...ua } = a;
  const { kararlar: kb, fotograflar: fb, ...ub } = b;
  return { ...yenisi(ua, ub), kararlar: listeBirlestir(ka, kb), fotograflar: listeBirlestir(fa, fb) };
}

/** Depodan gelen dosya; okunamayan dosya programı durdurmaz */
export function metindenOku(metin, id) {
  const p = JSON.parse(metin);
  if (!p || typeof p !== 'object' || p.id !== id) throw new Error(`Proje dosyası okunamadı: ${id}`);
  return { ...p, kararlar: Array.isArray(p.kararlar) ? p.kararlar : [], fotograflar: Array.isArray(p.fotograflar) ? p.fotograflar : [] };
}

/** Yeni toplantı üstte; aynı toplantıda yazılış sırası */
export const kararlar = (proje) => proje.kararlar.filter((k) => !k.silindi)
  .sort((a, b) => b.tarih.localeCompare(a.tarih) || a.olusturma.localeCompare(b.olusturma));

export const fotograflar = (proje) => proje.fotograflar.filter((f) => !f.silindi)
  .sort((a, b) => b.olusturma.localeCompare(a.olusturma) || b.id.localeCompare(a.id));

export function kapakFotosu(proje) {
  const hepsi = fotograflar(proje);
  return hepsi.find((f) => f.id === proje.kapak) || hepsi[hepsi.length - 1] || null;
}

export const sonHareket = (proje) => [proje, ...proje.kararlar, ...proje.fotograflar]
  .reduce((son, k) => ((k.guncelleme || '') > son ? k.guncelleme : son), '');

/** Aramadaki her kelime proje bilgisinde ya da kararlarda geçmeli.
    @returns null (uymuyor) ya da { karar } (kelime yalnız kararda bulunduysa o karar) */
export function ara(proje, sorgu) {
  const kelimeler = sade(sorgu).split(/\s+/).filter(Boolean);
  if (!kelimeler.length) return { karar: null };
  const baslik = sade(`${proje.seriNo} ${proje.firma} ${proje.model}`);
  const kalan = kelimeler.filter((k) => !baslik.includes(k));
  if (!kalan.length) return { karar: null };
  const karar = kararlar(proje).find((k) => {
    const metin = sade(k.metin);
    return kalan.every((kelime) => metin.includes(kelime));
  });
  return karar ? { karar } : null;
}
