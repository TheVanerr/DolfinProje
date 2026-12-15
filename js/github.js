/* Veri deposu: tarayıcı doğrudan GitHub API'siyle konuşur, arada sunucu yoktur.
   Dal yalnız ileri götürülür (force yok): başka cihaz arada yazmışsa GitHub reddeder, hiçbir şey ezilmez. */

const API = 'https://api.github.com';
const DAL = 'main';

const hata = (mesaj, ek) => Object.assign(new Error(mesaj), ek);

export function base64(bayt) {
  const parcalar = [];
  const ADIM = 32766; // 3'ün katı: parçalar ayrı ayrı çevrilip birleştirilebilir
  for (let i = 0; i < bayt.length; i += ADIM) parcalar.push(btoa(String.fromCharCode.apply(null, bayt.subarray(i, i + ADIM))));
  return parcalar.join('');
}

/** Git'in dosya kimliği. Gönderilen ve inen dosyada karşılaştırılır: fotoğraf bayt bayt aynı mı */
export async function gitKimligi(bayt) {
  const bas = new TextEncoder().encode(`blob ${bayt.length}\0`);
  const hepsi = new Uint8Array(bas.length + bayt.length);
  hepsi.set(bas);
  hepsi.set(bayt, bas.length);
  const ozet = await crypto.subtle.digest('SHA-1', hepsi);
  return [...new Uint8Array(ozet)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function acikla(yanit) {
  let ayrinti = '';
  try { ayrinti = (await yanit.json()).message || ''; } catch { /* durum kodu yeter */ }
  const bekle = Number(yanit.headers.get('retry-after')) || 0;
  if (yanit.status === 401) return hata('GitHub anahtarı geçersiz ya da süresi dolmuş.', { yetki: true });
  if ((yanit.status === 403 || yanit.status === 429) && (bekle || yanit.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(ayrinti))) {
    return hata('GitHub hız sınırı: kayıtlar bu cihazda bekliyor, kendiliğinden gönderilecek.', { bekleMs: (bekle || 120) * 1000, gecici: true });
  }
  if (yanit.status === 403) return hata('Anahtarın veri deposuna yazma izni yok (Contents: Read and write gerekli).', { yetki: true });
  if (yanit.status === 404) return hata('Anahtarın veri deposuna erişimi yok.', { yetki: true });
  if (yanit.status >= 500) return hata('GitHub şu an yanıt vermiyor, yeniden denenecek.', { gecici: true });
  return hata(`GitHub hatası ${yanit.status}: ${ayrinti}`, { durum: yanit.status });
}

export function uzakDepo({ depo, anahtar, getir = (...a) => fetch(...a) }) {
  const kok = `${API}/repos/${depo}`;

  async function iste(yontem, yol, { govde, izin = [], ham = false, sureMs = 45000 } = {}) {
    const istek = {
      method: yontem,
      cache: 'no-store', // GitHub yanıtı 60 sn saklanabilir; eski dal başı okunursa eşitleme yanılır
      headers: {
        Accept: ham ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        Authorization: `Bearer ${anahtar}`,
        ...(govde ? { 'Content-Type': 'application/json' } : {})
      },
      body: govde ? JSON.stringify(govde) : undefined,
      signal: AbortSignal.timeout(sureMs)
    };
    let yanit;
    try {
      yanit = await getir(`${kok}${yol}`, istek);
      if (izin.includes(yanit.status)) return null;
      if (yanit.ok) return ham ? new Uint8Array(await yanit.arrayBuffer()) : await yanit.json();
    } catch (e) {
      throw hata(e && e.name === 'TimeoutError' ? 'GitHub zamanında yanıt vermedi, yeniden denenecek.' : 'İnternet bağlantısı yok: kayıtlar bu cihazda bekliyor.', { cevrimdisi: true, gecici: true });
    }
    throw await acikla(yanit);
  }

  // Yavaş hatta büyük fotoğraf: 100 KB/sn'de bile bitecek süre
  const sure = (bayt) => 60000 + Math.round(bayt / 100);

  async function dosyaYukle(bayt) {
    const { sha } = await iste('POST', '/git/blobs', { govde: { content: base64(bayt), encoding: 'base64' }, sureMs: sure(bayt.length) });
    return sha;
  }

  return {
    /** Dalın başı: { commit, agac } */
    async bas() {
      const d = await iste('GET', `/branches/${DAL}`);
      return { commit: d.commit.sha, agac: d.commit.commit.tree.sha };
    },
    /** yol → dosya kimliği */
    async agac(kimlik) {
      const d = await iste('GET', `/git/trees/${kimlik}?recursive=1`);
      if (d.truncated) throw hata('Veri deposu bir seferde okunamayacak kadar büyümüş.');
      return Object.fromEntries(d.tree.filter((e) => e.type === 'blob' && e.path.startsWith('projeler/')).map((e) => [e.path, e.sha]));
    },
    indir: (kimlik, boyut = 0) => iste('GET', `/git/blobs/${kimlik}`, { ham: true, sureMs: sure(boyut) }),
    dosyaYukle,
    /** dosyalar: [{ yol, metin } | { yol, sha }]. Dal arada ilerlediyse null döner */
    async commit(bas, dosyalar, mesaj) {
      const tree = dosyalar.map((d) => ({ path: d.yol, mode: '100644', type: 'blob', ...(d.sha ? { sha: d.sha } : { content: d.metin }) }));
      const agac = await iste('POST', '/git/trees', { govde: { base_tree: bas.agac, tree } });
      const c = await iste('POST', '/git/commits', { govde: { message: mesaj, tree: agac.sha, parents: [bas.commit] } });
      const tamam = await iste('PATCH', `/git/refs/heads/${DAL}`, { govde: { sha: c.sha, force: false }, izin: [409, 422] });
      return tamam ? { commit: c.sha, agac: agac.sha } : null;
    },
    /** Anahtar girilirken: depo gizli mi, anahtar gerçekten yazabiliyor mu */
    async dene() {
      const d = await iste('GET', '');
      if (d.private === false) throw hata('Veri deposu herkese açık görünüyor. Müşteri verisi için gizli olmalı.');
      await dosyaYukle(new TextEncoder().encode('deneme\n')); // commit'e girmez, depoda görünmez
    }
  };
}
