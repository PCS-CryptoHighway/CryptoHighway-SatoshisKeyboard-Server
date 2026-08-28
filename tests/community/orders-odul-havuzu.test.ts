import prisma from '../../src/core/config/db';
import { settleConvergence, getOrderStandings } from '../../src/features/orders/orders.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * ORDER CONVERGENCE — ÖDÜL HAVUZUNDAN BOT VE MİSAFİR HARİÇ (2026-08-28).
 *
 * ═══ NEDEN VAR — ve nasıl bulundu ════════════════════════════════════════
 * Envanter listesi yürümek yerine ÖLÇÜLEN DESEN arandı: *"bir kural bir
 * yüzeyde çivili, ikizinde değil."* Kapı fonksiyonlarının çağrı dağılımı
 * taranınca `account-link.guard` çıktı — ve o dosyanın kendi başlığı riski
 * ADIYLA yazmıştı:
 *
 *   *"getExcludedRewardUserIds: İTEN yollar (leaderboard/etkinlik dağıtımı)
 *     — bot kümesi ∪ misafir kümesi. Üç dağıtım noktası da bunu kullanır;
 *     **biri unutulursa** misafir ödül alır ve GERÇEK oyuncunun rank'ini iter."*
 *
 * 🔴 UNUTULAN ORDERS'TI. Dört dağıtım noktası (leaderboard ·
 * mission-leaderboard · events · lfa-worker) kapıyı soruyordu; Orders
 * sonradan doğdu ve listeye yazılmadı.
 *
 * İki zarar, tek kusurdan:
 *   1. Bot/misafir ödül ALIR (`WINNING_MEMBER_GOLD`).
 *   2. Daha sinsisi: kazanan Order **KİŞİ BAŞINA** seçiliyor — yani bir
 *      misafir, hangi Order'ın kazandığını DEĞİŞTİREBİLİR ve gerçek
 *      oyuncuların payını başka bir Order'a taşıyabilir.
 *
 * ⚠ MARUZİYET BUGÜN SIFIR (prod, 2026-08-28: 5 katkıcının 5'i de gerçek).
 * Ama `GUEST_ENABLED` %100 CANLI — ilk misafir oynadığı an havuza girer.
 * Kusur GİZLİ, yok DEĞİL; ve hiçbir test kırılmıyordu.
 *
 * ═══ MUTASYON KANITI ═════════════════════════════════════════════════════
 *   MA `havuzKosulu` haric'i yok sayar        ⇒ "misafir ödül almaz" kırılır
 *   MB üye sorgusundan havuz koşulu çıkarılır ⇒ "kazanan≠ödenen" kırılır
 */

const WEEK = '2026-03-02';
const GOLD_PER_MEMBER = 250; // orders.service · WINNING_MEMBER_GOLD

const GERCEK = ['ohGercek1', 'ohGercek2'];
const MISAFIR = 'ohMisafir1';

async function gold(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'GOLD' } },
    select: { quantity: true },
  });
  return ui?.quantity ?? 0;
}

async function kullanicilar(ids: string[], isGuest = false) {
  await prisma.user.createMany({
    data: ids.map(id => ({
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS' as const,
      status: 'ACTIVE' as const,
      isGuest,
    })),
    skipDuplicates: true,
  });
}

async function katki(order: string, weekKey: string, userId: string, points: number) {
  await prisma.orderContribution.create({ data: { order, weekKey, userId, points } });
}

beforeEach(async () => {
  await resetDatabase();
  // ⚠ GOLD item'ı ZEMİNİN parçası: `applyMutation` Gold'u `UserItem` olarak
  // yazıyor, item satırı yoksa hiçbir ödül düşmez ve "misafir ödenmedi"
  // iddiası boş kümeden çıkardı. (Emsal: orders-settle.test.ts beforeAll.)
  await prisma.featureFlag.upsert({
    where: { key: 'ORDERS_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'ORDERS_ENABLED', description: 'test', enabled: true, rolloutPercent: 100 },
  });
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'oh-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'g',
      status: 'ACTIVE',
      consumable: true,
    },
  });
});

describe('Order Convergence — ödül havuzu', () => {
  it('🔴 VAKUM: kapı varken GERÇEK oyuncu GERÇEKTEN ödeniyor', async () => {
    // Bu yeşil değilse aşağıdaki "misafir ödenmedi" iddiası boş kümeden
    // çıkmış olur: kimse ödenmemiş olabilirdi.
    await kullanicilar(GERCEK);
    for (const u of GERCEK) await katki('BUSHIDO', WEEK, u, 10);

    const n = await settleConvergence(WEEK, new Date('2026-03-10T12:00:00Z'));

    expect(n).toBe(2);
    expect(await gold(GERCEK[0])).toBe(GOLD_PER_MEMBER);
  }, 60000);

  it('🔴 MA — MİSAFİR katkıcı ödül ALMAZ, gerçek oyuncular alır', async () => {
    await kullanicilar(GERCEK);
    await kullanicilar([MISAFIR], true);
    for (const u of GERCEK) await katki('BUSHIDO', WEEK, u, 10);
    await katki('BUSHIDO', WEEK, MISAFIR, 10);

    const n = await settleConvergence(WEEK, new Date('2026-03-10T12:00:00Z'));

    expect(n).toBe(2); // 3 katkıcı var, 2'si ödeniyor
    expect(await gold(GERCEK[0])).toBe(GOLD_PER_MEMBER);
    expect(await gold(GERCEK[1])).toBe(GOLD_PER_MEMBER);
    // ASIL İDDİA: misafir tek Gold almaz.
    expect(await gold(MISAFIR)).toBe(0);
    // Ve Crest onuru da doğmaz.
    const crest = await prisma.userOrderCrest.findFirst({ where: { userId: MISAFIR } });
    expect(crest).toBeNull();
  }, 60000);

  it('🔴 MB — MİSAFİR hangi Order\'ın KAZANDIĞINI değiştiremez', async () => {
    // Kazanan KİŞİ BAŞINA seçiliyor. Misafir sayılsaydı TEMPEST'in
    // per-capita'sı (100) BUSHIDO'nunkini (10) yener ve gerçek oyuncuların
    // payı başka bir Order'a giderdi.
    await kullanicilar(GERCEK);
    await kullanicilar([MISAFIR], true);
    for (const u of GERCEK) await katki('BUSHIDO', WEEK, u, 10);
    await katki('TEMPEST', WEEK, MISAFIR, 100);

    const n = await settleConvergence(WEEK, new Date('2026-03-10T12:00:00Z'));

    const sonuc = await prisma.orderConvergenceResult.findUnique({ where: { weekKey: WEEK } });
    expect(sonuc?.winningOrder).toBe('BUSHIDO');
    expect(n).toBe(2);
    expect(await gold(MISAFIR)).toBe(0);
  }, 60000);

  it('GÖSTERİM de aynı havuzdan okunur — kazanılmamış sıralama gösterilmez', async () => {
    // ⚠ AYRI KULLANICI KİMLİKLERİ: `resolveUserOrderState` süreç-içi bir
    // cache tutuyor ve `resetDatabase` onu TEMİZLEMEZ. Aynı id'yi testler
    // arasında paylaşmak, bir önceki testin `null` order'ını taşır ve süiti
    // KARARSIZ yapar ([[feedback_flaky_test_is_signal]]).
    const BEN = 'ohGosterimGercek';
    const KONUK = 'ohGosterimMisafir';
    await kullanicilar([BEN]);
    await kullanicilar([KONUK], true);
    // Order üyeliği doktrin item SAHİPLİĞİNDEN türüyor (orders.service).
    const doktrin = await prisma.item.upsert({
      where: { itemCode: 'BUSHIDO_BLADE' },
      update: {},
      create: {
        id: 'oh-bushido',
        itemCode: 'BUSHIDO_BLADE',
        name: 'Blade',
        imageUrl: '',
        description: 'd',
        status: 'ACTIVE',
      },
    });
    await prisma.userItem.create({ data: { userId: BEN, itemId: doktrin.id, quantity: 1 } });
    await katki('BUSHIDO', WEEK, BEN, 10);
    await katki('BUSHIDO', WEEK, KONUK, 999);

    const st = await getOrderStandings(BEN, new Date(`${WEEK}T12:00:00Z`));

    // 🔴 VAKUM: ilk yazımımda burada `if (!st.available) return;` vardı ve
    // test, düzeltme İNMEDEN ÖNCE de YEŞİLDİ — çünkü bayrak kapalıyken
    // sessizce erken çıkıyordu. Erken çıkan bir test, ölçtüğünü sandığı şeyi
    // hiç ölçmez ([[feedback_vakum_basari]]). Artık bayrak ZEMİNİN parçası
    // ve availability bir İDDİA.
    expect(st.available).toBe(true);
    const bushido = st.orders?.find(o => o.order === 'BUSHIDO');

    // Misafir sayılsaydı üye 2 olurdu ve gerçek oyuncunun rank'i 2'ye düşerdi.
    expect(bushido?.members).toBe(1);
    expect(st.me?.rank).toBe(1);
  }, 60000);
});
