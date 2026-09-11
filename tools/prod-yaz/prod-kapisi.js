// PROD KAPISI — "prod okudum" demeden ÖNCE gerçekten prod mu diye sor.
//
// ═══ KAPATILAN KUSUR (2026-09-11) ═══════════════════════════════════════
// `perf-ornek-oku.js` bu makinede koştu ve "TOPLAM perf_sample 0" dedi.
// Sayı doğruydu ama CÜMLE yalandı: bağlandığı kutu prod DEĞİLDİ. Bu
// worktree'nin `.env`i YEREL bir test veritabanını gösteriyor ve prod
// okumaları SSH üstünden yapılıyor. Yani araç, boş bir kutuya bakıp
// "canlıda örnek yok" hükmü üretiyordu.
//
// Bu, bu deponun en pahalı sınıfı: aracın BAŞARISIZLIĞI başarısıyla aynı
// şekle sahip ([[feedback_vakum_basari]]). Üstelik tam bugün aynı sınıf iki
// kez daha yaşandı (açılış ölçümünde olmayan alan · giriş sayımında eksik
// kanal). Hatırlamak mekanizma değildir; kapı yazılır.
//
// ═══ NASIL AYIRT EDER ═══════════════════════════════════════════════════
// SIR BASMADAN iki ölçüt:
//   · `uiErrorLog` satır sayısı > 0 — prod bu tabloyu sürekli yazar, boş
//     bir kutu yazmaz. Tek ölçüt budur ve SIR BASMAZ.
// Tutmuyorsa araç DURUR ve sebebini söyler; "0 kayıt" hükmü BASILMAZ.
//
// ⚠ Bu kapı bir izin mekanizması DEĞİLDİR — yalnız yanlış kutuya bakıp
//   doğru konuşma yanılsamasını keser.

// ⚠ İKİ ÖLÇÜT DENENDİ VE İKİSİ DE YANLIŞ ÇIKTI (aynı gün, ölçümle):
//   · "bağlantı yerel ⇒ prod değil" — prod sunucusunun KENDİSİNDE veritabanı
//     aynı makinededir ve bağlantı zaten `localhost`tur. Kural prod'u prod
//     değil ilan ediyordu.
//   · "kullanıcı < 200 ⇒ prod değil" — prod'da 120 kullanıcı var (oyun henüz
//     açılmadı). 200 UYDURULMUŞ bir sayıydı ve gerçeği kesiyordu.
// Kalan tek DÜRÜST ayırt edici: prod telemetriyi SÜREKLİ yazar, boş kutu
// yazmaz. Kullanıcı sayısı bir ipucudur — basılır, hüküm kurmaz.

/**
 * @param {import('@prisma/client').PrismaClient} p
 * @param {string} aracAdi
 * @returns {Promise<void>} prod değilse süreç 2 ile ÇIKAR.
 */
async function prodMuYoksaDur(p, aracAdi) {
  const sebepler = [];
  let telemetri = 0;
  let kullanici = 0;
  try {
    telemetri = await p.uiErrorLog.count();
    kullanici = await p.user.count();
  } catch (e) {
    sebepler.push(`sayım OKUNAMADI (${e.code || e.name})`);
  }
  if (telemetri === 0) sebepler.push('uiErrorLog BOŞ — prod bu tabloyu SÜREKLİ yazar');

  if (sebepler.length === 0) {
    console.log(`ⓘ ${aracAdi}: kutu PROD (telemetri ${telemetri} satır · kullanıcı ${kullanici})`);
    return;
  }

  console.error(`🔴 ${aracAdi}: BU KUTU PROD DEĞİL — ölçüm BASILMADI.`);
  for (const s of sebepler) console.error('   ·', s);
  console.error('   ⇒ Prod okuması SSH üstünden yapılır (READER_RUNBOOK · deploy erişimi).');
  console.error('   ⇒ "0 kayıt" ile "yanlış kutu" aynı şekle sahiptir; bu kapı onları ayırır.');
  await p.$disconnect();
  process.exit(2);
}

module.exports = { prodMuYoksaDur };
