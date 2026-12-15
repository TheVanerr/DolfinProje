# Dolfin Proje: çalışma notları

Çalışma dili Türkçe. Kullanım ve kurulum: [README.md](README.md).

- Bu depo HERKESE AÇIKTIR: müşteri verisi, fotoğraf, erişim anahtarı eklenmez; örneklerde `ornek-a` gibi genel adlar kullanılır. Veri gizli `TheVanerr/DolfinProje-veri` deposundadır.
- Derleme yok, bağımlılık yok: tarayıcı ES modülleri. `main` GitHub Pages'te doğrudan yayınlanır.
- `js/cekirdek.js` veri kuralları ve birleştirme, `js/depo.js` yerel kayıt ve eşitleme, `js/github.js` GitHub API'si, `js/yerel.js` IndexedDB, `js/foto.js` fotoğraf ve bakıcı, `js/app.js` ekranlar.
- Fotoğrafın baytlarına dokunulmaz (tuvalden geçirme, sıkıştırma yok). Küçük resim ayrı dosyadır. Gönderilen ve inen dosya Git kimliğiyle doğrulanır.
- Kayıt silinmez, `silindi: true` işaretlenir; birleştirme buna dayanır. Her değişiklik `guncelleme` alanını yeniler, yoksa başka cihazda kaybolur.
- Kullanıcı metni yalnız `textContent` ile yazılır (`h()`); anahtar localStorage'da durduğu için `innerHTML` kullanılmaz, dış betik eklenmez (CSP de engeller).
- Yeni dosya `sw.js` > `DOSYALAR` listesine eklenir (`test/pwa.test.js` denetler).
- Aynı adreste (`thevanerr.github.io`) başka uygulamalar da var: önbellek `dolfinproje-`, depolama anahtarları `dolfinproje` ile başlar. `docx_github` (DOCX'in ortak anahtarı) yalnız okunur.
- Görünüm DOCX / BOMX ile aynı belirteçleri kullanır (`css/stil.css` > `:root`).
