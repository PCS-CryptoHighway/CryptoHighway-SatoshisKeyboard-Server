/**
 * KAZANIM İZİ — GERÇEK SATIRDA. PK-doktrin-09 / 1. madde.
 *
 * `kazanim-kafesi.test.ts` doktrini SAF FONKSİYONLARDA sınar. Bu dosya aynı
 * kuralın VERİTABANINDA da tuttuğunu sınar — çünkü kural TypeScript'te değil
 * `array_position` cümlesinde uygulanıyor ve iki taraf ayrışabilir
 * ([[feedback_mutasyon_yesil_kalirsa]]: kural iki yerde durursa biri yanlış
 * olur ve mutasyon yeşil kalır).
 *
 * ⚠ Ve asıl sınav ŞU: satın alma bir kazanımı SİLMİYOR mu.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { kazanimIziniYukselt } from '../../src/features/user/item/kazanim.db';

let userId = '';
let itemCode = '';
let itemId = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow();
  userId = u.id;
  // ⚠ Fixture item'ı BURADA doğar: test seed'i `Item` tablosunu KURMUYOR
  // (ölçüldü — ilk yazımda `findFirst` null döndü ve süit 8 testte patladı).
  // Kural sınıfa değil İZE bakıyor; hangi item olduğu önemsiz.
  itemCode = 'TEST_KAZANIM_ITEM';
  const it = await prisma.item.upsert({
    where: { itemCode },
    update: {},
    create: {
      itemCode,
      name: 'Test Kazanım Item',
      description: 'PK-doktrin-09 fixture',
      imageUrl: 'https://example.invalid/i.png',
      status: 'ACTIVE',
    } as never,
  });
  itemId = it.id;
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.userItem.deleteMany({ where: { userId } });
});

/** Tek kopya verir, satırı taze okur. */
async function ver(
  acquisition: string,
  level = 0,
  etiket: string | null = null,
) {
  await prisma.$transaction(tx =>
    addUserItemByCode(
      tx, userId, itemCode, 1, level, 'EARNED',
      acquisition as never, etiket,
    ),
  );
  return prisma.userItem.findUniqueOrThrow({
    where: { user_item_unique_user_item: { userId, itemId, level } },
  });
}

describe('kazanım izi — gerçek satırda', () => {
  it('🔴 VAKUM: fixture ayakta ve kolon GERÇEKTEN var', () => {
    // Kolon yoksa Prisma patlar; alan boş dönerse aşağıdaki iddialar
    // "undefined === undefined" ile sessizce geçebilirdi.
    expect(userId).toBeTruthy();
    expect(itemId).toBeTruthy();
  });

  it('🔴 İLK KOPYA İZİ YAZAR — ve etiket satıra iner', async () => {
    const s = await ver('EARNED_RANK', 0, 'Sezon 3 · Rütbe 12');
    expect(s.acquisition).toBe('EARNED_RANK');
    expect(s.sourceLabel).toBe('Sezon 3 · Rütbe 12');
  });

  it('🔴 DOKTRİN: SATIN ALMA KAZANIMI SİLMEZ', async () => {
    // Oyuncu rütbeyle kazandı…
    await ver('EARNED_RANK', 0, 'Sezon 3 · Rütbe 12');
    // …sonra aynı parçadan Gold'la ikinci bir kopya aldı.
    const s = await ver('PURCHASED_GOLD', 0, 'Mağaza');
    expect(s.quantity).toBe(2);
    // İZ DURUYOR. Kanıt satın alınamaz VE silinemez.
    expect(s.acquisition).toBe('EARNED_RANK');
    // Etiket de düşmedi — `COALESCE` yalnız BOŞ alanı doldurur, ezmez…
    expect(s.sourceLabel).toBe('Sezon 3 · Rütbe 12');
  });

  it('🔴 DOKTRİN: SONRADAN KAZANMAK İZİ YÜKSELTİR', async () => {
    await ver('PURCHASED_GOLD', 0, 'Mağaza');
    const s = await ver('EARNED_RANK', 0, 'Sezon 3 · Rütbe 12');
    expect(s.acquisition).toBe('EARNED_RANK');
    expect(s.sourceLabel).toBe('Sezon 3 · Rütbe 12');
  });

  it('🔴 İKİ KAFES ZIT YÖNLERDE — aynı satırda, aynı anda', async () => {
    // Bu testin tamamı, `origin` ve `acquisition`ın neden İKİ ALAN olduğunun
    // kanıtıdır. Aynı satır üstünde iki kural TERS yönlere gider.
    await prisma.$transaction(tx =>
      addUserItemByCode(tx, userId, itemCode, 1, 0, 'EARNED', 'EARNED_RANK', 'Sezon 3'),
    );
    await prisma.$transaction(tx =>
      addUserItemByCode(tx, userId, itemCode, 1, 0, 'PURCHASE', 'PURCHASED_CASH', 'Mağaza'),
    );
    const s = await prisma.userItem.findUniqueOrThrow({
      where: { user_item_unique_user_item: { userId, itemId, level: 0 } },
    });
    // `origin` NAKDE doğru kapandı (para güvenliği: artık ilan EDİLEMEZ)…
    expect(s.origin).toBe('PURCHASE');
    // …`acquisition` KAZANIMA doğru kaldı (mülkiyet kanıtı: rozet duruyor).
    expect(s.acquisition).toBe('EARNED_RANK');
  });

  it('🔴 FAIL-CLOSED: sözlük DIŞI izin üstüne YAZILMAZ', async () => {
    const s0 = await ver('EARNED_DROP');
    // Satırı elle bozalım — dışarıdan gelmiş, tanımadığımız bir iz.
    await prisma.userItem.update({
      where: { id: s0.id },
      data: { acquisition: 'BILINMEYEN_IZ' },
    });
    const etkilenen = await kazanimIziniYukselt(prisma, s0.id, 'EARNED_RANK');
    expect(etkilenen).toBe(0);
    const s = await prisma.userItem.findUniqueOrThrow({ where: { id: s0.id } });
    expect(s.acquisition).toBe('BILINMEYEN_IZ');
  });

  it('🔴 AYNI İZ İKİ KEZ — satır DEĞİŞMEZ (idempotent)', async () => {
    const s0 = await ver('EARNED_DROP');
    expect(await kazanimIziniYukselt(prisma, s0.id, 'EARNED_DROP')).toBe(0);
  });

  it('🔴 GÖÇ DÜRÜSTLÜĞÜ: kökeni bilinmeyen satır UYDURMAZ', async () => {
    // Servisi atlayan ham yazım — şema varsayılanı devreye girer.
    const ham = await prisma.userItem.create({
      data: { userId, itemId, level: 9, quantity: 1 },
    });
    expect(ham.acquisition).toBe('UNKNOWN');
    expect(ham.sourceLabel).toBeNull();
  });
});
