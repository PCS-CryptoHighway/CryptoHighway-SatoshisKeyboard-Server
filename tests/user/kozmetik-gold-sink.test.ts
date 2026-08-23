/**
 * [52] — İKİ GOLD SINK: VİTRİN SLOTU + İSİM RENGİ (Reader kararı 2026-08-23)
 *
 * ═══ NEDEN BU TESTLER ═════════════════════════════════════════════════════
 * Bu bir PARA yoludur ve bu depoda kayıtlı en pahalı satış kusuru sınıfı
 * *"ödedin ama hiçbir şey gelmedi"*tir. Üç ayrı yerde kırılabilir:
 *
 *   ① Gold düşer, slot ARTMAZ            → oyuncu öder, hiçbir şey almaz
 *   ② Slot artar, Gold DÜŞMEZ            → para yoktan var edilir
 *   ③ Slot artar ama TAVAN bağlanmamıştır → oyuncu öder, vitrin hâlâ 3
 *
 * ③ özellikle sinsi: `showcase.service` tavanı BİR ZAMANLAR `3` diye
 * hardcode ediyordu. Satın alma yazılıp o satır güncellenmeseydi, ödeme
 * başarılı görünür ve hiçbir hata çıkmazdı — yalnız oyuncunun vitrini
 * değişmezdi.
 *
 * Bu yüzden ① ② ③ AYRI AYRI çivilenir; "satın alma çalışıyor" tek testi
 * üçünü birden kaçırabilir.
 */
import prisma from '../../src/core/config/db';
import {
  purchaseShowcaseSlot,
  purchaseNameColor,
  SHOWCASE_SLOT_PRICE_GOLD,
  NAME_COLOR_PRICE_GOLD,
  SHOWCASE_MAX_BONUS,
  SHOWCASE_BASE_SLOTS,
  showcaseSlotsFor,
} from '../../src/features/user/cosmetic-purchase.service';
import { updateShowcase } from '../../src/features/showcase/showcase.service';
import { resetDatabase } from '../utils/resetDatabase';

const EK = 'kzm';
const ZENGIN = `${EK}-zengin`;
const FAKIR = `${EK}-fakir`;
const RENKCI = `${EK}-renkci`;

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id,
      email: `${id}@t.local`,
      name: id,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
      isVerified: true,
    } as never,
  });
}

async function goldVer(userId: string, adet: number) {
  const item = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId, itemId: item.id, level: 0 } },
    update: { quantity: adet },
    create: { userId, itemId: item.id, level: 0, quantity: adet },
  });
}

const goldOf = async (userId: string) => {
  const r = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'GOLD' } },
    select: { quantity: true },
  });
  return r?.quantity ?? 0;
};

const bonusOf = async (userId: string) =>
  (await prisma.user.findUnique({ where: { id: userId }, select: { showcaseSlotBonus: true } }))
    ?.showcaseSlotBonus ?? -1;

beforeAll(async () => {
  await resetDatabase();
  await kullanici(ZENGIN);
  await kullanici(FAKIR);
  await kullanici(RENKCI);
  await goldVer(ZENGIN, 10_000);
  await goldVer(FAKIR, 100); // 1.000'lik slota YETMEZ
  await goldVer(RENKCI, 5_000);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('[52] vitrin slotu — Gold sink', () => {
  it('🔴 VAKUM: kurulum gerçekten kuruldu (Gold var, bonus 0)', async () => {
    // Kurulum sessizce düşerse "yetersiz Gold reddedildi" testi de yeşil
    // yanar ve hiçbir şey ölçülmemiş olur ([[feedback-vakum-basari]]).
    expect(await goldOf(ZENGIN)).toBe(10_000);
    expect(await bonusOf(ZENGIN)).toBe(0);
    expect(showcaseSlotsFor(0)).toBe(SHOWCASE_BASE_SLOTS);
  });

  it('① satın alma: Gold DÜŞER **ve** slot ARTAR (ikisi bir arada)', async () => {
    const once = await goldOf(ZENGIN);
    const r = await purchaseShowcaseSlot(ZENGIN);
    expect(r.spentGold).toBe(SHOWCASE_SLOT_PRICE_GOLD);
    expect(await goldOf(ZENGIN)).toBe(once - SHOWCASE_SLOT_PRICE_GOLD);
    expect(await bonusOf(ZENGIN)).toBe(1);
    expect(r.showcaseSlots).toBe(SHOWCASE_BASE_SLOTS + 1);
  });

  it('② audit satırı yazılır — bedelin İZİ (replay koruması)', async () => {
    const n = await prisma.economyMutation.count({
      where: { userId: ZENGIN, kind: 'SHOWCASE_SLOT_PURCHASE' },
    });
    expect(n).toBe(1);
  });

  it('🔴 YETERSİZ GOLD: reddedilir **ve** bonus ARTMAZ (atomik)', async () => {
    const bonusOnce = await bonusOf(FAKIR);
    const goldOnce = await goldOf(FAKIR);
    await expect(purchaseShowcaseSlot(FAKIR)).rejects.toThrow();
    // Asıl iddia: yarım kalan bir ödeme YOK.
    expect(await bonusOf(FAKIR)).toBe(bonusOnce);
    expect(await goldOf(FAKIR)).toBe(goldOnce);
  });

  it('🔴 ③ TAVAN BAĞLI: satın alınan slot `updateShowcase`de İŞE YARAR', async () => {
    // Bu testin sebebi: tavan bir zamanlar `3` diye HARDCODE'du. Satın alma
    // yazılıp o satır güncellenmeseydi ödeme "başarılı" görünür, vitrin
    // 3'te kalırdı — sessiz kayıp.
    // ⚠ DÖRT AYRI item ŞART: `updateShowcase` sahipliği `count(id IN …)` ile
    // sayar; aynı id dört kez verilirse count=1 ≠ length=4 olur ve istek
    // TAVANDAN DEĞİL SAHİPLİKTEN reddedilir. İlk yazımda tam bu oldu — test
    // ölçmek istediği şeyden başka bir şeye kırmızı yandı.
    const dortItem: string[] = [];
    for (let i = 0; i < 4; i++) {
      const it = await prisma.item.upsert({
        where: { itemCode: `KZM_SLOT_${i}` },
        update: {},
        create: {
          itemCode: `KZM_SLOT_${i}`,
          name: `Slot test ${i}`,
          imageUrl: '',
          description: 'test',
          status: 'ACTIVE',
          consumable: false,
        },
      });
      const ui = await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId: ZENGIN, itemId: it.id, level: 0 } },
        update: { quantity: 1 },
        create: { userId: ZENGIN, itemId: it.id, level: 0, quantity: 1 },
      });
      dortItem.push(ui.id);
    }
    // 4 slotluk istek: taban 3 iken REDDEDİLİRDİ; bonus 1 ile geçmeli.
    await expect(updateShowcase(ZENGIN, dortItem)).resolves.toBeDefined();
  });

  it('🔴 TAVAN: en fazla bonusa ulaşınca 409 — sonsuz slot YOK', async () => {
    // Kalan bonusları al (1 → MAX).
    for (let i = await bonusOf(ZENGIN); i < SHOWCASE_MAX_BONUS; i++) {
      await purchaseShowcaseSlot(ZENGIN);
    }
    expect(await bonusOf(ZENGIN)).toBe(SHOWCASE_MAX_BONUS);
    await expect(purchaseShowcaseSlot(ZENGIN)).rejects.toMatchObject({ statusCode: 409 });
    // Ve reddedilen istek Gold YAKMAZ.
    const g = await goldOf(ZENGIN);
    await expect(purchaseShowcaseSlot(ZENGIN)).rejects.toThrow();
    expect(await goldOf(ZENGIN)).toBe(g);
  });
});

describe('[52] isim rengi — Gold sink', () => {
  it('palet DIŞI renk reddedilir (serbest hex YOK)', async () => {
    await expect(purchaseNameColor(RENKCI, '#000000')).rejects.toMatchObject({ statusCode: 400 });
    await expect(purchaseNameColor(RENKCI, 'kirmizi')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('satın alma: Gold düşer ve renk yazılır', async () => {
    const once = await goldOf(RENKCI);
    const r = await purchaseNameColor(RENKCI, 'amber');
    expect(r.nameColor).toBe('amber');
    expect(await goldOf(RENKCI)).toBe(once - NAME_COLOR_PRICE_GOLD);
  });

  it('🔴 AYNI RENK ikinci kez alınamaz — hiçbir şey almadan ödeme YOK', async () => {
    const g = await goldOf(RENKCI);
    await expect(purchaseNameColor(RENKCI, 'amber')).rejects.toMatchObject({ statusCode: 409 });
    expect(await goldOf(RENKCI)).toBe(g);
  });

  it('🔴 A→B→A: ÜÇÜNCÜ ödeme replay sayılmaz (idempotency SAYACA çapalı)', async () => {
    // Anahtar yalnız `userId:color` olsaydı, A'ya dönüş "aynı anahtar" olur
    // ve fasad hiçbir kayıt yazmadan eskisini döndürürdü — Gold düşmüş
    // olmasına rağmen defterde iz kalmazdı ([[feedback-idempotency-kapsami]]).
    await purchaseNameColor(RENKCI, 'jade'); // A→B
    const g = await goldOf(RENKCI);
    await purchaseNameColor(RENKCI, 'amber'); // B→A (üçüncü değişim)
    expect(await goldOf(RENKCI)).toBe(g - NAME_COLOR_PRICE_GOLD);
    const n = await prisma.economyMutation.count({
      where: { userId: RENKCI, kind: 'NAME_COLOR_PURCHASE' },
    });
    expect(n).toBe(3); // amber · jade · amber — üçü de defterde
  });
});
