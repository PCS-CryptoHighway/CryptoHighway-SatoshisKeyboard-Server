/**
 * K6 — GOLD MERDİVENİNİ MONOTON YAP (orta basamak tuzaktı).
 *
 * ÖLÇÜLEN GERÇEK (F0-B prod sorgusu, 2026-08-11):
 *   gold_tier_1  $0.99 →  1.000  = 1.010 Gold/$
 *   gold_tier2   $4.99 →  5.000  = 1.002 Gold/$   ← ALT BASAMAKTAN KÖTÜ
 *   gold_tier3   $9.99 → 25.000  = 2.503 Gold/$
 *
 * Beş kere $0.99 = $4.95 ve AYNI 5.000 Gold'u 4 sent UCUZA veriyordu. Yani
 * orta basamak bir çapa değil, merdivene GÜVENEN oyuncuya kesilen cezaydı.
 * `13-esikler` fiyat çapası kuralı: çapanın işi ALTINDAKİNİN algılanan
 * maliyet eşiğini düşürmektir — altındakinden kötü bir basamak o işi
 * yapmaz, tersini yapar.
 *
 * KARAR: 5.000 → 7.500 (1.503 Gold/$). Merdiven monoton olur:
 *   1.010 → 1.503 → 2.503  (her adım bir öncekinden İYİ)
 * Fiyata DOKUNULMAZ (ASC'de değişiklik gerekmez); yalnız verilen miktar artar.
 *
 * GÜVENLİK: bu yazım YALNIZ ARTIRIR. Hiçbir oyuncu bu değişiklikten daha az
 * alamaz; en kötü hâlde eskisi kadar alır. Idempotenttir — ikinci koşuda
 * "değişiklik yok" der.
 *
 * KULLANIM:
 *   npx tsx scripts/apply-gold-ladder-k6.ts            # DRY RUN (varsayılan)
 *   ALLOW_WRITE=1 npx tsx scripts/apply-gold-ladder-k6.ts
 */

import prisma from '../src/core/config/db';

const TARGET_AMOUNT = 7500;

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(write ? '== YAZIM MODU ==' : '== DRY RUN (yazmaz) ==');

  // Hedef: $4.99'luk GOLD top-up. Kimliği fiyattan değil ÜRÜNDEN kur —
  // id sabitleri ortamlar arası kaymış olabilir.
  const topups = await prisma.topUp.findMany({
    where: { currency: 'GOLD' },
    include: { storeProduct: true },
  });

  if (!topups.length) {
    console.log('GOLD top-up bulunamadı — yapılacak bir şey yok.');
    return;
  }

  console.log('\nMEVCUT MERDİVEN:');
  for (const t of topups.sort((a, b) => a.storeProduct.defaultPrice - b.storeProduct.defaultPrice)) {
    const usd = t.storeProduct.defaultPrice;
    const amt = Number(t.amount);
    const rate = usd > 0 ? amt / usd : 0;
    console.log(
      `  ${t.storeProduct.appleProductId.padEnd(34)} $${usd.toFixed(2).padStart(6)} → ${String(amt).padStart(8)} = ${rate.toFixed(0).padStart(7)} Gold/$`,
    );
  }

  const target = topups.find(t => Math.abs(t.storeProduct.defaultPrice - 4.99) < 0.001);
  if (!target) {
    console.log('\n$4.99 basamağı bulunamadı — DOKUNULMADI (uydurma eşleme yapılmaz).');
    return;
  }

  const current = Number(target.amount);
  if (current >= TARGET_AMOUNT) {
    console.log(`\nZaten ${current} ≥ ${TARGET_AMOUNT} — değişiklik yok (idempotent).`);
    return;
  }

  console.log(`\nPLAN: ${target.storeProduct.appleProductId} ${current} → ${TARGET_AMOUNT} Gold`);
  console.log(`      kur: ${(current / 4.99).toFixed(0)} → ${(TARGET_AMOUNT / 4.99).toFixed(0)} Gold/$`);

  if (!write) {
    console.log('\nDRY RUN bitti. Yazmak için: ALLOW_WRITE=1 npx tsx scripts/apply-gold-ladder-k6.ts');
    return;
  }

  await prisma.topUp.update({ where: { id: target.id }, data: { amount: TARGET_AMOUNT } });
  console.log('\nYAZILDI.');

  const after = await prisma.topUp.findUniqueOrThrow({ where: { id: target.id } });
  console.log(`DOĞRULAMA: amount = ${after.amount}`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
