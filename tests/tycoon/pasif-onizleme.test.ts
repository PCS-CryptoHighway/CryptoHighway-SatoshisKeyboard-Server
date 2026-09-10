/**
 * PASİF HASAT — ÖNİZLEME NÖBETİ (2026-09-09)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
 * Ölçüm: pasif hasadın TÜM sunucu yüzeyi tek uçtu — `POST /v3/tycoon/overload`.
 * Yani "ne birikti?" sorusunun cevabı ancak parayı BANKAYA YAZDIRARAK alınıyordu.
 * Sunucuda özenle kurulan oran bilgisi oyuncuya ancak TIKLADIKTAN SONRA ulaşıyor,
 * karar anında ekran boş kalıyordu (vakum-başarı sınıfı: nöbet yeşil, oyuncu kör).
 *
 * Bu dosya yeni `GET /v3/tycoon/overload/preview` kapısının nöbetidir. Yeni kapı
 * mutasyon-kanıtı olmadan kapanmaz.
 *
 * ═══ ÇİVİLENEN YASALAR ═══════════════════════════════════════════════════════
 * YASA A — SALT-OKUR: önizleme HİÇBİR ŞEY yazmaz. Üç ölçümle birden: pencere
 *          (`lastTycoonClaimAt`) ilerlemez · havuz toplamı değişmez ·
 *          `EconomyMutation` defterine satır düşmez. (Tek ölçüm yeterli değil:
 *          para üç ayrı yüzeyde hareket edebilir.)
 * YASA B — TEK FORMÜL: `pendingAmount`, AYNI baseline + AYNI an için kanonik saf
 *          fonksiyonun (`hesaplaBirikim`) verdiği sayının BİREBİR kendisidir.
 *          Önizlemenin kendi formülü OLAMAZ (Gold tier-2 ayrışması).
 * YASA C — AYRIŞMA KAPISI + TAVAN: tavana dayanmış bir pencerede önizlemenin
 *          söylediği tutar, hemen ardından yapılan claim'in ÖDEDİĞİ tutardır;
 *          `capped` doğrudur ve tutar tam 12 saat karşılığıdır.
 * YASA D — AŞAĞI KESER: formül `Math.floor`dur, `Math.round` değil. Yukarı
 *          yuvarlama yoktan P1X yaratır (ölçek/yuvarlama sessiz para hareketi).
 * YASA E — ORAN ÖNİZLEMEDE DE GELİR: karar anında ekran boş kalmasın diye
 *          `ratePerHour` + `maxHours` bu uçta da vardır; sayının KAYNAĞI
 *          gösterilmeden sayı gösterilmez.
 * YASA F — EŞİK DÜRÜSTLÜĞÜ: 36 sn altındaki pencerede claim 0 öder; önizleme de
 *          "0" der. Ekran, düğmenin ne yapacağını BİLEREK söyler.
 *
 * ⚠ KAPSAM SINIRI: bu nöbet oranın DOĞRU değerde olduğunu (1.5M/saat) ölçmez —
 * o bir tasarım kararıdır ve LFA mekaniği DONUKtur. Ölçülen: önizleme ile
 * claim'in AYNI gerçeği söylediği ve önizlemenin hiçbir şeye dokunmadığı.
 *
 * ⚠ FIXTURE SADAKATİ: cüzdan kanonik doğum yolundan (`createMemoryCore`) gelir —
 * `upsert` ile üretilen, `MemoryCorePoolBalance` satırı olmayan bir cüzdan gerçek
 * oyuncuda imkânsızdır ve nöbeti sahte yeşile/sahte kırmızıya götürür.
 */
import {
  claimPassiveHarvest,
  hesaplaBirikim,
  previewPassiveHarvest,
} from '../../src/features/v3-tycoon/tycoon.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';

let userId = '';
let memoryCoreId = '';

const SAAT_MS = 60 * 60 * 1000;

/** Pencereyi (baseline) istenen ana çeker; testin tek kontrol kolu budur. */
const pencereyiKur = async (gecmisMs: number) => {
  const baslangic = new Date(Date.now() - gecmisMs);
  await prisma.memoryCore.update({
    where: { userId },
    data: { lastTycoonClaimAt: baslangic },
  });
  const mc = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  // DB'den GERİ OKUNUR: Postgres'in zaman hassasiyeti neyse baseline odur;
  // testin belleğindeki Date değil, sunucunun okuduğu Date karşılaştırılır.
  return mc.lastTycoonClaimAt!;
};

/** Paranın üç yüzeyi — YASA A tek sayıya güvenmez. */
const paraFotografi = async () => {
  const mc = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  const havuzlar = await prisma.memoryCorePoolBalance.findMany({
    where: { memoryCoreId },
  });
  const havuzToplam = havuzlar.reduce(
    (acc, h) => acc + BigInt(h.p1xBalance.toFixed(0)),
    BigInt(0),
  );
  const defterSatiri = await prisma.economyMutation.count({ where: { userId } });
  return {
    pencere: mc.lastTycoonClaimAt?.toISOString() ?? null,
    havuzToplam: havuzToplam.toString(),
    defterSatiri,
  };
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow();
  userId = u.id;
  await createMemoryCore(userId);
  const mc = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  memoryCoreId = mc.id;
}, 90000);

describe('pasif hasat → önizleme (salt-okur uç)', () => {
  it('🔴 YASA A — ÖNİZLEME HİÇBİR ŞEY YAZMAZ (pencere · havuz · defter)', async () => {
    await pencereyiKur(2 * SAAT_MS);
    const once = await paraFotografi();

    const p = await previewPassiveHarvest(userId);
    // Gerçekten toplanacak bir şey olduğu bir pencerede ölçüyoruz: sıfır tutarlı
    // bir önizleme "yazmadı" kanıtını UCUZLATIR (yazacak bir şeyi yoktu denebilir).
    expect(Number(p.pendingAmount)).toBeGreaterThan(0);

    const sonra = await paraFotografi();
    expect(sonra.pencere).toBe(once.pencere); // pencere sahiplenilmedi
    expect(sonra.havuzToplam).toBe(once.havuzToplam); // para hareket etmedi
    expect(sonra.defterSatiri).toBe(once.defterSatiri); // defter satırı doğmadı
  });

  it('🔴 YASA B — TEK FORMÜL: önizlemenin kendi hesabı YOKTUR', async () => {
    const baseline = await pencereyiKur(3 * SAAT_MS + 601_000);

    // ⚠ NİYE 12 ÖRNEK, NİYE TEK DEĞİL — ölçülmüş körlük:
    // En sinsi ayrışma tek karakterliktir (`Math.floor` → `Math.round`) ve tek
    // örnekte YALNIZ %50 ihtimalle görünür: fark ancak kesirli kısım ≥ 0,5 iken
    // doğar, kesir ise sunucu saatinin milisaniyesine bağlıdır (tutar = ms/2,4,
    // yani kesir her 2,4 ms'de bir tur atar). Tek örnekli bir nöbet burada
    // "yeşil kaldı" der ve YANILIR. 12 bağımsız örnekte kaçırma ihtimali
    // 0,5^12 ≈ %0,02'ye iner. Ters yönde risk YOK: kanonik yol her örnekte
    // eşittir, yani bu döngü sahte KIRMIZI üretemez (kararsız test değildir).
    for (let i = 0; i < 12; i++) {
      const p = await previewPassiveHarvest(userId);
      // Önizleme hangi ANA baktığını payload'da söylüyor; o anla kanonik formülü
      // tekrar çalıştırıp BİREBİR aynı sayıyı bekliyoruz. Önizlemenin içine ikinci
      // bir formül kopyalanırsa (farklı yuvarlama, eksik tavan, kayık ölçek) bu
      // eşitlik bozulur.
      const kanonik = hesaplaBirikim(baseline, new Date(p.calculatedAt));
      expect(p.pendingAmount).toBe(kanonik.amount.toString());
      expect(p.baselineAt).toBe(baseline.toISOString());
    }
  });

  it('🔴 YASA C — AYRIŞMA KAPISI: önizlemenin dediği, claim\'in ÖDEDİĞİdir (tavan)', async () => {
    // 48 saat: ham süre tavanın ÇOK üstünde ⇒ iki uç da tam 12 saate kırpar ve
    // aradaki milisaniyeler sonucu DEĞİŞTİREMEZ. Eşitlik burada kesindir.
    await pencereyiKur(48 * SAAT_MS);

    const p = await previewPassiveHarvest(userId);
    expect(p.capped).toBe(true);
    expect(p.offlineHours).toBe(p.maxHours);
    expect(p.pendingAmount).toBe(String(p.maxHours * Number(p.ratePerHour))); // 18.000.000

    const claim: any = await claimPassiveHarvest(userId);
    expect(claim.claimed).toBe(true);
    expect(claim.amount).toBe(p.pendingAmount); // vitrin = banka
  });

  it('🔴 YASA D — AŞAĞI KESER (floor), yukarı yuvarlamaz: yoktan P1X doğmaz', async () => {
    // Saf fonksiyon, sabit iki tarih: burada hiçbir saat kayması yok.
    // 1 saat 1 saniye → 1.500.416,66… P1X. Doğru cevap 1.500.416'dır.
    const baseline = new Date('2026-01-01T00:00:00.000Z');
    const now = new Date(baseline.getTime() + SAAT_MS + 1000);
    const r = hesaplaBirikim(baseline, now);
    expect(r.amount).toBe(1_500_416);
    expect(r.amount).not.toBe(1_500_417); // Math.round olsaydı bu çıkardı
    expect(Number.isInteger(r.amount)).toBe(true);
  });

  it('🔴 YASA E — ORAN ÖNİZLEMEDE DE GELİR (karar anında ekran boş kalmaz)', async () => {
    await pencereyiKur(2 * SAAT_MS);
    const p = await previewPassiveHarvest(userId);
    expect(typeof p.ratePerHour).toBe('string');
    expect(Number(p.ratePerHour)).toBeGreaterThan(0);
    expect(typeof p.maxHours).toBe('number');
    expect(p.maxHours).toBeGreaterThan(0);
    // Sayı bir GEÇMİŞ OLGUSUDUR: hangi ana ait olduğu payload'ın kendisinde yazar.
    expect(typeof p.baselineAt).toBe('string');
    expect(typeof p.calculatedAt).toBe('string');
  });

  it('🔴 YASA F — EŞİK: 36 sn altında önizleme de "0" der (claim ile aynı cümle)', async () => {
    await pencereyiKur(10_000); // 10 sn — eşiğin (36 sn) altı
    const p = await previewPassiveHarvest(userId);
    expect(p.pendingAmount).toBe('0');
    expect(p.offlineHours).toBe(0);
    expect(p.capped).toBe(false);

    const claim: any = await claimPassiveHarvest(userId);
    expect(claim.claimed).toBe(false);
    expect(claim.amount).toBe(p.pendingAmount); // ekran düğmenin ne yapacağını biliyor
  });
});
