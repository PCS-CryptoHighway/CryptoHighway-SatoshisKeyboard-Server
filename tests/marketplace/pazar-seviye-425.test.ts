/**
 * 🔴 PAZAR YALNIZ +0 — SÖZ HER GEÇİTTE (Blok 425a · DERSLER KARAR 130 a · c · d)
 *
 * ═══ KUSUR NEYDİ (ölçüm 424, izole DB, Server a1f56094) ══════════════════
 * Pazar seviyeyi tanımıyor: çift ve emir eşya koduna bağlı, rezervasyon ve
 * teslim hep +0. Oyuncunun seçtiği satır yalnız ilk köken kapısında okunuyordu.
 *   P1 · yalnız +3 varken ilan → `INSUFFICIENT_ITEMS` (yanıltıcı sebep)
 *   P2 · +3 ilan edilir, +0 rezerve edilip SATILIR (rütbe kanıtıyla); +3 elde kalır
 *   P3 · +3 EARNED ilanı, +0 PURCHASE yüzünden «satın alınmış» diye reddedilir
 *   R1 · ilandaki +0 Reforge'a girer → emir OPEN kalır → her alım
 *        `STOCK_INVARIANT_VIOLATED` ile düşer, arkadaki geçerli ilanlar da satılamaz
 *   Z1 · teslimde alıcının mevcut satırında iz yükselmez
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 *   (a) seçilen satır `level > 0` → erken, dürüst `LEVELED_ITEM_NOT_TRADABLE`
 *       (EN + TR). Rezervasyon seçilen satırı doğrular.
 *   (c) eşleştirme stok tutmayan KARŞI emri sistemle iptal eder, sıradakine geçer;
 *       alıcı düşmez. Olay `marketplace.fill.stale_order_cancelled` sayılır.
 *   (d) teslimde `kazanimIziniYukselt` (iz yalnız yukarı; 126 a).
 * (b) rezerv düşümü ayrı blok (425b). Oran, formül, bakiye değişmez; göç yok.
 * Mutasyon: `tools/nobet/pazar_seviye_425_mutasyon.py`.
 */
import { createHash } from 'crypto';
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { createStoreItem } from '../../src/features/store/item/store.item.service';
import { createMarketDeployment, marketSell } from '../../src/features/marketplace/deployment/market.deployment.service';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';
import { refineItem } from '../../src/features/refinement/refinement.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { setSecureContext } from '../../src/core/config/context';
import { SEVIYELI_ILAN_METNI, SEVIYELI_ILAN_METNI_TR } from '../../src/features/store/item/seviye.rules';
import { PAZAR_425_ONAYLI, PAZAR_425_ONAYSIZ } from './pazar-seviye-425.defter';

type Koken = 'EARNED' | 'PURCHASE';
const t0 = Date.now();
const U = (k: string) => `p425${k}${t0}`.slice(0, 20);
const A = U('a'), B = U('b'), C = U('c'), D = U('d');
const HERKES = [A, B, C, D];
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
    create: { itemCode: kod, name: kod, description: 'blok 425', imageUrl: '', status: 'ACTIVE', consumable },
    update: { status: 'ACTIVE' },
  });
}
async function satir(u: string, level: number, quantity: number, origin: Koken, acquisition: string) {
  const it = await item('REFINE_MASTER', false);
  return prisma.userItem.create({ data: { userId: u, itemId: it.id, level, quantity, origin, acquisition } as never });
}
const ctx = <T>(u: string, f: () => Promise<T>) =>
  setSecureContext({ userId: u, roles: ['USER'], permissions: [] }, f) as Promise<T>;
const kod = (p: Promise<unknown>) =>
  p.then(() => 'GEÇTİ', (e: { code?: string; message?: string }) => e.code ?? e.message ?? String(e));
const ilan = (u: string, userItemId: string, fiyat = '10', adet = 1) =>
  ctx(u, () => createStoreItem({ userItemId, sellerId: u, price: fiyat, quantity: adet }));
const emirSayisi = (u: string) => prisma.marketDeployment.count({ where: { userId: u } });
async function rm(u: string, level: number) {
  return prisma.userItem.findFirst({ where: { userId: u, level, item: { itemCode: 'REFINE_MASTER' } } });
}
/** Alıcı GOLD ile LIMIT BUY açar; worker'ın yaptığı gibi tek tx'te `matchOrder`. */
async function al(alici: string, pairId: string, fiyat: string, adet = 1) {
  const gold = await item('GOLD', true);
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId: alici, itemId: gold.id, level: 0 } },
    create: { userId: alici, itemId: gold.id, level: 0, quantity: 1000, origin: 'EARNED', acquisition: 'UNKNOWN' },
    update: { quantity: { increment: 1000 } },
  });
  const r = await createMarketDeployment({ userId: alici, techNetworkId: pairId, side: 'BUY', type: 'LIMIT', price: fiyat, quantity: adet });
  const id = r.data.id;
  const es = await kod(prisma.$transaction(async tx => {
    const order = await tx.marketDeployment.findUniqueOrThrow({ where: { id } });
    const pair = await tx.techNetwork.findUniqueOrThrow({ where: { id: pairId } });
    return matchOrder(tx as never, order, pair, 50);
  }));
  const emir = await prisma.marketDeployment.findUniqueOrThrow({ where: { id } });
  return { es, durum: emir.status };
}
async function sifirla() {
  await prisma.marketItemReservation.deleteMany({ where: { userId: { in: HERKES } } });
  await prisma.marketExchange.deleteMany({ where: { OR: [{ buyerId: { in: HERKES } }, { sellerId: { in: HERKES } }] } });
  await prisma.marketDeployment.deleteMany({ where: { userId: { in: HERKES } } });
  await prisma.userItem.deleteMany({ where: { userId: { in: HERKES } } });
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

describe('KARAR 130 (a) — pazar yalnız +0; seçilen satır satılır ya da hiçbir şey', () => {
  it('🔴 G0 GERİ TEPME: +0 ilanı normal açılır ve satılır', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 2, 'EARNED', 'EARNED_DROP');
    await ilan(A, s0.id);
    const emir = await prisma.marketDeployment.findFirstOrThrow({ where: { userId: A } });
    const r = await al(B, emir.techNetworkId, '10');
    expect(r.durum).toBe('FILLED');
    expect((await rm(A, 0))!.quantity).toBe(1);
    expect((await rm(B, 0))!.quantity).toBe(1);
  });

  it('🔴 P1 yalnız +3 varken: LEVELED_ITEM_NOT_TRADABLE (EN + TR), emir yok', async () => {
    await sifirla();
    const s3 = await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    const hata = await ilan(A, s3.id).then(() => null, (e: { code?: string; details?: { en?: string; tr?: string } }) => e);
    expect(hata?.code).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect(hata?.details?.en).toBe(SEVIYELI_ILAN_METNI);
    expect(hata?.details?.tr).toBe(SEVIYELI_ILAN_METNI_TR);
    // Onay 101 (2 DÜZELT → onaylı defter). Bayt değişirse sha kırmızı yanar, okuma yenilenir.
    const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
    expect([sha12(SEVIYELI_ILAN_METNI), sha12(SEVIYELI_ILAN_METNI_TR)]).toEqual(['236aa60059b0', 'fa2941175b5a']);
    expect(PAZAR_425_ONAYLI.map((d) => `${d.onay} · ${d.sha}`)).toEqual(['onay 101 · 236aa60059b0', 'onay 101 · fa2941175b5a']);
    expect(PAZAR_425_ONAYSIZ).toEqual([]);
    expect(await emirSayisi(A)).toBe(0);
  });

  it('🔴 P2 +3 seçilir, +0 da var: ilan açılmaz, +0 ve rütbe kanıtı yerinde kalır', async () => {
    await sifirla();
    const s3 = await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    await satir(A, 0, 1, 'EARNED', 'EARNED_RANK');
    expect(await kod(ilan(A, s3.id))).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect(await emirSayisi(A)).toBe(0);
    const s0 = await rm(A, 0);
    expect([s0!.quantity, s0!.acquisition]).toEqual([1, 'EARNED_RANK']);
  });

  it('🔴 P3 +3 EARNED seçilir, +0 PURCHASE var: sebep dürüst (seviye), «satın alınmış» değil', async () => {
    await sifirla();
    const s3 = await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    await satir(A, 0, 1, 'PURCHASE', 'GRANT_SUB');
    expect(await kod(ilan(A, s3.id))).toBe('LEVELED_ITEM_NOT_TRADABLE');
  });

  it('🔴 P3b +3 PURCHASE seçilir: sebep seviye, köken kapısından ÖNCE (KARAR 130 a sırası)', async () => {
    await sifirla();
    const s3 = await satir(A, 3, 1, 'PURCHASE', 'GRANT_SUB');
    expect(await kod(ilan(A, s3.id))).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect(await emirSayisi(A)).toBe(0);
  });

  it('🔴 P2b REZERVASYON SEÇİLEN SATIRI DOĞRULAR: başka satır kimliğiyle SELL açılmaz', async () => {
    await sifirla();
    const s3 = await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    const s0 = await satir(A, 0, 1, 'EARNED', 'EARNED_RANK');
    await ilan(A, s0.id); // çifti kurar
    const pair = (await prisma.marketDeployment.findFirstOrThrow({ where: { userId: A } })).techNetworkId;
    await prisma.marketItemReservation.deleteMany({ where: { userId: A } });
    await prisma.marketDeployment.deleteMany({ where: { userId: A } });
    const r = await kod(createMarketDeployment({
      userId: A, techNetworkId: pair, side: 'SELL', type: 'LIMIT', price: '10', quantity: 1, reservedItemId: s3.id,
    }));
    expect(r).not.toBe('GEÇTİ');
    expect(await emirSayisi(A)).toBe(0);
  });

  /** Çifti +0 ilanıyla kurar, sonra ilanı ve satırları siler: geriye boş çift kalır. */
  async function bosCift(): Promise<string> {
    const s0 = await satir(A, 0, 1, 'EARNED', 'EARNED_RANK');
    await ilan(A, s0.id);
    const pair = (await prisma.marketDeployment.findFirstOrThrow({ where: { userId: A } })).techNetworkId;
    await sifirla();
    return pair;
  }
  const hataOf = (p: Promise<unknown>) =>
    p.then(() => null, (e: { code?: string; details?: { en?: string; tr?: string; level?: number } }) => e);

  // D-1 (onay 101 §D): doğrudan ilan yolu `POST /marketplace/deployments` (iOS Terminal LIMIT SELL,
  // RN CreateOrder) ve `POST /marketplace/market/sell` (iOS + RN Terminal MARKET SELL) aynı
  // `createMarketDeployment` rezervasyonundan geçer. Yalnız +N varken sebep seviyedir, aynı söz.
  it('🔴 D1a LIMIT SELL, yalnız +3 var: LEVELED_ITEM_NOT_TRADABLE + aynı söz, emir yok', async () => {
    await sifirla();
    const pair = await bosCift();
    await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    const h = await hataOf(createMarketDeployment({ userId: A, techNetworkId: pair, side: 'SELL', type: 'LIMIT', price: '10', quantity: 1 }));
    expect(h?.code).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect([h?.details?.en, h?.details?.tr, h?.details?.level]).toEqual([SEVIYELI_ILAN_METNI, SEVIYELI_ILAN_METNI_TR, 3]);
    expect(await emirSayisi(A)).toBe(0);
    expect((await rm(A, 3))!.quantity).toBe(1);
  });

  it('🔴 D1b MARKET SELL (marketSell), yalnız +3 var: aynı kod ve söz', async () => {
    await sifirla();
    const pair = await bosCift();
    await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    const h = await hataOf(ctx(A, () => marketSell({ userId: A, techNetworkId: pair, quantity: 1 })));
    expect(h?.code).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect([h?.details?.en, h?.details?.tr]).toEqual([SEVIYELI_ILAN_METNI, SEVIYELI_ILAN_METNI_TR]);
    expect(await emirSayisi(A)).toBe(0);
  });

  it('🔴 D1c seçilen satır +3 (reservedItemId): sebep seviye', async () => {
    await sifirla();
    const pair = await bosCift();
    const s3 = await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    await satir(A, 0, 1, 'EARNED', 'EARNED_RANK');
    const h = await hataOf(createMarketDeployment({
      userId: A, techNetworkId: pair, side: 'SELL', type: 'LIMIT', price: '10', quantity: 1, reservedItemId: s3.id,
    }));
    expect(h?.code).toBe('LEVELED_ITEM_NOT_TRADABLE');
    expect(await emirSayisi(A)).toBe(0);
  });

  it('🔴 D1d GERİ TEPME: hiç satır yokken sebep yine INSUFFICIENT_ITEMS; +0 yetiyorsa SELL açılır', async () => {
    await sifirla();
    const pair = await bosCift();
    expect(await kod(createMarketDeployment({ userId: A, techNetworkId: pair, side: 'SELL', type: 'LIMIT', price: '10', quantity: 1 })))
      .toBe('INSUFFICIENT_ITEMS');
    await satir(A, 3, 1, 'EARNED', 'EARNED_DROP');
    await satir(A, 0, 1, 'EARNED', 'EARNED_RANK');
    expect(await kod(createMarketDeployment({ userId: A, techNetworkId: pair, side: 'SELL', type: 'LIMIT', price: '10', quantity: 1 })))
      .toBe('GEÇTİ');
    expect((await rm(A, 3))!.quantity).toBe(1);
  });

  it('🔴 P4 KÖKEN KAPISI (e) DEĞİŞMEDİ: +0 PURCHASE ilanı reddedilir', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1, 'PURCHASE', 'GRANT_SUB');
    expect(await kod(ilan(A, s0.id))).toBe('PURCHASED_ITEM_NOT_TRADABLE');
  });
});

describe('KARAR 130 (c) — stok tutmayan karşı emir pazarı kilitleyemez', () => {
  it('🔴 R1 SAVUNMA: ilandaki +0 Reforge\'la gider → emir sistemle iptal, alıcı düşmez, arkadaki geçerli ilan satılır', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1, 'EARNED', 'EARNED_DROP');
    await ilan(A, s0.id, '10');
    const zehirli = await prisma.marketDeployment.findFirstOrThrow({ where: { userId: A } });
    // (b) 425b'ye kadar Reforge rezervi görmüyor: satırı gerçek yoldan kaçır.
    const scroll = await item('REFINEMENT_COPY_SCROLL', true);
    await prisma.userItem.create({ data: { userId: A, itemId: scroll.id, level: 0, quantity: 1, origin: 'EARNED', acquisition: 'EARNED_DROP' } });
    fon += 1;
    await applyMutation({ userId: A, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 5_000_000_000, idempotencyKey: `p425-${A}-${fon}`, description: 'blok 425' } as never);
    const gold = await item('GOLD', true);
    await prisma.userItem.upsert({
      where: { user_item_unique_user_item: { userId: A, itemId: gold.id, level: 0 } },
      create: { userId: A, itemId: gold.id, level: 0, quantity: 10, origin: 'EARNED', acquisition: 'UNKNOWN' },
      update: { quantity: { increment: 10 } },
    });
    await refineItem(A, { userItemId: s0.id, useCopyScroll: true } as never);
    expect(await rm(A, 0)).toBeNull();

    const d0 = await satir(D, 0, 1, 'EARNED', 'EARNED_DROP');
    await ilan(D, d0.id, '20');

    const uyari = jest.spyOn(logger, 'warn');
    const r = await al(C, zehirli.techNetworkId, '20');
    expect(r.es).not.toMatch(/STOCK_INVARIANT/);
    expect(r.durum).toBe('FILLED'); // D'den aldı
    expect((await rm(C, 0))!.quantity).toBe(1);
    expect((await prisma.marketDeployment.findUniqueOrThrow({ where: { id: zehirli.id } })).status).toBe('CANCELLED');
    expect(uyari.mock.calls.some(c => (c[0] as unknown) === 'marketplace.fill.stale_order_cancelled')).toBe(true);
    uyari.mockRestore();
  });

  it('🔴 R2 tek zehirli ilan varken alıcı düşmez: emri açık bekler, zehirli ilan iptal', async () => {
    await sifirla();
    const s0 = await satir(A, 0, 1, 'EARNED', 'EARNED_DROP');
    await ilan(A, s0.id, '10');
    const zehirli = await prisma.marketDeployment.findFirstOrThrow({ where: { userId: A } });
    await prisma.userItem.update({ where: { id: s0.id }, data: { quantity: 0 } }); // stok gitti
    const r = await al(B, zehirli.techNetworkId, '10');
    expect(r.es).not.toMatch(/STOCK_INVARIANT/);
    expect(r.durum).toBe('OPEN');
    expect((await prisma.marketDeployment.findUniqueOrThrow({ where: { id: zehirli.id } })).status).toBe('CANCELLED');
  });
});

describe('KARAR 130 (d) — teslimde iz yalnız yukarı', () => {
  async function teslim(alici: string, onceki: { origin: Koken; acquisition: string } | null) {
    await sifirla();
    const s0 = await satir(A, 0, 1, 'EARNED', 'EARNED_RANK');
    await ilan(A, s0.id, '10');
    if (onceki) await satir(alici, 0, 1, onceki.origin, onceki.acquisition);
    const emir = await prisma.marketDeployment.findFirstOrThrow({ where: { userId: A } });
    expect((await al(alici, emir.techNetworkId, '10')).durum).toBe('FILLED');
    return (await rm(alici, 0))!;
  }

  it('🔴 Z1 izsiz (UNKNOWN) satıra teslim: iz PURCHASED_GOLD olur', async () => {
    const s = await teslim(C, { origin: 'EARNED', acquisition: 'UNKNOWN' });
    expect([s.quantity, s.origin, s.acquisition]).toEqual([2, 'EARNED', 'PURCHASED_GOLD']);
  });

  it('🔴 Z2 nakit satıra teslim: köken PURCHASE kalır, iz GRANT_SUB → PURCHASED_GOLD', async () => {
    const s = await teslim(B, { origin: 'PURCHASE', acquisition: 'GRANT_SUB' });
    expect([s.origin, s.acquisition]).toEqual(['PURCHASE', 'PURCHASED_GOLD']);
  });

  it('🔴 Z3 TERS KURAL: kazanılmış satıra teslim: iz AŞAĞI İNMEZ (EARNED_QUEST kalır)', async () => {
    const s = await teslim(C, { origin: 'EARNED', acquisition: 'EARNED_QUEST' });
    expect(s.acquisition).toBe('EARNED_QUEST');
  });

  it('🔴 Z4 satıcının kazanım izi alıcıya GEÇMEZ (yeni satır PURCHASED_GOLD)', async () => {
    const s = await teslim(D, null);
    expect([s.origin, s.acquisition]).toEqual(['EARNED', 'PURCHASED_GOLD']);
  });
});
