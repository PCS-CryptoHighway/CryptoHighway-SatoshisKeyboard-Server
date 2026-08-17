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
 * ⚠ NE ÇİVİLENİYOR — VE NE ÇİVİLENMİYOR:
 * Bu testler işin DAVRANIŞINI (yutma + kısmi durum) belgeliyor. "Yutma
 * DÜZELTİLSİN" ayrı bir karar: `scheduler` çağrıyı `void` ile atıyor ve
 * fırlatmak süreç seviyesinde yakalanmamış bir reddedilme üretebilir —
 * yani düzeltme scheduler tarafını da ilgilendirir ve devre 49 saat kala
 * riskli bir değişikliktir. Bugün ölçülüp yazıldı; düzeltme devirden SONRA.
 */
import prisma from '../../src/core/config/db';
import { processSeasonRollover } from '../../src/jobs/season-rollover.job';

const KOD_ESKI = 'rbf_eski_sezon';
const KOD_YENI = 'rbf_yeni_sezon';
const SIMDI = new Date('2026-08-20T00:00:00Z');

async function temizle() {
  await prisma.seasonDefinition.deleteMany({
    where: { code: { in: [KOD_ESKI, KOD_YENI] } },
  });
}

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

  it('🔴 HATA YUTULUYOR — iş fırlatmıyor, sessizce dönüyor (BELGELENMİŞ DAVRANIŞ)', async () => {
    const orijinal = prisma.seasonDefinition.updateMany;
    (prisma.seasonDefinition as unknown as { updateMany: unknown }).updateMany = jest
      .fn()
      .mockRejectedValue(new Error('db connection lost'));

    // Fırlatmıyor: `catch` bloğu yutuyor. Cron için "hata yok" gibi görünür.
    await expect(processSeasonRollover(SIMDI)).resolves.toBeUndefined();

    (prisma.seasonDefinition as unknown as { updateMany: unknown }).updateMany = orijinal;

    // Ve sonuç: HİÇBİR ŞEY DEĞİŞMEMİŞ — sezon devri OLMAMIŞ ama kimse bilmiyor.
    expect((await oku(KOD_ESKI))?.status).toBe('ACTIVE');
    expect((await oku(KOD_YENI))?.status).toBe('SCHEDULED');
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

    await processSeasonRollover(SIMDI);
    (prisma.seasonDefinition as unknown as { updateMany: unknown }).updateMany = orijinal;

    // İşte devir gecesinin en pahalı hâli: eski sezon KAPANDI ama yenisi
    // AÇILMADI → `getActiveSeason` hiçbir şey döndürmez, Highway Pass
    // KARARIR ve kimse fark etmez.
    expect((await oku(KOD_ESKI))?.status).toBe('ENDED');
    expect((await oku(KOD_YENI))?.status).toBe('SCHEDULED');

    // ⚠ TELAFİ EDİLEBİLİR OLMASI ŞART: bir sonraki tur bunu toparlamalı.
    // (Kısmi durum kalıcı olsaydı, gelir hattı elle müdahale gerektirirdi.)
    await processSeasonRollover(SIMDI);
    expect((await oku(KOD_YENI))?.status).toBe('ACTIVE');
  });
});
