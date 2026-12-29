/* Test modunun örnek verisi. Bütün adlar uydurmadır; günler bugüne göre kurulur ki geciken ve yaklaşan işler hep bulunsun.
   Yeni bir özelliğin ekranda görünmesi için gereken kayıt buraya eklenir. */

import { gunOku } from './arac.js';
import { EKIP } from './cekirdek.js';

export const KISILER = [
  { e: 'yonetici@example.com', a: 'Deniz Yönetici', y: 'yonetici', sahip: true },
  { e: 'ali@example.com', a: 'Ali Yılmaz', y: 'yazar' },
  { e: 'ayse@example.com', a: 'Ayşe', y: 'yazar' },
  { e: 'izleyen@example.com', a: 'Can İzleyen', y: 'okur' }
];
const [DENIZ, ALI, AYSE] = KISILER.map((k) => k.e);

/** gelistirme: yalnız yerel sunucuda görünen 8 proje de gelsin mi
    @returns { projeler, resimler: [{ pid, id, yazi, renk, tarih, kararId }] } */
export function ornekKayitlar(simdi = new Date(), gelistirme = false) {
  const gun = (n) => { const d = new Date(simdi); d.setDate(d.getDate() + n); return gunOku(d); };
  const an = (n, sira) => new Date(Date.parse(`${gun(n)}T07:00:00.000Z`) + sira * 60000).toISOString();
  const resimler = [];
  /** [tür, metin, { sorumlu, termin (gün farkı), yapildi (gün farkı), yazan, resim: [yazı, renk] }] */
  const proje = (id, seriNo, firma, model, toplantilar, ek = {}) => {
    const p = { id, seriNo, firma, model, olusturma: an(-60, 0), yazan: DENIZ, kararlar: [], fotograflar: [], toplantilar: [], ...ek };
    for (const [n, katilanlar, satirlar] of toplantilar) {
      if (katilanlar) p.toplantilar.push({ id: gun(n), saat: n ? '14:30' : null, katilanlar, olusturma: an(n, 0), yazan: DENIZ });
      satirlar.forEach(([tur, metin, x = {}], i) => {
        const kid = `${id}-${-n}-${i}`;
        p.kararlar.push({
          id: kid, tur, tarih: gun(n), metin, olusturma: an(n, i + 1), yazan: x.yazan || DENIZ, sorumlu: x.sorumlu || null,
          termin: x.termin === undefined ? null : gun(x.termin), yapildi: x.yapildi === undefined ? null : an(x.yapildi, 90), yapan: x.yapildi === undefined ? null : ALI
        });
        if (x.resim) resimler.push({ pid: id, id: `f-${kid}`, yazi: x.resim[0], renk: x.resim[1], tarih: an(n, i + 1), kararId: kid });
      });
    }
    return p;
  };
  const projeler = [
    proje('ornek-otomotiv', '2600101', 'Örnek Otomotiv A.Ş.', 'KBN 1B', [
      [-21, 'Deniz Yönetici, Ali Yılmaz', [
        ['not', 'İlk yerleşim gösterildi. Müşteri yükleme tarafının sağda olmasını istiyor.'],
        ['karar', 'Yükleme kapısı sağ tarafta olacak.'],
        ['is', 'Yerleşim çizimi güncellenecek', { sorumlu: 'Ali Yılmaz', termin: -14, yapildi: -15 }],
        ['is', 'Pompa debisi ölçülüp rapor edilecek', { sorumlu: 'Ayşe Kaya', termin: -4 }]]],
      [-7, 'Deniz Yönetici, Ali Yılmaz, Ayşe Kaya, Mehmet Bey (müşteri)', [
        ['not', 'Sepet ölçüsü konuşuldu. Mevcut tasarım 500x400, müşterinin parçası 560 mm.', { yazan: AYSE, resim: ['Mevcut sepet', '#5b6472'] }],
        ['karar', 'Sepet 600x400 olacak, kabin genişliği 80 mm artırılacak.'],
        ['is', 'Yeni kabin sacı çizilecek', { sorumlu: 'Ali Yılmaz, Ayşe Kaya', termin: 5, resim: ['Kabin', '#8a3b3b'] }],
        ['is', 'Elektrik şeması müşteriye gönderilecek', { sorumlu: 'Ayşe Kaya', termin: 12, yazan: ALI }]]],
      [0, 'Deniz Yönetici, Ali Yılmaz', [
        ['not', 'Kurutma süresi 90 saniye. Müşteri 60 saniyenin altını istiyor.', { yazan: ALI }],
        ['is', 'Daha güçlü fan için teklif alınacak', { sorumlu: 'Deniz Yönetici', termin: 7 }]]]]),
    proje('ornek-rulman', '2600102', 'Deneme Rulman Ltd.', 'KBN 2', [
      [-2, 'Ali Yılmaz, Ayşe Kaya', [
        ['karar', 'Nozullar paslanmaz olacak.', { yazan: AYSE, resim: ['Nozul', '#3d5a80'] }],
        ['is', 'Nozul siparişi verilecek', { sorumlu: 'Ayşe Kaya', termin: 1 }]]]]),
    proje('ornek-uzun', '2600103-REVİZYON-B', 'Uzun Adlı Uluslararası Makine Sanayi ve Dış Ticaret Anonim Şirketi', 'TNL 4000 SÜREKLİ TİP', [
      [-1, Array.from({ length: 9 }, (_, i) => `Katılımcı Numara ${i + 1}`).join(', '), [
        ['not', `Uzun not: ${'Konuşma uzadıkça satır da uzar ve ekranın düzgün kırması beklenir. '.repeat(8).trim()}`],
        ['not', `Boşluksuz_uzun_dosya_adı_${'x'.repeat(90)}.pdf`],
        ['is', 'Alt satırlı iş:\n- birinci madde\n- ikinci madde', { sorumlu: 'Katılımcı Numara 1, Katılımcı Numara 2, Katılımcı Numara 3' }]]]]),
    proje('ornek-bos', '2600104', 'Yeni Müşteri', 'KBN 1B', []),
    proje('ornek-biten', '2500087', 'Örnek Otomotiv A.Ş.', 'KBN 3', [[-40, 'Deniz Yönetici', [['karar', 'Makine sevk edildi.']]]], { bitti: an(-30, 0) })
  ];
  // Dolu listeyi yerel sunucuda görmek için. Firma adları uydurmadır
  if (gelistirme) {
    projeler.push(
      proje('ornek-yelkovan', '2600105', 'Yelkovan Dişli Sanayi A.Ş.', 'KBN 2', [
        [-31, 'Deniz Yönetici, Ali Yılmaz', [
          ['not', 'Dişli çapları 60 ile 220 mm arasında. Parçalar honlama yağıyla geliyor.'],
          ['karar', 'Makine iki istasyonlu olacak: yıkama ve durulama.']]],
        [-17, 'Deniz Yönetici, Ali Yılmaz, Ayşe Kaya', [
          ['not', 'Dişler arasında yağ kalmaması için parça yıkama sırasında dönmeli.', { yazan: AYSE }],
          ['karar', 'Sepet yükü 120 kg olarak alınacak.', { resim: ['Döner sepet', '#46627a'] }],
          ['is', 'Döner tabla yataklama hesabı yapılacak', { sorumlu: 'Ali Yılmaz', termin: -8, yapildi: -9 }]]],
        [-3, 'Deniz Yönetici, Ali Yılmaz, Murat Demir', [
          ['not', 'Müşteri durulama suyunun iletkenliğini ekranda görmek istiyor.', { yazan: ALI }],
          ['karar', 'İletkenlik ölçer durulama tankının dönüş hattına konacak.', { resim: ['Dönüş hattı', '#5a6b58'] }],
          ['karar', 'Kontrol paneli operatör tarafında, sağda olacak.', { yazan: ALI }],
          ['is', 'İletkenlik ölçer için teklif alınacak', { sorumlu: 'Murat Demir', termin: 9 }]]]]),
      proje('ornek-mavidere', '2600106', 'Mavidere Hidrolik Ltd. Şti.', 'KBN 1B', [
        [-18, 'Ali Yılmaz, Elif Şahin', [
          ['not', 'Valf bloklarında 4 mm çapında kör delikler var, talaş burada kalıyor.', { yazan: ALI, resim: ['Valf bloğu', '#6b5b73'] }],
          ['karar', 'Yıkama basıncı 15 bar olacak.']]],
        [-4, 'Ali Yılmaz, Elif Şahin', [
          ['karar', 'Valf blokları fikstüre dik bağlanacak.', { yazan: ALI, resim: ['Fikstür', '#3f6f78'] }],
          ['not', 'Bir fikstüre altı parça sığıyor, müşteri sekiz parça sordu.'],
          ['is', 'Fikstür çizimi müşteri onayına gönderilecek', { sorumlu: 'Ali Yılmaz', termin: 10 }]]]]),
      proje('ornek-ucpinar', '2600107', 'Üçpınar Motor Yenileme San. ve Tic. A.Ş.', 'KBN 3', [
        [-15, 'Deniz Yönetici, Zeynep Aydın', [
          ['not', 'Silindir blokları yağlı ve talaşlı geliyor, ön yıkama şart.', { resim: ['Silindir bloğu', '#70594a'] }],
          ['karar', 'Ön yıkama ayrı tankta yapılacak.'],
          ['is', 'Blok ağırlıkları müşteriden istenecek', { sorumlu: 'Deniz Yönetici', termin: -10, yapildi: -11 }]]],
        [-5, 'Deniz Yönetici, Zeynep Aydın, Ali Yılmaz', [
          ['not', 'En ağır blok 340 kg. Yükleme vinçle, üstten yapılacak.', { yazan: ALI }],
          ['karar', 'Kabinin tavanı iki yana açılacak.', { resim: ['Kabin tavanı', '#4b5a7a'] }],
          ['is', 'Talaş filtresi yeri belirlenecek', { sorumlu: 'Ali Yılmaz', termin: -2 }],
          ['is', 'Vinçle yükleme için kapı açıklığı kontrol edilecek', { sorumlu: 'Ali Yılmaz', termin: 14 }]]]]),
      proje('ornek-igdeli', '2600108', 'İğdeli Kalıp Sanayi A.Ş.', 'KBN 1B', [
        [-27, 'Ali Yılmaz', [
          ['not', 'Kalıplar elle yükleniyor, masa yüksekliği 850 mm isteniyor.', { yazan: ALI }]]],
        [-6, 'Ali Yılmaz, Murat Demir', [
          ['karar', 'Kurutma sıcak hava ile yapılacak.'],
          ['karar', 'Kabin içi 316 paslanmaz olacak, dış saclar boyalı.', { yazan: ALI }],
          ['is', 'Pano yerleşimi onaylanacak', { sorumlu: 'Ayşe Kaya', termin: -2, yapildi: -2 }]]]]),
      proje('ornek-caglayik', '2600109', 'Çağlayık Şanzıman A.Ş.', 'TNL 4000 SÜREKLİ TİP', [
        [-37, 'Deniz Yönetici, Ali Yılmaz', [
          ['not', 'Hat üç vardiya çalışacak, saatte 90 kasa geçecek.'],
          ['karar', 'Bant genişliği 600 mm olacak.']]],
        [-23, 'Deniz Yönetici, Ayşe Kaya, Elif Şahin', [
          ['karar', 'Tünel dört bölümlü olacak: yıkama, durulama, üfleme, kurutma.', { yazan: AYSE, resim: ['Tünel yerleşimi', '#4c6478'] }],
          ['not', 'Kasaların içinde su kalmaması için üfleme alttan da yapılmalı.', { yazan: AYSE }]]],
        [-9, 'Deniz Yönetici, Ali Yılmaz, Ayşe Kaya, Elif Şahin', [
          ['karar', 'Bant hızı 0,4 ile 1,2 m/dk arasında ayarlanabilecek.', { yazan: ALI }],
          ['karar', 'Buhar emişi çatıya ayrı boruyla çıkacak.', { resim: ['Emiş hattı', '#66705a'] }],
          ['is', 'Tünel boyu yerleşim planına işlenecek', { sorumlu: 'Elif Şahin', termin: 4 }],
          ['is', 'Buhar emiş hattı için saha ölçüsü alınacak', { sorumlu: 'Ayşe Kaya', termin: 11 }]]]]),
      proje('ornek-simsirli', '2600110', 'Şimşirli Rulman Ltd. Şti.', 'KBN 2', [
        [-11, 'Deniz Yönetici', [
          ['not', 'İlk görüşme yapıldı. Parça çapları 30 ile 180 mm arasında, günlük adet bekleniyor.']]]]),
      proje('ornek-ozluce', '2600111', 'Özlüce Havacılık Sanayi A.Ş.', 'KBN 3', [
        [-29, 'Deniz Yönetici, Ayşe Kaya', [
          ['karar', 'Temizlik sonucu parçacık sayımıyla raporlanacak.'],
          ['not', 'Parçalar alüminyum, kimyasalın pH değeri 9,5 üstüne çıkmamalı.', { yazan: AYSE }]]],
        [-13, 'Deniz Yönetici, Ayşe Kaya, Murat Demir', [
          ['karar', 'Son durulama saf suyla yapılacak.', { yazan: AYSE }],
          ['is', 'Son durulama için saf su ünitesi seçilecek', { sorumlu: 'Ayşe Kaya', termin: 8 }]]]]),
      proje('ornek-goknar', '2500091', 'Göknar Talaşlı İmalat Ltd. Şti.', 'KBN 2', [
        [-46, 'Deniz Yönetici, Ali Yılmaz', [
          ['karar', 'Fabrika kabulü yapıldı, makine sevke hazır.', { resim: ['Fabrika kabulü', '#5f6673'] }],
          ['is', 'Yedek parça listesi gönderilecek', { sorumlu: 'Ali Yılmaz', termin: -40, yapildi: -41 }]]]], { bitti: an(-38, 0) }));
  }
  resimler.push({ pid: 'ornek-otomotiv', id: 'f-genel', yazi: 'Genel görünüş', renk: '#4f6d5a', tarih: an(0, 30), kararId: null });
  // Deniz ekipte kendini seçmiş, ötekiler seçmemiş: "Siz hangisisiniz?" kartı onlarda görünür
  const ekip = { id: EKIP, olusturma: an(-60, 0), yazan: DENIZ, kararlar: [], fotograflar: [], uyeler: ['Deniz Yönetici', 'Ali Yılmaz', 'Ayşe Kaya', 'Murat Demir', 'Elif Şahin', 'Zeynep Aydın']
    .map((ad, i) => ({ id: `u${i}`, ad, hesap: i ? null : DENIZ, olusturma: an(-60, i), yazan: DENIZ })) };
  return { projeler, resimler, ekip };
}

/** Kayıtlar ve tarayıcıda çizilen fotoğrafları, testKapisi.doldur biçiminde */
export async function ornekVeri(kucukResim, ozet, gelistirme) {
  const { projeler, resimler, ekip } = ornekKayitlar(new Date(), gelistirme);
  const dosyalar = [];
  for (const r of resimler) {
    const t = document.createElement('canvas');
    t.width = 1600;
    t.height = 1200;
    const c = t.getContext('2d');
    c.fillStyle = r.renk;
    c.fillRect(0, 0, 1600, 1200);
    c.strokeStyle = 'rgba(255,255,255,.35)';
    c.lineWidth = 6;
    for (let i = 1; i < 6; i += 1) c.strokeRect(i * 90, i * 70, 1600 - i * 180, 1200 - i * 140);
    c.fillStyle = '#fff';
    c.font = '600 110px Segoe UI, sans-serif';
    c.textAlign = 'center';
    c.fillText(r.yazi, 800, 640);
    const blob = await new Promise((tamam) => t.toBlob(tamam, 'image/jpeg', 0.9));
    const veri = await blob.arrayBuffer();
    dosyalar.push({ yol: `drive/${r.id}`, veri }, { yol: `kucuk/${r.pid}/${r.id}`, veri: (await kucukResim(blob)).veri });
    projeler.find((p) => p.id === r.pid).fotograflar.push({
      id: r.id, ad: `${r.yazi}.jpg`, uzanti: 'jpg', tip: 'image/jpeg', boyut: veri.byteLength, en: 1600, boy: 1200, kucuk: true,
      kararId: r.kararId, olusturma: r.tarih, yazan: DENIZ, drive: r.id, sha256: await ozet(new Uint8Array(veri))
    });
  }
  return { kisiler: KISILER, projeler: [...projeler, ekip], dosyalar };
}
