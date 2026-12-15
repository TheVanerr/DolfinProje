# Dolfin Proje

Proje toplantılarında alınan kararları ve makine fotoğraflarını saklayan web uygulaması (PWA).
Adres: **https://thevanerr.github.io/DolfinProje/**

- Proje: seri no, firma adı, makine modeli
- Kararlar toplantı gününe göre sıralanır, istenirse fotoğraf eklenir; arama karar metinlerinde de çalışır
- Fotoğraflar orijinal dosya olarak saklanır: sıkıştırılmaz, küçültülmez (fotoğraf başına en çok 35 MB)
- İnternet yokken de çalışır; kayıtlar cihazda bekler, bağlantı gelince gider

## Cihazı bağlama (her cihazda bir kez)

Veri gizli `TheVanerr/DolfinProje-veri` deposundadır. Uygulamada **Bağlan**'a basıp GitHub anahtarını girin:
fine-grained token, yalnız `DolfinProje-veri` deposu, **Contents: Read and write**.
Anahtar yalnız o tarayıcıda durur. Anahtarı bilen herkes bütün projeleri görür ve değiştirir.

## Kurulum

- Android / Windows (Chrome, Edge): adres çubuğundaki ya da menüdeki **Uygulamayı yükle**
- iPhone (Safari): Paylaş → **Ana Ekrana Ekle**. Kamerayla çekilecek fotoğrafı önce Kamera uygulamasıyla çekip galeriden seçmek en iyi kaliteyi verir.

## Geliştirme

Derleme ve paket yoktur. `python -m http.server` ile açılır, `node --test` ile denenir. `main`'e gönderilen sürüm yayına girer.
