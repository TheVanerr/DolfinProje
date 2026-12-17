/* Kapı (kapi/Kod.gs) ile konuşma ve bayt araçları.
   İstek düz metin gövdeli JSON'dur: tarayıcı ön istek göndermez, Apps Script de buna yanıt veremezdi.
   Hata = Error + { kod, cevrimdisi, yavas }; kodları kapı verir (OTURUM, KALDIRILDI, YETKI, IZIN, GITHUB, DRIVE, GECICI…).
   yavas: bağlantı var ama yanıt süresinde gelmedi. */

const hata = (mesaj, ek) => Object.assign(new Error(mesaj), ek);

/** @returns cagir(islem, alanlar, sureMs) → kapının yanıtı */
export function kapiKur({ adres, anahtar, yenile, getir = (...a) => fetch(...a) }) {
  return async function cagir(islem, alanlar = {}, sureMs = 60000) {
    const dur = new AbortController(); // AbortSignal.timeout iOS 15'te yok
    const saat = setTimeout(() => dur.abort(), sureMs);
    const istek = { method: 'POST', body: JSON.stringify({ islem, oturum: anahtar(), ...alanlar }), credentials: 'omit', signal: dur.signal };
    let metin;
    try {
      metin = await (await getir(adres, istek)).text();
    } catch {
      const yavas = dur.signal.aborted;
      throw hata(yavas ? 'Bağlantı yavaş, yeniden denenecek.' : 'Bağlantı yok: kayıtlar bu cihazda bekliyor.', { kod: 'BAGLANTI', cevrimdisi: true, yavas });
    } finally {
      clearTimeout(saat);
    }
    let yanit;
    try { yanit = JSON.parse(metin); } catch { throw hata('Kapı yanıt vermiyor, yeniden denenecek.', { kod: 'KAPI' }); }
    if (!yanit.tamam) throw hata(yanit.mesaj, { kod: yanit.kod });
    if (yanit.oturum) yenile(yanit.oturum);
    return yanit;
  };
}

export function base64(bayt) {
  const parcalar = [];
  const ADIM = 32766; // 3'ün katı: parçalar ayrı ayrı çevrilip birleştirilebilir
  for (let i = 0; i < bayt.length; i += ADIM) parcalar.push(btoa(String.fromCharCode.apply(null, bayt.subarray(i, i + ADIM))));
  return parcalar.join('');
}
export const baytlar = (metin) => Uint8Array.from(atob(metin), (c) => c.charCodeAt(0));

const onaltilik = (tampon) => [...new Uint8Array(tampon)].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Fotoğrafın özeti: giden ve gelen dosya bununla karşılaştırılır, bayt bayt aynı mı */
export const ozet = async (bayt) => onaltilik(await crypto.subtle.digest('SHA-256', bayt));
/** Metnin Git'teki dosya kimliği: depodaki sürüm bu cihazdakiyle aynıysa yeniden indirilmez */
export async function gitKimligi(metin) {
  const govde = new TextEncoder().encode(metin);
  const bas = new TextEncoder().encode(`blob ${govde.length}\0`);
  const hepsi = new Uint8Array(bas.length + govde.length);
  hepsi.set(bas);
  hepsi.set(govde, bas.length);
  return onaltilik(await crypto.subtle.digest('SHA-1', hepsi));
}
