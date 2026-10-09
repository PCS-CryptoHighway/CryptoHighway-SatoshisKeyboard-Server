import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  findPrunableGuests,
  pruneGuestUser,
  FKLESS_USER_TABLES,
} from '../../src/features/user/guest-prune.service';
import { deletedMockUids } from '../../src/test-support/firebase-auth.mock';
import { gercekSaatte } from '../utils/gercek-saat';

/**
 * MİSAFİR S10 — BUDAMA SÖZLEŞMESİ (§2.8). Araç Faz 1'de KOŞTURULMAZ;
 * bu testler aracın üç tuzağa karşı sözünü kilitler:
 *  1. Aday seçimi: yalnız SESSİZ + parasız + ödülsüz misafir. lastLoginAt
 *     tek başına yetmez — taze aktivite (ActiveMission) adayı düşürür.
 *  2. FK'sız tablolar (22) budamada AÇIKÇA temizlenir — prisma.user.delete
 *     onları süpürmez; kalıntı kalıcı yetim satırdır.
 *  3. Firebase hesabı eşlenir (admin.deleteUser çağrısı) — hayalet UID
 *     hesabı yeniden açamaz.
 *  + Yarış korkuluğu: bağlanmış (isGuest=false) hesap ASLA silinmez.
 */

const OLD = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // 60 gün önce
const IDLE_DAYS = 30;

async function createGuest(id: string, username: string, opts: {
  lastLoginAt?: Date;
  isGuest?: boolean;
} = {}) {
  await prisma.user.create({
    data: {
      id,
      username,
      email: opts.isGuest === false ? `${username}@cryptohighway.com` : null,
      isGuest: opts.isGuest ?? true,
      identities: {},
      provider: 'anonymous',
      platform: 'IOS',
      status: 'ACTIVE',
      createdAt: OLD,
      lastLoginAt: opts.lastLoginAt ?? OLD,
    },
  });
  // updatedAt @updatedAt olduğu için create'te now yazılır — sessizlik
  // kriterini sınamak için geçmişe çekilir (Prisma updatedAt'i raw ile).
  await prisma.$executeRaw`UPDATE "User" SET "updatedAt" = ${OLD} WHERE id = ${id}`;
}

beforeAll(async () => {
  await resetDatabase();
}, 60000);

describe('findPrunableGuests — aday seçimi', () => {
  it('sessiz + parasız + ödülsüz eski misafir ADAYDIR; taraflılar DEĞİLDİR', async () => {
    await createGuest('prune_silent_000000000001', 'silent_guest_1');
    await createGuest('prune_fresh_0000000000001', 'fresh_guest_1', {
      lastLoginAt: new Date(), // taze giriş — aday değil
    });
    await createGuest('prune_linked_000000000001', 'linked_user_1', { isGuest: false }); // misafir değil
    // Erken-ödüllü misafir (kontenjan tüketmiş — silinirse ödül kimliği kaybolur)
    await createGuest('prune_early_0000000000001', 'early_guest_1');
    await prisma.earlyUserReward.create({
      data: { userId: 'prune_early_0000000000001', segment: 'GENERAL' },
    });
    // Eski görünüp YENİ oynayan misafir (tuzak 1): lastLoginAt eski ama
    // taze ActiveMission var — aday DEĞİL.
    await createGuest('prune_active_000000000001', 'active_guest_1');
    await prisma.activeMission.create({
      data: {
        userId: 'prune_active_000000000001',
        symbol: 'BTCUSDT',
        side: 'ATTACK',
        status: 'CLOSED',
        closeReason: 'MANUAL',
        deploymentIndex: 50000,
        energyP1x: 10,
        baseEnergy: 10,
      },
    });

    const ids = (await findPrunableGuests(IDLE_DAYS)).map(c => c.id);
    expect(ids).toContain('prune_silent_000000000001');
    expect(ids).not.toContain('prune_fresh_0000000000001');
    expect(ids).not.toContain('prune_linked_000000000001');
    expect(ids).not.toContain('prune_early_0000000000001');
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(ids).not.toContain('prune_active_000000000001');
    });
  }, 30000);
});

describe('pruneGuestUser — üç katmanlı silme', () => {
  it("FK'sız satırlar AÇIKÇA temizlenir + user silinir + Firebase eşlenir", async () => {
    const UID = 'prune_target_000000000001';
    await createGuest(UID, 'prune_target_1');
    // FK'sız iki tabloya kalıntı satır ek (cascade bunları GÖRMEZ):
    await prisma.economyMutation.create({
      data: {
        userId: UID,
        kind: 'GENERIC_REWARD',
        source: 'SYSTEM',
        deltaP1x: 0,
        deltaGold: 0,
        idempotencyKey: `prune-test:${UID}`,
      },
    });
    await prisma.analyticsEvent.create({
      data: { userId: UID, name: 'prune_test_event', platform: 'ios' },
    });

    const res = await pruneGuestUser(UID);
    expect(res.deleted).toBe(true);

    expect(await prisma.user.findUnique({ where: { id: UID } })).toBeNull();
    // 22 tablonun TAMAMI sıfır kalıntı (tek kaynak listesi üzerinden):
    for (const t of FKLESS_USER_TABLES) {
      expect({ table: t.name, count: await t.count(UID) }).toEqual({ table: t.name, count: 0 });
    }
    // Firebase eşleşmesi: deleteUser ÇAĞRILDI (mock kaydı) — hayalet UID
    // /users/guest'ten hesabı diriltemez.
    expect(deletedMockUids).toContain(UID);
  }, 30000);

  it('YARIŞ KORKULUĞU: bağlanmış hesap silinmez — FK\'sız silmeler de geri sarılır', async () => {
    const UID = 'prune_racer_0000000000001';
    await createGuest(UID, 'prune_racer_1', { isGuest: false });
    await prisma.economyMutation.create({
      data: {
        userId: UID,
        kind: 'GENERIC_REWARD',
        source: 'SYSTEM',
        deltaP1x: 0,
        deltaGold: 0,
        idempotencyKey: `prune-race:${UID}`,
      },
    });

    const res = await pruneGuestUser(UID);
    expect(res.deleted).toBe(false);
    // Hesap DURUYOR ve FK'sız satırı da duruyor (aynı tx geri sarıldı).
    expect(await prisma.user.findUnique({ where: { id: UID } })).not.toBeNull();
    expect(await prisma.economyMutation.count({ where: { userId: UID } })).toBe(1);
  }, 30000);
});
