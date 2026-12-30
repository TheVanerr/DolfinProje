/* Fotoğraf: seçilen dosyanın baytları değiştirilmeden saklanır (tuvalden geçmez, sıkıştırılmaz, EXIF'i durur).
   Listelerde gösterilen küçük resim ayrı bir dosyadır. */

import { h, simge, tarihSaat, boyutYaz } from './arac.js';

export const EN_BUYUK = 100 * 1024 * 1024;
const KUCUK_KENAR = 640;
const UZANTI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif', 'image/avif': 'avif', 'image/bmp': 'bmp', 'image/tiff': 'tif' };
const TIP = { ...Object.fromEntries(Object.entries(UZANTI).map(([t, u]) => [u, t])), jpeg: 'image/jpeg', tiff: 'image/tiff' };

/** @returns { tip, uzanti }; fotoğraf değilse null. Windows HEIC'in türünü boş verir, uzantıya bakılır */
export function fotoTuru(dosya) {
  const uzanti = (dosya.name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
  const tip = UZANTI[dosya.type] ? dosya.type : TIP[uzanti];
  return tip ? { tip, uzanti: UZANTI[tip] } : null;
}

/** Onaya gönderilebilen dosya: fotoğraf türleri ve PDF */
export const pdfMi = (kayit) => kayit.uzanti === 'pdf';
export const tasarimTuru = (dosya) => (dosya.type === 'application/pdf' || /\.pdf$/i.test(dosya.name) ? { tip: 'application/pdf', uzanti: 'pdf' } : fotoTuru(dosya));

/** Küçük resim ve ölçüler; tarayıcı bu türü açamıyorsa (ör. Windows'ta HEIC) null, orijinal yine saklanır */
export async function kucukResim(dosya) {
  const adres = URL.createObjectURL(dosya);
  try {
    const img = new Image();
    img.src = adres;
    await img.decode();
    const en = img.naturalWidth;
    const boy = img.naturalHeight;
    const oran = Math.min(1, KUCUK_KENAR / Math.max(en, boy));
    const t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(en * oran));
    t.height = Math.max(1, Math.round(boy * oran));
    const c = t.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, t.width, t.height);
    c.drawImage(img, 0, 0, t.width, t.height);
    const blob = await new Promise((r) => t.toBlob(r, 'image/jpeg', 0.82));
    return blob ? { veri: await blob.arrayBuffer(), en, boy } : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(adres);
  }
}

/** Tam ekran bakıcı: orijinali indirir, inene kadar küçük resim görünür */
export function bakiciKur(kok, { kucukAdres, orijinal, kapat, git, indir, sil, kapakYap, yazabilir }) {
  let acik = null;
  let adres = null;
  const g = { o: 1, x: 0, y: 0 };
  const parmak = new Map();
  let basla = null;
  let sonDokunus = 0;

  const img = h('img', { alt: '', draggable: false });
  const not = h('div', { class: 'sahne-not' });
  const onceki = h('button', { type: 'button', class: 'simge-btn ok onceki', 'aria-label': 'Önceki fotoğraf', onclick: () => komsu(-1) }, simge('geri'));
  const sonraki = h('button', { type: 'button', class: 'simge-btn ok sonraki', 'aria-label': 'Sonraki fotoğraf', onclick: () => komsu(1) }, simge('ileri'));
  const sahne = h('div', { class: 'sahne' }, img, not, onceki, sonraki);
  const ad = h('strong');
  const bilgi = h('span');
  const kapakBtn = h('button', { type: 'button', class: 'simge-btn', title: 'Proje kapağı yap', 'aria-label': 'Proje kapağı yap', onclick: () => kapakYap(acik.foto) }, simge('yildiz'));
  const silBtn = h('button', { type: 'button', class: 'simge-btn', title: 'Sil', 'aria-label': 'Fotoğrafı sil', onclick: () => sil(acik.foto) }, simge('sil'));
  kok.append(
    h('div', { class: 'bakici-ust' },
      h('button', { type: 'button', class: 'simge-btn', title: 'Kapat (Esc)', 'aria-label': 'Kapat', onclick: () => kapat() }, simge('kapat')),
      h('div', { class: 'bakici-bilgi' }, ad, bilgi),
      kapakBtn,
      h('button', { type: 'button', class: 'simge-btn', title: 'Orijinali indir', 'aria-label': 'Orijinali indir', onclick: () => indir(acik.foto) }, simge('indir')),
      silBtn),
    sahne);

  const notYaz = (metin) => { not.textContent = metin || ''; not.hidden = !metin; };
  function uygula() {
    const r = sahne.getBoundingClientRect();
    g.x = Math.min(0, Math.max(r.width * (1 - g.o), g.x));
    g.y = Math.min(0, Math.max(r.height * (1 - g.o), g.y));
    img.style.transform = `translate(${g.x}px, ${g.y}px) scale(${g.o})`;
  }
  /** Fotoğrafın bir pikseli ekranın bir pikseli olduğunda ölçek */
  function gercekOlcek() {
    const r = sahne.getBoundingClientRect();
    const sigan = Math.min(r.width / (img.naturalWidth || 1), r.height / (img.naturalHeight || 1));
    return 1 / (sigan * devicePixelRatio);
  }
  function yakinlastir(olcek, px, py) {
    const r = sahne.getBoundingClientRect();
    const yeni = Math.min(Math.max(4, gercekOlcek() * 3), Math.max(1, olcek));
    const x = px - r.left;
    const y = py - r.top;
    g.x = x - ((x - g.x) * yeni) / g.o;
    g.y = y - ((y - g.y) * yeni) / g.o;
    g.o = yeni;
    uygula();
  }
  const sifirla = () => { g.o = 1; g.x = 0; g.y = 0; uygula(); };
  const ciftTik = (x, y) => (g.o > 1.01 ? sifirla() : yakinlastir(Math.max(2, gercekOlcek()), x, y));

  function komsu(yon) {
    const i = acik.liste.findIndex((f) => f.id === acik.foto.id) + yon;
    if (acik.liste[i]) git(acik.liste[i]);
  }

  sahne.addEventListener('wheel', (e) => { e.preventDefault(); yakinlastir(g.o * Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
  sahne.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    sahne.setPointerCapture(e.pointerId);
    parmak.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (parmak.size === 1) basla = { x: e.clientX, y: e.clientY, cok: false };
    else if (basla) basla.cok = true;
  });
  sahne.addEventListener('pointermove', (e) => {
    const p = parmak.get(e.pointerId);
    if (!p) return;
    const [a, b] = [...parmak.values()];
    const once = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, u: Math.hypot(a.x - b.x, a.y - b.y) } : { ...p };
    p.x = e.clientX;
    p.y = e.clientY;
    const simdi = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, u: Math.hypot(a.x - b.x, a.y - b.y) } : p;
    g.x += simdi.x - once.x;
    g.y += simdi.y - once.y;
    if (b && once.u) yakinlastir((g.o * simdi.u) / once.u, simdi.x, simdi.y);
    else uygula();
  });
  const birak = (e) => {
    if (!parmak.delete(e.pointerId) || parmak.size || !basla) return;
    const dx = e.clientX - basla.x;
    const dy = e.clientY - basla.y;
    const tek = !basla.cok && e.type === 'pointerup';
    basla = null;
    if (!tek) return;
    if (g.o <= 1.01 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { komsu(dx < 0 ? 1 : -1); return; }
    if (Math.hypot(dx, dy) > 10) return;
    if (e.timeStamp - sonDokunus < 320) { sonDokunus = 0; ciftTik(e.clientX, e.clientY); } else sonDokunus = e.timeStamp;
  };
  sahne.addEventListener('pointerup', birak);
  sahne.addEventListener('pointercancel', birak);
  addEventListener('resize', () => { if (acik) uygula(); });
  addEventListener('keydown', (e) => {
    if (!acik || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') kapat();
    else if (e.key === 'ArrowLeft') komsu(-1);
    else if (e.key === 'ArrowRight') komsu(1);
  });

  function temizle() {
    if (adres) URL.revokeObjectURL(adres);
    adres = null;
    img.removeAttribute('src');
  }

  return {
    async goster(foto, liste, kapakMi) {
      const ayni = acik && acik.foto.id === foto.id;
      acik = { foto, liste };
      kok.hidden = false;
      document.body.style.overflow = 'hidden';
      const i = liste.findIndex((f) => f.id === foto.id);
      onceki.hidden = i <= 0;
      sonraki.hidden = i >= liste.length - 1;
      ad.textContent = foto.ad || tarihSaat(foto.olusturma);
      bilgi.textContent = [tarihSaat(foto.olusturma), boyutYaz(foto.boyut), foto.en && `${foto.en} × ${foto.boy}`].filter(Boolean).join(' · ');
      kapakBtn.style.color = kapakMi ? 'var(--warn)' : '';
      kapakBtn.hidden = silBtn.hidden = !yazabilir() || !!foto.surum; // onaya gönderilen dosya buradan değişmez
      if (ayni) return;
      temizle();
      sifirla();
      const hala = () => acik && acik.foto.id === foto.id;
      notYaz('Orijinal açılıyor…');
      kucukAdres(foto).then((k) => { if (k && hala() && !adres) img.src = k; }).catch(() => {});
      try {
        const veri = await orijinal(foto, (oran) => { if (hala()) notYaz(`Orijinal açılıyor… %${Math.round(oran * 100)}`); });
        if (!hala()) return;
        if (!veri) { notYaz('Orijinal, eklendiği cihazdan henüz gönderilmedi.'); return; }
        const yeni = URL.createObjectURL(new Blob([veri], { type: foto.tip }));
        const deneme = new Image();
        deneme.src = yeni;
        try { await deneme.decode(); } catch {
          URL.revokeObjectURL(yeni);
          if (hala()) notYaz(`Bu tarayıcı ${foto.uzanti.toUpperCase()} dosyasını gösteremiyor. Orijinali indirip açabilirsiniz.`);
          return;
        }
        if (!hala()) { URL.revokeObjectURL(yeni); return; }
        adres = yeni;
        img.src = yeni;
        notYaz('');
      } catch (e) {
        if (hala()) notYaz(e.message);
      }
    },
    gizle() {
      if (!acik) return;
      acik = null;
      temizle();
      kok.hidden = true;
      document.body.style.overflow = '';
    }
  };
}
