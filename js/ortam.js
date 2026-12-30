/* Uygulamanın hangi kayıtlarla açıldığı. Adreste ?test varsa bütün kayıtlar (veritabanı, oturum, taslak) ayrı adla tutulur:
   test modu gerçek kayıtlara dokunamaz. Test adı "dolfinproje_" ile başlamaz: gerçek uygulamadan çıkış da onu silmez */
const istenen = new URLSearchParams(location.search).get('test');
const YEREL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const TEST = istenen !== null;
/** ?test=gercek, yalnız yerel sunucuda (dene-gercek.cmd): gerçek kayıtların kopyasıyla dener. Yazılanlar örnek veriden ayrı durur, kapanınca silinmez */
export const DENEME = YEREL && istenen === 'gercek';
export const AD = DENEME ? 'dolfinprojedeneme' : TEST ? 'dolfinprojetest' : 'dolfinproje';
/** Yerel sunucudaki test modu (araclar/sunucu.js): 8 örnek proje daha gelir, yayındaki test modunda görünmez */
export const GELISTIRME = TEST && YEREL && !DENEME;
/** Uygulamanın bu moddaki açılış adresi */
export const ADRES = location.pathname + (DENEME ? '?test=gercek' : TEST ? '?test' : '');
