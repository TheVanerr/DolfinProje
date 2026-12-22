/* Giriş: tanımlı Gmail adresine gelen 6 haneli kod. Anahtar ve parola yoktur. */

import { h } from './arac.js';
import { bildir, cagir, oturum, oturumYaz } from './baglam.js';
import { AD } from './ortam.js';

const BEKLEYEN = `${AD}_giris`; // telefonda koda bakarken program kapanabilir: dönünce kod adımından sürer
const KOD_MS = 10 * 60e3;

const bekleyen = () => {
  try {
    const b = JSON.parse(localStorage.getItem(BEKLEYEN));
    return b && Date.now() - b.an < KOD_MS ? b.eposta : '';
  } catch { return ''; }
};

/** @param tamam girişten sonra çağrılır */
export function girisFormu({ ileti = '', tamam, vazgec }) {
  const form = h('form', { class: 'pencere' });
  const hata = h('p', { class: 'hata-metni', role: 'alert' });
  let is = null;

  const dene = async (fn) => {
    const dugme = form.querySelector('.ana');
    if (dugme.disabled) return;
    dugme.disabled = true;
    hata.textContent = '';
    try { await fn(); } catch (e) {
      hata.textContent = e.cevrimdisi ? 'Bağlantı kurulamadı. İnterneti denetleyip yeniden deneyin.' : e.message;
      form.querySelector('input').select();
    } finally {
      dugme.disabled = false;
    }
  };
  const alt = (yazi) => h('div', { class: 'pencere-alt' }, vazgec && h('button', { type: 'button', class: 'btn', onclick: vazgec }, 'Vazgeç'), h('button', { class: 'btn ana' }, yazi));

  function adresAdimi(eposta = (oturum.ben || {}).e || '') {
    const girdi = h('input', { class: 'girdi', type: 'email', value: eposta, required: true, autocomplete: 'email', placeholder: 'adiniz@gmail.com', autofocus: true });
    // Yeni kod gidemiyorsa daha önce gelen (yöneticide: kapının günlüğündeki) kodla girilebilir
    const kodVar = h('div', { class: 'giris-baska', hidden: true }, h('button', { type: 'button', class: 'btn sade', onclick: () => { hata.textContent = ''; kodAdimi(girdi.value.trim(), false); } }, 'Elimde kod var'));
    is = async () => {
      const adres = girdi.value.trim();
      try { await cagir('kodIste', { eposta: adres }); } catch (e) {
        kodVar.hidden = e.kod !== 'COK' && e.kod !== 'GECICI';
        throw e;
      }
      localStorage.setItem(BEKLEYEN, JSON.stringify({ eposta: adres, an: Date.now() }));
      kodAdimi(adres);
    };
    form.replaceChildren(h('h2', {}, 'Giriş'), ileti && h('p', {}, ileti),
      h('label', { class: 'alan' }, h('span', {}, 'Gmail adresiniz'), girdi), hata, kodVar, alt('Kod gönder'));
    girdi.focus();
  }

  function kodAdimi(eposta, gonderildi = true) {
    const girdi = h('input', {
      class: 'girdi kod', inputmode: 'numeric', autocomplete: 'one-time-code', maxLength: 7, required: true, 'aria-label': '6 haneli kod',
      oninput: () => { if (girdi.value.replace(/\D/g, '').length === 6) dene(is); }
    });
    is = async () => {
      const y = await cagir('kodGir', { eposta, kod: girdi.value });
      localStorage.removeItem(BEKLEYEN);
      oturumYaz({ ben: y.ben, kisiler: y.kisiler });
      tamam();
    };
    form.replaceChildren(h('h2', {}, 'Kodu girin'),
      gonderildi ? h('p', {}, '6 haneli kod ', h('strong', {}, eposta), ' adresine gönderildi. Birkaç dakika içinde gelmezse istenmeyen (spam) klasörüne bakın.')
        : h('p', {}, h('strong', {}, eposta), ' adresine son gelen 6 haneli kodu yazın. Kod 10 dakika geçerlidir.'),
      girdi, hata,
      h('div', { class: 'giris-baska' },
        h('button', { type: 'button', class: 'btn sade', onclick: () => dene(async () => { await cagir('kodIste', { eposta }); bildir('Kod yeniden gönderildi'); }) }, 'Yeniden gönder'),
        h('button', { type: 'button', class: 'btn sade', onclick: () => { localStorage.removeItem(BEKLEYEN); hata.textContent = ''; adresAdimi(eposta); } }, 'Adresi değiştir')),
      alt('Giriş yap'));
    girdi.focus();
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); dene(is); });
  if (bekleyen()) kodAdimi(bekleyen()); else adresAdimi();
  return form;
}
