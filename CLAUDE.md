# Dolfin Proje: çalışma notları

Çalışma dili Türkçe. Kullanım: [README.md](README.md) · kapının kurulumu: [kapi/KURULUM.md](kapi/KURULUM.md) · yapılan ve sıradaki işler: [OZELLIKLER.md](OZELLIKLER.md).

- Bu depo HERKESE AÇIKTIR: müşteri verisi, fotoğraf, kişi e-postası, erişim anahtarı eklenmez; örneklerde `ornek-a`, `ali@example.com` gibi uydurma adlar kullanılır. Veri gizli `TheVanerr/DolfinProje-veri` deposunda ve Google Drive'dadır.
- Kullanıcı kararı: yalnız Git ve Google Drive kullanılır (Cloudflare ya da başka hizmet yok), giriş yalnız tanımlı Gmail iledir, uygulamaya GitHub anahtarı konmaz.
- Derleme yok, bağımlılık yok: tarayıcı ES modülleri. `main` GitHub Pages'te doğrudan yayınlanır. `kapi/Kod.gs` yayınla birlikte güncellenmez, kullanıcı Google'da yeniden dağıtır; uygulama bir süre eski kapıyla da çalışabilmelidir.

## Dosyalar

| Dosya | İş |
|---|---|
| `kapi/Kod.gs` | Kapı (Google Apps Script): giriş, kişiler, GitHub'a commit, Drive'a yükleme. GitHub anahtarı yalnız burada |
| `js/ayar.js` | Kapının adresi; boşsa kayıtlar yalnız cihazda |
| `js/cekirdek.js` | Veri kuralları, birleştirme, arama (tarayıcıdan bağımsız) |
| `js/depo.js`, `js/yerel.js` | Yerel kayıt (IndexedDB) ve eşitleme |
| `js/kapi.js`, `js/baglam.js` | Kapıyla konuşma; oturum, yetki, bildirim |
| `js/app.js` | Adresler (`#/…`), durum göstergesi, açılış |
| `js/liste.js`, `js/proje.js`, `js/karar.js`, `js/pencere.js`, `js/giris.js`, `js/fotolar.js`, `js/foto.js` | Ekranlar |

## Kurallar

- Var olan kaydın alanı yalnız `alanYaz` ile değişir: `an` damgasını o yazar, yoksa değişiklik birleştirmede kaybolur. Kayıt silinmez, `silindi: true` işaretlenir.
- Birleştirme kuralı iki yerde yazılıdır (`js/cekirdek.js` > `birlestir`, `kapi/Kod.gs` > `birlestir_`). Biri değişirse öteki de değişir; `test/kapi.test.js` ikisini karşılaştırır.
- Kapı alanların anlamını bilmez: karara ya da projeye yeni alan eklemek kapıyı yeniden dağıtmayı gerektirmez. `yazan`, `degistiren` ve `yapan` alanlarını yalnız kapı yazar.
- Projeye eklenen her kayıt listesinin kayıtları `id` taşır; kapı onları bundan tanır ve kimliksiz kaydı, geçersiz ya da ileri tarihli damgayı temizler (`temizle_`).
- Kapıya her istek `js/baglam.js` > `cagir` ile gider: oturumu düşeni ve erişimi kaldırılan cihazı o karşılar.
- `Kod.gs` ES2019 ile sınırlıdır (`?.`, `??` yok). İç işlevlerin adı `_` ile biter: düzenleyicinin listesinde yalnız giriş noktaları ve `denetle` görünür. `kilitli_` iç içe çağrılmaz.
- Drive izni `drive.file`'dır: kapı yalnız kendi oluşturduğu dosyaları görür. İzin genişletilirse `dosyaOku_` istenen dosyanın "Dolfin Proje" klasöründe olduğunu da denetlemelidir.
- Fotoğrafın baytlarına dokunulmaz (tuvalden geçirme, sıkıştırma yok). Giden ve inen dosya SHA-256 ile doğrulanır. Gönderilmemiş dosya cihazdan silinmez.
- Kullanıcı metni yalnız `textContent` ile yazılır (`h()`); oturum localStorage'da durduğu için `innerHTML` kullanılmaz, dış betik eklenmez (CSP de engeller).
- Yeni dosya `sw.js` > `DOSYALAR` listesine eklenir (`test/pwa.test.js` denetler).
- Aynı adreste (`thevanerr.github.io`) başka uygulamalar da var: önbellek `dolfinproje-`, depolama anahtarları `dolfinproje` ile başlar.
- Görünüm DOCX / BOMX ile aynı belirteçleri kullanır (`css/stil.css` > `:root`).

## Deneme

`node --test`: `test/sahte-google.js` gerçek `Kod.gs`'i bellekteki taklit Google, GitHub ve Drive üzerinde çalıştırır; `test/depo.test.js` uygulamanın eşitlemesini bu kapıyla dener. Taklit, gerçeğin kurallarını uygular (imzalı baytlar, süreli önbellek, 256 KB parça, yalnız ileri giden dal).
Ekran değişince tarayıcıda da bakılır: telefon genişliği 390 px, yana taşma olmamalı.
