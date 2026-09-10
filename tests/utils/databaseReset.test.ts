/**
 * SIFIRLAMA SEBEP SÖYLER — tests/utils/databaseReset.ts nöbeti (2026-09-05, 20.20)
 *
 * 09-04'te deploy kapısı iki kez "Command failed" ile düştü ve sebep okunamadı:
 * `catch {}` hatayı yutuyor, `execSync` jest'i asıyor, kilit beklemesi süresizdi.
 * Bu süit üç sözleşmeyi sabitler:
 *   T1 · GERÇEK KİLİT: ikinci bir bağlantı bir tabloda ACCESS EXCLUSIVE tutarken
 *        TRUNCATE lock_timeout'a takılır (asılmaz), `[reset] sınıf=YARIŞ` damgası
 *        ve pg_stat_activity anlık görüntüsü (kilidi tutan pid) basılır; kilit
 *        kalkınca yeniden deneme YEŞİL.
 *   T2 · SINIFLAMA: BAĞLANTI sınıfı (P1001 · 53300) sıfırlamayı DENEMEZ ve
 *        gürültüyle fırlatır; ŞEMA sınıfı (42P01) tam sıfırlamaya düşer.
 *   T3 · BOŞ ŞEMA vakum değil: 0 tablo → ŞEMA hatası.
 *
 * Mutasyon reçetesi (kanıt, elle):
 *   M1 `goruntuyuBas(await anlikGoruntu())` YARIŞ dalından silinir → T1 (pid satırı) kırmızı
 *   M2 `TEST_RESET_DENEME` yok sayılıp `deneme < 1` yapılır → T1 (yeniden deneme yeşil) kırmızı
 *   M3 BAĞLANTI dalı silinir (varsayılan dala düşer: throw) → T2a "sıfırlama denenmez" hâlâ geçer
 *      ama damga metni değişir → T2a damga vakası kırmızı; ŞEMA dalı silinir → T2b kırmızı
 */
import prisma from '../../src/core/config/db';

// TEST_RESET_LOCK_TIMEOUT modül yüklenirken okunur → import'tan ÖNCE ayarlanır.
process.env.TEST_RESET_LOCK_TIMEOUT = '1s';
process.env.TEST_RESET_DENEME = '3';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const reset = require('./databaseReset') as typeof import('./databaseReset');

// Kilit tutan "ikinci oturum" AYNI singleton'ın havuzundan gelir: interaktif
// `$transaction` kendine ayrı bir bağlantı alır ve biz bırakana dek onu tutar;
// TRUNCATE ise başka bir havuz bağlantısında koşar. İkinci `PrismaClient`
// açılmaz — 08-29 sızıntı cırcırı (`prisma-baglanti-sizintisi`) bunu yasaklar
// ve 09-05'te yeni kapı bu dosyanın ilk hâlini tam bu sebeple yakaladı.
const kilitci = prisma;

const yakala = () => {
  const satirlar: string[] = [];
  const spy = jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    satirlar.push(a.map(String).join(' '));
  });
  return { satirlar, spy };
};

describe('databaseReset — sebep söyler, kilidi ölçer, asılmaz', () => {
  beforeAll(async () => {
    await prisma.$connect();
  }, 60_000);

  it('🔴 T1 GERÇEK KİLİT: TRUNCATE asılmaz, YARIŞ damgası + kilidi tutan pid basılır, kilit kalkınca yeniden deneme yeşil', async () => {
    const { satirlar, spy } = yakala();
    let kilidiBirak!: () => void;
    const birakildi = new Promise<void>((r) => (kilidiBirak = r));
    let kilitPid = 0;

    // İkinci bağlantı: bir tabloda ACCESS EXCLUSIVE tutar, biz bırakana dek işlem açık kalır.
    const kilitIslemi = kilitci.$transaction(
      async (tx) => {
        const [{ pid }] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
        kilitPid = pid;
        await tx.$executeRawUnsafe('LOCK TABLE "User" IN ACCESS EXCLUSIVE MODE');
        await birakildi;
      },
      { timeout: 30_000, maxWait: 5_000 },
    );
    // Kilit gerçekten alınana dek bekle.
    for (let i = 0; i < 50 && !kilitPid; i += 1) await new Promise((r) => setTimeout(r, 100));
    expect(kilitPid).toBeGreaterThan(0);

    // 1. deneme 1 s'de 55P03 ile düşmeli (asılma yok), sonra bekleme; kilidi 1.6 s sonra bırakıyoruz →
    // 2. ya da 3. deneme yeşil.
    setTimeout(() => kilidiBirak(), 1_600);
    const basla = Date.now();
    await expect(reset.resetTestDatabase()).resolves.toBeUndefined();
    const sure = Date.now() - basla;
    await kilitIslemi;
    spy.mockRestore();

    expect(sure).toBeLessThan(20_000); // asılmadı
    const damgalar = satirlar.filter((s) => s.startsWith('[reset] sınıf=YARIŞ'));
    expect(damgalar.length).toBeGreaterThanOrEqual(1);
    expect(damgalar[0]).toMatch(/kod=55P03|kod=P2010/);
    // Anlık görüntü: kilidi tutan oturumun pid'i satırlarda
    expect(satirlar.some((s) => s.includes(`pid=${kilitPid}`))).toBe(true);
  }, 60_000);

  it('🔴 T2a BAĞLANTI sınıfı: sıfırlama DENENMEZ, damga + gürültülü hata', async () => {
    const { satirlar, spy } = yakala();
    const komut = jest.spyOn(reset.alt, 'prismaKomutu').mockImplementation(() => undefined);
    const e = Object.assign(new Error("Can't reach database server"), { code: 'P1001' });
    const tr = jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(e as never);
    await expect(reset.resetTestDatabase()).rejects.toThrow(/BAĞLANTI/);
    tr.mockRestore();
    spy.mockRestore();
    expect(komut).not.toHaveBeenCalled();
    komut.mockRestore();
    expect(satirlar.some((s) => s.startsWith('[reset] sınıf=BAĞLANTI kod=P1001'))).toBe(true);
  }, 30_000);

  it('🔴 T2b ŞEMA sınıfı (42P01): tam sıfırlamaya düşer', async () => {
    const { spy } = yakala();
    const komut = jest.spyOn(reset.alt, 'prismaKomutu').mockImplementation(() => undefined);
    const e = Object.assign(new Error('relation "public.X" does not exist'), { code: 'P2010', meta: { code: '42P01' } });
    const tr = jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(e as never);
    await expect(reset.resetTestDatabase()).resolves.toBeUndefined();
    tr.mockRestore();
    spy.mockRestore();
    expect(komut).toHaveBeenCalledTimes(1);
    expect(komut.mock.calls[0][0]).toEqual(['migrate', 'reset', '--force', '--skip-seed']);
    komut.mockRestore();
  }, 30_000);

  it('🔴 T3 BOŞ ŞEMA vakum değil: 0 tablo → ŞEMA sınıfı hata', async () => {
    const q = jest.spyOn(prisma, '$queryRaw').mockResolvedValueOnce([] as never);
    await expect(reset.truncatePublicTables()).rejects.toThrow(/hiç tablo yok/);
    q.mockRestore();
  });

  /**
   * ═══ BÜTÇE ve YETİM YASALARI (2026-09-09, "olu-buton-7") ═══════════════
   * Ölçülen kusur: sıfırlayıcının SABRI koşum ortamının izin verdiğinden
   * FAZLAYDI (16,5 sn bütçe · 15 sn jest kanca tavanı) ve öldürülen kanca
   * ardında `idle in transaction` bir YETİM bırakıyordu; o yetim sonraki her
   * testi deviriyordu. Deterministik ölçüm (20 sn'lik tek kilit patlaması):
   * ÖNCE 7 kırmızı/7, hepsi 15000 ms'de; SONRA 0 kırmızı/7.
   *
   * Mutasyon reçetesi (her biri KENDİ yasasını kırar):
   *   MB1 `BUTCE_PAYI` 0.8 → 1.6                       ⇒ Y1a kırmızı
   *   MB2 `kancaTavaniMs` sabit 15000 döndürsün        ⇒ Y1b kırmızı
   *   MB3 `sonTariheKadar` yarışı kaldır (vaati döndür) ⇒ Y2 kırmızı
   *   MB4 `idle_in_transaction_session_timeout` satırı silinir ⇒ Y3 kırmızı
   *   MB5 `pg_advisory_xact_lock` satırı silinir       ⇒ Y4 kırmızı
   */
  it('🔴 Y1a BÜTÇE TAVANIN ALTINDA: sıfırlama bütçesi jest kanca tavanını AŞAMAZ', () => {
    delete process.env.TEST_HOOK_TIMEOUT_MS;
    delete process.env.TEST_RESET_BUDGET_MS;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const cfg = require('../../jest.config.js') as { testTimeout: number };
    // Tavan HATIRLANMIYOR, jest'in kendi ayarından okunuyor.
    expect(reset.kancaTavaniMs()).toBe(cfg.testTimeout);
    // Ve bütçe daima ondan KÜÇÜK — eski hâlde 16,5 sn > 15 sn idi ve kanca,
    // sıfırlayıcı kendi hatasını basamadan öldürülüyordu.
    expect(reset.butceMs()).toBeLessThan(reset.kancaTavaniMs());
  });

  it('🔴 Y1b TÜRETİLİR, SABİT DEĞİL: kanca tavanı yükselince bütçe de yükselir', () => {
    delete process.env.TEST_RESET_BUDGET_MS;
    const onceki = process.env.TEST_HOOK_TIMEOUT_MS;
    try {
      delete process.env.TEST_HOOK_TIMEOUT_MS;
      const dar = reset.butceMs();
      // Ağır bir kanca kendi tavanını söylerse (bkz. olu-buton-yuzeyleri Y6),
      // bütçe ONU takip etmeli. Sabit yazılmış bir bütçe burada kıpırdamaz.
      process.env.TEST_HOOK_TIMEOUT_MS = '60000';
      const genis = reset.butceMs();
      expect(genis).toBeGreaterThan(dar);
      expect(genis).toBeLessThan(60_000);
    } finally {
      if (onceki === undefined) delete process.env.TEST_HOOK_TIMEOUT_MS;
      else process.env.TEST_HOOK_TIMEOUT_MS = onceki;
    }
  });

  it('🔴 Y2 BÜTÇE DUVARI: bitmeyen iş SON TARİHTE terk edilir (57014), asılmaz', async () => {
    // İç içe tavanlar (lock/statement/Prisma) tek tek doğru olsa bile toplam
    // duvar saati bütçeyi aşabiliyordu — ölçüldü: `kalan=-8001ms`.
    const bitmeyen = new Promise<void>(() => undefined); // ASLA çözülmez
    const basla = Date.now();
    await expect(reset.sonTariheKadar(bitmeyen, 300, 'SINAV')).rejects.toMatchObject({ code: '57014' });
    expect(Date.now() - basla).toBeLessThan(2_000);
  }, 15_000);

  it('🔴 Y3+Y4 YETİM YOK · SIRAYA GİRER: işlem boşta tavanı taşır, sıra kilidi TRUNCATE`ten ÖNCE gelir', async () => {
    const sqlar: string[] = [];
    let secenek: { timeout?: number; maxWait?: number } | undefined;
    const tr = jest.spyOn(prisma, '$transaction').mockImplementation((async (fn: unknown, opts: unknown) => {
      secenek = opts as { timeout?: number; maxWait?: number };
      return (fn as (tx: unknown) => Promise<unknown>)({
        $executeRawUnsafe: async (q: string) => {
          sqlar.push(q);
          return 0;
        },
      });
    }) as never);
    try {
      await reset.truncatePublicTables();
    } finally {
      tr.mockRestore();
    }

    // Y3 — JS zamanlayıcısına GÜVENMEYEN tek kesme noktası: kanca öldürülse
    // bile kilitleri PostgreSQL bırakır. Ölçülen yetim: xact_age 41 sn.
    expect(sqlar.some((q) => /idle_in_transaction_session_timeout/i.test(q))).toBe(true);
    // Y3 — 90 sn'lik eski işlem tavanı GİTTİ: işlem ömrü bütçeye bağlı.
    expect(secenek?.timeout).toBeLessThanOrEqual(reset.butceMs());
    // Y4 — sıra kilidi VAR ve TRUNCATE'ten ÖNCE alınır (sonra alınsa çarpışma
    // çoktan olmuş olurdu); `_xact_` biçimi olduğu için kendisi yetim üretemez.
    const iSira = sqlar.findIndex((q) => /pg_advisory_xact_lock/i.test(q));
    const iTrunc = sqlar.findIndex((q) => /TRUNCATE/i.test(q));
    expect(iSira).toBeGreaterThanOrEqual(0);
    expect(iTrunc).toBeGreaterThanOrEqual(0);
    expect(iSira).toBeLessThan(iTrunc);
  }, 30_000);

  it('sınıflandırıcı: SQLSTATE meta.code > Prisma code > mesaj', () => {
    expect(reset.sinifla({ code: 'P2010', meta: { code: '55P03' } })).toBe('YARIŞ');
    expect(reset.sinifla({ code: 'P2010', meta: { code: '40P01' } })).toBe('YARIŞ');
    expect(reset.sinifla({ code: 'P2021' })).toBe('ŞEMA');
    expect(reset.sinifla({ code: 'P2024' })).toBe('BAĞLANTI');
    expect(reset.sinifla(new Error('FATAL: sorry, too many clients already'))).toBe('BAĞLANTI');
    expect(reset.sinifla(new Error('bambaşka')))
      .toBe('BİLİNMİYOR');
  });
});
