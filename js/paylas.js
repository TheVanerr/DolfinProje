/* Başka uygulamadan (ör. galeri) "Paylaş → Dolfin Proje": sw.js dosyaları bekletir, bu sayfa hangi projeye gideceğini sorar */

import { h } from './arac.js';
import { sonHareket } from './cekirdek.js';
import { bildir, depo, guvenli, yazabilir } from './baglam.js';
import { fotoEkle } from './fotolar.js';

const KUTU = 'dolfinproje-paylas'; // sw.js ile aynı

async function gelenler() {
  const o = await caches.open(KUTU);
  return Promise.all((await o.keys()).map(async (k) => {
    const y = await o.match(k);
    return new File([await y.blob()], decodeURIComponent(y.headers.get('X-Ad') || 'fotograf.jpg'), { type: y.headers.get('Content-Type') || '' });
  }));
}

export function paylasSayfasi(kok) {
  const sayfa = {
    anahtar: 'paylas',
    baslik: 'Fotoğraf ekle · Dolfin Proje',
    async ciz() {
      const dosyalar = await gelenler();
      const projeler = (await depo.projeler()).filter((p) => !p.bitti).sort((a, b) => sonHareket(b).localeCompare(sonHareket(a)));
      if (sayfa.kapandi) return;
      const ekle = (p) => guvenli(async () => {
        for (const b of kok.querySelectorAll('button')) b.disabled = true;
        await fotoEkle(p.id, dosyalar);
        await caches.delete(KUTU); // önce kaydedilir: yarıda kalırsa fotoğraf kaybolmasın
        location.replace(`#/p/${p.id}`);
      });
      const vazgec = async () => { await caches.delete(KUTU); location.replace('#/'); };
      if (!dosyalar.length || !yazabilir()) {
        if (dosyalar.length) bildir('Fotoğraf eklemek için yazma yetkisi gerekir.', { hata: true });
        await vazgec();
        return;
      }
      kok.replaceChildren(
        h('div', { class: 'sayfa-bas' }, h('div', {}, h('h1', {}, `${dosyalar.length} fotoğraf`), h('p', {}, projeler.length ? 'Hangi projeye eklensin?' : 'Önce bir proje açın, sonra yeniden paylaşın.')), h('button', { type: 'button', class: 'btn', onclick: vazgec }, 'Vazgeç')),
        h('div', { class: 'secenekler' }, projeler.map((p) => h('button', { type: 'button', class: 'secenek', onclick: ekle(p) }, h('strong', {}, p.seriNo), h('span', {}, `${p.firma} · ${p.model}`)))));
    }
  };
  return sayfa;
}
