/* Pencereler: proje bilgileri, hesap, kişiler, kapı ayarları */

import { avatar, azHareket, h, kisaGun, simge, tarihSaat } from './arac.js';
import { adlar, alanYaz, kayitKimligi, kisiListesi, sade, simdi, yeniProje } from './cekirdek.js';
import { benimAdim, bildir, cagir, cihaziBosalt, depo, ekip, ekipAl, guvenli, kapili, kisiAdi, oturum, oturumYaz, yazabilir, yonetici } from './baglam.js';
import { bildirimPenceresi, bildirimVar } from './bildirimler.js';
import { girisFormu } from './giris.js';
import { sorunRaporu } from './gunluk.js';
import { TEST } from './ortam.js';
import { SURUM } from './surum.js';
import { kuruluMu, telefondaAc, yukle } from './yukle.js';

const KAPANMA_MS = 180; // css/stil.css > dialog.yan.kapaniyor ile aynı
/** yan: ortada değil, sağdan kayan panel. Kayarak kapanması için d.close() yerine d.kapat() çağrılır */
export function pencere(icerik, { yan = false } = {}) {
  let yazildi = false;
  const d = h('dialog', {
    class: yan ? 'yan' : null,
    onclose: () => d.remove(),
    oncancel: (e) => { if (yan && e.target === d) { e.preventDefault(); d.kapat(); } },
    onclick: (e) => { if (e.target === d && !yazildi) d.kapat(); },
    oninput: () => { yazildi = true; }
  }, icerik);
  d.kapat = () => {
    if (!yan || azHareket()) { d.close(); return; }
    d.classList.add('kapaniyor');
    setTimeout(() => d.close(), KAPANMA_MS);
  };
  document.getElementById('pencereler').append(d);
  d.showModal();
  return d;
}
const dugme = (yazi, onclick, sinif = '') => h('button', { type: 'button', class: `btn ${sinif}`, onclick }, yazi);
const hataSatiri = () => h('p', { class: 'hata-metni', role: 'alert' });

/* ── Silme soruları ── */

/** @returns söz: onaylandı mı */
const sor = (kur) => new Promise((tamam) => {
  let evet = false;
  const d = pencere(kur({ evet: () => { evet = true; d.close(); }, vazgec: () => d.close() }));
  d.addEventListener('close', () => tamam(evet));
});
/** Kolay silinen şeyler için tek soru */
export const eminMisiniz = ({ baslik, metin, sil = 'Sil', im = 'sil' }) => sor(({ evet, vazgec }) => h('div', { class: 'pencere' }, h('h2', {}, baslik), metin && h('p', {}, metin),
  h('div', { class: 'pencere-alt' }, dugme('Vazgeç', vazgec), dugme([simge(im), sil], evet, 'ana'))));

/** Kazara silinmemesi gerekenler: cümle birebir yazılmadan Sil açılmaz. Yapıştırma kapalıdır */
export const cumleyleSil = ({ baslik, metin, cumle }) => sor(({ evet, vazgec }) => {
  const duz = (s) => s.replace(/\s+/g, ' ').trim(); // telefon klavyesi sona boşluk koyar
  const uyar = (e) => { e.preventDefault(); bildir('Cümleyi elle yazın.'); };
  const silBtn = h('button', { class: 'btn ana', disabled: true }, simge('sil'), 'Sil');
  const girdi = h('input', { class: 'girdi', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, autofocus: true, 'aria-label': 'Onay cümlesi', placeholder: 'Cümleyi buraya yazın',
    oninput: () => { silBtn.disabled = duz(girdi.value) !== duz(cumle); }, onpaste: uyar, ondrop: uyar });
  return h('form', { class: 'pencere', onsubmit: (e) => { e.preventDefault(); if (!silBtn.disabled) evet(); } }, h('h2', {}, baslik), h('p', {}, metin),
    h('div', { class: 'cumle' }, h('span', {}, 'Silmek için şu cümleyi aynen yazın:'), h('strong', {}, cumle)), girdi,
    h('div', { class: 'pencere-alt' }, dugme('Vazgeç', vazgec), silBtn));
});

/* ── Proje ── */

/** proje: düzenlenen kayıt, ortada açılır. Yoksa yeni proje panelidir, kaydedilince eklendi(yeni) çağrılır */
export function projePenceresi(proje, eklendi) {
  const alan = (ad, etiket, ek) => h('label', { class: 'alan' }, h('span', {}, etiket),
    h('input', { class: 'girdi', name: ad, value: (proje && proje[ad]) || '', required: true, maxLength: 80, autocomplete: 'off', ...ek }));
  const hata = hataSatiri();
  const bitti = h('input', { type: 'checkbox', checked: !!(proje && proje.bitti) });
  let onay = '';
  let d = null;
  const kaydetBtn = h('button', { class: proje ? 'btn ana' : 'btn kirmizi' }, proje ? 'Kaydet' : 'Projeyi ekle');
  let suruyor = false; // çift tıklama ya da panel kapanırken basılan Enter aynı projeyi iki kez eklemesin
  const gonder = guvenli(async (e) => {
    e.preventDefault();
    if (suruyor) return;
    suruyor = true;
    try { suruyor = await kaydet(e.target); } catch (x) { suruyor = false; throw x; }
  });
  /** @returns kaydedildi mi */
  const kaydet = async (form) => {
    const f = new FormData(form);
    const v = Object.fromEntries(['seriNo', 'firma', 'model'].map((a) => [a, String(f.get(a)).trim()]));
    if (!v.seriNo || !v.firma || !v.model) { hata.textContent = 'Üç alanı da doldurun.'; return false; }
    const ayni = (await depo.projeler()).find((p) => p.seriNo === v.seriNo && (!proje || p.id !== proje.id));
    if (ayni && onay !== v.seriNo) {
      onay = v.seriNo;
      hata.textContent = `Bu seri no zaten var: ${ayni.firma} ${ayni.model}. Yine de kaydetmek için bir daha basın.`;
      return false;
    }
    if (proje) await depo.projeDegistir(proje.id, (p) => alanYaz(p, { ...v, bitti: bitti.checked ? p.bitti || simdi() : null }));
    else {
      const yeni = yeniProje(v);
      await depo.projeEkle(yeni);
      eklendi(yeni);
    }
    d.kapat();
    return true;
  };
  const sil = guvenli(async () => {
    if (!await cumleyleSil({
      baslik: 'Proje silinsin mi?', metin: `${proje.seriNo} · ${proje.firma} · ${proje.model}. Bütün toplantıları ve fotoğraflarıyla silinir.`, cumle: `${proje.seriNo} projesini sil`
    })) return;
    const isaretle = (silindi) => depo.projeDegistir(proje.id, (p) => alanYaz(p, { silindi }));
    d.close();
    location.hash = '#/';
    await isaretle(true);
    bildir('Proje silindi', { dugme: 'Geri al', tikla: guvenli(() => isaretle(false)), sure: 10000 });
  });
  d = pencere(h('form', { class: 'pencere', onsubmit: gonder },
    proje ? h('h2', {}, 'Proje bilgileri') : h('div', { class: 'yan-bas' }, h('h2', {}, 'Yeni proje'), h('button', { type: 'button', class: 'simge-btn', title: 'Kapat', 'aria-label': 'Kapat', onclick: () => d.kapat() }, simge('kapat'))),
    alan('seriNo', 'Seri no', { autofocus: !proje }), alan('firma', 'Firma adı'), alan('model', 'Makine modeli'),
    proje && h('label', { class: 'onay' }, bitti, 'Proje tamamlandı'), hata,
    h('div', { class: 'pencere-alt' },
      proje && (yonetici() || !oturum.ben) && dugme('Projeyi sil', sil, 'sade tehlike solda'), // kapı da yalnız yöneticiden alır
      dugme('Vazgeç', () => d.kapat()), kaydetBtn)), { yan: !proje });
}

/* ── Hesap ── */

export function girisPenceresi() {
  const d = pencere(girisFormu({
    ileti: 'Bu cihazın oturumu kapanmış. Giriş yapınca bekleyen kayıtlar gönderilir.',
    tamam: () => location.reload(), // giren başkası olabilir: ekran onun yetkisine göre açılsın
    vazgec: () => d.close()
  }));
}

const YETKI = { okur: 'Yalnız görür', yazar: 'Yazar', yonetici: 'Yönetici' };

/** Geliştirme için: sürüm, test modu, sorun bildirme */
const gelistirme = () => h('div', { class: 'gelistirme' }, h('span', {}, `Sürüm ${SURUM}`),
  dugme('Sorun bildir', guvenli(async () => {
    await navigator.clipboard.writeText(sorunRaporu({ durum: depo.durum(), yetki: (oturum.ben || {}).y }));
    bildir('Rapor kopyalandı. Yapıştırıp “Ne oldu” satırını doldurun.', { sure: 8000 });
  }), 'sade'),
  !TEST && h('a', { class: 'btn sade', href: '?test' }, 'Test modu'));

export function hesapPenceresi() {
  const s = depo.durum();
  if (!kapili) {
    const d = pencere(h('div', { class: 'pencere' }, h('h2', {}, 'Kayıtlar bu cihazda'),
      h('p', {}, 'Ortak kayıt henüz kurulmadı: projeler ve fotoğraflar yalnız bu tarayıcıda duruyor. Kurulup giriş yapılınca hepsi kendiliğinden gönderilir.'), gelistirme(),
      h('div', { class: 'pencere-alt' }, dugme('Kapat', () => d.close()))));
    return;
  }
  if (s.durum === 'giris') { girisPenceresi(); return; }
  const cik = guvenli(async () => {
    const uyari = s.bekleyen ? `${s.bekleyen} kayıt henüz gönderilmedi ve KAYBOLACAK. ` : '';
    if (confirm(`${uyari}Çıkış yapılsın mı? Bu cihazdaki kopya silinir, gönderilmiş kayıtlar durur.`)) await cihaziBosalt();
  });
  const { ben } = oturum;
  const d = pencere(h('div', { class: 'pencere' },
    h('div', { class: 'ben' }, avatar(benimAdim()), h('div', {}, h('h2', {}, benimAdim()), h('p', {}, `${ben.e} · ${YETKI[ben.y]}`))),
    h('p', {}, s.son ? `Son eşitleme: ${tarihSaat(s.son)}.` : 'Henüz eşitlenmedi.', s.bekleyen ? ` Gönderilmeyi bekleyen: ${s.bekleyen}.` : ''),
    s.mesaj && h('p', { class: 'hata-metni' }, s.mesaj),
    h('div', { class: 'ayar-dugme' },
      yazabilir() && dugme([simge('kisiler'), 'Toplantı ekibi'], () => { d.close(); ekipPenceresi(); }),
      yonetici() && dugme([simge('kisi'), 'Kişiler'], () => { d.close(); kisilerPenceresi(); }),
      bildirimVar() && dugme([simge('zil'), 'Bildirimler'], () => { d.close(); bildirimPenceresi(); }),
      !kuruluMu() && dugme([simge('indir'), 'Uygulamayı yükle'], () => { d.close(); yukle(); }),
      dugme([simge('yardim'), 'Yardım'], () => { d.close(); location.hash = '#/yardim'; }),
      dugme([simge('telefon'), 'Telefonda aç'], () => { d.close(); telefondaAc(); }),
      yonetici() && dugme([simge('karar'), 'Kapı ayarları'], () => { d.close(); kapiPenceresi(); })),
    gelistirme(),
    h('div', { class: 'pencere-alt' },
      dugme('Çıkış yap', cik, 'sade tehlike solda'),
      dugme('Kapat', () => d.close()),
      dugme('Şimdi eşitle', guvenli(async () => { d.close(); await depo.hatalariSifirla(); await depo.esitle(); }), 'ana'))));
}

/* ── Toplantı ekibi: katılan ve sorumlu seçilirken görünenler. Giriş izniyle ilgisi yoktur ── */

export function ekipPenceresi() {
  const liste = h('div', { class: 'kisiler' });
  const yeni = h('textarea', { class: 'girdi', rows: 2, autocomplete: 'off', placeholder: 'Ad Soyad\nbirkaç kişi için alt alta ya da virgülle' });
  const degistir = async (fn) => { await depo.ekipDegistir(fn); await ekipAl(); ciz(); };
  const uye = (id, alanlar) => degistir((e) => alanYaz(e.uyeler.find((u) => u.id === id), alanlar));
  /** Yönetici, kişinin Gmail adresini adının altına yazar: hem giriş izni verilir hem işleri o hesaba bağlanır */
  const adresYaz = async (u, girdi) => {
    const adres = girdi.value.trim().toLowerCase();
    if (adres === (hesabi(u) || '')) return;
    if (!adres) {
      await uye(u.id, { hesap: null });
      bildir('Giriş izni durur. Kaldırmak için Kişiler penceresinden çıkarın.', { sure: 8000 });
      return;
    }
    if (!(oturum.kisiler || []).some((k) => !k.p && k.e === adres)) {
      if (!await eminMisiniz({ baslik: 'Giriş izni verilsin mi?', metin: `${u.ad}, ${adres} adresiyle girip toplantı yazabilecek, tasarımları onaylayabilecek ve kendi işlerinin bildirimini alacak.`, sil: 'İzin ver', im: 'tik' })) { ciz(); return; }
      const { kisiler } = await cagir('kisiYaz', { eposta: adres, ad: u.ad, yetki: 'yazar' });
      oturumYaz({ kisiler: kisiler.map(({ e, a, p }) => ({ e, a, p })) });
      bildir(`${u.ad} artık ${adres} ile girebilir.`);
    }
    await degistir((e) => e.uyeler.forEach((x) => {
      if (x.id === u.id) alanYaz(x, { hesap: adres });
      else if (x.hesap === adres) alanYaz(x, { hesap: null }); // bir adres bir kişinindir
    }));
  };
  const hesabi = (u) => u.hesap || ((oturum.kisiler || []).find((k) => !k.p && sade(k.a) === sade(u.ad)) || {}).e;
  const adresGirdisi = (u) => h('input', { class: 'girdi adres', type: 'email', value: hesabi(u) || '', maxLength: 120, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: 'Gmail adresi ekle', 'aria-label': `Gmail: ${u.ad}`,
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } },
    onchange: guvenli(async (e) => {
      const g = e.target;
      if (g.readOnly) return; // soru açılınca kutu odağını yitirir, aynı soru ikinci kez gelmesin
      g.readOnly = true;
      try { await adresYaz(u, g); } finally { g.readOnly = false; }
    }) });
  function ciz() {
    const odak = liste.contains(document.activeElement) && document.activeElement.getAttribute('aria-label'); // Tab ile geçilen kutu yeniden çizilince kaybolmasın
    liste.replaceChildren(...(ekip.length ? ekip.map((u) => h('div', { class: 'kisi' }, avatar(u.ad), h('div', {},
      h('input', { class: 'girdi', value: u.ad, maxLength: 60, 'aria-label': `Ad: ${u.ad}`, onchange: guvenli(async (e) => {
        const ad = e.target.value.replace(/,/g, ' ').trim();
        if (ad) await uye(u.id, { ad }); else ciz();
      }) }), yonetici() && adresGirdisi(u)),
      h('button', { type: 'button', class: 'simge-btn', title: 'Çıkar', 'aria-label': `Çıkar: ${u.ad}`, onclick: guvenli(async () => {
        await uye(u.id, { silindi: true });
        bildir(`${u.ad} çıkarıldı`, { dugme: 'Geri al', tikla: guvenli(() => uye(u.id, { silindi: false })), sure: 8000 });
      }) }, simge('sil')))) : [h('p', {}, 'Henüz kimse yok.')]));
    const yeniOdak = odak && [...liste.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label') === odak);
    if (yeniOdak) yeniOdak.focus();
  }
  const d = pencere(h('form', { class: 'pencere', onsubmit: guvenli(async (e) => {
    e.preventDefault();
    const eklenen = adlar(yeni.value.replace(/\n/g, ',')).filter((ad) => !ekip.some((u) => sade(u.ad) === sade(ad)));
    if (eklenen.length) {
      await degistir((k) => eklenen.forEach((ad, i) => {
        const an = new Date(Date.parse(simdi()) + i).toISOString(); // yazılış sırası korunur
        k.uyeler.push({ id: kayitKimligi(an), ad: ad.slice(0, 60), olusturma: an });
      }));
    }
    yeni.value = '';
  }) }, h('h2', {}, 'Toplantı ekibi'),
  h('p', {}, 'Katılanlar ve sorumlu seçilirken bu kişiler görünür. Adı düzeltmek için üstüne yazın. Çıkarılan kişinin eski kayıtları durur.', yonetici() && ' Adın altına Gmail adresini yazınca o kişi girebilir ve kendi işlerinin bildirimini alır.'), liste, yeni,
  h('div', { class: 'pencere-alt' }, dugme('Kapat', () => d.close()), h('button', { class: 'btn ana' }, 'Ekle'))));
  ciz();
}

/* ── Kişiler (yönetici) ── */

export function kisilerPenceresi() {
  const liste = h('div', { class: 'kisiler' }, h('p', {}, 'Kişiler alınıyor…'));
  const hata = hataSatiri();
  let duzenlenen = null;
  const ad = h('input', { class: 'girdi', maxLength: 60, autocomplete: 'off' });
  const adAlani = h('label', { class: 'alan' }, h('span', {}, 'Ad'), ad);
  const adresler = h('textarea', { class: 'girdi', rows: 3, autocomplete: 'off', spellcheck: false, placeholder: 'Ad Soyad adres@gmail.com\nadres2@gmail.com' });
  const adresAlani = h('label', { class: 'alan' }, h('span', {}, 'Gmail adresleri: her satıra bir kişi, adını da yazabilirsiniz'), adresler);
  const yetki = h('select', { class: 'girdi' }, Object.entries(YETKI).map(([v, y]) => h('option', { value: v }, y)));
  const baslik = h('h3');
  const kaydetBtn = h('button', { class: 'btn ana' });
  yetki.value = 'yazar';

  const doldur = (k) => {
    duzenlenen = k;
    adAlani.hidden = !k;
    adresAlani.hidden = !!k;
    ad.value = k ? k.a : '';
    yetki.value = k ? k.y : 'yazar';
    yetki.disabled = !!(k && k.sahip);
    baslik.textContent = k ? `Düzenle: ${k.e}` : 'Kişi ekle';
    kaydetBtn.textContent = k ? 'Kaydet' : 'Ekle';
    hata.textContent = '';
    if (k) ad.focus();
  };
  let kayitli = [];
  const ciz = ({ kisiler }) => {
    kayitli = kisiler.filter((k) => !k.p).map((k) => k.e);
    oturumYaz({ kisiler: kisiler.map(({ e, a, p }) => ({ e, a, p })) });
    oturumYaz({ ben: { ...oturum.ben, a: kisiAdi(oturum.ben.e) } });
    liste.replaceChildren(...kisiler.filter((k) => !k.p).map((k) => h('div', { class: 'kisi' }, avatar(k.a),
      h('div', {}, h('strong', {}, k.a), h('span', {}, `${k.e} · ${YETKI[k.y]}${k.sahip ? ' (kuran)' : ''}`)),
      h('button', { type: 'button', class: 'simge-btn', title: 'Düzenle', 'aria-label': `Düzenle: ${k.a}`, onclick: () => doldur(k) }, simge('kalem')),
      !k.sahip && h('button', { type: 'button', class: 'simge-btn', title: 'Çıkar', 'aria-label': `Çıkar: ${k.a}`, onclick: () => cikar(k) }, simge('sil')))));
  };
  const iste = async (islem, alanlar) => {
    hata.textContent = '';
    kaydetBtn.disabled = true;
    try { ciz(await cagir(islem, alanlar)); return true; } catch (e) { hata.textContent = e.message; return false; } finally { kaydetBtn.disabled = false; }
  };
  const cikar = async (k) => {
    if (confirm(`${k.a} (${k.e}) çıkarılsın mı? Artık giremez. Cihazındaki kayıtlar, gönderilmemiş olanlarla birlikte ilk açılışta silinir; gönderdikleri durur.`)) await iste('kisiSil', { eposta: k.e });
  };
  const form = h('form', { class: 'kisi-form', onsubmit: async (e) => {
    e.preventDefault();
    if (kaydetBtn.disabled) return;
    if (duzenlenen) {
      if (await iste('kisiYaz', { eposta: duzenlenen.e, ad: ad.value, yetki: yetki.value })) doldur(null);
      return;
    }
    const secilen = yetki.value;
    const kalan = kisiListesi(adresler.value);
    if (!kalan.length) { hata.textContent = 'En az bir Gmail adresi yazın.'; return; }
    let eklenen = 0;
    // Sırayla eklenir; bir adres sorunluysa o ve sonrakiler kutuda kalır, düzeltilip yeniden denenir
    while (kalan.length) {
      const [k] = kalan;
      if (!k.eposta) { hata.textContent = `“${k.ad}” bir adres değil.`; break; }
      if (!kayitli.includes(k.eposta)) { // listede olanın adı ve yetkisi ezilmesin
        if (!await iste('kisiYaz', { eposta: k.eposta, ad: k.ad, yetki: secilen })) { hata.textContent = `${k.eposta}: ${hata.textContent}`; break; }
        eklenen += 1;
      }
      kalan.shift();
    }
    adresler.value = kalan.map((k) => `${k.ad} ${k.eposta}`.trim()).join('\n');
    if (eklenen) bildir(eklenen === 1 ? 'Kişi eklendi, artık girebilir.' : `${eklenen} kişi eklendi, artık girebilirler.`);
  } }, baslik, adAlani, adresAlani,
  h('label', { class: 'alan' }, h('span', {}, 'Yetki'), yetki),
  hata, h('div', { class: 'pencere-alt' }, dugme('Kapat', () => d.close()), kaydetBtn));
  form.noValidate = true;
  doldur(null);
  const d = pencere(h('div', { class: 'pencere' }, h('h2', {}, 'Kişiler'),
    h('p', {}, 'Yalnız buradaki adresler girebilir. “Yazar” toplantı yazar, fotoğraf ekler, tasarımı onaya gönderir ve onaylar. Proje silmek ve kişi eklemek yalnız yöneticinin işidir. Eklediğiniz kişi uygulamayı açıp Gmail adresini yazar, gelen kodla girer.'), liste, form));
  iste('kisiler');
}

/* ── Kapı ayarları (yönetici) ── */

export const KURULUM = 'https://github.com/TheVanerr/DolfinProje/blob/main/kapi/KURULUM.md';
export const anahtarBitisi = () => String(oturum.githubBitis || '').slice(0, 10);

export function kapiPenceresi() {
  const durumYazi = h('p', {}, 'Denetleniyor…');
  const driveYazi = h('p', {});
  const hata = hataSatiri();
  const girdi = h('input', { class: 'girdi', type: 'password', autocomplete: 'off', placeholder: 'github_pat_…', 'aria-label': 'GitHub anahtarı' });
  const kaydetBtn = h('button', { class: 'btn ana' }, 'Anahtarı kaydet');
  const sayfa = 'https://github.com/settings/personal-access-tokens/new?name=DolfinProje&target_name=TheVanerr&expires_in=365&contents=write';
  const gb = (bayt) => `${(Math.max(0, bayt) / 2 ** 30).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} GB`;
  const ciz = (y) => {
    oturumYaz({ githubBitis: y.githubBitis, drive: y.drive || '' });
    const bitis = anahtarBitisi();
    durumYazi.textContent = y.github ? `GitHub anahtarı kayıtlı${bitis ? `, ${kisaGun(bitis)} tarihine kadar geçerli` : ''}.` : 'GitHub anahtarı girilmedi: kayıtlar depoya gönderilemiyor.';
    driveYazi.replaceChildren(...(y.drive ? [y.drive, ' ', h('a', { href: `${KURULUM}#sorun-çıkarsa`, target: '_blank', rel: 'noopener' }, 'Kurulum notu')]
      : [y.driveToplam ? `Google Drive: ${gb(y.driveToplam - y.driveDolu)} boş yer var (toplam ${gb(y.driveToplam)}).` : '']));
    driveYazi.className = y.drive ? 'hata-metni' : '';
  };
  const yenile = async () => ciz(await cagir('kapiDurumu'));
  const d = pencere(h('form', { class: 'pencere', onsubmit: async (e) => {
    e.preventDefault();
    kaydetBtn.disabled = true;
    hata.textContent = '';
    try {
      await cagir('anahtarYaz', { anahtar: girdi.value.trim() });
      girdi.value = '';
      bildir('GitHub anahtarı kaydedildi');
      await yenile();
      depo.esitle();
    } catch (x) { hata.textContent = x.message; } finally { kaydetBtn.disabled = false; }
  } }, h('h2', {}, 'Kapı ayarları'), durumYazi, driveYazi,
  h('p', {}, 'Yeni anahtar için:'),
  h('ol', {},
    h('li', {}, h('a', { href: sayfa, target: '_blank', rel: 'noopener' }, 'GitHub anahtar sayfasını açın'), ': ad, süre ve izin dolu gelir.'),
    h('li', {}, h('code', {}, 'Repository access'), ': ', h('code', {}, 'Only select repositories'), ' → ', h('code', {}, 'DolfinProje-veri'), '.'),
    h('li', {}, h('code', {}, 'Permissions'), ' altında ', h('code', {}, 'Contents: Read and write'), ' yazmalı. ', h('code', {}, 'Generate token'), ' ile bitirin.'),
    h('li', {}, 'Çıkan anahtarı buraya yapıştırın. Yalnız kapıda saklanır, hiçbir cihaza inmez.')),
  girdi, hata,
  h('div', { class: 'pencere-alt' }, dugme('Kapat', () => d.close()), kaydetBtn)));
  yenile().catch((e) => { durumYazi.textContent = e.message; });
}

/** Yöneticinin bilmesi gereken sorun; yoksa null */
export function kapiUyarisi(s) {
  const ac = { dugme: 'Kapı ayarları', tikla: kapiPenceresi };
  if (['GITHUB', 'IZIN', 'DRIVE'].includes(s.kod)) {
    return yonetici() ? { yazi: s.mesaj, ...ac } : { yazi: `${s.kod === 'DRIVE' ? 'Fotoğraflar' : 'Kayıtlar'} gönderilemiyor, yöneticiye haber verin. O zamana kadar bu cihazda bekler.` };
  }
  if (!yonetici()) return null;
  if (oturum.drive) return { yazi: oturum.drive, ...ac };
  const bitis = anahtarBitisi();
  if (bitis && Date.parse(bitis) - Date.now() < 21 * 864e5) return { yazi: `GitHub anahtarının süresi ${kisaGun(bitis)} günü doluyor, yenileyin.`, ...ac };
  return null;
}
export const yeniProjeDugmesi = (eklendi) => yazabilir() && dugme([simge('arti'), 'Yeni proje'], () => projePenceresi(null, eklendi), 'kirmizi');
