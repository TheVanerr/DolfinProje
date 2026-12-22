# Dolfin Proje

Proje toplantısında açılıp konuşulanların, kararların, yapılacak işlerin ve fotoğrafların yazıldığı web uygulaması (PWA).
Adres: **https://thevanerr.github.io/DolfinProje/**

## Toplantıda

1. Projeyi açın (yoksa **Yeni proje**: seri no, firma, makine modeli). Üstte önceki toplantılardan açık kalan işler durur.
2. **Katılanlar**'dan toplantıdakilere dokunun.
3. Konuşulanı yazıp Enter'a basın. Türünü üstten seçin: **Not** (konuşulan), **Karar**, **İş** (sorumlusu ve termini olur, yapılınca işaretlenir). Fotoğraf eklenebilir ya da yapıştırılabilir.
4. Bitince **Tutanak**: Dolfin başlıklı sayfa yazdırılır, PDF olarak kaydedilir ya da yazı olarak paylaşılır.

Birkaç kişi aynı anda yazabilir; yazılanlar öbür ekranlara yaklaşık 15 saniyede gelir. Bütün projelerin açık işleri **Yapılacaklar** sayfasındadır.

Bütün özellikler ve sıradakiler: [OZELLIKLER.md](OZELLIKLER.md)

## Nasıl çalışır

```
Uygulama (GitHub Pages)  →  Kapı (Google Apps Script)  →  Git    gizli DolfinProje-veri deposu: toplantılar, küçük resimler
                                                       →  Drive  "Dolfin Proje" klasörü: orijinal fotoğraflar
```

- **Giriş:** Gmail adresinizi yazarsınız, gelen 6 haneli kodu girersiniz. Yalnız yöneticinin eklediği adresler girebilir.
- **Anahtar uygulamada yoktur.** GitHub anahtarı yalnız kapıda durur; uygulamanın kodunu ve adresini bilen biri veriye ulaşamaz.
- **Fotoğraf** gönderildiği gibi saklanır: sıkıştırılmaz, küçültülmez (en çok 100 MB). Listelerdeki küçük resim ayrı bir dosyadır.
- **İnternet yokken** kayıtlar cihazda bekler, bağlantı gelince gider.

| Yetki | Yapabildiği |
|---|---|
| Yalnız görür | Projeleri, toplantıları, fotoğrafları görür ve indirir |
| Yazar | Proje açar, toplantı yazar, fotoğraf ekler, düzeltir, siler |
| Yönetici | Ayrıca kişileri (üstteki **Kişiler**) ve kapı ayarlarını yönetir |

Kapının ilk kurulumu: [kapi/KURULUM.md](kapi/KURULUM.md). Kurulana kadar uygulama açılır ama kayıtlar yalnız o cihazda durur; kurulunca hepsi gönderilir.

## Cihaza yükleme

- Android / Windows (Chrome, Edge): adres çubuğundaki ya da menüdeki **Uygulamayı yükle**
- iPhone (Safari): Paylaş → **Ana Ekrana Ekle**. Kamerayla çekilecek fotoğrafı önce Kamera uygulamasıyla çekip galeriden seçmek en iyi kaliteyi verir.

## Geliştirme

**Test modu:** https://thevanerr.github.io/DolfinProje/?test
Uygulamanın aynısı, ayrı bir veritabanıyla. Örnek veriyle açılır; **Gerçek verilerimi kopyala** o cihazdaki gerçek kayıtların bir kopyasını getirir. Testte yazılanlar gerçek kayıtlara geçmez, internete gönderilmez. Üstteki çubuktan başka biri olarak girilir, bağlantı kesilir, başkası yazmış gibi yapılır.

Derleme ve paket yoktur, Node.js yeter. Cursor'da **Terminal → Run Task** (Ctrl+Shift+B ilkini açar) ya da komutla:

| İş | Komut |
|---|---|
| Aç; kaydettikçe sayfa yenilenir | `node araclar/sunucu.js` |
| Denetle (testler ve bütün ekranlar, görüntüler `ekran/` klasöründe) | `node araclar/yayinla.js --denetle` |
| Yayınla | `node araclar/yayinla.js "ne değişti"` |
| Son yayını geri al | `node araclar/yayinla.js --geri` |
| Kapıyı kur ya da güncelle | `node araclar/kur.js` |

Yayınlama, denetim geçmezse ya da değişikliklerde anahtar veya gerçek e-posta adresi varsa durur. Yeni sürüm çıkınca açık ekranlarda **Yeni sürüm hazır** şeridi görünür. `kapi/Kod.gs` değiştiyse Google'daki kapı da güncellenir.

Sorun olursa: sağ üstteki durum düğmesi → **Sorun bildir**, sürümü ve son hataları kopyalar.
