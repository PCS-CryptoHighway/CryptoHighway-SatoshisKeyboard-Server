/**
 * SEFER · TÜKETİLEN EŞYA YOLA ÇIKMAZ — Blok 410 (DERSLER KARAR 125, 2026-10-23).
 *
 * Ölçüm 409 (`OLCUM-409-SEFER-CONSUMABLE-2026-10-23.md`): kapı yalnız `EARNED_` izine bakıyordu. GOLD bakiyesi
 * oyuncu başına TEK satır ve `kazanimIziniYukselt` izi yığına yayar → satın alınmış 500 GOLD + 1 Basic drop =
 * sefere çıkan «kazanılmış» satır; seferdeyken GOLD harcanabildi ve dönüşte tam getiri ödendi (bedel sıfır).
 * KARAR 125: Sefer kapısı `Item.consumable = true` satırı reddeder (`SEFER_TUKETILIR`). Oran · formül · bakiye
 * değişmez; göç yok.
 *
 *  T1 satın alınmış GOLD + 1 kazanılmış GOLD birimi (drop yolunun yazdığı iz) → RED, sefer satırı yok
 *  T2 gerçek Basic drop yolu (`resolveDrop('Basic')`): düşen her şey consumable → RED
 *  T3 Boost Scroll (`EARNED_DROP`) → RED
 *  T4 GERİ TEPME YOK: kazanılmış teçhizat (consumable değil) → KABUL
 *  T5 ret metni tek kaynak: hata mesajı = `SEFER_METINLERI.tuketilirRetEn`; EN/TR baytları (onay 96)
 */
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { resolveDrop } from '../../src/features/lfa/lfa.drop';
import { seferGonder } from '../../src/features/sefer/sefer.service';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';
import { kazanimIziniYukselt } from '../../src/features/user/item/kazanim.db';

const T = Date.now();
const kullanicilar: string[] = [];
let OYUN = '';
let TECHIZAT = '';

async function oyuncu(ek: string): Promise<string> {
  const id = `s410${ek}${T}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id, username: id.toLowerCase(), email: `${id.toLowerCase()}@cryptohighway.com`, name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] }, provider: 'password', platform: 'IOS',
      isVerified: true, status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
  // Seri günü 1 ⇒ bir slot, en kısa pencere 4 saat (`SEFER_PENCERELERI`).
  await prisma.userMissionProgress.upsert({ where: { userId: id }, create: { userId: id, currentStreak: 1 }, update: { currentStreak: 1 } });
  kullanicilar.push(id);
  return id;
}

/** Basic kalemleri: varsa DOKUNULMAZ (öteki süitler aynı DB'de), yoksa consumable doğar. */
async function basicKalem(kod: string) {
  return prisma.item.upsert({
    where: { itemCode: kod },
    create: { itemCode: kod, name: kod, description: 'sefer 410', imageUrl: '', status: 'ACTIVE', consumable: true },
    update: {},
  });
}

beforeAll(async () => {
  for (const k of ['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']) await basicKalem(k);
  const oyun = await prisma.game.create({
    data: { name: `g410${T}`, slug: `g410${T}`, description: 'sefer 410', status: 'ACTIVE', icon: '', gameCode: `G410${T}` },
  });
  OYUN = oyun.id;
  const item = await prisma.item.create({
    data: { name: `t410${T}`, itemCode: `SEFER410_${T}`, gameId: OYUN, description: 'sefer 410', imageUrl: '', status: 'ACTIVE' },
  });
  TECHIZAT = item.id;
});

afterAll(async () => {
  await prisma.sefer.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.userItem.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.memoryCore.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.item.deleteMany({ where: { id: TECHIZAT } });
  await prisma.game.deleteMany({ where: { id: OYUN } });
  await prisma.$disconnect();
});

describe('Blok 410 · Sefer kapısı tüketilen eşyayı reddeder (KARAR 125)', () => {
  it('T1 satın alınmış GOLD + 1 kazanılmış birim → SEFER_TUKETILIR, sefer satırı yok', async () => {
    const u = await oyuncu('g');
    const gold = await basicKalem('GOLD');
    // Bayrak BEKLENMEZ (Blok 410c · ölçüm 416 D-2): tohumlar ve öteki süitler GOLD'u `consumable: false` da yazar;
    // kapı para birimini bayraktan bağımsız reddeder (`seferNesneRedi` · `paraBirimiMi`).
    const satir = await prisma.userItem.create({
      data: { userId: u, itemId: gold.id, level: 0, quantity: 500, origin: 'PURCHASE', acquisition: 'PURCHASED_CASH' },
    });
    // Drop yolunun yazdığı iz (`lfa.drop.ts` resolveBasicDrop): aynı satır +1 ve iz YUKARI.
    await prisma.userItem.update({ where: { id: satir.id }, data: { quantity: { increment: 1 } } });
    await kazanimIziniYukselt(prisma, satir.id, 'EARNED_DROP', 'LFA düşüşü');
    const sonra = await prisma.userItem.findUniqueOrThrow({ where: { id: satir.id } });
    expect(sonra.acquisition).toBe('EARNED_DROP'); // iz yığına yayıldı — kapı bunu artık türden yakalar

    await expect(seferGonder(u, satir.id, 4)).rejects.toMatchObject({ code: 'SEFER_TUKETILIR' });
    expect(await prisma.sefer.count({ where: { userId: u } })).toBe(0);
  });

  it('T2 gerçek Basic drop yolu: düşen her kalem consumable → SEFER_TUKETILIR', async () => {
    const u = await oyuncu('d');
    const drop = await resolveDrop(u, 'Basic');
    expect(drop).not.toBeNull();
    const row = await prisma.userItem.findFirstOrThrow({ where: { userId: u, item: { itemCode: drop!.itemCode } } });
    expect(row.acquisition).toBe('EARNED_DROP');
    await expect(seferGonder(u, row.id, 4)).rejects.toMatchObject({ code: 'SEFER_TUKETILIR' });
  });

  it('T3 Boost Scroll (EARNED_DROP) → SEFER_TUKETILIR', async () => {
    const u = await oyuncu('s');
    const scroll = await basicKalem('REFINEMENT_BOOST_SCROLL');
    const row = await prisma.userItem.create({
      data: { userId: u, itemId: scroll.id, level: 0, quantity: 1, acquisition: 'EARNED_DROP' },
    });
    await expect(seferGonder(u, row.id, 4)).rejects.toMatchObject({ code: 'SEFER_TUKETILIR' });
  });

  it('T4 geri tepme yok: kazanılmış teçhizat yola çıkar', async () => {
    const u = await oyuncu('t');
    const row = await prisma.userItem.create({
      data: { userId: u, itemId: TECHIZAT, level: 0, quantity: 1, acquisition: 'EARNED_DROP' },
    });
    const s = await seferGonder(u, row.id, 4);
    expect(s.seferId).toBeTruthy();
    expect(s.kirilim.toplamP1x).toBeGreaterThan(0);
  });

  it('T5 ret metni tek kaynak: mesaj = tuketilirRetEn; EN/TR baytları (onay 96)', async () => {
    expect(SEFER_METINLERI.tuketilirRetEn).toBe('Consumables do not go out. The road takes only gear.');
    expect(SEFER_METINLERI.tuketilirRetTr).toBe('Tüketilen eşya sefere girmez. Yol yalnız teçhizat alır.');
    const u = await oyuncu('m');
    const gold = await basicKalem('GOLD');
    const row = await prisma.userItem.create({
      data: { userId: u, itemId: gold.id, level: 0, quantity: 1, acquisition: 'EARNED_DROP' },
    });
    await expect(seferGonder(u, row.id, 4)).rejects.toMatchObject({ message: SEFER_METINLERI.tuketilirRetEn });
  });
});
