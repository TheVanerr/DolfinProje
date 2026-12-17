/* Bu cihazdaki depo (IndexedDB). Testlerde aynı arayüzün bellekteki hâli kullanılır.
   projeler    { id, proje, kirli, taban }           kirli: depoya gönderilecek, taban: depoda bilinen dosya kimliği
   dosyalar    { yol, veri: ArrayBuffer }            fotoğrafın değiştirilmemiş baytları
   dosyaBilgi  { yol, boyut, bekliyor, hata, zaman } bekliyor: henüz gönderilmedi
   durum       { ad, deger }                         bas: son görülen commit */

const TABLOLAR = { projeler: 'id', dosyalar: 'yol', dosyaBilgi: 'yol', durum: 'ad' };

export function bellekYerel() {
  const t = Object.fromEntries(Object.keys(TABLOLAR).map((ad) => [ad, new Map()]));
  const kopya = (v) => (v === undefined ? undefined : structuredClone(v));
  return {
    oku: async (tablo, anahtar) => kopya(t[tablo].get(anahtar)),
    hepsi: async (tablo) => [...t[tablo].values()].map(kopya),
    yaz: async (tablo, kayit) => { t[tablo].set(kayit[TABLOLAR[tablo]], kopya(kayit)); },
    sil: async (tablo, anahtar) => { t[tablo].delete(anahtar); },
    async degistir(tablo, anahtar, fn) {
      const yeni = fn(kopya(t[tablo].get(anahtar)));
      if (yeni) t[tablo].set(anahtar, kopya(yeni));
      return yeni;
    }
  };
}

export function tarayiciYerel(ad) {
  let acilis = null;
  const ac = () => {
    acilis ||= new Promise((tamam, olmadi) => {
      const istek = indexedDB.open(ad, 1);
      istek.onupgradeneeded = () => {
        for (const [tablo, keyPath] of Object.entries(TABLOLAR)) istek.result.createObjectStore(tablo, { keyPath });
      };
      istek.onsuccess = () => tamam(istek.result);
      istek.onerror = () => olmadi(istek.error);
    });
    return acilis;
  };
  const calistir = async (tablo, kip, is) => {
    const db = await ac();
    return new Promise((tamam, olmadi) => {
      const islem = db.transaction(tablo, kip);
      let sonuc;
      is(islem.objectStore(tablo), (v) => { sonuc = v; });
      islem.oncomplete = () => tamam(sonuc);
      islem.onerror = () => olmadi(islem.error);
      islem.onabort = () => olmadi(islem.error);
    });
  };
  const sor = (tablo, istek) => calistir(tablo, 'readonly', (s, ver) => {
    const i = istek(s);
    i.onsuccess = () => ver(i.result);
  });
  return {
    oku: (tablo, anahtar) => sor(tablo, (s) => s.get(anahtar)),
    hepsi: (tablo) => sor(tablo, (s) => s.getAll()),
    yaz: (tablo, kayit) => calistir(tablo, 'readwrite', (s) => { s.put(kayit); }),
    sil: (tablo, anahtar) => calistir(tablo, 'readwrite', (s) => { s.delete(anahtar); }),
    /** Oku ve yaz tek işlemde: iki sekme aynı projeyi değiştirirse ikisi de kalır */
    degistir: (tablo, anahtar, fn) => calistir(tablo, 'readwrite', (s, ver) => {
      const i = s.get(anahtar);
      i.onsuccess = () => {
        const yeni = fn(i.result);
        if (yeni) s.put(yeni);
        ver(yeni);
      };
    }),
    /** Çıkışta: bu cihazdaki bütün kayıtlar tek işlemde silinir (yalnız tarayıcıda) */
    async bosalt() {
      const db = await ac();
      const islem = db.transaction(Object.keys(TABLOLAR), 'readwrite');
      for (const tablo of Object.keys(TABLOLAR)) islem.objectStore(tablo).clear();
      db.close(); // bu işlem biter, yenisi açılamaz: yoldan gelen yanıt kayıtları geri getiremez
      await new Promise((tamam, olmadi) => { islem.oncomplete = tamam; islem.onabort = () => olmadi(islem.error); });
    }
  };
}
