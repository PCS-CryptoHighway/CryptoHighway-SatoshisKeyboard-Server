import { readFileSync } from 'fs';
import { resolve } from 'path';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  VIP_PERK_KINDS,
  accrueVipPoints,
  getVipStatus,
  getVipCosmetics,
  grantMonthlyStipend,
} from '../../src/features/vip/vip.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-5 VIP — guardrail + servis testleri:
 *  - POWER perk YASAK (VIP_PERK_KINDS)
 *  - VipPoints idempotent birikim (source,refId) + tier lifetime (yükselir)
 *  - lifetime rank sub-expire sonrası korunur; activePerksEnabled sub'a bağlı
 *  - getVipCosmetics yalnız {tier,frameMotif,color} (leaderboard-score-safe)
 *  - stipend: aktif sub VIP'e Gold; idempotent; sub yoksa yok
 */

const USER_SUB = 'faz5VipSubUser000001';
const USER_EXPIRED = 'faz5VipExpUser000001';
const USER_FREE = 'faz5VipFreeUser00001';
const NOW = new Date('2026-07-21T12:00:00Z');

let goldItemId: string;

async function setVipFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'VIP_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'VIP_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

async function goldBalance(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({ where: { userId, itemId: goldItemId }, select: { quantity: true } });
  return ui?.quantity ?? 0;
}

async function createUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
}

beforeAll(async () => {
  await resetDatabase();
  const gold = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'faz5-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  goldItemId = gold.id;

  await createUser(USER_SUB);
  await createUser(USER_EXPIRED);
  await createUser(USER_FREE);

  // VIP tier config (küçük eşikler + stipend) — active:true (test).
  await prisma.vipTierConfig.createMany({
    data: [
      { tier: 0, name: 'Standard', minPoints: 0, monthlyStipendGold: 0, active: true },
      { tier: 1, name: 'VIP Bronze', minPoints: 100, frameMotif: 'paragon', color: 'CD7F32', monthlyStipendGold: 50, active: true },
      { tier: 2, name: 'VIP Silver', minPoints: 500, frameMotif: 'ancient', color: 'C0C0C0', monthlyStipendGold: 100, active: true },
    ],
  });

  // USER_SUB → ACTIVE abonelik; USER_EXPIRED → EXPIRED.
  const role = await prisma.role.create({ data: { name: 'faz5-vip-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: { name: 'Faz5 VIP Plan', roleToAssignId: role.id, tierLevel: 1 },
  });
  await prisma.userSubscription.create({
    data: { userId: USER_SUB, subscriptionPlanId: plan.id, platform: 'APPLE', status: 'ACTIVE', expiresAt: null },
  });
  await prisma.userSubscription.create({
    data: { userId: USER_EXPIRED, subscriptionPlanId: plan.id, platform: 'APPLE', status: 'EXPIRED', expiresAt: new Date('2026-06-01T00:00:00Z') },
  });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setVipFlag(true);
});

describe('vip — guardrail: pay-to-win yok', () => {
  it('VIP_PERK_KINDS POWER içermez (yalnız COSMETIC/CONVENIENCE/STIPEND)', () => {
    expect(VIP_PERK_KINDS).not.toContain('POWER');
    expect([...VIP_PERK_KINDS].sort()).toEqual(['CONVENIENCE', 'COSMETIC', 'STIPEND']);
  });
});

describe('vip — VipPoints birikim (idempotent, lifetime)', () => {
  it('aynı source+refId ikinci kez → puan BİR kez; tier lifetime yükselir', async () => {
    await accrueVipPoints(USER_SUB, 600, 'PACK', 'tx-vip-1'); // ≥500 → tier 2
    await accrueVipPoints(USER_SUB, 600, 'PACK', 'tx-vip-1'); // idempotent
    const s = await prisma.userVipStatus.findUnique({ where: { userId: USER_SUB } });
    expect(s?.lifetimePoints).toBe(600);
    expect(s?.tier).toBe(2);

    const ledger = await prisma.vipPointsLedger.count({ where: { userId: USER_SUB } });
    expect(ledger).toBe(1); // tek kayıt
  });

  it('negatif/sıfır points no-op', async () => {
    const before = await prisma.userVipStatus.findUnique({ where: { userId: USER_SUB } });
    await accrueVipPoints(USER_SUB, 0, 'PACK', 'tx-vip-zero');
    const after = await prisma.userVipStatus.findUnique({ where: { userId: USER_SUB } });
    expect(after?.lifetimePoints).toBe(before?.lifetimePoints);
  });
});

describe('vip — status + lifetime rank vs active perks', () => {
  it('flag kapalı → available:false', async () => {
    await setVipFlag(false);
    const st = await getVipStatus(USER_SUB, NOW);
    expect(st.available).toBe(false);
  });

  it('aktif sub → activePerksEnabled true; tier + nextTier', async () => {
    const st = await getVipStatus(USER_SUB, NOW);
    expect(st.available).toBe(true);
    expect(st.tier).toBe(2);
    expect(st.tierName).toBe('VIP Silver');
    expect(st.activePerksEnabled).toBe(true);
    expect(st.nextTier).toBeNull(); // tier 2 en yüksek
  });

  it('lifetime rank sub-expire sonrası KORUNUR; activePerksEnabled false', async () => {
    await accrueVipPoints(USER_EXPIRED, 150, 'PACK', 'tx-exp-1'); // tier 1
    const st = await getVipStatus(USER_EXPIRED, NOW);
    expect(st.tier).toBe(1); // lifetime rank korunur
    expect(st.activePerksEnabled).toBe(false); // sub EXPIRED → Active Perk yok
  });
});

describe('vip — cosmetics (leaderboard-score-safe)', () => {
  it('yalnız {tier,frameMotif,color} döner (puan/skor alanı YOK)', async () => {
    const cos = await getVipCosmetics(USER_FREE, [USER_SUB, USER_EXPIRED, USER_FREE]);
    // USER_SUB tier 2, USER_EXPIRED tier 1, USER_FREE tier 0 (dahil değil)
    expect(cos[USER_SUB]).toEqual({ tier: 2, frameMotif: 'ancient', color: 'C0C0C0' });
    expect(cos[USER_EXPIRED].tier).toBe(1);
    expect(cos[USER_FREE]).toBeUndefined(); // tier 0 → kozmetik yok
    // invariant: hiçbir kozmetik nesnesi skor/puan sızdırmaz
    for (const v of Object.values(cos)) {
      expect(Object.keys(v).sort()).toEqual(['color', 'frameMotif', 'tier']);
    }
  });

  it('flag kapalı → boş kozmetik', async () => {
    await setVipFlag(false);
    const cos = await getVipCosmetics(USER_FREE, [USER_SUB]);
    expect(cos).toEqual({});
  });
});

describe('vip — monthly stipend (Active Perk)', () => {
  it('aktif sub VIP Gold alır; idempotent; sub yoksa yok', async () => {
    const subBefore = await goldBalance(USER_SUB);
    const expBefore = await goldBalance(USER_EXPIRED);

    const r = await grantMonthlyStipend(NOW);
    expect(r.granted).toBe(1); // yalnız USER_SUB (tier 2 → 100 Gold)
    expect(await goldBalance(USER_SUB)).toBe(subBefore + 100);
    expect(await goldBalance(USER_EXPIRED)).toBe(expBefore); // sub yok → yok

    // idempotent — aynı ay ikinci run GRANT VERMEZ
    const again = await grantMonthlyStipend(NOW);
    expect(again.granted).toBe(0);
    expect(await goldBalance(USER_SUB)).toBe(subBefore + 100); // double YOK
    // 🔴 ve "0 grant" ARTIK YORUMLANABİLİR: zaten alınmış olduğu SÖYLENİR.
    expect(again.alreadyGranted).toBe(1);
    expect(again.failed).toBe(0);
  });
});

/**
 * 🔴 GÖZETİMSİZ PARA İŞİ — SIFIR YORUMLANABİLİR OLMALI (20.13 · 2026-09-07).
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * `grantMonthlyStipend` yalnız BAŞARI sayısını (`granted`) döndürüyordu ve
 * grant düşüşlerini `logger.warn` ile YUTUYORDU. Zamanlayıcı da
 * `if (granted > 0)` ile logluyordu ⇒ hak sahiplerinin HEPSİNİN grant'ı
 * düşse o gece **hiçbir satır basılmaz**, gece sessiz ve başarılı görünürdü.
 * Abonelik parası alınmış oyuncuya Gold gitmiyor ve bunu söyleyen hiçbir şey
 * yok — "sessiz kayıp" tanımının kendisi.
 *
 * Şekil KARDEŞ işten alındı: `scanExpiredGracePeriods` →
 * `{ scanned, suspended, recovered }`. Payda görünmeden sıfır okunamaz.
 */
describe('20.13 — stipend koşusu KENDİNİ AÇIKLAR (gözetimsiz para işi)', () => {
  const KIRIK = 'faz5VipKirikUser0001'; // MemoryCore YOK → applyMutation düşer

  it('🔴 GRANT DÜŞÜŞÜ SAYILIR — warn kaydına yutulmaz', async () => {
    // User + aktif abonelik + VIP tier VAR, ama MemoryCore YOK ⇒ para yazımı
    // düşer. Gerçek hayattaki karşılığı: yarım kalmış hesap, kilitli satır,
    // geçici DB hatası — hepsi aynı dalı kullanır.
    await prisma.user.create({
      data: {
        id: KIRIK,
        username: KIRIK.toLowerCase(),
        email: `${KIRIK.toLowerCase()}@cryptohighway.com`,
        name: KIRIK,
        identities: { email: [`${KIRIK.toLowerCase()}@cryptohighway.com`] },
        provider: 'password',
        platform: 'IOS',
        isVerified: true,
        status: 'ACTIVE',
      },
    });
    const plan = await prisma.subscriptionPlan.findFirst({ select: { id: true } });
    await prisma.userSubscription.create({
      data: { userId: KIRIK, subscriptionPlanId: plan!.id, platform: 'APPLE', status: 'ACTIVE', expiresAt: null },
    });
    await prisma.userVipStatus.create({
      data: { userId: KIRIK, tier: 2, lifetimePoints: 500 },
    });

    // ⚠ DÜŞÜŞ ENJEKTE EDİLİYOR ve sebebi kayda geçer: `applyMutation`ın
    // DOĞAL olarak düştüğü bir hâl üretilemedi (MemoryCore'suz kullanıcıda bile
    // başarıyla yazıyor — ölçüldü, varsayılmadı). Sınanan şey düşüşün SEBEBİ
    // değil, düşüşün SAYILIP SAYILMADIĞI; o yüzden sebep taklit edilir.
    const economy = require('../../src/features/memoryCore/economy.service');
    const gercek = economy.applyMutation;
    const casus = jest
      .spyOn(economy, 'applyMutation')
      .mockImplementation((...args: unknown[]) => {
        const cmd = args[0] as { userId: string };
        return cmd.userId === KIRIK
          ? Promise.reject(new Error('enjekte edilmiş grant hatası'))
          : gercek(cmd);
      });

    // Bir SONRAKİ ay: USER_SUB zaten almış sayılmasın diye ileri tarih.
    const gelecekAy = new Date('2026-10-15T00:00:00Z');
    const r = await grantMonthlyStipend(gelecekAy);
    casus.mockRestore();

    // VAKUM: iş gerçekten çalıştı ve birini ÖDEDİ.
    expect(r.granted).toBeGreaterThanOrEqual(1);
    // 🔴 ASIL İDDİA: düşen kişi SAYILDI.
    expect(r.failed).toBe(1);
    // Ve payda görünür — "kaç kişiye bakıldı" bilinmeden sıfır okunamaz.
    expect(r.eligible).toBeGreaterThanOrEqual(2);
  }, 60000);

  it('🔴 ZAMANLAYICI koşuyu DAİMA raporlar — "granted > 0" kapısı YOK', () => {
    const kaynak = readFileSync(
      resolve(__dirname, '../../src/jobs/scheduler.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n');
    // Eski hâl: `if (granted > 0) logger.info(...)` ⇒ sıfır gece SESSİZDİ.
    // ⚠ LAFZİ DEĞİL DESENLE: `if (s.granted > 0)` gibi bir varyant da
    // aynı sessizliği üretir; kural o yüzden desenle çivilenir.
    expect(/granted\s*>\s*0/.test(kaynak)).toBe(false);
    // Düşüş varsa `error` seviyesinde bağırır.
    expect(kaynak).toContain("logger.error('cron:vip.stipend.failed_grants'");
  });

  it('🔴 SONUÇ ŞEKLİ KARDEŞ İŞLE AYNI AİLEDEN — payda taşır', () => {
    const kaynak = readFileSync(
      resolve(__dirname, '../../src/features/vip/vip.service.ts'),
      'utf8',
    );
    for (const alan of ['eligible', 'granted', 'alreadyGranted', 'noSubscription', 'failed']) {
      expect(kaynak).toContain(`${alan}:`);
    }
    // Çıplak sayı dönüşü GERİ GELMESİN.
    expect(kaynak).not.toContain('grantMonthlyStipend(now: Date = new Date()): Promise<number>');
  });
});
