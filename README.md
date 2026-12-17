# Dolfin Proje

Proje toplantılarında alınan kararları ve makine fotoğraflarını saklayan web uygulaması (PWA).
Adres: **https://thevanerr.github.io/DolfinProje/**

Proje seri no, firma adı ve makine modeliyle açılır. Kararlar toplantı gününe göre sıralanır; sorumlusu, termini ve fotoğrafı olabilir.
Bütün özellikler ve sıradakiler: [OZELLIKLER.md](OZELLIKLER.md)

## Nasıl çalışır

```
Uygulama (GitHub Pages)  →  Kapı (Google Apps Script)  →  Git    gizli DolfinProje-veri deposu: kararlar, küçük resimler
                                                       →  Drive  "Dolfin Proje" klasörü: orijinal fotoğraflar
```

- **Giriş:** Gmail adresinizi yazarsınız, gelen 6 haneli kodu girersiniz. Yalnız yöneticinin eklediği adresler girebilir.
- **Anahtar uygulamada yoktur.** GitHub anahtarı yalnız kapıda durur; uygulamanın kodunu ve adresini bilen biri veriye ulaşamaz.
- **Fotoğraf** gönderildiği gibi saklanır: sıkıştırılmaz, küçültülmez (en çok 100 MB). Listelerdeki küçük resim ayrı bir dosyadır.
- **İnternet yokken** kayıtlar cihazda bekler, bağlantı gelince gider.

| Yetki | Yapabildiği |
|---|---|
| Yalnız görür | Projeleri, kararları, fotoğrafları görür ve indirir |
| Yazar | Proje açar, karar ve fotoğraf ekler, düzeltir, siler |
| Yönetici | Ayrıca kişileri ve kapı ayarlarını yönetir |

Kapının ilk kurulumu: [kapi/KURULUM.md](kapi/KURULUM.md). Kurulana kadar uygulama açılır ama kayıtlar yalnız o cihazda durur; kurulunca hepsi gönderilir.

## Cihaza yükleme

- Android / Windows (Chrome, Edge): adres çubuğundaki ya da menüdeki **Uygulamayı yükle**
- iPhone (Safari): Paylaş → **Ana Ekrana Ekle**. Kamerayla çekilecek fotoğrafı önce Kamera uygulamasıyla çekip galeriden seçmek en iyi kaliteyi verir.

## Geliştirme

Derleme ve paket yoktur. `python -m http.server` ile açılır, `node --test` ile denenir. `main`'e gönderilen sürüm yayına girer; `kapi/Kod.gs` değişirse Google'da ayrıca dağıtılır.
