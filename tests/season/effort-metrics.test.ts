/**
 * EFFORT METRICS — ÜÇ SKOR RAYININ ORTAK SÖZLÜĞÜ (2026-08-22).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * "Gerçek oyun eylemi" üç raya birden ödeme yaptırıyor:
 *   (1) SEZON    `season.service.ts` → `XP_CONFIG`     (HXP + günlük cap)
 *   (2) ORDER    `orders.service.ts` → `ORDER_POINTS`  (haftalık katkı puanı)
 *   (3) ETKİNLİK `events.service.ts` → `tickEventScore` (turnuva skoru)
 *
 * Üçü de AYRI yerlerden besleniyordu ve üçüncüsünün KOD TABLOSU HİÇ YOKTU:
 * sorgu `where: { … scoreMetric: metric }` ile atılıyor, `schema.prisma` ise
 * `scoreMetric String?` — serbest string, enum yok, allowlist yok. Yani
 * "hangi eylem skor sayılır" sorusunun cevabı kısmen VERİTABANINDAYDI.
 * Hiçbir şey kırılmıyordu; kusurun tamamı buydu. Bu dosya sözlüğü ÇİVİLER.
 *
 * ═══ ⚠ BU KAPININ KIRILMASI HER ZAMAN BUG DEĞİLDİR ═══════════════════════
 * İki AYRI tür iddia var ve karıştırılmamalı:
 *
 *   · VAKUM ÇAPASI (`sozlukFarki` sentetik girdi testi) — DEDEKTÖRÜN
 *     çalıştığını kanıtlar, bugünün durumuna ÇAPALANMAZ. Bu kırılırsa
 *     dedektör bozulmuştur: HER ZAMAN bug.
 *
 *   · EKONOMİ ÇİVİSİ (altın oranlar + LFA_DROP sınırı) — bugünün ödemesini
 *     KASITLI olarak dondurur. Bu kırıldıysa biri ÖDEMEYİ değiştirmiştir.
 *     Değişiklik meşru olabilir, ama o bir READER KARARIDIR: testi "düzeltip"
 *     geçmek YASAK — önce karar, sonra çivi güncellenir.
 *
 * Emsal desen: `tests/tme/tme.service.test.ts` → `TME_MOVEMENT_METRICS`
 * sıralı-liste çivisi; ve `tests/tme/tme.wiring.test.ts` → "LFA_DROP MOVEMENT
 * DEĞİLDİR" sınır çivisi. Burada sınır TERS yöndedir (LFA_DROP efor SAYILIR).
 */

// ── MOCK'LAR — import'lardan ÖNCE (jest.mock hoisting) ──────────────────────
// Hermetik kalır: paylaşılan test DB'sine ve Redis'e HİÇ dokunmaz. Sebep
// yalnız hız değil — bu depoda süit tek worker'la ve paylaşılan bir DB
// üzerinde koşuyor; `resetDatabase()` çağırmak eşzamanlı koşan başka bir
// süiti yere serebilir. Ölçtüğümüz şey saf KONTROL AKIŞI (kapı) olduğu için
// gerçek DB'ye ihtiyaç yok; kapının arkasındaki YAZMA çağrısı gözlenir.
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {
    liveEvent: { findMany: jest.fn() },
    userLiveEventEntry: { updateMany: jest.fn() },
  },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: {},
  subscriber: {},
  // `set` null döner → publishEventLeaderboard throttle dalından ERKEN çıkar
  // (fanout yolu bu kapının konusu değil).
  publisher: { set: jest.fn().mockResolvedValue(null), publish: jest.fn() },
}));

jest.mock('../../src/features/configuration/feature-flag.service', () => ({
  __esModule: true,
  evaluateFlagsForUser: jest.fn().mockResolvedValue({ EVENTS_ENABLED: { enabled: true } }),
}));

import prisma from '../../src/core/config/db';
import {
  EFFORT_METRICS,
  isEffortMetric,
} from '../../src/features/season/effort-metrics.config';
import { XP_CONFIG } from '../../src/features/season/season.service';
import { ORDER_POINTS } from '../../src/features/orders/orders.service';
import { tickEventScore } from '../../src/features/events/events.service';

// Mock gövdesine erişim. `as unknown as` burada DIŞ GİRDİ daraltması değil,
// test-içi bir mock görünümüdür — susturduğu bir gerçek yok.
const prismaMock = prisma as unknown as {
  liveEvent: { findMany: jest.Mock };
  userLiveEventEntry: { updateMany: jest.Mock };
};

const NOW = new Date('2026-08-22T12:00:00Z');

/**
 * Sözlük ↔ ray-anahtarları farkı. SAF fonksiyon — aşağıda ÖNCE sentetik
 * girdiyle sınanır, SONRA gerçek tablolara uygulanır. Sıra kasıtlıdır:
 * dedektörün çalıştığı, ölçtüğü şeyden BAĞIMSIZ olarak kanıtlanmalı.
 */
function sozlukFarki(
  sozluk: readonly string[],
  rayAnahtarlari: readonly string[],
): { raydaVarSozlukteYok: string[]; sozlukteVarRaydaYok: string[] } {
  const s = new Set(sozluk);
  const r = new Set(rayAnahtarlari);
  return {
    raydaVarSozlukteYok: [...r].filter(k => !s.has(k)).sort(),
    sozlukteVarRaydaYok: [...s].filter(k => !r.has(k)).sort(),
  };
}

describe('EFFORT_METRICS — vakum çapası (sentetik girdi)', () => {
  it('DEDEKTÖR ÇALIŞIYOR — kaçak ve öksüz anahtarı GÖRÜR', () => {
    // Bu üç iddia bugünün metriklerinden HİÇ bahsetmez; sözlük yarın
    // tamamen değişse de aynen geçerler. Ölçtükleri tek şey: dedektör sağır
    // değil. (Bu depoda bir kapı `expect(KONUM).toBe(-1)` yazıp GÜNÜN
    // DURUMUNA çapalanmıştı ve düzeltmeyi cezalandırmıştı.)
    expect(sozlukFarki(['A', 'B'], ['A', 'B'])).toEqual({
      raydaVarSozlukteYok: [],
      sozlukteVarRaydaYok: [],
    });
    expect(sozlukFarki(['A', 'B'], ['A', 'B', 'KACAK'])).toEqual({
      raydaVarSozlukteYok: ['KACAK'],
      sozlukteVarRaydaYok: [],
    });
    expect(sozlukFarki(['A', 'B', 'OKSUZ'], ['A', 'B'])).toEqual({
      raydaVarSozlukteYok: [],
      sozlukteVarRaydaYok: ['OKSUZ'],
    });
  });

  it('boş girdi SESSİZ YEŞİL vermez — `all([])` tuzağı', () => {
    // Sözlük okunamazsa (dosya taşındı / export adı değişti) fark
    // fonksiyonu "0 sorun" DEMEMELİ; boşluk bir FARK olarak raporlanmalı.
    expect(sozlukFarki([], ['A'])).toEqual({
      raydaVarSozlukteYok: ['A'],
      sozlukteVarRaydaYok: [],
    });
    expect(sozlukFarki(['A'], [])).toEqual({
      raydaVarSozlukteYok: [],
      sozlukteVarRaydaYok: ['A'],
    });
  });
});

describe('EFFORT_METRICS — sözlük ↔ üç ray', () => {
  it('sözlük ADIYLA çivili (sayıyla değil — "N tane" yanıltır)', () => {
    expect([...EFFORT_METRICS].sort()).toEqual([
      'FIGHTARENA_BOUT',
      'LFA_DROP',
      'LOGIN',
      'OMEGATSU_COMPLETE',
      'TRADE_COMPLETE',
    ]);
  });

  it('🔴 EFFORT_METRICS = XP_CONFIG ∪ ORDER_POINTS — üçüncü bir gerçek yok', () => {
    const birlesim = [
      ...new Set([...Object.keys(XP_CONFIG), ...Object.keys(ORDER_POINTS)]),
    ];
    expect(sozlukFarki(EFFORT_METRICS, birlesim)).toEqual({
      raydaVarSozlukteYok: [],
      sozlukteVarRaydaYok: [],
    });
  });

  it('isEffortMetric üyeliği sözlükle birebir — uydurma ad reddedilir', () => {
    for (const m of EFFORT_METRICS) expect(isEffortMetric(m)).toBe(true);
    expect(isEffortMetric('ZZZ_UYDURMA')).toBe(false);
    expect(isEffortMetric('TRADE_COMPLETED')).toBe(false); // yazım hatası sınıfı
    expect(isEffortMetric('')).toBe(false);
    // POSITION_CLOSE bir TME hareketidir (`TME_MOVEMENT_METRICS`), efor rayı
    // metriği DEĞİL — iki sözlük ayrı kalmalı.
    expect(isEffortMetric('POSITION_CLOSE')).toBe(false);
  });
});

describe('EFFORT_METRICS — EKONOMİ ÇİVİSİ (Reader kararı olmadan değişmez)', () => {
  it('🔴 HXP oranları ve caplar BİREBİR — bu tur TİP işiydi, ekonomi işi DEĞİL', () => {
    expect(XP_CONFIG).toEqual({
      LOGIN: { xp: 100, dailyCap: 1 },
      OMEGATSU_COMPLETE: { xp: 20, dailyCap: 50 },
      LFA_DROP: { xp: 30, dailyCap: 30 },
      TRADE_COMPLETE: { xp: 40, dailyCap: 25 },
      FIGHTARENA_BOUT: { xp: 25, dailyCap: 10 },
    });
  });

  it('🔴 Order katkı puanları BİREBİR — LOGIN bilerek DIŞARIDA', () => {
    expect(ORDER_POINTS).toEqual({
      OMEGATSU_COMPLETE: 1,
      LFA_DROP: 2,
      TRADE_COMPLETE: 2,
      FIGHTARENA_BOUT: 2,
    });
    // Sözlükte VAR ama bu rayda YOK — `Partial<>` bunu meşru kılar. Order
    // katkısı "kolektif emek"tir; uygulamayı açmak emek değildir.
    expect('LOGIN' in ORDER_POINTS).toBe(false);
  });

  it('🔴 KAPSAM SINIRI — LFA_DROP EFOR SAYILIR ve üç rayda da İÇERİDEDİR', () => {
    // Bu satırlar tek-kaynak turunun KAPSAMINI kilitler. Kalem metninde
    // "LFA_DROP dışarıda" biçiminde bir kapı adı geçiyordu; ÖLÇÜM bunun
    // bugünün gerçeğiyle TERS olduğunu gösterdi — LFA_DROP üç rayda da
    // ödüyor (sezon 30 HXP/gün · Order 2 puan · etkinlik skoru) ve
    // `lfa.socket.ts` üç tick'i de aynı blokta atıyor.
    // "Tek kaynak" işi ile "LFA_DROP efor sayılmasın" KARARI AYRI İŞLERDİR.
    // İkincisi bir EKONOMİ değişikliğidir. Bu test kırılırsa: önce Reader.
    expect(isEffortMetric('LFA_DROP')).toBe(true);
    expect(XP_CONFIG.LFA_DROP).toEqual({ xp: 30, dailyCap: 30 });
    expect(ORDER_POINTS.LFA_DROP).toBe(2);
  });
});

describe('etkinlik rayı — GİRİŞ KAPISI (tablosu hiç olmayan ray)', () => {
  beforeEach(() => {
    prismaMock.liveEvent.findMany.mockResolvedValue([{ id: 'ev-1', code: 'ev_test' }]);
    prismaMock.userLiveEventEntry.updateMany.mockResolvedValue({ count: 1 });
  });

  it('POZİTİF KONTROL — sözlükteki metrik SKOR İŞLER (harness sağır değil)', async () => {
    // ⚠ Bu test olmadan aşağıdaki "işlemez" iddiası VAKUM olurdu: hiç
    // çağrılmayan bir mock da "çağrılmadı" der. Önce yolun AÇIK olduğunu
    // kanıtla, sonra kapının kapattığını.
    await tickEventScore('user-1', 'OMEGATSU_COMPLETE', 1, NOW);
    expect(prismaMock.liveEvent.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.userLiveEventEntry.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.userLiveEventEntry.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { score: { increment: 1 } } }),
    );
  });

  it('🔴 sözlük DIŞI metrik SKOR İŞLEMEZ — DB satırı yeni efor kaynağı doğuramaz', async () => {
    // `scoreMetric` serbest string olduğu için, kapı olmadan DB'ye yazılan
    // uydurma bir metrik adı doğrudan skor kaynağına dönüşürdü. Kapı ÇAĞIRAN
    // tarafı bağlar: sorguya hiç GİDİLMEZ.
    await tickEventScore('user-1', 'ZZZ_UYDURMA', 1, NOW);
    expect(prismaMock.liveEvent.findMany).not.toHaveBeenCalled();
    expect(prismaMock.userLiveEventEntry.updateMany).not.toHaveBeenCalled();
  });

  it('yazım hatası sınıfı da kapıda durur (TRADE_COMPLETED ≠ TRADE_COMPLETE)', async () => {
    await tickEventScore('user-1', 'TRADE_COMPLETED', 1, NOW);
    expect(prismaMock.userLiveEventEntry.updateMany).not.toHaveBeenCalled();
  });
});
