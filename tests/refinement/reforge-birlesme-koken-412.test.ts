/**
 * 🔴 REFORGE BİRLEŞMESİ — KÖKEN VE KAZANIM İZİ (Blok 412 · DERSLER KARAR 126 a)
 *
 * ═══ KUSUR NEYDİ ══════════════════════════════════════════════════════════
 * `refineItem` başarılı olunca yükseltilmiş kopya `nextLevel` satırına gider.
 * Satır YOKSA yeni satır kökeni ve izi taşıyarak doğuyordu (✓). Satır VARSA
 * (`destStack` dalı) yalnız `quantity +1` yazılıyordu: kaynağın `origin`i ve
 * `acquisition`ı hiç birleşmiyordu. Ölçüm 411 (izole DB, Server 25e3e010):
 *   R1 · abonelikle gelen (PURCHASE) +0, kazanılmış +1 yığınına refine edilince
 *        yığın EARNED kaldı ve 2 adet başka oyuncuya AKTARILDI (nakit → oyuncu).
 *   R2 · rütbeyle kazanılmış (EARNED_RANK) +0, satın alınmış (PURCHASED_GOLD)
 *        +1 yığınına katılınca kazanım kanıtı SİLİNDİ.
 *
 * ═══ KURAL (yeniden yazılmaz, `addUserItemByCode` ile AYNI iki çağrı) ═════
 *   · origin: karışımda EN KISITLAYICI yapışır (PURCHASE gelirse PURCHASE).
 *   · acquisition: `kazanimIziniYukselt` — iz YALNIZ YUKARI gider.
 * Ters kural (K3) da çivilenir: kazanılmış bir kopya PURCHASE yığına katılınca
 * yığın EARNED'e GEVŞEMEZ ve yığının güçlü izi AŞAĞI İNMEZ.
 *
 * Oran, formül ve bakiye değişmez; göç yok. Mutasyon:
 * `tools/nobet/reforge_birlesme_412_mutasyon.py`.
 */
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { refineItem } from '../../src/features/refinement/refinement.service';
import { transferUserItem } from '../../src/features/user/item/user.item.service';
import { createStoreItem } from '../../src/features/store/item/store.item.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';

type Koken = 'EARNED' | 'PURCHASE';

let A = '';
let B = '';
let fon = 0;

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.toLowerCase(), email: `${id.toLowerCase()}@cryptohighway.com`, name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] }, provider: 'password', platform: 'IOS',
      isVerified: true, status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
}

async function item(kod: string, consumable: boolean) {
  return prisma.item.upsert({
    where: { itemCode: kod },
    create: { itemCode: kod, name: kod, description: 'blok 412', imageUrl: '', status: 'ACTIVE', consumable },
    update: { status: 'ACTIVE' },
  });
}

/** Refine bedeli (P1X + Gold) — oyuncunun gerçek bakiyesi, gerçek geçitten. */
async function refineBakiyesi(u: string) {
  fon += 1;
  await applyMutation({
    userId: u, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 5_000_000_000,
    idempotencyKey: `b412-fon-${u}-${fon}`, description: 'blok 412',
  } as never);
  const gold = await item('GOLD', true);
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId: u, itemId: gold.id, level: 0 } },
    create: { userId: u, itemId: gold.id, level: 0, quantity: 10, origin: 'EARNED', acquisition: 'UNKNOWN' },
    update: { quantity: { increment: 10 } },
  });
}

/**
 * Kurulum: +0 kaynak ve mevcut +1 yığını (destStack dalı), Copy Scroll ile
 * Standard %100 refine. Dönen: birleşmeden sonraki +1 yığını.
 */
async function birlestir(
  kaynak: { origin: Koken; acquisition: string; sourceLabel?: string },
  hedef: { origin: Koken; acquisition: string; sourceLabel?: string },
) {
  await prisma.userItem.deleteMany({ where: { userId: A } });
  const rm = await item('REFINE_MASTER', false);
  const scroll = await item('REFINEMENT_COPY_SCROLL', true);
  const alt = await prisma.userItem.create({
    data: { userId: A, itemId: rm.id, level: 0, quantity: 1, ...kaynak } as never,
  });
  const ust = await prisma.userItem.create({
    data: { userId: A, itemId: rm.id, level: 1, quantity: 1, ...hedef } as never,
  });
  await prisma.userItem.create({
    data: { userId: A, itemId: scroll.id, level: 0, quantity: 1, origin: 'EARNED', acquisition: 'EARNED_DROP' },
  });
  await refineBakiyesi(A);
  const r = await refineItem(A, { userItemId: alt.id, useCopyScroll: true } as never);
  expect((r as { success?: boolean }).success).toBe(true);
  const sonra = await prisma.userItem.findUniqueOrThrow({ where: { id: ust.id } });
  expect(sonra.quantity).toBe(2); // gerçekten destStack dalı: aynı satır, +1
  return { rm, sonra };
}

const tx = <T>(f: (t: never) => Promise<T>) => prisma.$transaction(t => f(t as never));
const sonuc = (p: Promise<unknown>) =>
  p.then(() => 'GEÇTİ', (e: { code?: string; errorCode?: string }) => e.errorCode ?? e.code ?? String(e));

beforeAll(async () => {
  const t = Date.now();
  A = `b412a${t}`.slice(0, 20);
  B = `b412b${t}`.slice(0, 20);
  await kullanici(A);
  await kullanici(B);
});

afterAll(async () => {
  for (const u of [A, B]) await prisma.userItem.deleteMany({ where: { userId: u } });
  await prisma.$disconnect();
});

describe('Reforge birleşmesi (destStack) — köken en kısıtlayıcı, iz yalnız yukarı', () => {
  it('🔴 K0 KONTROL: abonelikle gelen +0 doğrudan aktarılamaz (kapı tutuyor)', async () => {
    await prisma.userItem.deleteMany({ where: { userId: A } });
    const rm = await item('REFINE_MASTER', false);
    const nakit = await prisma.userItem.create({
      data: { userId: A, itemId: rm.id, level: 0, quantity: 1, origin: 'PURCHASE', acquisition: 'GRANT_SUB' },
    });
    const aktar = await sonuc(tx(t => transferUserItem(t, { fromUserItemId: nakit.id, toUserId: B, itemId: rm.id, quantity: 1 })));
    expect(aktar).toBe('PURCHASED_ITEM_NOT_TRANSFERABLE');
  });

  it('🔴 R1 NAKİT SAKLANAMAZ: PURCHASE +0 kazanılmış +1 yığınına katılınca yığın PURCHASE olur ve aktarılamaz', async () => {
    const { rm, sonra } = await birlestir(
      { origin: 'PURCHASE', acquisition: 'GRANT_SUB' },
      { origin: 'EARNED', acquisition: 'EARNED_DROP' },
    );
    expect(sonra.origin).toBe('PURCHASE');
    // İz yukarı kuralı: GRANT_SUB, EARNED_DROP'tan zayıf → kanıt korunur.
    expect(sonra.acquisition).toBe('EARNED_DROP');

    const aktar = await sonuc(tx(t => transferUserItem(t, { fromUserItemId: sonra.id, toUserId: B, itemId: rm.id, quantity: 2 })));
    expect(aktar).toBe('PURCHASED_ITEM_NOT_TRANSFERABLE');
    expect(await prisma.userItem.count({ where: { userId: B, itemId: rm.id } })).toBe(0);
  });

  it('🔴 R1 İLAN: birleşik yığın pazar ilanı geçidinde de (createStoreItem) reddedilir', async () => {
    const { sonra } = await birlestir(
      { origin: 'PURCHASE', acquisition: 'GRANT_SUB' },
      { origin: 'EARNED', acquisition: 'EARNED_DROP' },
    );
    const ilan = await sonuc(createStoreItem({ userItemId: sonra.id, sellerId: A, price: '100', quantity: 1 }));
    // Blok 425a (KARAR 130 a): birleşik yığın +1'dir; seviye kapısı köken
    // kapısından ÖNCE ve dürüst sebeple durdurur. Köken (PURCHASE) R1'de çivili.
    expect(ilan).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect(await prisma.marketDeployment.count({ where: { userId: A } })).toBe(0);
  });

  it('🔴 R2 KANIT SİLİNMEZ: EARNED_RANK +0 PURCHASED_GOLD +1 yığınına katılınca iz EARNED_RANK olur', async () => {
    const { sonra } = await birlestir(
      { origin: 'EARNED', acquisition: 'EARNED_RANK', sourceLabel: 'Daily cutoff · 412' },
      { origin: 'EARNED', acquisition: 'PURCHASED_GOLD' },
    );
    expect(sonra.acquisition).toBe('EARNED_RANK');
    expect(sonra.sourceLabel).toBe('Daily cutoff · 412');
    expect(sonra.origin).toBe('EARNED');
  });

  it('🔴 K3 TERS KURAL: EARNED kopya PURCHASE yığına katılınca yığın GEVŞEMEZ, güçlü iz AŞAĞI İNMEZ', async () => {
    const { rm, sonra } = await birlestir(
      { origin: 'EARNED', acquisition: 'PURCHASED_GOLD' },
      { origin: 'PURCHASE', acquisition: 'EARNED_RANK', sourceLabel: 'Rank 7' },
    );
    expect(sonra.origin).toBe('PURCHASE');
    expect(sonra.acquisition).toBe('EARNED_RANK');
    expect(sonra.sourceLabel).toBe('Rank 7');
    const aktar = await sonuc(tx(t => transferUserItem(t, { fromUserItemId: sonra.id, toUserId: B, itemId: rm.id, quantity: 1 })));
    expect(aktar).toBe('PURCHASED_ITEM_NOT_TRANSFERABLE');
  });
});
