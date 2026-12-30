# Kapının kurulumu

Kapı, uygulama ile veriler arasında duran Google Apps Script programıdır. Bir kez kurulur ve kuran kişinin Google hesabında çalışır:

- orijinal fotoğraflar o hesabın Drive'ında, **Dolfin Proje** klasöründe durur,
- giriş kodları o hesabın Gmail'inden gider,
- ilk yönetici odur; öteki kişileri uygulamanın içinden ekler.

Gereken: bir Gmail hesabı ve `DolfinProje-veri` deposunun sahibi olan GitHub hesabı.

## Kurulum

Bilgisayarda bu deponun klasöründe (Cursor'da **Terminal → Run Task → Dolfin: Kapıyı kur**):

```
node araclar/kur.js
```

Betiği açar, kodu gönderir, dağıtır, adresini uygulamaya yazıp yayınlar. Sıra size gelince **SİZDE** yazar ve gereken sayfayı açar:

1. **Google girişi:** fotoğrafların duracağı hesabı seçip izin verin. Tarayıcıda birkaç Google hesabı açıksa sonraki sayfalarda da aynı hesap seçili olmalı.
2. **Apps Script API** kapalıysa açılan sayfada düğmesini açın.
3. **Betiğin izinleri:** açılan düzenleyicide **Çalıştır**'a basıp izin verin ([neler isteniyor](#2-dağıtın)). "Google bu uygulamayı doğrulamadı" yazarsa: **Gelişmiş → Dolfin Proje Kapısı'na git**. Betik sizindir, uyarı bu yüzden çıkar.
4. **Uygulama:** aynı Gmail ile girin. **Kapı ayarları** penceresi kendiliğinden açılır; oradaki bağlantıyla GitHub anahtarını oluşturup yapıştırın.
5. **Kişiler:** toplantıda yazacakların Gmail adreslerini alt alta yapıştırın, yetkiyi **Yazar** bırakıp **Ekle**'ye basın.

Yarıda kalırsa komutu yeniden çalıştırın, kaldığı yerden sürer. Google oturumu depoda değil, bu bilgisayarda `<kullanıcı klasörü>/.dolfinproje` içinde durur; klasörü silmek kapıyı bozmaz, sonraki güncellemede yeniden giriş istenir.

## Güncelleme

`Kod.gs` değişince yayınlama komutu kapıyı da günceller. Ayrıca güncellemek için aynı komut: `node araclar/kur.js`. Adres aynı kalır.

**Yeni betik projesi açmayın.** Drive izni betiğe bağlıdır: yeni betik, eskisinin yüklediği fotoğrafları göremez.

# Elle kurulum

Yalnız yukarıdaki komut çalışmazsa.

## 1. Betiği açın

1. Fotoğrafların duracağı Google hesabıyla [script.new](https://script.new) adresini açın. Projeye **Dolfin Proje Kapısı** adını verin.
2. `Kod.gs` içindeki her şeyi silin, [Kod.gs](Kod.gs) dosyasının tamamını yapıştırın (GitHub'da dosyanın sağ üstündeki kopyala simgesi tamamını alır).
3. Solda **Proje ayarları** (⚙) → **"appsscript.json" manifest dosyasını düzenleyicide göster** kutusunu işaretleyin. Düzenleyiciye dönün, `appsscript.json` içeriğini [appsscript.json](appsscript.json) ile değiştirin.
4. Kaydedin (Ctrl+S).

## 2. Dağıtın

1. **Dağıt → Yeni dağıtım**. Tür olarak (⚙) **Web uygulaması**'nı seçin.
2. Yürüten (Execute as): **Ben**. Erişim (Who has access): **Herkes**.
   "Google hesabı olan herkes" seçilirse uygulama bağlanamaz. Kimin gireceğine Google değil, kapının kendi listesi karar verir.
3. **Dağıt**'a basıp izin verin. İzinlerin yanında onay kutusu varsa hepsini işaretleyin. Google uygulamayı doğrulamadığını söylerse: **Gelişmiş → Dolfin Proje Kapısı'na git**. Betik sizindir, uyarı bu yüzden çıkar. İstenen izinler:

   | İzin | Ne için |
   |---|---|
   | Sizin adınıza e-posta gönderme | Giriş kodları |
   | Drive'da yalnız bu uygulamanın oluşturduğu dosyalar | Orijinal fotoğraflar; Drive'ınızdaki öteki dosyaları göremez |
   | Dış hizmete bağlanma | GitHub |
   | E-posta adresinizi görme | İlk yönetici sizsiniz |
   | Siz yokken de çalışma | Bildirimler: on dakikada bir bakar, mesai dışında hemen çıkar |

4. Verilen, `/exec` ile biten adresi kopyalayın ve bir kez **gizli pencerede** açın. "Dolfin Proje kapısı çalışıyor" yazmalı. Google girişi istiyorsa erişim **Herkes** değildir.

## 3. Uygulamaya bağlayın

1. Adresi [js/ayar.js](../js/ayar.js) içindeki `KAPI = ''` satırında tırnakların arasına yazıp `main`'e gönderin. Adres gizli değildir: listede olmayan kişi onunla bir şey yapamaz.
2. Uygulamayı açın, **kapıyı kurduğunuz Gmail adresiyle** girin.
3. **Kapı ayarları** penceresi kendiliğinden açılır. Oradaki bağlantıyla GitHub anahtarını oluşturup yapıştırın.
4. Üstteki **Kişiler**: toplantıda yazacakların Gmail adreslerini alt alta yapıştırın, yetkiyi **Yazar** bırakıp **Ekle**'ye basın. Adınızı kendi satırınızdaki kalemden düzeltebilirsiniz.

## Elle güncelleme

Betikteki kodu yenisiyle değiştirin, kaydedin, **Dağıt → Dağıtımları yönet → ✏️ → Sürüm: Yeni sürüm → Dağıt**. Adres aynı kalır.

# Kurulumdan sonra

## Yılda bir: GitHub anahtarı

Anahtarın süresi dolmadan üç hafta önce yöneticide uyarı çıkar, uyarıdaki düğme yeni anahtarın adımlarını açar. Süre dolarsa kayıt kaybolmaz, yeni anahtar girilene kadar cihazlarda bekler.

## Sorun çıkarsa

Düzenleyicide üstteki işlev listesinden **denetle**'yi seçip **Çalıştır**'a basın. Eksik izinleri yeniden sorar. Drive'ın, GitHub'ın ve e-postanın durumu ile size geçerli bir giriş kodu yürütme günlüğünde yazar.

| Belirti | Yapılacak |
|---|---|
| Drive API hizmeti açık değil | Düzenleyicide solda **Hizmetler**'in yanındaki **+** → **Drive API** → **Ekle**. Sonra yeni sürüm dağıtın (yukarıda, Elle güncelleme). |
| Google izinleri eksik ya da Google Drive izni yok | `appsscript.json` içeriğini yeniden yapıştırıp kaydedin, **denetle**'yi çalıştırıp istenen izinlerin hepsini verin, yeni sürüm dağıtın. |
| GitHub anahtarının izni yok ya da süresi dolmuş | Uygulamada durum düğmesi → **Kapı ayarları** → yeni anahtar. |
| Giriş kodu gelmiyor | İstenmeyen (spam) klasörüne bakın. Kişisel Gmail hesabı günde en çok 100 kişiye e-posta gönderir. Kapıyı kuran kişi **denetle**'nin günlüğe yazdığı kodla da girebilir. |
| "Çok fazla kod istendi" ya da "Çok fazla yanlış deneme" | Yönetici **Kişiler**'de o kişinin kalemine, sonra **Kaydet**'e basar; sınır sıfırlanır. Takılan, kapıyı kuran kişiyse **denetle**'yi çalıştırır. |
| Bildirim gelmiyor | Kişi uygulamada durum düğmesi → **Bildirimler → Deneme gönder**'e bassın. O geliyorsa adı **Toplantı ekibi**'nde Gmail adresiyle eşleşmemiştir ya da mesai dışıdır. Gelmiyorsa telefonun bildirim ve pil tasarrufu ayarlarına bakın, bildirimi kapatıp yeniden açın. |
| Cihaz kayboldu ya da çalındı | Yönetici o kişiyi **Kişiler**'den çıkarıp yeniden ekler: eski cihazları veriye ulaşamaz, içlerindeki kayıtlar ilk bağlantıda silinir. Cihaz kapıyı kuran kişininse betikte **Proje ayarları → Komut dosyası özellikleri**'nden `IMZA` satırını silin: bir dakika içinde herkesin oturumu kapanır, yeniden giriş yaparlar, kayıtlar durur. |
| "Bağlantı kurulamadı" ya da "Kapı yanıt vermiyor" | `/exec` adresini gizli pencerede açın. "Çalışıyor" yazmıyorsa **Dağıt → Dağıtımları yönet**'te erişimin **Herkes** olduğuna bakın. |
| Drive'da yer kalmadı | Yer açılana kadar fotoğraflar cihazda bekler, kararlar gitmeye devam eder. Kalan yer **Kapı ayarları**'nda yazar. |
| Betik projesi silindi | Çöp kutusundaysa geri alın. Kalıcı silindiyse fotoğraflar Drive'da, kararlar GitHub'da durur, ama yeni kurulan kapı eski orijinalleri açamaz. |
