/**
 * Daily LFA Challenge — Configuration
 *
 * Plan §16.3 — gated Signal tab transformation. Each day the system
 * picks one modifier from this rotation. Modifier deterministically
 * derived from UTC date so the same day → same challenge for everyone.
 *
 * LFA Mechanics LOCKED (memory feedback_lfa_locked.md): modifiers ONLY
 * tweak existing LFA parameters (cps cap, dash multiplier, fire stacks,
 * omegatsu duration). No new mechanic introduced.
 *
 * Each modifier carries:
 *   - id: stable identifier for analytics + iOS deep-link
 *   - title: short brand-style headline
 *   - description: one-line rule explanation
 * ⚖ HEDEF KALİBRASYONU — ÖLÇÜLDÜ, DEĞİŞTİRİLMEDİ (2026-08-22).
 *   Reader'a soruldu, cevap: *"kalibrasyonu bilemiyorum"* ⇒ §4.10.A gereği
 *   ölçüm karar verir. Zincir koddan ölçüldü:
 *     tap → (≤1,9 sn) Ultimate → (≤4,0 sn) Omegatsu = 1 chain
 *     Omegatsu FAZI 3,7 sn ⇒ chain'in ALT SINIRI 3,7 sn
 *     50 chain ≈ 3 dakika · 100 chain ≈ 6 dakika kesintisiz oyun
 *   Hedefler bu ölçekte MAKUL ve oyuncu metniyle uyumlu
 *   (*"A short target, a modest purse. Show up and finish it."*).
 *
 *   🔴 VE BU ÖLÇÜM KENDİ ÖNCEKİ İDDİAMI ÇÜRÜTTÜ: `dailyChainCount` düzeltmesi
 *   inerken *"bu meydan okumayı ZOR yapar"* yazmıştım. Zor yapmıyor —
 *   3-6 dakikalık odaklı bir oturum yetiyor. Sayı DEĞİŞTİRİLMEDİ.
 *
 *   ⚠ Gerçek kalibrasyon verisi ilk kohortla gelir: `dailyChainCount`
 *   dağılımına bakılır (kaç oyuncu eşiği geçiyor). O güne kadar config'te
 *   yazılı olan uygulanır — sayı UYDURULMAZ.
 *
 *   - bonusMultiplier: ödül ÇARPANI (ek-yüzde DEĞİL).
 *     🔴 BU SATIR YANLIŞ YAZILMIŞTI ve iOS onu okuyup ekrana taşıdı
 *     (2026-08-22): *"0.5 = +50%"* diyordu, oysa servis
 *     `rewardP1x = round(DAILY_REWARD_BASE_P1X * bonusMultiplier)` uyguluyor.
 *     Yani 0.5 bir BONUS değil, taban ödülün YARISI. Yedi modifier'ın beşi
 *     (0.5 · 0.75 · 1.0 · 1.0 · 0.75) tabanın altında ya da eşit — ama iOS
 *     hepsini altın renkli bir "+%" rozetiyle bonus diye basıyordu.
 *     Ölçüm: base 100 P1X ⇒ FIRE_ONLY 50 · NO_DASH 75 · BOSS_RUSH 100.
 *     Gösterim sunucunun gerçeğine hizalandı (çarpan olarak basılıyor);
 *     ÇARPANLARIN KENDİSİ bir kalibrasyon kararıdır ve Reader'ın alanıdır.
 *   - targetScore: minimum chain count to "complete" the challenge
 */

export type DailyChallengeModifier = {
  id: string;
  title: string;
  description: string;
  /** TR (2026-10-08): ad kanonik oyun adı, iki dilde aynı; gövde Türkçe.
   *  EN alanlar aynen kalır; istemci oyuncunun diline göre seçer. */
  tr: { title: string; description: string };
  bonusMultiplier: number; // 0.5..2.0
  targetScore: number;     // chain count threshold
};

/**
 * 2026-05-05 — Daily MARKET position offer.
 *
 * User spec: admin web → backend → mobile. Sticky pattern — yeni offer
 * gelmedikçe bir önceki kalır. Deterministic fallback YOK; DB boşsa
 * marketOffer null döner ve iOS "Play LFA Challenge" CTA'sına fallback eder.
 *
 * iOS dumb client: descriptor'ı render eder, hiçbir karar veremez.
 * Apple compliance: iOS app admin endpoint'lerine erişmez; admin write
 * path web tarafında.
 *
 * coin/side artık enum değil string — admin paneli yeni coin eklemek
 * istediğinde backend deploy gerekmesin.
 */
export type MarketOffer = {
  coin: string;       // "BTC" | "ETH" | "SOL" | future
  /**
   * Admin'in DB'ye yazdığı HAM kelime ("ATTACK" | "REINFORCE"). **DONUK.**
   * Sahadaki iOS bu alanı katı bir enum ile decode ediyor (yalnız ATTACK /
   * REINFORCE); başka bir kelime yazmak TÜM daily-challenge yanıtının decode
   * edilmesini engeller (ekran boş kalır). Doğru yön için `direction`.
   */
  side: string;
  /**
   * ADDITIVE — doğru yön ("LONG" | "SHORT"), `sanitize-side.ts` sözlüğünden
   * türetilir. Yalnız yeni istemci okur; eski istemci bilmediği alanı yok
   * sayar. Ham kelime çözülemezse alan hiç basılmaz.
   */
  direction?: 'LONG' | 'SHORT';
  sizeP1x: number;
  leverage: number;
  note?: string;
};

/* ══════════════════════════════════════════════════════════════════════════
 * 🔴 YEDİ MODIFIER MEKANİK VAAT EDİYORDU — HİÇBİRİ UYGULANMIYORDU (2026-08-21)
 *
 * Envanter [181] tek bir satırı işaret ediyordu: `STREAK_DAY` copy'si
 * *"Streak multiplier **doubled**"* derken `bonusMultiplier: 0.75`.
 * Ölçüm daha derine indi ve bulgu ÇOK DAHA BÜYÜK çıktı.
 *
 * ═══ ÖLÇÜM: modifier `id`'leri MOTORDA HİÇ KULLANILMIYOR ═════════════════
 *   grep · her `id` için config DIŞINDA isabet:
 *     FIRE_ONLY 1 (o da `daily-challenge.route.ts`teki SWAGGER ÖRNEĞİ) ·
 *     NO_DASH 0 · BOSS_RUSH 0 · DOUBLE_SPEED 0 · TIMED_FRENZY 0 ·
 *     PRECISION 0 · STREAK_DAY 0
 *   LFA motorunda (`src/features/lfa/`) `modifier` izi: 1, o da alakasız
 *   bir yorum. Servisin okuduğu ALANLAR yalnız ikisi:
 *     `targetScore`     → kaç chain gerekiyor
 *     `bonusMultiplier` → ödül (`DAILY_REWARD_BASE_P1X(100) × mult`)
 *   iOS tarafı `id`yi yalnız İKON eşlemesinde kullanıyor ve açıklamayı
 *   `Text(modifier.description)` ile backend'den OLDUĞU GİBİ basıyor.
 *
 * Yani oyuncu her gün farklı bir OYUN KURALI olduğunu sanıyordu:
 *   "Manual taps disabled in scoring" → manuel tap'ler SAYILMAYA DEVAM ediyor
 *   "Swipe inputs disabled"           → swipe ÇALIŞIYOR
 *   "Omegatsu phase amplified"        → hiçbir şey güçlendirilmiyor
 *   "Decay clock runs 2× faster"      → decay AYNI
 *   "drops 1.5× richer"               → drop havuzu değişmiyor
 *   "Streak multiplier doubled"       → çarpan yok; üstelik ödül 0,75× (%25 AZ)
 * Değişen tek şey hedef ve kese. Turnusol **T4 DÜRÜST** ihlali, ve `DAILY`
 * bayrağı prod'da AÇIK — yani canlı.
 *
 * ═══ NEDEN METİN DÜZELDİ, DEĞER DEĞİL ═══════════════════════════════════
 * İki yol vardı: (a) mekanikleri gerçekten uygula, (b) metni gerçeğe uydur.
 * (a) YASAK: decay hızı · tap sayımı · swipe · drop havuzu · Omegatsu fazı
 * LFA mekaniğidir ve LFA mekaniği DONUK ([[feedback-lfa-locked]]).
 * (b) skill yetkisindedir (copy/ton/adlandırma) ve LFA'ya dokunmaz.
 *
 * `bonusMultiplier` değerlerine DE dokunulmadı, çünkü desen tutarlı:
 *   target 50→0.5 · 50→0.75 · 60→0.75 · 70→1.25 · 80→1.0 · 90→1.5 · 100→1.0
 * Kolay gün küçük kese, zor gün büyük kese. `STREAK_DAY` (50 hedef / 0,75)
 * o desende YERİNDE — yalan söyleyen metindi. Ödülü 2×'e çıkarmak bir
 * EKONOMİ kararıdır ve bu kalemin kapsamı değildir.
 *
 * ⚠ `id` DEĞİŞMEZ: iOS ikon eşlemesi, `getModifierForDate` deterministik
 * seçimi ve geçmiş `DailyChallengeProgress.modifierId` kayıtları ona bağlı.
 * Değişen yalnız oyuncunun OKUDUĞU iki alan.
 *
 * ⚠ Metinler burada hardcoded EN — backend içerik i18n'i yok (§4.12.D, yazılı
 * borç). Bu kalem o borcu kapatmaz; yalan söyleyen cümleyi kapatır.
 * 2026-10-08: her değiştirici `tr` taşır (ad aynı, gövde TR; sözler iOS TR'nin
 * "kese"si; EN "board" = haftanın hedef + kese listesi → KARAR 59 n görev
 * panosu → "pano"). Nöbet `tests/daily-challenge/modifier-iki-dil.test.ts`
 * + `tests/sk/tr-pano.test.ts`.
 * ══════════════════════════════════════════════════════════════════════════ */
export const DAILY_CHALLENGE_MODIFIERS: DailyChallengeModifier[] = [
  {
    id: 'FIRE_ONLY',
    title: 'Short Watch',
    description: 'A short target — and the lightest purse on the board.',
    tr: { title: 'Short Watch', description: 'Kısa bir hedef — ve panodaki en hafif kese.' },
    bonusMultiplier: 0.5,
    targetScore: 50,
  },
  {
    id: 'NO_DASH',
    title: 'Steady Hand',
    description: 'A short target, a modest purse. Show up and finish it.',
    tr: { title: 'Steady Hand', description: 'Kısa bir hedef, mütevazı bir kese. Gel ve bitir.' },
    bonusMultiplier: 0.75,
    targetScore: 60,
  },
  {
    id: 'BOSS_RUSH',
    title: 'Even Ground',
    description: 'No edge, no penalty. The board pays exactly what it says.',
    tr: { title: 'Even Ground', description: 'Ne üstünlük ne ceza. Pano tam yazdığını öder.' },
    bonusMultiplier: 1.0,
    targetScore: 80,
  },
  {
    id: 'DOUBLE_SPEED',
    title: 'Above the Line',
    description: 'A middling target that pays above it.',
    tr: { title: 'Above the Line', description: 'Orta bir hedef, karşılığından fazlasını öder.' },
    bonusMultiplier: 1.25,
    targetScore: 70,
  },
  {
    id: 'TIMED_FRENZY',
    title: 'Deep Water',
    description: 'A long target — and the richest purse on the board.',
    tr: { title: 'Deep Water', description: 'Uzun bir hedef — ve panodaki en zengin kese.' },
    bonusMultiplier: 1.5,
    targetScore: 90,
  },
  {
    id: 'PRECISION',
    title: 'The Long Road',
    description: 'The longest target on the board. Plain pay, no bonus.',
    tr: { title: 'The Long Road', description: 'Panodaki en uzun hedef. Düz ödeme, ek yok.' },
    bonusMultiplier: 1.0,
    targetScore: 100,
  },
  {
    id: 'STREAK_DAY',
    title: 'Keep the Chain',
    description: 'A short target. The point is not the purse — it is the day.',
    tr: { title: 'Keep the Chain', description: 'Kısa bir hedef. Mesele kese değil — gün.' },
    bonusMultiplier: 0.75,
    targetScore: 50,
  },
];

/**
 * Daily seed → modifier index. Deterministic per UTC day.
 * Same day across users = same modifier; different days = rotate.
 */
export function getModifierForDate(date: Date): DailyChallengeModifier {
  // ISO date string → numeric hash → modulo modifier count.
  const dayKey = Math.floor(date.getTime() / (24 * 60 * 60 * 1000));
  const idx = dayKey % DAILY_CHALLENGE_MODIFIERS.length;
  // Defensive fallback (shouldn't happen with non-empty array).
  return DAILY_CHALLENGE_MODIFIERS[idx] ?? DAILY_CHALLENGE_MODIFIERS[0];
}
