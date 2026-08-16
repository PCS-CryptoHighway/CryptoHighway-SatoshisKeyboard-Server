import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import request from 'supertest';

let user: {
  idToken: string;
  localId: string;
};

type PurchaseBody = {
  type: 'ITEM' | 'TOPUP';
  caravanItemId?: string;
  topupId?: string;
  receipt: string;
  provider: 'APPLE' | 'GOOGLE';
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const purchase = async (user: { idToken: string }, body: PurchaseBody) => {
  return await request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send(body);
};

const getUserItems = async (
  user: {
    idToken: string;
    localId: string;
  },
  itemId: string,
) => {
  const response = await request(app)
    .get(`/users/${user.localId}/items?query=itemId==${itemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User Items', { user: user.localId, items: response.body.data });
  return response.body.data[0] ?? null;
};

const getUserMemoryCore = async (user: { idToken: string; localId: string }) => {
  const response = await request(app)
    .get(`/users/${user.localId}/memory-core`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User MemoryCore', { user: user.localId, memoryCore: response.body.data });
  return response.body.data;
};

describe('POST /purchases', () => {
  it('POST /purchases happy path for item', async () => {
    const item = await getUserItems(user, 'item-001');
    expect(item).toBeNull();
    const res = await purchase(user, {
      type: 'ITEM',
      caravanItemId: 'caravan-item-001',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(200);
    const afterItem = await getUserItems(user, 'item-001');
    expect(afterItem).toBeDefined();
    expect(afterItem.quantity).toBe(1);
  });

  /**
   * 🔴 P1X SATIN ALINAMAZ — KANONİK HÜKÜM (2026-08-16).
   *
   * Bu test ESKİDEN "happy path for topup" adındaydı ve TAM TERSİNİ
   * çiviliyordu: `topup-001` seed'i `currency: "USD"` taşıyor ve test
   * `p1xBalance + 100` bekliyordu — yani "gerçek parayla P1X yatar" yolu
   * süitin MUTLU YOLU olarak kutsanmıştı.
   *
   * Oysa oyunun kanonik hükmü ve App Store disclaimer'ı şudur: *"P1X is
   * earned exclusively through gameplay — cannot be purchased, traded, or
   * exchanged."* Ayrıca "virtual USD" kavramı N-01 ile disclaimer'dan
   * ÇIKARILDI; USD taşıyan TOPUP artık yalnızca YANLIŞ YAPILANDIRMADIR.
   *
   * Canlı katalog bugün temiz (3 TOPUP, üçü de GOLD — prod doğrulandı),
   * yani bu dal fiilen ölüydü; ama tek bir yanlış seed satırı onu
   * canlandırırdı ve TEST BUNU ONAYLARDI. Sözleşme tersine çevrildi:
   * GOLD olmayan TOPUP 410 ile REDDEDİLİR ve P1X bakiyesi DEĞİŞMEZ.
   *
   * MUTASYON KANITI: purchase.service.ts'teki `throw` kaldırılıp yerine
   * eski `depositFunds` çağrısı konursa bu test kırılır (200 + artan bakiye).
   */
  it('GOLD olmayan TOPUP reddedilir — P1X gerçek parayla ALINAMAZ', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const p1xBalance = Number(memoryCore.p1xBalance);
    const res = await purchase(user, {
      type: 'TOPUP',
      topupId: 'topup-001', // seed: currency USD → teslim edilemez
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(410);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterP1xBalance = Number(afterMemoryCore.p1xBalance);
    expect(afterP1xBalance).toBe(p1xBalance); // tek P1X bile yatmaz
  });

  it('POST /purchases failed path for invalid receipt', async () => {
    const item = await getUserItems(user, 'item-001');
    expect(item).toBeDefined();
    expect(item.quantity).toBe(1);
    const res = await purchase(user, {
      type: 'ITEM',
      caravanItemId: 'caravan-item-001',
      receipt: 'invalid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(400);
    const afterItem = await getUserItems(user, 'item-001');
    expect(afterItem).toBeDefined();
    expect(afterItem.quantity).toBe(1);
  });

  it('POST /purchases failed path for invalid topup', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const p1xBalance = Number(memoryCore.p1xBalance);
    const res = await purchase(user, {
      type: 'TOPUP',
      topupId: 'topup-001',
      receipt: 'invalid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(400);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterP1xBalance = Number(afterMemoryCore.p1xBalance);
    expect(afterP1xBalance).toBe(p1xBalance);
  });

  it('POST /purchases failed path for invalid caravan item', async () => {
    const res = await purchase(user, {
      type: 'ITEM',
      caravanItemId: 'invalid-caravan-item-id',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(404);
    const afterItem = await getUserItems(user, 'item-001');
    expect(afterItem.quantity).toBe(1);
  });

  it('POST /purchases failed path for invalid topup', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const p1xBalance = Number(memoryCore.p1xBalance);
    const res = await purchase(user, {
      type: 'TOPUP',
      topupId: 'invalid-topup-id',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(404);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterP1xBalance = Number(afterMemoryCore.p1xBalance);
    expect(afterP1xBalance).toBe(p1xBalance);
  });

  it('idempotent replay: aynı transactionId İKİNCİ kez grant ETMEZ', async () => {
    // Revenue-yolu güvencesi: gerçek Apple aynı receipt için aynı transactionId
    // döner; @@unique(provider, transactionId) + service pre-check aynı işlemi
    // ikinci kez credit etmemeli (çift grant = ekonomi ihlali).
    const before = await getUserItems(user, 'item-001');
    const q0 = before.quantity;

    const body: PurchaseBody = {
      type: 'ITEM',
      caravanItemId: 'caravan-item-001',
      receipt: 'tx:replay-001',
      provider: 'APPLE',
    };
    const first = await purchase(user, body);
    expect(first.status).toBe(200);
    const mid = await getUserItems(user, 'item-001');
    expect(mid.quantity).toBe(q0 + 1);

    // REPLAY — aynı receipt (→ aynı transactionId): 200 idempotent, grant YOK.
    const replay = await purchase(user, body);
    expect(replay.status).toBe(200);
    if (first.body?.data?.id && replay.body?.data?.id) {
      expect(replay.body.data.id).toBe(first.body.data.id);
    }
    const after = await getUserItems(user, 'item-001');
    expect(after.quantity).toBe(q0 + 1); // ÇİFT GRANT YOK
  });

  it('cross-account claim: başka hesabın transactionId denemesi 409', async () => {
    // Aynı Apple işlemi başka bir kullanıcı hesabı altında tekrar sunulursa
    // hak-sahipliği çakışması → 409 TRANSACTION_ALREADY_CLAIMED (grant yok).
    const other = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
    const res = await purchase(other, {
      type: 'ITEM',
      caravanItemId: 'caravan-item-001',
      receipt: 'tx:replay-001',
      provider: 'APPLE',
    });
    expect(res.status).toBe(409);
    const otherItem = await getUserItems(
      { idToken: other.idToken, localId: other.localId },
      'item-001',
    );
    expect(otherItem).toBeNull(); // sızıntı grant yok
  });

  it('POST /purchases failed path for invalid body', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const p1xBalance = Number(memoryCore.p1xBalance);
    const res = await purchase(user, {
      type: 'INVALID' as 'ITEM' | 'TOPUP',
      topupId: 'invalid-topup-id',
      receipt: 'valid',
      provider: 'INVALID' as 'APPLE' | 'GOOGLE',
    });
    expect(res.status).toBe(400);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterP1xBalance = Number(afterMemoryCore.p1xBalance);
    expect(afterP1xBalance).toBe(p1xBalance);
  });
});
