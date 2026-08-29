/**
 * 🔴 K-15(a,b) · MERGEFALL: AYNI KOŞU İÇİN P1X İKİ KEZ BASILIYORDU
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `finishMergefall` durumu `findUnique` ile OKUYOR, `update`i **koşulsuz**
 * yazıyordu. READ COMMITTED'da iki eşzamanlı `POST …/finish` **ikisi de**
 * satırı `ACTIVE` görür, ikisi de yazımı geçer, ikisi de `depositFunds`
 * çağırır ⇒ **aynı koşu iki kez ödenir**. İstemcinin tek yapması gereken
 * isteği paralel iki kez atmaktı.
 *
 * ⚠ Ve ödül fasadın DIŞINDAN gidiyordu: `applyMutation` yok, `idempotencyKey`
 * yok, `EconomyMutation` audit satırı yok ⇒ çift mint gerçekleşse **defterde
 * izi bile kalmazdı**.
 *
 * ═══ MARUZİYET ÖLÇÜLDÜ (2026-08-29, prod salt-okur) ═════════════════════
 * `PHOTON_ENABLED` **açık, %100** ⇒ uç ulaşılabilir. Ama `Mergefall` koşusu
 * **0**, `MERGEFALL_FINISH` defter satırı **0** ⇒ delik canlıydı, **henüz
 * kullanılmamıştı** (iOS `/photon`u çağırmıyor). Sayı dramatize edilmiyor.
 *
 * ═══ 🔴 BU NÖBETİN KAPSAMADIĞI — YAZILI ═════════════════════════════════
 * Skor hâlâ İSTEMCİDEN geliyor (`submitMergefallScore` `tier` alıyor, çağrı
 * sayısı sınırsız). Çift mint kapandı; **keyfi skor** yolu AÇIK ve kapanması
 * sunucu-otoriter skorlama ister — bir yeniden tasarım (deponun kendi kaydı:
 * `app.ts` *"re-enable için sunucu-otoriter skorlama ÖN KOŞULDUR"*).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  createMergefall,
  submitMergefallScore,
  finishMergefall,
} from '../../src/features/photon/mergefall/mergefall.service';

let oyuncu = '';
/**
 * ⚠ YABANCI GERÇEK BİR OYUNCU OLMAK ZORUNDA — ve bu, bir MUTASYONUN
 * yakaladığı kusur (2026-08-29). İlk yazımda var olmayan bir kimlik
 * ('baska-oyuncu-yok') kullanmıştım; sahiplenmeden `userId` koşulunu söken
 * mutasyon **YEŞİL KALDI**, çünkü test yine kırmızı dönüyordu ama SEBEBİ
 * yetki değil "MemoryCore bulunamadı"ydı. Yani nöbet DOĞRU SONUCU YANLIŞ
 * SEBEPLE ölçüyordu ([[feedback_mutasyon_yesil_kalirsa]]).
 */
let yabanci = '';

/** ⚠ Bakiye HAVUZDAN okunur — `MemoryCore.p1xBalance` ayrı bir alandır. */
async function bakiye(): Promise<number> {
  const mc = await prisma.memoryCore.findFirstOrThrow({
    where: { userId: oyuncu },
    select: { id: true },
  });
  const pb = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    select: { p1xBalance: true },
  });
  return Number(pb?.p1xBalance ?? 0);
}

async function kosuKur(): Promise<string> {
  await prisma.mergefall.deleteMany({ where: { userId: oyuncu } });
  const kosu = await createMergefall({ userId: oyuncu });
  await submitMergefallScore({ mergefallId: kosu.id, userId: oyuncu, tier: 'TIER_5' });
  return kosu.id;
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  // ⚠ ÖN KOŞUL VARSAYILMAZ, KURULUR: seed `MemoryCore` yaratmıyor (ölçüldü —
  // ilk iki yazımda nöbet "bakiye okunamadı" diye düştü, yani DOĞRU OLMAYAN
  // bir sebeple kırmızıydı). Çekirdek burada doğar; test kendi fixture'ının
  // sahibi olur.
  const u = await prisma.user.findFirstOrThrow({ select: { id: true } });
  oyuncu = u.id;
  const cekirdek = await prisma.memoryCore.upsert({
    where: { userId: oyuncu },
    update: {},
    create: { userId: oyuncu },
  });
  await prisma.memoryCorePoolBalance.upsert({
    where: { memoryCoreId_pool: { memoryCoreId: cekirdek.id, pool: 'MAIN' } },
    update: {},
    create: { memoryCoreId: cekirdek.id, pool: 'MAIN' },
  });

  // Yabancı: gerçek kullanıcı + gerçek çekirdek. Böylece reddin sebebi
  // YALNIZ yetki olabilir.
  yabanci = `mfyabanci${Date.now()}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id: yabanci,
      username: yabanci.toLowerCase(),
      email: `${yabanci.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  const yc = await prisma.memoryCore.create({ data: { userId: yabanci } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: yc.id, pool: 'MAIN' },
  });
  // Oyun satırı fixture'da doğar: seed `Game` kurmuyor (emsal:
  // `tests/photon/otoriter-odul.test.ts`).
  await prisma.game.upsert({
    where: { gameCode: 'TEST_MERGEFALL' },
    update: {},
    create: {
      name: 'Test MergeFall',
      slug: 'mergefall',
      description: 'K-15 fixture',
      status: 'ACTIVE',
      icon: 'https://example.com/i.png',
      gameCode: 'TEST_MERGEFALL',
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-15 · mergefall bitişi tek kez öder', () => {
  it('🔴 VAKUM KORUMASI: tek bitiş GERÇEKTEN ödüyor', async () => {
    // Bu olmadan "ikinci kez ödemedi" iddiası boşluğa bakar.
    const id = await kosuKur();
    const once = await bakiye();

    const sonuc = await finishMergefall({ mergefallId: id, userId: oyuncu });

    expect(sonuc.status).toBe('FINISHED');
    expect(Number(sonuc.score)).toBe(16); // TIER_5
    expect((await bakiye()) - once).toBe(16);
  }, 120000);

  it('🔴 ASIL İDDİA: İKİNCİ BİTİŞ ÖDEMEZ (409) — para kıpırdamaz', async () => {
    const id = await kosuKur();
    await finishMergefall({ mergefallId: id, userId: oyuncu });
    const arada = await bakiye();

    await expect(finishMergefall({ mergefallId: id, userId: oyuncu })).rejects.toThrow(
      /already finished|MERGEFALL_RACE/i,
    );

    expect(await bakiye()).toBe(arada);
  }, 120000);

  it('🔴 EŞZAMANLI İKİ BİTİŞ — toplam ödeme TEK sefer', async () => {
    const id = await kosuKur();
    const once = await bakiye();

    const sonuclar = await Promise.allSettled([
      finishMergefall({ mergefallId: id, userId: oyuncu }),
      finishMergefall({ mergefallId: id, userId: oyuncu }),
    ]);

    expect(sonuclar.filter(r => r.status === 'fulfilled').length).toBe(1);
    expect((await bakiye()) - once).toBe(16); // 32 DEĞİL
  }, 120000);

  it('🔴 ÖDÜL ARTIK DEFTERE DÜŞÜYOR — çift mint olsa bile izi kalır', async () => {
    // Eski hâlde `depositFunds` doğrudan çağrılıyordu: `EconomyMutation`
    // satırı YOKTU, yani sonradan tespit/geri alma yolu da yoktu.
    const id = await kosuKur();
    await finishMergefall({ mergefallId: id, userId: oyuncu });

    const satir = await prisma.economyMutation.findFirst({
      where: { idempotencyKey: `mergefall:${id}` },
    });
    expect(satir).toBeTruthy();
    expect(satir?.kind).toBe('MINIGAME_REWARD');
  }, 120000);

  it('🔴 YABANCI BİTİREMEZ — 403, ve koşu ACTIVE kalır', async () => {
    const id = await kosuKur();
    // ⚠ Sebep DARALTILDI: yalnız `Forbidden`. Gevşek desen ("not found" da
    // kabul) bir mutasyonu kaçırmıştı — yabancı var olmayınca hata yetkiden
    // değil eksik çekirdekten geliyordu.
    await expect(finishMergefall({ mergefallId: id, userId: yabanci })).rejects.toThrow(
      /Forbidden/,
    );

    const g = await prisma.mergefall.findUniqueOrThrow({ where: { id } });
    expect(g.status).toBe('ACTIVE'); // sahiplenme yabancıya YAZILMADI
  }, 120000);
});
