/**
 * K2 — SEZON 2. Kataloğun TEK tekrarlanan gelir hattı kararmasın.
 *
 * ÖLÇÜLEN GERÇEK (F0-B prod sorgusu, 2026-08-11):
 *   season_launch_1 · ACTIVE · endsAt 2026-08-19T21:13Z
 *   SCHEDULED Sezon 2 **YOK** · 61 ilerleme · premium sahibi **0**
 *
 * `season-rollover.job.ts` şunu yapar:
 *   ACTIVE && endsAt <= now      → ENDED
 *   SCHEDULED && startsAt <= now → ACTIVE
 * Yani 19 Ağustos gecesi Sezon 1 ENDED olur ve yerine HİÇBİR ŞEY gelmez.
 * Kod doğru; eksik olan SEED. Highway Pass sıfır seed'le kararır.
 *
 * ── SEZON 1'DEN ÖĞRENİLEN (kararı bu belirledi) ──────────────────────────
 * Sezonun TAMAMI ücretsiz geçti: premium sahibi 0, PREMIUM claim 0. Sebep
 * `starter`/premium ürününün ASC'de olmaması (T0-1) — yani premium şerit
 * satılamadı, "kimse istemedi" DEĞİL. Bu yüzden Sezon 2 ödül eğrisi Sezon 1
 * ile AYNI tutuldu: değiştirilecek bir dönüşüm verisi YOK ([ARAŞTIRILMADI]);
 * elde olmayan veriye göre eğri oynatmak uydurmadır.
 *
 * ── ZİNCİRLEME ───────────────────────────────────────────────────────────
 * `startsAt` Sezon 1'in `endsAt`ine EŞİTLENİR — boşluk da örtüşme de olmaz.
 * Sezon 1 bulunamazsa script DURUR (uydurma tarih yazmaz).
 *
 * KARANLIK DOĞAR: `status: SCHEDULED` + `active: false`. Rollover cron
 * pencere gelince ACTIVE yapar; `active` bayrağı The Reader'ın kararıdır.
 *
 * KULLANIM:
 *   npx tsx scripts/seed-season-2.ts              # DRY RUN (varsayılan)
 *   ALLOW_WRITE=1 npx tsx scripts/seed-season-2.ts
 */

import prisma from '../src/core/config/db';
import {
  SEASON_XP_PER_TIER,
  sezonGuncellemeAlanlari,
} from '../src/features/season/season.config';

const PREV_CODE = 'season_launch_1';
const SEASON_CODE = 'season_2';
const TITLE = 'HIGHWAY PASS — SEASON 2';
const MAX_TIER = 50;
// ⚠ SABİT TEK KAYNAKTAN — üç seeder'da üç ayrı değer vardı (1000·1000·400).
const XP_PER_TIER = SEASON_XP_PER_TIER;
const DURATION_DAYS = 30;

// Sezon 1 ile BİREBİR aynı eğri — bkz. başlıktaki gerekçe.
function freeGold(tier: number): number {
  return tier % 5 === 0 ? 300 : 120;
}
function premiumGold(tier: number): number {
  if (tier === MAX_TIER) return 2000;
  return tier % 5 === 0 ? 600 : 250;
}

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(write ? '== YAZIM MODU ==' : '== DRY RUN (yazmaz) ==');

  const prev = await prisma.seasonDefinition.findUnique({ where: { code: PREV_CODE } });
  if (!prev?.endsAt) {
    console.error(`DURDU: ${PREV_CODE} bulunamadı ya da endsAt boş — uydurma tarih YAZILMAZ.`);
    process.exit(1);
  }

  const startsAt = prev.endsAt;
  const endsAt = new Date(startsAt.getTime() + DURATION_DAYS * 24 * 60 * 60 * 1000);

  console.log(`\nSezon 1 biter : ${prev.endsAt.toISOString()}`);
  console.log(`Sezon 2 başlar: ${startsAt.toISOString()}  (boşluk YOK)`);
  console.log(`Sezon 2 biter : ${endsAt.toISOString()}`);

  const existing = await prisma.seasonDefinition.findUnique({ where: { code: SEASON_CODE } });
  if (existing) {
    console.log(`\n${SEASON_CODE} ZATEN VAR (status=${existing.status}, active=${existing.active}) — idempotent.`);
  }

  if (!write) {
    console.log(`\nPLAN: ${SEASON_CODE} · SCHEDULED · active=false · ${MAX_TIER} tier × 2 şerit`);
    console.log('DRY RUN bitti. Yazmak için: ALLOW_WRITE=1 npx tsx scripts/seed-season-2.ts');
    return;
  }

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
      title: TITLE,
      status: 'SCHEDULED',
      active: false, // KARANLIK doğar — açılış ayrı ve bilinçli karar
      startsAt,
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
          itemsJson: [],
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

  console.log(`\n✓ ${season.code} (status=${season.status}, active=${season.active}) + ${count} tier`);
  console.log('  Rollover cron 19 Ağustos gecesi Sezon 1i ENDED, bunu ACTIVE yapar.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
