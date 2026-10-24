/**
 * 🔴 PAZARDAKİ KOPYA PAZARDA KALIR — Blok 425b (DERSLER KARAR 130 b, 2026-10-24)
 *
 * ═══ KUSUR NEYDİ (ölçüm 424, izole DB, Server a1f56094) ══════════════════
 *   R1 · ilandaki +0 Reforge'a girer: satır silinir, rezervasyon Cascade ile
 *        gider, emir OPEN kalır → her alım `STOCK_INVARIANT_VIOLATED` (pazar kilidi)
 *   T1 · ilandaki +0 `transferUserItem` ile başka oyuncuya geçer → aynı kilit
 *   burnItem · consumeUserItemByCode: aynı sınıf, rezervasyonu okumuyorlardı.
 * 425a (c) kilidi eşleştirmede savunur (zehirli emir iptal); bu blok kapıyı kapatır.
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Adedi azaltan her geçit `quantity − aktif rezerv ≥ istenen` sorar; değilse
 * 409 `ITEM_RESERVED_ON_MARKET` (EN + TR). Rezerv düşürülmez, işlem reddedilir.
 * Aktif rezerv = `getUserItemById.availableQuantity`'nin hesabı (pazar + eski vitrin).
 * Geçitler: `refineItem` (hedef + feda; burnItem üstünden kaydırma, boost, GOLD da),
 * `transferUserItem` (hediye · takas · P2P), `burnItem`, `consumeUserItemByCode`,
 * SK `hediyeGonder` (ayrı düşüm yolu; 410b'nin geçit listesiyle aynı).
 * Oran, formül, bakiye değişmez; göç yok. Mutasyon: `tools/nobet/pazar_rezerv_425b_mutasyon.py`.
 */
import { createHash } from 'crypto';
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { createStoreItem } from '../../src/features/store/item/store.item.service';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';
import { cancelMarketDeploymentTx } from '../../src/features/marketplace/deployment/market.deployment.iptal';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';
import { refineItem, __test_burnItem } from '../../src/features/refinement/refinement.service';
import {
  consumeUserItemByCode,
  getUserItemById,
  reserveUserItemReservation,
  transferUserItem,
} from '../../src/features/user/item/user.item.service';
import { hediyeGonder } from '../../src/features/sk-buyume/hediye.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { setSecureContext } from '../../src/core/config/context';
import {
  PAZAR_REZERV_KODU,
  PAZAR_REZERV_METNI,
  PAZAR_REZERV_METNI_TR,
} from '../../src/features/user/item/rezerv.kapisi';
import { PAZAR_425B_ONAYLI, PAZAR_425B_ONAYSIZ } from './pazar-rezerv-425b.defter';

type Koken = 'EARNED' | 'PURCHASE';
const t0 = Date.now();
const U = (k: string) => `r425${k}${t0}`.slice(0, 20);
const A = U('a'), B = U('b'), C = U('c');
const HERKES = [A, B, C];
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
    create: { itemCode: kod, name: kod, description: 'blok 425b', imageUrl: '', status: 'ACTIVE', consumable },
    update: { status: 'ACTIVE' },
  });
}
async function satir(u: string, level: number, quantity: number, origin: Koken = 'EARNED', acquisition = 'EARNED_DROP') {
  const it = await item('REFINE_MASTER', false);
  return prisma.userItem.create({ data: { userId: u, itemId: it.id, level, quantity, origin, acquisition } as never });
}
const ctx = <T>(u: string, f: () => Promise<T>) =>
  setSecureContext({ userId: u, roles: ['USER'], permissions: [] }, f) as Promise<T>;
const kod = (p: Promise<unknown>) =>
  p.then(() => 'GEÇTİ', (e: { code?: string; message?: string }) => e.code ?? e.message ?? String(e));
const hataOf = (p: Promise<unknown>) =>
  p.then(() => null, (e: { code?: string; statusCode?: number; details?: Record<string, unknown> }) => e);
const ilan = (u: string, userItemId: string, fiyat = '10', adet = 1) =>
  ctx(u, () => createStoreItem({ userItemId, sellerId: u, price: fiyat, quantity: adet }));
const adet = async (id: string) => (await prisma.userItem.findUnique({ where: { id } }))?.quantity ?? null;
const emir = (u: string) => prisma.marketDeployment.findFirstOrThrow({ where: { userId: u } });
const aktar = (from: string, to: string, quantity = 1) =>
  prisma.$transaction(async tx => {
    const s = await tx.userItem.findUniqueOrThrow({ where: { id: from } });
    return transferUserItem(tx as never, { fromUserItemId: from, toUserId: to, itemId: s.itemId, quantity });
  });

/** Copy Scroll ile Standard %100 Reforge için malzeme ve bakiye (412 / 425a emsali). */
async function reforgeHazirla(u: string) {
  const scroll = await item('REFINEMENT_COPY_SCROLL', true);
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId: u, itemId: scroll.id, level: 0 } },
    create: { userId: u, itemId: scroll.id, level: 0, quantity: 1, origin: 'EARNED', acquisition: 'EARNED_DROP' },
    update: { quantity: { increment: 1 } },
  });
  fon += 1;
  await applyMutation({ userId: u, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 5_000_000_000, idempotencyKey: `r425b-${u}-${fon}`, description: 'blok 425b' } as never);
  const gold = await item('GOLD', true);
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId: u, itemId: gold.id, level: 0 } },
    create: { userId: u, itemId: gold.id, level: 0, quantity: 10, origin: 'EARNED', acquisition: 'UNKNOWN' },
    update: { quantity: { increment: 10 } },
  });
  return scroll;
}
/** Alıcı GOLD ile LIMIT BUY açar; worker'ın yaptığı gibi tek tx'te `matchOrder`. */
async function al(alici: string, pairId: string, fiyat: string, n = 1) {
  const gold = await item('GOLD', true);
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId: alici, itemId: gold.id, level: 0 } },
    create: { userId: alici, itemId: gold.id, level: 0, quantity: 1000, origin: 'EARNED', acquisition: 'UNKNOWN' },
    update: { quantity: { increment: 1000 } },
  });
  const r = await createMarketDeployment({ userId: alici, techNetworkId: pairId, side: 'BUY', type: 'LIMIT', price: fiyat, quantity: n });
  const id = r.data.id;
  const es = await kod(prisma.$transaction(async tx => {
    const order = await tx.marketDeployment.findUniqueOrThrow({ where: { id } });
    const pair = await tx.techNetwork.findUniqueOrThrow({ where: { id: pairId } });
    return matchOrder(tx as never, order, pair, 50);
  }));
  return { es, durum: (await prisma.marketDeployment.findUniqueOrThrow({ where: { id } })).status };
}
async function sifirla() {
  await prisma.marketItemReservation.deleteMany({ where: { userId: { in: HERKES } } });
  await prisma.userItemReservation.deleteMany({ where: { userId: { in: HERKES } } });
  await prisma.storeItem.deleteMany({ where: { sellerId: { in: HERKES } } });
  await prisma.marketExchange.deleteMany({ where: { OR: [{ buyerId: { in: HERKES } }, { sellerId: { in: HERKES } }] } });
  await prisma.marketDeployment.deleteMany({ where: { userId: { in: HERKES } } });
  await prisma.skGift.deleteMany({ where: { fromId: { in: HERKES } } });
  await prisma.userItem.deleteMany({ where: { userId: { in: HERKES } } });
}
/** Ret sonrası: satır, emir ve rezervasyon yerinde. */
async function yerinde(rowId: string, beklenenAdet: number) {
  expect(await adet(rowId)).toBe(beklenenAdet);
  const e = await emir(A);
  expect(e.status).toBe('OPEN');
  const r = await prisma.marketItemReservation.findFirstOrThrow({ where: { marketOrderId: e.id } });
  expect([r.status, r.userItemId]).toEqual(['ACTIVE', rowId]);
}

beforeAll(async () => {
  for (const u of HERKES) await kullanici(u);
  await item('GOLD', true);
  await item('REFINE_MASTER', false);
});
afterAll(async () => {
  await sifirla();
  await prisma.$disconnect();
});

describe('KARAR 130 (b) — ilandaki kopya adedi azaltan geçitten çıkamaz', () => {
  it('🔴 B1 Reforge HEDEF: ilandaki +0 ×1 → ITEM_RESERVED_ON_MARKET, satır / emir / rezerv yerinde, kaydırma harcanmadı', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id);
    const scroll = await reforgeHazirla(A);
    const h = await hataOf(refineItem(A, { userItemId: s0.id, useCopyScroll: true } as never));
    expect(h?.code).toBe(PAZAR_REZERV_KODU);
    expect(h?.statusCode).toBe(409);
    await yerinde(s0.id, 1);
    expect(await prisma.userItem.count({ where: { userId: A, level: 1 } })).toBe(0);
    const sc = await prisma.userItem.findFirstOrThrow({ where: { userId: A, itemId: scroll.id } });
    expect(sc.quantity).toBe(1);
  });

  it('🔴 B1b Reforge HEDEF zarın ve malzemenin ÖNÜNDE: kaydırma yokken de sebep rezerv', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id);
    // Hedef yalnız başarıda yakılır; kapı yalnız orada olsaydı sonuç zara ve malzemeye bağlı kalırdı.
    expect(await kod(refineItem(A, { userItemId: s0.id, useCopyScroll: true } as never))).toBe(PAZAR_REZERV_KODU);
    await yerinde(s0.id, 1);
  });

  it('🔴 B2 Reforge FEDA: ilandaki +0 başka +0\'ın fedası olamaz', async () => {
    await sifirla();
    // Aynı (user, item, level) tek satırdır: feda = aynı yığın; yığında 2 kopya, biri ilanda.
    const feda = await satir(A, 0, 2);
    await ilan(A, feda.id);
    await reforgeHazirla(A);
    // Hedef 1 + feda 1 = 2 düşüm ister; serbest yalnız 1.
    const h = await hataOf(refineItem(A, { userItemId: feda.id, sacrificeUserItemId: feda.id } as never));
    expect(h?.code).toBe(PAZAR_REZERV_KODU);
    await yerinde(feda.id, 2);
  });

  it('🔴 B3 transfer (hediye · takas · P2P): ilandaki kopya geçmez, adet yerinde', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id);
    expect(await kod(aktar(s0.id, C))).toBe(PAZAR_REZERV_KODU);
    await yerinde(s0.id, 1);
    expect(await prisma.userItem.count({ where: { userId: C } })).toBe(0);
  });

  it('🔴 B4 kısmi yığın: 2 kopyanın 1\'i ilanda → 1 geçer, ikincisi reddedilir', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 2);
    await ilan(A, s0.id);
    expect(await kod(aktar(s0.id, C, 2))).toBe(PAZAR_REZERV_KODU);
    expect(await kod(aktar(s0.id, C, 1))).toBe('GEÇTİ');
    expect(await kod(aktar(s0.id, C, 1))).toBe(PAZAR_REZERV_KODU);
    await yerinde(s0.id, 1);
  });

  it('🔴 B5 yakma (burnItem): ilandaki kopya yakılmaz, satır silinmez', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id);
    expect(await kod(prisma.$transaction(tx => __test_burnItem(tx, s0.id, 1, A)))).toBe(PAZAR_REZERV_KODU);
    await yerinde(s0.id, 1);
  });

  it('🔴 B6 tüketim (consumeUserItemByCode): ilandaki kopya harcanmaz', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id);
    expect(await kod(prisma.$transaction(tx => consumeUserItemByCode(tx as never, A, 'REFINE_MASTER', 1)))).toBe(PAZAR_REZERV_KODU);
    await yerinde(s0.id, 1);
  });

  it('🔴 B7 SK hediye (hediyeGonder, ayrı düşüm yolu): ilandaki kopya hediye edilmez', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id);
    await prisma.friend.createMany({ data: [{ ownerId: A, friendId: C }, { ownerId: C, friendId: A }], skipDuplicates: true });
    expect(await kod(hediyeGonder(A, { toUserId: C, itemCode: 'REFINE_MASTER', qty: 1 }))).toBe(PAZAR_REZERV_KODU);
    await yerinde(s0.id, 1);
  });

  it('🔴 B8 eski vitrin rezervi de sayılır (availableQuantity ile aynı hesap)', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    const st = await prisma.storeItem.create({
      data: { userItemId: s0.id, sellerId: A, currency: 'GOLD', price: 5, quantity: 1, itemId: s0.itemId, name: 'rm', description: 'blok 425b', imageUrl: '' },
    });
    await prisma.$transaction(tx => reserveUserItemReservation(tx as never, { userItemId: s0.id, storeItemId: st.id, quantity: 1 }));
    expect((await getUserItemById(prisma as never, s0.id)).availableQuantity).toBe(0);
    expect(await kod(prisma.$transaction(tx => consumeUserItemByCode(tx as never, A, 'REFINE_MASTER', 1)))).toBe(PAZAR_REZERV_KODU);
    expect(await kod(aktar(s0.id, C))).toBe(PAZAR_REZERV_KODU);
    expect(await adet(s0.id)).toBe(1);
  });

  it('🔴 B9 SÖZ: details EN + TR, sayılar; bayt onay 110 ile onaylı defterde, onaysız 0', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 3);
    await ilan(A, s0.id, '10', 2);
    const h = await hataOf(aktar(s0.id, C, 2));
    expect(h?.code).toBe(PAZAR_REZERV_KODU);
    expect(h?.details).toMatchObject({
      en: PAZAR_REZERV_METNI, tr: PAZAR_REZERV_METNI_TR, userItemId: s0.id, quantity: 3, reserved: 2, requested: 2,
    });
    // Onay 110 (2 ONAY). Bayt değişirse sha kırmızı yanar, okuma yenilenir.
    const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
    expect([sha12(PAZAR_REZERV_METNI), sha12(PAZAR_REZERV_METNI_TR)]).toEqual(['e0f5b53fde59', '9af983b85774']);
    expect(PAZAR_425B_ONAYLI.map(d => `${d.onay} · ${d.sha}`)).toEqual(['onay 110 · e0f5b53fde59', 'onay 110 · 9af983b85774']);
    expect(PAZAR_425B_ONAYSIZ).toEqual([]);
  });
});

describe('KARAR 130 (b) — pazar kilidi kapalı, geri tepme yok', () => {
  it('🔴 K1 R1 YENİDEN: ret sonrası alıcı alır, STOCK_INVARIANT ve iptal olayı yok', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1);
    await ilan(A, s0.id, '10');
    await reforgeHazirla(A);
    expect(await kod(refineItem(A, { userItemId: s0.id, useCopyScroll: true } as never))).toBe(PAZAR_REZERV_KODU);
    expect(await kod(aktar(s0.id, C))).toBe(PAZAR_REZERV_KODU);
    const uyari = jest.spyOn(logger, 'warn');
    const r = await al(B, (await emir(A)).techNetworkId, '10');
    const olaylar = uyari.mock.calls.map(c => c[0] as unknown);
    uyari.mockRestore();
    expect(r.es).not.toMatch(/STOCK_INVARIANT/);
    expect(r.durum).toBe('FILLED');
    expect(olaylar).not.toContain('marketplace.fill.stale_order_cancelled');
    expect(await prisma.userItem.findFirst({ where: { userId: B, item: { itemCode: 'REFINE_MASTER' } } })).toMatchObject({ quantity: 1 });
  });

  it('🔴 K2 GERİ TEPME: ilan iptal edilince aynı satır Reforge\'a girer ve aktarılır', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 2);
    await ilan(A, s0.id);
    const e = await emir(A);
    const tam = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: e.id }, include: { techNetwork: true } });
    expect(await prisma.$transaction(tx => cancelMarketDeploymentTx(tx, tam, new Date()))).toBe(true);
    await reforgeHazirla(A);
    expect(await kod(refineItem(A, { userItemId: s0.id, useCopyScroll: true } as never))).toBe('GEÇTİ');
    expect(await kod(aktar(s0.id, C))).toBe('GEÇTİ');
    expect(await adet(s0.id)).toBe(0); // 2 → Reforge 1 → aktar 1
  });

  it('🔴 K3 GERİ TEPME: ilansız satır serbest; ilanın kendi teslimi (eşleştirme) düşmez', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 2);
    expect(await kod(aktar(s0.id, C))).toBe('GEÇTİ');
    await ilan(A, s0.id);
    const r = await al(B, (await emir(A)).techNetworkId, '10');
    expect(r.durum).toBe('FILLED');
    expect(await adet(s0.id)).toBe(0);
  });
});
