/**
 * FAZ-3 (Highway Pass) — sezon + 50×2 tier seed'i. Idempotent (code + (tier,track)
 * upsert). Sezon KARANLIK doğar: `active:false` + ayrıca SEASON_ENABLED flag
 * arkasında (çifte karanlık). Ödüller TAM GÖRÜNÜR ve DETERMİNİSTİK (sürpriz/
 * loot-box yok); Gold-only başlar — kozmetik/item ödülü açılıştan önce
 * SeasonRewardTier.itemsJson'a gerçek itemCode'larla eklenebilir.
 *
 * GUARDRAIL: premium şerit P1X VERMEZ (yalnız Gold/item — economy invariant).
 * Premium pack (`<code>__premium_pass`) ayrı PackDefinition olarak ASC'de
 * tanımlanır; anchor/fiyat açılıştan önce Omnibus ile doğrulanır (kullanıcı adımı).
 *
 * Çalıştırma: npx ts-node scripts/seed-season.ts
 */

import prisma from '../src/core/config/db';
import {
  SEASON_XP_PER_TIER,
  sezonGuncellemeAlanlari,
} from '../src/features/season/season.config';

const SEASON_CODE = 'season_launch_1';
const MAX_TIER = 50;
// ⚠ SABİT TEK KAYNAKTAN — üç seeder'da üç ayrı değer vardı (1000·1000·400).
const XP_PER_TIER = SEASON_XP_PER_TIER;

function freeGold(tier: number): number {
  return tier % 5 === 0 ? 300 : 120; // her 5. tier gişe-üstü büyük kavşak
}
function premiumGold(tier: number): number {
  if (tier === MAX_TIER) return 2000; // sezon sonu finish-line
  return tier % 5 === 0 ? 600 : 250;
}

async function main() {
  const now = new Date();
  const endsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 gün

  // 🔴 BAŞLAMIŞ SEZONUN EKONOMİSİ EZİLMEZ (2026-08-27).
  // `update` dalı `xpPerTier`/`maxTier`/pencereyi KOŞULSUZ yazıyordu: bu
  // komutu bugün koşan biri ÖDEMELİ müşterisi olan CANLI bir sezonun
  // merdivenini ve penceresini yeniden yazardı — ve hiçbir şey söylemezdi.
  // Karar `season-chain.service.ts`de KAYITLIYDI (*"aktif sezonun ekonomisi
  // CANLI BİR SÖZLEŞMEDİR"*); onu UYGULAYAN mekanizma yoktu.
  const mevcutSezon = await prisma.seasonDefinition.findUnique({
    where: { code: SEASON_CODE },
    select: { status: true, startsAt: true },
  });
  const season = await prisma.seasonDefinition.upsert({
    where: { code: SEASON_CODE },
    create: {
      code: SEASON_CODE,
      title: 'HIGHWAY PASS — SEASON 1',
      status: 'SCHEDULED', // rollover cron pencere gelince ACTIVE yapar
      active: false, // KARANLIK — açılış ayrı, bilinçli karar
      startsAt: now,
      endsAt,
      xpPerTier: XP_PER_TIER,
      maxTier: MAX_TIER,
      premiumPackKey: `${SEASON_CODE}__premium_pass`,
    },
    update: sezonGuncellemeAlanlari(mevcutSezon, {
      title: TITLE,
      startsAt,
      endsAt,
      xpPerTier: XP_PER_TIER,
      maxTier: MAX_TIER,
      premiumPackKey: `${SEASON_CODE}__premium_pass`,
    }),
  });

  let count = 0;
  for (let tier = 1; tier <= MAX_TIER; tier++) {
    for (const track of ['FREE', 'PREMIUM'] as const) {
      const deltaGold = track === 'FREE' ? freeGold(tier) : premiumGold(tier);
      await prisma.seasonRewardTier.upsert({
        where: { seasonId_tier_track: { seasonId: season.id, tier, track } },
        create: {
          seasonId: season.id,
          tier,
          track,
          deltaGold,
          itemsJson: [], // Gold-only başlangıç; itemCode'lar sonradan eklenebilir
          label: `${track === 'PREMIUM' ? 'Premium' : 'Free'} · +${deltaGold} Gold`,
        },
        update: {
          deltaGold,
          label: `${track === 'PREMIUM' ? 'Premium' : 'Free'} · +${deltaGold} Gold`,
        },
      });
      count++;
    }
  }

  console.log(`✓ ${season.code} (active=${season.active}, status=${season.status}) + ${count} tier`);
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
