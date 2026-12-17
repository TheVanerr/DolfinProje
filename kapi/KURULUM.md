# Kapının kurulumu

Kapı, uygulama ile veriler arasında duran Google Apps Script programıdır. Bir kez kurulur ve kuran kişinin Google hesabında çalışır:

- orijinal fotoğraflar o hesabın Drive'ında, **Dolfin Proje** klasöründe durur,
- giriş kodları o hesabın Gmail'inden gider,
- ilk yönetici odur; öteki kişileri uygulamanın içinden ekler.

Gereken: bir Gmail hesabı ve `DolfinProje-veri` deposunun sahibi olan GitHub hesabı.

## 1. Betiği açın

1. Fotoğrafların duracağı Google hesabıyla [script.new](https://script.new) adresini açın. Projeye **Dolfin Proje Kapısı** adını verin.
2. `Kod.gs` içindeki her şeyi silin, [Kod.gs](Kod.gs) dosyasının tamamını yapıştırın (GitHub'da dosyanın sağ üstündeki kopyala simgesi tamamını alır).
3. Solda **Proje ayarları** (⚙) → **"appsscript.json" manifest dosyasını düzenleyicide göster** kutusunu işaretleyin. Düzenleyiciye dönün, `appsscript.json` içeriğini [appsscript.json](appsscript.json) ile değiştirin.
4. Kaydedin (Ctrl+S).

## 2. Dağıtın

1. **Dağıt → Yeni dağıtım**. Tür olarak (⚙) **Web uygulaması**'nı seçin.
2. Yürüten (Execute as): **Ben**. Erişim (Who has access): **Herkes**.
   "Google hesabı olan herkes" seçilirse uygulama bağlanamaz. Kimin gireceğine Google değil, kapının kendi listesi karar verir.
3. **Dağıt**'a basıp izin verin. Google uygulamayı doğrulamadığını söylerse: **Gelişmiş → Dolfin Proje Kapısı'na git**. Betik sizindir, uyarı bu yüzden çıkar. İstenen izinler:

   | İzin | Ne için |
   |---|---|
   | Sizin adınıza e-posta gönderme | Giriş kodları |
   | Drive'da yalnız bu uygulamanın oluşturduğu dosyalar | Orijinal fotoğraflar; Drive'ınızdaki öteki dosyaları göremez |
   | Dış hizmete bağlanma | GitHub |
   | E-posta adresinizi görme | İlk yönetici sizsiniz |

4. Verilen, `/exec` ile biten adresi kopyalayın ve bir kez tarayıcıda açın. "Dolfin Proje kapısı çalışıyor" yazmalı.

## 3. Uygulamaya bağlayın

1. Adresi [js/ayar.js](../js/ayar.js) içindeki `KAPI = ''` satırında tırnakların arasına yazıp `main`'e gönderin. Adres gizli değildir: listede olmayan kişi onunla bir şey yapamaz.
2. Uygulamayı açın, **kapıyı kurduğunuz Gmail adresiyle** girin.
3. **Kapı ayarları** penceresi kendiliğinden açılır. Oradaki bağlantıyla GitHub anahtarını oluşturup yapıştırın.
4. Sağ üstteki durum düğmesi → **Kişiler**: toplantıya katılanları ekleyin.

## Güncelleme

`Kod.gs` değişince: betikteki kodu yenisiyle değiştirin, kaydedin, **Dağıt → Dağıtımları yönet → ✏️ → Sürüm: Yeni sürüm → Dağıt**. Adres aynı kalır.

**Yeni betik projesi açmayın.** Drive izni betiğe bağlıdır: yeni betik, eskisinin yüklediği fotoğrafları göremez.

## Yılda bir: GitHub anahtarı

Anahtarın süresi dolmadan üç hafta önce yöneticide uyarı çıkar, uyarıdaki düğme yeni anahtarın adımlarını açar. Süre dolarsa kayıt kaybolmaz, yeni anahtar girilene kadar cihazlarda bekler.

## Sorun çıkarsa

Düzenleyicide üstteki işlev listesinden **denetle**'yi seçip **Çalıştır**'a basın. Drive'ın, GitHub'ın ve e-postanın durumu yürütme günlüğünde yazar.

| Belirti | Yapılacak |
|---|---|
| Drive API hizmeti açık değil | Düzenleyicide solda **Hizmetler**'in yanındaki **+** → **Drive API** → **Ekle**. Sonra yeni sürüm dağıtın (yukarıda, Güncelleme). |
| Google Drive izni yok | `appsscript.json` içeriğini yeniden yapıştırıp kaydedin, **denetle**'yi çalıştırıp izni verin, yeni sürüm dağıtın. |
| GitHub anahtarının izni yok ya da süresi dolmuş | Uygulamada durum düğmesi → **Kapı ayarları** → yeni anahtar. |
| Giriş kodu gelmiyor | İstenmeyen (spam) klasörüne bakın. Kişisel Gmail hesabı günde en çok 100 kişiye e-posta gönderir. |
| Kapı yanıt vermiyor | `/exec` adresini tarayıcıda açın. "Çalışıyor" yazmıyorsa **Dağıt → Dağıtımları yönet**'te erişimin **Herkes** olduğuna bakın. |
| Drive'da yer kalmadı | Yer açılana kadar fotoğraflar cihazda bekler, kararlar gitmeye devam eder. Kalan yer **Kapı ayarları**'nda yazar. |
| Betik projesi silindi | Çöp kutusundaysa geri alın. Kalıcı silindiyse fotoğraflar Drive'da, kararlar GitHub'da durur, ama yeni kurulan kapı eski orijinalleri açamaz. |
