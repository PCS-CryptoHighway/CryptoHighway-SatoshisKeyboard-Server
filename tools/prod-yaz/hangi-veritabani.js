// SALT-OKUR SINIFLANDIRMA — bağlandığım veritabanı PROD mu, boş bir kutu mu?
//
// NİYE VAR: `perf-ornek-oku.js` bugün "TOPLAM perf_sample 0" dedi ve
// `uiErrorLog` tablosunun TAMAMI 0 satır çıktı — oysa aynı tablodan bu
// oturumda 1255 satır okunmuştu. İki okuma aynı anda doğru olamaz; biri
// yanlış kutuya bakıyor. "Veri yok" ile "yanlış veritabanı" AYNI ŞEKLE
// sahiptir ve ayrılmazsa ölçüm sessizce yalan söyler.
//
// 🔴 SIR BASILMAZ: bağlantı dizesi, kullanıcı adı, parola, host YAZILMAZ.
// Yalnız SAYILAR basılır — bir kutunun dolu mu boş mu olduğunu anlamak için
// sırra gerek yoktur.
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const sayimlar = {};
  for (const tablo of ['user', 'uiErrorLog', 'economyMutation', 'userItem', 'item']) {
    try {
      sayimlar[tablo] = await p[tablo].count();
    } catch (e) {
      sayimlar[tablo] = `OKUNAMADI (${e.code || e.name})`;
    }
  }
  console.log('── satır sayıları');
  for (const [t, n] of Object.entries(sayimlar)) console.log(String(n).padStart(10), t);

  const dolu = Object.values(sayimlar).some(n => typeof n === 'number' && n > 0);
  console.log('\nHÜKÜM:', dolu
    ? 'kutu DOLU — prod ya da tohumlu bir kopya'
    : 'kutu BOŞ — bu prod DEĞİL; okuyucu yanlış veritabanına bakıyor');
  await p.$disconnect();
})();
