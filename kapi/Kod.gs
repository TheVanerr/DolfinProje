/* Dolfin Proje Kapısı (Google Apps Script)
   Uygulama ile veriler arasındaki tek kapı. Kuran kişinin Google hesabıyla çalışır:
   - Giriş:  yalnız listedeki adrese 6 haneli kod gönderir, kodu girene oturum verir.
   - GitHub: projeler ve kararlar gizli DolfinProje-veri deposuna, giren kişinin adıyla commit edilir.
   - Drive:  orijinal fotoğraflar "Dolfin Proje" klasörüne, proje klasörlerine yazılır.
   GitHub anahtarı yalnız burada (komut dosyası özelliklerinde) durur. Drive izni drive.file'dır:
   bu betik Drive'da kendi oluşturduğu dosyalardan başkasını göremez.

   Kapı karar, sorumlu, termin gibi alanların anlamını bilmez; kayıtları alan alan birleştirir.
   Bu yüzden uygulamaya yeni özellik gelince burayı yeniden dağıtmak gerekmez.
   Kurulum ve güncelleme: depodaki kapi/KURULUM.md */

const SURUM = 1;
const DEPO = 'TheVanerr/DolfinProje-veri';
const DAL = 'main';
const KLASOR_ADI = 'Dolfin Proje';
const SAAT_DILIMI = 'Europe/Istanbul';

const OTURUM_GUN = 180; // bu kadar gün hiç açılmayan cihaz yeniden kod ister
const KOD_SN = 600;
const KOD_SAATLIK = 5; // bir adrese saatte en çok bu kadar kod
const YANLIS_EN = 10; // bir adres için 6 saatte en çok bu kadar yanlış kod
const ALTI_SAAT = 21600; // önbelleğin izin verdiği en uzun süre
const BITEN_SN = 1800; // önbellek 1000 kayıt tutar, taşarsa önce süresi az kalan (giriş kodu) düşer: biten yükleme uzun kalmasın
const DOSYA_EN = 200 * 1024 * 1024;
const PARCA_EN = 8 * 1024 * 1024;

const IZIN_EKSIK = 'Kapının Google izinleri eksik (KURULUM.md, "Sorun çıkarsa").';
const GITHUB_GEC = 'GitHub şu an yanıt vermiyor, yeniden denenecek.';
const DRIVE_GEC = 'Google Drive şu an yanıt vermiyor, yeniden denenecek.';

const SIRA = { okur: 1, yazar: 2, yonetici: 3 };
const LISTELER = ['kararlar', 'fotograflar']; // projenin kayıt listeleri; sonradan eklenen liste kayıtlarının kimliğinden tanınır
const KIMLIK = /^[A-Za-z0-9-]{1,60}$/;
const PROJE_KIMLIGI = /^[a-z0-9-]{4,90}$/;
const EPOSTA = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/;

/* yetki yazılmayan işlem girişsiz çağrılabilir */
const ISLEMLER = {
  kodIste: { is: kodIste_ },
  kodGir: { is: kodGir_ },
  esitle: { is: esitle_, yetki: 'okur' },
  projeler: { is: projeler_, yetki: 'okur' },
  kucukler: { is: kucukler_, yetki: 'okur' },
  dosyaOku: { is: dosyaOku_, yetki: 'okur' },
  dosyaBasla: { is: dosyaBasla_, yetki: 'yazar' },
  dosyaParca: { is: dosyaParca_, yetki: 'yazar' },
  kisiler: { is: kisiler_, yetki: 'yonetici' },
  kisiYaz: { is: kisiYaz_, yetki: 'yonetici' },
  kisiSil: { is: kisiSil_, yetki: 'yonetici' },
  kapiDurumu: { is: kapiDurumu_, yetki: 'yonetici' },
  anahtarYaz: { is: anahtarYaz_, yetki: 'yonetici' }
};

/* ── Giriş noktaları ── */

/** Kurulumda ve sorun çıkınca: düzenleyicide Çalıştır'a basın, sonuç yürütme günlüğünde görünür.
    İlk sırada durur: düzenleyici ilk işlevi seçili açar.
    Eksik izinleri yeniden sorar. E-posta gelmiyorsa ya da deneme sınırı dolduysa kuran kişi günlükteki kodla girer */
function denetle() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const a = ayar_();
  const o = CacheService.getScriptCache();
  const e = kisiBul_(a, sahip_()).e;
  const kod = rastgeleKod_();
  sayaclariSil_(e);
  o.put('kod:' + e, kod, KOD_SN);
  console.log('Giriş kodunuz (' + e + ', 10 dakika geçerli): ' + kod);
  console.log('Kapı sürümü ' + SURUM + '. Yönetici: ' + a.kisiler.filter(function (k) { return k.y === 'yonetici' && !k.p; }).map(function (k) { return k.e; }).join(', '));
  console.log('Bugün kalan e-posta hakkı: ' + MailApp.getRemainingDailyQuota());
  try { kilitli_(kokKlasor_); console.log('Drive: tamam, klasör "' + KLASOR_ADI + '"'); } catch (x) { console.log('Drive: ' + x.message); }
  try { console.log('GitHub: tamam, ' + Object.keys(liste_(a, basGetir_(a).commit)).length + ' proje'); } catch (x) { console.log('GitHub: ' + x.message); }
}

function doGet() {
  let ek = '';
  try {
    MailApp.getRemainingDailyQuota(); // e-posta izni verilmemişse kurulumda burada belli olur
    if (!ayar_().github) ek = ' GitHub anahtarı henüz girilmedi.';
  } catch (x) { ek = ' ' + googleHatasi_(x).message; }
  return ContentService.createTextOutput('Dolfin Proje kapısı çalışıyor (sürüm ' + SURUM + ').' + ek);
}

/** İstek text/plain gövdeli JSON'dur (tarayıcı ön istek göndermez), yanıt her durumda JSON'dur:
    { tamam: true, … } ya da { tamam: false, kod, mesaj }. Dışarı hata kaçarsa tarayıcı yanıtı hiç okuyamaz. */
function doPost(e) {
  let cevap;
  try {
    const istek = JSON.parse(e.postData.contents);
    const islem = varMi_(ISLEMLER, istek.islem) ? ISLEMLER[istek.islem] : null;
    if (!islem) throw hata_('GECERSIZ', 'Kapı bu işlemi bilmiyor, güncellenmesi gerekiyor.');
    const ayar = ayar_();
    const ben = islem.yetki ? oturumCoz_(istek.oturum, ayar) : null;
    if (ben && !yeter_(ben, islem.yetki)) throw hata_('YETKI', 'Bu işlem için yetkiniz yok.');
    cevap = islem.is(istek, ben, ayar);
    cevap.tamam = true;
    if (ben && ben.yeni) cevap.oturum = ben.yeni;
  } catch (x) {
    const h = googleHatasi_(x);
    cevap = { tamam: false, kod: h.kod, mesaj: h.message };
  }
  return ContentService.createTextOutput(JSON.stringify(cevap)).setMimeType(ContentService.MimeType.JSON);
}

/* ── Ayarlar ve kişiler ── */

/** İlk çağrıda kendini kurar: imza anahtarı üretilir, kuran kişi yönetici olur */
function ayar_() {
  const depo = PropertiesService.getScriptProperties();
  let a = depo.getProperties();
  if (!a.IMZA || !a.KISILER) {
    kilitli_(function () {
      if (!depo.getProperty('IMZA')) depo.setProperty('IMZA', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
      if (!depo.getProperty('KISILER')) {
        const e = sahip_();
        depo.setProperty('KISILER', JSON.stringify([{ e: e, a: e.split('@')[0], y: 'yonetici' }]));
      }
    });
    a = depo.getProperties();
  }
  return { imza: a.IMZA, kisiler: JSON.parse(a.KISILER), github: a.GITHUB_ANAHTARI || '', githubBitis: a.GITHUB_BITIS || '', klasorVar: !!a.KLASOR };
}

function sahip_() {
  const e = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (!uyar_(EPOSTA, e)) throw hata_('IZIN', IZIN_EKSIK); // adres izni verilmemiş: yöneticisiz bir liste kaydedilmesin
  return e;
}

/** Gmail'de nokta ve +ek önemsizdir: ad.soyad@gmail.com ile adsoyad@gmail.com aynı kutudur */
function adresAnahtari_(s) {
  const p = String(s || '').trim().toLowerCase().split('@');
  if (p.length !== 2) return '';
  if (p[1] === 'gmail.com' || p[1] === 'googlemail.com') return p[0].split('+')[0].replace(/\./g, '') + '@gmail.com';
  return p.join('@');
}

/** Kişi = { e: adres, a: ad, y: yetki, p: pasif, k: son çıkarıldığı an (öncesindeki oturumlar geçmez) } */
function kisiBul_(ayar, adres) {
  const a = adresAnahtari_(adres);
  return (a && ayar.kisiler.filter(function (k) { return !k.p && adresAnahtari_(k.e) === a; })[0]) || null;
}

function kisiler_(istek, ben, ayar) {
  const sahip = adresAnahtari_(sahip_());
  return { kisiler: ayar.kisiler.map(function (k) { return { e: k.e, a: k.a, y: k.y, p: k.p, sahip: adresAnahtari_(k.e) === sahip || undefined }; }) };
}

/** Kaydetmek, yanlış deneme ve kod sınırına takılmış kişiyi de açar */
function kisiYaz_(istek) {
  const e = String(istek.eposta || '').trim().toLowerCase();
  const ad = satir_(istek.ad).slice(0, 60);
  if (!uyar_(EPOSTA, e)) throw hata_('GECERSIZ', 'Gmail adresini kontrol edin.');
  if (!ad) throw hata_('GECERSIZ', 'Ad yazın.');
  if (!varMi_(SIRA, istek.yetki)) throw hata_('GECERSIZ', 'Yetki seçin.');
  return kisiDegistir_(e, function (k, sahipMi, liste) {
    if (sahipMi && istek.yetki !== 'yonetici') throw hata_('GECERSIZ', 'Kapıyı kuran hesap yönetici kalır.');
    if (!k) { k = { e: e }; liste.push(k); }
    k.a = ad;
    k.y = istek.yetki;
    delete k.p;
    sayaclariSil_(k.e);
  });
}

/** Kişi listeden düşmez, pasif olur: eski kararlarda adı görünmeye devam eder */
function kisiSil_(istek) {
  return kisiDegistir_(istek.eposta, function (k, sahipMi) {
    if (!k) throw hata_('GECERSIZ', 'Bu adres listede yok.');
    if (sahipMi) throw hata_('GECERSIZ', 'Kapıyı kuran hesap çıkarılamaz.');
    k.p = true;
    k.k = Date.now();
  });
}

function kisiDegistir_(adres, fn) {
  const depo = PropertiesService.getScriptProperties();
  const a = adresAnahtari_(adres);
  const liste = kilitli_(function () {
    const l = JSON.parse(depo.getProperty('KISILER'));
    fn(l.filter(function (k) { return adresAnahtari_(k.e) === a; })[0], a === adresAnahtari_(sahip_()), l);
    if (l.length > 60) throw hata_('GECERSIZ', 'Kişi listesi doldu.'); // bir özellik en çok 9 KB
    depo.setProperty('KISILER', JSON.stringify(l));
    return l;
  });
  return kisiler_(null, null, { kisiler: liste });
}

/* ── Giriş: adrese kod, koda oturum ── */

function kodIste_(istek, ben, ayar) {
  const kisi = kisiBul_(ayar, istek.eposta);
  if (!kisi) throw hata_('TANIMSIZ', 'Bu adres tanımlı değil. Yöneticiden sizi eklemesini isteyin.');
  const o = CacheService.getScriptCache();
  const kod = kilitli_(function () {
    const say = Number(o.get('say:' + kisi.e)) || 0;
    if (say >= KOD_SAATLIK) throw hata_('COK', 'Çok fazla kod istendi. Bir saat sonra yeniden deneyin.');
    o.put('say:' + kisi.e, String(say + 1), 3600);
    // Süresi dolmamış kod yeniden gönderilir: geç gelen ilk e-posta da işe yarasın
    const kod = o.get('kod:' + kisi.e) || rastgeleKod_();
    o.put('kod:' + kisi.e, kod, KOD_SN);
    return kod;
  });
  try {
    MailApp.sendEmail({
      to: kisi.e,
      name: 'Dolfin Proje',
      subject: kod + ' Dolfin Proje giriş kodunuz',
      body: 'Dolfin Proje giriş kodunuz: ' + kod + '\n\nKod 10 dakika geçerlidir. Kodu kimseyle paylaşmayın.\nBu kodu siz istemediyseniz bir şey yapmanız gerekmez.',
      htmlBody: '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:15px;color:#1b1e25">Dolfin Proje giriş kodunuz:' +
        '<div style="font-size:32px;font-weight:700;letter-spacing:6px;margin:14px 0;padding:12px 0;border-top:3px solid #d40000">' + kod + '</div>' +
        'Kod 10 dakika geçerlidir. Kodu kimseyle paylaşmayın.<br>Bu kodu siz istemediyseniz bir şey yapmanız gerekmez.</div>'
    });
  } catch (x) {
    kilitli_(function () { o.put('say:' + kisi.e, String(Math.max(0, Number(o.get('say:' + kisi.e)) - 1)), 3600); }); // gitmeyen e-posta sınırdan sayılmaz
    throw googleHatasi_(x, 'Kod e-postası gönderilemedi, biraz sonra yeniden deneyin.');
  }
  return {};
}

const sayaclariSil_ = function (adres) { CacheService.getScriptCache().removeAll(['say:' + adres, 'yanlis:' + adres]); };

function kodGir_(istek, ben, ayar) {
  const kisi = kisiBul_(ayar, istek.eposta);
  if (!kisi) throw hata_('TANIMSIZ', 'Bu adres tanımlı değil.');
  const o = CacheService.getScriptCache();
  const gelen = String(istek.kod || '').replace(/\D/g, '');
  kilitli_(function () {
    const yanlis = Number(o.get('yanlis:' + kisi.e)) || 0;
    if (yanlis >= YANLIS_EN) throw hata_('COK', 'Çok fazla yanlış deneme. 6 saat sonra yeniden deneyin.');
    const kod = o.get('kod:' + kisi.e);
    if (!kod) throw hata_('KOD', 'Kodun süresi dolmuş, yeni kod isteyin.');
    if (!esit_(kod, gelen)) {
      o.put('yanlis:' + kisi.e, String(yanlis + 1), ALTI_SAAT);
      throw hata_('KOD', 'Kod yanlış.');
    }
    o.remove('kod:' + kisi.e);
    sayaclariSil_(kisi.e);
  });
  return { oturum: oturumYap_(kisi.e, ayar), ben: ozBilgi_(kisi), kisiler: adlar_(ayar) };
}

const yeter_ = function (ben, yetki) { return SIRA[ben.y] >= SIRA[yetki]; }; // bilinmeyen yetki hiçbir şeye yetmez
const ozBilgi_ = function (k) { return { e: k.e, a: k.a, y: k.y }; };
const adlar_ = function (ayar) { return ayar.kisiler.map(function (k) { return { e: k.e, a: k.a, p: k.p }; }); };

/** Oturum = adres|zaman|imza. Sunucuda saklanmaz; kişi çıkarılınca ya da süre dolunca geçmez */
function oturumYap_(adres, ayar) {
  const govde = adres + '|' + Date.now();
  return govde + '|' + imza_(govde, ayar);
}

function oturumCoz_(metin, ayar) {
  const p = String(metin || '').split('|');
  if (p.length !== 3 || !esit_(p[2], imza_(p[0] + '|' + p[1], ayar))) throw hata_('OTURUM', 'Giriş yapmanız gerekiyor.');
  const k = kisiBul_(ayar, p[0]);
  // Kişi yeniden eklense de çıkarılmadan önce girilmiş cihaz (ör. kayıp telefon) boşaltılır
  if (!k || Number(p[1]) <= (k.k || 0)) throw hata_('KALDIRILDI', 'Bu cihazın erişimi kaldırıldı.');
  const yas = Date.now() - Number(p[1]);
  if (yas > OTURUM_GUN * 864e5) throw hata_('OTURUM', 'Oturumun süresi dolmuş, yeniden giriş yapın.');
  const ben = ozBilgi_(k);
  if (yas > 7 * 864e5) ben.yeni = oturumYap_(k.e, ayar); // kullanılan cihazın süresi uzar
  return ben;
}

function imza_(metin, ayar) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(metin, ayar.imza, Utilities.Charset.UTF_8));
}

/** Süresi içeriğe bağlı olmayan karşılaştırma */
function esit_(a, b) {
  if (a.length !== b.length) return false;
  let fark = 0;
  for (let i = 0; i < a.length; i++) fark |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return fark === 0;
}

function rastgeleKod_() {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  let n = 0;
  for (let i = 0; i < 6; i++) n = n * 256 + (b[i] & 255);
  return ('00000' + (n % 1000000)).slice(-6);
}

/* ── GitHub ── */

/** istekler: [{ yontem, yol, govde, ham, izin: [durum…] }]; birlikte gönderilir. izin'deki durumda null döner */
function gh_(ayar, istekler) {
  if (!ayar.github) throw hata_('GITHUB', 'GitHub anahtarı henüz girilmedi.');
  if (!istekler.length) return [];
  let yanitlar;
  try {
    yanitlar = UrlFetchApp.fetchAll(istekler.map(function (i) {
      const o = {
        url: 'https://api.github.com/repos/' + DEPO + i.yol,
        method: i.yontem || 'get',
        headers: { Authorization: 'Bearer ' + ayar.github, Accept: i.ham ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
        muteHttpExceptions: true,
        timeoutSeconds: 30
      };
      if (i.govde) {
        o.contentType = 'application/json';
        o.payload = JSON.stringify(i.govde);
      }
      return o;
    }));
  } catch (x) { throw googleHatasi_(x, GITHUB_GEC); }
  return yanitlar.map(function (y, n) {
    const kod = y.getResponseCode();
    if (kod >= 200 && kod < 300) return y;
    const metin = y.getContentText().slice(0, 300);
    if (kod === 404 && /No commit found/i.test(metin)) throw hata_('GECICI', GITHUB_GEC); // yeni commit o sunucuya henüz ulaşmamış: "dosya yok" sayılırsa proje ezilirdi
    if ((istekler[n].izin || []).indexOf(kod) >= 0) return null;
    if (kod === 401) throw hata_('GITHUB', 'GitHub anahtarı geçersiz ya da süresi dolmuş.');
    if (kod === 429 || kod >= 500 || (kod === 403 && /rate limit/i.test(metin))) throw hata_('GECICI', GITHUB_GEC);
    if (kod === 403 || kod === 404) throw hata_('GITHUB', 'GitHub anahtarının DolfinProje-veri deposuna izni yok (Contents: Read and write gerekli).');
    throw hata_('HATA', 'GitHub hatası ' + kod + ': ' + metin);
  });
}

const json_ = function (y) { return JSON.parse(y.getContentText('UTF-8')); };

function basGetir_(ayar) {
  const y = gh_(ayar, [{ yol: '/branches/' + DAL }])[0];
  const bitis = baslik_(y, 'github-authentication-token-expiration');
  if (bitis !== ayar.githubBitis) PropertiesService.getScriptProperties().setProperty('GITHUB_BITIS', bitis);
  const d = json_(y);
  return { commit: d.commit.sha, agac: d.commit.commit.tree.sha };
}

/** Son commit 5 dakika akılda tutulur: düzenli yoklamalar GitHub'a gitmez. Depoya yazan yalnız kapıdır ve
    her yazışta bunu yeniler; okurken de kilit alınır ki eski değer yeninin üstüne yazılmasın */
const basSakla_ = function (commit) { CacheService.getScriptCache().put('bas', commit, 300); };
function basOku_(ayar) {
  return CacheService.getScriptCache().get('bas') || kilitli_(function () {
    const c = basGetir_(ayar).commit;
    basSakla_(c);
    return c;
  });
}

/** Proje kimliği → dosya kimliği */
function liste_(ayar, commit) {
  const y = gh_(ayar, [{ yol: '/git/trees/' + commit + ':projeler', izin: [404] }])[0];
  // Klasör gerçekten yok mu (ilk kurulum), yoksa commit o sunucuya henüz mü ulaşmadı
  if (!y && !gh_(ayar, [{ yol: '/git/commits/' + commit, izin: [404] }])[0]) throw hata_('GECICI', GITHUB_GEC);
  const s = {};
  if (y) json_(y).tree.forEach(function (e) { if (/\.json$/.test(e.path)) s[e.path.slice(0, -5)] = e.sha; });
  return s;
}

/* ── Eşitleme ── */

/** İstek { bas, ilk, degisen: [proje…], kucukler: [{ p: proje, f: foto, v: base64 }] }
    Yanıt { bas, saat, projeler: değişenlerin birleşmiş hâli, liste: başka değişiklik varsa bütün projelerin kimlikleri } */
function esitle_(istek, ben, ayar) {
  const degisen = dizi_(istek.degisen, 20);
  const kucukler = dizi_(istek.kucukler, 20);
  const cevap = { surum: SURUM };
  if (istek.ilk) {
    cevap.ben = ozBilgi_(ben);
    cevap.kisiler = adlar_(ayar);
    if (ben.y === 'yonetici') {
      cevap.githubBitis = ayar.githubBitis;
      // Drive izni eksikse ilk fotoğrafta değil hemen belli olsun
      if (!ayar.klasorVar) {
        try { kilitli_(kokKlasor_); } catch (x) { cevap.drive = x.message; }
      }
    }
  }
  let onceki;
  if (degisen.length || kucukler.length) {
    if (!yeter_(ben, 'yazar')) throw hata_('YETKI', 'Yalnız görme yetkiniz var.');
    const s = yaz_(ayar, ben, degisen, kucukler);
    cevap.bas = s.bas;
    cevap.projeler = s.projeler;
    onceki = s.onceki;
  } else {
    cevap.bas = onceki = basOku_(ayar);
  }
  if (onceki !== istek.bas) cevap.liste = liste_(ayar, cevap.bas);
  cevap.saat = Date.now(); // en son: cihaz saatini buna göre düzeltir, kapıda geçen süre fark sayılmasın
  return cevap;
}

function yaz_(ayar, ben, gelenler, kucukler) {
  gelenler.forEach(projeDenetle_);
  const degisen = gelenler.map(temizle_);
  kucukler.forEach(function (k) {
    if (!k || !uyar_(PROJE_KIMLIGI, k.p) || !uyar_(KIMLIK, k.f) || typeof k.v !== 'string') throw hata_('GECERSIZ', 'Geçersiz küçük resim.');
  });
  // Resimler kilitten önce yüklenir: kilit kısa sürsün
  const resimler = gh_(ayar, kucukler.map(function (k) {
    return { yontem: 'post', yol: '/git/blobs', govde: { content: k.v, encoding: 'base64' } };
  })).map(function (y, i) {
    return { path: 'kucuk/' + kucukler[i].p + '/' + kucukler[i].f + '.jpg', mode: '100644', type: 'blob', sha: json_(y).sha };
  });

  return kilitli_(function () {
    for (let deneme = 0; deneme < 3; deneme++) {
      if (deneme) Utilities.sleep(700);
      const bas = basGetir_(ayar);
      const eskiler = dosyalar_(ayar, degisen.map(function (p) { return [yol_(p), bas.commit]; }));
      const agac = resimler.slice();
      const ozet = [];
      const projeler = degisen.map(function (p, i) {
        const eskiMetin = eskiler[i];
        const eski = eskiMetin ? projeCoz_(eskiMetin) || sonOkunan_(ayar, yol_(p)) : null;
        const yeni = damgala_(birlestir_(p, eski || {}), eski, ben.e);
        yeni.id = p.id;
        const metin = metneCevir_(yeni);
        if (metin !== eskiMetin) {
          agac.push({ path: yol_(p), mode: '100644', type: 'blob', content: metin });
          ozet.push(ozet_(yeni, eski));
        }
        return yeni;
      });
      const ayni = { bas: bas.commit, onceki: bas.commit, projeler: projeler };
      const yeniAgac = agac.length ? json_(gh_(ayar, [{ yontem: 'post', yol: '/git/trees', govde: { base_tree: bas.agac, tree: agac } }])[0]).sha : bas.agac;
      if (yeniAgac === bas.agac) {
        basSakla_(bas.commit);
        return ayni;
      }
      const commit = json_(gh_(ayar, [{
        yontem: 'post', yol: '/git/commits',
        govde: { message: ozet.join('; ').slice(0, 200) || 'Küçük resimler', tree: yeniAgac, parents: [bas.commit], author: { name: ben.a, email: ben.e } }
      }])[0]).sha;
      // force yok: depo elle değiştirildiyse GitHub reddeder, baştan birleştirilir
      const tamam = gh_(ayar, [{ yontem: 'patch', yol: '/git/refs/heads/' + DAL, govde: { sha: commit, force: false }, izin: [409, 422] }])[0];
      if (tamam) {
        basSakla_(commit);
        return { bas: commit, onceki: bas.commit, projeler: projeler };
      }
    }
    throw hata_('GECICI', 'Depo o sırada değişiyordu, yeniden denenecek.');
  });
}

const yol_ = function (p) { return 'projeler/' + p.id + '.json'; };

/** [[yol, commit], …] → metinler; olmayan dosya '' */
function dosyalar_(ayar, l) {
  return gh_(ayar, l.map(function (x) { return { yol: '/contents/' + x[0] + '?ref=' + x[1], ham: true, izin: [404] }; }))
    .map(function (y) { return y ? y.getContentText('UTF-8') : ''; });
}

/** GitHub'da elle düzenlenip bozulmuş dosyanın Git geçmişindeki okunabilen son hâli: bir sonraki yazış dosyayı bununla onarır */
function sonOkunan_(ayar, yol) {
  const commitler = json_(gh_(ayar, [{ yol: '/commits?sha=' + DAL + '&per_page=10&path=' + yol }])[0]);
  return dosyalar_(ayar, commitler.map(function (c) { return [yol, c.sha]; })).map(projeCoz_).filter(Boolean)[0] || null;
}

/** Proje dosyalarının içeriği, dosya kimliğine göre; elle bozulmuş dosyanın yerine null gelir, ötekiler durmaz */
function projeler_(istek, ben, ayar) {
  const l = dizi_(istek.shalar, 40);
  if (!l.every(function (s) { return uyar_(/^[0-9a-f]{40}$/, s); })) throw hata_('GECERSIZ', 'Geçersiz dosya kimliği.');
  return {
    projeler: gh_(ayar, l.map(function (s) { return { yol: '/git/blobs/' + s, ham: true, izin: [404] }; })).map(function (y) {
      if (!y) throw hata_('GECICI', GITHUB_GEC);
      return projeCoz_(y.getContentText('UTF-8'));
    })
  };
}

/** Küçük resimler: ["proje/foto", …] → [base64 ya da null, …] */
function kucukler_(istek, ben, ayar) {
  const l = dizi_(istek.liste, 24);
  if (!l.every(function (s) { const p = String(s).split('/'); return p.length === 2 && uyar_(PROJE_KIMLIGI, p[0]) && uyar_(KIMLIK, p[1]); })) throw hata_('GECERSIZ', 'Geçersiz küçük resim.');
  return {
    veriler: gh_(ayar, l.map(function (s) { return { yol: '/contents/kucuk/' + s + '.jpg?ref=' + DAL, ham: true, izin: [404] }; }))
      .map(function (y) { return y ? Utilities.base64Encode(y.getContent()) : null; })
  };
}

/** Yeni GitHub anahtarı: önce denenir, depoya yazabiliyorsa saklanır */
function anahtarYaz_(istek, ben, ayar) {
  const anahtar = String(istek.anahtar || '').trim();
  if (!/^(github_pat_|ghp_)[\x21-\x7e]{20,4000}$/.test(anahtar)) throw hata_('GECERSIZ', 'GitHub anahtarı "github_pat_" ile başlar.');
  const deneme = Object.assign({}, ayar, { github: anahtar });
  if (json_(gh_(deneme, [{ yol: '' }])[0]).private !== true) throw hata_('GECERSIZ', 'DolfinProje-veri deposu herkese açık görünüyor. Müşteri verisi için gizli olmalı.');
  gh_(deneme, [{ yontem: 'post', yol: '/git/blobs', govde: { content: 'deneme', encoding: 'utf-8' } }]); // commit'e girmez, depoda görünmez
  PropertiesService.getScriptProperties().setProperty('GITHUB_ANAHTARI', anahtar);
  basGetir_(deneme); // bitiş tarihini de saklar
  return { githubBitis: PropertiesService.getScriptProperties().getProperty('GITHUB_BITIS') || '' };
}

/** Yöneticinin görmesi gerekenler: GitHub anahtarının bitişi, Drive'da kalan yer */
function kapiDurumu_(istek, ben, ayar) {
  const s = { surum: SURUM, github: !!ayar.github, githubBitis: ayar.githubBitis };
  try {
    const k = driveJson_('get', 'about?fields=storageQuota').storageQuota;
    s.driveDolu = Number(k.usage) || 0;
    s.driveToplam = Number(k.limit) || 0; // sınırsız hesapta gelmez
  } catch (x) { s.drive = x.message; }
  return s;
}

/* ── Birleştirme (uygulamadaki js/cekirdek.js ile aynı kural; test/kapi.test.js ikisini karşılaştırır) ──
   Her alanın kendi değişme anı vardır: kayit.an = { alan: zaman }. Alan alan yeni olan kalır, eşitlikte depodaki kalır.
   Böylece biri metni düzeltirken öteki "yapıldı" derse ikisi de kalır. Kimlikli kayıt listeleri kayıt kayıt birleşir,
   dolu bir kayıt listesinin karşısına gelen başka değer yok sayılır. */

function birlestir_(gelen, depodaki) {
  const g = Object.assign(Object.create(null), gelen.an);
  const d = Object.assign(Object.create(null), depodaki.an);
  const sonuc = {};
  const an = {};
  alanlar_(gelen, depodaki).forEach(function (k) {
    const gl = varMi_(gelen, k) && kayitListesi_(gelen[k]);
    const dl = varMi_(depodaki, k) && kayitListesi_(depodaki[k]);
    const gv = varMi_(gelen, k) && (gl || !dl || !depodaki[k].length);
    const dv = varMi_(depodaki, k) && (dl || !gl || !gelen[k].length);
    const yeni = !dv || (gv && (g[k] || '') > (d[k] || ''));
    const z = yeni ? g[k] : d[k];
    if (z) an[k] = z;
    if ((gl || !gv) && (dl || !dv)) sonuc[k] = listeBirlestir_(gv ? gelen[k] : [], dv ? depodaki[k] : []);
    else sonuc[k] = yeni ? gelen[k] : depodaki[k];
  });
  if (Object.keys(an).length) sonuc.an = an;
  return sonuc;
}

function listeBirlestir_(gelen, depodaki) {
  const g = new Map(gelen.map(function (k) { return [k.id, k]; }));
  const d = new Map(depodaki.map(function (k) { return [k.id, k]; }));
  return Array.from(new Set(Array.from(d.keys()).concat(Array.from(g.keys())))).map(function (id) {
    return birlestir_(g.get(id) || {}, d.get(id) || {});
  });
}

function alanlar_(a, b) {
  return Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).filter(function (k) { return k !== 'an' && /^[A-Za-z][A-Za-z0-9]{0,30}$/.test(k); });
}

/** Kimlikli kayıtların listesi (boş liste de): kayıt kayıt birleşir */
const kayitListesi_ = function (v) {
  return Array.isArray(v) && v.every(function (k) { return k && typeof k === 'object' && typeof k.id === 'string'; });
};

/** Kimin yazdığını, değiştirdiğini ve "yapıldı" dediğini kapı işler, uygulamanın gönderdiğine bakılmaz */
function damgala_(yeni, eski, adres) {
  delete yeni.yazan;
  delete yeni.degistiren;
  if (eski && eski.yazan) yeni.yazan = eski.yazan;
  if (!eski) yeni.yazan = adres;
  if (yeni.yapildi !== (eski || {}).yapildi) yeni.yapan = yeni.yapildi ? adres : null;
  else if (eski && varMi_(eski, 'yapan')) yeni.yapan = eski.yapan;
  else delete yeni.yapan;
  const son = eski && icerik_(yeni) !== icerik_(eski) ? adres : (eski || {}).degistiren;
  if (son) yeni.degistiren = son;
  Object.keys(yeni).filter(function (k) { return kayitListesi_(yeni[k]); }).forEach(function (k) {
    const once = new Map((eski && kayitListesi_(eski[k]) ? eski[k] : []).map(function (r) { return [r.id, r]; }));
    yeni[k].forEach(function (r) { damgala_(r, once.get(r.id), adres); });
  });
  return yeni;
}

/** Kaydın kendi içeriği: yazanlar ve içindeki kayıt listeleri sayılmaz */
function icerik_(r) {
  const c = {};
  Object.keys(r).forEach(function (k) { if (k !== 'yazan' && k !== 'degistiren' && !kayitListesi_(r[k])) c[k] = r[k]; });
  return JSON.stringify(sirala_(c));
}

/** Aynı içerik hep aynı metni verir (listeler sonda): depodaki farklar yalnız gerçek değişikliği gösterir */
function sirala_(v) {
  if (Array.isArray(v)) {
    const l = v.map(sirala_);
    return kayitListesi_(v) ? l.sort(function (a, b) { return a.id < b.id ? -1 : 1; }) : l;
  }
  if (!v || typeof v !== 'object') return v;
  const o = {};
  Object.keys(v).sort(function (a, b) { return (Array.isArray(v[a]) - Array.isArray(v[b])) || (a < b ? -1 : 1); }).forEach(function (k) { o[k] = sirala_(v[k]); });
  return o;
}
const metneCevir_ = function (p) { return JSON.stringify(sirala_(p), null, 2) + '\n'; };

function projeDenetle_(p) {
  if (!p || typeof p !== 'object' || !uyar_(PROJE_KIMLIGI, p.id)) throw hata_('GECERSIZ', 'Geçersiz proje kaydı.');
  if (JSON.stringify(p).length > 3e6) throw hata_('GECERSIZ', 'Proje kaydı çok büyük.');
}

/** Dosya metninden proje; okunamıyorsa null */
function projeCoz_(metin) {
  try {
    const p = JSON.parse(metin);
    return p && uyar_(PROJE_KIMLIGI, p.id) ? temizle_(p) : null;
  } catch (x) {
    console.error(x.stack || x);
    return null;
  }
}

/** Kapıdan geçen her kayıt kurala uydurulur: kayıt listesinde kimliksiz kayıt, an'da tarih olmayan damga kalmaz. Yoksa tek
    bozuk kayıt bütün listenin yerine geçebilirdi. Reddedilmez: saati yanlış ya da kaydı bozuk cihazın eşitlemesi durmasın */
function temizle_(r) {
  const sonuc = {};
  const an = {};
  alanlar_(r, {}).forEach(function (k) {
    const v = r[k];
    const bilinen = LISTELER.indexOf(k) >= 0;
    if (bilinen && !Array.isArray(v)) return;
    sonuc[k] = bilinen || (Array.isArray(v) && v.some(kayitMi_)) ? v.filter(kayitMi_).map(temizle_) : v;
    const z = damga_(r.an && r.an[k]);
    if (z) an[k] = z;
  });
  if (Object.keys(an).length) sonuc.an = an;
  return sonuc;
}

const kayitMi_ = function (v) { return !!v && typeof v === 'object' && uyar_(KIMLIK, v.id); };

/** Gerçek bir an değilse boş. İleri tarihli olan şimdiye çekilir: 2099 damgalı alanı kimse değiştiremezdi */
function damga_(z) {
  const t = typeof z === 'string' ? Date.parse(z) : NaN;
  if (isNaN(t) || new Date(t).toISOString() !== z) return '';
  return t > Date.now() + 6e5 ? new Date(Date.now()).toISOString() : z;
}

/** Commit iletisi: "1234567 MODEL: +1 kararlar, +2 fotograflar" */
function ozet_(yeni, eski) {
  const ad = satir_([yeni.seriNo, yeni.model].filter(Boolean).join(' ')) || yeni.id;
  if (!eski) return ad + ': yeni proje';
  const parca = Object.keys(yeni).filter(function (k) { return Array.isArray(yeni[k]) && yeni[k].length > (eski[k] || []).length; })
    .map(function (k) { return '+' + (yeni[k].length - (eski[k] || []).length) + ' ' + k; });
  return ad + ': ' + (parca.join(', ') || 'güncellendi');
}

/* ── Drive: orijinal dosyalar ── */

function driveIste_(adres, o) {
  o.headers = Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, o.headers);
  o.muteHttpExceptions = true;
  o.timeoutSeconds = 30;
  let y;
  try { y = UrlFetchApp.fetch(adres, o); } catch (x) { throw googleHatasi_(x, DRIVE_GEC); }
  return driveDenetle_(y);
}

function driveDenetle_(y) {
  const kod = y.getResponseCode();
  if (kod >= 200 && kod < 300) return y;
  const metin = y.getContentText().slice(0, 1000);
  if (kod === 404 || kod === 410) throw hata_('YOK', 'Dosya Google Drive\'da bulunamadı.');
  if (/storageQuota/i.test(metin)) throw hata_('DRIVE', 'Google Drive\'da yer kalmadı: fotoğraflar cihazda bekliyor.');
  if (/accessNotConfigured|SERVICE_DISABLED|has not been used/i.test(metin)) throw hata_('DRIVE', 'Kapıda Drive API hizmeti açık değil (KURULUM.md, "Sorun çıkarsa").');
  if (kod === 429 || kod >= 500 || /rateLimit/i.test(metin)) throw hata_('GECICI', DRIVE_GEC);
  if (kod === 401 || kod === 403) throw hata_('DRIVE', 'Kapının Google Drive izni yok (KURULUM.md, "Sorun çıkarsa").');
  throw hata_('HATA', 'Google Drive hatası ' + kod + ': ' + metin.slice(0, 200));
}

const DRIVE = 'https://www.googleapis.com/drive/v3/';
function driveJson_(yontem, yol, govde) {
  const o = { method: yontem };
  if (govde) {
    o.contentType = 'application/json; charset=UTF-8';
    o.payload = JSON.stringify(govde);
  }
  return json_(driveIste_(DRIVE + yol, o));
}

function driveAra_(anahtar, deger, alanlar) {
  const q = "appProperties has { key='" + anahtar + "' and value='" + deger + "' } and trashed=false";
  return driveJson_('get', 'files?pageSize=1&fields=' + encodeURIComponent('files(' + alanlar + ')') + '&q=' + encodeURIComponent(q)).files[0] || null;
}

function klasorAc_(ad, ust, ozellik) {
  const g = { name: ad, mimeType: 'application/vnd.google-apps.folder', appProperties: ozellik };
  if (ust) g.parents = [ust];
  return driveJson_('post', 'files?fields=id', g).id;
}

/** "Dolfin Proje" klasörü; taşınabilir ve adı değiştirilebilir, silinirse yenisi açılır. Kilit altında çağrılır */
function kokKlasor_() {
  const depo = PropertiesService.getScriptProperties();
  const eski = depo.getProperty('KLASOR');
  if (eski) {
    try { if (!driveJson_('get', 'files/' + eski + '?fields=trashed').trashed) return eski; } catch (x) { if (x.kod !== 'YOK') throw x; }
  }
  const yeni = klasorAc_(KLASOR_ADI, null, { tur: 'kok' });
  depo.setProperty('KLASOR', yeni);
  return yeni;
}

/** Projenin klasörü; proje bilgisi değiştiyse adı da güncellenir */
function projeKlasoru_(proje, ad) {
  const o = CacheService.getScriptCache();
  return kilitli_(function () {
    const bilinen = o.get('klasor:' + proje); // yeni açılan klasörü Drive araması hemen göstermeyebilir
    let k = null;
    if (bilinen) {
      try { k = driveJson_('get', 'files/' + bilinen + '?fields=id,name,trashed'); } catch (x) { if (x.kod !== 'YOK') throw x; }
    }
    if (!k || k.trashed) k = driveAra_('proje', proje, 'id,name') || { id: klasorAc_(ad, kokKlasor_(), { proje: proje }), name: ad };
    if (k.name !== ad) driveJson_('patch', 'files/' + k.id + '?fields=id', { name: ad });
    o.put('klasor:' + proje, k.id, ALTI_SAAT);
    return k.id;
  });
}

const adTemizle_ = function (s) { return satir_(String(s || '').replace(/[\/\\]+/g, ' ')); };

/** Yükleme başlatır ya da kaldığı yeri söyler: { alinan } · dosya zaten oradaysa { bitti, drive }
    İstek { id, proje, klasor, ad, tip, boyut, sha256, olusturma } */
function dosyaBasla_(istek, ben, ayar) {
  const boyut = Number(istek.boyut);
  if (!uyar_(KIMLIK, istek.id) || !uyar_(PROJE_KIMLIGI, istek.proje) || !uyar_(/^[a-z]+\/[a-z0-9.+-]+$/, istek.tip) || !uyar_(/^[0-9a-f]{64}$/, istek.sha256) || !(boyut > 0 && boyut <= DOSYA_EN && boyut % 1 === 0)) {
    throw hata_('GECERSIZ', 'Dosya gönderilemez (en çok ' + DOSYA_EN / 1048576 + ' MB).');
  }
  const o = CacheService.getScriptCache();
  const suren = JSON.parse(o.get('yukleme:' + istek.id) || 'null');
  if (suren && suren.sha256 === istek.sha256) {
    if (suren.drive) return { bitti: true, drive: suren.drive };
    const y = yuklemeIste_(suren, 'bytes */' + suren.boyut);
    if (y.getResponseCode() === 411) return { alinan: suren.alinan || 0 }; // gövdesiz istek uzunluksuz gitmiş olabilir: son bilinen yerden sürer
    try { return yuklemeYaniti_(y, suren); } catch (x) { if (x.kod !== 'YENIDEN') throw x; }
  }
  const hazir = driveAra_('foto', istek.id, 'id,sha256Checksum');
  if (hazir && hazir.sha256Checksum === istek.sha256) return { bitti: true, drive: hazir.id };

  const an = new Date(istek.olusturma);
  const ad = Utilities.formatDate(isNaN(an) ? new Date() : an, SAAT_DILIMI, 'yyyy-MM-dd HH.mm.ss') + ' ' + (adTemizle_(istek.ad).slice(-120) || 'foto');
  const y = driveIste_('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,sha256Checksum', {
    method: 'post',
    contentType: 'application/json; charset=UTF-8',
    headers: { 'X-Upload-Content-Type': istek.tip, 'X-Upload-Content-Length': String(boyut) },
    payload: JSON.stringify({ name: ad, parents: [projeKlasoru_(istek.proje, adTemizle_(istek.klasor).slice(0, 120) || istek.proje)], appProperties: { foto: istek.id } })
  });
  const kayit = { id: istek.id, adres: baslik_(y, 'location'), boyut: boyut, tip: istek.tip, sha256: istek.sha256 };
  if (!kayit.adres) throw hata_('GECICI', 'Google Drive yüklemeyi başlatmadı, yeniden denenecek.');
  o.put('yukleme:' + istek.id, JSON.stringify(kayit), ALTI_SAAT);
  return { alinan: 0 };
}

/** İstek { id, bas, veri: base64 }; bas bir önceki yanıttaki alinan olmalı */
function dosyaParca_(istek) {
  const kayit = JSON.parse(CacheService.getScriptCache().get('yukleme:' + istek.id) || 'null');
  if (!kayit || kayit.drive) throw hata_('YENIDEN', 'Yükleme yeniden başlıyor.');
  const bayt = Utilities.base64Decode(String(istek.veri));
  const bas = Number(istek.bas);
  if (!bayt.length || !(bas >= 0) || bas + bayt.length > kayit.boyut) throw hata_('GECERSIZ', 'Geçersiz dosya parçası.');
  return yuklemeYaniti_(yuklemeIste_(kayit, 'bytes ' + bas + '-' + (bas + bayt.length - 1) + '/' + kayit.boyut, bayt), kayit);
}

function yuklemeIste_(kayit, aralik, bayt) {
  // 308 burada "devam et" demektir, yönlendirme sayılmamalı
  const o = { method: 'put', contentType: kayit.tip, headers: { 'Content-Range': aralik }, muteHttpExceptions: true, followRedirects: false, timeoutSeconds: 60 };
  if (bayt) o.payload = bayt;
  try { return UrlFetchApp.fetch(kayit.adres, o); } catch (x) { throw googleHatasi_(x, DRIVE_GEC); }
}

function yuklemeYaniti_(y, kayit) {
  const o = CacheService.getScriptCache();
  const kod = y.getResponseCode();
  if (kod === 308) {
    const aralik = /(\d+)\s*$/.exec(baslik_(y, 'range'));
    kayit.alinan = aralik ? Number(aralik[1]) + 1 : 0;
    o.put('yukleme:' + kayit.id, JSON.stringify(kayit), ALTI_SAAT);
    return { alinan: kayit.alinan };
  }
  if (kod >= 400 && kod < 500 && kod !== 429 && !/rateLimit/i.test(y.getContentText())) {
    o.remove('yukleme:' + kayit.id); // bu yükleme bir daha sürmez; 403 (yer ya da izin yok) aşağıda adıyla söylenir
    if (kod !== 403) throw hata_('YENIDEN', 'Yükleme yeniden başlıyor.');
  }
  let d = json_(driveDenetle_(y));
  if (!d.sha256Checksum) d = driveJson_('get', 'files/' + d.id + '?fields=id,size,sha256Checksum');
  if (d.sha256Checksum ? d.sha256Checksum !== kayit.sha256 : Number(d.size) !== kayit.boyut) {
    o.remove('yukleme:' + kayit.id);
    driveIste_(DRIVE + 'files/' + d.id, { method: 'delete' });
    throw hata_('YENIDEN', 'Dosya eksik gitti, yeniden gönderiliyor.');
  }
  // Yanıt yolda kaybolursa uygulama yeniden sorar: dosya ikinci kez yüklenmesin
  o.put('yukleme:' + kayit.id, JSON.stringify({ sha256: kayit.sha256, drive: d.id }), BITEN_SN);
  return { bitti: true, drive: d.id };
}

/** Dosyanın bir parçası: { drive, bas, boy } → { veri: base64 }. Tarayıcı parçaları birleştirip özetini doğrular */
function dosyaOku_(istek) {
  const bas = Number(istek.bas);
  const boy = Number(istek.boy);
  if (!uyar_(/^[A-Za-z0-9_-]{10,100}$/, istek.drive) || !(bas >= 0) || !(boy > 0 && boy <= PARCA_EN)) throw hata_('GECERSIZ', 'Geçersiz dosya isteği.');
  const y = driveIste_(DRIVE + 'files/' + istek.drive + '?alt=media', { method: 'get', headers: { Range: 'bytes=' + bas + '-' + (bas + boy - 1) } });
  return { veri: Utilities.base64Encode(y.getContent()) };
}

/* ── Yardımcılar ── */

function hata_(kod, mesaj) {
  const e = new Error(mesaj);
  e.kod = kod;
  return e;
}

/** Google hizmetinin hatasını adlandırır: verilmemiş izin mi (iletisinde iznin adresi geçer), geçici sorun mu (mesaj), başka bir şey mi */
function googleHatasi_(x, mesaj) {
  if (x.kod) return x;
  console.error(x.stack || x);
  if (/googleapis\.com\/auth\//.test(x.message)) return hata_('IZIN', IZIN_EKSIK);
  return mesaj ? hata_('GECICI', mesaj) : hata_('HATA', String(x.message || x));
}

/** İç içe çağrılmaz: içteki, dıştakinin kilidini de bırakır */
function kilitli_(is) {
  const kilit = LockService.getScriptLock();
  if (!kilit.tryLock(25000)) throw hata_('GECICI', 'Kapı şu an meşgul, yeniden denenecek.');
  try { return is(); } finally { kilit.releaseLock(); }
}

const varMi_ = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
const uyar_ = function (kalip, v) { return typeof v === 'string' && kalip.test(v); };
const satir_ = function (s) { return String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim(); };

function dizi_(v, enCok) {
  const l = v === undefined || v === null ? [] : v;
  if (!Array.isArray(l) || l.length > enCok) throw hata_('GECERSIZ', 'Geçersiz istek.');
  return l;
}

function baslik_(y, ad) {
  const b = y.getHeaders();
  const k = Object.keys(b).filter(function (x) { return x.toLowerCase() === ad; })[0];
  return k ? String(b[k]) : '';
}
