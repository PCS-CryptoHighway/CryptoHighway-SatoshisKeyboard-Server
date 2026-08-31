import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { __processLeaderboardRewardsForTest } from '../../src/workers/lfa-leaderboard-reward.worker';
import { resolvePeriodDates } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * 🔴 LFA SIRALAMA ÖDÜLÜ — ÜÇ KUSUR TEK YERDEYDİ (2026-08-19, denetim 3/3 × 2)
 *
 * Bu worker LFA ödüllerinin **TEK** yolu: `scheduler.ts` LFA'yı DB tabanlı
 * servisin dışında bırakıyor (`if (board === 'lfa') continue;`). Yani o
 * servisin disiplini (dağıtım defteri · başarısız listesi · kısmi durum)
 * buraya hiç uğramamıştı.
 *
 * ── 1 · HATA YUTULUYORDU
 * `grantRewardItem` `Promise<void>` dönüyordu ve `catch` hatayı yutuyordu;
 * çağıran `rewarded++`ı KOŞULSUZ yapıyordu. 80 grant'ın 80'i de patlasa log
 * *"Daily rewards distributed to 80 players"* diyordu. **Log yalan söylüyordu.**
 *
 * ── 2 · KANIT YOK EDİLİYORDU
 * `redisClient.del(leaderboardKey)` her hâlükârda koşuyordu. Kimse ödül almasa
 * bile o günün sıralaması geri dönülemez biçimde siliniyor, ve bu yolda bir
 * defter kaydı da yazılmadığı için *"kim ne aldı"* sorusunun cevabı hiçbir
 * yerde kalmıyordu.
 *
 * ── 3 · İDEMPOTENT DEĞİLDİ
 * Tek "işlendi" işareti `del` çağrısının KENDİSİYDİ ve grant'lardan SONRA,
 * korumasız koşuyordu. Redis bir saniyeliğine düşerse zset dünkü üyeleri
 * taşımaya devam eder ve ertesi gece AYNI top-100'e İKİNCİ kez ödül verilir.
 * `userItem.upsert` + `increment: 1` her koşuda bir tane daha ekler; hiçbir
 * idempotency çapası (`applyMutationTx`/`idempotencyKey`) kullanılmıyordu.
 * PM2 bu süreci rutin yeniden başlatıyor (`max_memory_restart: '250M'`).
 *
 * ÇİVİLENEN: defter `del`den ÖNCE yazılır · sayaç GERÇEKLEŞENİ sayar ·
 * hiçbir şey teslim edilemediyse sıralama KORUNUR.
 */

const KEY = 'lfa:leaderboard:test-daily';
const SIMDI = new Date('2026-08-19T00:00:04.000Z');
const KAZANANLAR = ['lfaRw1', 'lfaRw2', 'lfaRw3'];

/**
 * Ödüllendirilebilir item — zorunlu alanlar ŞEMADAN okundu (`model Item`
 * sınırına kadar). İlk yazımda `imageUrl` ve `description` eksikti ve test
 * çalışma zamanında patladı: şemayı GÖZDEN geçirmek yetmiyor, sınırına kadar
 * OKUMAK gerekiyor.
 */
const odulItem = (kod: string, ad: string) => ({
  itemCode: kod,
  name: ad,
  imageUrl: `https://example.test/${kod}.png`,
  description: `${ad} — test reward item`,
  status: 'ACTIVE',
  consumable: false,
});

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

/** Zset'i kurar — üye biçimi worker'ın beklediği gibi `…:<userId>`. */
async function siralamaKur(ids: string[]) {
  await redisClient.del(KEY);
  for (let i = 0; i < ids.length; i++) {
    await redisClient.zAdd(KEY, [{ score: 0, value: `${String(i).padStart(3, '0')}:${ids[i]}` }]);
  }
}

async function defterSatiri() {
  const { periodType, periodStart } = resolvePeriodDates(
    'DAILY',
    new Date(SIMDI.getTime() - 24 * 60 * 60 * 1000),
  );
  return prisma.leaderboardRewardDistribution.findUnique({
    where: {
      leaderboardId_periodType_periodStart: {
        leaderboardId: 'lfa',
        periodType,
        periodStart,
      },
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  if (!redisClient.isOpen) await redisClient.connect();
  for (const id of KAZANANLAR) await kullanici(id);
}, 60000);

afterAll(async () => {
  // ⚠ Global teardown istemciyi ZATEN kapatıyor olabilir; kapalı istemciye
  // komut göndermek süiti "failed to run" yapıyordu — testler yeşilken.
  // Yeşil görünen bir sonucun altındaki hata, hatanın en pahalı biçimidir.
  if (redisClient.isOpen) await redisClient.del(KEY).catch(() => undefined);
});

beforeEach(async () => {
  await prisma.leaderboardRewardDistribution.deleteMany({ where: { leaderboardId: 'lfa' } });
  await prisma.userItem.deleteMany({ where: { userId: { in: KAZANANLAR } } });
});

describe('LFA sıralama ödülü — defter + idempotency + kanıt', () => {
  it('🔴 HİÇBİR ödül verilemezse SIRALAMA SİLİNMEZ ve dönem FAILED yazılır', async () => {
    // Gerçek başarısızlık yolu: katalogda ödüllendirilebilir item YOK
    // (`items.length === 0` → grant false döner). Eski kodda bu sessizdi,
    // sayaç yine de artıyor ve zset siliniyordu.
    await prisma.item.deleteMany({});
    await siralamaKur(KAZANANLAR);

    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(r.status).toBe('FAILED');
    expect(r.rewarded).toBe(0);
    expect(r.failed).toBe(KAZANANLAR.length);
    // 🔴 ASIL ÇİVİ: kanıt duruyor.
    expect(r.reset).toBe(false);
    expect(await redisClient.exists(KEY)).toBe(1);
    // Defter FAILED — yani bir sonraki koşu YENİDEN DENER.
    expect((await defterSatiri())?.status).toBe('FAILED');
  });

  it('🔴 AYNI DÖNEM İKİNCİ KEZ İŞLENMEZ — çift ödül engellenir', async () => {
    await prisma.item.deleteMany({});
    await prisma.item.create({
      data: odulItem('LFA_RW_TEST', 'Rw Test'),
    });
    await siralamaKur(KAZANANLAR);

    const ilk = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);
    expect(ilk.status).toBe('COMPLETED');
    expect(ilk.rewarded).toBe(KAZANANLAR.length);

    const adet1 = await prisma.userItem.aggregate({
      where: { userId: { in: KAZANANLAR } },
      _sum: { quantity: true },
    });
    expect(adet1._sum.quantity).toBe(KAZANANLAR.length);

    // `del` düşmüş gibi zset'i geri koy — eski kodun çift dağıtım senaryosu.
    await siralamaKur(KAZANANLAR);
    const ikinci = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(ikinci.status).toBe('SKIPPED');
    const adet2 = await prisma.userItem.aggregate({
      where: { userId: { in: KAZANANLAR } },
      _sum: { quantity: true },
    });
    // ESKİ HÂLDE BURASI 6 OLURDU (upsert increment her koşuda bir daha ekler).
    expect(adet2._sum.quantity).toBe(KAZANANLAR.length);
  });

  it('SAĞLAM turda defter COMPLETED + sıralama sıfırlanır (yanlış alarm yok)', async () => {
    await prisma.item.deleteMany({});
    await prisma.item.create({
      data: odulItem('LFA_RW_TEST2', 'Rw Test 2'),
    });
    await siralamaKur(KAZANANLAR);

    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(r.status).toBe('COMPLETED');
    expect(r.reset).toBe(true);
    expect(await redisClient.exists(KEY)).toBe(0);
    const d = await defterSatiri();
    expect(d?.status).toBe('COMPLETED');
    // Defter KİMİN alamadığını da taşır — "kim ne aldı" sorusu cevaplanabilir.
    expect((d?.meta as any)?.rewarded).toBe(KAZANANLAR.length);
    expect((d?.meta as any)?.failedUserIds).toEqual([]);
  });

  /**
   * 🪞 BU İDDİA TERSİNE ÇEVRİLDİ (2026-08-31) — VE GEVŞETİLEREK DEĞİL,
   * DAHA DOĞRU YAPILARAK.
   *
   * Eski hâli *"BOŞ sıralamada defter YAZILMAZ"* diyordu ve o gün doğruydu:
   * kodun davranışını çiviliyordu. Ama bir MÜHÜR değildi — hiçbir gerekçe
   * taşımıyordu, yalnız var olanı sabitliyordu ([[feedback_karar_kaydi_once]]:
   * mühürlü karar gerekçesiyle yazılır; gerekçesiz iddia bir hükm değildir).
   *
   * 🔬 CANLI ÖLÇÜM ONU ÇÜRÜTTÜ: prod defterinde LFA GÜNLÜK'ün **2026-08-30
   * satırı hiç yoktu**. 08-29 var, 08-31'de yalnız HAFTALIK var, arada boşluk.
   * O boşluğu *"dağıtım asılı kaldı, ödüller kayboldu"* diye okudum ve
   * **yanıldım** — sebep basitti: Reader'ın iki hesabı da flaglenmişti,
   * skorlar tahtaya yazılmadı, tahta boş kaldı, worker `return` etti.
   *
   * ⇒ Satırın YOKLUĞU iki farklı gerçeği aynı şekle sokuyor: *"koşmadı"*
   * ve *"koştu ama boştu"* ([[feedback_yokluk_iddiasi]]). Boş tahta bir
   * BAŞARISIZLIK değil bir SONUÇTUR ve deftere öyle yazılır.
   *
   * ⚠ VE BU BİR İKİZ HİZALAMASIDIR: `leaderboard.reward.service.ts` (DB
   * tabanlı yol) aynı turda tam bu satırı yazacak biçimde düzeltilmişti.
   * İki yolun defteri farklı konuşursa "bu dönem işlendi mi" sorusunun
   * cevabı hangi tahtaya baktığına göre değişir ([[feedback_ikiz_ekran]]).
   */
  it('🔴 BOŞ sıralamada defter SKIPPED_NO_DATA yazar — yokluk bir cevap değildir', async () => {
    await redisClient.del(KEY);
    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);
    expect(r.status).toBe('EMPTY');

    const d = await defterSatiri();
    expect(d).not.toBeNull(); // ⬅ eski iddia burada `toBeNull()` idi
    expect(d?.status).toBe('SKIPPED_NO_DATA');
    expect((d?.meta as any)?.reason).toBe('leaderboard_empty');
    // Sıfır ödül verildi — ve bu meta'da AÇIKÇA yazılı, çıkarım gerektirmiyor.
    expect((d?.meta as any)?.rewarded).toBe(0);
  });

  /**
   * 🔴 VAKUM KORUMASI — bu testin İLK koşması gerekiyordu ama sonda duruyor
   * çünkü yukarıdaki iddia onu zaten kapsıyor: `SKIPPED_NO_DATA` yazılıyorsa
   * kod o dala GERÇEKTEN giriyor demektir. Buradaki soru başka: boş tahtada
   * **hiçbir şey SİLİNMEDİ ve hiçbir ödül DAĞITILMADI** mı?
   *
   * Defter satırı yazmaya başlamak, yanlışlıkla `del`/`grant` yolunu da
   * açmış olabilirdi — iddia edilmeyen her davranış sessizce değişebilir.
   */
  it('🔒 BOŞ tahtada hiçbir şey silinmez ve hiçbir ödül dağıtılmaz', async () => {
    await prisma.item.deleteMany({});
    await prisma.item.create({ data: odulItem('LFA_RW_TEST3', 'Rw Test 3') });
    await redisClient.del(KEY);
    // Anahtar YOK: `exists` 0 olmalı ve öyle KALMALI (silinecek bir şey yok).
    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(r.reset).toBe(false);
    expect(r.rewarded).toBe(0);
    const dagitilan = await prisma.userItem.aggregate({
      _sum: { quantity: true },
      where: { userId: { in: KAZANANLAR } },
    });
    expect(dagitilan._sum.quantity ?? 0).toBe(0);
  });

  /**
   * 🔴🔴 BU TESTİN SEBEBİ BİR MUTASYONUN YEŞİL KALMASIYDI — ve teşhis
   * kayıtlı sıraya göre yapıldı ([[feedback_mutasyon_yesil_kalirsa]]).
   *
   * "Boş tahtada anahtarı sil" mutasyonu testi KIRMADI. Üç sebepten hangisi?
   * Cevap dördüncüsüydü: **mutasyon ANLAMSIZDI.** Boş tahta demek Redis'te
   * o anahtarın hiç var olmaması demek (zset son üyesi gidince silinir);
   * olmayan bir anahtarı silmek no-op'tur. Yani o mutasyon davranışı
   * değiştiremez ⇒ kırmaması bir zayıflık değil, mutasyonun kendi kusuru.
   *
   * ⇒ Onun yerine GERÇEK tehdit çivilendi ve bu tehdit yalnız düzeltme
   * indiği için VAR: defter satırı yazılmaya başlayınca idempotency çapası
   * (`defter.status !== 'FAILED'`) o dönemi kilitler.
   *
   * 🔬 NEDEN ÖNEMLİ — somut zarar senaryosu: `lfa:leaderboard:daily`
   * anahtarı GÜNLER ARASINDA PAYLAŞILIR (her gece `del` ile sıfırlanır).
   * 00:00'da tahta boşsa ve o dönem deftere YAZILMAZSA, gün içinde elle
   * (ya da bir yeniden başlatmayla) tetiklenen ikinci bir koşum artık
   * **BUGÜNÜN skorlarını DÜNÜN dönemi diye ödüllendirir.** Yani düzeltme
   * yalnız defteri dürüstleştirmiyor, bir YANLIŞ ÖDÜL kapısını da kapatıyor.
   */
  it('🔴 BOŞ yazıldıktan SONRA aynı dönem yeniden ödüllendirilemez', async () => {
    await prisma.item.deleteMany({});
    await prisma.item.create({ data: odulItem('LFA_RW_TEST4', 'Rw Test 4') });

    // 1. koşu: tahta boş → SKIPPED_NO_DATA yazılır.
    await redisClient.del(KEY);
    const bir = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);
    expect(bir.status).toBe('EMPTY');

    // 2. koşu: tahta ARTIK DOLU (yeni günün skorları) ama dönem KAPALI.
    await siralamaKur(KAZANANLAR);
    const iki = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(iki.status).toBe('SKIPPED');
    expect(iki.rewarded).toBe(0);
    // Hiç kimse ödül almadı — yanlış dönemin ödülü dağıtılmadı.
    const dagitilan = await prisma.userItem.aggregate({
      _sum: { quantity: true },
      where: { userId: { in: KAZANANLAR } },
    });
    expect(dagitilan._sum.quantity ?? 0).toBe(0);
    // Ve YENİ günün sıralaması KORUNDU (silinmedi).
    expect(await redisClient.exists(KEY)).toBe(1);
  });

  /**
   * 🔴 ÜÇÜNCÜ SESSİZ ÇIKIŞ: kritik hata dalı da deftere hiçbir şey
   * yazmıyordu. Yani ÇÖKEREK geçen bir dönemin bıraktığı iz, boş bir
   * tahtanınkiyle (hiçbiri) AYNIYDI — iki farklı arıza, tek şekil.
   *
   * ⚠ Ve `FAILED` yazılması ŞART: idempotency çapası
   * (`defter.status !== 'FAILED'`) tam olarak o satırı yeniden denenebilir
   * sayar. `SKIPPED_NO_DATA` yazılsaydı çöken dönem sonsuza dek kilitlenirdi.
   */
  it('🔴 KRİTİK HATADA defter FAILED yazar — çöken dönem izsiz kalmaz', async () => {
    await siralamaKur(KAZANANLAR);
    const orijinal = prisma.leaderboardRewardConfig;
    // Dağıtımın ortasındaki bir çağrıyı patlatmak yerine, kritik dalın
    // KENDİSİNİ tetikliyoruz: `getExcludedRewardUserIds` yolunu bozarak
    // değil, doğrudan Redis okumasını patlatarak — çünkü hedeflenen dal
    // `try`nin tamamını saran `catch`tir.
    const okuOrijinal = redisClient.zRangeByLex.bind(redisClient);
    (redisClient as any).zRangeByLex = async () => {
      throw new Error('TEST: redis okuması çöktü');
    };
    try {
      const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);
      expect(r.status).toBe('FAILED');
      const d = await defterSatiri();
      expect(d).not.toBeNull();
      expect(d?.status).toBe('FAILED');
      expect((d?.meta as any)?.reason).toBe('critical_error');
      // Kanıt korunur: sıralama anahtarı SİLİNMEZ.
      expect(await redisClient.exists(KEY)).toBe(1);
    } finally {
      (redisClient as any).zRangeByLex = okuOrijinal;
      void orijinal;
    }
  });
});
