import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  assertLinkedAccount,
  getExcludedRewardUserIds,
} from '../../src/features/user/account-link.guard';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';

/**
 * MİSAFİR S2 — KAPI ÇEKİRDEĞİ (2026-08-08).
 *
 * Demir sıra: kapılar misafir yaratılışından ÖNCE canlıda. Bu testler
 * kapının iki yüzünü kilitler:
 *  - assertLinkedAccount: misafir 403 ACCOUNT_LINK_REQUIRED; bağlı hesap
 *    ve YOK hesap SUSAR (mevcut akışlar kendi hatasını verir).
 *  - getExcludedRewardUserIds: bot ∪ misafir; gerçek oyuncu kümede DEĞİL.
 * Tam misafir e2e'si (token'lı satın alma denemesi) S3'te gelir — mock'a
 * anonim kimlik eklenince.
 */

const GUEST_ID = 'guest_test_0000000000000001';
const LINKED_ID = 'linked_test_000000000000001';
const BOT_ID = 'bot_test_00000000000000000001';

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.createMany({
    data: [
      {
        id: GUEST_ID,
        username: 'wandering_blade_7',
        email: null,
        isGuest: true,
        identities: {},
        provider: 'anonymous',
        platform: 'IOS',
        status: 'ACTIVE',
      },
      {
        id: LINKED_ID,
        username: 'linked_player_1',
        email: 'linked_player_1@cryptohighway.com',
        isGuest: false,
        identities: {},
        provider: 'password',
        platform: 'IOS',
        status: 'ACTIVE',
      },
      {
        id: BOT_ID,
        username: 'bot_erikge',
        email: 'bot_erikge@cryptohighway.com',
        isBot: true,
        identities: {},
        provider: 'password',
        platform: 'IOS',
        status: 'ACTIVE',
      },
    ],
  });
}, 60000);

describe('assertLinkedAccount — ÇEKEN kapı', () => {
  it('misafir 403 ACCOUNT_LINK_REQUIRED alır', async () => {
    await expect(assertLinkedAccount(GUEST_ID)).rejects.toMatchObject({
      statusCode: 403,
      code: 'ACCOUNT_LINK_REQUIRED',
    });
  });

  it('bağlı hesap SUSAR (davranış değişikliği yok)', async () => {
    await expect(assertLinkedAccount(LINKED_ID)).resolves.toBeUndefined();
  });

  it('var olmayan kullanıcıda SUSAR — eksik-kullanıcı hatası bu kapının işi değil', async () => {
    await expect(assertLinkedAccount('no_such_user_id_000000000000')).resolves.toBeUndefined();
  });

  it('B2 sertleştirme: misafirlikten bağlanmış ama DOĞRULANMAMIŞ hesap misafir hükmündedir', async () => {
    // Link ucu kanıt istediği için bu durum yapısal olarak imkânsız — kapı
    // yine de gerçeği söyler (savunma katmanı). linkedAt=null eskiler MUAF.
    const HALF_ID = 'halflinked_test_00000000001';
    await prisma.user.create({
      data: {
        id: HALF_ID,
        username: 'half_linked_1',
        email: 'half_linked_1@cryptohighway.com',
        isGuest: false,
        linkedAt: new Date(),
        isVerified: false,
        identities: {},
        provider: 'password',
        platform: 'IOS',
        status: 'ACTIVE',
      },
    });
    await expect(assertLinkedAccount(HALF_ID)).rejects.toMatchObject({
      statusCode: 403,
      code: 'ACCOUNT_LINK_REQUIRED',
    });
  });
});

describe('B4 — marketplace emir kapısı', () => {
  it('misafir emir açamaz: 403 ACCOUNT_LINK_REQUIRED (pair aramasından ÖNCE)', async () => {
    await expect(
      createMarketDeployment({
        userId: GUEST_ID,
        techNetworkId: 'no_such_pair_but_gate_first',
        side: 'BUY',
        type: 'MARKET',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'ACCOUNT_LINK_REQUIRED' });
  });

  it('bağlı hesap kapıdan geçer — aynı komut pair 404 üne düşer (kapı sırası kanıtı)', async () => {
    await expect(
      createMarketDeployment({
        userId: LINKED_ID,
        techNetworkId: 'no_such_pair_but_gate_first',
        side: 'BUY',
        type: 'MARKET',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('getExcludedRewardUserIds — İTEN kapı kümesi', () => {
  it('küme = bot ∪ misafir; gerçek oyuncu kümede DEĞİL', async () => {
    const excluded = await getExcludedRewardUserIds();
    expect(excluded).not.toBeNull();
    expect(excluded!.has(GUEST_ID)).toBe(true);
    expect(excluded!.has(BOT_ID)).toBe(true);
    // Kırmızıysa: gerçek oyuncu dağıtımdan dışlanıyor — ödülü ÇALINIYOR demektir.
    expect(excluded!.has(LINKED_ID)).toBe(false);
  });
});
