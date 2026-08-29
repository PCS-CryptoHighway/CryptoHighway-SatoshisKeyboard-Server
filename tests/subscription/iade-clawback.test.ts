/**
 * K-3 · ABONELİK İADESİ GRANT'I GERİ ALIYOR MU? (KUŞAK 0.1, 2026-08-29)
 *
 * ═══ KAPATILAN KUSUR (rapor 08 §K-3 — "EN AĞIR ekonomi bulgusu") ═════════
 * Ultimate ($44.99) alan oyuncu ~225.000 Gold + master + parşömen alıyor,
 * Apple'dan iade ediyor, HEPSİNİ KORUYORDU. Kod tabanında
 * `SubscriptionGrantLog`'u tersine çeviren TEK SATIR yoktu.
 *
 * İki yapısal sebep vardı ve ikisi de ölçüldü:
 *  (1) Abonelik satın alması `Purchase` satırı YAZMIYOR (yalnız
 *      `UserSubscription`) — ve `PurchaseType` enum'ında abonelik değeri de
 *      yok. Yani consumable iade boğazı (`processRefund`) bu vakayı YAPISAL
 *      OLARAK göremezdi.
 *  (2) `processAppleRefund` eşleşen `Purchase` bulamayınca `null` dönüyordu
 *      ve yorumu *"onu yukarıdaki CANCELED yolu zaten işledi"* diyordu — o
 *      yol yalnız `status`u değiştiriyor, VERİLEN İÇERİĞE dokunmuyordu.
 *
 * ═══ ÇÖZÜM: TEK KAYNAK, TERS YÖN ════════════════════════════════════════
 * `SubscriptionGrantLog` içeriği değil `tierLevel`+`reason`+`monthIndex`
 * tutar; verilen şey `TIER_GRANTS`ten deterministik türer. Clawback AYNI
 * haritadan okur — grant ve geri-alma tek kaynaktan beslenir ve ayrışamazlar.
 * İçeriği ikinci bir tabloya kopyalamak, bir gün config'ten sapacak ve
 * hangisinin doğru olduğunu kimse bilemeyecekti.
 */
import prisma from '../../src/core/config/db';
import {
  clawbackTierRewards,
  grantTierRewards,
} from '../../src/features/subscription/grant/subscription-grant.service';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import { processAppleRefund } from '../../src/features/refund/refund.service';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

const EK = `claw${Date.now()}`;
let roleId = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  roleId = (await prisma.role.findFirstOrThrow({ where: { name: 'USER' } })).id;
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

let sayac = 0;
/** Ultimate (tier 4) abonesi kurar; `origTx` verilirse Apple köprüsü sürülebilir. */
async function ultimateAbone(origTx?: string) {
  sayac += 1;
  const ek = `${EK}${sayac}`;
  const user = await prisma.user.create({
    data: {
      id: ek,
      email: `${ek}@t.local`,
      username: ek,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  const sp = await prisma.storeProduct.create({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: {
      appleProductId: `test.sub.${ek}`,
      googleProductId: `test.g.sub.${ek}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 44.99,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      storeProductId: sp.id,
      name: `Ultimate ${ek}`,
      duration: 'MONTHLY',
      roleToAssignId: roleId,
      tierLevel: 4,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  const sub = await prisma.userSubscription.create({
    data: {
      userId: user.id,
      subscriptionPlanId: plan.id,
      storeProductId: sp.id,
      platform: 'APPLE',
      status: 'ACTIVE',
      ...(origTx ? { originalTransactionId: origTx } : {}),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  return { userId: user.id, subId: sub.id };
}

const grantEt = (userId: string, subId: string) =>
  prisma.$transaction(tx =>
    grantTierRewards(userId, 4, { reason: 'FIRST_PURCHASE', subscriptionId: subId, monthIndex: 0 }, tx),
  );

const clawback = (userId: string, subId: string) =>
  prisma.$transaction(tx => clawbackTierRewards(userId, subId, tx));

async function miktar(userId: string, itemCode: string, level = 0): Promise<number> {
  const item = await prisma.item.findUnique({ where: { itemCode }, select: { id: true } });
  if (!item) return 0;
  const row = await prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId, itemId: item.id, level } },
  });
  return row?.quantity ?? 0;
}

const T4 = TIER_GRANTS[4].firstGrant;

describe('K-3 · Ultimate iadesi — verilen HER ŞEY geri alınır', () => {
  it('🔴 VAKUM KORUMASI: grant GERÇEKTEN veriliyor (yoksa "geri alındı" boş küme olurdu)', async () => {
    const { userId, subId } = await ultimateAbone();
    const ozet = await grantEt(userId, subId);
    expect(ozet).not.toBeNull();
    expect(await miktar(userId, 'GOLD')).toBe(T4.gold);
    expect(T4.gold).toBeGreaterThanOrEqual(200_000); // raporun "~225.000" iddiası
    expect(await miktar(userId, 'REFINEMENT_BOOST_SCROLL')).toBe(T4.boostScrolls);
    expect(T4.masters.length).toBeGreaterThan(0);
  }, 60000);

  it('CLAWBACK: Gold + parşömen + master + teçhizat SIFIRA döner', async () => {
    const { userId, subId } = await ultimateAbone();
    await grantEt(userId, subId);

    const ozet = await clawback(userId, subId);

    expect({
      revokedGrants: ozet.revokedGrants,
      gold: ozet.gold,
      neden:
        'Ultimate alan oyuncu iade edip içeriği KORUYORDU — kataloğun en pahalı ' +
        'ürününde sınırsız tekrarlanabilir kaçak.',
    }).toMatchObject({ revokedGrants: 1, gold: T4.gold });

    expect(await miktar(userId, 'GOLD')).toBe(0);
    expect(await miktar(userId, 'REFINEMENT_BOOST_SCROLL')).toBe(0);
    expect(await miktar(userId, 'REFINEMENT_COPY_SCROLL')).toBe(0);
    // Master ve teçhizat SEVİYESİYLE geri alınır — yanlış seviyeden düşmek
    // oyuncuya başka bir item'ı borçlandırırdı.
    for (const line of [...T4.masters, ...T4.equipment].slice(0, 6)) {
      expect(await miktar(userId, line.itemCode, line.level)).toBe(0);
    }
  }, 60000);

  it('İDEMPOTENT: ikinci clawback HİÇBİR ŞEY düşürmez (Apple retry eder)', async () => {
    const { userId, subId } = await ultimateAbone();
    await grantEt(userId, subId);
    await clawback(userId, subId);

    const ikinci = await clawback(userId, subId);
    expect({
      revokedGrants: ikinci.revokedGrants,
      gold: ikinci.gold,
      neden:
        'Apple REFUND bildirimini 2xx olmayan yanıtta YENİDEN GÖNDERİR. ' +
        'İdempotency olmadan oyuncu İKİ KEZ borçlandırılırdı.',
    }).toMatchObject({ revokedGrants: 0, gold: 0 });
    expect(await miktar(userId, 'GOLD')).toBe(0); // negatife DÜŞMEDİ
  }, 60000);

  it('BAKİYE YETMEZSE borç bırakır — fırlatmaz (para iade edilmiş olabilir)', async () => {
    const { userId, subId } = await ultimateAbone();
    await grantEt(userId, subId);

    // Oyuncu Gold'un yarısını harcadı.
    const gold = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
    await prisma.userItem.update({
      where: { user_item_unique_user_item: { userId, itemId: gold.id, level: 0 } },
      data: { quantity: Math.floor(T4.gold / 2) },
    });

    await clawback(userId, subId);
    const kalan = await miktar(userId, 'GOLD');
    expect({
      kalan,
      neden:
        'Fırlatmak iadeyi TAMAMEN iptal ederdi: para geri verilmiş, ürün cepte. ' +
        'Depo politikası negatif bakiyedir (mevcut iade yolu da öyle yapar) ve ' +
        'iade-borcu makinesi onun üstüne kuruludur.',
    }).toMatchObject({ kalan: Math.floor(T4.gold / 2) - T4.gold });
    expect(kalan).toBeLessThan(0);
  }, 60000);

  it('GRANT LOG SİLİNMEZ, damgalanır — mali iz kalır', async () => {
    const { userId, subId } = await ultimateAbone();
    await grantEt(userId, subId);
    await clawback(userId, subId);

    const loglar = await prisma.subscriptionGrantLog.findMany({ where: { subscriptionId: subId } });
    expect(loglar).toHaveLength(1);
    expect(loglar[0].revokedAt).not.toBeNull();
  }, 60000);
});

describe('K-3 · APPLE KÖPRÜSÜ — `processAppleRefund` abonelik dalı', () => {
  it('🔴 Purchase YOKKEN bile grant geri alınır (yapısal kör nokta kapandı)', async () => {
    const origTx = `orig_${EK}_bridge`;
    const { userId, subId } = await ultimateAbone(origTx);
    await grantEt(userId, subId);
    expect(await miktar(userId, 'GOLD')).toBe(T4.gold);

    // Bu abonelik için HİÇBİR `Purchase` satırı yok — eski kod tam burada
    // `null` dönüp sessizce çıkıyordu.
    const purchaseSayisi = await prisma.purchase.count({ where: { userId } });
    expect(purchaseSayisi).toBe(0);

    await processAppleRefund(origTx, `${origTx}_tx`);

    expect({
      gold: await miktar(userId, 'GOLD'),
      neden:
        'processAppleRefund eşleşen Purchase bulamayınca "abonelik zaten CANCELED " +' +
        'oldu" diye çıkıyordu — ama CANCELED yolu içeriğe HİÇ dokunmuyordu.',
    }).toMatchObject({ gold: 0 });

    const log = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { subscriptionId: subId },
    });
    expect(log.revokedAt).not.toBeNull();
  }, 60000);

  it('İLGİSİZ bir originalTransactionId hiçbir şeye dokunmaz', async () => {
    const { userId, subId } = await ultimateAbone(`orig_${EK}_kendi`);
    await grantEt(userId, subId);

    await processAppleRefund(`orig_${EK}_BASKA_BIRI`, undefined);

    expect(await miktar(userId, 'GOLD')).toBe(T4.gold);
  }, 60000);
});
