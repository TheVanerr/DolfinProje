/* GitHub'ın uygulamanın kullandığı uçları, bellekte. Kurallar gerçeğiyle aynı: dal yalnız ileri gider. */
import { gitKimligi } from '../js/github.js';

export function sahteGithub({ gizli = true } = {}) {
  const bloblar = new Map();
  const agaclar = new Map([['agac0', {}]]);
  const commitler = new Map([['c0', { agac: 'agac0', ata: null }]]);
  const s = { bas: 'c0', say: 0, kopuk: false, olay: null, gizli, istekler: [] };
  const blobYaz = async (bayt) => {
    const sha = await gitKimligi(bayt);
    bloblar.set(sha, bayt);
    return sha;
  };
  const json = (veri, status = 200) => new Response(JSON.stringify(veri), { status });

  s.getir = async (url, { method, body, headers }) => {
    if (s.kopuk) throw new TypeError('Failed to fetch');
    const yol = new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    const g = body ? JSON.parse(body) : null;
    s.istekler.push(`${method} ${yol}`);
    if (s.olay) {
      const yanit = await s.olay(method, yol, g);
      if (yanit) return yanit;
    }
    if (headers.Authorization !== 'Bearer iyi') return json({ message: 'Bad credentials' }, 401);
    if (method === 'GET' && yol === '') return json({ private: s.gizli });
    if (method === 'GET' && yol === '/branches/main') return json({ commit: { sha: s.bas, commit: { tree: { sha: commitler.get(s.bas).agac } } } });
    if (method === 'GET' && yol.startsWith('/git/trees/')) {
      return json({ truncated: false, tree: Object.entries(agaclar.get(yol.split('/').pop())).map(([path, sha]) => ({ path, sha, type: 'blob' })) });
    }
    if (method === 'GET' && yol.startsWith('/git/blobs/')) return new Response(bloblar.get(yol.split('/').pop()));
    if (method === 'POST' && yol === '/git/blobs') return json({ sha: await blobYaz(new Uint8Array(Buffer.from(g.content, 'base64'))) }, 201);
    if (method === 'POST' && yol === '/git/trees') {
      const yeni = { ...agaclar.get(g.base_tree) };
      for (const e of g.tree) {
        if (e.sha && !bloblar.has(e.sha)) return json({ message: 'sha not found' }, 422);
        yeni[e.path] = e.sha || (await blobYaz(new TextEncoder().encode(e.content)));
      }
      const sha = `agac${(s.say += 1)}`;
      agaclar.set(sha, yeni);
      return json({ sha }, 201);
    }
    if (method === 'POST' && yol === '/git/commits') {
      const sha = `c${(s.say += 1)}`;
      commitler.set(sha, { agac: g.tree, ata: g.parents[0] });
      return json({ sha }, 201);
    }
    if (method === 'PATCH') {
      if (commitler.get(g.sha).ata !== s.bas) return json({ message: 'Update is not a fast forward' }, 422);
      s.bas = g.sha;
      return json({});
    }
    throw new Error(`Bilinmeyen istek: ${method} ${yol}`);
  };
  s.dosyalar = () => agaclar.get(commitler.get(s.bas).agac);
  s.icerik = (yol) => bloblar.get(s.dosyalar()[yol]);
  s.blobSil = (sha) => bloblar.delete(sha);
  return s;
}
