/**
 * MODIFIER DÜRÜSTLÜĞÜ — metin, motorun YAPMADIĞI şeyi vaat edemez (2026-08-21)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Envanter [181] tek satırı işaret ediyordu (`STREAK_DAY` "multiplier
 * doubled" ↔ `bonusMultiplier: 0.75`). Ölçüm bulgunun çok daha büyük
 * olduğunu gösterdi: yedi modifier'ın `id`'leri MOTORDA HİÇ KULLANILMIYOR.
 *
 *   grep · config DIŞINDA isabet: FIRE_ONLY 1 (Swagger örneği) · NO_DASH 0 ·
 *   BOSS_RUSH 0 · DOUBLE_SPEED 0 · TIMED_FRENZY 0 · PRECISION 0 ·
 *   STREAK_DAY 0. LFA motorunda `modifier` izi: 1 (alakasız yorum).
 *
 * Servisin okuduğu alanlar yalnız `targetScore` ve `bonusMultiplier`. Yani
 * "Swipe inputs disabled" / "Decay clock runs 2× faster" / "drops 1.5×
 * richer" / "Streak multiplier doubled" cümlelerinin HİÇBİRİ gerçekleşmiyordu
 * — ve `DAILY` bayrağı prod'da AÇIK.
 *
 * ⚠ Mekanikleri UYGULAMAK yasaktı (LFA mekaniği DONUK), `bonusMultiplier`
 * değerleri de yerindeydi (kolay gün küçük kese deseni tutarlı). Düzelen
 * şey oyuncunun okuduğu iki alan oldu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Metin MEKANİK vaat edemez — motor `id`'ye bakmıyor.
 * 2. 🔴 "en zengin kese" iddiası VERİYLE tutmalı (en yüksek `bonusMultiplier`).
 * 3. 🔴 "en uzun hedef" iddiası VERİYLE tutmalı (en yüksek `targetScore`).
 * 4. `id` alanları DEĞİŞMEZ — iOS ikon eşlemesi + geçmiş kayıtlar ona bağlı.
 * 5. Ödül formülü sabit: `round(BASE × bonusMultiplier)`.
 */
import fs from 'fs';
import path from 'path';
import {
  DAILY_CHALLENGE_MODIFIERS,
  getModifierForDate,
} from '../../src/features/daily-challenge/daily-challenge.config';

const KAYNAK = path.join(process.cwd(), 'src/features/daily-challenge/daily-challenge.config.ts');

function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const ham = fs.readFileSync(KAYNAK, 'utf-8');
const kod = koduAyikla(ham);

/** Motorun YAPMADIĞI şeyi vaat eden dil. Her biri eski metinlerden alındı. */
const MEKANIK_VAATLER: RegExp[] = [
  /\bdisabled\b/i, //  "Manual taps disabled" · "Swipe inputs disabled"
  /\bamplified\b/i, // "Omegatsu phase amplified"
  /\bdoubled\b/i, //   "Streak multiplier doubled"
  /\d\s*[×x]\s*(faster|richer|slower|longer)/i, // "2× faster" · "1.5× richer"
  /\b(faster|slower)\b/i, // decay hızı iddiası
  /\bricher\b/i,
  /\bdecay\b/i, //     decay mekaniğine atıf
  /\bswipe\b/i, //     girdi mekaniğine atıf
];

describe('Modifier metni — motorun yapmadığını vaat etmez', () => {
  it('🔴 VAKUM KORUMASI: liste gerçekten okundu', () => {
    expect(DAILY_CHALLENGE_MODIFIERS.length).toBeGreaterThanOrEqual(7);
    expect(kod).toContain('bonusMultiplier');
    // Dedektör kör mü — bilinen-kötü cümle YAKALANMALI:
    expect(MEKANIK_VAATLER.some(r => r.test('Swipe inputs disabled.'))).toBe(true);
    expect(MEKANIK_VAATLER.some(r => r.test('Decay clock runs 2× faster.'))).toBe(true);
    expect(MEKANIK_VAATLER.some(r => r.test('Streak multiplier doubled — keep it alive.'))).toBe(true);
    // Ve bugünkü doğru cümlelerden birini YAKALAMAMALI (yanlış alarm yok):
    expect(MEKANIK_VAATLER.some(r => r.test('A short target, a modest purse.'))).toBe(false);
  });

  it('🔴 HİÇBİR METİN MEKANİK VAAT ETMİYOR', () => {
    for (const m of DAILY_CHALLENGE_MODIFIERS) {
      for (const desen of MEKANIK_VAATLER) {
        expect(`${m.id} :: ${m.title} :: ${m.description}`).not.toMatch(desen);
      }
    }
  });

  it('🔴 "EN ZENGİN KESE" İDDİASI VERİYLE TUTUYOR', () => {
    const enYuksek = Math.max(...DAILY_CHALLENGE_MODIFIERS.map(m => m.bonusMultiplier));
    const iddiaEden = DAILY_CHALLENGE_MODIFIERS.filter(m => /richest/i.test(m.description));
    expect(iddiaEden.length).toBe(1); // iddia tekil olmalı
    expect(iddiaEden[0].bonusMultiplier).toBe(enYuksek);
  });

  it('🔴 "EN HAFİF KESE" İDDİASI VERİYLE TUTUYOR', () => {
    const enDusuk = Math.min(...DAILY_CHALLENGE_MODIFIERS.map(m => m.bonusMultiplier));
    const iddiaEden = DAILY_CHALLENGE_MODIFIERS.filter(m => /lightest/i.test(m.description));
    expect(iddiaEden.length).toBe(1);
    expect(iddiaEden[0].bonusMultiplier).toBe(enDusuk);
  });

  it('🔴 "EN UZUN HEDEF" İDDİASI VERİYLE TUTUYOR', () => {
    const enUzun = Math.max(...DAILY_CHALLENGE_MODIFIERS.map(m => m.targetScore));
    const iddiaEden = DAILY_CHALLENGE_MODIFIERS.filter(m => /longest/i.test(m.description));
    expect(iddiaEden.length).toBe(1);
    expect(iddiaEden[0].targetScore).toBe(enUzun);
  });

  it('"BONUS YOK" DİYEN GÜN gerçekten çarpansız (1.0)', () => {
    for (const m of DAILY_CHALLENGE_MODIFIERS) {
      if (/no bonus|no edge/i.test(m.description)) {
        expect(m.bonusMultiplier).toBe(1.0);
      }
    }
  });

  it('"ÇİZGİNİN ÜSTÜNDE ÖDER" diyen gün gerçekten 1.0 ÜSTÜNDE', () => {
    for (const m of DAILY_CHALLENGE_MODIFIERS) {
      if (/above it|above the line/i.test(m.description)) {
        expect(m.bonusMultiplier).toBeGreaterThan(1.0);
      }
    }
  });

  it('🔴 `id` ALANLARI DEĞİŞMEZ — iOS ikonu ve geçmiş kayıtlar bunlara bağlı', () => {
    // Bir `id` yeniden adlandırılırsa: iOS ikon eşlemesi sessizce varsayılana
    // düşer ve geçmiş `DailyChallengeProgress.modifierId` satırları öksüz kalır.
    const beklenen = [
      'FIRE_ONLY', 'NO_DASH', 'BOSS_RUSH', 'DOUBLE_SPEED',
      'TIMED_FRENZY', 'PRECISION', 'STREAK_DAY',
    ];
    expect(DAILY_CHALLENGE_MODIFIERS.map(m => m.id)).toEqual(beklenen);
  });

  it('GÜN SEÇİMİ DETERMİNİSTİK — aynı gün aynı modifier', () => {
    const g = new Date('2026-08-21T12:00:00.000Z');
    expect(getModifierForDate(g).id).toBe(getModifierForDate(new Date('2026-08-21T23:59:00.000Z')).id);
    // Ve farklı günler döner (tek modifier'a saplanmıyor):
    const kume = new Set(
      Array.from({ length: 14 }, (_, i) =>
        getModifierForDate(new Date(Date.UTC(2026, 7, 1 + i))).id),
    );
    expect(kume.size).toBeGreaterThan(1);
  });
});
