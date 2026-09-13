/**
 * ═══ SAHTE RAKİP KALKANI — MUTLAK YASAK AÇIĞA DÜŞEMEZ ════════════════════
 *
 * 🔴 NİYE VAR (2026-09-14, Authenticity avı).
 *
 * `leaderboard.service.ts` şunu büyük harfle yazıyor:
 *
 *     ⚠ SAHTE RAKİP MUTLAK YASAK (25.8): bot satırları hem sayıma hem
 *       "üstteki" seçimine girmez — üstündeki kişi bir bot olamaz.
 *
 * Ama uygulama şöyleydi:
 *
 *     const disari = [userId, ...(botIds ? [...botIds] : [])];
 *
 * `getBotUserIds()` DB okuması düşer ve bayat önbellek de yoksa `null` döner
 * (bu KASITLI: `bot.identity.ts` "boş küme dönmez, `null` döner" diyor).
 * O anda dışlama listesi YALNIZ `[userId]` olurdu ⇒ **filtre hiç
 * uygulanmazdı.** Yani kalkan arızasında oyuncuya kullanıcı adı, avatarı ve
 * "kaç gündür rakipsiniz" geçmişiyle UYDURMA bir rakip gösterilebilirdi —
 * hem de oyunun *"bu tahta satın alınamaz"* dediği TEK yüzeyde.
 *
 * ⇒ YASA: MUTLAK bir yasak, kalkan okunamadığında AÇIĞA düşemez. Kalkan
 *   yoksa satır ÇİZİLMEZ — ve bu dürüst bozulma yolu ZATEN yazılıydı
 *   ("oyuncu tahtada değilse `null` döner, istemci satır çizmez"); yalnız
 *   bu dala bağlanmamıştı.
 *
 * ══ MÜHÜR SINIRI — DÖRDÜNCÜ OKUMA KASITLI AÇIK ═══════════════════════════
 * `getStreakBoardLeaderboard` (tahta LİSTESİ) kalkan arızasında filtreyi
 * düşürür ve bu bir kusur DEĞİL, mühürlü bir karardır:
 * `bot.identity.ts` → **"Bot SIRALAMADA GÖRÜNÜR, ÖDÜL DAĞITIMINDA YOKTUR"**
 * + 2026-08-17 kimlik hükmü (bot görünür kalır ama SİSTEM AKTÖRÜ adı/rozeti
 * taşır; `BOTS_ENABLED` bugün KAPALI). Bu süit o üç KARAR yüzeyini kapatır:
 *   ① `ustundekiInsan` — "üstündeki kişi" (bir SATIR, kimlikli)
 *   ② `lfaSira`        — "senin sıran" (bir SAYI)
 *   ③ `streakSiram`    — "senin sıran" (bir SAYI)
 * Listeyi kapatmaz; liste mührün alanıdır. Sonraki denetim "üçü kapalı,
 * dördüncüsü değil" derse cevabı burasıdır.
 *
 * ⚠ NİYE DB YOK: bu yasa bir KARAR DALIDIR, veri değil. Kalkan düşüşü ancak
 *   modül taklidiyle (`jest.mock`) kurulabilir; DB'nin arkasına konan bir
 *   karar, mutasyonu "seed eksik" gürültüsünün altında saklardı.
 */
import * as fs from 'fs';
import * as path from 'path';

const KAYNAK = path.join(
  __dirname, '..', '..', 'src', 'features', 'leaderboard', 'leaderboard.service.ts',
);

/** Yorum kodu taklit eder: metin nöbeti önce yorumu ayıklar. */
const yorumsuz = (kod: string): string =>
  kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const kod = (): string => yorumsuz(fs.readFileSync(KAYNAK, 'utf-8'));

/** Bir fonksiyonun GÖVDESİ — kolon-0 `}` ilk kapanışa kadar. */
function govde(ad: string): string {
  const k = kod();
  const bas = k.search(new RegExp(`(?:async\\s+)?function\\s+${ad}\\s*\\(`));
  if (bas < 0) return '';
  const son = k.indexOf('\n}', bas);
  return son < 0 ? '' : k.slice(bas, son);
}

/** Kalkanı okuyup `null`da ERKEN DÖNEN dal — tek satırlık da, bloklu da. */
// ⚠ `[^}]*` KULLANILMAZ: blok gövdesinde `logger.warn('…', { userId })` gibi
//   iç süslü parantezler var; sınırlı-tembel `[\s\S]{0,400}?` ile yürünür.
const KAPALI_DAL =
  /if\s*\(\s*\w+\s*===\s*null\s*\)\s*(?:return null;|\{[\s\S]{0,400}?return null;)/;

describe('YASA-1 — KALKAN SESSİZCE BOŞ KÜMEYE ÇEVRİLEMEZ', () => {
  it('`getBotUserIds()` sonucu boş diziye düşürülmüyor', () => {
    // Eski kusurun İMZASI: `botIds ? [...botIds] : []`.
    expect(/\?\s*\[\s*\.\.\.\s*\w+\s*\]\s*:\s*\[\s*\]/.test(kod())).toBe(false);
  });

  it('`getExcludedRewardUserIds()` sonucu boş diziye düşürülmüyor', () => {
    expect(/\w+\s*\?\s*Array\.from\(\w+\)\s*:\s*\[\s*\]/.test(kod())).toBe(false);
  });
});

describe('YASA-2 — ÜÇ KARAR YÜZEYİ KALKAN YOKSA SATIR/SAYI BASMAZ', () => {
  // ① kimlikli SATIR, ②③ SAYI. Üçü de "uydurma" üretemez.
  const YUZEYLER: Array<[string, string]> = [
    ['ustundekiInsan', 'getBotUserIds'],
    ['lfaSira', 'getBotUserIds'],
    ['streakSiram', 'getExcludedRewardUserIds'],
  ];

  it.each(YUZEYLER)('`%s` kalkanı okur VE null dalında erken döner', (ad, kalkanAdi) => {
    const g = govde(ad);
    // VAKUM: fonksiyon gerçekten bulundu mu? (ad değişirse yasa susmasın)
    expect(g.length).toBeGreaterThan(80);
    expect(g).toContain(`${kalkanAdi}()`);
    expect(KAPALI_DAL.test(g)).toBe(true);
  });

  it('VAKUM — gövde çıkarıcı yanlış fonksiyonu yakalamıyor', () => {
    // Olmayan bir ad boş gövde vermeli; yoksa `expect(...).toContain` her
    // şeyi TÜM DOSYADA arar ve yasa hiçbir şey ölçmez.
    expect(govde('buFonksiyonYok')).toBe('');
    // Ve iki ayrı yüzey AYNI gövdeyi vermemeli.
    expect(govde('lfaSira')).not.toBe(govde('streakSiram'));
  });

  it('VAKUM — yorum ayıklama çalışıyor (yorum kodu taklit eder)', () => {
    const ham = fs.readFileSync(KAYNAK, 'utf-8');
    expect(yorumsuz(ham).length).toBeLessThan(ham.length);
    expect(ham).toContain('SAHTE RAKİP MUTLAK YASAK');
    expect(yorumsuz(ham)).not.toContain('SAHTE RAKİP MUTLAK YASAK');
  });
});

describe('YASA-3 — KALKAN ARGÜMANDIR, YAN ETKİ DEĞİL', () => {
  it('`ustumdekilerWhere` kalkanı İÇERİDE okumaz — dışarıdan alır', () => {
    const g = govde('ustumdekilerWhere');
    // VAKUM: fonksiyon gerçekten bulundu mu?
    expect(g.length).toBeGreaterThan(80);
    // İçeride kalkan okuması OLMAMALI — çağıran `null`ı GÖRMEK zorunda.
    expect(g).not.toContain('getBotUserIds(');
    // Ve kalkanı parametre olarak almalı — NULL OLAMAYAN bir tiple.
    //
    // 🔴 BU ÇIPA BİR MUTASYON TARAFINDAN SIKILDI (M7, 2026-09-14). Önceki
    //    hâli `/kalkan:\s*ReadonlySet<string>/` idi ve `ReadonlySet<string>
    //    | null` ona DA uyuyordu — yani yasa, kendi koruduğu şeyi (tipin
    //    `null`ı DIŞARIDA tutması) ölçmüyordu. Virgül zorunlu kılınarak
    //    birleşim tipi kapatıldı. Yasanın gücü çıpanın KESİNLİĞİ kadardır.
    expect(g).toMatch(/kalkan:\s*ReadonlySet<string>\s*,/);
  });
});
