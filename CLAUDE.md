# Dolfin Proje: çalışma notları

Çalışma dili Türkçe. Kullanım: [README.md](README.md) · kapının kurulumu: [kapi/KURULUM.md](kapi/KURULUM.md) · yapılan ve sıradaki işler: [OZELLIKLER.md](OZELLIKLER.md).

- Bu depo HERKESE AÇIKTIR: müşteri verisi, fotoğraf, kişi e-postası, erişim anahtarı eklenmez; örneklerde `ornek-a`, `ali@example.com` gibi uydurma adlar kullanılır. Veri gizli `TheVanerr/DolfinProje-veri` deposunda ve Google Drive'dadır.
- Kullanıcı kararı: yalnız Git ve Google Drive kullanılır (Cloudflare ya da başka hizmet yok), giriş yalnız tanımlı Gmail iledir, uygulamaya GitHub anahtarı konmaz.
- Derleme yok, bağımlılık yok: tarayıcı ES modülleri. `main` GitHub Pages'te doğrudan yayınlanır. `kapi/Kod.gs` Google'da çalışır: `araclar/kur.js` dağıtır, yayınlama komutu değişince onu çağırır. Uygulama bir süre eski kapıyla da çalışabilmelidir.

## Dosyalar

| Dosya | İş |
|---|---|
| `kapi/Kod.gs` | Kapı (Google Apps Script): giriş, kişiler, GitHub'a commit, Drive'a yükleme, bildirim. GitHub anahtarı yalnız burada |
| `js/ayar.js` | Kapının adresi; boşsa kayıtlar yalnız cihazda |
| `js/cekirdek.js` | Veri kuralları, birleştirme, arama (tarayıcıdan bağımsız) |
| `js/depo.js`, `js/yerel.js` | Yerel kayıt (IndexedDB) ve eşitleme |
| `js/kapi.js`, `js/baglam.js` | Kapıyla konuşma; oturum, yetki, bildirim |
| `js/ortam.js` | Kayıtların adı (`AD`) ve test modu; depolama adı başka yerde elle yazılmaz |
| `js/testmodu.js`, `js/testkapi.js`, `js/ornek.js` | `?test`: test çubuğu, kapının tarayıcıdaki benzeri, örnek veri |
| `araclar/gercek.js` | `?test=gercek` (`DENEME`, yalnız localhost): yandaki `DolfinProje-veri` klasöründen okunan kopya. O klasöre yazılmaz, veri bu depoya girmez |
| `js/gunluk.js`, `js/surum.js` | Hata günlüğü ve sorun raporu; yayındaki sürüm (yayınlama komutu yazar) |
| `js/app.js` | Adresler (`#/…`), durum göstergesi, açılış |
| `js/liste.js`, `js/proje.js`, `js/karar.js`, `js/tutanak.js`, `js/pencere.js`, `js/giris.js`, `js/fotolar.js`, `js/foto.js`, `js/kisisec.js`, `js/takvim.js`, `js/yardim.js` | Ekranlar |
| `js/onay.js`, `js/cizim.js` | Onaylar: sayfa, proje penceresindeki sekme, onaya gönderme paneli; ölçekli makine çizimi ve boş görünümler |
| `js/bildirimler.js` | Telefona bildirim: açma, tercih, mesai saatleri. Gönderen `kapi/Kod.gs` > `zamanla`, gösteren `sw.js` |
| `js/ses.js` | Sesle yazma (tarayıcının konuşma tanıması) |
| `js/yukle.js`, `js/paylas.js` | Uygulama olarak yükleme, simge sayısı, ekranı açık tutma; galeriden paylaşılan fotoğraf (`sw.js` ile) |

## Kurallar

- Var olan kaydın alanı yalnız `alanYaz` ile değişir: `an` damgasını o yazar, yoksa değişiklik birleştirmede kaybolur. Kayıt silinmez, `silindi: true` işaretlenir.
- Birleştirme kuralı iki yerde yazılıdır (`js/cekirdek.js` > `birlestir`, `kapi/Kod.gs` > `birlestir_`). Biri değişirse öteki de değişir; `test/kapi.test.js` ikisini karşılaştırır.
- Kapı kayıtları birleştirirken alanların anlamını bilmez (yalnız bildirimler `tur`, `sorumlu`, `termin`, `yapildi` ile onay alanlarını, `yetkiKisitla_` de aşağıdaki yetkileri okur): karara ya da projeye yeni alan eklemek kapıyı yeniden dağıtmayı gerektirmez. `yazan`, `degistiren` ve `yapan` alanlarını yalnız kapı yazar.
- Bildirim yalnız mesai saatlerinde gider (kullanıcı kararı): saat denetimi `zamanla_`'nın ilk satırlarındadır, mesai dışında tek istisna kişinin kendi istediği denemedir. Beklenmeyen fatura istenmiyor: önce gönderildi diye işaretlenir sonra gönderilir, başarısız olan yeniden denenmez, günde `GUNLUK_EN` aşılmaz.
- Bildirimin imzası ve şifresi `Kod.gs`'te elle yazılıdır (Apps Script'te P-256 ve AES yok); `test/bildirim.test.js` Node'un kriptosuyla doğrular. İşin sahibi addan bulunur: `sade_` ile `js/cekirdek.js` > `sade` aynı kalmalıdır. Kişinin adresi bildirim sunucusuna gönderilmez.
- `VAPID` özelliği silinirse bütün cihazlar bildirimi yeniden açmak zorunda kalır.
- Projeye eklenen her kayıt listesinin kayıtları `id` taşır; kapı onları bundan tanır ve kimliksiz kaydı, geçersiz ya da ileri tarihli damgayı temizler (`temizle_`).
- Açık proje 2 saniyede bir kapıya bakar (`app.js` > `depo.yokla`). Bu bakış yalnız önbellekten yanıtlanır: `esitle`nin değişiklik yokken izlediği yola GitHub isteği, özellik okuması ya da kilit eklenmez (Google'ın günlük sınırı: 20.000 istek, 50.000 özellik okuması; aşılırsa kapı o gün durur). Özellik kapıdan yazılınca `ayarDegisti_` çağrılır.
- Son commit'lerin değişiklikleri 5 dakika önbellektedir (`adimSakla_`): öteki cihaz projeyi `gelenler` ile tek yanıtta alır, adım akılda yoksa `liste` gelir. İkisi de aynı sonucu vermelidir.
- Kapıya her istek `js/baglam.js` > `cagir` ile gider: oturumu düşeni ve erişimi kaldırılan cihazı o karşılar.
- `Kod.gs` ES2019 ile sınırlıdır (`?.`, `??` yok). İç işlevlerin adı `_` ile biter: düzenleyicinin listesinde yalnız giriş noktaları ve `denetle` görünür. `kilitli_` iç içe çağrılmaz. `denetle` dosyadaki ilk işlev kalır: düzenleyici ilk işlevi seçili açar, kurulumda kullanıcı yalnız Çalıştır'a basar.
- Drive izni `drive.file`'dır: kapı yalnız kendi oluşturduğu dosyaları görür. İzin genişletilirse `dosyaOku_` istenen dosyanın "Dolfin Proje" klasöründe olduğunu da denetlemelidir.
- Fotoğrafın baytlarına dokunulmaz (tuvalden geçirme, sıkıştırma yok). Giden ve inen dosya SHA-256 ile doğrulanır. Gönderilmemiş dosya cihazdan silinmez.
- Kullanıcı metni yalnız `textContent` ile yazılır (`h()`); oturum localStorage'da durduğu için `innerHTML` kullanılmaz, dış betik eklenmez (CSP de engeller).
- Yeni dosya `sw.js` > `DOSYALAR` listesine eklenir (`test/pwa.test.js` denetler).
- Aynı adreste (`thevanerr.github.io`) başka uygulamalar da var: önbellek `dolfinproje-`, depolama anahtarları `dolfinproje` ile başlar.
- Görünüm açık gri zeminde beyaz kartlardır (kullanıcı kararı; DOCX / BOMX'in koyu temasından ayrıdır): yazı yalnız kartın ya da pencerenin içinde durur. Belirteçler `css/stil.css` > `:root`. Kırmızı yalnız logo, etkin sekme ve ana eylemdedir ("Yeni proje", "Projeyi ekle"); seçili olan petrol mavisidir, düğme düz renktir. Takvim yaprağı (`yaprak`), yuvarlak baş harfler (`avatar`) ve kartın gri alt şeridi bütün ekranlarda aynıdır.
- Toplantılar projenin ayrıntısını konuşmak içindir, iş takibi ikincildir (kullanıcı kararı): Projeler ekranında ve proje penceresinde geciken, kalan süre ya da ilerleme gösterilmez. Geri sayım ve gecikme yalnız Yapılacaklar'dadır (`kararBilgisi(…, { sayacli: true })`), koyu kehribardır (`--gec`) ve yazıyla da söylenir.
- Proje kartında cümle olmaz, yalnız genel bilgi durur (kullanıcı kararı): seri no en baskın, firma ikinci; altta son toplantının yaprağı, toplantı ve karar sayısı, katılanlar. Konuşulanlar kart açılınca okunur; aramada bulunan kayıt istisnadır. Eşitleme listeyi sık sık yeniden çizer: kartlar kimliğiyle yerinde güncellenir (`kartListesi`), yoksa odak ve hareket kaybolur.
- Üstte tek çubuk vardır (kullanıcı kararı): logo, sekmeler, sayfanın araçları, durum. Araçlar `ustArac` ile konur; 1280 px ve altında sayfa başındaki karta iner, telefonda sekmeler alta geçer.
- Proje ayrı sayfa değil, listenin üstünde açılan penceredir (`#/p/…`): solda proje ve toplantı günleri, sağda seçili toplantı. Arkadaki liste yerinde kalır; Esc ya da dışına basınca kapanır, odak karta döner.
- Yazı tipi Barlow'dur (`assets/font/`, dışarıdan yüklenmez). Yalnız Latin ve Türkçe harfleri taşır; alt alta gelen sayıda `tabular-nums` kullanılır.
- Hareket 150-250 ms sürer, yalnız `transform` ve `opacity` ile yapılır; hareketi azaltmak isteyen cihazda (`azHareket`) olmaz.
- Yeni proje yandan açılan paneldedir (`pencere(…, { yan: true })`), kaydedince listede kalınır ve bildirimden projeye geçilir.
- Toplantıda yazılan her satır `kararlar` listesindedir, `tur` alanı ayırır: `not`, `karar`, `is`. Türü olmayan eski kayıt iştir (`turu()`); açık ve gecikmiş sayılan yalnız iştir.
- Toplantı ekibi `ekip-listesi` kimlikli tek kayıttır, projelerle birlikte eşitlenir (`depo.ekip`, `depo.ekipDegistir`); `depo.projeler()` onu vermez. Gerçek adlar yalnız orada durur, koda yazılmaz. Üyenin `hesap` alanı giriş adresidir, `kisiAdi` adı oradan alır.
- Onaylar (kullanıcı kararı): kimlik etiketi, panel etiketi, boyut ve taşınma şekli (`ONAYLAR`); seçilen herkes onaylayınca "Üretime hazır". Kayıt: `proje.onaylar[tür].surumler[].cevaplar[]`, durum hep `onayDurumu` ile hesaplanır, kaydedilmez. Tasarımın dosyası `fotograflar`dadır, `surum` alanıyla ayrılır.
- Cevap ancak üyenin kendi hesabından yazıldıysa (`yazan === uye.hesap`) ve içeriğin özeti (`surumImzasi`) tutuyorsa geçerlidir: sürümün onaylanan alanı değişirse onay düşer. Sürüme alan eklenince özete de girip girmeyeceğine bakılır.
- Yetki (kullanıcı kararı): projeyi yalnız yönetici siler; şimdilik tek yönetici kullanıcının kendisidir. Yazar başkasının giriş adresini, sürümünü ve cevabını değiştiremez. Kapı bunu reddetmez, eski hâline çevirir (`yetkiKisitla_`; `js/testkapi.js` aynı kuralı uygular).
- Tarih ve saat `js/takvim.js` ile seçilir, `<input type="date">` kullanılmaz (kullanıcı kararı). Saat toplantının `saat` alanıdır.
- Termin saatsizdir, süre o günün sonunda dolar: `gecikti` ve geri sayım (`kalanSure`) aynı anı kullanır.
- Silme (kullanıcı kararı): toplantı ve proje `cumleyleSil` (cümle aynen yazılır), fotoğraf `eminMisiniz`; hepsinin ardından "Geri al".
- Ekranda bir düğme ya da akış değişince `js/yardim.js`'teki anlatım da değişir.
- Kişi seçimi açılır liste değildir (kullanıcı kararı): `kisiSecici`.
- Sesle yazmada telefon tanıması sonuçları tekrarlayabilir ve her duraklamada biter; `js/ses.js` değişince `test/ses.test.js` yanında gerçek Chrome'da konuşarak denenir (görünmez tarayıcıda tanıma çalışmaz).
- Toplantının kimliği günün kendisidir (`toplantilar[].id = yyyy-aa-gg`): bir projede günde bir toplantı olur, ayrı cihazlarda açılan aynı gün tek kayıtta birleşir.

## Çalışma düzeni

| Komut | İş |
|---|---|
| `node araclar/sunucu.js --acma` | Yerel sunucu (8370): `/?test` örnek veri, `/` gerçek `Kod.gs` taklit Google üzerinde. Kaydedince sayfa yenilenir |
| `dene.cmd` | Kullanıcının çift tıklayıp denediği: aynı sunucu, test modu gizli pencerede (`--gizli`), kapanınca denenenler silinir |
| `dene-gercek.cmd` | Aynısı gerçek verilerin kopyasıyla (`--gercek`), olağan pencerede; yazılanlar tarayıcıda kalır, "Gerçek verileri yeniden al" sıfırlar |
| `node araclar/yayinla.js --denetle` | Testler ve ekran denetimi birlikte, yarım dakika kadar. Tek boyut: `node araclar/ekran.js telefon` |
| `node araclar/yayinla.js "ne değişti"` | Denetler, sızıntı arar, sürümü yazar, commit ve push yapar, yayına çıkmasını bekler |
| `node araclar/yayinla.js --geri` | Son yayını geri alır |
| `node araclar/kur.js` | Kapıyı Google'da kurar ya da günceller (clasp; oturumu `~/.dolfinproje` içinde). Tarayıcıda izin sayfaları açar, kullanıcı başındayken çalıştırılır |

- Her değişiklikten sonra `--denetle` çalıştırılır ve değişen ekranın `ekran/` içindeki görüntüsüne bakılır.
- Yayınlama yalnız kullanıcı isteyince yapılır.
- Yerel sunucuda `?test` 8 örnek proje daha gösterir (`GELISTIRME`); yayındaki test modunda bunlar yoktur.
- Yeni özellik için: örnek kaydı `js/ornek.js`'e, ekranı `araclar/ekran.js`'e, özelliği `OZELLIKLER.md`'ye eklenir.
- `Kod.gs`'in bir yanıtı değişirse `js/testkapi.js` de değişir; `test/testkapi.test.js` ikisini aynı işlerle karşılaştırır.
- Taşma `clientWidth` ile ölçülür: telefon öykünmesinde `innerWidth` taşan içerikle birlikte büyür ve taşmayı gizler.

## Deneme

`node --test`: `test/sahte-google.js` gerçek `Kod.gs`'i bellekteki taklit Google, GitHub ve Drive üzerinde çalıştırır; `test/depo.test.js` uygulamanın eşitlemesini bu kapıyla dener. Taklit, gerçeğin kurallarını uygular (imzalı baytlar, süreli önbellek, 256 KB parça, yalnız ileri giden dal).
Ekran değişince tarayıcıda da bakılır: telefon genişliği 390 px, yana taşma olmamalı. `ekran.js` 360 px ve geniş yazı tipiyle de gezer (`telefon-dar`): her cihazın yazı tipi başkadır. Tutanak değişince yazdırma önizlemesine (A4) de bakılır.
