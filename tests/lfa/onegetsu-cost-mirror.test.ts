import { LFA_CONFIG } from '../../src/features/lfa/lfa.config';

/**
 * İSTEMCİ AYNASININ ÇİVİSİ — bu test bir DAVRANIŞ değil bir SÖZLEŞME sınar.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (V15, 2026-08-17)
 *
 * iOS tarafında oyuncuya ÜÇ yüzeyde sayı gösteriliyor:
 *
 *   · ONE tuşunun alt-etiketi        → "1M P1X"
 *   · OMEG tuşunun alt-etiketi       → "BOSS · 3.7s"
 *   · Onegetsu reddi toast'ı         → "…1M required"
 *
 * Bu sayılar 2026-08-17'ye kadar `Localizable.strings` içine EN ve TR için
 * ayrı ayrı elle yazılmıştı (dört yer) — ve otorite bu repoda. Yani sunucu
 * bedeli değiştirirse istemci üç yüzeyde birden **sessizce yalan söylerdi**;
 * hiçbir kapı bunu yakalamıyordu. Üstelik istemcideki yorum *"sayılar sunucu
 * config'inden"* diyordu, yani yalan **belgelenmiş** hâldeydi.
 *
 * iOS'ta tek kaynak açıldı (`CryptoHighway/Utils/LFACost.swift`) ama **ayna
 * tek başına yetmez**: aynanın bayatladığını söyleyen bir şey olmalı. Bu test
 * o şeydir.
 *
 * ⚠ NE YAPMAZ: sayıyı istemciye TAŞIMAZ. Doğru çözüm `lfa:state_update`
 * payload'ına alan eklemekti; **LFA MEKANİKLERİ DONUK** ve protokole alan
 * eklemek mekanik değişikliktir. Bu yüzden sözleşme testle çivilendi, kodla
 * değil — ve sınırı burada yazılı.
 *
 * 🔴 BU TEST KIRILIRSA YAPILACAK ŞEY, TESTİ GÜNCELLEMEK DEĞİL:
 *    1. `CryptoHighway/Utils/LFACost.swift` içindeki karşılığı güncelle,
 *    2. iOS build + `strings_doctor --strict` koş,
 *    3. SONRA bu testteki beklenen değeri güncelle.
 *    Sırayı ters çevirmek, aynayı bayat bırakıp kapıyı yeşile boyamaktır.
 */

/** iOS `LFACost.onegetsuP1X` — birebir aynı olmalı. */
const IOS_LFACOST_ONEGETSU_P1X = 1_000_000;
/** iOS `LFACost.omegatsuPhaseMs` — birebir aynı olmalı. */
const IOS_LFACOST_OMEGATSU_PHASE_MS = 3_700;

describe('istemci aynası: LFACost.swift', () => {
  it('Onegetsu P1X bedeli iOS aynasıyla AYNI', async () => {
    // Sunucudaki otorite `lfa.service.ts:23`teki modül-özel sabit; export
    // edilmediği için dosya metninden okunur (kaynağı DEĞİŞTİRMEDEN sınamak
    // için: sabiti export etmek, testin uğruna üretim yüzeyi açmak olurdu).
    const fs = await import('fs');
    const path = await import('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../src/features/lfa/lfa.service.ts'),
      'utf8',
    );
    const m = src.match(/const\s+ONEGETSU_P1X_COST\s*=\s*([0-9_]+)/);
    expect(m).not.toBeNull();
    const sunucu = Number(m![1].replace(/_/g, ''));

    expect(sunucu).toBe(IOS_LFACOST_ONEGETSU_P1X);
  });

  it('Omegatsu faz süresi iOS aynasıyla AYNI', () => {
    expect(LFA_CONFIG.OMEGATSU_PHASE_MS).toBe(IOS_LFACOST_OMEGATSU_PHASE_MS);
  });

  it('bedel POZİTİF — 0 olursa sunucu ücretsiz verir ama istemci fiyat gösterir', () => {
    // Bu, aynanın YÖNÜNÜ koruyan sınır: `lfa.service.ts:217` bedeli yalnız
    // `> 0` iken tahsil ediyor. 0'a düşerse sunucu bedava verir, istemci
    // alt-etikette hâlâ bir fiyat gösterir — kimse hata almaz, oyuncu yanlış
    // bilgilendirilir. Testin yakaladığı şey tam olarak bu sessiz hâl.
    expect(IOS_LFACOST_ONEGETSU_P1X).toBeGreaterThan(0);
  });
});
