/**
 * HEDİYE — VE NAKİT→GOLD RAYININ İKİNCİ AĞZI (M3, 2026-08-27)
 *
 * ═══ BU TESTİN VAROLUŞ SEBEBİ ═════════════════════════════════════════════
 * §4h (GEREK-1353) `createStoreItem`e bir kapı koymuştu: `origin === 'PURCHASE'`
 * bir kopya pazarda İLAN EDİLEMEZ. Kapı doğruydu ama **yeri eksikti**.
 *
 * Ölçüm (2026-08-27): `transferUserItem` — pazar satışının fiilen kopyayı
 * taşıdığı fonksiyon — `origin`e **HİÇ BAKMIYORDU** ve alıcıya `create`
 * yaparken origin vermiyordu. Bugün ray kapalıydı çünkü İLAN kapısı önde
 * duruyordu; ama hediye/takas eklendiği gün o kapı ATLANACAKTI ve **hiçbir
 * test kırılmayacaktı** — ilan kapısı hâlâ yeşil olurdu.
 *
 * ⇒ Kural yüzeyde değil GEÇTİĞİ YERDE çivilendi. Bu test onu orada tutuyor.
 *
 * ⚠ Ve hediye kapıyı KOPYALAMIYOR: iki yerde iki kural bir gün ayrışır.
 * Hediye kuralı MİRAS ALIR — aşağıdaki test tam olarak bunu ölçüyor.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { addUserItemByCode, transferUserItem } from '../../src/features/user/item/user.item.service';
import { sendGift, arkadasMi } from '../../src/features/gift/gift.service';
import { blockUser } from '../../src/features/chat/chat.service';

let a = '';
let b = '';
const KOD = 'TEST_HEDIYE_ITEM';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  if (users.length < 2) {
    const ek = await prisma.user.create({
      data: { id: 'gift-b', email: 'giftb@test.invalid', username: 'giftb', name: 'Gift B' } as never,
    });
    users.push({ id: ek.id });
  }
  a = users[0].id;
  b = users[1].id;

  // ⚠ Fixture item BURADA doğar — test seed'i Item tablosunu kurmuyor (ölçüldü).
  await prisma.item.upsert({
    where: { itemCode: KOD },
    update: {},
    create: {
      itemCode: KOD,
      name: 'Test Hediye Item',
      description: 'M3 fixture',
      imageUrl: 'https://example.invalid/g.png',
      status: 'ACTIVE',
    } as never,
  });
}, 120000);

beforeEach(async () => {
  await prisma.userBlock.deleteMany({});
  await prisma.friend.deleteMany({});
  await prisma.userItem.deleteMany({ where: { userId: { in: [a, b] } } });
});

/**
 * A'ya bir kopya verir; satır kimliği VE item kimliği birlikte döner.
 *
 * ⚠ İkisi birden dönüyor çünkü `transferUserItem` ikisini de istiyor ve
 * `itemId`yi çağrı anında sorgulamak `await`ı transaction callback'ine
 * sokuyordu — ilk yazımda tam bu oldu ve süit `Tests: 0 total` döndü
 * ([[feedback_vakum_basari]]: derlenmeyen dosya SIFIR test olarak görünür,
 * "hepsi geçti"nin şekli budur).
 */
async function ver(origin: 'EARNED' | 'PURCHASE'): Promise<{ id: string; itemId: string }> {
  const ui = await prisma.$transaction(tx =>
    addUserItemByCode(tx as never, a, KOD, 1, 0, origin, 'UNKNOWN'),
  );
  return { id: ui.id, itemId: ui.itemId };
}

async function arkadasYap(): Promise<void> {
  await prisma.friend.create({ data: { ownerId: a, friendId: b } as never });
}

describe('hediye — ray kapalı kalır', () => {
  it('🔴 VAKUM: iki kullanıcı + fixture item ayakta', async () => {
    expect(a).not.toBe(b);
    expect(await prisma.item.findUnique({ where: { itemCode: KOD } })).not.toBeNull();
  });

  it('🔴 SATIN ALINMIŞ KOPYA TRANSFER EDİLEMEZ — kapı geçtiği YERDE', async () => {
    const { id, itemId } = await ver('PURCHASE');
    await expect(
      prisma.$transaction(tx =>
        transferUserItem(tx as never, { fromUserItemId: id, toUserId: b, itemId, quantity: 1 }),
      ),
    ).rejects.toThrow(/cannot be transferred/i);
  });

  it('🔴 HEDİYE KURALI MİRAS ALIR — kapı hediyede TEKRARLANMADIĞI hâlde tutar', async () => {
    await arkadasYap();
    const { id } = await ver('PURCHASE');
    // `gift.service` origin'e HİÇ bakmıyor; koruma `transferUserItem`den geliyor.
    await expect(
      sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: 1 }),
    ).rejects.toThrow(/cannot be transferred/i);
    // Ve kopya A'da KALDI — yarım transfer yok.
    const kalan = await prisma.userItem.findUnique({ where: { id }, select: { quantity: true } });
    expect(kalan?.quantity).toBe(1);
    // Alıcıda HİÇBİR satır doğmadı.
    expect(await prisma.userItem.count({ where: { userId: b } })).toBe(0);
  });

  it('🔴 KAZANILMIŞ KOPYA HEDİYE EDİLEBİLİR — hak kısıtlanmadı', async () => {
    await arkadasYap();
    const { id } = await ver('EARNED');
    const sonuc = await sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: 1 });
    expect(sonuc.toUserId).toBe(b);
    // Alıcıdaki kopya EARNED — ve bu açıkça yazıldı, varsayılana güvenilmedi.
    const alici = await prisma.userItem.findFirst({
      where: { userId: b },
      select: { origin: true, quantity: true },
    });
    expect(alici?.origin).toBe('EARNED');
    expect(alici?.quantity).toBe(1);
    // Gönderende düştü — kopya ÇOĞALMADI (toplam korunumu).
    const gonderen = await prisma.userItem.findUnique({
      where: { id },
      select: { quantity: true },
    });
    expect(gonderen?.quantity).toBe(0);
  });

  it('🔴 YALNIZ ARKADAŞA — rastgele hesaba hediye YOK', async () => {
    const { id } = await ver('EARNED');
    expect(await arkadasMi(a, b)).toBe(false);
    await expect(
      sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: 1 }),
    ).rejects.toThrow(/only gift to friends/i);
  });

  it('🔴 ARKADAŞLIK ÇİFT YÖNLÜ OKUNUR — satır tek yönlü olsa da', async () => {
    // `Friend` satırı (ownerId → friendId) tek yönlü. Yalnız bir yön sorulsaydı,
    // isteği KABUL EDEN taraf hediye gönderemezdi ve sebebi görünmezdi.
    await prisma.friend.create({ data: { ownerId: b, friendId: a } as never });
    expect(await arkadasMi(a, b)).toBe(true);
    const { id } = await ver('EARNED');
    const sonuc = await sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: 1 });
    expect(sonuc.toUserId).toBe(b);
  });

  it('🔴 ENGELLİ İLİŞKİDE HEDİYE YOK — engellemeyi delen kanal olamaz', async () => {
    await arkadasYap();
    await blockUser(b, a);
    const { id } = await ver('EARNED');
    await expect(
      sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: 1 }),
    ).rejects.toThrow(/Cannot gift to this user/i);
  });

  it('🔴 BAŞKASININ KOPYASI HEDİYE EDİLEMEZ · KENDİNE HEDİYE YOK', async () => {
    await arkadasYap();
    const { id } = await ver('EARNED');
    await expect(
      sendGift({ fromUserId: b, toUserId: a, userItemId: id, quantity: 1 }),
    ).rejects.toThrow(/Not your item/i);
    await expect(
      sendGift({ fromUserId: a, toUserId: a, userItemId: id, quantity: 1 }),
    ).rejects.toThrow(/yourself/i);
  });

  it('🔴 ADET TAMSAYI VE POZİTİF — 0.5 item ya da negatif hediye YOK', async () => {
    await arkadasYap();
    const { id } = await ver('EARNED');
    for (const kotu of [0, -1, 0.5]) {
      await expect(
        sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: kotu }),
      ).rejects.toThrow(/positive/i);
    }
    // Ve hiçbiri kopyaya dokunmadı.
    const kalan = await prisma.userItem.findUnique({ where: { id }, select: { quantity: true } });
    expect(kalan?.quantity).toBe(1);
  });

  /**
   * ⚠ DÜRÜST SINIR — bu iddia DAVRANIŞLA çivilenemez.
   *
   * `origin` şema varsayılanı zaten `EARNED`. Yani "alıcıdaki kopya EARNED"
   * testi, `create`ten `origin` satırı SİLİNSE bile yeşil kalır — mutasyon
   * onu yakalayamaz. Kaynağı okumak tek yol.
   *
   * Neden değer: ray iki BAĞIMSIZ değişiklikle açılır — (1) create'ten origin
   * çıkar, (2) şema varsayılanı bir gün değişir. İkincisi tek başına zararsız
   * görünür ve o commit'te kimse transferi hatırlamaz.
   */
  it('🔴 KAYNAK ÇİVİSİ — transfer alıcıya origin\'i AÇIKÇA yazar', () => {
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/user/item/user.item.service.ts'),
      'utf8',
    ) as string;
    // ⚠ DESEN BİÇİMDEN BAĞIMSIZ (2026-09-07): eski desen `create: { userId:
    // toUserId,` diye TEK SATIR bekliyordu ve blok çok satıra açılınca
    // NULL döndü — nöbet kuralı değil BİÇİMİ çivilemişti
    // ([[feedback_satir_referansi_curur]]: bulgu SEMBOLLE çapalanır).
    // Artık `toUserId` ile başlayan `create` bloğu, satır sonlarına
    // bakmadan, ilk kapanışa kadar okunur.
    const createBloku = govde.match(/create:\s*\{[^{}]*toUserId[^{}]*\}/s);
    expect(createBloku).not.toBeNull();
    expect(createBloku![0]).toContain("origin: 'EARNED'");
    // Ve kazanım izi de AÇIKÇA yazılır: hediye alıcı için kazanım DEĞİLDİR.
    expect(createBloku![0]).toContain("acquisition: 'UNKNOWN'");
  });

  it('🔴 SAHİP OLMADIĞIN ADET GÖNDERİLEMEZ — 1 taneden 5 hediye YOK', async () => {
    await arkadasYap();
    const { id } = await ver('EARNED');
    await expect(
      sendGift({ fromUserId: a, toUserId: b, userItemId: id, quantity: 5 }),
    ).rejects.toThrow(/INSUFFICIENT_QUANTITY/i);
    // Yarım iş yok: gönderen 1'de kaldı, alıcıda satır doğmadı.
    const kalan = await prisma.userItem.findUnique({ where: { id }, select: { quantity: true } });
    expect(kalan?.quantity).toBe(1);
    expect(await prisma.userItem.count({ where: { userId: b } })).toBe(0);
  });
});
