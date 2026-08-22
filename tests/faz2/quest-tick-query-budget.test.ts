import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { getQuestHome, tickQuest } from '../../src/features/quest/quest.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * ═══ SORGU BÜTÇESİ NÖBETİ — `tickQuest` ══════════════════════════════════
 *
 * NEDEN VAR: `tickQuest` oyunun BEŞ sıcak yolundan çağrılır (lfa.socket ×2,
 * market.deployment, leverage.deployment, fightarena, deployment.worker).
 * Olay başına harcadığı DB ifadesi bir mikro-detay değil, SABİT BİR VERGİDİR.
 * Ölçüldüğünde her olayda DÖRT ifade harcıyordu:
 *   1. questDefinition.findMany       — GÜNE bağlı, KULLANICIYA değil
 *   2. userQuestAssignment.createMany — günün ilk olayından sonra hep no-op
 *   3. updateMany                     — asıl iş
 *   4. $executeRaw                    — hiçbir satır artmamışken bile...
 *      ...ve ölçüldüğünde HİÇBİR ZAMAN hiçbir satırla eşleşmiyordu (bkz.
 *      aşağıdaki "ÖLÜ YAZMA" testi).
 *
 * Bu nöbet bütçeyi ÇİVİLER. Sayı düşük olsun diye değil — sessizce geri
 * TIRMANMASIN diye. Bütçe bir kez ölçülüp unutulursa, bir sonraki "ufak bir
 * kontrol daha ekleyeyim" onu kimse görmeden 4'e geri çıkarır.
 *
 * ═══ NASIL ÖLÇER ═════════════════════════════════════════════════════════
 * Prisma singleton'ının (src/core/config/db) metodları SARILIR ve çağrı
 * sayılır. Çapa SEMBOLDÜR — `questDefinition.findMany`, `createMany`,
 * `updateMany`, `findFirst`, `$executeRaw` — satır numarası değil.
 *
 * ⚠ VAKUM KORUMASI (ilk test): bir sayaç servisi HİÇ görmüyorsa "0 sorgu"
 * mükemmel bir sonuç gibi görünür. Bu yüzden nöbet ÖNCE kendi körlüğünü
 * ölçer: bilinen bir çağrı (`getQuestHome`) sayaçları KIMILDATMALIDIR.
 * Ayrıca her bütçe testi tick'in GERÇEKTEN iş yaptığını (progress arttı)
 * doğrular — yoksa erken dönen bir tick de "0 sorgu" ile geçerdi.
 *
 * ⚠ SAYAÇ ANINDA DONDURULUR: doğrulama sorgularının kendisi (`findFirst`,
 * `count`) sayaçları kirletir. Nöbet kendi kurulumunu ölçmemeli — bu yüzden
 * `tickQuest` döner dönmez `donmus()` alınır, iddialar ONUN üzerinden kurulur.
 * (Bu tuzağa bu dosya yazılırken bir kez düşüldü ve ölçüm 3 gösterdi.)
 *
 * ⚠ Feature-flag okuması bütçeye DAHİL DEĞİL: Redis'te 60 sn cache'li
 * (feature-flag.service `CACHE_KEY`), sıcak yolda DB'ye inmez. Redis'in test
 * ortamındaki durumu üretimin durumu değildir; bütçeye katmak nöbeti
 * KARARSIZ yapardı [[feedback-flaky-test-is-signal]]. Ölçülen: QUEST
 * TABLOLARINA inen ifadeler.
 */

const USER = 'questBudgetUser000001';
const USER_COLD = 'questBudgetUserCold01';
const T0 = new Date('2026-07-21T10:00:00Z');

/** Sarılan semboller — çapa BURASI. */
interface Sayac {
  defFindMany: number;
  atamaCreateMany: number;
  atamaUpdateMany: number;
  atamaFindFirst: number;
  executeRaw: number;
}

const sayac: Sayac = {
  defFindMany: 0,
  atamaCreateMany: 0,
  atamaUpdateMany: 0,
  atamaFindFirst: 0,
  executeRaw: 0,
};

const geriAl: Array<() => void> = [];

const sifirla = () => {
  sayac.defFindMany = 0;
  sayac.atamaCreateMany = 0;
  sayac.atamaUpdateMany = 0;
  sayac.atamaFindFirst = 0;
  sayac.executeRaw = 0;
};

/** Anlık kopya + toplam — doğrulama sorguları sayaçları kirletmeden ÖNCE. */
const donmus = () => {
  const k: Sayac = { ...sayac };
  return {
    ...k,
    toplam:
      k.defFindMany + k.atamaCreateMany + k.atamaUpdateMany + k.atamaFindFirst + k.executeRaw,
  };
};

/**
 * `jest.spyOn` yerine elle sarma: jest.config `clearMocks:true` spy
 * kayıtlarını her testten önce siler ve Prisma delegate alanları getter
 * olabilir. Elle sarma her iki belirsizliği de ortadan kaldırır.
 */
function sar<T extends object, K extends keyof T>(hedef: T, ad: K, artir: () => void) {
  const orijinal = hedef[ad] as unknown as (...args: unknown[]) => unknown;
  const sarilmis = function (this: unknown, ...args: unknown[]) {
    artir();
    return orijinal.apply(this, args);
  };
  (hedef as Record<string, unknown>)[ad as string] = sarilmis;
  geriAl.push(() => {
    (hedef as Record<string, unknown>)[ad as string] = orijinal;
  });
}

async function kullaniciYarat(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}

async function questYarat(code: string, overrides: Record<string, unknown> = {}) {
  return prisma.questDefinition.create({
    data: {
      code,
      title: code.toUpperCase(),
      metric: 'OMEGATSU_COMPLETE',
      target: 5,
      rewardGold: 10,
      cadence: 'DAILY',
      active: true,
      ...overrides,
    },
  });
}

async function flagAc(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'QUESTS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'QUESTS_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

const satirlar = (userId: string) =>
  prisma.userQuestAssignment.findMany({
    where: { userId },
    select: { target: true, progress: true, completedAt: true },
    orderBy: { target: 'asc' },
  });

beforeAll(async () => {
  await resetDatabase();
  await kullaniciYarat(USER);
  await kullaniciYarat(USER_COLD);

  sar(prisma.questDefinition, 'findMany', () => (sayac.defFindMany += 1));
  sar(prisma.userQuestAssignment, 'createMany', () => (sayac.atamaCreateMany += 1));
  sar(prisma.userQuestAssignment, 'updateMany', () => (sayac.atamaUpdateMany += 1));
  sar(prisma.userQuestAssignment, 'findFirst', () => (sayac.atamaFindFirst += 1));
  sar(prisma, '$executeRaw', () => (sayac.executeRaw += 1));
}, 60000);

afterAll(async () => {
  while (geriAl.length) geriAl.pop()!();
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await prisma.userQuestAssignment.deleteMany();
  await prisma.questDefinition.deleteMany();
  await flagAc(true);
  sifirla();
});

describe('tickQuest — sorgu bütçesi', () => {
  it('🔴 VAKUM KORUMASI: sayaçlar servisi GERÇEKTEN görüyor', async () => {
    await questYarat('q_vakum');
    sifirla();

    const home = await getQuestHome(USER, T0);
    const o = donmus();

    // (1) Bayrak gerçekten açık, servis gerçekten çalıştı.
    expect(home.available).toBe(true);
    // (2) Sayaç kımıldadı — sarma singleton'a tutundu. Bu satır olmasa
    //     aşağıdaki "0 sorgu" iddialarının hepsi KÖR sayaçla da geçerdi.
    expect(o.defFindMany).toBeGreaterThanOrEqual(1);
    expect(o.atamaCreateMany).toBeGreaterThanOrEqual(1);
    expect(o.toplam).toBeGreaterThan(0);
  });

  it('atama VARKEN + metrik eşleşirken 2 ifade: tanım okuması ve createMany YOK', async () => {
    await questYarat('q_sicak', { target: 5 });

    // Günün İLK olayı — atamayı materyalize eder. Ölçüm bundan SONRA başlar:
    // nöbet kendi kurulumunu ölçmez.
    await tickQuest(USER, 'OMEGATSU_COMPLETE', 1, T0);
    expect((await satirlar(USER))[0]?.progress).toBe(1);

    sifirla();
    await tickQuest(USER, 'OMEGATSU_COMPLETE', 1, T0);
    const o = donmus();

    // Vakum: tick GERÇEKTEN iş yaptı (erken dönen tick de 0 sorgu harcar).
    expect((await satirlar(USER))[0]?.progress).toBe(2);

    // GÜNE bağlı, kullanıcıya bağlı OLMAYAN iki ifade sıcak yoldan kalktı.
    expect(o.defFindMany).toBe(0);
    expect(o.atamaCreateMany).toBe(0);
    // Kalan: bump + tamamlanma damgası. Elle yazılmış SQL YOK.
    expect(o.atamaUpdateMany).toBe(2);
    expect(o.executeRaw).toBe(0);
    expect(o.toplam).toBe(2);
  });

  it('metrik günün setinde YOKKEN 2 ifade; tamamlanma UPDATE’i HİÇ koşmaz', async () => {
    await questYarat('q_omegatsu', { metric: 'OMEGATSU_COMPLETE', target: 5 });

    await tickQuest(USER, 'OMEGATSU_COMPLETE', 1, T0); // materyalize
    expect((await satirlar(USER))[0]?.progress).toBe(1);

    sifirla();
    // Bugünün setinde TRADE_COMPLETE yok — artacak hiçbir satır yok.
    await tickQuest(USER, 'TRADE_COMPLETE', 1, T0);
    const o = donmus();

    // Hiçbir progress artmadıysa hiçbir satır hedefi YENİ aşamaz:
    // tamamlanma UPDATE'i tamamen gereksizdir → TEK updateMany kalmalı.
    expect(o.atamaUpdateMany).toBe(1);
    expect(o.executeRaw).toBe(0);
    expect(o.defFindMany).toBe(0);
    expect(o.atamaCreateMany).toBe(0);
    expect(o.toplam).toBe(2); // bump + varlık sorgusu

    // Yan etki yok: eşleşmeyen metrik başka görevi artırmadı.
    expect((await satirlar(USER))[0]?.progress).toBe(1);
  });

  it('SÖZLEŞME: kullanıcı bugün uygulamayı HİÇ açmadıysa olay boşa GİTMEZ', async () => {
    await questYarat('q_soguk', { target: 5 });

    // USER_COLD için ne getQuestHome ne de önceki bir tick koştu: atama YOK.
    expect(await prisma.userQuestAssignment.count({ where: { userId: USER_COLD } })).toBe(0);

    sifirla();
    await tickQuest(USER_COLD, 'OMEGATSU_COMPLETE', 1, T0);
    const o = donmus();

    // Atama yaratıldı VE olay kaydedildi — iyimser sıra bu sözleşmeyi bozamaz.
    expect((await satirlar(USER_COLD))[0]?.progress).toBe(1);
    // Soğuk yol tanım okumasını + createMany'yi hâlâ ödüyor: GÜNDE BİR KEZ.
    expect(o.defFindMany).toBe(1);
    expect(o.atamaCreateMany).toBe(1);

    await prisma.userQuestAssignment.deleteMany({ where: { userId: USER_COLD } });
  });

  /**
   * 🔴 ÖLÜ YAZMA — 2026-08-23'te bu nöbet yazılırken YAKALANDI.
   *
   * Tamamlanma damgası elle yazılmış `$executeRaw` ile atılıyordu:
   *     WHERE "userId"=$1 AND "dayKeyUtc"=$2 AND "completedAt" IS NULL
   *       AND "progress" >= "target"
   * `dayKeyUtc` kolonu `timestamp without time zone`; Prisma ham sorguda JS
   * `Date`i `timestamptz` gönderiyor. Karşılaştırma oturumun TIME ZONE'una
   * göre kayıyor ve **hiçbir satırla eşleşmiyor**. Yerel ölçüm (TZ =
   * Europe/Istanbul): aynı UPDATE 0 satır; `dayKeyUtc` koşulu çıkarılınca 1
   * satır; `::timestamp` cast'i de kurtarmıyor.
   *
   * Kusur oyuncuya yansımıyordu (getQuestHome `progress >= target` ile de
   * türetiyor, claimQuest `completedAt ?? now` ile telafi ediyor) — yani her
   * oyun olayında HİÇBİR ŞEY YAPMAYAN bir yazma koşuyordu. Sunucu TZ'i UTC
   * olsaydı çalışırdı: ortama bağlı, sessiz bir kırık.
   *
   * Bu test damganın GERÇEKTEN düştüğünü VE seçici olduğunu çiviler.
   */
  it('🔴 ÖLÜ YAZMA: hedefi AŞAN atama damgalanır, ALTINDA kalan damgalanmaz', async () => {
    await questYarat('q_biten', { code: 'q_biten', target: 1 });
    await questYarat('q_suren', { code: 'q_suren', target: 5 });

    await tickQuest(USER, 'OMEGATSU_COMPLETE', 1, T0);

    const rows = await satirlar(USER);
    // Vakum: iki atama da gerçekten var ve ikisi de arttı.
    expect(rows.map(r => r.target)).toEqual([1, 5]);
    expect(rows.map(r => r.progress)).toEqual([1, 1]);

    // Hedefe ULAŞAN damgalandı...
    expect(rows.find(r => r.target === 1)?.completedAt).not.toBeNull();
    // ...ALTINDA kalan damgalanmadı (koşul gerçekten uygulanıyor).
    expect(rows.find(r => r.target === 5)?.completedAt).toBeNull();
  });
});
