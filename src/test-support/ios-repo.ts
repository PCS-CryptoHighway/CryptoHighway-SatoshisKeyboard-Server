/**
 * iOS DEPOSUNUN YERİ — TEK ÇÖZÜCÜ (2026-08-29).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Aynı kural **altı yerde elle kopyalanmıştı**:
 *
 *   process.env.CHW_IOS_DIR ?? path.join(process.cwd(), '../../CryptoHighwayIOS')
 *
 * (`scripts/asc-metadata-drift.ts` · `tests/app/asc-metadata-drift` ·
 * `tests/faz3/hxp-rate-parity` · `tests/faz3/half-up-rounding-ban` ·
 * `tests/subscription/store-promise-parity` ×2) — ve `asc-apply-metadata.ts`
 * YEDİNCİ bir yol kullanıyordu: elle yazılmış mutlak bir ev dizini.
 *
 * 🔴 VE BU KOPYA SESSİZCE ÖLÇMEYİ DURDURDU. `../../` **çalışma dizinine
 * göreli**: ana checkout'tan doğru, bir **git worktree'sinden yanlış**
 * (`<repo>/.claude/CryptoHighwayIOS` diye arıyor). KUŞAK 0'ın tamamı bir
 * worktree'den koştu; o turlarda bu nöbetlerin çapraz-depo yarısı **hiç
 * çalışmadı** ve süit yine de **yeşil** raporladı — uyarı yalnız konsola
 * düşüyordu.
 *
 * Yani başarısızlık, başarının şekline sahipti ([[feedback_vakum_basari]])
 * ve bir aracın VARLIĞI kapsamını göstermiyordu ([[feedback_arac_kapsami]]).
 *
 * ═══ ÇÖZÜM: GÖRELİ SAYMA YOK, YUKARI ARAMA VAR ═══════════════════════════
 * Kaç seviye yukarı çıkılacağını SAYMAK, çağıranın nerede durduğuna bağlı
 * bir varsayımdır. Bunun yerine kök, `cwd`den başlayıp **yukarı doğru
 * aranır**: hangi atada `CryptoHighwayIOS/` varsa odur. Worktree'den de,
 * ana checkout'tan da, herhangi bir derinlikten de aynı cevabı verir.
 *
 * ⚠ BULAMAZSA `null` DÖNER — uydurmaz. Çağıranlar bugün zaten "ölçülemedi"
 * dalını dürüstçe yazıyor ("Bu bir '0 sorun' DEĞİLDİR"); o dürüstlük
 * korunur, yalnız artık gereksiz yere tetiklenmez.
 */
import fs from 'fs';
import path from 'path';

/** Aranan dizin adı — iOS deposunun klasör adı. */
const IOS_KLASOR = 'CryptoHighwayIOS';

/** Mağaza metni spec'inin depo içindeki yolu. */
export const SPEC_ALT_YOL = 'AppStoreSubmission/app-store-metadata.md';

/**
 * iOS deposunun kökü.
 *
 * Öncelik: `CHW_IOS_DIR` (açık beyan) → `cwd`den yukarı arama → `null`.
 */
export function iosRepoKoku(baslangic = process.cwd()): string | null {
  const acik = process.env.CHW_IOS_DIR;
  if (acik) return fs.existsSync(acik) ? path.resolve(acik) : null;

  let dizin = path.resolve(baslangic);
  // Kök dizine ulaşana kadar yukarı çık. `path.dirname('/')  === '/'` olduğu
  // için döngü kendi kendine biter; sayaç uydurulmaz.
  for (;;) {
    const aday = path.join(dizin, IOS_KLASOR);
    if (fs.existsSync(aday)) return aday;
    const ust = path.dirname(dizin);
    if (ust === dizin) return null;
    dizin = ust;
  }
}

/**
 * Mağaza metni spec dosyasının yolu.
 *
 * Öncelik: `SPEC_PATH` (açık dosya) → iOS kökü + alt yol → `null`.
 * Dosya gerçekten VAR mı diye bakar — var olmayan bir yol döndürmek,
 * çağırana "buldum" demenin yanlış şeklidir.
 */
export function magazaSpecYolu(baslangic = process.cwd()): string | null {
  const acik = process.env.SPEC_PATH;
  if (acik) return fs.existsSync(acik) ? path.resolve(acik) : null;

  const kok = iosRepoKoku(baslangic);
  if (!kok) return null;
  const yol = path.join(kok, SPEC_ALT_YOL);
  return fs.existsSync(yol) ? yol : null;
}
