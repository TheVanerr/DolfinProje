# Dolfin Proje

Proje toplantısında açılıp konuşulanların, kararların, yapılacak işlerin ve fotoğrafların yazıldığı web uygulaması (PWA).
Adres: **https://thevanerr.github.io/DolfinProje/**

## Toplantıda

1. Projeyi açın (yoksa **Yeni proje**: seri no, firma, makine modeli). Projeler sayfasında karta dokununca proje penceresi açılır; **Bugünkü toplantıya yaz** yazma kutusunu getirir.
2. Toplantıdakilerin yüzüne dokunun (**Herkes** hepsini seçer, **Başka** listede olmayanı ekler).
3. Konuşulanı yazıp Enter'a basın ya da **Sesle yaz** deyip konuşun; "kaydet" deyince kaydedilir. Türünü üstten seçin: **Not** (konuşulan), **Karar**, **İş** (sorumlusu ve termini olur, yapılınca işaretlenir). Fotoğraf eklenebilir ya da yapıştırılabilir.
4. Bitince **Tutanak**: Dolfin başlıklı sayfa yazdırılır, PDF olarak kaydedilir ya da yazı olarak paylaşılır.

Birkaç kişi aynı anda yazabilir; yazılanlar öbür ekranlara yaklaşık 15 saniyede gelir. Bütün projelerin açık işleri **Yapılacaklar** sayfasındadır.

## Onaylar

Makine kimlik etiketi, makine panel etiketi, makine boyutları ve taşınma şekli üretimden önce onaylanır.

1. Proje penceresinde **Onaylar** sekmesini açın, birini seçin.
2. Tasarımı PDF ya da resim olarak yükleyin (boyutları ve taşınma şeklini ise yazın), onaylayacak kişileri seçip **Onaya gönder** deyin.
3. Seçilenler **Onayla** ya da **Düzeltme iste** der. Düzeltilen tasarım yeni sürümdür, onayı baştan başlar.
4. Seçilen herkes onaylayınca **Üretime hazır** olur. Üretime verilecekler: **Onaylar** sayfası → **Hazır**.

Onaylayacak kişinin Gmail adresi **Toplantı ekibi**'nde yazılı olmalıdır.

## Kişiler ve bildirim

**Toplantı ekibi** (sağ üstteki durum düğmesi): katılan ve sorumlu seçilirken görünen adlar. Yönetici adın altına Gmail adresini yazınca o kişi giriş izni alır; yetki **Kişiler**'den değiştirilir.

**Bildirim:** Yapılacaklar sayfasındaki **Bildirimleri aç** ile her cihazda bir kez açılır (iPhone'da önce ana ekrana eklenir). İş verilince, onay istenince ve termin yaklaşınca, yalnız mesai saatlerinde gelir. Mesai saatlerini yönetici, durum düğmesi → **Bildirimler**'den değiştirir. Kişinin hangi işlerin sorumlusu olduğu **Toplantı ekibi**'nde adının altındaki Gmail adresinden bilinir.

**Sesle yazma** en iyi Chrome'da çalışır ve internet ister. Uygulama sesi kaydetmez; tarayıcı, yazıya çevirmek için sesi kendi hizmetine (Google, Microsoft ya da Apple) gönderir. iPhone'da ana ekrandaki uygulamada açılmazsa klavyedeki mikrofon kullanılır.

Bütün özellikler ve sıradakiler: [OZELLIKLER.md](OZELLIKLER.md)

## Nasıl çalışır

```
Uygulama (GitHub Pages)  →  Kapı (Google Apps Script)  →  Git    gizli DolfinProje-veri deposu: toplantılar, küçük resimler
                                                       →  Drive  "Dolfin Proje" klasörü: orijinal fotoğraflar, onaya gönderilen tasarımlar
```

- **Giriş:** Gmail adresinizi yazarsınız, gelen 6 haneli kodu girersiniz. Yalnız yöneticinin eklediği adresler girebilir.
- **Anahtar uygulamada yoktur.** GitHub anahtarı yalnız kapıda durur; uygulamanın kodunu ve adresini bilen biri veriye ulaşamaz.
- **Fotoğraf** gönderildiği gibi saklanır: sıkıştırılmaz, küçültülmez (en çok 100 MB). Listelerdeki küçük resim ayrı bir dosyadır.
- **İnternet yokken** kayıtlar cihazda bekler, bağlantı gelince gider.

| Yetki | Yapabildiği |
|---|---|
| Yalnız görür | Projeleri, toplantıları, fotoğrafları görür ve indirir |
| Yazar | Proje açar, toplantı yazar, fotoğraf ekler, düzeltir, siler; onaya gönderir ve onaylar. Projeyi silemez |
| Yönetici | Ayrıca proje siler, kişileri (üstteki **Kişiler**) ve kapı ayarlarını yönetir |

Kapının ilk kurulumu: [kapi/KURULUM.md](kapi/KURULUM.md). Kurulana kadar uygulama açılır ama kayıtlar yalnız o cihazda durur; kurulunca hepsi gönderilir.

## Cihaza yükleme

- Bilgisayardan telefona ya da tablete: durum düğmesi → **Telefonda aç**, çıkan karekodu kamerayla okutun
- Android / Windows (Chrome, Edge): durum düğmesi → **Uygulamayı yükle**
- iPhone (Safari): Paylaş → **Ana Ekrana Ekle**. Kamerayla çekilecek fotoğrafı önce Kamera uygulamasıyla çekip galeriden seçmek en iyi kaliteyi verir.

## Geliştirme

**Test modu:** https://thevanerr.github.io/DolfinProje/?test
Uygulamanın aynısı, ayrı bir veritabanıyla. Örnek veriyle açılır; **Gerçek verilerimi kopyala** o cihazdaki gerçek kayıtların bir kopyasını getirir. Testte yazılanlar gerçek kayıtlara geçmez, internete gönderilmez. Üstteki çubuktan başka biri olarak girilir, bağlantı kesilir, başkası yazmış gibi yapılır.

Derleme ve paket yoktur, Node.js yeter. Cursor'da **Terminal → Run Task** (Ctrl+Shift+B ilkini açar) ya da komutla:

| İş | Komut |
|---|---|
| Yayınlamadan dene: örnek veri, gizli pencere, kapatınca denenenler silinir | `dene.cmd` dosyasına çift tıklayın |
| Yayınlamadan gerçek verilerle dene: `DolfinProje-veri` kopyasından okur, oraya hiçbir şey yazmaz; yazılanlar o tarayıcıda kalır | `dene-gercek.cmd` dosyasına çift tıklayın |
| Aç; kaydettikçe sayfa yenilenir | `node araclar/sunucu.js` |
| Denetle (testler ve bütün ekranlar, görüntüler `ekran/` klasöründe) | `node araclar/yayinla.js --denetle` |
| Yayınla | `node araclar/yayinla.js "ne değişti"` |
| Son yayını geri al | `node araclar/yayinla.js --geri` |
| Kapıyı kur ya da güncelle | `node araclar/kur.js` |

Yayınlama, denetim geçmezse ya da değişikliklerde anahtar veya gerçek e-posta adresi varsa durur. Yeni sürüm çıkınca açık ekranlarda **Yeni sürüm hazır** şeridi görünür. `kapi/Kod.gs` değiştiyse Google'daki kapı da güncellenir.

Sorun olursa: sağ üstteki durum düğmesi → **Sorun bildir**, sürümü ve son hataları kopyalar.
