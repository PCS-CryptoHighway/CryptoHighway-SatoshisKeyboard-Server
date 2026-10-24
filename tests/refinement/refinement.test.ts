import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { resetDatabase } from '../utils/resetDatabase';

type TestUser = {
  idToken: string;
  localId: string;
};

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';

let user1: TestUser;

const auth = (user: TestUser) => `Bearer ${user.idToken}`;

/** Helper: Get user's gold quantity */
async function getGoldQuantity(userId: string): Promise<number> {
  const goldItem = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  const userGold = await prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId, itemId: goldItem!.id, level: 0 } }
  });
  return userGold?.quantity ?? 0;
}

/** Helper: Get P1X balance of a specific pool */
async function getP1xBalance(userId: string, pool: 'MAIN' | 'ACTIVITY'): Promise<number> {
  const memoryCore = await prisma.memoryCore.findUnique({ where: { userId } });
  const pb = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: memoryCore!.id, pool } }
  });
  return Number(pb?.p1xBalance ?? 0);
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();

  user1 = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

describe('GET /refinement/blueprints', () => {
  it('should return all item blueprints inside data wrapper', async () => {
    const res = await request(app)
      .get('/refinement/blueprints')
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    // Blueprint kayıt defteri src/features/items/item.blueprint.ts.
    // (Eski CPS_MASTER/MUGETSU_MASTER kodları APS_MASTER/OMEGATSU_MASTER
    // olarak yeniden adlandırıldı.)
    expect(res.body.data.ULTIMATE_MASTER).toBeDefined();
    expect(res.body.data.APS_MASTER).toBeDefined();
    expect(res.body.data.OMEGATSU_MASTER).toBeDefined();
  });
});

describe('GET /refinement/preview/:userItemId', () => {
  it('should return 400 if item has no blueprint', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'NOT_REFINEABLE' } }
    });

    const res = await request(app)
      .get(`/refinement/preview/${item!.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('not refineable');
  });

  it('should return valid preview for standard level (+0)', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 0 }
    });

    const res = await request(app)
      .get(`/refinement/preview/${item!.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.currentLevel).toBe(0);
    expect(res.body.data.nextLevel).toBe(1);
    expect(res.body.data.baseChance).toBe(100);
    // Maliyet formülü KODDA sabit: targetLevel × 1e9 P1X + targetLevel GOLD.
    // (RefinementConfig tablosu artık okunmuyor.)
    expect(res.body.data.p1xCost).toBe(1_000_000_000);
    expect(res.body.data.goldCost).toBe(1);
    // Yeni sözleşme: her refine bir malzeme ister; Standard'da Copy Scroll
    // gerçek kurbanın yerine geçebilir.
    expect(res.body.data.requiresSacrifice).toBe(true);
    expect(res.body.data.copyScrollAllowed).toBe(true);
  });
});

describe('POST /refinement/refine - Economy & Material Verification', () => {
  
  it('should decrease P1X (Activity/Main) and Gold after successful standard refinement', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 0 }
    });

    const initialGold = await getGoldQuantity(USER_1_ID);
    const initialP1x = await getP1xBalance(USER_1_ID, 'MAIN');

    // Yeni sözleşme: malzeme zorunlu — sacrificeUserItemId VEYA useCopyScroll.
    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({ userItemId: item!.id, useCopyScroll: true });

    expect(res.status).toBe(200);
    expect(res.body.data.success).toBe(true);
    expect(res.body.data.costPaid.p1xAmount).toBe(1_000_000_000);
    expect(res.body.data.costPaid.goldAmount).toBe(1);

    const finalGold = await getGoldQuantity(USER_1_ID);
    expect(finalGold).toBe(initialGold - res.body.data.costPaid.goldAmount);

    const finalP1x = await getP1xBalance(USER_1_ID, 'MAIN');
    expect(finalP1x).toBe(initialP1x - res.body.data.costPaid.p1xAmount);

    const upgraded = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: item!.itemId, level: 1 } }
    });
    expect(upgraded).toBeTruthy();
  });

  it('Copy Scroll standart refine sonrası 1 azalır', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 1 },
    });
    const copyScroll = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'REFINEMENT_COPY_SCROLL' } },
    });

    const initialScrollQty = copyScroll!.quantity;

    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({ userItemId: item!.id, useCopyScroll: true });

    expect(res.status).toBe(200);

    const updatedScroll = await prisma.userItem.findUnique({ where: { id: copyScroll!.id } });
    const finalScrollQty = updatedScroll?.quantity ?? 0;
    expect(finalScrollQty).toBe(initialScrollQty - 1);
  });

  // Sözleşme değişikliği: Copy Scroll YALNIZCA Standard (+0→+8) içindir.
  // Paragon geçişi ve Paragon üstü gerçek kurban ister.
  it('Paragon seviyesinde Copy Scroll reddedilir (400)', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 10 },
    });

    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({ userItemId: item!.id, useCopyScroll: true });

    expect(res.status).toBe(400);
    expect(res.body.code ?? res.body.errorCode).toBe('COPY_SCROLL_NOT_ALLOWED');
  });

  // Sözleşme değişikliği: "level drop" mekaniği KALDIRILDI. Paragon başarısızlığı
  // malzeme + maliyeti yakar ama itemin seviyesini DÜŞÜRMEZ.
  it('Paragon başarısızlığı maliyeti yakar, seviyeyi düşürmez', async () => {
    const baseItem = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });

    // Hedef +11, kurban da +11 aynı stack'ten (2 kopya → 1 yak, 1 hedef).
    const itemAt11 = await prisma.userItem.upsert({
      where: {
        user_item_unique_user_item: {
          userId: USER_1_ID,
          itemId: baseItem!.id,
          level: 11,
        },
      },
      update: { quantity: 2 },
      create: { userId: USER_1_ID, itemId: baseItem!.id, level: 11, quantity: 2 },
    });

    const initialGold = await getGoldQuantity(USER_1_ID);
    // equalLevelBonus (+50) + baseChance (~99) → 100'e clamp'lenir; şansı
    // kırmak için tier floor (+10) kurban kullanılır: bonus yok, chance ~99.
    const sacrificeAt10 = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, itemId: baseItem!.id, level: 10 },
    });
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.999);

    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({
        userItemId: itemAt11.id,
        sacrificeUserItemId: sacrificeAt10!.id,
      });

    // ⚠ KARARSIZ KIRMIZI TEŞHİS EDİLEBİLİR OLSUN (2026-09-07): bu satır
    // tam-süit koşusunda BİR KEZ 403 verdi (3 koşunun 1'i) ve tek başına ya
    // da `takas`la eşleştirildiğinde TEKRARLAMADI. 403 `ensurePermission`ten
    // gelir ve gövdesinde `reason` taşır — ama iddia yalnız STATUS'a bakıyordu,
    // yani bir sonraki oluşta da SEBEP KAYBOLACAKTI
    // ([[feedback_kapi_kanit_imha]]: düşen kapı sebebini BASMALI).
    // Beklenti DEĞİŞMEDİ; yalnız kırmızı artık kendini anlatıyor.
    expect({ status: res.status, govde: res.body }).toMatchObject({ status: 200 });
    expect(res.body.data.success).toBe(false);
    expect(res.body.data.newLevel).toBe(11); // düşme YOK
    // KARAR 133 (c), Blok 466 S0: ıskada sabit İngilizce cümle gitmez; alan kalır (iOS `message: String` zorunlu decode),
    // boş gelir, istemci kendi dilini çizer (RN `refinement.failedDesc`). Kayıp cümlesi önizlemenin `failNote`unda.
    expect(res.body.data.message).toBe('');

    const finalGold = await getGoldQuantity(USER_1_ID);
    expect(finalGold).toBe(initialGold - res.body.data.costPaid.goldAmount);

    randomSpy.mockRestore();
  });
});
