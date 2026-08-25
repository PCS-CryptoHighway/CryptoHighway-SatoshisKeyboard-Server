/**
 * KAMPANYA KATILIMCI SAYACI — EKRANDAKİ SAYI VERİYLE UYUŞMALI (2026-08-25)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Prod ölçümü: `New User Daily Starter` kampanyasında **17 katılım kaydı**
 * vardı ve `currentParticipants` **0** yazıyordu. O alan iOS `RewardCampaign`
 * DTO'suyla ekrana gider ⇒ **17 kişi katılmışken oyuncu "0 katılımcı"
 * okuyordu.**
 *
 * Sebep: sayacı artıran İKİ kod yolu da `type = 'FIRST_N_USERS'` dalındaydı
 * (slot yarışı için atomik updateMany). `NEW_USER_DAILY` katılımı
 * `createUserRewardCampaignForUser`dan geçiyor ve sayaca hiç dokunmuyordu — iki kampanya
 * tipi, tek alan, tek yazıcı.
 *
 * ⚠ KUSURUN SINIFI: **"0" geçerli bir sayıdır.** Hiçbir test kırılmadı,
 * hiçbir log kırmızı yandı, hiçbir nöbet öttü — çünkü yanlış sayı ile
 * "henüz kimse katılmadı" AYNI ŞEKLE sahipti ([[feedback_vakum_basari]]).
 * Bu, bu deponun en pahalı kusur ailesidir.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * 1. Katılım kaydı doğduğunda sayaç ARTAR.
 * 2. Aynı kullanıcı iki kez katılamaz ⇒ sayaç İKİ KEZ ARTMAZ (idempotency).
 * 3. Sayaç, gerçek satır sayımıyla UYUŞUR — testin sorduğu şey bir sabit
 *    değil, iki kaynağın HİZASI.
 */
import {
  createUserRewardCampaignForUser,
} from '../../src/features/reward/campaign/reward.campaign.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';

let campaignId = '';

/** Sayaç ↔ gerçek satır sayımı hizası — asıl iddia bu. */
async function hizaOlc(id: string) {
  const c = await prisma.rewardCampaign.findUniqueOrThrow({ where: { id } });
  const gercek = await prisma.userRewardCampaign.count({ where: { campaignId: id } });
  return { sayac: c.currentParticipants, gercek };
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  // ⚠ `seed()` NEW_USER_DAILY kampanyası KURMUYOR (ölçüldü) — test kendi dar
  // dünyasını kurar. `maxParticipants` bilerek null: bu tip bir slot yarışı
  // değildir ve olmayan bir kıtlığı teste yazmak, testi de yalancı yapardı.
  const c =
    (await prisma.rewardCampaign.findFirst({ where: { type: 'NEW_USER_DAILY' } })) ??
    (await prisma.rewardCampaign.create({
      data: {
        name: 'TEST · New User Daily',
        type: 'NEW_USER_DAILY',
        isActive: true,
        durationDays: 7,
      } as any,
    }));
  campaignId = c.id;
}, 120000);

describe('kampanya katılımcı sayacı', () => {
  it('🔴 KATILIM SAYACI ARTIRIR — ekran gerçeği söyler', async () => {
    const u = await prisma.user.findFirstOrThrow();
    // Temiz başlangıç: bu kullanıcının kaydı ve sayaç sıfırlanır.
    await prisma.userRewardProgress.deleteMany({ where: { campaignId } });
    await prisma.userRewardCampaign.deleteMany({ where: { campaignId } });
    await prisma.rewardCampaign.update({
      where: { id: campaignId },
      data: { currentParticipants: 0 },
    });

    await createUserRewardCampaignForUser(u.id);

    const { sayac, gercek } = await hizaOlc(campaignId);
    expect(gercek).toBe(1);
    // 🔴 ASIL İDDİA: iki kaynak HİZALI. Sabit beklemek yerine hiza sorulur —
    // çünkü kusurun kendisi tam olarak iki kaynağın ayrışmasıydı.
    expect(sayac).toBe(gercek);
  });

  it('🔴 İKİNCİ KATILIM SAYACI İKİ KEZ ARTIRMAZ (idempotency)', async () => {
    const u = await prisma.user.findFirstOrThrow();
    const once = await hizaOlc(campaignId);

    await createUserRewardCampaignForUser(u.id); // aynı kullanıcı, ikinci çağrı

    const sonra = await hizaOlc(campaignId);
    expect(sonra.gercek).toBe(once.gercek); // yeni kayıt YOK
    expect(sonra.sayac).toBe(once.sayac);   // ⇒ sayaç da artmamalı
    expect(sonra.sayac).toBe(sonra.gercek);
  });
});
