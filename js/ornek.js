/* Test modunun örnek verisi. Bütün adlar uydurmadır; günler bugüne göre kurulur ki geciken ve yaklaşan işler hep bulunsun.
   Yeni bir özelliğin ekranda görünmesi için gereken kayıt buraya eklenir. */

import { gunOku } from './arac.js';
import { EKIP, surumImzasi } from './cekirdek.js';

export const KISILER = [
  { e: 'yonetici@example.com', a: 'Deniz Yönetici', y: 'yonetici', sahip: true },
  { e: 'ali@example.com', a: 'Ali Yılmaz', y: 'yazar' },
  { e: 'ayse@example.com', a: 'Ayşe', y: 'yazar' },
  { e: 'izleyen@example.com', a: 'Can İzleyen', y: 'okur' },
  { e: 'murat@example.com', a: 'Murat Demir', y: 'yazar' }
];
const [DENIZ, ALI, AYSE, , MURAT] = KISILER.map((k) => k.e);
const HESAPLAR = { u0: DENIZ, u1: ALI, u3: MURAT }; // ekipteki Gmail adresleri; ötekiler henüz eklenmemiş

/** gelistirme: yalnız yerel sunucuda görünen 8 proje de gelsin mi
    @returns { projeler, resimler: [{ pid, id, yazi, renk, tarih, kararId, surum, etiket (kimlik ya da panel), deger }], ekip } */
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
  /** surumler: [gün farkı, gönderen, onaylayacaklar, alanlar, [[üye, sonuç, düzeltme metni]]]; etiketin çizimine yazılacaklar: alanlar.deger */
  const onaya = (pid, tur, ...surumler) => {
    const p = projeler.find((x) => x.id === pid);
    if (!p) return;
    (p.onaylar ||= []).push({ id: tur, olusturma: an(surumler[0][0], 100), yazan: surumler[0][1], surumler: surumler.map(([n, yazan, onaylayanlar, { deger, ...alanlar }, cevaplar = []], i) => {
      const id = `${pid}-${tur}-${i + 1}`;
      if (tur !== 'tasima') resimler.push({ pid, id: `f-${id}`, yazi: `${p.seriNo} ${tur} etiketi ${i + 1}`, etiket: tur, deger, tarih: an(n, 100), kararId: null, surum: id });
      return {
        id, onaylayanlar, ...alanlar, olusturma: an(n, 100), yazan,
        cevaplar: cevaplar.map(([uye, sonuc, metin = null], j) => ({ id: `${id}-${uye}`, uye, sonuc, metin, olusturma: an(n, 135 + j * 47), yazan: HESAPLAR[uye] }))
      };
    }) });
  };
  onaya('ornek-otomotiv', 'kimlik', [-5, ALI, 'u0, u1, u3', { deger: { gerilim: '380 V / 50 Hz' } }, [['u1', 'onay'], ['u0', 'duzeltme', 'Gerilim 380 değil 400 V olacak.']]],
    [-2, ALI, 'u0, u1, u3', { deger: {}, aciklama: 'Gerilim 400 V olarak düzeltildi.' }, [['u1', 'onay'], ['u3', 'onay']]]);
  onaya('ornek-otomotiv', 'panel', [-3, DENIZ, 'u0, u1, u2', { deger: {} }, [['u0', 'onay']]]);
  onaya('ornek-otomotiv', 'tasima', [-6, DENIZ, 'u0, u1, u3', { boy: 3850, en: 1900, yukseklik: 2250, agirlik: 2400, tasima: 'Tır', aciklama: 'Kapı kolu ve lamba sökülü ölçüdür.' }, [['u1', 'onay'], ['u0', 'onay'], ['u3', 'onay']]]);
  onaya('ornek-rulman', 'kimlik', [-1, DENIZ, 'u0, u1', { deger: {} }, [['u0', 'onay'], ['u1', 'duzeltme', 'Seri numarasının altına imal yılı da yazılsın.']]]);
  onaya('ornek-rulman', 'tasima', [-1, ALI, 'u0, u1', { boy: 5200, en: 2100, yukseklik: 2400, agirlik: null, tasima: '20 ft konteyner' }, [['u1', 'onay']]]);
  onaya('ornek-uzun', 'tasima', [-1, ALI, 'u1, u2, u3, u4, u5', { boy: 12600, en: 2350, yukseklik: 2650, agirlik: 11800, tasima: 'İki parça: yıkama tüneli lowbed ile, kurutma tüneli ayrı bir tır ile' }, [['u1', 'onay']]]);
  onaya('ornek-yelkovan', 'kimlik', [-4, ALI, 'u0, u1', { deger: {} }, [['u0', 'onay'], ['u1', 'onay']]]);
  onaya('ornek-yelkovan', 'panel', [-4, ALI, 'u0, u1, u3', { deger: {} }, [['u0', 'onay'], ['u1', 'onay'], ['u3', 'onay']]]);
  onaya('ornek-yelkovan', 'tasima', [-8, DENIZ, 'u0, u1', { boy: 4400, en: 2000, yukseklik: 2300, agirlik: 3100, tasima: 'Tır' }, [['u1', 'onay'], ['u0', 'onay']]]);
  onaya('ornek-mavidere', 'kimlik', [-3, MURAT, 'u1, u3', { deger: {} }, [['u3', 'onay']]]);
  onaya('ornek-ucpinar', 'tasima', [-5, ALI, 'u0, u1, u3', { boy: 6100, en: 2450, yukseklik: 3200, agirlik: 7600, tasima: 'Lowbed' }, [['u0', 'onay'], ['u1', 'onay']]]);
  onaya('ornek-caglayik', 'kimlik', [-7, DENIZ, 'u0, u1', { deger: {} }, [['u0', 'onay'], ['u1', 'onay']]]);
  onaya('ornek-caglayik', 'tasima', [-7, DENIZ, 'u0, u1, u3', { boy: 11400, en: 2200, yukseklik: 2500, agirlik: 9200, tasima: '40 ft HC konteyner' }, [['u0', 'onay'], ['u1', 'onay'], ['u3', 'onay']]]);
  resimler.push({ pid: 'ornek-otomotiv', id: 'f-genel', yazi: 'Genel görünüş', renk: '#4f6d5a', tarih: an(0, 30), kararId: null });
  // Ayşe'nin adresi ekipte yok: "Siz hangisisiniz?" kartı onda görünür
  const ekip = { id: EKIP, olusturma: an(-60, 0), yazan: DENIZ, kararlar: [], fotograflar: [], uyeler: ['Deniz Yönetici', 'Ali Yılmaz', 'Ayşe Kaya', 'Murat Demir', 'Elif Şahin', 'Zeynep Aydın']
    .map((ad, i) => ({ id: `u${i}`, ad, hesap: HESAPLAR[`u${i}`] || null, olusturma: an(-60, i), yazan: DENIZ })) };
  return { projeler, resimler, ekip };
}

const yuvarlak = (c, x, y, en, boy, r, dolgu, cizgi) => {
  c.beginPath();
  c.roundRect(x, y, en, boy, r);
  if (dolgu) { c.fillStyle = dolgu; c.fill(); }
  if (cizgi) { c.strokeStyle = cizgi; c.stroke(); }
};
const YAZI = 'Barlow, Segoe UI, sans-serif';
const yaz = (c, metin, x, y, punto, { renk = '#1b2129', kalin = 600, yer = 'left' } = {}) => { c.fillStyle = renk; c.font = `${kalin} ${punto}px ${YAZI}`; c.textAlign = yer; c.fillText(metin, x, y); };
/** Örnek etiketler: metal tip etiketi ve kumanda paneli */
const ETIKETLER = {
  kimlik(c, p, { gerilim = '400 V / 50 Hz' }) {
    yuvarlak(c, 60, 60, 1480, 940, 46, '#dfe3e6', '#7d8790');
    for (const [x, y] of [[125, 125], [1475, 125], [125, 935], [1475, 935]]) yuvarlak(c, x - 20, y - 20, 40, 40, 20, '#fff', '#7d8790');
    yaz(c, 'DOLFIN', 200, 220, 118, { kalin: 700, renk: '#b40000' });
    yaz(c, 'Endüstriyel parça yıkama makinesi', 204, 282, 44, { kalin: 500 });
    yaz(c, 'CE', 1400, 226, 130, { kalin: 700, yer: 'right' });
    [['Model', p.model], ['Seri no', p.seriNo], ['Gerilim', gerilim], ['Güç', '24 kW'], ['Su basıncı', '6 bar']].forEach(([ad, deger], i) => {
      const y = 340 + i * 112;
      yuvarlak(c, 200, y, 1200, 92, 12, '#fff', '#9aa4ad');
      yaz(c, ad, 232, y + 62, 46, { kalin: 500, renk: '#4a5561' });
      yaz(c, deger, 590, y + 64, 54);
    });
  },
  panel(c, p) {
    yuvarlak(c, 60, 60, 1480, 940, 46, '#2a313a', '#171b21');
    yuvarlak(c, 130, 130, 700, 430, 20, '#0f3a4d', '#0a2836');
    yaz(c, p.model, 480, 330, 84, { renk: '#fff', yer: 'center' });
    yaz(c, 'Yıkama 60 °C', 480, 420, 52, { renk: '#b9dbe8', kalin: 500, yer: 'center' });
    [['Başlat', 1010, 270, '#17834a'], ['Durdur', 1350, 270, '#c9ced3'], ['Pompa', 260, 740, '#e8a13a'], ['Isıtma', 560, 740, '#e8a13a'], ['Reset', 860, 740, '#2f6fb0']].forEach(([ad, x, y, renk]) => {
      yuvarlak(c, x - 78, y - 78, 156, 156, 78, renk, '#0d1014');
      yuvarlak(c, x - 130, y + 104, 260, 70, 10, '#fff');
      yaz(c, ad, x, y + 156, 48, { yer: 'center' });
    });
    yuvarlak(c, 1090, 560, 300, 300, 150, '#f2c200');
    yuvarlak(c, 1145, 615, 190, 190, 95, '#c00000', '#6d0000');
    yaz(c, 'Acil durdurma', 1240, 925, 50, { renk: '#fff', yer: 'center' });
  }
};

/** Kayıtlar ve tarayıcıda çizilen fotoğrafları, testKapisi.doldur biçiminde */
export async function ornekVeri(kucukResim, ozet, gelistirme) {
  const { projeler, resimler, ekip } = ornekKayitlar(new Date(), gelistirme);
  const dosyalar = [];
  for (const r of resimler) {
    const t = document.createElement('canvas');
    t.width = 1600;
    t.height = 1200;
    const c = t.getContext('2d');
    const p = projeler.find((x) => x.id === r.pid);
    if (r.etiket) t.height = 1060;
    c.fillStyle = r.renk || '#fff';
    c.fillRect(0, 0, 1600, 1200);
    c.lineWidth = 6;
    if (r.etiket) ETIKETLER[r.etiket](c, p, r.deger);
    else {
      c.strokeStyle = 'rgba(255,255,255,.35)';
      for (let i = 1; i < 6; i += 1) c.strokeRect(i * 90, i * 70, 1600 - i * 180, 1200 - i * 140);
      yaz(c, r.yazi, 800, 640, 110, { renk: '#fff', yer: 'center' });
    }
    const blob = await new Promise((tamam) => t.toBlob(tamam, 'image/jpeg', 0.9));
    const veri = await blob.arrayBuffer();
    dosyalar.push({ yol: `drive/${r.id}`, veri }, { yol: `kucuk/${r.pid}/${r.id}`, veri: (await kucukResim(blob)).veri });
    const parmakIzi = await ozet(new Uint8Array(veri));
    p.fotograflar.push({
      id: r.id, ad: `${r.yazi}.jpg`, uzanti: 'jpg', tip: 'image/jpeg', boyut: veri.byteLength, en: t.width, boy: t.height, kucuk: true,
      kararId: r.kararId, olusturma: r.tarih, yazan: DENIZ, drive: r.id, sha256: parmakIzi, ...(r.surum && { surum: r.surum, ozet: parmakIzi })
    });
  }
  for (const p of projeler) for (const s of (p.onaylar || []).flatMap((o) => o.surumler)) for (const c of s.cevaplar) c.icerik = surumImzasi(p, s);
  return { kisiler: KISILER, projeler: [...projeler, ekip], dosyalar };
}
