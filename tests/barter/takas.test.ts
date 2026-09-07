/**
 * TAKAS (BARTER) — M3 (2026-08-27)
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ ÜÇ ŞEY ══════════════════════════════════════
 *
 * 1. 🔴 SON-SANİYE DEĞİŞİMİ. Takasın klasik dolandırıcılığı: A değerli kalem
 *    gösterir, B onaylar, A teklifi değersizle DEĞİŞTİRİR, takas yürür.
 *    Koruma iki AYRI kilit ve içeriğe her dokunuşun İKİSİNİ birden düşürmesi.
 *    Tek `accepted` bayrağı bu saldırıyı yapısal olarak göremez.
 *
 * 2. 🔴 RAY MİRASI. `origin: PURCHASE` kopya takas EDİLEMEZ — ve kural
 *    takasta TEKRARLANMAZ, `transferUserItem`den gelir (GEREK-1353).
 *    Hediyeyle aynı kapı, aynı çivi.
 *
 * 3. 🔴 YARIM TAKAS YOK. Dört transfer tek `$transaction`. Bir taraf
 *    yetersizse HİÇBİR kalem yer değiştirmez — aksi hâlde biri soyulur.
 *    (Bu deponun kayıtlı sınıfı: `settleConvergence` kısmi dağıtımı.)
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import {
  createBarter,
  setBarterItems,
  lockBarter,
  cancelBarter,
  listBarters,
  BARTER_OMUR_DK,
} from '../../src/features/barter/barter.service';
import { blockUser } from '../../src/features/chat/chat.service';
import { processExpiredBarters } from '../../src/jobs/barter-expiry.job';

let a = '';
let b = '';
const KOD_A = 'TEST_TAKAS_A';
const KOD_B = 'TEST_TAKAS_B';

async function fixtureItem(kod: string) {
  await prisma.item.upsert({
    where: { itemCode: kod },
    update: {},
    create: {
      itemCode: kod,
      name: `Test ${kod}`,
      description: 'M3 barter fixture',
      imageUrl: 'https://example.invalid/b.png',
      status: 'ACTIVE',
    } as never,
  });
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  if (users.length < 2) {
    const ek = await prisma.user.create({
      data: { id: 'barter-b', email: 'barterb@test.invalid', username: 'barterb', name: 'B' } as never,
    });
    users.push({ id: ek.id });
  }
  a = users[0].id;
  b = users[1].id;
  await fixtureItem(KOD_A);
  await fixtureItem(KOD_B);
}, 120000);

beforeEach(async () => {
  await prisma.barterItem.deleteMany({});
  await prisma.barter.deleteMany({});
  await prisma.userBlock.deleteMany({});
  await prisma.friend.deleteMany({});
  await prisma.userItem.deleteMany({ where: { userId: { in: [a, b] } } });
  await prisma.friend.create({ data: { ownerId: a, friendId: b } as never });
});

/** Bir oyuncuya kopya verir; satır kimliği döner. */
async function ver(
  userId: string,
  kod: string,
  adet = 1,
  origin: 'EARNED' | 'PURCHASE' = 'EARNED',
): Promise<string> {
  const ui = await prisma.$transaction(tx =>
    addUserItemByCode(tx as never, userId, kod, adet, 0, origin, 'UNKNOWN'),
  );
  return ui.id;
}

/** İki taraflı dolu bir masa kurar; teklif kimliği + kalem kimlikleri döner. */
async function masaKur(originA: 'EARNED' | 'PURCHASE' = 'EARNED') {
  const { id: barterId } = await createBarter({ fromUserId: a, toUserId: b });
  const aItem = await ver(a, KOD_A, 1, originA);
  const bItem = await ver(b, KOD_B, 1);
  await setBarterItems({ barterId, userId: a, items: [{ userItemId: aItem, quantity: 1 }] });
  await setBarterItems({ barterId, userId: b, items: [{ userItemId: bItem, quantity: 1 }] });
  return { barterId, aItem, bItem };
}

describe('takas — kilit · ray · bütünlük', () => {
  it('🔴 VAKUM: iki kullanıcı, iki fixture item, arkadaşlık ayakta', async () => {
    expect(a).not.toBe(b);
    expect(await prisma.item.count({ where: { itemCode: { in: [KOD_A, KOD_B] } } })).toBe(2);
    expect(await prisma.friend.count()).toBe(1);
    expect(BARTER_OMUR_DK).toBeGreaterThan(0);
  });

  it('🔴 SON-SANİYE DEĞİŞİMİ İMKÂNSIZ — masa değişince İKİ kilit de düşer', async () => {
    const { barterId, aItem } = await masaKur();

    // B masayı görüp onaylıyor.
    const ilk = await lockBarter({ barterId, userId: b });
    expect(ilk.executed).toBe(false);
    let t = await prisma.barter.findUniqueOrThrow({ where: { id: barterId } });
    expect(t.toLocked).toBe(true);

    // 🔴 A son anda masasını DEĞİŞTİRİYOR (değerli kalemi çekip başkasını koyuyor).
    const ucuz = await ver(a, KOD_B, 1);
    await setBarterItems({ barterId, userId: a, items: [{ userItemId: ucuz, quantity: 1 }] });

    // B'nin onayı DÜŞMÜŞ olmalı — yoksa takas B'nin görmediği masayla yürürdü.
    t = await prisma.barter.findUniqueOrThrow({ where: { id: barterId } });
    expect(t.toLocked).toBe(false);
    expect(t.fromLocked).toBe(false);

    // A tek başına kilitlese bile takas YÜRÜMEZ.
    const tek = await lockBarter({ barterId, userId: a });
    expect(tek.executed).toBe(false);
    expect(await prisma.barter.findUniqueOrThrow({ where: { id: barterId } })).toMatchObject({
      status: 'PENDING',
    });

    // Ve hiçbir kalem yer değiştirmedi.
    const aSatir = await prisma.userItem.findUnique({ where: { id: aItem } });
    expect(aSatir?.userId).toBe(a);
    expect(await prisma.userItem.count({ where: { userId: b, item: { itemCode: KOD_A } } })).toBe(0);
  });

  it('🔴 İKİ KİLİT KAPANINCA TAKAS YÜRÜR — ve tam olarak yürür', async () => {
    const { barterId, aItem, bItem } = await masaKur();

    expect((await lockBarter({ barterId, userId: a })).executed).toBe(false);
    const son = await lockBarter({ barterId, userId: b });
    expect(son.executed).toBe(true);
    expect(son.status).toBe('COMPLETED');

    // A'nın kalemi B'ye, B'ninki A'ya geçti — ve alıcıda EARNED doğdu.
    const bAldi = await prisma.userItem.findFirst({
      where: { userId: b, item: { itemCode: KOD_A } },
      select: { quantity: true, origin: true },
    });
    const aAldi = await prisma.userItem.findFirst({
      where: { userId: a, item: { itemCode: KOD_B } },
      select: { quantity: true, origin: true },
    });
    expect(bAldi).toMatchObject({ quantity: 1, origin: 'EARNED' });
    expect(aAldi).toMatchObject({ quantity: 1, origin: 'EARNED' });

    // Kaynak satırlar boşaldı — kopya ÇOĞALMADI.
    expect((await prisma.userItem.findUnique({ where: { id: aItem } }))?.quantity).toBe(0);
    expect((await prisma.userItem.findUnique({ where: { id: bItem } }))?.quantity).toBe(0);

    const kapali = await prisma.barter.findUniqueOrThrow({ where: { id: barterId } });
    expect(kapali.status).toBe('COMPLETED');
    expect(kapali.completedAt).not.toBeNull();
  });

  it('🔴 RAY MİRASI — PURCHASE kopya takas edilemez, kural TEKRARLANMADAN', async () => {
    const { barterId, aItem, bItem } = await masaKur('PURCHASE');
    await lockBarter({ barterId, userId: a });
    await expect(lockBarter({ barterId, userId: b })).rejects.toThrow(/cannot be transferred/i);

    // 🔴 YARIM TAKAS YOK: B'nin kalemi de yerinde kalmalı.
    expect((await prisma.userItem.findUnique({ where: { id: bItem } }))?.quantity).toBe(1);
    expect((await prisma.userItem.findUnique({ where: { id: aItem } }))?.quantity).toBe(1);
    expect(await prisma.userItem.count({ where: { userId: b, item: { itemCode: KOD_A } } })).toBe(0);
    expect(await prisma.userItem.count({ where: { userId: a, item: { itemCode: KOD_B } } })).toBe(0);
    // Ve teklif COMPLETED yazılmış olarak KALMAZ — transaction geri aldı.
    expect(
      (await prisma.barter.findUniqueOrThrow({ where: { id: barterId } })).status,
    ).toBe('PENDING');
  });

  /**
   * 🔴 ATOMİKLİK — ve bu testin İLK YAZIMI YANLIŞTI.
   *
   * İlk hâlde yalnız A'nın kalemi yetersizleştiriliyordu. Yürütme sırası
   * `from`u önce işlediği için transfer HİÇ başarılı olmadan patlıyordu —
   * yani transaction'a hiç ihtiyaç duyulmuyordu ve test, transferleri
   * transaction DIŞINA çıkaran mutasyonda bile YEŞİL kaldı.
   * `[[feedback_koruma_zamanlamaya_birakilmaz]]`: bir korumanın VAR OLMASI,
   * testin onu ÖLÇTÜĞÜ anlamına gelmez.
   *
   * Doğru ölçüm: hata BAŞARILI bir transferden SONRA gelmeli. Yani
   * yetersiz olan taraf `to` olmalı — o zaman A'nın kalemi B'ye geçmiş
   * olur ve atomiklik yoksa ORADA KALIR.
   */
  it('🔴 YETERSİZ ADETTE HİÇBİR ŞEY YER DEĞİŞTİRMEZ — atomiklik', async () => {
    const { id: barterId } = await createBarter({ fromUserId: a, toUserId: b });
    const aItem = await ver(a, KOD_A, 1);
    const bItem = await ver(b, KOD_B, 1);
    await setBarterItems({ barterId, userId: a, items: [{ userItemId: aItem, quantity: 1 }] });
    await setBarterItems({ barterId, userId: b, items: [{ userItemId: bItem, quantity: 1 }] });
    await lockBarter({ barterId, userId: a });

    // ⚠ Adet TEKLİFTEN SONRA değişir: B kalemini başka yerde harcadı.
    //   Yürütme `from`u önce işler ⇒ A'nın kalemi ÖNCE geçer, sonra patlar.
    await prisma.userItem.update({ where: { id: bItem }, data: { quantity: 0 } });

    await expect(lockBarter({ barterId, userId: b })).rejects.toThrow(/INSUFFICIENT_QUANTITY/i);

    // 🔴 ASIL İDDİA: başarılı olan transfer de GERİ ALINDI.
    expect((await prisma.userItem.findUnique({ where: { id: aItem } }))?.quantity).toBe(1);
    expect(await prisma.userItem.count({ where: { userId: b, item: { itemCode: KOD_A } } })).toBe(0);
    // Ve teklif PENDING kaldı — COMPLETED yazımı da geri alındı.
    expect((await prisma.barter.findUniqueOrThrow({ where: { id: barterId } })).status).toBe(
      'PENDING',
    );
  });

  it('🔴 SIRA BELİRLİ — `from` tarafı ÖNCE işlenir (atomiklik testinin ön koşulu)', async () => {
    // Sıra veritabanına bırakılsaydı bu tur ile bir sonraki tur farklı
    // davranırdı ve yukarıdaki test kararsız (flaky) olurdu.
    // [[feedback_flaky_test_is_signal]]: kararsızlık ertelenmez, kaynağı kesilir.
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/barter/barter.service.ts'),
      'utf8',
    ) as string;
    expect(govde).toContain('const sirali = [');
    expect(govde).toMatch(/for \(const kalem of sirali\)/);
    // Ham `guncel.items` üzerinde dönülmüyor — sıra artık bir karar.
    expect(govde).not.toMatch(/for \(const kalem of guncel\.items\)/);
  });

  it('🔴 TEK TARAFLI MASA KİLİTLENEMEZ — o hediyedir, takas değil', async () => {
    const { id: barterId } = await createBarter({ fromUserId: a, toUserId: b });
    const aItem = await ver(a, KOD_A);
    await setBarterItems({ barterId, userId: a, items: [{ userItemId: aItem, quantity: 1 }] });
    await expect(lockBarter({ barterId, userId: a })).rejects.toThrow(/at least one item/i);
  });

  it('🔴 BAŞKASININ KALEMİ MASAYA KONAMAZ · GOLD TAKAS EDİLEMEZ', async () => {
    const { id: barterId } = await createBarter({ fromUserId: a, toUserId: b });
    const bItem = await ver(b, KOD_B);
    await expect(
      setBarterItems({ barterId, userId: a, items: [{ userItemId: bItem, quantity: 1 }] }),
    ).rejects.toThrow(/Not your item/i);

    const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
    if (gold) {
      const goldSatir = await ver(a, 'GOLD', 100);
      await expect(
        setBarterItems({ barterId, userId: a, items: [{ userItemId: goldSatir, quantity: 10 }] }),
      ).rejects.toThrow(/Currency cannot be bartered/i);
    }
  });

  it('🔴 ÜÇÜNCÜ KİŞİ MASAYA OTURAMAZ', async () => {
    const { barterId } = await masaKur();
    // ⚠ Yabancı UYDURULMAZ, seed'den alınır: elle `user.create` ilk yazımda
    // `identities` zorunlu alanını atladı ve test fixture yüzünden kırmızı
    // oldu — servis doğruydu. Uydurma fixture, ölçtüğü şeyi gizler.
    const ucuncu = await prisma.user.findFirst({
      where: { id: { notIn: [a, b] } },
      select: { id: true },
    });
    expect(ucuncu).not.toBeNull();
    await expect(
      setBarterItems({ barterId, userId: ucuncu!.id, items: [] }),
    ).rejects.toThrow(/Not a party/i);
    await expect(lockBarter({ barterId, userId: ucuncu!.id })).rejects.toThrow(/Not a party/i);
  });

  it('🔴 YALNIZ ARKADAŞLA · ENGELLİ İLİŞKİDE TAKAS YOK · KENDİNLE YOK', async () => {
    await prisma.friend.deleteMany({});
    await expect(createBarter({ fromUserId: a, toUserId: b })).rejects.toThrow(/only barter with friends/i);

    await prisma.friend.create({ data: { ownerId: a, friendId: b } as never });
    await blockUser(b, a);
    await expect(createBarter({ fromUserId: a, toUserId: b })).rejects.toThrow(/Cannot barter with this user/i);

    await prisma.userBlock.deleteMany({});
    await expect(createBarter({ fromUserId: a, toUserId: a })).rejects.toThrow(/yourself/i);
  });

  it('🔴 SÜRESİ DOLAN TEKLİF YÜRÜMEZ — cron beklenmeden, OKUMADA', async () => {
    const { barterId } = await masaKur();
    await lockBarter({ barterId, userId: a });
    // Süreyi geriye al: cron gecikse bile bu teklif yürütülemez.
    await prisma.barter.update({
      where: { id: barterId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(lockBarter({ barterId, userId: b })).rejects.toThrow(/expired/i);
    expect((await prisma.barter.findUniqueOrThrow({ where: { id: barterId } })).status).toBe(
      'EXPIRED',
    );
  });

  it('🔴 İPTAL EDİLEN TEKLİF YÜRÜMEZ · LİSTE YALNIZ AÇIKLARI GÖSTERİR', async () => {
    const { barterId } = await masaKur();
    expect((await listBarters(a)).length).toBe(1);
    await cancelBarter({ barterId, userId: b });
    await expect(lockBarter({ barterId, userId: a })).rejects.toThrow(/CANCELLED|is CANCELLED/i);
    expect((await listBarters(a)).length).toBe(0);
  });

  it('🔴 SÜPÜRME İŞİ SÜRESİ DOLANI KAPATIR — ve YALNIZ onu', async () => {
    const { barterId } = await masaKur();
    const { id: taze } = await createBarter({ fromUserId: a, toUserId: b });

    await prisma.barter.update({
      where: { id: barterId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const sonuc = await processExpiredBarters();
    expect(sonuc.expired).toBe(1);
    expect(sonuc.skipped).toBeUndefined();

    expect((await prisma.barter.findUniqueOrThrow({ where: { id: barterId } })).status).toBe(
      'EXPIRED',
    );
    // ⚠ Taze teklife DOKUNMADI. Bir süpürücünün en pahalı kusuru fazla
    // süpürmektir: oyuncunun açık teklifini sessizce kapatırdı.
    expect((await prisma.barter.findUniqueOrThrow({ where: { id: taze } })).status).toBe('PENDING');

    // İkinci koşu boş döner — idempotent.
    expect((await processExpiredBarters()).expired).toBe(0);
  });

  it('🔴 SÜPÜRME İŞİ SCHEDULER\'DA KAYITLI — çağrılmayan cron, cron değildir', () => {
    // [[feedback_vakum_basari]]: iş dosyası VAR ve doğru çalışıyor olabilir;
    // kimse çağırmıyorsa hiçbir şey yapmaz ve testi yine de yeşil kalır.
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/jobs/scheduler.ts'),
      'utf8',
    ) as string;
    expect(govde).toContain('processExpiredBarters');
    expect(govde).toMatch(/olcumlu\('barter\.expiry'/);
    // Ve bir `cron.schedule` ifadesinin İÇİNDE — import edilip kullanılmaması
    // ya da bir yorumda geçmesi yetmez.
    const blok = govde.match(/cron\.schedule\(\s*'[^']+',\s*olcumlu\('barter\.expiry'[\s\S]{0,200}?\)/);
    expect(blok).not.toBeNull();
  });

  it('🔴 AYNI KOPYA MASAYA İKİ KEZ KONAMAZ · ADET TAMSAYI VE POZİTİF', async () => {
    const { id: barterId } = await createBarter({ fromUserId: a, toUserId: b });
    const aItem = await ver(a, KOD_A, 5);
    await expect(
      setBarterItems({
        barterId,
        userId: a,
        items: [
          { userItemId: aItem, quantity: 2 },
          { userItemId: aItem, quantity: 3 },
        ],
      }),
    ).rejects.toThrow(/Duplicate item/i);

    for (const kotu of [0, -1, 1.5]) {
      await expect(
        setBarterItems({ barterId, userId: a, items: [{ userItemId: aItem, quantity: kotu }] }),
      ).rejects.toThrow(/positive integer/i);
    }
  });
});
