/* Uygulamanın hangi kayıtlarla açıldığı. Adreste ?test varsa bütün kayıtlar (veritabanı, oturum, taslak) ayrı adla tutulur:
   test modu gerçek kayıtlara dokunamaz. Test adı "dolfinproje_" ile başlamaz: gerçek uygulamadan çıkış da onu silmez */
export const TEST = new URLSearchParams(location.search).has('test');
export const AD = TEST ? 'dolfinprojetest' : 'dolfinproje';
/** Yerel sunucudaki test modu (araclar/sunucu.js): 8 örnek proje daha gelir, yayındaki test modunda görünmez */
export const GELISTIRME = TEST && ['localhost', '127.0.0.1'].includes(location.hostname);
/** Uygulamanın bu moddaki açılış adresi */
export const ADRES = location.pathname + (TEST ? '?test' : '');
