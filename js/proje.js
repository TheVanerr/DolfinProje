/* Proje sayfası: toplantı kararları ve fotoğraflar */

import { boyla, bugun, gunYaz, h, simge } from './arac.js';
import { fotograflar, kararlar, kayitKimligi, simdi } from './cekirdek.js';
import { bildir, depo, guvenli, ilkEsitleme, oturum, yazabilir } from './baglam.js';
import { fotoDugmeleri, fotoEkle, fotoKutusu } from './fotolar.js';
import { kararBilgisi, kararYaz, tik, toplantiPaylas } from './karar.js';
import { projePenceresi } from './pencere.js';

/** Sorumlu ve termin alanları. oku() boş alanları null verir */
function ekAlanlar(k = {}) {
  const sorumlu = h('input', { class: 'girdi', value: k.sorumlu || '', maxLength: 80, autocomplete: 'off', placeholder: 'Ad, birden çoksa virgülle' });
  const termin = h('input', { class: 'girdi gun', type: 'date', value: k.termin || '' });
  sorumlu.setAttribute('list', 'sorumlular');
  return {
    kutu: h('div', { class: 'ek-alanlar' }, h('label', { class: 'alan' }, h('span', {}, 'Sorumlu'), sorumlu), h('label', { class: 'alan' }, h('span', {}, 'Termin'), termin)),
    oku: () => ({ sorumlu: sorumlu.value.trim() || null, termin: termin.value || null }),
    bosalt: () => { sorumlu.value = ''; termin.value = ''; }
  };
}

const toplantiGunu = (gun) => h('label', { class: 'toplanti-gunu' }, 'Toplantı', gun);
const ctrlEnter = (fn) => (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) fn(); };

/** Yeni karar kutusu. Yazılan metin cihazda taslak olarak durur, sayfa kapansa da kaybolmaz */
function kararKutusu(pid) {
  const TASLAK = `dolfinproje_taslak_${pid}`;
  let fotolar = [];
  const metin = h('textarea', { class: 'girdi', placeholder: 'Alınan kararı yazın', 'aria-label': 'Yeni karar', oninput: () => { boyla(metin); localStorage.setItem(TASLAK, metin.value); } });
  metin.value = localStorage.getItem(TASLAK) || '';
  let acilisGunu = bugun();
  const gun = h('input', { type: 'date', class: 'girdi gun', value: acilisGunu, 'aria-label': 'Toplantı tarihi' });
  const gunTazele = () => { if (gun.value === acilisGunu) gun.value = acilisGunu = bugun(); }; // sayfa ertesi güne açık kalmış olabilir
  const ek = ekAlanlar();
  ek.kutu.hidden = true;
  const ekBtn = h('button', { type: 'button', class: 'btn sade', 'aria-expanded': 'false', onclick: () => {
    ek.kutu.hidden = !ek.kutu.hidden;
    ekBtn.setAttribute('aria-expanded', String(!ek.kutu.hidden));
    if (ek.kutu.hidden) ek.bosalt(); else ek.kutu.querySelector('input').focus();
  } }, 'Sorumlu ve termin');
  const serit = h('div', { class: 'yaz-foto' });
  const seritCiz = () => {
    serit.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    serit.replaceChildren(...fotolar.map((f) => h('button', { type: 'button', title: `Çıkar: ${f.name}`, 'aria-label': `Çıkar: ${f.name}`, onclick: () => { fotolar = fotolar.filter((x) => x !== f); seritCiz(); } },
      h('img', { src: URL.createObjectURL(f), alt: f.name }), h('i', {}, '×'))));
  };
  const dugme = h('button', { type: 'button', class: 'btn ana sagda', title: 'Ctrl+Enter' }, 'Kararı kaydet');
  const kaydet = guvenli(async () => {
    const yazi = metin.value.trim();
    if (dugme.disabled) return;
    if (!yazi) { metin.focus(); if (fotolar.length) bildir('Fotoğraf hazır, kararı da yazın.'); return; }
    dugme.disabled = true;
    try {
      const an = simdi();
      const karar = { id: kayitKimligi(an), tarih: gun.value || bugun(), metin: yazi, ...ek.oku(), olusturma: an };
      await depo.projeDegistir(pid, (p) => p.kararlar.push(karar));
      const ekli = fotolar;
      fotolar = [];
      metin.value = '';
      ek.bosalt();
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
  metin.addEventListener('keydown', ctrlEnter(kaydet));
  return h('div', { class: 'yaz', onfocusin: gunTazele }, metin, ek.kutu, serit, h('div', { class: 'yaz-alt' }, toplantiGunu(gun), fotoDugmeleri((f) => { fotolar.push(...f); seritCiz(); }), ekBtn, dugme));
}

export function projeSayfasi(kok, id) {
  let parca = null;
  let duzenlenen = null;
  let vurgulanacak = null;

  function kararSatiri(p, k) {
    const ekli = fotograflar(p).filter((f) => f.kararId === k.id).reverse();
    const satir = h('div', { class: `karar${k.yapildi ? ' bitmis' : ''}`, id: `k-${k.id}` }, tik(id, k),
      h('div', {}, h('div', { class: 'karar-metin' }, k.metin), kararBilgisi(k),
        ekli.length > 0 && h('div', { class: 'karar-foto' }, ekli.map((f) => fotoKutusu(id, f)))),
      yazabilir() && h('button', { type: 'button', class: 'simge-btn', title: 'Düzenle', 'aria-label': 'Kararı düzenle', onclick: () => kararDuzenle(k, satir) }, simge('kalem')));
    return satir;
  }

  function kararDuzenle(k, satir) {
    if (duzenlenen) { duzenlenen.focus(); return; }
    const metin = h('textarea', { class: 'girdi', 'aria-label': 'Karar', oninput: () => boyla(metin) });
    metin.value = k.metin;
    const gun = h('input', { type: 'date', class: 'girdi gun', value: k.tarih, 'aria-label': 'Toplantı tarihi' });
    const ek = ekAlanlar(k);
    const bitir = async () => { duzenlenen = null; await sayfa.ciz(); };
    const kaydet = guvenli(async () => {
      if (!metin.value.trim() || !gun.value) { metin.focus(); return; }
      await kararYaz(id, k.id, { metin: metin.value.trim(), tarih: gun.value, ...ek.oku() });
      await bitir();
    });
    const sil = guvenli(async () => {
      await kararYaz(id, k.id, { silindi: true });
      await bitir();
      bildir('Karar silindi', { dugme: 'Geri al', tikla: guvenli(() => kararYaz(id, k.id, { silindi: false })), sure: 8000 });
    });
    duzenlenen = metin;
    satir.className = 'karar yazilan';
    satir.replaceChildren(metin, ek.kutu, h('div', { class: 'yaz-alt' }, toplantiGunu(gun),
      h('button', { type: 'button', class: 'btn sade tehlike', onclick: sil }, 'Sil'),
      h('button', { type: 'button', class: 'btn sagda', onclick: guvenli(bitir) }, 'Vazgeç'),
      h('button', { type: 'button', class: 'btn ana', onclick: kaydet }, 'Kaydet')));
    metin.addEventListener('keydown', ctrlEnter(kaydet));
    boyla(metin);
    metin.focus();
  }

  function kur() {
    const ekle = guvenli((dosyalar) => fotoEkle(id, dosyalar));
    const bas = h('div', { class: 'proje-bas' });
    const toplantilar = h('div');
    const izgara = h('div');
    const kararSayi = h('span');
    const fotoSayi = h('span');
    const oneriler = h('datalist', { id: 'sorumlular' });
    const iki = h('div', { class: 'iki' });
    const sekmeler = h('div', { class: 'sekmeler', role: 'tablist' });
    const sekme = (ad) => {
      iki.dataset.sekme = ad;
      for (const b of sekmeler.children) b.setAttribute('aria-selected', String(b.dataset.ad === ad));
    };
    for (const ad of ['kararlar', 'fotograflar']) sekmeler.append(h('button', { type: 'button', role: 'tab', 'data-ad': ad, onclick: () => sekme(ad) }));
    sekme('kararlar');
    const kutu = yazabilir() && kararKutusu(id);
    iki.append(
      h('section', { class: 'karar-bolum', 'aria-label': 'Kararlar' }, h('div', { class: 'bolum-bas' }, h('h2', {}, 'Kararlar', kararSayi)), kutu || '', toplantilar),
      h('section', { class: 'foto-bolum', 'aria-label': 'Fotoğraflar' }, h('div', { class: 'bolum-bas' }, h('h2', {}, 'Fotoğraflar', fotoSayi), yazabilir() && fotoDugmeleri(ekle, 'Ekle')), izgara));
    kok.replaceChildren(bas, sekmeler, iki, oneriler);
    if (kutu) boyla(kutu.querySelector('textarea'));
    sayfa.birak = yazabilir() ? ekle : null;
    return { bas, sekmeler, sekme, toplantilar, izgara, kararSayi, fotoSayi, oneriler };
  }

  const sayfa = {
    anahtar: id,
    baslik: 'Dolfin Proje',
    birak: null,
    /** Bağlantıyla gelinen karar: görünür yere kaydırılır */
    vurgula(kararId) { vurgulanacak = kararId; },
    async ciz() {
      const p = await depo.proje(id);
      if (sayfa.kapandi) return;
      if (!p) {
        parca = null;
        sayfa.birak = null;
        kok.replaceChildren(h('div', { class: 'bos' }, ilkEsitleme()
          ? 'Proje alınıyor…'
          : [h('strong', {}, 'Proje bulunamadı'), 'Silinmiş ya da bu cihaza henüz gelmemiş olabilir.', h('br'), h('a', { class: 'btn', href: '#/' }, 'Projelere dön')]));
        return;
      }
      parca ||= kur();
      sayfa.baslik = `${p.seriNo} ${p.model} · Dolfin Proje`;
      parca.bas.replaceChildren(
        h('a', { class: 'simge-btn geri', href: '#/', title: 'Projeler', 'aria-label': 'Projelere dön' }, simge('geri')),
        h('div', {}, h('h1', {}, p.seriNo, p.bitti && h('span', { class: 'rozet' }, 'Tamamlandı')), h('p', {}, `${p.firma} · ${p.model}`)),
        yazabilir() ? h('button', { type: 'button', class: 'simge-btn duzenle', title: 'Proje bilgilerini düzenle', 'aria-label': 'Proje bilgilerini düzenle', onclick: () => projePenceresi(p) }, simge('kalem')) : '');
      const liste = kararlar(p);
      const fotolar = fotograflar(p);
      parca.kararSayi.textContent = liste.length || '';
      parca.fotoSayi.textContent = fotolar.length || '';
      parca.sekmeler.children[0].textContent = `Kararlar ${liste.length || ''}`;
      parca.sekmeler.children[1].textContent = `Fotoğraflar ${fotolar.length || ''}`;
      const adlar = new Set([...(oturum.kisiler || []).filter((k) => !k.p).map((k) => k.a), ...liste.map((k) => k.sorumlu)].filter(Boolean));
      parca.oneriler.replaceChildren(...[...adlar].map((value) => h('option', { value })));
      parca.izgara.className = fotolar.length ? 'fotolar' : 'birak';
      parca.izgara.replaceChildren(...(fotolar.length ? fotolar.map((f) => fotoKutusu(id, f))
        : [yazabilir() ? 'Fotoğraflar orijinal kalitesinde saklanır. Ekleyin, sürükleyip bırakın ya da yapıştırın.' : 'Henüz fotoğraf yok.']));
      // Bir karar düzenlenirken başka cihazdan gelen değişiklik yazılanı silmesin
      if (duzenlenen && duzenlenen.isConnected) return;
      duzenlenen = null;
      const gunler = [...new Set(liste.map((k) => k.tarih))];
      parca.toplantilar.replaceChildren(...gunler.map((gun) => h('section', { class: 'toplanti' },
        h('h3', {}, gunYaz(gun), h('button', { type: 'button', class: 'simge-btn', title: 'Bu toplantının kararlarını paylaş', 'aria-label': `Paylaş: ${gunYaz(gun)}`, onclick: guvenli(() => toplantiPaylas(p, gun)) }, simge('paylas'))),
        liste.filter((k) => k.tarih === gun).map((k) => kararSatiri(p, k)))));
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
