/**
 * HAFTALIK RAY — bugünden sonraki 6 gün, sunucu sözleşmesi (2026-09-04, İÇ-A6)
 *
 * ═══ KAPATILAN BOŞLUK ═════════════════════════════════════════════════════
 * `TodayChallengeResponse` yalnız BUGÜNÜ dönüyordu; oyuncu haftanın rayını
 * göremiyordu. Veri hazırdı: 7 modifier + `getModifierForDate` = `dayKey % 7`
 * ⇒ SABİT haftalık döngü (node ile ölçüldü: her Pazartesi TIMED_FRENZY
 * "Deep Water"). Bu kalem yalnız ZARFI genişletir: `upcoming` = yarından
 * itibaren 6 gün. Modifier `id`/`targetScore`/`bonusMultiplier` DEĞİŞMEZ.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 VAKUM: `upcoming` tam 6 giriş (bugünle 7 = bir tam döngü).
 * 2. 🔴 Tarihler ARDIŞIK ve yarından başlar; her girişin modifier'ı
 *    `getModifierForDate(o tarih)` ile birebir. ⚠ Yalnız "kendi tarihiyle
 *    tutarlı" demek YETMEZ: adım 2 güne çıksa (i+1)*DAY_MS*2 yine 7 farklı
 *    id verir (ölçüldü: idx 0,2,4,6,1,3,5). Ardışıklık AYRICA iddia edilir.
 * 3. 🔴 bugün + 6 = 7 FARKLI id ve küme tam config kümesi — tek döngü.
 * 4. 🔴 Pazartesi → TIMED_FRENZY: hafta günü sabitliği. Ray bir TAKVİMDİR;
 *    döngü uzunluğu 7'den saparsa (`% 6`) hafta günü anlamını yitirir.
 *
 * Karanlık vaat yok: ray herkese aynı deterministik takvimdir, tarih/ödül
 * vaadi değildir. LFA mekaniği DONUK — ray salt gösterim.
 */
// Redis test ortamında kapalı — bu süitin konusu DEĞİL, sabitlenir (tek
// değişken kuralı; kardeş süit `bugunku-zincir.test.ts` ile aynı mock).
jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn().mockResolvedValue(null), set: jest.fn(), setEx: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

import prisma from '../../src/core/config/db';
import {
  DAILY_CHALLENGE_MODIFIERS,
  getModifierForDate,
} from '../../src/features/daily-challenge/daily-challenge.config';
import {
  getTodayChallenge,
  TodayChallengeResponse,
} from '../../src/features/daily-challenge/daily-challenge.service';
import { DAY_MS } from '../../src/utils/time';

const PAZARTESI = 1; // Date#getUTCDay — 0 Pazar, 1 Pazartesi

const utcGun = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const isoGun = (d: Date): string => d.toISOString().slice(0, 10);

let cevap: TodayChallengeResponse;

/** `upcoming` yoksa iddia SESSİZCE geçmesin — açık hata. */
const ray = (): NonNullable<TodayChallengeResponse['upcoming']> => {
  if (!cevap.upcoming) throw new Error('`upcoming` zarfta yok');
  return cevap.upcoming;
};

beforeAll(async () => {
  // Tek çağrı; tüm iddialar zarfın KENDİ `date`inden türer (gece yarısı
  // geçişinde sahte kırmızı yok).
  cevap = await getTodayChallenge();
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Haftalık ray — bugünden sonraki 6 gün', () => {
  it('🔴 VAKUM KORUMASI: `upcoming` var ve TAM 6 giriş', () => {
    expect(cevap.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Array.isArray(cevap.upcoming)).toBe(true);
    expect(ray()).toHaveLength(6);
    // Döngü iddiası 7 modifier'a dayanır — liste gerçekten 7.
    expect(DAILY_CHALLENGE_MODIFIERS).toHaveLength(7);
  });

  it('🔴 TARİHLER ARDIŞIK, yarından başlar; modifier O GÜNÜN modifier\'ı', () => {
    const bugun = utcGun(cevap.date);
    ray().forEach((giris, i) => {
      const beklenenGun = new Date(bugun.getTime() + (i + 1) * DAY_MS);
      expect(giris.date).toBe(isoGun(beklenenGun));
      expect(giris.modifier).toEqual(getModifierForDate(beklenenGun));
    });
  });

  it('🔴 BUGÜN + 6 = 7 FARKLI modifier — tek döngü, tekrar yok, dışarıdan id yok', () => {
    const idler = [cevap.modifier.id, ...ray().map(g => g.modifier.id)];
    expect(new Set(idler).size).toBe(7);
    expect([...idler].sort()).toEqual(DAILY_CHALLENGE_MODIFIERS.map(m => m.id).sort());
  });

  it('🔴 PAZARTESİ → TIMED_FRENZY — hafta günü sabit', () => {
    // (a) Zarftaki 7 günün TAM BİR Pazartesisi var ve o TIMED_FRENZY.
    const hafta = [{ date: cevap.date, modifier: cevap.modifier }, ...ray()];
    const pazartesiler = hafta.filter(g => utcGun(g.date).getUTCDay() === PAZARTESI);
    expect(pazartesiler).toHaveLength(1);
    expect(pazartesiler[0].modifier.id).toBe('TIMED_FRENZY');
    // (b) Takvimden bağımsız: birbirinden uzak dört Pazartesi de aynı gün.
    for (const iso of ['2025-12-29', '2026-09-07', '2026-09-14', '2027-01-04']) {
      const d = utcGun(iso);
      expect(d.getUTCDay()).toBe(PAZARTESI); // tarih listesi kendini sınar
      expect(getModifierForDate(d).id).toBe('TIMED_FRENZY');
    }
  });
});
