/* Toplantı tutanağı (#/p/<proje>/t/<gün>): Dolfin başlıklı, yazdırılan ya da PDF olarak kaydedilen sayfa */

import { bugun, h, kisaGun, simge } from './arac.js';
import { fotograflar, gecikti, katilanlar } from './cekirdek.js';
import { depo, guvenli, ilkEsitleme } from './baglam.js';
import { fotoGunu, fotoSilDugmesi, kucukAdres } from './fotolar.js';
import { toplantiPaylas, toplantiZamani, tutanakBolumleri } from './karar.js';

export function tutanakSayfasi(kok, pid, gun) {
  const bekleyen = new Set(); // resimler inmeden yazdırılmasın
  function resim(f) {
    const kutu = h('span', { class: 't-foto' }, f.ad);
    const is = kucukAdres(pid, f).catch(() => null).then(async (a) => {
      if (!a) return;
      const img = h('img', { src: a, alt: f.ad });
      await img.decode().catch(() => {});
      kutu.replaceChildren(img);
    });
    bekleyen.add(is);
    is.finally(() => bekleyen.delete(is));
    return h('div', { class: 'foto-kutu' }, kutu, fotoSilDugmesi(pid, f));
  }
  const resimler = (l) => l.length > 0 && h('div', { class: 't-fotolar' }, l.map(resim));

  const sayfa = {
    anahtar: `${pid}/${gun}`,
    baslik: 'Toplantı tutanağı',
    async ciz() {
      const p = await depo.proje(pid);
      if (sayfa.kapandi) return;
      if (!p) {
        kok.replaceChildren(h('div', { class: 'bos' }, ilkEsitleme() ? 'Tutanak alınıyor…' : [h('strong', {}, 'Proje bulunamadı'), h('a', { class: 'btn', href: '#/' }, 'Projelere dön')]));
        return;
      }
      sayfa.baslik = `Tutanak ${p.seriNo} ${gun}`; // PDF'in dosya adı da bu olur
      const fotolar = fotograflar(p).reverse();
      const ekli = (k) => fotolar.filter((f) => f.kararId === k.id);
      const serbest = fotolar.filter((f) => !f.kararId && fotoGunu(f) === gun);
      const kisiler = katilanlar(p, gun);
      const bolumler = tutanakBolumleri(p, gun);
      const metin = (k) => h('div', { class: 't-metin' }, k.metin, resimler(ekli(k)));
      const durum = (k) => (k.yapildi ? 'Yapıldı' : gecikti(k, bugun()) ? 'Gecikti' : 'Açık');
      const isler = (l) => h('table', {},
        h('thead', {}, h('tr', {}, ['', 'İş', 'Sorumlu', 'Termin', 'Durum'].map((s) => h('th', {}, s)))),
        h('tbody', {}, l.map((k, i) => h('tr', {}, h('td', {}, `${i + 1}.`), h('td', {}, metin(k)), h('td', {}, k.sorumlu || '–'), h('td', {}, k.termin ? kisaGun(k.termin) : '–'), h('td', {}, durum(k))))));
      const yazdir = guvenli(async () => { await Promise.all([...bekleyen]); print(); });
      kok.replaceChildren(
        h('div', { class: 't-arac arac-kart' },
          h('a', { class: 'btn sade', href: `#/p/${pid}` }, simge('geri'), 'Proje'),
          h('button', { type: 'button', class: 'btn sagda', onclick: guvenli(() => toplantiPaylas(p, gun)) }, simge('paylas'), 'Paylaş'),
          h('button', { type: 'button', class: 'btn ana', onclick: yazdir }, simge('yazdir'), 'Yazdır / PDF')),
        h('article', { class: 'tutanak' },
          h('header', {}, h('img', { src: 'assets/dolfin.png', alt: 'Dolfin' }), h('div', {}, h('h1', {}, 'Toplantı Tutanağı'), h('p', {}, toplantiZamani(p, gun)))),
          h('dl', {}, [['Seri no', p.seriNo], ['Firma', p.firma], ['Makine modeli', p.model], ['Katılanlar', kisiler.join(', ')]]
            .filter(([, v]) => v).map(([ad, v]) => h('div', {}, h('dt', {}, ad), h('dd', {}, v)))),
          bolumler.map(({ tur, baslik, kayitlar }) => h('section', {}, h('h2', {}, baslik), tur === 'is' ? isler(kayitlar) : h('ol', {}, kayitlar.map((k) => h('li', {}, metin(k)))))),
          !bolumler.length && h('p', { class: 'bos' }, 'Bu toplantıda kayıt yok.'),
          serbest.length > 0 && h('section', {}, h('h2', {}, 'Fotoğraflar'), resimler(serbest))));
    }
  };
  return sayfa;
}
