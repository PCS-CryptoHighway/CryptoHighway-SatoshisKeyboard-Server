/**
 * KÖKEN GÖRÜNÜRLÜĞÜ — oyuncu kuralı ÇARPMADAN ÖNCE görmeli (M3, 2026-08-27)
 *
 * ═══ KAPATILAN KÖRLÜK ═══════════════════════════════════════════════════
 * `origin: 'PURCHASE'` bir kopya hediye/takas/ilan EDİLEMEZ (GEREK-1353) ve
 * kapı doğru yerde: `transferUserItem`in içinde. Ama `GET /users/:id/items`
 * bu alanı **göndermiyordu** — yani istemci hangi kalemin hediye
 * edilebileceğini bilemiyordu. Oyuncu seçer, gönderir, ve kuralı ancak
 * REDDEDİLDİĞİNDE öğrenirdi.
 *
 * ═══ 🔴 VE BU TEST ASIL ŞUNU KORUYOR: SESSİZ DÜŞME ══════════════════════
 * Bugün sorgu `include: { item: true }` kullanıyor ve tüm skaler alanlar
 * geliyor. Biri bir gün onu `select`e çevirip `origin`i unutursa alan
 * `undefined` olur — ve **hiçbir şey kırılmaz**: istemci "köken yok" görür,
 * her kalemi hediye edilebilir sanır, oyuncu yine duvara çarpar.
 * Kusur, kapatıldığı hâliyle aynı şekle sahiptir ([[feedback_vakum_basari]]).
 *
 * ⚠ Bu bir YETKİ testi DEĞİL. Kapı yine sunucuda; burada ölçülen tek şey
 * GÖRÜNÜRLÜK. Kapının kendisi `hediye-rayi.test.ts`te çivili.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { addUserItemByCode, getUserItems } from '../../src/features/user/item/user.item.service';

let a = '';
const KOD = 'TEST_KOKEN_ITEM';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow({ select: { id: true } });
  a = u.id;
  await prisma.item.upsert({
    where: { itemCode: KOD },
    update: {},
    create: {
      itemCode: KOD,
      name: 'Test Köken Item',
      description: 'M3 fixture',
      imageUrl: 'https://example.invalid/k.png',
      status: 'ACTIVE',
    } as never,
  });
}, 120000);

beforeEach(async () => {
  await prisma.userItem.deleteMany({ where: { userId: a } });
});

describe('köken görünürlüğü — oyuncu duvara çarpmadan görsün', () => {
  it('🔴 VAKUM: fixture item ve kullanıcı ayakta', async () => {
    expect(a).toBeTruthy();
    expect(await prisma.item.findUnique({ where: { itemCode: KOD } })).not.toBeNull();
  });

  it('🔴 LİSTE `origin` ALANINI TAŞIR — ve DEĞERİ doğru', async () => {
    // İki kalem, iki farklı köken. Tek kalemle test etseydim, alan sabit
    // dönse bile geçerdi — tek değerli dağılım bir şey kanıtlamaz
    // ([[feedback_vakum_basari]]: donmuş sabit, doğru cevapla aynı şekle sahip).
    await prisma.$transaction(tx =>
      addUserItemByCode(tx as never, a, KOD, 1, 0, 'EARNED', 'UNKNOWN'),
    );
    await prisma.$transaction(tx =>
      addUserItemByCode(tx as never, a, KOD, 1, 1, 'PURCHASE', 'PURCHASED_CASH'),
    );

    const sayfa = await getUserItems({ query: { limit: 50 } } as never, a);
    const satirlar = (sayfa as { data: Array<{ level?: number; origin?: string }> }).data;
    const kazanilan = satirlar.find(r => r.level === 0);
    const satinAlinan = satirlar.find(r => r.level === 1);

    expect(kazanilan).toBeDefined();
    expect(satinAlinan).toBeDefined();
    // 🔴 ALAN VAR MI — `undefined` sessiz düşmenin imzasıdır.
    expect(kazanilan!.origin).toBeDefined();
    expect(satinAlinan!.origin).toBeDefined();
    // 🔴 VE DEĞERLER AYRIŞIYOR — ikisi de aynı çıksaydı alan donmuş olurdu.
    expect(kazanilan!.origin).toBe('EARNED');
    expect(satinAlinan!.origin).toBe('PURCHASE');
    expect(kazanilan!.origin).not.toBe(satinAlinan!.origin);
  });

  it('🔴 TİP DE BEYAN EDİYOR — cevap, sözleşmesinin söylemediğini taşıyamaz', () => {
    // Alan `mapRow`da vardı ama `UserItemListView` tipinde YOKTU. Tip bir
    // belgedir: eksik beyan, bir gün alanı sessizce düşürecek değişikliğin
    // önünü açar.
    const tip = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/user/item/user.item.types.ts'),
      'utf8',
    ) as string;
    const govde = tip.match(/interface UserItemListView \{[\s\S]*?\n\}/);
    expect(govde).not.toBeNull();
    expect(govde![0]).toMatch(/^\s*origin\?: string;/m);
  });
});
