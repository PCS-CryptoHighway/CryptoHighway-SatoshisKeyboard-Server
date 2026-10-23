import { readFileSync } from 'fs';
import { join } from 'path';
/**
 * SEZON DEVRİ — BAŞARISIZLIK DALI (2026-08-17, devre 49 saat kala).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `processSeasonRollover` mutlu yolda test edilmiş (`season.test.ts`) ama
 * **hata dalı hiç sınanmamıştı** — ve devir gecesinin gerçek riski orada:
 *
 *   1. İş bütün gövdeyi tek bir `try/catch` içinde koşuyor ve hatayı YUTUYOR
 *      (`logger.error` + sessiz dönüş). Bir DB hatasında iş "koştu" görünür,
 *      Sezon 1 ACTIVE kalır, Sezon 2 hiç açılmaz ve **kimse haberdar olmaz.**
 *   2. İki `updateMany` AYRI: ilki başarılı olup ikincisi düşerse
 *      **HİÇ SEZON KALMAZ** (biri ENDED, diğeri hâlâ SCHEDULED) → kataloğun
 *      TEK TEKRARLANAN GELİR HATTI kararır.
 *
 * Sezon 1 bir kez zaten sessizce kapandı (61 ilerleme, **0 premium satış**).
 * Aynı sınıfın ikinci kez, üstelik gözetimsiz bir cron'da yaşanması kabul
 * edilemez. Planın kendi kuralı: *"para hareket ettiren her gözetimsiz işin
 * (a) idempotent olduğu kanıtlanır, (b) başarısızlıkta kısmi dağıtım
 * bırakmadığı mutasyon testiyle çivilenir."* Bu dosya (b)'dir.
 *
 * ✅ VE DÜZELTME AYNI GÜN İNDİ — ERTELEME GEREKÇEM ÇÜRÜDÜ:
 * İlk yazımda "yutma düzeltilsin" ayrı karara bırakılmıştı; gerekçem
 * *"scheduler çağrıyı `void` ile atıyor, fırlatmak yakalanmamış reddedilme
 * üretebilir"* idi. ÖLÇÜM ÇÜRÜTTÜ: `scheduler.ts` çağrıyı ZATEN `await` +
 * KENDİ `try/catch`i ile sarıyor (`cron:season.rollover.failed`). Süreç
 * riski YOKTU; üstelik iki catch üst üste olduğu için o log satırı
 * ULAŞILAMAZDI. Yutma kalktı → dıştaki catch CANLANDI.
 *
 * Bu dosyanın testleri de o yüzden yeniden yazıldı: artık "hata yutuluyor"
 * DEĞİL "hata GÖRÜNÜYOR" çivileniyor.
 */
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { processSeasonRollover } from '../../src/jobs/season-rollover.job';

const KOD_ESKI = 'rbf_eski_sezon';
const KOD_YENI = 'rbf_yeni_sezon';
const SIMDI = new Date('2026-08-20T00:00:00Z');

async function temizle() {
  await prisma.seasonDefinition.deleteMany({
    where: { code: { in: [KOD_ESKI, KOD_YENI] } },
  });
}

/**
 * Bu dosyanın dünyası: yalnız `KOD_ESKI` + `KOD_YENI` (Blok 405). `processSeasonRollover` bütün tabloya bakar
 * ve yazar; test DB'si tam süitte paralel süitlerle paylaşılır (ör. `bos-pack`ın SCHEDULED sezonu). İşin
 * `seasonDefinition` okuma/yazmaları bu dosyanın kodlarıyla sınırlanır: iş mantığı aynen koşar, yabancı satır
 * ne sonucu değiştirir ne de işten etkilenir (İ1). Ürün kodu değişmez.
 */
type SezonDelegesi = Record<'updateMany' | 'count' | 'findMany', (a?: { where?: object }) => Promise<unknown>>;
const sezonDelegesi = prisma.seasonDefinition as unknown as SezonDelegesi;
const asil = { updateMany: sezonDelegesi.updateMany, count: sezonDelegesi.count, findMany: sezonDelegesi.findMany };
const kendiDunyasi = (a: { where?: object } = {}) => ({
  ...a,
  where: { AND: [a.where ?? {}, { code: { in: [KOD_ESKI, KOD_YENI] } }] },
});
beforeAll(() => {
  for (const ad of ['updateMany', 'count', 'findMany'] as const) {
    sezonDelegesi[ad] = a => asil[ad].call(prisma.seasonDefinition, kendiDunyasi(a));
  }
});
afterAll(() => {
  Object.assign(sezonDelegesi, asil);
});

/**
 * 🔴 ORTAM ÖN KOŞULU (2026-08-23) — "boşluk SÜRESİZ mi SÜRELİ mi" iddiası
 * global bir sorguya dayanır.
 *
 * `processSeasonRollover` bütün `SeasonDefinition` tablosuna bakar, yalnız bu
 * dosyanın fixture'larına değil. Yani BAŞKA bir süitin bıraktığı tek bir
 * SCHEDULED sezon, "ardıl HİÇ YOK" senaryosunu sessizce "ardıl var, penceresi
 * açılmamış"a çevirir ve test *devir mantığı bozuk* diye kırılır — oysa bozuk
 * olan ORTAMDIR.
 *
 * Bu fiilen yaşandı: aynı test aynı kodla kırılıp geçti, tek değişen DB'nin o
 * anki içeriğiydi, ve kırmızıyken deploy kapısını tetikledi ("13 > taban 11 —
 * REGRESYONDUR"). *Kararsız test bir sinyaldir* ([[feedback-flaky-test-is-signal]]):
 * burada sakladığı şey bir yarış değil, testler arası sızıntıydı.
 *
 * Çözüm sessizce atlamak DEĞİL — o, nöbeti vakuma çevirirdi. Ön koşul ölçülür
 * ve ihlal edilirse SEBEBİYLE söylenir.
 *
 * Blok 405 (2026-10-23): ölçülen ön koşul tam süitte yine kırıldı (`bos-pack`
 * artığı `bp…-season`; eşli 4/5). Artık ön koşul ÖLÇÜLMEZ, KURULUR: işin
 * gördüğü dünya bu dosyanın iki koduyla sınırlı (`kendiDunyasi`, yukarıda).
 * Vakum değil: İ1 iki yabancı satırı bilerek kurar ve sonucun da yabancıların
 * da değişmediğini ölçer.
 */

async function kur() {
  await temizle();
  await prisma.seasonDefinition.create({
    data: {
      code: KOD_ESKI,
      title: 'Biten',
      status: 'ACTIVE',
      active: true,
      startsAt: new Date('2026-07-01T00:00:00Z'),
      endsAt: new Date('2026-08-19T21:13:02Z'), // gerçek devir anı
    },
  });
  await prisma.seasonDefinition.create({
    data: {
      code: KOD_YENI,
      title: 'Başlayan',
      status: 'SCHEDULED',
      active: true,
      startsAt: new Date('2026-08-19T21:13:02Z'), // ZİNCİRLİ: boşluk yok
      endsAt: new Date('2026-10-01T00:00:00Z'),
    },
  });
}

const oku = async (code: string) =>
  prisma.seasonDefinition.findUnique({ where: { code }, select: { status: true, active: true } });

beforeEach(kur);
afterAll(async () => {
  await temizle();
  await prisma.$disconnect();
});

describe('Sezon devri — başarısızlık ve tekrar', () => {
  it('MUTLU YOL: eski ENDED, yeni ACTIVE — ve BOŞLUK YOK', async () => {
    await processSeasonRollover(SIMDI);
    expect((await oku(KOD_ESKI))?.status).toBe('ENDED');
    const yeni = await oku(KOD_YENI);
    expect(yeni?.status).toBe('ACTIVE');
    // `active` bayrağı ADMIN kararıdır — rollover ona DOKUNMAZ. Sezon 2
    // prod'da 2026-08-16'da açıldı; iş onu geri kapatmamalı.
    expect(yeni?.active).toBe(true);
  });

  it('İDEMPOTENT: iki kez koşmak bir kez koşmakla AYNI', async () => {
    await processSeasonRollover(SIMDI);
    await processSeasonRollover(SIMDI);
    expect((await oku(KOD_ESKI))?.status).toBe('ENDED');
    expect((await oku(KOD_YENI))?.status).toBe('ACTIVE');
  });

  it('DEVİRDEN ÖNCE koşarsa HİÇBİR ŞEY değişmez (erken tetik zararsız)', async () => {
    await processSeasonRollover(new Date('2026-08-19T21:13:01Z'));
    expect((await oku(KOD_ESKI))?.status).toBe('ACTIVE');
    expect((await oku(KOD_YENI))?.status).toBe('SCHEDULED');
  });

  it('GECİKMELİ koşu telafi eder — cron kaçarsa sonraki tur toparlar', async () => {
    // Sunucu devir anında kapalıysa ilk tur kaçar. Bir sonraki tur (örn.
    // altı saat sonra) aynı sonucu vermeli; "kaçan devir" kalıcı olamaz.
    await processSeasonRollover(new Date('2026-08-20T06:00:00Z'));
    expect((await oku(KOD_ESKI))?.status).toBe('ENDED');
    expect((await oku(KOD_YENI))?.status).toBe('ACTIVE');
  });

  it('✅ HATA GÖRÜNÜR — iş FIRLATIR, scheduler yakalar ve loglar', async () => {
    const orijinal = prisma.seasonDefinition.updateMany;
    (prisma.seasonDefinition as unknown as { updateMany: unknown }).updateMany = jest
      .fn()
      .mockRejectedValue(new Error('db connection lost'));

    // Eskiden `resolves.toBeUndefined()` idi: cron için "hata yok" gibi
    // görünüyordu ve devir sessizce olmuyordu. Artık fırlatıyor →
    // `scheduler.ts`in KENDİ catch'i `cron:season.rollover.failed` yazıyor
    // (o log satırı yazılmıştı ama ULAŞILAMIYORDU — canlandı).
    await expect(processSeasonRollover(SIMDI)).rejects.toThrow('db connection lost');

    (prisma.seasonDefinition as unknown as { updateMany: unknown }).updateMany = orijinal;

    // Durum yine değişmemiş — ama artık BUNU BİLİYORUZ.
    expect((await oku(KOD_ESKI))?.status).toBe('ACTIVE');
    expect((await oku(KOD_YENI))?.status).toBe('SCHEDULED');
  });

  it('🔴 BOŞLUK ALARMI: sezon kapandı ama ardıl AÇILMADIYSA logger.error yazar', async () => {
    // Bu, HATA OLMADAN da oluşabilen bir durum: ardıl sezon seed'lenmemişse
    // devir "başarılı" biter ve Highway Pass sessizce kararır. `throw` bunu
    // yakalamaz — DURUM denetlenmeli. Sezon 1'in sessiz sıfırı tam bu şekildi.
    await prisma.seasonDefinition.delete({ where: { code: KOD_YENI } });

    // ÖN KOŞUL ("ardıl HİÇ YOK"): işin dünyası bu dosyanın iki kodu (`kendiDunyasi`, Blok 405); yabancı
    // SCHEDULED satırların bu senaryoyu bozamadığını İ1 ölçer.

    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);

    await processSeasonRollover(SIMDI);

    // ⚠ `logger.error` bu repoda TEK argüman alıyor (winston sarmalayıcı:
    // `(infoObject: object)`); mesaj ilk argümanın İÇİNDE. İlk yazımda iki
    // argümanlı varsaydım ve süit "Tests: 0" ile HİÇ KOŞMADI — TS hatası
    // dosyayı komple düşürdü. Sessiz kayıp: yeşil de değil kırmızı da değil.
    // TÜM argümanlar tek dizeye çevrilir: logger sarmalayıcısının imzası
    // `(infoObject: object)` ama çağrılar iki argümanlı (mesaj + detay) —
    // hangisinde olduğunu VARSAYMAK yerine hepsine bakılır.
    const gap = spy.mock.calls
      .map(c => c.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
      .find(x => x.includes('season.rollover.gap'));
    expect(gap).toBeDefined();
    expect(gap).toContain('"activated":0');
    // Ardıl HİÇ YOKSA boşluk SÜRESİZDİR — mesaj bunu ayırt etmeli.
    expect(gap).toContain('süresiz');
    spy.mockRestore();
  });

  it('BOŞLUK YOKSA alarm ÇALMAZ (yanlış alarm kapıyı öldürür)', async () => {
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);
    await processSeasonRollover(SIMDI); // eski→ENDED, yeni→ACTIVE
    const gap = spy.mock.calls
      .map(c => c.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
      .find(x => x.includes('season.rollover.gap'));
    expect(gap).toBeUndefined();
    spy.mockRestore();
  });

  it('🔴 KISMİ DURUM: ilk updateMany geçer, ikincisi düşerse HİÇ SEZON KALMAZ', async () => {
    const orijinal = prisma.seasonDefinition.updateMany;
    let cagri = 0;
    (prisma.seasonDefinition as unknown as { updateMany: unknown }) .updateMany = jest
      .fn()
      .mockImplementation(async (args: never) => {
        cagri++;
        if (cagri === 2) throw new Error('ikinci updateMany düştü');
        return (orijinal as unknown as (a: never) => Promise<unknown>).call(
          prisma.seasonDefinition,
          args,
        );
      });

    // Artık FIRLATIYOR — kısmi durum sessiz kalmıyor.
    await expect(processSeasonRollover(SIMDI)).rejects.toThrow('ikinci updateMany düştü');
    (prisma.seasonDefinition as unknown as { updateMany: unknown }).updateMany = orijinal;

    // İşte devir gecesinin en pahalı hâli: eski sezon KAPANDI ama yenisi
    // AÇILMADI → `getActiveSeason` hiçbir şey döndürmez, Highway Pass
    // KARARIR. Fark: artık cron log'unda GÖRÜNÜYOR.
    expect((await oku(KOD_ESKI))?.status).toBe('ENDED');
    expect((await oku(KOD_YENI))?.status).toBe('SCHEDULED');

    // ⚠ TELAFİ EDİLEBİLİR OLMASI ŞART: bir sonraki tur bunu toparlamalı.
    // (Kısmi durum kalıcı olsaydı, gelir hattı elle müdahale gerektirirdi.)
    await processSeasonRollover(SIMDI);
    expect((await oku(KOD_YENI))?.status).toBe('ACTIVE');
  });
});

/**
 * Blok 405 — PAYLAŞILAN TEST DB'Sİ. Tam süitte öteki süitler (ör. `bos-pack`) aynı tabloya SCHEDULED/ACTIVE sezon
 * bırakır. İş bütün tabloya bakar; test kendi dünyasını kurmazsa "ardıl YOK" senaryosu "ardıl var"a döner ve iş
 * yabancı sezonları da kapatır/açar. İ1 bunu belirli kılar: iki yabancı satır varken sonuç ve yabancılar aynı kalır.
 */
describe('Blok 405 · yabancı sezonlar devri etkilemez, devirden etkilenmez', () => {
  const YABANCI_ILERI = 'rbf_yabanci_ileri';
  const YABANCI_AKTIF = 'rbf_yabanci_aktif';
  afterEach(async () => {
    await prisma.seasonDefinition.deleteMany({ where: { code: { in: [YABANCI_ILERI, YABANCI_AKTIF] } } });
  });

  it('İ1 ardıl yokken alarm "süresiz" der; yabancı SCHEDULED ve ACTIVE satırlara dokunulmaz', async () => {
    await prisma.seasonDefinition.delete({ where: { code: KOD_YENI } });
    await prisma.seasonDefinition.create({
      data: {
        code: YABANCI_ILERI,
        title: YABANCI_ILERI,
        status: 'SCHEDULED',
        active: true,
        startsAt: new Date('2026-09-01T00:00:00Z'),
        endsAt: new Date('2026-10-01T00:00:00Z'),
      },
    });
    await prisma.seasonDefinition.create({
      data: {
        code: YABANCI_AKTIF,
        title: YABANCI_AKTIF,
        status: 'ACTIVE',
        active: true,
        startsAt: new Date('2026-07-01T00:00:00Z'),
        endsAt: new Date('2026-08-01T00:00:00Z'),
      },
    });
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);
    await processSeasonRollover(SIMDI);
    const gap = spy.mock.calls
      .map(c => c.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
      .find(x => x.includes('season.rollover.gap'));
    spy.mockRestore();
    expect(gap).toContain('"scheduledAhead":0');
    expect(gap).toContain('süresiz');
    expect((await oku(YABANCI_ILERI))?.status).toBe('SCHEDULED');
    expect((await oku(YABANCI_AKTIF))?.status).toBe('ACTIVE');
  });
});

describe('devir TARİFESİ — saat başına geri kayamaz', () => {
  /**
   * 🔴 KAYNAK KAPISI (2026-08-19). Bu bir davranış testi değil, bir REGRESYON
   * KİLİDİ — ve gerekçesi ölçülmüş bir olaydır:
   *
   * Tarife `'0 * * * *'` idi; Sezon 1 **21:13Z**'de bitiyordu. Aradaki 47
   * dakika boyunca hiçbir sezon ACTIVE değildi ve `tickSeasonXp` çıplak
   * `return` ediyordu → oyuncunun HXP'si sessizce çöpe gidiyordu.
   *
   * Cron dizesi bir DAVRANIŞ değil bir KONFİGÜRASYONdur; hiçbir çalışma-zamanı
   * testi onu yakalayamaz. Yakalayacak tek şey kaynağı okumaktır. Saat-hizalı
   * bir tarifeye dönülürse burası kırılır ve sebebi yazılıdır.
   */
  it('scheduler devri saat-hizalı bir tarifeye bağlamaz', () => {
    const src = readFileSync(
      join(__dirname, '../../src/jobs/scheduler.ts'),
      'utf-8',
    );
    const blok = src.slice(src.indexOf('FAZ-3 — Highway Pass season rollover'));
    const tarife = blok.match(/cron\.schedule\(\s*'([^']+)'/)?.[1];
    expect(tarife).toBeDefined();
    // Dakika alanı '0' ise devir yalnız saat başında koşar → boşluk 59 dk'ya
    // kadar açılır. Sezonlar saat başında BİTMİYOR.
    expect(tarife!.split(/\s+/)[0]).not.toBe('0');
  });

  it('açılışta telafi koşusu VAR — deploy bir tik yutarsa devir beklemez', () => {
    const src = readFileSync(
      join(__dirname, '../../src/jobs/scheduler.ts'),
      'utf-8',
    );
    expect(src).toContain("devriKostur('boot')");
  });
});

/**
 * ═══ BİTMİŞ SEZONUN PASS'İ EMEKLİYE AYRILIR (2026-08-20) ════════════════
 *
 * 🔴 CANLIDA ÖLÇÜLDÜ: devir başarıyla oldu (`season_2` ACTIVE) ama Sezon 1'in
 * premium pack'i `active=true` kaldı → `/health` KALICI `degraded`.
 *
 * Kalkan (C1.6b) satın almayı ZATEN engelliyor — para alınmıyor. Kapatılan
 * zarar başka: (a) katalog kartı vitrinde ÖLÜ BUTON, (b) ve daha ağırı,
 * kalkan kimsenin kapatmadığı bir şeye bağırıyor. **Kalıcı `degraded` bir
 * sağlık sinyalini gürültüye çevirir ve bir sonraki gerçek ihlal onun içinde
 * kaybolur.**
 *
 * AYRIM (dosya başlığındaki "`active`e dokunma" kuralıyla çelişmez):
 * **AÇMAK bir karardır (admin), KAPATMAK bir OLGUDUR (takvim).**
 * Bu yüzden yalnız `true → false` yönü sınanır — iş hiçbir pack'i AÇMAZ.
 */
const PASS_ESKI = 'rbf_eski_sezon__premium_pass';
const PASS_YENI = 'rbf_yeni_sezon__premium_pass';

async function packTemizle() {
  await prisma.packDefinition.deleteMany({ where: { key: { in: [PASS_ESKI, PASS_YENI] } } });
}

async function packKur() {
  await packTemizle();
  for (const key of [PASS_ESKI, PASS_YENI]) {
    await prisma.packDefinition.create({
      data: {
        key,
        name: key,
        active: true,
        appleProductId: `test.${key}`,
        googleProductId: `test.g.${key}`,
      } as any,
    });
  }
  // Sezonları pass anahtarlarına bağla.
  await prisma.seasonDefinition.update({
    where: { code: KOD_ESKI },
    data: { premiumPackKey: PASS_ESKI },
  });
  await prisma.seasonDefinition.update({
    where: { code: KOD_YENI },
    data: { premiumPackKey: PASS_YENI },
  });
}

const packOku = async (key: string) =>
  prisma.packDefinition.findUnique({ where: { key }, select: { active: true } });

describe('Sezon devri — bitmiş sezonun pass\'i', () => {
  beforeEach(packKur);
  afterAll(packTemizle);

  it('🔴 VAKUM KORUMASI: kurulum gerçekten oldu (iki pass de AÇIK başlıyor)', async () => {
    // Bu olmadan aşağıdaki "kapandı" testi, pack hiç yaratılmamışken de
    // yeşil kalabilirdi (`null?.active` !== true).
    expect((await packOku(PASS_ESKI))?.active).toBe(true);
    expect((await packOku(PASS_YENI))?.active).toBe(true);
  });

  it('BİTEN sezonun pass\'i KAPANIR — teslim edilemeyen ürün satışta kalamaz', async () => {
    await processSeasonRollover(SIMDI);
    expect((await oku(KOD_ESKI))?.status).toBe('ENDED');
    expect((await packOku(PASS_ESKI))?.active).toBe(false);
  });

  it('🔴 AÇILAN sezonun pass\'ine DOKUNULMAZ — yanlış pass kapatmak geliri öldürür', async () => {
    await processSeasonRollover(SIMDI);
    expect((await oku(KOD_YENI))?.status).toBe('ACTIVE');
    expect((await packOku(PASS_YENI))?.active).toBe(true);
  });

  it('İŞ HİÇBİR PACK\'İ AÇMAZ — yalnız true→false yönü (admin kararı korunur)', async () => {
    // Yeni sezonun pass'ini admin bilerek KAPALI tutuyor olabilir
    // (dark-launch). Devir işi onu kendiliğinden AÇAMAZ.
    await prisma.packDefinition.update({ where: { key: PASS_YENI }, data: { active: false } });
    await processSeasonRollover(SIMDI);
    expect((await packOku(PASS_YENI))?.active).toBe(false);
  });

  it('İDEMPOTENT: ikinci koşu bir şey değiştirmez', async () => {
    await processSeasonRollover(SIMDI);
    const ilk = await packOku(PASS_ESKI);
    await processSeasonRollover(SIMDI);
    expect((await packOku(PASS_ESKI))?.active).toBe(ilk?.active);
    expect((await packOku(PASS_ESKI))?.active).toBe(false);
  });
});
