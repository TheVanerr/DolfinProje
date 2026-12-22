/* Ekran denetimi:  node araclar/ekran.js
   Test modunu örnek veriyle bilgisayar ve telefon genişliğinde gezer, temel işleri yapar. Bakılan: sayfa yana taşıyor mu,
   tarayıcıda hata çıktı mı, yazılan kayıt yerine ulaştı mı. Görüntüler ekran/ klasörüne yazılır (git'e girmez).
   Yeni ekran ya da pencere eklenince aşağıya bir satır eklenir. */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { KOK, sunucu } from './sunucu.js';
import { tarayici } from './tarayici.js';

const CIKTI = path.join(KOK, 'ekran');
rmSync(CIKTI, { recursive: true, force: true });
mkdirSync(CIKTI);
const s = await sunucu({ kapi: () => ({ doPost: () => '{}' }) }); // test modu bu kapıyı kullanmaz, yalnız giriş ekranı açılsın diye var
const sorunlar = [];

async function gez(ad, boyut) {
  const t = await tarayici(boyut);
  let sira = 0;
  let yer = 'açılış';
  const bak = async (ne) => {
    yer = ne;
    sira += 1;
    const tasma = await t.js('return document.documentElement.scrollWidth - document.documentElement.clientWidth'); // innerWidth telefonda taşan içerikle birlikte büyür
    if (tasma > 0) sorunlar.push(`${ad} › ${ne}: sayfa ${tasma} px yana taşıyor`);
    for (const h of t.hatalar.splice(0)) sorunlar.push(`${ad} › ${ne}: ${h}`);
    writeFileSync(path.join(CIKTI, `${ad}-${String(sira).padStart(2, '0')}-${ne}.png`), await t.resim());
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
  const kim = async (adres) => {
    await t.js(`window.eski = 1; const s = document.querySelector('.test-cubuk select'); s.value = ${JSON.stringify(adres)}; s.dispatchEvent(new Event('change'))`);
    await t.olana("!window.eski && document.querySelector('.test-cubuk')", `${adres} olarak açılmadı`);
  };
  const ESITLENDI = "document.querySelector('#durum').classList.contains('tamam')";
  try {
    await t.git(`${s.adres}?test`);
    await t.olana("document.querySelectorAll('.kart').length >= 4 && document.querySelector('.kart img')", 'projeler');
    await bak('projeler');
    await ac('#/acik', "document.querySelectorAll('.karar').length", 'yapilacaklar');
    await ac('#/p/ornek-otomotiv', "document.querySelector('.yaz') && document.querySelector('.foto img')", 'proje');
    await t.tikla('.katilan summary');
    await t.tikla('.kalan summary');
    await kayit('not', 'Denetim notu');
    await kayit('is', 'Denetim işi');
    await t.olana(ESITLENDI, 'eşitlenmedi');
    await bak('proje-yazildi');
    await t.tikla('.toplanti .karar .simge-btn');
    await bak('kayit-duzenle');
    await t.js("[...document.querySelectorAll('.yazilan .btn')].find((b) => b.textContent === 'Vazgeç').click()");
    await ac('#/p/ornek-otomotiv/f/f-genel', "!document.querySelector('#bakici').hidden && document.querySelector('.sahne-not').hidden", 'fotograf');
    await ac('#/p/ornek-uzun', "document.querySelector('h1').textContent.startsWith('2600103')", 'uzun-yazilar');
    const gun = await t.js("return document.querySelector('.toplanti a.btn').hash");
    await ac(gun, "document.querySelector('.tutanak section')", 'uzun-tutanak');
    writeFileSync(path.join(CIKTI, `${ad}-tutanak.pdf`), await t.pdf());
    await ac('#/p/ornek-bos', "document.querySelector('.toplanti') === null && document.querySelector('.karar-bolum .bos')", 'bos-proje');
    await ac('#/', "document.querySelector('.sayfa-bas .btn.ana')", 'liste');
    await t.tikla('.sayfa-bas .btn.ana');
    await pencere('yeni-proje');
    await t.tikla('#kisiler');
    await pencere('kisiler', "document.querySelectorAll('.kisi').length >= 4");
    await t.tikla('#durum');
    await pencere('hesap');
    // Bağlantı yokken yazılan bekler, bağlantı gelince gider
    await t.js("location.hash = '#/p/ornek-rulman'");
    await t.olana("document.querySelector('h1')?.textContent === '2600102'", 'rulman projesi');
    await t.js("[...document.querySelectorAll('.test-cubuk button')].find((b) => b.textContent === 'Bağlantıyı kes').click()");
    await t.olana("document.querySelector('#durum').textContent.startsWith('Çevrimdışı')", 'çevrimdışı');
    await kayit('not', 'Çevrimdışı yazıldı');
    await bak('cevrimdisi');
    await t.js("[...document.querySelectorAll('.test-cubuk button')].find((b) => b.textContent === 'Bağlantıyı aç').click()");
    await t.olana(ESITLENDI, 'bağlantı gelince gitmedi');
    await t.js("[...document.querySelectorAll('.test-cubuk button')].find((b) => b.textContent === 'Başkası yazsın').click()");
    await t.olana("document.querySelector('.toplantilar, .karar-bolum').innerText.includes('başka cihazdan yazdı')", 'başkasının yazdığı gelmedi');
    await kim('izleyen@example.com');
    await t.olana("document.querySelector('.toplanti')", 'izleyenin projesi');
    if (await t.js("return !!document.querySelector('.yaz, .duzenle') || !document.querySelector('#kisiler').hidden")) sorunlar.push(`${ad} › yalnız gören kişi yazma ya da Kişiler düğmesini görüyor`);
    await bak('yalniz-goren');
    if (await t.js("return Object.keys(localStorage).some((k) => k.startsWith('dolfinproje_'))")) sorunlar.push(`${ad} › test modu gerçek uygulamanın kayıtlarına yazdı`);
    await t.git(s.adres);
    await t.olana("document.querySelector('.giris img')?.naturalWidth && document.querySelector('.giris input')", 'giriş ekranı');
    await bak('giris');
  } catch (e) {
    sorunlar.push(`${ad} › ${yer} sonrası: ${e.message}`, ...t.hatalar);
    writeFileSync(path.join(CIKTI, `${ad}-HATA.png`), await t.resim().catch(() => Buffer.alloc(0)));
  } finally {
    await t.kapat();
  }
}

await Promise.all([gez('bilgisayar', { en: 1360, boy: 900 }), gez('telefon', { en: 390, boy: 844, telefon: true })]);
s.kapat();
console.log(sorunlar.length ? `Ekran denetimi: ${sorunlar.length} sorun\n- ${sorunlar.join('\n- ')}` : 'Ekran denetimi: sorun yok');
console.log(`Görüntüler: ${CIKTI}`);
process.exitCode = sorunlar.length ? 1 : 0;
