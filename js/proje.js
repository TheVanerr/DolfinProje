/* Proje sayfası: üstte toplantı kutusu (yazılan yer), altında geçmiş toplantılar, yanında fotoğraflar */

import { avatarlar, boyla, bugun, gunYaz, h, simge } from './arac.js';
import { acikIsler, acikMi, fotograflar, gecikti, kapakFotosu, kararlar, katilanlar, kayitKimligi, sade, simdi, sorumlular, toplantiGunleri, toplantiYaz, turu } from './cekirdek.js';
import { bildir, depo, guvenli, ilkEsitleme, oturum, yazabilir } from './baglam.js';
import { fotoDugmeleri, fotoEkle, fotoKutusu, resimKoy } from './fotolar.js';
import { kararBilgisi, kararYaz, satirBasi, tik, toplantiPaylas, TURLER } from './karar.js';
import { AD } from './ortam.js';
import { projePenceresi } from './pencere.js';

/** Projede adı geçenler: önce uygulamadaki kişiler, sonra eski katılanlar ve sorumlular; her ad bir kez */
function bilinenAdlar(p) {
  const hepsi = [...(oturum.kisiler || []).filter((k) => !k.p).map((k) => k.a), ...(p.toplantilar || []).flatMap((t) => katilanlar(p, t.id)), ...kararlar(p).flatMap(sorumlular)];
  const tek = new Map();
  for (const ad of hepsi) if (ad && !tek.has(sade(ad))) tek.set(sade(ad), ad); // ilk görülen yerinde kalır: düğmeler dokununca yer değiştirmesin
  return [...tek.values()];
}

/** Tür seçimi ve yalnız işte görünen sorumlu ile termin */
function turAlanlari(k, degisince = () => {}) {
  let tur = turu(k);
  const sorumlu = h('input', { class: 'girdi', value: k.sorumlu || '', maxLength: 80, autocomplete: 'off', placeholder: 'Ad, birden çoksa virgülle' });
  const termin = h('input', { class: 'girdi gun', type: 'date', value: k.termin || '' });
  sorumlu.setAttribute('list', 'sorumlular');
  const ek = h('div', { class: 'ek-alanlar' }, h('label', { class: 'alan' }, h('span', {}, 'Sorumlu'), sorumlu), h('label', { class: 'alan' }, h('span', {}, 'Termin'), termin));
  const sec = h('div', { class: 'tur-sec', role: 'group', 'aria-label': 'Kaydın türü' }, Object.entries(TURLER).map(([ad, yazi]) => h('button', {
    type: 'button', 'data-tur': ad, onclick: () => { tur = ad; ciz(); degisince(tur); }
  }, simge(ad === 'is' ? 'tik' : ad), yazi)));
  function ciz() {
    for (const b of sec.children) b.setAttribute('aria-pressed', String(b.dataset.tur === tur));
    ek.hidden = tur !== 'is';
  }
  ciz();
  return {
    sec, ek,
    oku: () => ({ tur, sorumlu: (tur === 'is' && sorumlu.value.trim()) || null, termin: (tur === 'is' && termin.value) || null }),
    bosalt: () => { sorumlu.value = ''; termin.value = ''; }
  };
}

/** Bilgisayarda Enter kaydeder, Shift+Enter alt satıra geçer; telefonda Enter alt satırdır, düğmeyle kaydedilir */
const enterKaydet = (fn) => (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
  if (e.ctrlKey || e.metaKey || matchMedia('(pointer: fine)').matches) { e.preventDefault(); fn(); }
};

/** Takvim yaprağı: gün ve ay */
const gunKutusu = (gun) => h('span', { class: 'yaprak', 'aria-hidden': 'true' }, h('b', {}, String(Number(gun.slice(8)))), new Date(`${gun}T12:00`).toLocaleDateString('tr-TR', { month: 'short' }));

let sonTur = 'not'; // art arda aynı tür yazılır: seçim projeden projeye de kalır

/** Toplantı kutusu. Yazılan metin cihazda taslak olarak durur, sayfa kapansa da kaybolmaz */
function toplantiKutusu(pid) {
  const TASLAK = `${AD}_taslak_${pid}`;
  let fotolar = [];
  let proje = null;
  let acilisGunu = bugun();
  const gun = h('input', { type: 'date', class: 'girdi gun', value: acilisGunu, 'aria-label': 'Toplantı tarihi', onchange: () => katilanCiz() });
  const gunTazele = () => { if (gun.value === acilisGunu && acilisGunu !== bugun()) { gun.value = acilisGunu = bugun(); katilanCiz(); } }; // sayfa ertesi güne açık kalmış olabilir

  /* Katılanlar */
  const ozet = h('span', { class: 'katilan-ozet' });
  const cipler = h('div', { class: 'cipler' });
  const yeniKisi = h('input', { class: 'girdi', maxLength: 60, autocomplete: 'off', placeholder: 'Başka kişi', 'aria-label': 'Listede olmayan katılan' });
  const katilanYaz = guvenli((degistir) => depo.projeDegistir(pid, (p) => {
    const g = gun.value || bugun();
    toplantiYaz(p, g, { katilanlar: degistir(katilanlar(p, g)).join(', ') || null });
  }));
  const kisiEkle = () => {
    const yeniler = yeniKisi.value.split(',').map((s) => s.trim()).filter(Boolean);
    yeniKisi.value = '';
    if (yeniler.length) katilanYaz((l) => [...l, ...yeniler.filter((y) => !l.some((x) => sade(x) === sade(y)))]);
  };
  yeniKisi.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); kisiEkle(); } });
  yeniKisi.addEventListener('change', kisiEkle);
  function katilanCiz() {
    if (!proje) return;
    const var_ = katilanlar(proje, gun.value || bugun());
    const secili = (ad) => var_.some((x) => sade(x) === sade(ad));
    ozet.textContent = var_.join(', ') || 'seçin';
    ozet.classList.toggle('yok', !var_.length);
    const bilinen = bilinenAdlar(proje);
    cipler.replaceChildren(...[...bilinen, ...var_.filter((ad) => !bilinen.some((b) => sade(b) === sade(ad)))].map((ad) => h('button', {
      type: 'button', class: 'cip', 'aria-pressed': String(secili(ad)),
      onclick: () => katilanYaz((l) => (l.some((x) => sade(x) === sade(ad)) ? l.filter((x) => sade(x) !== sade(ad)) : [...l, ad]))
    }, ad)));
  }

  /* Yazı, tür, fotoğraf */
  const metin = h('textarea', { class: 'girdi', 'aria-label': 'Yeni kayıt', oninput: () => { boyla(metin); localStorage.setItem(TASLAK, metin.value); } });
  metin.value = localStorage.getItem(TASLAK) || '';
  const ipucu = (tur) => { metin.placeholder = { not: 'Konuşulanı yazın', karar: 'Alınan kararı yazın', is: 'Yapılacak işi yazın' }[tur]; };
  const alan = turAlanlari({ tur: sonTur }, (tur) => { sonTur = tur; ipucu(tur); metin.focus(); });
  ipucu(sonTur);
  const serit = h('div', { class: 'yaz-foto' });
  const seritCiz = () => {
    serit.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    serit.replaceChildren(...fotolar.map((f) => h('button', { type: 'button', title: `Çıkar: ${f.name}`, 'aria-label': `Çıkar: ${f.name}`, onclick: () => { fotolar = fotolar.filter((x) => x !== f); seritCiz(); } },
      h('img', { src: URL.createObjectURL(f), alt: f.name }), h('i', {}, '×'))));
  };
  const fotoAl = (f) => { fotolar.push(...f); seritCiz(); };
  const dugme = h('button', { type: 'button', class: 'btn ana sagda', title: 'Enter' }, 'Kaydet');
  const kaydet = guvenli(async () => {
    const yazi = metin.value.trim();
    if (dugme.disabled) return;
    if (!yazi) { metin.focus(); if (fotolar.length) bildir('Fotoğraf hazır, yanına bir şey de yazın.'); return; }
    dugme.disabled = true;
    try {
      const an = simdi();
      const karar = { id: kayitKimligi(an), tarih: gun.value || bugun(), metin: yazi, ...alan.oku(), olusturma: an };
      await depo.projeDegistir(pid, (p) => p.kararlar.push(karar));
      const ekli = fotolar;
      fotolar = [];
      metin.value = '';
      alan.bosalt();
      localStorage.removeItem(TASLAK);
      boyla(metin);
      seritCiz();
      if (ekli.length) await fotoEkle(pid, ekli, karar.id);
    } finally {
      dugme.disabled = false;
    }
    if (matchMedia('(pointer: fine)').matches) metin.focus(); // telefonda klavye kaydı kapatmasın
  });
  dugme.addEventListener('click', kaydet);
  metin.addEventListener('keydown', enterKaydet(kaydet));

  const kutu = h('div', { class: 'yaz', onfocusin: gunTazele },
    h('div', { class: 'yaz-bas' }, h('label', { class: 'toplanti-gunu' }, h('strong', {}, 'Toplantı'), gun),
      h('details', { class: 'katilan' }, h('summary', {}, simge('kisi'), 'Katılanlar: ', ozet), cipler, yeniKisi)),
    alan.sec, metin, alan.ek, serit,
    h('div', { class: 'yaz-alt' }, fotoDugmeleri(fotoAl, 'Fotoğraf'), h('span', { class: 'ipucu' }, 'Enter: kaydet · Shift+Enter: alt satır'), dugme));
  return { kutu, fotoAl, gun: () => gun.value || bugun(), tazele(p) { proje = p; gunTazele(); katilanCiz(); }, boyla: () => boyla(metin) };
}

export function projeSayfasi(kok, id) {
  let parca = null;
  let duzenlenen = null;
  let vurgulanacak = null;

  function kararSatiri(p, k) {
    const ekli = fotograflar(p).filter((f) => f.kararId === k.id).reverse();
    const satir = h('div', { class: `karar tur-${turu(k)}${turu(k) === 'is' && k.yapildi ? ' bitmis' : ''}`, id: `k-${k.id}` }, satirBasi(id, k),
      h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k),
        ekli.length > 0 && h('div', { class: 'karar-foto' }, ekli.map((f) => fotoKutusu(id, f)))),
      yazabilir() && h('button', { type: 'button', class: 'simge-btn', title: 'Düzenle', 'aria-label': 'Kaydı düzenle', onclick: () => kararDuzenle(k, satir) }, simge('kalem')));
    return satir;
  }

  function kararDuzenle(k, satir) {
    if (duzenlenen) { duzenlenen.focus(); return; }
    const metin = h('textarea', { class: 'girdi', 'aria-label': 'Kayıt', oninput: () => boyla(metin) });
    metin.value = k.metin;
    const gun = h('input', { type: 'date', class: 'girdi gun', value: k.tarih, 'aria-label': 'Toplantı tarihi' });
    const alan = turAlanlari(k);
    const bitir = async () => { duzenlenen = null; await sayfa.ciz(); };
    const kaydet = guvenli(async () => {
      if (!metin.value.trim() || !gun.value) { metin.focus(); return; }
      const yeni = alan.oku();
      if (k.tur === undefined && yeni.tur === 'is') delete yeni.tur; // eski kayıt zaten iş sayılır
      await kararYaz(id, k.id, { metin: metin.value.trim(), tarih: gun.value, ...yeni });
      await bitir();
    });
    const sil = guvenli(async () => {
      await kararYaz(id, k.id, { silindi: true });
      await bitir();
      bildir('Kayıt silindi', { dugme: 'Geri al', tikla: guvenli(() => kararYaz(id, k.id, { silindi: false })), sure: 8000 });
    });
    duzenlenen = metin;
    satir.className = 'karar yazilan';
    satir.replaceChildren(alan.sec, metin, alan.ek, h('div', { class: 'yaz-alt' }, h('label', { class: 'toplanti-gunu' }, 'Toplantı', gun),
      fotoDugmeleri(guvenli((f) => fotoEkle(id, f, k.id))),
      h('button', { type: 'button', class: 'btn sade tehlike', onclick: sil }, 'Sil'),
      h('button', { type: 'button', class: 'btn sagda', onclick: guvenli(bitir) }, 'Vazgeç'),
      h('button', { type: 'button', class: 'btn ana', onclick: kaydet }, 'Kaydet')));
    metin.addEventListener('keydown', enterKaydet(kaydet));
    boyla(metin);
    metin.focus();
  }

  /** Toplantının başında bakılır: önceki toplantılardan kalan işler */
  function kalanCiz(p) {
    const gun = parca.kutu ? parca.kutu.gun() : bugun();
    const kalan = acikIsler([p]).flatMap((g) => g.kararlar).filter((k) => k.tarih < gun);
    const geciken = kalan.filter((k) => gecikti(k, bugun())).length;
    parca.kalan.hidden = !kalan.length;
    parca.kalan.replaceChildren(
      h('summary', {}, simge('saat'), 'Önceki toplantılardan açık işler ', h('b', {}, String(kalan.length)), geciken > 0 && h('span', { class: 'gec' }, `${geciken} gecikmiş`)),
      ...kalan.map((k) => h('div', { class: 'karar is' }, tik(id, k, true), h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k, { toplanti: true })))));
  }

  /** Kapak değişmedikçe aynı kutu kalır, her çizimde yanıp sönmesin */
  let kapak = null;
  function kapakResmi(p) {
    const f = kapakFotosu(p);
    if (!f) return '';
    if (!kapak || kapak.id !== f.id) kapak = { id: f.id, kutu: resimKoy(h('a', { class: 'proje-kapak', href: `#/p/${id}/f/${f.id}`, 'aria-label': 'Kapak fotoğrafını aç' }), id, f) };
    return kapak.kutu;
  }

  function kur() {
    const ekle = guvenli((dosyalar) => fotoEkle(id, dosyalar));
    const bas = h('div', { class: 'proje-bas' });
    const toplantilar = h('div');
    const izgara = h('div');
    const fotoSayi = h('span');
    const oneriler = h('datalist', { id: 'sorumlular' });
    const kalan = h('details', { class: 'kalan', hidden: true });
    const iki = h('div', { class: 'iki' });
    const sekmeler = h('div', { class: 'sekmeler', role: 'tablist' });
    const sekme = (ad) => {
      iki.dataset.sekme = ad;
      for (const b of sekmeler.children) b.setAttribute('aria-selected', String(b.dataset.ad === ad));
    };
    for (const ad of ['kararlar', 'fotograflar']) sekmeler.append(h('button', { type: 'button', role: 'tab', 'data-ad': ad, onclick: () => sekme(ad) }));
    sekme('kararlar');
    const kutu = yazabilir() ? toplantiKutusu(id) : null;
    if (kutu) kutu.kutu.querySelector('.gun').addEventListener('change', guvenli(() => sayfa.ciz()));
    iki.append(
      h('section', { class: 'karar-bolum', 'aria-label': 'Toplantılar' }, kalan, kutu ? kutu.kutu : '', toplantilar),
      h('section', { class: 'foto-bolum', 'aria-label': 'Fotoğraflar' }, h('div', { class: 'bolum-bas' }, h('h2', {}, 'Fotoğraflar', fotoSayi), yazabilir() && fotoDugmeleri(ekle, 'Ekle')), izgara));
    kok.replaceChildren(bas, sekmeler, iki, oneriler);
    if (kutu) kutu.boyla();
    sayfa.birak = kutu ? ekle : null;
    // Yazarken yapıştırılan fotoğraf yazılan kayda eklenir
    sayfa.yapistir = kutu ? (f) => (kutu.kutu.contains(document.activeElement) ? kutu.fotoAl(f) : ekle(f)) : null;
    return { bas, sekmeler, sekme, toplantilar, izgara, fotoSayi, oneriler, kalan, kutu };
  }

  const sayfa = {
    anahtar: id,
    baslik: 'Dolfin Proje',
    birak: null,
    yapistir: null,
    /** Bağlantıyla gelinen kayıt: görünür yere kaydırılır */
    vurgula(kararId) { vurgulanacak = kararId; },
    async ciz() {
      const p = await depo.proje(id);
      if (sayfa.kapandi) return;
      if (!p) {
        parca = null;
        sayfa.birak = sayfa.yapistir = null;
        kok.replaceChildren(h('div', { class: 'bos' }, ilkEsitleme()
          ? 'Proje alınıyor…'
          : [h('strong', {}, 'Proje bulunamadı'), 'Silinmiş ya da bu cihaza henüz gelmemiş olabilir.', h('br'), h('a', { class: 'btn', href: '#/' }, 'Projelere dön')]));
        return;
      }
      parca ||= kur();
      sayfa.baslik = `${p.seriNo} ${p.model} · Dolfin Proje`;
      parca.bas.replaceChildren(
        h('a', { class: 'simge-btn geri', href: '#/', title: 'Projeler', 'aria-label': 'Projelere dön' }, simge('geri')),
        kapakResmi(p),
        h('div', { class: 'proje-ad' }, h('h1', {}, p.seriNo), h('p', {}, h('strong', {}, p.firma), h('span', { class: 'cizgi' }, p.model), p.bitti && h('span', { class: 'rozet' }, 'Tamamlandı'))),
        h('div', { class: 'proje-sayi' }, [[toplantiGunleri(p).length, 'toplantı'], [p.bitti ? 0 : kararlar(p).filter(acikMi).length, 'açık iş'], [fotograflar(p).length, 'fotoğraf']].map(([n, yazi]) => h('div', {}, h('b', {}, String(n)), yazi))),
        yazabilir() ? h('button', { type: 'button', class: 'simge-btn duzenle', title: 'Proje bilgilerini düzenle', 'aria-label': 'Proje bilgilerini düzenle', onclick: () => projePenceresi(p) }, simge('kalem')) : '');
      const liste = kararlar(p);
      const fotolar = fotograflar(p);
      parca.fotoSayi.textContent = fotolar.length || '';
      parca.sekmeler.children[0].textContent = 'Toplantı';
      parca.sekmeler.children[1].textContent = `Fotoğraflar ${fotolar.length || ''}`;
      parca.oneriler.replaceChildren(...bilinenAdlar(p).map((value) => h('option', { value })));
      if (parca.kutu) parca.kutu.tazele(p);
      kalanCiz(p);
      parca.izgara.className = fotolar.length ? 'fotolar' : 'birak';
      parca.izgara.replaceChildren(...(fotolar.length ? fotolar.map((f) => fotoKutusu(id, f))
        : [yazabilir() ? 'Fotoğraflar orijinal kalitesinde saklanır. Ekleyin, sürükleyip bırakın ya da yapıştırın.' : 'Henüz fotoğraf yok.']));
      // Bir kayıt düzenlenirken başka cihazdan gelen değişiklik yazılanı silmesin
      if (duzenlenen && duzenlenen.isConnected) return;
      duzenlenen = null;
      const gunler = toplantiGunleri(p);
      // Son yazılan üstte, kutunun hemen altında; tutanakta ve paylaşımda yazılış sırası
      parca.toplantilar.replaceChildren(...(gunler.length ? gunler.map((gun) => h('section', { class: 'toplanti' },
        h('div', { class: 'toplanti-bas' }, gunKutusu(gun), h('div', {}, h('h3', {}, gunYaz(gun)), katilanlar(p, gun).length > 0 && h('div', { class: 'gelenler' }, avatarlar(katilanlar(p, gun), 5), h('p', {}, katilanlar(p, gun).join(', ')))),
          h('button', { type: 'button', class: 'simge-btn', title: 'Paylaş', 'aria-label': `Paylaş: ${gunYaz(gun)}`, onclick: guvenli(() => toplantiPaylas(p, gun)) }, simge('paylas')),
          h('a', { class: 'btn', href: `#/p/${id}/t/${gun}`, title: 'Yazdırılabilir tutanak' }, simge('yazdir'), 'Tutanak')),
        liste.filter((k) => k.tarih === gun).reverse().map((k) => kararSatiri(p, k))))
        : [h('div', { class: 'bos' }, h('strong', {}, 'Henüz toplantı yok'), yazabilir() ? 'Yukarıya yazdığınız her satır buraya eklenir.' : 'Toplantıda yazılanlar burada görünür.')]));
      const hedef = vurgulanacak && document.getElementById(`k-${vurgulanacak}`);
      if (hedef) {
        vurgulanacak = null;
        parca.sekme('kararlar');
        hedef.classList.add('vurgu');
        hedef.scrollIntoView({ block: 'center' });
      }
    }
  };
  return sayfa;
}
