/**
 * N-27 — MÜKERRER "Starter Pack" SKU'sunun ÖLÜ İKİZİNİ PASİFLEŞTİR.
 *
 * ÖLÇÜLEN GERÇEK (prod, salt-okur, 2026-08-12):
 *   store-product-007 · com.cryptohighway.starter_pack
 *     NON_CONSUMABLE · ACTIVE · defaultPrice 0 · P1X · "Starter Pack"
 *   store-product-008 · com.cryptohighway.pack.starter
 *     NON_CONSUMABLE · ACTIVE · defaultPrice 4.99 · USD · "Starter Pack"
 *
 * İkisi de aktif, ikisi de aynı adı taşıyor. Gerçekten satılan `…pack.starter`
 * ($4.99, PackDefinition `starter_499` ile bağlı). `…starter_pack` ise
 * TAMAMEN YETİM — prod sorgusuyla doğrulandı:
 *   TopUp 0 · CaravanItem 0 · SubscriptionPlan 0 · UserSubscription 0 ·
 *   Purchase 0
 *
 * NE ZARAR VERİYOR:
 *  1. Kalkan iki ihlal bağırıyor (aynı ad ×2 aktif SKU + aktif SKU'da fiyat 0)
 *     → `/health` sürekli `degraded`, gerçek bir arıza gürültüye karışıyor.
 *  2. `segment.service.ts` ömür-boyu harcamayı `defaultPrice` üzerinden
 *     hesaplıyor → bu satır eşleşirse harcama **0 USD** sayılır ve gelir
 *     tahmini sessizce aşağı çekilir.
 *  3. Destek/iade yazışmasında hangi "Starter Pack"in satıldığı ayırt edilemez.
 *
 * NEDEN SİLMİYORUZ, PASİFLEŞTİRİYORUZ ([[feedback-transform-dont-delete]]):
 * satır bir zamanlar bir kararın izidir; silmek o izi yok eder. INACTIVE
 * kayıt kalır, denetlenebilir, gerekirse tek alanla geri döner.
 *
 * GÜVENLİK: yalnız `status` değişir. Sıfır referansı olan bir satırda bu,
 * hiçbir teslimat/iade/abonelik yolunu etkilemez. Idempotenttir.
 * Script referansları YENİDEN SAYAR — sayım sıfır değilse YAZMAZ ve çıkar
 * (aradan geçen sürede bir bağ doğmuş olabilir; kanıt tazelenmeden yazılmaz).
 *
 * KULLANIM:
 *   npx tsx scripts/deactivate-dead-starter-sku.ts               # DRY RUN
 *   ALLOW_WRITE=1 npx tsx scripts/deactivate-dead-starter-sku.ts
 */

import prisma from '../src/core/config/db';

const DEAD_APPLE_ID = 'com.cryptohighway.starter_pack';
const LIVE_APPLE_ID = 'com.cryptohighway.pack.starter';

async function main() {
  const write = process.env.ALLOW_WRITE === '1';

  const dead = await prisma.storeProduct.findFirst({
    where: { appleProductId: DEAD_APPLE_ID },
  });
  if (!dead) {
    console.log(`Ölü SKU bulunamadı (${DEAD_APPLE_ID}) — yapacak iş yok.`);
    return;
  }
  if (dead.status !== 'ACTIVE') {
    console.log(`Zaten ${dead.status} — değişiklik yok (idempotent).`);
    return;
  }

  // Canlı ikizin GERÇEKTEN sağlam olduğunu doğrula: ölüyü susturmadan önce
  // satılabilir bir ürünün ayakta olduğundan emin ol. Aksi hâlde iki aktif
  // SKU'yu bire indirmek yerine sıfıra indirebiliriz.
  const live = await prisma.storeProduct.findFirst({
    where: { appleProductId: LIVE_APPLE_ID },
  });
  if (!live || live.status !== 'ACTIVE' || live.defaultPrice <= 0) {
    console.error(
      `DURDU: canlı ikiz sağlam değil (${LIVE_APPLE_ID}: ` +
        `${live?.status ?? 'YOK'} · $${live?.defaultPrice ?? '-'}). ` +
        `Ölü olanı susturmak Starter Pack'i tamamen kapatırdı.`,
    );
    process.exitCode = 1;
    return;
  }

  // Referans kanıtını TAZELE — 6 yol.
  const refs = {
    topUp: await prisma.topUp.count({ where: { storeProductId: dead.id } }),
    caravanItem: await prisma.caravanItem.count({ where: { storeProductId: dead.id } }),
    subscriptionPlan: await prisma.subscriptionPlan.count({
      where: { storeProductId: dead.id },
    }),
    userSubscription: await prisma.userSubscription.count({
      where: { storeProductId: dead.id },
    }),
    purchaseViaTopup: await prisma.purchase.count({
      where: { topup: { storeProductId: dead.id } },
    }),
    purchaseViaItem: await prisma.purchase.count({
      where: { caravanItem: { storeProductId: dead.id } },
    }),
  };
  const total = Object.values(refs).reduce((a, b) => a + b, 0);

  console.log(`ÖLÜ SKU : ${dead.appleProductId} (${dead.id})`);
  console.log(`          ${dead.status} · $${dead.defaultPrice} ${dead.defaultPriceCurrency}`);
  console.log(`CANLI   : ${live.appleProductId} · ${live.status} · $${live.defaultPrice}`);
  console.log(`REFERANS: ${JSON.stringify(refs)} → toplam ${total}`);

  if (total > 0) {
    console.error(
      `\nDURDU: ölü sanılan SKU'nun ${total} referansı VAR. Pasifleştirmek ` +
        `canlı bir yolu kesebilir. Elle incelenmeli.`,
    );
    process.exitCode = 1;
    return;
  }

  if (!write) {
    console.log(
      '\nDRY RUN bitti. Yazmak için:\n' +
        '  ALLOW_WRITE=1 npx tsx scripts/deactivate-dead-starter-sku.ts',
    );
    return;
  }

  await prisma.storeProduct.update({
    where: { id: dead.id },
    data: { status: 'INACTIVE' },
  });

  const after = await prisma.storeProduct.findUniqueOrThrow({ where: { id: dead.id } });
  console.log(`\nYAZILDI. DOĞRULAMA: status = ${after.status}`);
  console.log('Kalkan bir sonraki turda (boot ya da 15 dk cron) iki ihlal daha az sayar.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
