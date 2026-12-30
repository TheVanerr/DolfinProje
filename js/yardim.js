/* Yardım (#/yardim): sırayla okunan kısa adımlar. Örnekler uygulamanın gerçek parçalarıdır, dokunulabilir; hiçbir şey kaydedilmez.
   Ekranda bir şey değişince buradaki anlatımı da değiştirilir. */

import { boyla, bugun, gunAdi, h, simge } from './arac.js';
import { gunEkle, turu } from './cekirdek.js';
import { ekip, yazabilir, yonetici } from './baglam.js';
import { bildirimPenceresi, bildirimVar } from './bildirimler.js';
import { kararBilgisi, TURLER } from './karar.js';
import { kisiSecici } from './kisisec.js';
import { ornekKart } from './liste.js';
import { TEST } from './ortam.js';
import { ekipPenceresi, kisilerPenceresi } from './pencere.js';
import { enterKaydet, turAlanlari } from './proje.js';
import { takvimAc } from './takvim.js';
import { kuruluMu, telefondaAc, yukle } from './yukle.js';

const g = (yazi) => h('strong', {}, yazi);
const dugme = (ad, yazi, onclick, sinif = '') => h('button', { type: 'button', class: `btn ${sinif}`, onclick }, simge(ad), yazi);
/** Yazının içinde, ekrandaki düğmenin küçüğü */
const tus = (ad, yazi) => h('span', { class: 'tus' }, ad && simge(ad), yazi);
const sira = (...adimlar) => h('ol', {}, adimlar.map((a) => h('li', {}, a)));
const ornek = (yazi, ...icerik) => h('div', { class: 'y-ornek' }, h('span', { class: 'y-etiket' }, yazi), ...icerik);
const tablo = (satirlar) => h('dl', { class: 'y-tablo' }, satirlar.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b))));

const adlar = () => (ekip.length > 1 ? ekip.map((u) => u.ad) : ['Ali Yılmaz', 'Ayşe Kaya', 'Murat Demir']);

/* ── Denenebilen örnekler ── */

function projeOrnegi() {
  const gun = bugun();
  const kayit = (tur, i) => ({ id: `ornek${tur}${i}`, tur, tarih: gun, metin: 'Örnek kayıt', olusturma: `${gun}T08:00:00.000Z` });
  return ornek('Projelerde kart böyle görünür', ornekKart({ seriNo: '2600101', firma: 'Örnek Otomotiv A.Ş.', model: 'KBN 1B',
    kararlar: [...Array.from({ length: 6 }, (_, i) => kayit('karar', i)), ...Array.from({ length: 4 }, (_, i) => kayit('not', i))],
    fotograflar: [], toplantilar: [{ id: gun, katilanlar: adlar().slice(0, 5).join(', ') }, { id: gunEkle(gun, -14), katilanlar: adlar().slice(0, 2).join(', ') }] }));
}

function toplantiOrnegi() {
  let gun = bugun();
  let saat = '';
  let secili = [];
  const gunYazi = h('span');
  const saatYazi = h('span');
  const ac = (adim) => (e) => takvimAc({ baslik: 'Toplantı zamanı', gun, adim, yer: e.currentTarget, saatOku: () => saat, secildi: (s) => { gun = s.gun; saat = s.saat; ciz(); } });
  const saatBtn = h('button', { type: 'button', class: 'btn tarih', onclick: ac('saat') }, simge('saat'), saatYazi);
  const secici = kisiSecici({ buyuk: true, herkes: true, yazi: 'Katılanlar örneği', degisti: (fn) => { secili = fn(secili); ciz(); } });
  function ciz() {
    gunYazi.textContent = gunAdi(gun);
    saatYazi.textContent = saat || 'Saat seç';
    saatBtn.classList.toggle('secili', !!saat);
    secici.ciz(adlar(), secili, adlar());
  }
  ciz();
  return ornek('Dokunup deneyin', h('div', { class: 'zaman' }, h('button', { type: 'button', class: 'btn tarih secili', onclick: ac('gun') }, simge('takvim'), gunYazi), saatBtn), secici.kutu);
}

function yazmaOrnegi() {
  let kayitlar = [
    { tur: 'not', metin: 'Müşteri yükleme tarafının sağda olmasını istiyor.' },
    { tur: 'karar', metin: 'Sepet 600x400 olacak.' },
    { tur: 'is', metin: 'Yerleşim çizimi güncellenecek', sorumlu: adlar()[0], termin: gunEkle(bugun(), 7) }];
  const liste = h('div', { class: 'y-satirlar kayitlar' });
  const metin = h('textarea', { class: 'girdi', rows: 2, placeholder: 'Buraya bir şey yazıp Kaydet deyin', 'aria-label': 'Deneme yazısı', oninput: () => boyla(metin) });
  const alan = turAlanlari({ tur: 'is' });
  alan.adlar(adlar());
  const ciz = () => liste.replaceChildren(...kayitlar.map((k) => h('div', { class: `karar tur-${turu(k)}${k.yapildi ? ' bitmis' : ''}` },
    turu(k) === 'is'
      ? h('button', { type: 'button', class: 'tik', role: 'checkbox', 'aria-checked': String(!!k.yapildi), 'aria-label': 'Yapıldı', onclick: () => { k.yapildi = k.yapildi ? null : new Date().toISOString(); ciz(); } }, simge('tik'))
      : '',
    h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k, { yazan: false })),
    turu(k) !== 'is' && h('span', { class: 'yazan' }, TURLER[turu(k)]))));
  const kaydet = () => {
    if (!metin.value.trim()) { metin.focus(); return; }
    kayitlar = [{ metin: metin.value.trim(), ...alan.oku() }, ...kayitlar].slice(0, 6);
    metin.value = '';
    alan.bosalt();
    boyla(metin);
    ciz();
  };
  metin.addEventListener('keydown', enterKaydet(kaydet));
  ciz();
  return ornek('Dokunup deneyin', h('div', { class: 'y-yaz' }, alan.sec, metin, alan.ek, h('div', { class: 'yaz-alt' }, h('button', { type: 'button', class: 'btn ana sagda', onclick: kaydet }, 'Kaydet'))), liste);
}

const durumOrnegi = (sinif, yazi) => h('span', { class: `durum ${sinif}` }, h('span', { class: 'durum-yazi' }, yazi));

const halOrnegi = (sinif, yazi, im) => h('span', { class: `o-hal ${sinif}` }, simge(im), yazi);

/* ── Bölümler: [kimlik, simge, başlık, içerik, örnek] ── */

const bolumler = () => [
  ['proje', 'pano', 'Projeyi açın', [
    sira(['Projeler sayfasındaki kırmızı ', tus('arti', 'Yeni proje'), ' kartına basın.'], ['Yandan açılan panele seri no, firma adı ve makine modelini yazıp ', g('Projeyi ekle'), ' deyin.'], ['Her toplantıda aynı projenin kartına dokunun: projenin penceresi açılır.']),
    h('p', {}, 'Kartın altındaki takvim yaprağı son toplantının günüdür. Yanında toplantı ve karar sayısı, sağda projenin toplantılarına katılanlar durur. Projeyi bulmak için arama kutusuna seri no, firma ya da toplantıda geçen bir kelime yazın.')], projeOrnegi],
  ['toplanti', 'takvim', 'Toplantının zamanını ve katılanları seçin', [
    sira(['Projenin penceresinde ', g('Bugünkü toplantıya yaz'), ' düğmesine basın: yazma kutusu açılır.'], ['Tarih bugündür. Başka gün için tarihe dokunun; günü seçince saat ekranı gelir.'], ['Katılanların yüzlerine dokunun. ', g('Herkes'), ' hepsini seçer.'], ['Listede olmayan biri, örneğin müşteri, için ', g('Başka'), '\'ya dokunup adını yazın.']),
    h('p', {}, 'Bunlar seçildiği anda kaydedilir. Eski bir toplantıya bakmak için pencerede onun takvim yaprağına dokunun.')], toplantiOrnegi],
  ['yaz', 'not', 'Konuşulanları yazın', [
    tablo([[tus('not', 'Not'), 'Konuşulan, bilgi'], [tus('karar', 'Karar'), 'Üzerinde anlaşılan'], [tus('tik', 'İş'), 'Birinin yapacağı şey. Sorumlusu ve termini olur']]),
    sira(['Türünü seçin ve yazın.'], ['İşse sorumluya ve termine dokunun.'], [g('Kaydet'), '\'e basın. Bilgisayarda Enter da kaydeder.'], ['İş bitince başındaki kutuyu işaretleyin.']),
    h('p', {}, 'Düzeltmek için kaydın sağındaki kaleme basın.')], yazmaOrnegi],
  ['ses', 'mikrofon', 'İsterseniz konuşarak yazdırın', [
    sira([tus('mikrofon', 'Sesle yaz'), ' düğmesine basın ve konuşun.'], ['“Kaydet” deyince kayıt eklenir, dinleme sürer.'], ['Bitince ', g('Durdur'), '\'a basın.']),
    h('p', {}, 'En iyi Chrome ile çalışır. Sayıları kaydetmeden önce kontrol edin. iPhone ve iPad\'de çalışmazsa klavyedeki mikrofonu kullanın.')],
  () => ornek('Söyleyin, yazılsın', tablo([['“virgül”', ','], ['“nokta” (cümlenin sonunda)', '.'], ['“soru işareti”', '?'], ['“yeni satır”', 'alt satıra geçer'], ['“kaydet”', 'kaydı ekler']]))],
  ['foto', 'kamera', 'Fotoğraf ekleyin', [
    h('ul', {}, h('li', {}, g('Yazdığınız kayda: '), 'yazarken ', tus('kamera'), ' ya da ', tus('resim'), ' düğmesine basın.'),
      h('li', {}, g('Projeye: '), g('Fotoğraflar'), ' sekmesindeki ', tus('resim', 'Fotoğraf ekle'), ' ile.'),
      h('li', {}, g('Bilgisayarda: '), 'sürükleyip bırakın ya da Ctrl+V ile yapıştırın.')),
    h('p', {}, 'Fotoğraf hiç küçültülmeden saklanır. Tam ekran açmak için dokunun; oradan indirebilir, yıldızla proje kapağı yapabilirsiniz.')], null],
  ['tutanak', 'yazdir', 'Tutanağı alın', [
    sira(['Projenin penceresinde toplantının gününü seçin, ', tus('yazdir', 'Tutanak'), ' düğmesine basın.'], [g('Yazdır / PDF'), ' ile yazdırın ya da PDF olarak kaydedin.'], [tus('paylas', 'Paylaş'), ' ile yazıyı WhatsApp\'tan ya da e-postayla gönderin.']),
    h('p', {}, 'Kararlar, işler, notlar ve fotoğraflar tutanağa kendiliğinden dizilir.')], null],
  ['isler', 'liste', 'İşleri takip edin', [
    h('p', {}, g('Yapılacaklar'), ' sayfasında bütün projelerin açık işleri durur: gecikmiş, bu hafta, daha sonra.'),
    h('ul', {}, h('li', {}, 'Üstteki listeden ', g('Benim işlerim'), '\'i seçince yalnız sizinkiler kalır.'), h('li', {}, 'Her işin yanındaki sayaç kalan süreyi gün, saat ve dakika olarak sayar. İki günden az kalınca sararır, termin geçince “gecikti” yazar.'), h('li', {}, 'Önceki toplantılardan kalan işler, projeye yazarken yazma kutusunun altında da görünür.'), h('li', {}, tus('tablo', 'Excel'), ' görünen işleri dosya olarak indirir.'))], null],
  ['onay', 'onay', 'Üretimden önce onay alın', [
    h('p', {}, 'Makine kimlik etiketi, makine panel etiketi, makine boyutları ve taşınma şekli üretime girmeden önce onaylanır.'),
    sira(['Projenin penceresinde ', g('Onaylar'), ' sekmesini açın, soldan birini seçin.'], [g('Tasarımı yükle'), ' ile PDF ya da resim ekleyin; boyutları ise yazın. Onaylayacak kişilere dokunun, ', g('Onaya gönder'), ' deyin.'], ['Seçilenler ', tus('tik', 'Onayla'), ' ya da ', tus('', 'Düzeltme iste'), ' düğmesine basar. Düzeltme isteyen nedenini yazar.'], ['Seçilen herkes onaylayınca ', g('Üretime hazır'), ' yazar.']),
    h('p', {}, 'Düzeltilen tasarım yeni sürüm olur ve onayı baştan başlar; eskisi “Önceki sürümler” altında kalır. Üstteki ', g('Onaylar'), ' sayfası bütün projeleri gösterir.')],
  () => ornek('Onayın durumu', tablo([[halOrnegi('bekliyor', '2/3 onay', 'saat'), 'Bir kişinin onayı bekleniyor'], [halOrnegi('benden', 'Onayınız bekleniyor', 'onay'), 'Sıra sizde'], [halOrnegi('duzeltme', 'Düzeltme istendi', 'kalem'), 'Yeni sürüm yüklenecek'], [halOrnegi('hazir', 'Üretime hazır', 'tik'), 'Üretime verilebilir']]))],
  ['sil', 'sil', 'Yanlış yazdıysanız silin', [
    tablo([['Kayıt', ['Kaleme basın, ', g('Sil'), ' deyin.']], ['Fotoğraf', ['Köşesindeki ', tus('sil'), ' düğmesine basın, “Emin misiniz?” sorusunu onaylayın.']],
      ['Toplantı', ['Toplantının altındaki ', g('Toplantıyı sil'), '\'e basın. Kazara silinmesin diye ekrandaki cümleyi aynen yazmanız istenir.']], ['Proje', ['Proje penceresinde firma adının yanındaki kalemden ', g('Projeyi sil'), '. Burada da cümle yazılır.']]]),
    h('p', {}, 'Sildikten hemen sonra alttaki ', g('Geri al'), ' ile geri getirebilirsiniz. Projeyi yalnız yönetici silebilir.')], null],
  ['durum', 'saat', 'Kaydedildi mi, nereden anlarım?', [
    h('p', {}, 'Sağ üstteki işaret söyler. Kaydettiğiniz her şey önce cihazınıza yazılır; internet yokken de çalışabilirsiniz.')],
  () => ornek('Sağ üstteki işaret', tablo([[durumOrnegi('tamam', 'Kayıtlı'), 'Her şey ortak kayıtta'], [durumOrnegi('suruyor', 'Gönderilecek (2)'), 'Birazdan gidecek'], [durumOrnegi('uyari', 'Çevrimdışı (2)'), 'İnternet gelince kendiliğinden gider'], [durumOrnegi('hata', 'Giriş gerekli'), 'Üstüne basıp yeniden girin']]))],
  ['telefon', 'telefon', 'Telefona ve tablete yükleyin', [
    h('p', {}, 'Bir kez yükleyin, sonra ana ekrandaki simgeden açılır.'),
    h('div', { class: 'y-dugme' }, dugme('telefon', 'Karekodu göster', telefondaAc), !kuruluMu() && dugme('indir', 'Bu cihaza yükle', yukle))], null],
  bildirimVar() && ['bildirim', 'zil', 'İşleriniz telefonunuza bildirilsin', [
    sira(['Uygulamayı telefona yükleyip ana ekrandan açın (iPhone\'da şart).'], [tus('zil', 'Bildirimleri aç'), ' düğmesine basıp izin verin. Her cihazda bir kez yapılır.'], ['Bildirime dokununca o iş açılır.']),
    h('div', { class: 'y-dugme' }, dugme('zil', 'Bildirimler', bildirimPenceresi))],
  () => ornek('Ne zaman gelir?', tablo([['Size iş verilince', 'birkaç dakika içinde'], ['Onayınız istenince', 'birkaç dakika içinde'], ['Gönderdiğiniz onay sonuçlanınca', 'birkaç dakika içinde'], ['Termine bir gün kala', 'sabah, mesai başlayınca'], ['Son gün', 'o sabah'], ['Termin geçince', 'ertesi iş günü sabahı, bir kez'], ['Mesai dışında', 'gelmez, sonraki iş gününe kalır']]))],
  yonetici() && ['yonetici', 'kisiler', 'Yönetici: kişi ekleyin', [
    h('p', {}, g('Toplantı ekibi'), '\'nde adın altına Gmail adresini yazın: o kişi girebilir, onay verebilir ve kendi işlerinin bildirimini alır. Adresi olmayan onaylayamaz.'),
    h('p', {}, g('Yazar'), ' toplantı yazar ve onaylar ama proje silemez. Projeyi yalnız ', g('yönetici'), ' siler; bu yetkiyi verdiğiniz kişi de silebilir.'),
    h('p', {}, g('Kişiler'), ' giriş iznidir: buraya Gmail adresi eklenen kişi uygulamaya girebilir. Yetkiyi değiştirmek ve kişiyi çıkarmak da oradan yapılır.'),
    h('div', { class: 'y-dugme' }, dugme('kisi', 'Kişiler', kisilerPenceresi), dugme('kisiler', 'Toplantı ekibi', ekipPenceresi))], null]
].filter(Boolean);

export function yardimSayfasi(kok) {
  const l = bolumler().map(([kimlik, ad, baslik, icerik, gorsel], i) => ({ ad, baslik, bolum: h('section', { class: `y-bolum${gorsel ? '' : ' tek'}`, id: `y-${kimlik}` },
    h('div', { class: 'y-yazi' }, h('h2', {}, h('span', { class: 'y-no' }, String(i + 1)), baslik), ...icerik), gorsel && gorsel()) }));
  const git = (bolum) => bolum.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  kok.replaceChildren(h('div', { class: 'yardim' },
    h('div', { class: 'y-ust' }, h('h1', {}, 'Nasıl kullanılır?'),
      h('p', {}, yazabilir() ? 'Üç adım yeter: projeyi açın, toplantıda yazın, tutanağı paylaşın.' : 'Siz kayıtları görürsünüz; yazma izni için yöneticiye haber verin.'),
      h('div', { class: 'y-uc' }, [['pano', 'Projeyi açın', 'proje'], ['not', 'Toplantıda yazın', 'yaz'], ['yazdir', 'Tutanağı paylaşın', 'tutanak']].map(([ad, yazi, kimlik]) => h('button', { type: 'button', onclick: () => git(document.getElementById(`y-${kimlik}`)) }, h('span', { class: 'ozet-im' }, simge(ad)), yazi))),
      h('nav', { class: 'cipler y-dizin', 'aria-label': 'Konular' }, l.map((b) => h('button', { type: 'button', class: 'cip', onclick: () => git(b.bolum) }, simge(b.ad), h('b', {}, b.baslik)))),
      !TEST && h('p', {}, 'Buradaki örnekler kaydedilmez, rahatça dokunun. Bütün uygulamayı denemek için: ', h('a', { href: '?test' }, 'örnek projelerle açın'), '.')),
    h('div', { class: 'y-bolumler' }, l.map((b) => b.bolum))));
  return { anahtar: 'yardim', baslik: 'Yardım · Dolfin Proje', async ciz() { /* eşitleme gelince denenen örnek sıfırlanmasın */ } };
}
