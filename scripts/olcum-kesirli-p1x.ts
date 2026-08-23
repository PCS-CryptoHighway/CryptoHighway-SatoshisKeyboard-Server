/**
 * ÖLÇÜM — KESİRLİ P1X KAYDI PROD'DA VAR MI? (READER_RUNBOOK §4f)
 *
 * SALT-OKUR. Hiçbir satır yazmaz, hiçbir şey değiştirmez — yalnız altı COUNT.
 *
 * ═══ NEDEN ═══════════════════════════════════════════════════════════════
 * P1X bakiyesi tamsayıdır (`numeric(36,0)`) ama fiyat 6 ondalık taşıyordu.
 * Kesirli bir tutar ölçek-0 kolona yazılırken Postgres SESSİZCE yuvarlıyor ve
 * rezerv/iade asimetrisi PARA BASIYORDU — ölçüldü: 0,5'lik bir emri açıp
 * iptal etmek 10.000 bakiyeyi 10.002 yapıyordu, tekrarlanabilir.
 *
 * Kapı 2026-08-21'de indi, yani YENİ kesirli kayıt doğamaz. Kalan tek soru:
 * kapıdan ÖNCE kaç tane doğdu. *"Bakamadım" ile "temiz" aynı değildir.*
 *
 * Kullanım (sunucuda):  npx tsx scripts/olcum-kesirli-p1x.ts
 */
import prisma from '../src/core/config/db';

type Satir = {
  kesirli_fiyat: bigint;
  kesirli_rezerv: bigint;
  kesirli_rezerv_acik: bigint;
  kesirli_teklif: bigint;
  kesirli_kaldirac: bigint;
  kesirli_defter: bigint;
};

async function main() {
  const r = await prisma.$queryRaw<Satir[]>`
    SELECT
      (SELECT COUNT(*) FROM "MarketDeployment"
         WHERE price IS NOT NULL AND price <> trunc(price))                  AS kesirli_fiyat,
      (SELECT COUNT(*) FROM "MarketDeployment"
         WHERE "reservedAmount" IS NOT NULL
           AND "reservedAmount" <> trunc("reservedAmount"))                  AS kesirli_rezerv,
      (SELECT COUNT(*) FROM "MarketDeployment"
         WHERE status IN ('OPEN','PARTIAL')
           AND "reservedAmount" IS NOT NULL
           AND "reservedAmount" <> trunc("reservedAmount"))                  AS kesirli_rezerv_acik,
      (SELECT COUNT(*) FROM "StoreItemBid" WHERE bid <> trunc(bid))          AS kesirli_teklif,
      (SELECT COUNT(*) FROM "Deployment"
         WHERE "baseEnergy" <> trunc("baseEnergy"))                          AS kesirli_kaldirac,
      (SELECT COUNT(*) FROM "MemoryCoreTransaction"
         WHERE amount <> trunc(amount))                                      AS kesirli_defter
  `;

  // 🔴 VAKUM: sorgu hiç satır dönmezse "hepsi 0" demek YALANDIR.
  if (!r || r.length !== 1) {
    console.log(`🔴 ÖLÇÜLEMEDİ: sorgu ${r?.length ?? 0} satır döndü (beklenen 1).`);
    process.exitCode = 1;
    return;
  }

  const s = r[0];
  const alanlar: [string, bigint][] = [
    ['kesirli fiyat        (MarketDeployment.price)', s.kesirli_fiyat],
    ['kesirli rezerv       (reservedAmount, hepsi)', s.kesirli_rezerv],
    ['kesirli rezerv AÇIK  (OPEN/PARTIAL)', s.kesirli_rezerv_acik],
    ['kesirli teklif       (StoreItemBid.bid)', s.kesirli_teklif],
    ['kesirli kaldıraç     (Deployment.baseEnergy)', s.kesirli_kaldirac],
    ['kesirli defter       (MemoryCoreTransaction.amount)', s.kesirli_defter],
  ];

  console.log('\n═══ §4f — KESİRLİ P1X KAYDI (salt-okur)\n');
  let toplam = 0n;
  for (const [ad, n] of alanlar) {
    toplam += n;
    console.log(`  ${n === 0n ? '✅' : '🔴'} ${ad.padEnd(50)} ${n}`);
  }
  console.log(`\n  ⇒ satır biçimi: ${alanlar.map(a => a[1]).join('|')}`);
  console.log(
    toplam === 0n
      ? '\n  ✅ HEPSİ 0 — sürüklenme hiç ısırmamış; kapı tamamen önleyici. Kalem KAPANIR.'
      : `\n  🔴 TOPLAM ${toplam} kayıt kapıdan ÖNCE doğmuş. Panik yok: uzlaşma yolu` +
        ' onları yuvarlayarak GEÇİRİYOR ve her isabette `memoryCore.legacy_fractional` basıyor.',
  );
}

main()
  .catch(e => {
    console.error('🔴 ÖLÇÜLEMEDİ:', e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
