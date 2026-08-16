import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { syncPaidTier } from '../../src/features/mission/mission.progress.service';
import { getUserActiveSubscription } from '../../src/features/subscription/subscription.service';

/**
 * paidTier HİZALAMASI — "süresiz abonelik = abonelik yok" sanılıyordu.
 *
 * `syncPaidTier` aktif abonelikleri `expiresAt: { gt: now }` ile süzüyordu;
 * yani `expiresAt === null` olan SÜRESİZ abonelikler (erken-destekçi hattı)
 * hiç sayılmıyor ve o oyuncuların `paidTier`ı her günlük hizalamada 0'a
 * düşüyordu. Prod ölçümü (2026-08-11): **12 aktif aboneliğin 10'unda
 * `expiresAt` NULL.**
 *
 * Bu, fonksiyonun kendi doğuş sebebinin ikizidir — kod yorumu: *"Ultimate
 * ACTIVE olduğu hâlde backend 'sub yokmuş gibi' davranıyordu."*
 *
 * Kardeş fonksiyon `vip.service.hasActiveSubscription` aynı soruyu
 * `OR: [{ expiresAt: null }, { expiresAt: { gt: now } }]` ile DOĞRU
 * cevaplıyordu. Çivilenen invaryant: **iki fonksiyon "bu abonelik aktif mi"
 * sorusuna farklı cevap veremez.**
 *
 * Kapsam notu: bugün `paidTier` yalnız `signalLevel`i besliyor ve onun
 * okuyucusu yok — yani kırık kozmetiktir. Test yine de gereklidir çünkü
 * `paidTier`ı "abonesi var mı" diye okuyacak ilk kod, abonelerin %83'ünü
 * ücretsiz sayardı.
 */

const LIFETIME = 'paidtier-lifetime';
const DATED = 'paidtier-dated';
const EXPIRED = 'paidtier-expired';
const MIXED = 'paidtier-mixed';
/** T0-3: yüksek tier ÖNCE, düşük tier SONRA alınır — `createdAt desc` yanılır. */
const DOWNGRADE = 'paidtier-downgrade';

const YEAR_AHEAD = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
const YEAR_AGO = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

let roleId: string;
const planIds: Record<number, string> = {};

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

async function subscribe(userId: string, tierLevel: number, expiresAt: Date | null) {
  await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planIds[tierLevel],
      platform: 'APPLE',
      status: 'ACTIVE',
      expiresAt,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  const role = await prisma.role.create({ data: { name: 'paidtier-test-role', status: 'ACTIVE' } });
  roleId = role.id;
  for (const tier of [1, 4]) {
    const plan = await prisma.subscriptionPlan.create({
      data: { name: `Tier ${tier} Test`, tierLevel: tier, roleToAssignId: roleId },
    });
    planIds[tier] = plan.id;
  }
  for (const u of [LIFETIME, DATED, EXPIRED, MIXED, DOWNGRADE]) await makeUser(u);
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

async function paidTierOf(userId: string): Promise<number> {
  const p = await prisma.userMissionProgress.findUnique({ where: { userId } });
  return p?.paidTier ?? -1;
}

describe('paidTier hizalaması', () => {
  it('SÜRESİZ abonelik (expiresAt = null) SAYILIR — prod abonelerinin %83\'ü bu', async () => {
    await subscribe(LIFETIME, 1, null);
    await syncPaidTier(LIFETIME);
    // Eski hâlde burası 0 olurdu: aktif, ödenmiş abonelik yok sayılıyordu.
    expect(await paidTierOf(LIFETIME)).toBe(1);
  }, 30000);

  it('TARİHLİ ve geçerli abonelik sayılır (regresyon yok)', async () => {
    await subscribe(DATED, 4, YEAR_AHEAD);
    await syncPaidTier(DATED);
    expect(await paidTierOf(DATED)).toBe(4);
  }, 30000);

  it('SÜRESİ GEÇMİŞ abonelik SAYILMAZ — kapı hâlâ kapalı', async () => {
    await subscribe(EXPIRED, 4, YEAR_AGO);
    await syncPaidTier(EXPIRED);
    expect(await paidTierOf(EXPIRED)).toBe(0);
  }, 30000);

  it('SÜRESİZ + TARİHLİ birlikteyse EN YÜKSEK tier kazanır', async () => {
    await subscribe(MIXED, 1, null); // süresiz, düşük tier
    await subscribe(MIXED, 4, YEAR_AHEAD); // tarihli, yüksek tier
    await syncPaidTier(MIXED);
    // Süresiz olan sayılıyor AMA max kuralı bozulmuyor.
    expect(await paidTierOf(MIXED)).toBe(4);
  }, 30000);
});

/**
 * T0-3 · AKTİF ABONELİK SEÇİMİ — "EN YENİ" DEĞİL "EN YÜKSEK TIER" (2026-08-17)
 *
 * `syncPaidTier` yukarıda `max(tierLevel)` ile doğru cevap veriyor. Ama
 * oyuncunun EKRANDA gördüğü abonelik `getUserActiveSubscription`dan geliyordu
 * ve o `createdAt: 'desc'` ile **en son alınanı** döndürüyordu.
 *
 * Çoklu aktif abonelik kenar durum değil: kurucu hediyesi ÖMÜR BOYU Basic
 * veriyor (10.000 slot), yani ücretli tier alan her kurucuda iki aktif
 * abonelik olur. Prod (2026-08-17): 14 aktif abonelik / 13 kullanıcı, biri
 * çift — kod doğru cevabı yalnız TESADÜFEN veriyordu (ücretli olan sonra
 * oluşmuştu). Tesadüf downgrade/crossgrade'de bozulur: Ultimate'tan Basic'e
 * geçen oyuncunun Ultimate'ı dönem sonuna kadar AKTİF kalır ve uygulama ona
 * ödediğinin ALTINI gösterirdi.
 *
 * MUTASYON KANITI: orderBy tekrar `{ createdAt: 'desc' }` yapıldı → DERLENDİ
 * ve TAM BU test kırıldı (tier 1 döndü), diğer 4'ü ayakta kaldı.
 */
describe('T0-3 — aktif abonelik seçimi EN YÜKSEK tier ile yapılır', () => {
  it('yüksek tier ÖNCE, düşük tier SONRA alınmışsa YİNE yüksek olan döner', async () => {
    // Sıra kritik: tier 4 önce yaratılır, tier 1 sonra → `createdAt desc` tier 1 der.
    await subscribe(DOWNGRADE, 4, YEAR_AHEAD);
    await new Promise(r => setTimeout(r, 15)); // createdAt'ler ayrışsın
    await subscribe(DOWNGRADE, 1, null);

    const aktif = await getUserActiveSubscription(DOWNGRADE);
    expect(aktif?.subscriptionPlan.tierLevel).toBe(4);
  }, 30000);

  it('iki fonksiyon AYNI cevabı verir — syncPaidTier ile getUserActiveSubscription ayrışamaz', async () => {
    await syncPaidTier(DOWNGRADE);
    const aktif = await getUserActiveSubscription(DOWNGRADE);
    expect(await paidTierOf(DOWNGRADE)).toBe(aktif?.subscriptionPlan.tierLevel);
  }, 30000);
});
