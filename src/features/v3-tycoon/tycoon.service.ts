import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { applyMutationTx } from '../memoryCore/economy.service';

const MAX_OFFLINE_HOURS = 12;
const P1X_PER_HOUR = 1_500_000;

/**
 * 📡 ORAN İSTEMCİYE GÖNDERİLİR — ve istemcide ASLA yeniden yazılmaz.
 *
 * Referans derinlik ölçümünün 6. yapı ilkesi: *"yoklukta da büyüme + ORANI
 * GÖSTER — dakika-başı oranlar ekranda yazılı (+1443/min); oran görünür
 * olduğu için 'oranı yükselt' hedefi kendiliğinden doğuyor."*
 *
 * Bizde iOS **12 saat tavanını** söylüyordu ama **saatte ne kadar** biriktiğini
 * hiç söylemiyordu: oyuncu dönüp 18.000.000 P1X görüyor ve nereden geldiğini
 * bilmiyordu. Bir sayının kaynağını göstermemek, Authenticity yasa-1'in
 * (GERÇEK) sınırında durmaktır.
 *
 * ⚠ NEDEN SUNUCUDAN: bu iki sayıyı iOS'a SABİT yazmak, aynı gerçeğin iki
 * kaynağı demektir ve bu deponun kayıtlı kusur sınıfıdır (Gold tier-2'de
 * yaşandı: sunucu 7.500 verirken vitrin "5.000" yazıyordu). Oran burada
 * değişirse ekran KENDİLİĞİNDEN doğru kalır.
 *
 * ⚠ İstemci alanları OPSİYONEL okur — eski sürümler kırılmaz (Swift
 * `JSONDecoder` bilinmeyen alanı yok sayar, eksik opsiyoneli tolere eder).
 */
const RATE_META = {
  ratePerHour: P1X_PER_HOUR.toString(),
  maxHours: MAX_OFFLINE_HOURS,
} as const;

/**
 * 🔴 M-3 — BU MODÜL CÜZDANI İKİYE BÖLÜYORDU (düzeltildi 2026-08-30).
 *
 * ═══ ÖLÇÜLEN GERÇEK ═══════════════════════════════════════════════════════
 * Eski kod bakiyeyi DOĞRUDAN yazıyordu:
 *
 *     data: { p1xBalance: { increment: amount }, lastTycoonClaimAt: now }
 *
 * Ama `MemoryCore.p1xBalance` bağımsız bir sayı DEĞİL — deponun kendi
 * cümlesiyle (`memoryCore.service.ts § havuzVeToplam`) **havuz satırlarının
 * TOPLAMIDIR**, ve o dosya kusurun *"İKİNCİ KEZ"* doğduğunu yazıyor.
 * Burada ÜÇÜNCÜ kez doğmuştu: toplam artıyor, `MemoryCorePoolBalance`
 * hiç artmıyordu.
 *
 * 🔴 Ve bu bir muhasebe süsü değil, **SESSİZ KAYIP**: harcama yolu
 * (`withdrawFromPool` → `lockPoolBalance` → `runRules('memoryCore.withdraw')`)
 * bakiyeyi **HAVUZDAN** okur. Yani oyuncu buradan gelen P1X'i **görüyor ama
 * harcayamıyordu** — ekranda duruyor, harcamada "yetersiz" diyor. Hiçbir log
 * kırmızı yanmıyor, hiçbir test kırılmıyordu.
 *
 * PROD ÖLÇÜMÜ (2026-08-30, salt-okur): 74 hesabın **21'inde** toplam ≠ havuz
 * toplamı; sapmanın tamamı **8,2 katrilyon P1X = ekonominin %58,9'u**; yön
 * **21/21 tek taraflı** (toplam > havuzlar). Tycoon claim eden **4 hesabın
 * 4'ünde de** sapma var ve **sapmasız tek bir tycoon hesabı yok** ⇒ bu modül
 * kanıtlanmış bir musluktu. (17 hesap tycoon'a hiç dokunmadan sapmış ⇒ ikinci
 * bir yazıcı daha var; o ayrı kalem — bkz. `DURUM.md § M-3`.)
 *
 * ⇒ Para artık **TEK KAPIDAN** geçiyor: `applyMutationTx` havuzu ve toplamı
 * aynı hamlede yazar (`havuzVeToplam`), defter satırını (`EconomyMutation`)
 * doğurur ve `idempotencyKey` ile DB seviyesinde replay koruması kurar.
 *
 * ⚠ ÇİFT-CLAIM KORUMASI SÖKÜLMEDİ, ÖNE ALINDI: pencere sahiplenmesi artık
 * transaction'ın **İLK yazısı** ve para ondan SONRA hareket ediyor
 * (sahiplenme-ilk deseni — `mergefall.finishMergefall` · §9b-1 emsali).
 * Eskiden bakiye ile zaman damgası aynı `updateMany`de yazılıyordu; koruma
 * çalışıyordu ama parayı fasadın DIŞINDA tutuyordu.
 *
 * ⚠ HAVUZ **MAIN** SEÇİLDİ, varsayılan `ACTIVITY` değil. Sebep: eski davranış
 * parayı doğrudan GENEL TOPLAMA yazıyordu ve harcama yolunun yedeği MAIN'dir
 * (`withdrawFromPool` → `pool !== 'MAIN'` ise MAIN'e düşer). Varsayılana
 * bırakmak, oyuncunun parasını harcayamadığı bir havuza koyma riski taşırdı —
 * yani düzeltme kusurun kendisini tekrarlardı.
 */
export const claimPassiveHarvest = async (userId: string) => {
  const now = new Date();

  return await prisma.$transaction(async tx => {
    const memoryCore = await tx.memoryCore.findUnique({ where: { userId } });
    if (!memoryCore) throw new Error('memoryCore_not_found');

    // Baseline = son tycoon claim'i; hiç claim yoksa hesap (memoryCore) oluşturulma anı.
    // ÖNCE user.updatedAt'e bakılıyordu; o claim'de DEĞİŞMEDİĞİ için aynı offline periyot
    // tekrar tekrar claim edilip sınırsız P1X basılabiliyordu (audit CRITICAL).
    const baseline = memoryCore.lastTycoonClaimAt ?? memoryCore.createdAt;
    const diffMs = now.getTime() - baseline.getTime();
    const offlineHours = Math.min(diffMs / (1000 * 60 * 60), MAX_OFFLINE_HOURS);

    if (offlineHours < 0.01) {
      return { claimed: false, amount: '0', offlineHours: 0, ...RATE_META };
    }

    const amount = Math.floor(offlineHours * P1X_PER_HOUR);

    // 1) PENCEREYİ SAHİPLEN — transaction'ın İLK yazısı, para HENÜZ hareket etmez.
    // Optimistic guard: baseline hâlâ okunduğu değerdeyse zaman damgasını ilerlet.
    // Eşzamanlı ikinci claim 0 satır günceller → no-op (çift-claim engeli).
    const claimed = await tx.memoryCore.updateMany({
      where: { userId, lastTycoonClaimAt: memoryCore.lastTycoonClaimAt },
      data: { lastTycoonClaimAt: now },
    });

    if (claimed.count === 0) {
      logger.warn('[Tycoon] concurrent claim ignored', { userId });
      return { claimed: false, amount: '0', offlineHours: 0, ...RATE_META };
    }

    // 2) PARA TEK KAPIDAN — havuz + toplam + defter + idempotency birlikte.
    // Anahtar PENCEREYE çapalı (baseline), çağrı sayısına değil: aynı pencere
    // için ikinci bir istek DB seviyesinde de reddedilir.
    await applyMutationTx(tx, {
      userId,
      kind: 'LFA_HARVEST',
      source: 'GAMEPLAY',
      deltaP1x: amount,
      pool: 'MAIN',
      idempotencyKey: `tycoon:${userId}:${baseline.toISOString()}`,
      description: 'Pasif hasat (v3-tycoon overload)',
    });

    logger.info('[Tycoon] passive harvest claimed', {
      userId,
      amount: amount.toString(),
      offlineHours: offlineHours.toFixed(2),
    });

    return {
      claimed: true,
      amount: amount.toString(),
      offlineHours: Math.round(offlineHours * 100) / 100,
      ...RATE_META,
    };
  });
};
