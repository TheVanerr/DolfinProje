/* Dolfin Proje Kapısı (Google Apps Script)
   Uygulama ile veriler arasındaki tek kapı. Kuran kişinin Google hesabıyla çalışır:
   - Giriş:  yalnız listedeki adrese 6 haneli kod gönderir, kodu girene oturum verir.
   - GitHub: projeler ve kararlar gizli DolfinProje-veri deposuna, giren kişinin adıyla commit edilir.
   - Drive:  orijinal fotoğraflar "Dolfin Proje" klasörüne, proje klasörlerine yazılır.
   GitHub anahtarı yalnız burada (komut dosyası özelliklerinde) durur. Drive izni drive.file'dır:
   bu betik Drive'da kendi oluşturduğu dosyalardan başkasını göremez.

   - Bildirim: işin sorumlusuna, yalnız mesai saatlerinde.

   Kayıtlar alan alan birleştirilir, alanların anlamına bakılmaz: uygulamaya yeni alan gelince burayı yeniden dağıtmak gerekmez.
   Yalnız bildirimler işin sorumlusunu, terminini ve yapıldı işaretini okur.
   Kurulum ve güncelleme: depodaki kapi/KURULUM.md */

const SURUM = 4;
const DEPO = 'TheVanerr/DolfinProje-veri';
const DAL = 'main';
const KLASOR_ADI = 'Dolfin Proje';
const SAAT_DILIMI = 'Europe/Istanbul';

const OTURUM_GUN = 180; // bu kadar gün hiç açılmayan cihaz yeniden kod ister
const KOD_SN = 600;
const KOD_SAATLIK = 5; // bir adrese saatte en çok bu kadar kod
const YANLIS_EN = 10; // bir adres için 6 saatte en çok bu kadar yanlış kod
const ALTI_SAAT = 21600; // önbelleğin izin verdiği en uzun süre
const BAS_SN = 300; // son commit ve son değişiklikler bu kadar akılda kalır
const ADIM_EN = 10; // cihaz bundan çok commit geride kaldıysa bütün listeye bakar
const AYAR_SN = 60;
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
  bildirimDurumu: { is: bildirimDurumu_, yetki: 'okur' },
  bildirimYaz: { is: bildirimYaz_, yetki: 'okur' },
  bildirimDene: { is: bildirimDene_, yetki: 'okur' },
  mesaiYaz: { is: mesaiYaz_, yetki: 'yonetici' },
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
  try {
    tetikKur_();
    jeton_('https://fcm.googleapis.com', vapid_());
    console.log('Bildirimler: tamam, mesai ' + JSON.stringify(mesai_()));
  } catch (x) { console.log('Bildirimler: ' + x.message); }
  try { kilitli_(kokKlasor_); console.log('Drive: tamam, klasör "' + KLASOR_ADI + '"'); } catch (x) { console.log('Drive: ' + x.message); }
  try { console.log('GitHub: tamam, ' + Object.keys(liste_(a, basGetir_(a).commit)).length + ' proje'); } catch (x) { console.log('GitHub: ' + x.message); }
}

function doGet() {
  let ek = '';
  try {
    // Verilmemiş izin kurulumda burada belli olur
    MailApp.getRemainingDailyQuota();
    ScriptApp.getProjectTriggers();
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

/** Cihazlar birkaç saniyede bir bakar, özellik okumanın ise günlük sınırı vardır: ayarlar bir dakika akılda kalır, kapının kendi
    değişikliği hemen geçer (ayarDegisti_). GitHub anahtarı akılda tutulmaz, gerekince okunur */
function ayar_() {
  const o = CacheService.getScriptCache();
  let a = JSON.parse(o.get('ayar') || 'null');
  if (!a) {
    a = ayarOku_();
    o.put('ayar', JSON.stringify(a), AYAR_SN);
  }
  let github;
  return {
    imza: a.imza, kisiler: a.kisiler, githubBitis: a.githubBitis, klasorVar: a.klasorVar,
    get github() {
      if (github === undefined) github = PropertiesService.getScriptProperties().getProperty('GITHUB_ANAHTARI') || '';
      return github;
    }
  };
}
const ayarDegisti_ = function () { CacheService.getScriptCache().remove('ayar'); };

/** İlk çağrıda kendini kurar: imza anahtarı üretilir, kuran kişi yönetici olur */
function ayarOku_() {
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
  return { imza: a.IMZA, kisiler: JSON.parse(a.KISILER), githubBitis: a.GITHUB_BITIS || '', klasorVar: !!a.KLASOR };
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
    PropertiesService.getScriptProperties().deleteProperty('BILDIRIM:' + k.e);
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
    ayarDegisti_();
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
  if (bitis !== ayar.githubBitis) {
    PropertiesService.getScriptProperties().setProperty('GITHUB_BITIS', bitis);
    ayarDegisti_();
  }
  const d = json_(y);
  return { commit: d.commit.sha, agac: d.commit.commit.tree.sha };
}

/** Son commit 5 dakika akılda tutulur: düzenli yoklamalar GitHub'a gitmez. Depoya yazan yalnız kapıdır ve
    her yazışta bunu yeniler; okurken de kilit alınır ki eski değer yeninin üstüne yazılmasın */
const basSakla_ = function (commit) { CacheService.getScriptCache().put('bas', commit, BAS_SN); };
function basOku_(ayar) {
  return CacheService.getScriptCache().get('bas') || kilitli_(function () {
    const c = basGetir_(ayar).commit;
    basSakla_(c);
    return c;
  });
}

/** Commit'in neyi değiştirdiği de akılda kalır: öteki cihaz değişen projeyi ilk bakışında alır (adimlar_), aynı projeye arka arkaya
    yazılırken GitHub'dan yeniden okunmaz (basBilinen_). Akılda yoksa ikisi de GitHub'a gider, sonuç aynıdır */
function adimSakla_(commit, agac, onceki, projeler) {
  try {
    CacheService.getScriptCache().put('adim:' + commit, JSON.stringify({ onceki: onceki, agac: agac, projeler: projeler }), BAS_SN);
  } catch (x) { console.log('Adım akılda tutulmadı: ' + x.message); } // 100 KB'yi aşan adım
}
function basBilinen_() {
  const o = CacheService.getScriptCache();
  const commit = o.get('bas');
  const a = commit && JSON.parse(o.get('adim:' + commit) || 'null');
  return a && { commit: commit, agac: a.agac, projeler: a.projeler };
}
/** ilk commit'inden son'a kadar değişen projelerin son hâli; aradaki bir adım akılda değilse null */
function adimlar_(ilk, son) {
  const o = CacheService.getScriptCache();
  const p = {};
  let c = son;
  for (let n = 0; c !== ilk; n++) {
    const a = ilk && n < ADIM_EN ? JSON.parse(o.get('adim:' + c) || 'null') : null;
    if (!a) return null;
    a.projeler.forEach(function (x) { if (!varMi_(p, x.id)) p[x.id] = x; }); // sondan başa: ilk görülen en yenisidir
    c = a.onceki;
  }
  return Object.keys(p).map(function (k) { return p[k]; });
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

/** İstek { bas, fark, ilk, degisen: [proje…], kucukler: [{ p: proje, f: foto, v: base64 }] }
    Yanıt { bas, saat, projeler: değişenlerin birleşmiş hâli }. Başkasının değişikliği varsa: istekte fark varsa ve değişiklik akıldaysa
    gelenler: [proje…], yoksa liste: bütün projelerin kimlikleri (fark göndermeyen eski uygulama yalnız listeyi bilir) */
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
  if (onceki !== istek.bas) {
    const gelenler = istek.fark ? adimlar_(istek.bas, onceki) : null;
    // Bu istekte yazılanın son hâli projeler'dedir
    if (gelenler) cevap.gelenler = gelenler.filter(function (p) { return !degisen.some(function (d) { return d.id === p.id; }); });
    else cevap.liste = liste_(ayar, cevap.bas);
  }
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
      // Akıldaki son commit eskiyse (depo elle değişti) GitHub dalı ilerletmez, ikinci denemede baştan okunur
      const bilinen = deneme ? null : basBilinen_();
      const bas = bilinen || basGetir_(ayar);
      const izin = bilinen ? [404, 422] : [];
      const eskiler = {};
      if (bilinen) bilinen.projeler.forEach(function (p) { eskiler[p.id] = metneCevir_(p); });
      const okunacak = degisen.filter(function (p) { return !varMi_(eskiler, p.id); });
      dosyalar_(ayar, okunacak.map(function (p) { return [yol_(p), bas.commit]; })).forEach(function (metin, i) { eskiler[okunacak[i].id] = metin; });
      const agac = resimler.slice();
      const ozet = [];
      const yazilan = [];
      let isler = [];
      const projeler = degisen.map(function (p) {
        const eskiMetin = eskiler[p.id];
        const eski = eskiMetin ? projeCoz_(eskiMetin) || sonOkunan_(ayar, yol_(p)) : null;
        const yeni = damgala_(yetkiKisitla_(birlestir_(p, eski || {}), eski, ben), eski, ben.e);
        yeni.id = p.id;
        const metin = metneCevir_(yeni);
        if (metin !== eskiMetin) {
          agac.push({ path: yol_(p), mode: '100644', type: 'blob', content: metin });
          ozet.push(ozet_(yeni, eski));
          yazilan.push(yeni);
          isler = isler.concat(isFarki_(yeni, eski, ben.e), onayFarki_(yeni, eski, ben.e));
        }
        return yeni;
      });
      const ayni = { bas: bas.commit, onceki: bas.commit, projeler: projeler };
      const agacYaniti = agac.length ? gh_(ayar, [{ yontem: 'post', yol: '/git/trees', govde: { base_tree: bas.agac, tree: agac }, izin: izin }])[0] : null;
      if (agac.length && !agacYaniti) continue;
      const yeniAgac = agacYaniti ? json_(agacYaniti).sha : bas.agac;
      if (yeniAgac === bas.agac) {
        if (!bilinen) basSakla_(bas.commit); // akıldakinin süresi uzamasın: elle yapılan değişiklik görülmez olurdu
        return ayni;
      }
      const commitYaniti = gh_(ayar, [{
        yontem: 'post', yol: '/git/commits', izin: izin,
        govde: { message: ozet.join('; ').slice(0, 200) || 'Küçük resimler', tree: yeniAgac, parents: [bas.commit], author: { name: ben.a, email: ben.e } }
      }])[0];
      if (!commitYaniti) continue;
      const commit = json_(commitYaniti).sha;
      // force yok: depo elle değiştirildiyse GitHub reddeder, baştan birleştirilir
      const tamam = gh_(ayar, [{ yontem: 'patch', yol: '/git/refs/heads/' + DAL, govde: { sha: commit, force: false }, izin: [409, 422] }])[0];
      if (tamam) {
        adimSakla_(commit, yeniAgac, bas.commit, yazilan);
        basSakla_(commit);
        sirayaEkle_(isler);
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

/** Yönetici olmayanın değiştiremeyeceği alanlar eski hâline döner: projenin silinmesi, ekipte başkasının giriş adresi (onay o adresle
    verilir), başkasının onaya gönderdiği sürüm ve başkasının cevabı. Reddedilmez, yoksa cihazın eşitlemesi dururdu.
    Silme ve adreste yeni damga kalır: cihaz eşit damgada kapıdaki değeri alır. js/testkapi.js aynı kuralı uygular */
function yetkiKisitla_(yeni, eski, ben) {
  if (ben.y === 'yonetici') return yeni;
  const liste = function (r, ad) { return r && kayitListesi_(r[ad]) ? r[ad] : []; };
  const esler = function (y, e, ad, fn) {
    const once = new Map(liste(e, ad).map(function (r) { return [r.id, r]; }));
    liste(y, ad).forEach(function (r) { fn(r, once.get(r.id)); });
  };
  /** Kaydın kendi alanları damgalarıyla eski hâline döner, içindeki kayıt listeleri kalır */
  const geriAl = function (r, e) {
    Object.keys(r).forEach(function (k) { if (!kayitListesi_(r[k])) delete r[k]; });
    Object.keys(e).forEach(function (k) { if (!kayitListesi_(e[k])) r[k] = e[k]; });
  };
  if (yeni.id === EKIP) {
    esler(yeni, eski, 'uyeler', function (u, e) {
      const once = (e || {}).hesap || null;
      const baska = liste(yeni, 'uyeler').some(function (x) { return x !== u && !x.silindi && x.hesap === ben.e; });
      if ((u.hesap || null) === once || (once === ben.e && !u.hesap) || (!once && u.hesap === ben.e && !baska)) return;
      u.hesap = once;
    });
    return yeni;
  }
  if (!eski) return yeni;
  if (!yeni.silindi !== !eski.silindi) yeni.silindi = !!eski.silindi;
  esler(yeni, eski, 'onaylar', function (o, eo) {
    esler(o, eo, 'surumler', function (s, es) {
      if (es && es.yazan !== ben.e) geriAl(s, es);
      esler(s, es, 'cevaplar', function (c, ec) { if (ec && ec.yazan !== ben.e) geriAl(c, ec); });
    });
  });
  return yeni;
}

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
  ayarDegisti_();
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

/* ── Bildirimler ──
   Tarayıcının kendi bildirim kanalıyla (Web Push: Chrome'da Google, iPhone'da Apple) gider; ek hizmet, üyelik ve ücret yoktur.
   Yazısı telefona kadar şifrelidir. Yalnız mesai saatlerinde gönderilir: zamanla() on dakikada bir çalışır, mesai dışında hemen çıkar;
   o sırada verilen iş sırada bekler. Telefonu kapalı olana mesai bitince artık gitmez (TTL).
   Özellikler: BILDIRIM:<adres> = { c: cihazlar [{ u: adres, p, a: anahtarlar }], yeni, termin } · MESAI = { bas, son, gunler (0 pazar) } ·
   SIRA = [[proje, iş, sorumlu, 'y' yeni | 'd' termini değişti, yazan], [proje, onay türü, üye kimliği, 'o' onayı bekleniyor, yazan],
   [proje, onay türü, sürümü gönderen, 'c' cevap verildi, yazan]] · SON_OZET = özetin gittiği gün · GIDEN = "gün|sayı" */

const EKIP = 'ekip-listesi';
const UYGULAMA = 'https://thevanerr.github.io/DolfinProje/';
const MESAI = { bas: 8, son: 18, gunler: [1, 2, 3, 4, 5] };
const CIHAZ_EN = 6; // bir kişinin bildirim alan cihazı
const GUNLUK_EN = 400; // bir hata döngüye girse de günde bundan çok bildirim çıkmaz
const OZELLIK_EN = 8500; // bir özellik en çok 9 KB
const ITME_ADRESI = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\/[\x21-\x7e]{10,900}$/;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const gunYaz_ = function (gun) { return Number(gun.slice(8)) + ' ' + AYLAR[Number(gun.slice(5, 7)) - 1]; };
const gunEkle_ = function (gun, n) { return new Date(Date.parse(gun + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); };
const haftaGunu_ = function (gun) { return new Date(gun + 'T12:00:00Z').getUTCDay(); };

/** Türkiye saatiyle şimdi: { gun, dakika: gece yarısından beri } */
function simdi_() {
  const p = Utilities.formatDate(new Date(Date.now()), SAAT_DILIMI, 'yyyy-MM-dd HH:mm').split(' ');
  return { gun: p[0], dakika: Number(p[1].slice(0, 2)) * 60 + Number(p[1].slice(3, 5)) };
}

const mesai_ = function () { return JSON.parse(PropertiesService.getScriptProperties().getProperty('MESAI') || 'null') || MESAI; };
const isGunu_ = function (m, gun) { return m.gunler.indexOf(haftaGunu_(gun)) >= 0; };
/** Bir sonraki (yon 1) ya da bir önceki (yon -1) iş günü */
function komsuGun_(m, gun, yon) {
  let g = gunEkle_(gun, yon);
  for (let i = 0; i < 7 && !isGunu_(m, g); i++) g = gunEkle_(g, yon);
  return g;
}

/** js/cekirdek.js > sade ile aynı sonuç: ad karşılaştırması */
function sade_(s) {
  const h = { 'ı': 'i', 'ğ': 'g', 'ü': 'u', 'ş': 's', 'ö': 'o', 'ç': 'c', 'â': 'a', 'î': 'i', 'û': 'u' };
  return String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[ığüşöçâîû]/g, function (x) { return h[x]; }).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}
const adListesi_ = function (s) { return typeof s === 'string' ? s.split(',').map(sade_).filter(Boolean) : []; };
const isMi_ = function (k) { return !k.silindi && k.tur !== 'not' && k.tur !== 'karar' && typeof k.metin === 'string'; };

/** Bu yazışta kime iş verildi, kimin termini değişti: SIRA'nın satırları */
function isFarki_(yeni, eski, adres) {
  if (yeni.id === EKIP || yeni.silindi || yeni.bitti) return [];
  const once = new Map(((eski || {}).kararlar || []).map(function (k) { return [k.id, k]; }));
  const l = [];
  (yeni.kararlar || []).forEach(function (k) {
    if (!isMi_(k) || k.yapildi) return;
    const o = once.get(k.id);
    if (!o && Date.now() - Date.parse(k.olusturma) > 7 * 864e5) return; // eski kayıtlar depoya yeniden geliyor
    const eskiler = o && isMi_(o) ? adListesi_(o.sorumlu) : [];
    adListesi_(k.sorumlu).forEach(function (ad) {
      if (eskiler.indexOf(ad) < 0) l.push([yeni.id, k.id, ad, 'y', adres]);
      else if ((o.termin || '') !== (k.termin || '')) l.push([yeni.id, k.id, ad, 'd', adres]);
    });
  });
  return l;
}

/* Onaylar: kurallar js/cekirdek.js > onayDurumu'ndadır. Bildirime gereken kadarı burada yeniden hesaplanır */
const ONAY_ADI = { kimlik: 'Makine kimlik etiketi', panel: 'Makine panel etiketi', tasima: 'Makine boyutları ve taşınma şekli' };
const eskiden_ = function (a, b) { return String(a.olusturma) < String(b.olusturma) ? -1 : 1; };
const uyeler_ = function (s) { return typeof s === 'string' ? s.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : []; };
/** Onay türünün geçerli (son) sürümü; yoksa null */
function sonSurum_(p, tur) {
  const o = ((p || {}).onaylar || []).filter(function (x) { return x.id === tur; })[0] || {};
  return (o.surumler || []).filter(function (s) { return !s.silindi; }).sort(eskiden_).pop() || null;
}
/** Üyenin bu sürüme verdiği son cevap: 'onay', 'duzeltme' ya da ''. hesap: üye kimliği → giriş adresi */
function cevap_(s, uye, hesap) {
  const c = (s.cevaplar || []).filter(function (x) { return !x.silindi && x.uye === uye && hesap[uye] && x.yazan === hesap[uye] && (!x.degistiren || x.degistiren === x.yazan); }).sort(eskiden_).pop();
  return c ? c.sonuc : '';
}

/** Bu yazışta kimin onayı istendi, hangi sürüme cevap verildi: SIRA'nın satırları */
function onayFarki_(yeni, eski, adres) {
  if (yeni.id === EKIP || yeni.silindi || yeni.bitti) return [];
  const l = [];
  Object.keys(ONAY_ADI).forEach(function (tur) {
    const s = sonSurum_(yeni, tur);
    if (!s || Date.now() - Date.parse(s.olusturma) > 60 * 864e5) return; // eski kayıtlar depoya yeniden geliyor
    const once = sonSurum_(eski, tur);
    const ayni = once && once.id === s.id ? once : {};
    uyeler_(s.onaylayanlar).forEach(function (u) { if (uyeler_(ayni.onaylayanlar).indexOf(u) < 0) l.push([yeni.id, tur, u, 'o', adres]); });
    const eskiler = (ayni.cevaplar || []).map(function (c) { return c.id; });
    if ((s.cevaplar || []).some(function (c) { return eskiler.indexOf(c.id) < 0; })) l.push([yeni.id, tur, s.yazan, 'c', adres]);
  });
  return l;
}

/** Kilit altında çağrılır. Kayıt bitmiştir: bildirim sırası yazılamazsa eşitleme bozulmasın */
function sirayaEkle_(l) {
  if (!l.length) return;
  try {
    const depo = PropertiesService.getScriptProperties();
    const s = JSON.parse(depo.getProperty('SIRA') || '[]').concat(l);
    while (JSON.stringify(s).length > OZELLIK_EN) s.shift();
    depo.setProperty('SIRA', JSON.stringify(s));
  } catch (x) { console.error(x.stack || x); }
}

/** Ad → giriş adresi. Ekipte seçilmiş hesap önce gelir, yoksa Kişiler'deki aynı ad */
function hesaplar_(ekip, ayar) {
  const h = {};
  ayar.kisiler.forEach(function (k) { if (!k.p) h[sade_(k.a)] = k.e; });
  ((ekip || {}).uyeler || []).forEach(function (u) { if (!u.silindi && u.hesap && kisiBul_(ayar, u.hesap)) h[sade_(u.ad)] = kisiBul_(ayar, u.hesap).e; });
  return h;
}

/** Zamanlayıcının çağırdığı işlev; adı bu yüzden _ ile bitmez */
function zamanla() {
  try { zamanla_(); } catch (x) { googleHatasi_(x); if (x.kod) console.error(x.message); } // dışarı kaçan hata için Google her gün e-posta gönderirdi
}

function zamanla_() {
  const an = simdi_();
  const m = mesai_();
  if (!isGunu_(m, an.gun) || an.dakika < m.bas * 60 || an.dakika >= m.son * 60 - 2) return;
  const depo = PropertiesService.getScriptProperties();
  const o = depo.getProperties();
  const ozetVar = o.SON_OZET !== an.gun;
  if (!ozetVar && (o.SIRA || '[]') === '[]') return;
  const ayar = ayar_();
  const alanlar = {};
  Object.keys(o).forEach(function (k) {
    const kisi = k.indexOf('BILDIRIM:') === 0 && kisiBul_(ayar, k.slice(9));
    const b = kisi && JSON.parse(o[k]);
    if (b && b.c.length) alanlar[kisi.e] = b;
  });
  let projeler = [];
  if (Object.keys(alanlar).length) {
    const liste = liste_(ayar, basOku_(ayar));
    const istenen = Object.keys(liste).filter(function (id) { return ozetVar || id === EKIP || JSON.parse(o.SIRA).some(function (s) { return s[0] === id; }); });
    for (let i = 0; i < istenen.length; i += 40) projeler = projeler.concat(projeler_({ shalar: istenen.slice(i, i + 40).map(function (id) { return liste[id]; }) }, null, ayar).projeler);
    projeler = projeler.filter(Boolean);
  }
  // Önce işaretlenir, sonra gönderilir: yarıda kalsa da aynı bildirim ikinci kez gitmez
  const sira = kilitli_(function () {
    const s = JSON.parse(depo.getProperty('SIRA') || '[]');
    depo.setProperty('SIRA', '[]');
    const ilk = ozetVar && depo.getProperty('SON_OZET') !== an.gun;
    if (ilk) depo.setProperty('SON_OZET', an.gun);
    return { l: s, ozet: ilk };
  });
  const ekip = projeler.filter(function (p) { return p.id === EKIP; })[0];
  const hesap = hesaplar_(ekip, ayar);
  const uyeHesabi = {};
  ((ekip || {}).uyeler || []).forEach(function (u) { if (u.hesap && kisiBul_(ayar, u.hesap)) uyeHesabi[u.id] = kisiBul_(ayar, u.hesap).e; });
  const acik = projeler.filter(function (p) { return p.id !== EKIP && !p.silindi && !p.bitti; });
  const giden = [];
  Object.keys(alanlar).forEach(function (e) {
    const b = alanlar[e];
    const benim = function (k) { return adListesi_(k.sorumlu).some(function (ad) { return hesap[ad] === e; }); };
    const isler = [];
    acik.forEach(function (p) { (p.kararlar || []).forEach(function (k) { if (isMi_(k) && !k.yapildi && benim(k)) isler.push({ p: p, k: k }); }); });
    if (sira.ozet && b.termin !== false) giden.push([e, ozetYaz_(isler, an.gun, m)]);
    if (b.yeni !== false) {
      giden.push([e, yeniYaz_(isler, sira.l.filter(function (s) { return (s[3] === 'y' || s[3] === 'd') && s[4] !== e && hesap[s[2]] === e; }))]);
      giden.push([e, onayYaz_(acik, sira.l.filter(function (s) { return s[4] !== e; }), e, uyeHesabi)]);
    }
  });
  gonder_(giden.filter(function (g) { return g[1]; }).map(function (g) { return { e: g[0], cihazlar: alanlar[g[0]].c, ileti: g[1] }; }), (m.son * 60 - an.dakika) * 60);
}

const kisalt_ = function (s, n) { const t = satir_(s); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };
const isYeri_ = function (x) { return kisalt_(x.p.seriNo + ' ' + x.p.firma, 60); };
/** b: başlık, m: yazı, a: dokununca açılan adres, t: aynı etiketli eski bildirimin yerine geçer */
function ileti_(baslik, isler, satir, etiket) {
  const tek = isler.length === 1;
  const l = isler.slice(0, 5).map(satir);
  if (isler.length > 5) l.push('ve ' + (isler.length - 5) + ' iş daha');
  return { b: baslik, m: l.join('\n'), a: tek ? '#/p/' + isler[0].p.id + '/k/' + isler[0].k.id : '#/benim', t: etiket };
}

/** Günün tek bildirimi: bugün bitenler, bir iş günü kalanlar ve son iş gününden beri gecikenler; yoksa null */
function ozetYaz_(isler, gun, m) {
  const yarin = gunEkle_(gun, 1);
  const sonraki = komsuGun_(m, gun, 1);
  const onceki = komsuGun_(m, gun, -1);
  const sec = function (kosul) { return isler.filter(function (x) { return uyar_(/^\d{4}-\d\d-\d\d$/, x.k.termin) && kosul(x.k.termin); }).sort(function (a, b) { return a.k.termin < b.k.termin ? -1 : 1; }); };
  const bugun = sec(function (t) { return t === gun; });
  const yakin = sec(function (t) { return t > gun && t <= sonraki; });
  const geciken = sec(function (t) { return t < gun && t >= onceki; });
  const hepsi = bugun.concat(yakin, geciken);
  if (!hepsi.length) return null;
  const ne = function (t) { return t === gun ? 'Bugün son gün' : t < gun ? 'Termini geçti' : t === yarin ? 'Yarın son gün' : 'Son gün ' + gunYaz_(t); };
  if (hepsi.length === 1) return ileti_(ne(hepsi[0].k.termin), hepsi, function (x) { return kisalt_(x.k.metin, 160) + '\n' + isYeri_(x); }, 'ozet');
  const baslik = [bugun.length && 'bugün ' + bugun.length, yakin.length && (yakin[yakin.length - 1].k.termin === yarin ? 'yarın ' : 'yaklaşan ') + yakin.length, geciken.length && 'geciken ' + geciken.length].filter(Boolean).join(', ');
  return ileti_('İşleriniz: ' + baslik, hepsi, function (x) { return ne(x.k.termin) + ': ' + kisalt_(x.k.metin, 70); }, 'ozet');
}

/** Sıradaki işler; o arada silinen, biten ya da başkasına verilen iş atlanır */
function yeniYaz_(isler, sira) {
  const ne = {};
  sira.forEach(function (s) { const a = s[0] + '/' + s[1]; if (ne[a] !== 'y') ne[a] = s[3]; });
  const l = isler.filter(function (x) { return ne[x.p.id + '/' + x.k.id]; });
  if (!l.length) return null;
  const yeni = l.filter(function (x) { return ne[x.p.id + '/' + x.k.id] === 'y'; }).length;
  const termin = function (x) { return uyar_(/^\d{4}-\d\d-\d\d$/, x.k.termin) ? 'Son gün ' + gunYaz_(x.k.termin) : 'Termin yok'; };
  if (l.length === 1) return ileti_(yeni ? 'Size bir iş verildi' : 'İşinizin termini değişti', l, function (x) { return kisalt_(x.k.metin, 160) + '\n' + termin(x) + ' · ' + isYeri_(x); });
  return ileti_([yeni && yeni + ' yeni işiniz var', l.length - yeni && (l.length - yeni) + ' işin termini değişti'].filter(Boolean).join(', '), l, function (x) { return kisalt_(x.k.metin, 70) + ' (' + termin(x) + ')'; });
}

/** Onayı beklenenler ile kendi gönderdiği sürümün sonucu. Gönderilirken yeniden bakılır: o arada onaylanan ya da yerine yeni sürüm
    gelen atlanır; onaylar tek tek değil, hepsi tamamlanınca haber verilir */
function onayYaz_(projeler, sira, e, hesap) {
  const gorulen = {};
  const l = [];
  sira.forEach(function (q) {
    const p = projeler.filter(function (x) { return x.id === q[0]; })[0];
    const s = (q[3] === 'o' || q[3] === 'c') && p && sonSurum_(p, q[1]);
    if (!s) return;
    const kimler = uyeler_(s.onaylayanlar);
    const cevaplar = kimler.map(function (u) { return cevap_(s, u, hesap); });
    const duzeltme = cevaplar.indexOf('duzeltme') >= 0;
    let ne = '';
    if (q[3] === 'o' && hesap[q[2]] === e && !duzeltme && kimler.indexOf(q[2]) >= 0 && !cevap_(s, q[2], hesap)) ne = 'Onayınız bekleniyor';
    if (q[3] === 'c' && s.yazan === e) ne = duzeltme ? 'Düzeltme istendi' : kimler.length && cevaplar.every(function (c) { return c === 'onay'; }) ? 'Üretime hazır' : '';
    const anahtar = p.id + '/' + q[1] + '/' + ne;
    if (!ne || gorulen[anahtar]) return;
    gorulen[anahtar] = true;
    l.push({ p: p, tur: q[1], ne: ne });
  });
  if (!l.length) return null;
  if (l.length === 1) return { b: l[0].ne, m: ONAY_ADI[l[0].tur] + '\n' + isYeri_(l[0]), a: '#/p/' + l[0].p.id + '/o/' + l[0].tur };
  const satirlar = l.slice(0, 5).map(function (x) { return x.ne + ': ' + kisalt_(x.p.seriNo + ' ' + ONAY_ADI[x.tur], 70); });
  if (l.length > 5) satirlar.push('ve ' + (l.length - 5) + ' onay daha');
  return { b: 'Onaylar: ' + l.length + ' yeni haber', m: satirlar.join('\n'), a: '#/onay' };
}

/** gidenler: [{ e, cihazlar, ileti }]. Artık olmayan cihazın kaydı silinir. Yeniden denenmez. @returns ulaşan sayısı */
function gonder_(gidenler, omurSn) {
  const depo = PropertiesService.getScriptProperties();
  const gun = simdi_().gun;
  let l = [];
  gidenler.forEach(function (g) { g.cihazlar.forEach(function (c) { l.push({ e: g.e, c: c, ileti: g.ileti }); }); });
  if (!l.length) return 0;
  kilitli_(function () {
    const s = String(depo.getProperty('GIDEN') || '').split('|');
    const once = s[0] === gun ? Number(s[1]) || 0 : 0;
    l = l.slice(0, Math.max(0, GUNLUK_EN - once));
    depo.setProperty('GIDEN', gun + '|' + (once + l.length));
  });
  const v = vapid_();
  const jetonlar = {};
  const olen = [];
  let ulasan = 0;
  for (let i = 0; i < l.length; i += 20) {
    const grup = l.slice(i, i + 20);
    let yanitlar = [];
    try {
      yanitlar = UrlFetchApp.fetchAll(grup.map(function (x) {
        const kok = /^https:\/\/[^\/]+/.exec(x.c.u)[0];
        jetonlar[kok] = jetonlar[kok] || jeton_(kok, v);
        const basliklar = { Authorization: 'vapid t=' + jetonlar[kok] + ', k=' + v.p, TTL: String(Math.max(60, Math.round(omurSn))), Urgency: 'high', 'Content-Encoding': 'aes128gcm' };
        if (x.ileti.t) basliklar.Topic = x.ileti.t; // telefon kapalıyken biriken eski özetin yerine geçer
        return { url: x.c.u, method: 'post', headers: basliklar, contentType: 'application/octet-stream', payload: sifrele_(JSON.stringify(x.ileti), x.c), muteHttpExceptions: true, timeoutSeconds: 30 };
      }));
    } catch (x) { googleHatasi_(x, 'Bildirim gönderilemedi.'); }
    yanitlar.forEach(function (y, n) {
      const kod = y.getResponseCode();
      if (kod >= 200 && kod < 300) ulasan++;
      else if (kod === 404 || kod === 410) olen.push(grup[n].c.u);
      else console.error('Bildirim ' + kod + ': ' + y.getContentText().slice(0, 200));
    });
  }
  if (olen.length) kilitli_(function () { cihazSil_(olen); });
  return ulasan;
}

/** Kilit altında çağrılır */
function cihazSil_(adresler) {
  const depo = PropertiesService.getScriptProperties();
  const o = depo.getProperties();
  Object.keys(o).filter(function (k) { return k.indexOf('BILDIRIM:') === 0; }).forEach(function (k) {
    const b = JSON.parse(o[k]);
    const kalan = b.c.filter(function (c) { return adresler.indexOf(c.u) < 0; });
    if (kalan.length !== b.c.length) { b.c = kalan; depo.setProperty(k, JSON.stringify(b)); }
  });
}

/** Yanıt { anahtar: abonelik anahtarı, tercih: { yeni, termin }, mesai, cihazlar: { adres: sayı } (yalnız yöneticiye) } */
function bildirimDurumu_(istek, ben) {
  const o = PropertiesService.getScriptProperties().getProperties();
  const b = JSON.parse(o['BILDIRIM:' + ben.e] || '{}');
  const s = { anahtar: vapid_().p, tercih: { yeni: b.yeni !== false, termin: b.termin !== false }, mesai: mesai_() };
  if (ben.y === 'yonetici') {
    s.cihazlar = {};
    Object.keys(o).forEach(function (k) { if (k.indexOf('BILDIRIM:') === 0) s.cihazlar[k.slice(9)] = JSON.parse(o[k]).c.length; });
  }
  return s;
}

/** İstek { ekle: tarayıcının aboneliği, sil: bildirim adresi, tercih: { yeni, termin } }; hepsi isteğe bağlı */
function bildirimYaz_(istek, ben) {
  let c = null;
  if (istek.ekle) {
    const k = istek.ekle.keys || {};
    if (!uyar_(ITME_ADRESI, istek.ekle.endpoint) || !uyar_(/^[\w-]{86,88}=?$/, k.p256dh) || !uyar_(/^[\w-]{22}(==)?$/, k.auth)) throw hata_('GECERSIZ', 'Bu tarayıcının bildirim adresi tanınmadı.');
    nokta_(cozUrl_(k.p256dh));
    c = { u: istek.ekle.endpoint, p: k.p256dh, a: k.auth };
  }
  if (c) tetikKur_();
  kilitli_(function () {
    const depo = PropertiesService.getScriptProperties();
    cihazSil_([c && c.u, istek.sil].filter(Boolean)); // aynı cihaza başkası girdiyse eskisinin bildirimi gelmesin
    const b = JSON.parse(depo.getProperty('BILDIRIM:' + ben.e) || '{"c":[]}');
    if (c) b.c.push(c);
    ['yeni', 'termin'].forEach(function (t) { if (istek.tercih && typeof istek.tercih[t] === 'boolean') b[t] = istek.tercih[t]; });
    while (b.c.length > CIHAZ_EN || JSON.stringify(b).length > OZELLIK_EN) b.c.shift();
    depo.setProperty('BILDIRIM:' + ben.e, JSON.stringify(b));
  });
  return bildirimDurumu_(null, ben);
}

/** Kişinin kendi istediği deneme: mesaiye bakmaz */
function bildirimDene_(istek, ben) {
  const b = JSON.parse(PropertiesService.getScriptProperties().getProperty('BILDIRIM:' + ben.e) || '{"c":[]}');
  const cihazlar = b.c.filter(function (c) { return c.u === istek.adres; });
  if (!cihazlar.length) throw hata_('GECERSIZ', 'Bu cihazda bildirim açık değil, kapatıp yeniden açın.');
  if (!gonder_([{ e: ben.e, cihazlar: cihazlar, ileti: { b: 'Bildirimler çalışıyor', m: 'İşleriniz mesai saatlerinde buraya gelecek.', a: '#/benim', t: 'deneme' } }], 600)) throw hata_('GECICI', 'Bildirim gönderilemedi. Kapatıp yeniden açın.');
  return {};
}

function mesaiYaz_(istek, ben) {
  const m = { bas: Number(istek.bas), son: Number(istek.son), gunler: dizi_(istek.gunler, 7).map(Number).filter(function (g, i, l) { return g >= 0 && g <= 6 && g % 1 === 0 && l.indexOf(g) === i; }).sort() };
  if (!(m.bas >= 0 && m.son <= 24 && m.bas < m.son && m.bas % 1 === 0 && m.son % 1 === 0)) throw hata_('GECERSIZ', 'Mesai bitişi başlangıcından sonra olmalı.');
  if (!m.gunler.length) throw hata_('GECERSIZ', 'En az bir gün seçin.');
  PropertiesService.getScriptProperties().setProperty('MESAI', JSON.stringify(m));
  return bildirimDurumu_(null, ben);
}

function tetikKur_() {
  kilitli_(function () {
    if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'zamanla'; })) ScriptApp.newTrigger('zamanla').timeBased().everyMinutes(10).create();
  });
}

/* ── Bildirimin imzası ve şifresi (RFC 8292 VAPID, RFC 8291 aes128gcm) ──
   Apps Script'te P-256 ve AES hazır gelmez. Bayt dizileri burada 0…255'tir, Google'a verilirken imzalıya çevrilir.
   test/bildirim.test.js sonuçları Node'un kendi kriptosuyla doğrular ve çözer */

const imzali_ = function (b) { return b.map(function (x) { return (x << 24) >> 24; }); };
const isaretsiz_ = function (b) { return b.map(function (x) { return x & 255; }); };
const yaziBayt_ = function (s) { return isaretsiz_(Utilities.newBlob(s).getBytes()); };
const hmac_ = function (anahtar, veri) { return isaretsiz_(Utilities.computeHmacSha256Signature(imzali_(veri), imzali_(anahtar))); };
const sha_ = function (veri) { return isaretsiz_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, imzali_(veri))); };
const url64_ = function (b) { return Utilities.base64EncodeWebSafe(imzali_(b)).replace(/=+$/, ''); };
function cozUrl_(s) {
  const t = s.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  return isaretsiz_(Utilities.base64Decode(t + '==='.slice(0, (4 - (t.length % 4)) % 4)));
}
/** 32 rastgele bayt: her getUuid 122 bit taşır */
const rastgele_ = function () { return sha_(yaziBayt_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); };

let egri = null;
function egri_() {
  if (!egri) {
    const s = function (x) { return BigInt('0x' + x); };
    egri = {
      p: s('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), n: s('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
      b: s('5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b'),
      g: [s('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), s('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')],
      s0: BigInt(0), s1: BigInt(1), s2: BigInt(2), s3: BigInt(3), s4: BigInt(4), s8: BigInt(8)
    };
  }
  return egri;
}
const sayi_ = function (b) { return BigInt('0x' + b.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('')); };
function sayiBayt_(n) {
  const h = ('0'.repeat(64) + n.toString(16)).slice(-64);
  return h.match(/../g).map(function (x) { return parseInt(x, 16); });
}
function kalan_(a, m) { const r = a % m; return r < egri_().s0 ? r + m : r; }
function ters_(a, m) {
  const e = egri_();
  let r0 = m, r1 = kalan_(a, m), t0 = e.s0, t1 = e.s1;
  while (r1 !== e.s0) {
    const q = r0 / r1;
    const r2 = r0 - q * r1; r0 = r1; r1 = r2;
    const t2 = t0 - q * t1; t0 = t1; t1 = t2;
  }
  return kalan_(t0, m);
}

/** k × (x, y); ara adımlar bölmesiz (Jacobian) koordinatta */
function carp_(k, q) {
  const e = egri_(), p = e.p;
  let x = e.s0, y = e.s1, z = e.s0;
  k.toString(2).split('').forEach(function (bit) {
    if (z !== e.s0) { // iki katı
      const d = z * z % p, g = y * y % p, b = x * g % p, a = e.s3 * (x - d) * (x + d) % p;
      const x3 = kalan_(a * a - e.s8 * b, p);
      z = kalan_((y + z) * (y + z) - g - d, p);
      y = kalan_(a * (e.s4 * b - x3) - e.s8 * g * g, p);
      x = x3;
    }
    if (bit !== '1') return;
    if (z === e.s0) { x = q[0]; y = q[1]; z = e.s1; return; }
    const zz = z * z % p, h = kalan_(q[0] * zz - x, p), r = kalan_(q[1] * z * zz - y, p); // k < n: toplanan iki nokta aynı ya da ters olmaz
    const hh = h * h % p, hhh = h * hh % p, v = x * hh % p;
    const x3 = kalan_(r * r - hhh - e.s2 * v, p);
    y = kalan_(r * (v - x3) - y * hhh, p);
    x = x3;
    z = z * h % p;
  });
  const t = ters_(z, p), tt = t * t % p;
  return [x * tt % p, y * tt * t % p];
}
const noktaBayt_ = function (q) { return [4].concat(sayiBayt_(q[0]), sayiBayt_(q[1])); };
/** 65 baytlık açık anahtar → nokta; eğri üzerinde değilse hata */
function nokta_(b) {
  const e = egri_();
  const x = b.length === 65 && b[0] === 4 ? sayi_(b.slice(1, 33)) : e.p;
  const y = x < e.p ? sayi_(b.slice(33)) : e.p;
  if (x >= e.p || y >= e.p || kalan_(y * y - (x * x * x - e.s3 * x + e.b), e.p) !== e.s0) throw hata_('GECERSIZ', 'Bu tarayıcının bildirim anahtarı tanınmadı.');
  return [x, y];
}
function gizliSayi_() {
  const e = egri_();
  for (;;) { const d = sayi_(rastgele_()); if (d > e.s0 && d < e.n) return d; }
}

/** Kapının bildirim kimliği: { d: gizli sayı (16'lık), p: açık anahtar }. Değişirse bütün cihazlar bildirimi yeniden açmalıdır */
function vapid_() {
  const depo = PropertiesService.getScriptProperties();
  const eski = depo.getProperty('VAPID');
  if (eski) return JSON.parse(eski);
  return kilitli_(function () {
    const o = depo.getProperty('VAPID');
    if (o) return JSON.parse(o);
    const d = gizliSayi_();
    const v = { d: d.toString(16), p: url64_(noktaBayt_(carp_(d, egri_().g))) };
    depo.setProperty('VAPID', JSON.stringify(v));
    return v;
  });
}

/** ES256 imzalı jeton, 12 saat geçerli. sub'da kişinin adresi değil uygulamanın adresi durur */
function jeton_(kok, v) {
  const e = egri_();
  const govde = url64_(yaziBayt_('{"typ":"JWT","alg":"ES256"}')) + '.' + url64_(yaziBayt_(JSON.stringify({ aud: kok, exp: Math.floor(Date.now() / 1000) + 43200, sub: UYGULAMA })));
  const ozet = sha_(yaziBayt_(govde));
  const d = BigInt('0x' + v.d);
  for (let i = 0; ; i++) {
    const k = sayi_(hmac_(sayiBayt_(d), ozet.concat(rastgele_(), [i & 255])));
    if (k === e.s0 || k >= e.n) continue;
    const r = carp_(k, e.g)[0] % e.n;
    const s = ters_(k, e.n) * (sayi_(ozet) + r * d) % e.n;
    if (r !== e.s0 && s !== e.s0) return govde + '.' + url64_(sayiBayt_(r).concat(sayiBayt_(s)));
  }
}

/** İletiyi yalnız o cihazın açabileceği gövdeye çevirir (imzalı baytlar) */
function sifrele_(metin, c) {
  const cihaz = cozUrl_(c.p);
  const d = gizliSayi_();
  const benim = noktaBayt_(carp_(d, egri_().g));
  const ortak = sayiBayt_(carp_(d, nokta_(cihaz))[0]);
  const ikm = hmac_(hmac_(cozUrl_(c.a), ortak), yaziBayt_('WebPush: info\0').concat(cihaz, benim, [1]));
  const tuz = rastgele_().slice(0, 16);
  const prk = hmac_(tuz, ikm);
  const anahtar = hmac_(prk, yaziBayt_('Content-Encoding: aes128gcm\0').concat([1])).slice(0, 16);
  const sayac = hmac_(prk, yaziBayt_('Content-Encoding: nonce\0').concat([1])).slice(0, 12);
  return imzali_(tuz.concat([0, 0, 16, 0, 65], benim, gcm_(anahtar, sayac, yaziBayt_(metin).concat([2]))));
}

let kutu = null;
/** AES'in değiştirme tablosu */
function kutu_() {
  if (kutu) return kutu;
  kutu = [];
  let p = 1, q = 1;
  do {
    p = (p ^ (p << 1) ^ (p & 128 ? 0x11b : 0)) & 255;
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255;
    if (q & 128) q ^= 9;
    const x = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4);
    kutu[p] = (x ^ 0x63) & 255;
  } while (p !== 1);
  kutu[0] = 0x63;
  return kutu;
}
function aesAnahtari_(k) {
  const s = kutu_();
  const w = k.slice();
  let c = 1;
  for (let i = 16; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) { t = [s[t[1]] ^ c, s[t[2]], s[t[3]], s[t[0]]]; c = (c << 1) ^ (c & 128 ? 0x11b : 0); }
    for (let j = 0; j < 4; j++) w.push(w[i - 16 + j] ^ t[j]);
  }
  return w;
}
function aesBlok_(w, blok) {
  const s = kutu_();
  const iki = function (x) { return ((x << 1) ^ (x & 128 ? 0x11b : 0)) & 255; };
  let d = blok.map(function (x, i) { return x ^ w[i]; });
  for (let tur = 1; tur <= 10; tur++) {
    const t = d.map(function (_, i) { return s[d[(i + 4 * (i % 4)) % 16]]; });
    d = t.map(function (x, i) {
      if (tur < 10) {
        const k = i - (i % 4), n = t[k + ((i + 1) % 4)];
        x = iki(x ^ n) ^ x ^ (t[k] ^ t[k + 1] ^ t[k + 2] ^ t[k + 3]);
      }
      return x ^ w[tur * 16 + i];
    });
  }
  return d;
}
/** AES-128-GCM, ek veri yok. @returns şifreli baytlar + 16 baytlık doğrulama */
function gcm_(anahtar, sayac, veri) {
  const w = aesAnahtari_(anahtar);
  const akis = function (n) { return aesBlok_(w, sayac.concat([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])); };
  const c = [];
  for (let i = 0; i < veri.length; i += 16) {
    const a = akis(i / 16 + 2);
    veri.slice(i, i + 16).forEach(function (x, j) { c.push(x ^ a[j]); });
  }
  const h = aesBlok_(w, new Array(16).fill(0));
  let y = new Array(16).fill(0);
  const kat = function (blok) {
    let v = h.slice();
    const x = y.map(function (a, i) { return a ^ (blok[i] || 0); });
    const z = new Array(16).fill(0);
    for (let i = 0; i < 128; i++) {
      if (x[i >> 3] & (128 >> (i & 7))) for (let j = 0; j < 16; j++) z[j] ^= v[j];
      const son = v[15] & 1;
      v = v.map(function (a, j) { return (a >> 1) | (j ? (v[j - 1] & 1) << 7 : 0); });
      if (son) v[0] ^= 0xe1;
    }
    y = z;
  };
  for (let i = 0; i < c.length; i += 16) kat(c.slice(i, i + 16));
  const bit = c.length * 8;
  kat([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, (bit >>> 24) & 255, (bit >>> 16) & 255, (bit >>> 8) & 255, bit & 255]);
  const e = akis(1);
  return c.concat(y.map(function (a, i) { return a ^ e[i]; }));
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
