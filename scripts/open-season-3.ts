/**
 * SEZON AÇILIŞI — `SeasonDefinition.active` bayrağını kaldırır.
 *
 * ⚠ SEZON 3 (2026-08-23): `seed-season-3.ts` sezonu KARANLIK doğurur
 * (`active: false`). `season-rollover.job` devir gecesi yalnız `status`ü
 * ACTIVE yapar — `active`e DOKUNMAZ. Yani bu bayrak kalkmazsa Sezon 3
 * devir gecesi ACTIVE olur ama oyuncuya GÖRÜNMEZ ve Highway Pass hattı
 * ikinci kez sessizce kararır. Kalkanın kendi uyarısı da bunu söylüyor:
 * "ardıl sezon devralacak ama active=false → oyuncuya GÖRÜNMEZ".
 *
 *   ön kontrol (HİÇBİR ŞEY YAZMAZ):  npx tsx scripts/open-season-3.ts
 *   gerçek koşum:                    ALLOW_WRITE=1 npx tsx scripts/open-season-3.ts
 *   başka sezon:                     SEASON_CODE=season_3 ... (varsayılan season_3)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN AYRI BİR SCRIPT
 *
 * `season-rollover.job` YALNIZ `status` yönetir (ENDED / ACTIVE). `active`
 * bayrağı bilerek ona bırakılmadı: sezonun oyuncuya AÇILMASI bir dark-launch
 * kararıdır, takvimin otomatiği değil. Ama o karar unutulabilir bir tek
 * boolean'dır ve unutulursa hiçbir şey bağırmaz — Sezon 1 tam olarak böyle
 * kapandı: 61 ilerleme, 0 premium satış, sıfır uyarı.
 *
 * Bu script o kararı TEK KOMUTA indirir ve öncesinde hattın tamamını ölçer.
 * Kalkanın C1.7 kuralı (storefront-guard) devirden 7 gün önce bağırır;
 * bu script de bağırılan şeyi kapatan alettir. İkisi bir çifttir.
 *
 * `getActiveSeason` DÖRT kapılıdır: status ACTIVE + active true + startsAt<=now
 * + endsAt>now. Bu script yalnız İKİNCİ kapıyı açar. Sezon penceresi gelmeden
 * hiçbir şey görünmez — yani devirden ÖNCE koşmak GÜVENLİDİR ve doğrusudur.
 */

import prisma from '../src/core/config/db';

const SEASON_CODE = process.env.SEASON_CODE ?? 'season_3';

type Kontrol = { ad: string; gecti: boolean; detay: string };

async function main(): Promise<void> {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(
    write
      ? '== GERÇEK KOŞUM (ALLOW_WRITE=1) =='
      : '== ÖN KONTROL — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==',
  );
  console.log(`== hedef sezon: ${SEASON_CODE}\n`);

  const sezon = await prisma.seasonDefinition.findUnique({ where: { code: SEASON_CODE } });
  if (!sezon) {
    console.error(`HATA: '${SEASON_CODE}' kodlu sezon YOK. Önce seed edilmeli.`);
    process.exitCode = 1;
    return;
  }

  const kontroller: Kontrol[] = [];

  // 1 — şerit gerçekten dolu mu (boş sezon açmak, kapalı sezondan kötüdür)
  const tiers = await prisma.seasonRewardTier.findMany({ where: { seasonId: sezon.id } });
  const free = tiers.filter(t => t.track === 'FREE');
  const prem = tiers.filter(t => t.track === 'PREMIUM');
  const freeGold = free.reduce((a, t) => a + t.deltaGold, 0);
  const premGold = prem.reduce((a, t) => a + t.deltaGold, 0);
  kontroller.push({
    ad: 'ödül şeridi',
    gecti: free.length === sezon.maxTier && prem.length === sezon.maxTier,
    detay: `FREE ${free.length}/${sezon.maxTier} (${freeGold} Gold) · PREMIUM ${prem.length}/${sezon.maxTier} (${premGold} Gold)`,
  });

  // 2 — premium satılabilir mi (pack + SKU zinciri)
  let packDetay = 'premiumPackKey YOK';
  let packOk = false;
  if (sezon.premiumPackKey) {
    const pack = await prisma.packDefinition.findUnique({ where: { key: sezon.premiumPackKey } });
    if (!pack) packDetay = `PackDefinition '${sezon.premiumPackKey}' YOK`;
    else if (!pack.active) packDetay = `PackDefinition '${pack.key}' active=false`;
    else {
      const sku = await prisma.storeProduct.findFirst({
        where: { appleProductId: pack.appleProductId },
      });
      if (!sku) packDetay = `SKU '${pack.appleProductId}' YOK`;
      else if (sku.status !== 'ACTIVE') packDetay = `SKU '${sku.appleProductId}' status=${sku.status}`;
      else if (sku.productType !== 'NON_CONSUMABLE')
        packDetay = `SKU tipi ${sku.productType} — NON_CONSUMABLE ZORUNLU (grant idempotent; Consumable ikinci kez satar)`;
      else {
        packOk = true;
        packDetay = `${pack.key} → ${sku.appleProductId} ${sku.status} $${sku.defaultPrice} ${sku.productType}`;
      }
    }
  }
  kontroller.push({ ad: 'premium satılabilir', gecti: packOk, detay: packDetay });

  // 3 — takvim zinciri: önceki sezonla arada boşluk var mı
  const oncekiler = await prisma.seasonDefinition.findMany({
    where: { endsAt: { lte: sezon.startsAt } },
    orderBy: { endsAt: 'desc' },
    take: 1,
  });
  const onceki = oncekiler[0];
  const boslukMs = onceki ? sezon.startsAt.getTime() - onceki.endsAt.getTime() : 0;
  kontroller.push({
    ad: 'takvim zinciri',
    gecti: !onceki || boslukMs <= 60_000,
    detay: onceki
      ? `${onceki.code} bitişi → ${SEASON_CODE} başlangıcı arası ${(boslukMs / 3_600_000).toFixed(2)} saat`
      : 'önceki sezon yok (ilk sezon)',
  });

  // 4 — bayrağın kendisi
  kontroller.push({
    ad: 'açılış bayrağı',
    gecti: sezon.active,
    detay: `status=${sezon.status} active=${sezon.active} · pencere ${sezon.startsAt.toISOString()} → ${sezon.endsAt.toISOString()}`,
  });

  for (const k of kontroller) {
    console.log(`  ${k.gecti ? 'OK  ' : 'EKSİK'} ${k.ad.padEnd(20)} ${k.detay}`);
  }

  if (sezon.active) {
    console.log('\n== SEZON ZATEN AÇIK — yapılacak bir şey yok. ==');
    return;
  }

  // Bayrak dışındaki her kontrol geçmeden açılmaz: boş/satılamaz bir sezonu
  // açmak, kapalı bırakmaktan DAHA kötüdür (vitrinde ölü buton doğurur).
  const engeller = kontroller.filter(k => k.ad !== 'açılış bayrağı' && !k.gecti);
  if (engeller.length > 0) {
    console.error(`\n== AÇILMADI — ${engeller.length} ön koşul eksik: ${engeller.map(e => e.ad).join(', ')}`);
    console.error('   Bunlar kapanmadan açmak vitrine ölü buton koyar.');
    process.exitCode = 1;
    return;
  }

  if (!write) {
    console.log('\n== ÖN KONTROL TEMİZ. Açmak için:');
    console.log(`   ALLOW_WRITE=1 npx tsx scripts/open-season-3.ts${SEASON_CODE !== 'season_3' ? `   (SEASON_CODE=${SEASON_CODE})` : ''}`);
    return;
  }

  await prisma.seasonDefinition.update({
    where: { code: SEASON_CODE },
    data: { active: true },
  });
  const son = await prisma.seasonDefinition.findUnique({ where: { code: SEASON_CODE } });
  console.log(`\n== AÇILDI: ${SEASON_CODE}.active = ${son?.active}`);
  console.log('   Sezon penceresi geldiğinde (status ACTIVE) oyuncuya görünür.');
  console.log('   Doğrulama: curl -s https://api.cryptohighway.app/health  → storefront clean olmalı.');
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
