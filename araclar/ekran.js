/* Ekran denetimi:  node araclar/ekran.js            (yalnız biri: node araclar/ekran.js telefon)
   Test modunu örnek veriyle bilgisayar ve telefon genişliğinde gezer, temel işleri yapar. Bakılan: sayfa yana taşıyor mu,
   tarayıcıda hata çıktı mı, yazılan kayıt yerine ulaştı mı. Görüntüler ekran/ klasörüne yazılır (git'e girmez).
   Yeni ekran ya da pencere eklenince aşağıya bir satır eklenir. */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { KOK, sunucu } from './sunucu.js';
import { bekle, tarayici } from './tarayici.js';

const CIKTI = path.join(KOK, 'ekran');
rmSync(CIKTI, { recursive: true, force: true });
mkdirSync(CIKTI);
const s = await sunucu({ kapi: () => ({ doPost: () => '{}' }) }); // test modu bu kapıyı kullanmaz, yalnız giriş ekranı açılsın diye var
const sorunlar = [];

// Görünmez tarayıcıda konuşma tanıma yoktur: söylenen, window.soyle(…) ile verilir (tek sonuç, sonra oturum biter)
const KONUSMA = `window.SpeechRecognition = window.webkitSpeechRecognition = class {
  start() { window.dinleyen = this; }
  stop() { setTimeout(() => this.onend && this.onend(), 10); }
  abort() { this.stop(); }
};
window.soyle = (transcript) => { const o = window.dinleyen; const s = [{ transcript, confidence: 0.9 }]; s.isFinal = true; o.onresult({ results: [s], resultIndex: 0 }); o.stop(); };`;

// En dar telefon, geniş harfli yazı tipi: her cihazın yazı tipi başka, burada sığan yazı orada taşabilir
const GENIS_YAZI = "{ const s = new CSSStyleSheet(); s.replaceSync('html { font-family: Verdana, \"DejaVu Sans\", sans-serif !important; }'); document.adoptedStyleSheets = [s]; }";

const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 180]/Contents 4 0 R/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj
4 0 obj<</Length 62>>stream
2 w 10 10 280 160 re S BT /F 22 Tf 60 82 Td (Panel etiketi) Tj ET
endstream endobj
trailer<</Root 1 0 R>>
%%EOF`;

async function gez(ad, { once = '', ...boyut }) {
  const t = await tarayici({ ...boyut, once: KONUSMA + once });
  let sira = 0;
  let yer = 'açılış';
  const bak = async (ne) => {
    yer = ne;
    sira += 1;
    const tasma = await t.js('return document.documentElement.scrollWidth - document.documentElement.clientWidth'); // innerWidth telefonda taşan içerikle birlikte büyür
    if (tasma > 0) sorunlar.push(`${ad} › ${ne}: sayfa ${tasma} px yana taşıyor`);
    const bozuk = await t.js('return [...document.images].filter((i) => i.complete && !i.naturalWidth && i.getClientRects().length).map((i) => i.src)');
    if (bozuk.length) sorunlar.push(`${ad} › ${ne}: resim açılmıyor: ${bozuk.join(', ')}`);
    for (const h of t.hatalar.splice(0)) sorunlar.push(`${ad} › ${ne}: ${h}`);
    writeFileSync(path.join(CIKTI, `${ad}-${String(sira).padStart(2, '0')}-${ne}.png`), await t.resim(!await t.js("return document.documentElement.classList.contains('kilit')"))); // proje penceresi ekran kadardır, arkası uzamasın
  };
  const ac = async (adres, kosul, ne) => { yer = ne; await t.js(`location.hash = ${JSON.stringify(adres)}`); await t.olana(kosul, ne); await bak(ne); };
  const pencere = async (ne, kosul = "document.querySelector('dialog[open]')") => { await t.olana(kosul, ne); await bak(ne); await t.js("document.querySelectorAll('dialog').forEach((d) => d.close())"); };
  const kayit = async (tur, metin) => {
    await t.tikla(`.yaz [data-tur=${tur}]`);
    await t.js("document.querySelector('.yaz textarea').focus()");
    await t.yaz(metin);
    await t.tikla('.yaz .btn.ana');
    await t.olana(`[...document.querySelectorAll('.toplanti .karar-metin')].some((e) => e.textContent === ${JSON.stringify(metin)})`, `kayıt görünmedi: ${metin}`);
  };
  // Önceki iletinin düğmesine basılmasın diye beklenen ileti aranır
  const geriAl = async (ileti) => { await t.olana(`document.querySelector('#bildirim:not([hidden]) span')?.textContent === '${ileti}'`, ileti); await t.tikla('#bildirim .btn'); };
  const kim = async (adres) => {
    await t.js(`window.eski = 1; const s = document.querySelector('.test-cubuk select'); s.value = ${JSON.stringify(adres)}; s.dispatchEvent(new Event('change'))`);
    await t.olana("!window.eski && document.querySelector('.test-cubuk')", `${adres} olarak açılmadı`);
  };
  const ESITLENDI = "document.querySelector('#durum').classList.contains('tamam')";
  try {
    await t.git(`${s.adres}?test`);
    await t.olana("document.querySelectorAll('a.kart').length >= 11", 'projeler');
    await bak('projeler');
    // Arama toplantıda geçen kelimeyi de bulur, kart o kayda gider
    const ara = (yazi) => t.js(`const g = document.querySelector('.arama input'); g.value = ${JSON.stringify(yazi)}; g.dispatchEvent(new Event('input'))`);
    await ara('nozul siparişi');
    await t.olana("document.querySelectorAll('a.kart').length === 1 && document.querySelector('.kart-bulunan')?.textContent === 'Nozul siparişi verilecek' && document.querySelector('a.kart').hash.startsWith('#/p/ornek-rulman/k/')", 'arama');
    await bak('arama');
    await ara('olmayan kelime');
    await t.olana("document.querySelector('.liste-bos:not([hidden]) strong')?.textContent === 'Sonuç yok'", 'sonuçsuz arama');
    await ara('');
    await t.js("document.querySelectorAll('.secim.kayan button')[1].click()");
    await t.olana("document.querySelectorAll('a.kart').length === 2 && document.querySelectorAll('.kart-bitti').length === 2", 'tamamlananlar');
    await bak('tamamlanan');
    await t.js("document.querySelectorAll('.secim.kayan button')[0].click()");
    await t.olana("document.querySelectorAll('a.kart').length >= 11", 'devam edenler');
    // Pencere Esc ile kapanır, klavye odağı açılan karta döner
    await t.tikla('a.kart[href$=ornek-rulman]');
    await t.olana("document.querySelector('.proje h1')?.textContent === '2600102'", 'proje penceresi');
    await t.esc();
    await t.olana("location.hash === '#/' && !document.querySelector('.proje') && document.activeElement?.matches('a.kart[href$=ornek-rulman]')", 'pencere Esc ile kapanmadı ya da odak karta dönmedi');
    await ac('#/acik', "document.querySelectorAll('.is-kart').length", 'yapilacaklar');
    // Geri sayım: terminli her açık işte var, süre dolunca kendiliğinden “gecikti” olur
    const sayac = await t.js("const l = [...document.querySelectorAll('.sayac')]; const e = l.find((x) => !x.classList.contains('gecti')); const once = e.textContent; e.dataset.termin = '2026-01-01'; (await import('./js/karar.js')).sayaclariTazele(); const sonuc = [l.every((x) => /^(\\d+ gün \\d+ saat |\\d+ saat )?\\d+ dakika (kaldı|gecikti)$/.test(x.textContent)), l.length === document.querySelectorAll('.is-kart .yaprak').length, once.endsWith('kaldı') && e.matches('.gecti') && e.textContent.endsWith('gecikti')]; return sonuc.join()");
    if (sayac !== 'true,true,true') sorunlar.push(`${ad} › geri sayım: ${sayac}`);
    await ac('#/p/ornek-otomotiv', "document.querySelector('.p-yaz') && document.querySelector('.foto')", 'proje');
    await t.tikla('.p-yaz');
    await t.olana("document.querySelector('.yaz:not([hidden])')", 'yazma kutusu');
    await bak('yazma-kutusu');
    await t.tikla('.yuzler .yuz[aria-label="Murat Demir"]');
    await t.olana("document.querySelector('.yuzler .yuz[aria-label=\"Murat Demir\"]').getAttribute('aria-pressed') === 'true' && document.querySelector('.katilan-ozet').textContent === '3 kişi'", 'katılan seçilmedi');
    // Tarih, ardından saat
    await t.tikla('.zaman .tarih');
    await t.olana("document.querySelector('.takvim .gunler [aria-pressed=true]')", 'takvim');
    await bak('takvim');
    await t.tikla('.takvim .gunler [aria-current=date]');
    await t.js("[...document.querySelectorAll('.takvim .saatler button')].find((b) => b.textContent === '14').click()");
    await t.js("[...document.querySelectorAll('.takvim [aria-label=Dakika] button')].find((b) => b.textContent === '45').click()");
    await bak('saat');
    await t.tikla('.takvim .btn.ana');
    await t.olana("document.querySelector('.zaman .tarih:last-child').textContent === '14:45' && document.querySelector('.gun[aria-pressed=true]').textContent.includes('14:45')", 'saat kaydedilmedi');
    await t.tikla('.kalan summary');
    await kayit('not', 'Denetim notu');
    await t.tikla('.yaz [data-tur=is]');
    await t.tikla('.ek-alanlar .cip[aria-label="Ayşe Kaya"]');
    await t.tikla('.ek-alanlar .cipler > .cip:not([aria-label]):not(.ek)');
    await kayit('is', 'Denetim işi');
    await t.olana("[...document.querySelectorAll('.toplanti .karar')].some((e) => e.innerText.includes('Denetim işi') && e.innerText.includes('Ayşe Kaya') && e.querySelector('[title=Termin]'))", 'sorumlu ya da termin yazılmadı');
    // Sesle: söylenen kutuya yazılır, "kaydet" deyince kayıt olur
    await t.tikla('.yaz .mikrofon');
    await t.js("soyle('sesle yazılan iş virgül deneme')");
    await t.olana("document.querySelector('.yaz textarea').value === 'Sesle yazılan iş, deneme'", 'söylenen yazılmadı');
    await bak('sesle-yazma');
    await bekle(400);
    await t.js("soyle('kaydet')");
    await t.olana("[...document.querySelectorAll('.toplanti .karar-metin')].some((e) => e.textContent === 'Sesle yazılan iş, deneme') && !document.querySelector('.yaz textarea').value", 'sesle kaydedilmedi');
    await t.tikla('.yaz .mikrofon');
    await t.olana(ESITLENDI, 'eşitlenmedi');
    await bak('proje-yazildi');
    await t.tikla('.toplanti .karar .simge-btn');
    await bak('kayit-duzenle');
    await t.js("[...document.querySelectorAll('.yazilan .btn')].find((b) => b.textContent === 'Vazgeç').click()");
    await ac('#/p/ornek-otomotiv/f/f-genel', "!document.querySelector('#bakici').hidden && document.querySelector('.sahne-not').hidden", 'fotograf');
    // Tam ekrandaki fotoğraf sorularak silinir, geri alınır
    await t.tikla('#bakici [aria-label="Fotoğrafı sil"]');
    await t.olana("document.querySelector('dialog[open] .btn.ana')", 'fotoğraf silme sorusu');
    await bak('fotograf-sil');
    await t.tikla('dialog[open] .btn.ana');
    await t.olana("document.querySelector('#bakici').hidden && location.hash === '#/p/ornek-otomotiv' && !document.querySelector('[href$=f-genel]')", 'fotoğraf silinmedi');
    await geriAl('Fotoğraf silindi');
    await t.olana("document.querySelector('.fotolar [href$=f-genel]')", 'silinen fotoğraf geri gelmedi');
    // Tutanaktaki fotoğraf
    await t.tikla('.gun:nth-child(2)');
    await t.olana("document.querySelector('.gun:nth-child(2)[aria-pressed=true]') && document.querySelector('.bolum-foto .foto-ad')", 'önceki toplantı');
    await bak('onceki-toplanti');
    await t.tikla('[data-ad=kararlar]');
    await t.olana("document.querySelectorAll('.butun .karar-satiri').length === 2", 'bütün kararlar');
    await bak('butun-kararlar');
    await t.tikla('[data-ad=fotograflar]');
    await t.olana("document.querySelectorAll('.p-panel:not([hidden]) .foto').length === 3", 'projenin fotoğrafları');
    await bak('fotograflar');
    await t.tikla('[data-ad=toplanti]');
    await ac(await t.js("return document.querySelector('.gun-dugme a.btn').hash"), "document.querySelector('.tutanak .t-foto img')", 'tutanak');
    const fotoSay = "document.querySelectorAll('.tutanak .t-foto').length";
    const once = await t.js(`return ${fotoSay}`);
    await t.tikla('.tutanak .foto-sil');
    await t.tikla('dialog[open] .btn.ana');
    await t.olana(`${fotoSay} === ${once - 1}`, 'tutanaktaki fotoğraf silinmedi');
    // Toplantı yalnız cümle birebir yazılınca silinir
    await ac('#/p/ornek-rulman', "document.querySelector('.toplanti-alt .btn')", 'rulman');
    await t.tikla('.toplanti-alt .btn');
    await t.olana("document.querySelector('.cumle strong')", 'silme cümlesi');
    const cumle = await t.js("return document.querySelector('.cumle strong').textContent");
    const cumleYaz = async (s) => { await t.js("const g = [...document.querySelectorAll('dialog')].pop().querySelector('.girdi'); g.focus(); g.select();"); await t.yaz(s); return t.js("return [...document.querySelectorAll('dialog')].pop().querySelector('.btn.ana').disabled"); };
    if (!await cumleYaz(cumle.slice(0, -1)) || !await cumleYaz(cumle.toLocaleUpperCase('tr'))) sorunlar.push(`${ad} › Sil düğmesi eksik cümleyle açıldı`);
    if (await cumleYaz(cumle)) sorunlar.push(`${ad} › Sil düğmesi doğru cümleyle açılmadı`);
    await bak('toplanti-sil');
    await t.tikla('dialog[open] .btn.ana');
    await t.olana("document.querySelector('.toplanti .bos') && !document.querySelector('.foto')", 'toplantı silinmedi');
    await geriAl('Toplantı silindi');
    await t.olana("document.querySelectorAll('.toplanti .karar').length === 2 && document.querySelector('.gun-bas .saat')?.textContent === '14:30' && document.querySelector('.foto')", 'silinen toplantı geri gelmedi');
    await ac('#/yardim', "document.querySelectorAll('.y-bolum').length >= 10 && document.querySelector('.y-ornek .kart-sayi b')?.textContent === '2 toplantı'", 'yardim');
    await t.js("document.querySelector('.y-yaz textarea').value = 'Yardımda deneme'");
    await t.tikla('.y-yaz .btn.ana');
    await t.olana("document.querySelector('.y-satirlar .karar-metin').textContent === 'Yardımda deneme'", 'yardımdaki örnek çalışmadı');
    await ac('#/p/ornek-uzun', "document.querySelector('h1').textContent.startsWith('2600103')", 'uzun-yazilar');
    const gun = await t.js("return document.querySelector('.gun-dugme a.btn').hash");
    await ac(gun, "document.querySelector('.tutanak section')", 'uzun-tutanak');
    writeFileSync(path.join(CIKTI, `${ad}-tutanak.pdf`), await t.pdf());
    await ac('#/p/ornek-bos', "document.querySelector('.toplanti .bos')", 'bos-proje');
    // Proje de cümleyle silinir
    await t.tikla('.p-bas .duzenle');
    await t.tikla('dialog[open] .btn.tehlike');
    await t.olana("document.querySelector('.cumle strong')?.textContent === '2600104 projesini sil'", 'proje silme cümlesi');
    if (await cumleYaz('2600104 projesini sil')) sorunlar.push(`${ad} › Proje silme düğmesi açılmadı`);
    await t.js("[...document.querySelectorAll('dialog')].pop().querySelector('.btn.ana').click()");
    await t.olana("location.hash === '#/' && document.querySelector('a.kart') && !document.querySelector('.kart[href$=ornek-bos]')", 'proje silinmedi');
    await geriAl('Proje silindi');
    await t.olana("document.querySelector('.kart[href$=ornek-bos]')", 'silinen proje geri gelmedi');
    // Onaylar: listeden bakılır, projenin penceresinde onaylanır, düzeltme istenir, yeni tasarım gönderilir
    await ac('#/onay', "document.querySelectorAll('.o-kart').length >= 11 && document.querySelector('.o-kart').querySelectorAll('.levha').length === 3", 'onaylar');
    const suz = (i) => t.js(`document.querySelectorAll('.uclu button')[${i}].click()`);
    await suz(2);
    await t.olana("document.querySelectorAll('.levha').length && [...document.querySelectorAll('.levha')].every((e) => e.matches('.hazir'))", 'üretime hazır süzgeci');
    await bak('uretime-hazir');
    await suz(1);
    await t.olana("document.querySelectorAll('.levha.benden').length && [...document.querySelectorAll('.o-kart')].every((e) => e.querySelector('.levha.benden'))", 'sizden beklenen süzgeci');
    await suz(0);
    const karar = (yazi) => `document.querySelector('.o-karar strong')?.textContent === '${yazi}'`;
    await ac('#/p/ornek-otomotiv/o/tasima', `${karar('Üretime hazır')} && document.querySelector('.o-olcu')`, 'onay-tasima');
    await ac('#/p/ornek-otomotiv/o/kimlik', `${karar('Onayınız bekleniyor')} && document.querySelector('.o-buyuk img')?.naturalWidth`, 'onay-kimlik');
    const sigmayan = await t.js("const k = document.querySelector('.sekmeler'); return k.lastElementChild.getBoundingClientRect().right - Math.min(innerWidth, k.getBoundingClientRect().right)");
    if (sigmayan > 0) sorunlar.push(`${ad} › projenin sekmeleri ${Math.round(sigmayan)} px kesiliyor`);
    await t.tikla('[data-odak=duzelt]');
    await t.olana("document.querySelector('dialog[open] textarea')", 'düzeltme penceresi');
    await t.tikla('dialog[open] .btn.ana');
    await t.olana("document.querySelector('dialog[open] .hata-metni')?.textContent === 'Neyin düzeltileceğini yazın.'", 'düzeltme boş gönderildi');
    await t.js("document.querySelector('dialog[open] textarea').focus()");
    await t.yaz('Logo biraz daha büyük olsun.');
    await bak('duzeltme-iste');
    await t.tikla('dialog[open] .btn.ana');
    await t.olana(`document.querySelector('.o-karar.duzeltme') && document.querySelector('.o-kisiler').innerText.includes('Logo biraz daha büyük olsun.')`, 'düzeltme isteği görünmedi');
    await bak('duzeltme-istendi');
    await ac('#/p/ornek-rulman/o/tasima', karar('Onayınız bekleniyor'), 'onay-bekleyen');
    await t.tikla('[data-odak=onayla]');
    await t.olana(`${karar('Üretime hazır')} && document.querySelector('.o-sec[aria-pressed=true] .o-hal').textContent === 'Üretime hazır'`, 'son onayla üretime hazır olmadı');
    await ac('#/p/ornek-bos/o/panel', "document.querySelector('.o-bos:not([hidden]) .btn')", 'onay-bos');
    await t.tikla('.o-bos .btn');
    await t.olana("document.querySelector('.o-gonder')", 'gönderme paneli');
    await t.js(`const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(PDF)}], 'panel etiketi ğ.pdf', { type: 'application/pdf' })); const g = document.querySelector('.o-gonder input[type=file]'); g.files = d.files; g.dispatchEvent(new Event('change'))`);
    await t.olana("document.querySelector('.o-dosya b')?.textContent === 'panel etiketi ğ.pdf'", 'seçilen tasarım görünmedi');
    const herkes = () => t.js("const b = [...document.querySelectorAll('.o-gonder button')].find((x) => x.textContent === 'Herkes'); if (b.getAttribute('aria-pressed') !== 'true') b.click()");
    await herkes();
    await bak('onaya-gonder');
    await t.tikla('.o-gonder .btn.kirmizi');
    await t.olana("!document.querySelector('.o-gonder') && document.querySelector('.o-sec[aria-pressed=true] .o-hal').textContent === 'Onayınız bekleniyor' && document.querySelectorAll('.o-kisi').length >= 4", 'tasarım onaya gitmedi');
    await ac('#/p/ornek-bos/o/tasima', "document.querySelector('.o-bos:not([hidden]) .btn')?.textContent === 'Boyutları gir'", 'tasima-bos');
    await t.tikla('.o-bos .btn');
    await t.olana("document.querySelector('.o-gonder [name=boy]')", 'boyut paneli');
    for (const [alan, deger] of [['boy', '3850'], ['en', '1900'], ['yukseklik', '2250']]) {
      await t.js(`document.querySelector('.o-gonder [name=${alan}]').focus()`);
      await t.yaz(deger);
    }
    await t.js("[...document.querySelectorAll('.o-gonder .cip')].find((b) => b.textContent === 'Tır').click()");
    await herkes();
    await bak('boyut-gir');
    await t.tikla('.o-gonder .btn.kirmizi');
    await t.olana("!document.querySelector('.o-gonder') && document.querySelector('.o-olcu')?.innerText.includes('3.850 mm')", 'boyutlar onaya gitmedi');
    await t.esc();
    await t.js("location.hash = '#/'");
    await t.tikla('a.kart[href$=ornek-bos]');
    await t.olana("document.querySelector('.proje [data-ad=toplanti]')?.getAttribute('aria-selected') === 'true'", 'karttan açılan proje toplantıyı göstermedi');
    await t.olana(ESITLENDI, 'onaylar kapıya gitmedi');
    await ac('#/', "document.querySelector('.yeni-kart button')", 'liste');
    // Yeni proje: panel kapanır, liste ekranda kalır, iletiden projeye gidilir
    await ara('nozul');
    await t.tikla('.yeni-kart button');
    await t.olana("document.querySelector('dialog.yan[open] input[name=seriNo]')", 'yeni proje paneli');
    await bak('yeni-proje');
    for (const [alan, deger] of [['seriNo', '2600199'], ['firma', 'Denetim Makine Ltd.'], ['model', 'KBN 2']]) {
      await t.js(`document.querySelector('dialog [name=${alan}]').focus()`);
      await t.yaz(deger);
    }
    await t.tikla('dialog.yan .btn.kirmizi');
    await t.olana("!document.querySelector('dialog') && location.hash === '#/' && document.querySelector('.kart-seri').textContent === '2600199' && !document.querySelector('.arama input').value", 'eklenen proje listede görünmedi');
    await bak('proje-eklendi');
    await geriAl('2600199 eklendi');
    await t.olana("location.hash.startsWith('#/p/') && document.querySelector('h1')?.textContent === '2600199'", 'iletiden projeye gidilmedi');
    await ac('#/', "document.querySelector('.yeni-kart button')", 'liste-son');
    await t.js("location.hash = '#/yeni'"); // ana ekran kısayolu
    await t.olana("document.querySelector('dialog[open] input[name=seriNo]') && location.hash === '#/'", 'yeni proje kısayolu');
    await t.js("document.querySelectorAll('dialog').forEach((d) => d.close())");
    const tablo = await t.js("return (await import('./js/liste.js')).isTablosu([{ proje: { seriNo: '1', firma: 'A;B', model: 'M' }, kayit: { metin: '=1+1\\n\"x\"', tarih: '2026-01-02' } }])");
    if (!tablo.startsWith('\ufeff"Seri no";') || !tablo.includes(`"1";"A;B";"M";"'=1+1\n""x""";"";"";"02.01.2026"`)) sorunlar.push(`${ad} › Excel dosyası bozuk: ${tablo}`);
    await t.tikla('#kisiler');
    await pencere('kisiler', "document.querySelectorAll('.kisi').length >= 4");
    await t.tikla('#durum');
    await pencere('hesap');
    const hesaptan = async (yazi, ne) => { await t.tikla('#durum'); await t.js(`[...document.querySelectorAll('dialog[open] .ayar-dugme .btn')].find((b) => b.textContent === '${yazi}').click()`); await pencere(ne, `document.querySelector('dialog h2').textContent !== ''`); };
    // Ekipteki adın altına yazılan Gmail giriş izni verir
    await t.tikla('#durum');
    await t.js("[...document.querySelectorAll('dialog[open] .ayar-dugme .btn')].find((b) => b.textContent === 'Toplantı ekibi').click()");
    await t.olana("document.querySelector('.adres[aria-label=\"Gmail: Ali Yılmaz\"]')?.value === 'ali@example.com'", 'adı tutan kişinin adresi görünmedi');
    await t.js("const g = document.querySelector('.adres[aria-label=\"Gmail: Elif Şahin\"]'); g.value = 'Elif@example.com'; g.dispatchEvent(new Event('change'))");
    await t.olana("document.querySelectorAll('dialog[open]').length === 2", 'giriş izni sorusu');
    await t.js("[...document.querySelectorAll('dialog')].pop().querySelector('.btn.ana').click()");
    await t.olana("document.querySelector('.adres[aria-label=\"Gmail: Elif Şahin\"]')?.value === 'elif@example.com' && document.querySelectorAll('dialog[open]').length === 1", 'adres kaydedilmedi');
    await pencere('ekip');
    // Bildirim: karttan açılır, ayarlar kapıya yazılır
    await t.js("location.hash = '#/acik'");
    await t.olana("document.querySelector('.bildirim-kart')", 'bildirim kartı');
    await bak('bildirim-karti');
    await t.tikla('.bildirim-kart .btn');
    await t.olana("document.querySelector('.bildirim-durum.acik') && document.querySelector('.tercihler') && document.querySelectorAll('.mesai').length === 2 && !document.querySelector('.bildirim-kart')", 'bildirim açılmadı');
    await t.js("[...document.querySelectorAll('.mesai .cip')].find((b) => b.textContent === 'Cmt').click()");
    await t.olana("document.querySelector('.bildirim-ayar').innerText.includes('Pzt–Cmt 08:00–18:00')", 'mesai günü kaydedilmedi');
    await t.js("const s = document.querySelector('.mesai [aria-label=Bitiş]'); s.value = '17'; s.dispatchEvent(new Event('change'))");
    await t.olana("document.querySelector('.bildirim-ayar').innerText.includes('Pzt–Cmt 08:00–17:00')", 'mesai saati kaydedilmedi');
    await t.js("document.querySelector('.tercihler input').click()");
    await t.olana("document.querySelector('.tercihler input') && !document.querySelector('.tercihler input').checked && !document.querySelector('dialog .btn.ana').disabled", 'tercih kaydedilmedi');
    await pencere('bildirimler');
    await t.js("location.hash = '#/benim'");
    await t.olana("location.hash === '#/acik' && document.querySelector('.arac select').selectedOptions[0].text === 'Benim işlerim' && [...document.querySelectorAll('.is-kart')].every((e) => e.innerText.includes('Deniz Yönetici'))", 'benim işlerim açılmadı');
    await hesaptan('Uygulamayı yükle', 'yukleme');
    await hesaptan('Telefonda aç', 'karekod');
    // Galeriden paylaşılan fotoğraf: sw.js karşılar, sayfa projeyi sorar
    await t.js("await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })); const f = new FormData(); f.append('fotograf', new File([await (await fetch('assets/simge-192.png')).blob()], 'Paylaşılan ğ.png', { type: 'image/png' })); await fetch('paylas', { method: 'POST', body: f });");
    await ac('#/paylas', "document.querySelector('.secenek')", 'paylasilan');
    await t.js("[...document.querySelectorAll('.secenek')].find((b) => b.textContent.includes('2600102')).click()");
    await t.olana("location.hash === '#/p/ornek-rulman' && [...document.querySelectorAll('.foto')].some((e) => e.getAttribute('aria-label').includes('Paylaşılan ğ.png'))", 'paylaşılan fotoğraf eklenmedi');
    // Bağlantı yokken yazılan bekler, bağlantı gelince gider
    await t.js("location.hash = '#/p/ornek-rulman'");
    await t.olana("document.querySelector('h1')?.textContent === '2600102'", 'rulman projesi');
    await t.js("[...document.querySelectorAll('.test-cubuk button')].find((b) => b.textContent === 'Bağlantıyı kes').click()");
    await t.olana("document.querySelector('#durum').textContent.startsWith('Çevrimdışı')", 'çevrimdışı');
    await t.tikla('.p-yaz');
    await kayit('not', 'Çevrimdışı yazıldı');
    await bak('cevrimdisi');
    await t.js("[...document.querySelectorAll('.test-cubuk button')].find((b) => b.textContent === 'Bağlantıyı aç').click()");
    await t.olana(ESITLENDI, 'bağlantı gelince gitmedi');
    await t.js("[...document.querySelectorAll('.test-cubuk button')].find((b) => b.textContent === 'Başkası yazsın').click()");
    await t.olana("document.querySelector('.toplanti').innerText.includes('başka cihazdan yazdı')", 'başkasının yazdığı gelmedi');
    await kim('ayse@example.com');
    await ac('#/', "document.querySelector('.ben-kimim .cip')", 'siz-kimsiniz');
    await t.js("[...document.querySelectorAll('.ben-kimim .cip')].find((b) => b.textContent.includes('Ayşe Kaya')).click()");
    await t.olana("!document.querySelector('.ben-kimim') && document.querySelector('#bildirim span').textContent === 'Merhaba Ayşe Kaya'", 'ekipte adını seçemedi');
    await t.js("location.hash = '#/p/ornek-rulman'");
    await t.tikla('.p-bas .duzenle');
    await t.olana("document.querySelector('dialog[open] [name=firma]')", 'proje bilgileri');
    if (await t.js("return !!document.querySelector('dialog[open] .btn.tehlike')")) sorunlar.push(`${ad} › yönetici olmayan proje silme düğmesini görüyor`);
    await t.js("document.querySelectorAll('dialog').forEach((d) => d.close())");
    await kim('izleyen@example.com');
    await t.olana("document.querySelector('.toplanti')", 'izleyenin projesi');
    if (await t.js("return !!document.querySelector('.yaz, .p-yaz, .duzenle') || !document.querySelector('#kisiler').hidden")) sorunlar.push(`${ad} › yalnız gören kişi yazma ya da Kişiler düğmesini görüyor`);
    await bak('yalniz-goren');
    await ac('#/p/ornek-otomotiv/o/kimlik', "document.querySelector('.o-karar')", 'yalniz-goren-onay');
    if (await t.js("return !!document.querySelector('[data-odak=gonder], [data-odak=onayla], [data-odak=duzelt], .o-alt .tehlike')")) sorunlar.push(`${ad} › yalnız gören kişi onay düğmesi görüyor`);
    if (await t.js("return Object.keys(localStorage).some((k) => k.startsWith('dolfinproje_'))")) sorunlar.push(`${ad} › test modu gerçek uygulamanın kayıtlarına yazdı`);
    // Hiç proje yokken: arama yok, tek asıl düğme "Yeni proje". Eşitleme sürerken boşaltılırsa yarıda kalan okuma hata verir
    await t.olana("/^(Kayıtlı|Gönderilecek)/.test(document.querySelector('#durum').textContent)", 'izleyenin eşitlemesi');
    await t.js("window.eski = 1; sessionStorage.setItem('dolfinprojetest_kaynak', 'bos'); await (await import('./js/yerel.js')).tarayiciYerel('dolfinprojetestkapi').bosalt(); location.hash = '#/'; (await import('./js/baglam.js')).cihaziBosalt()");
    await t.olana("!window.eski && document.querySelector('.liste-bos .btn.kirmizi')", 'boş liste');
    if (await t.js("return [...document.querySelectorAll('.arac, .yeni-kart button')].some((e) => e.getClientRects().length)")) sorunlar.push(`${ad} › boş listede arama ya da ikinci düğme görünüyor`);
    await bak('bos-liste');
    await t.git(s.adres);
    await t.olana("document.querySelector('.giris img')?.naturalWidth && document.querySelector('.giris input')", 'giriş ekranı');
    await bak('giris');
  } catch (e) {
    const acik = await t.js("return [...document.querySelectorAll('dialog[open]')].map((d) => (d.querySelector('h2') || d).textContent.slice(0, 60)).join(' + ')").catch(() => '');
    sorunlar.push(`${ad} › ${yer} sonrası: ${e.message}${acik && ` (açık pencere: ${acik})`}`, ...t.hatalar);
    writeFileSync(path.join(CIKTI, `${ad}-HATA.png`), await t.resim().catch(() => Buffer.alloc(0)));
  } finally {
    await t.kapat();
  }
}

const BOYUTLAR = { bilgisayar: { en: 1360, boy: 900 }, telefon: { en: 390, boy: 844, telefon: true }, 'telefon-dar': { en: 360, boy: 740, telefon: true, once: GENIS_YAZI }, tablet: { en: 820, boy: 1180, telefon: true }, 'tablet-yan': { en: 1180, boy: 820, telefon: true } };
const istenen = process.argv.slice(2).filter((ad) => BOYUTLAR[ad]);
await Promise.all((istenen.length ? istenen : Object.keys(BOYUTLAR)).map((ad) => gez(ad, BOYUTLAR[ad])));
s.kapat();
console.log(sorunlar.length ? `Ekran denetimi: ${sorunlar.length} sorun\n- ${sorunlar.join('\n- ')}` : 'Ekran denetimi: sorun yok');
console.log(`Görüntüler: ${CIKTI}`);
process.exitCode = sorunlar.length ? 1 : 0;
