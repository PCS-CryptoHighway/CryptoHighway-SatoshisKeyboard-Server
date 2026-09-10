/**
 * ÖLÜ TAHTA SLUG ÖLÇÜMÜ — indeks:1.11 (2026-09-10)
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * `dailychallenge` / `achievements` / `wallet` 2026-05-04'ten beri sunucuda
 * boş stub döndürür (Guideline 2.1: eski istemci 400 görmesin). iOS'ta seçenek
 * 2026-09-04'te SÖKÜLDÜ (`LBModule` 7 → 4). Stub'ı silmenin şartı *"sahadaki
 * istemciler bu slug'ları artık göndermiyor"* kanıtıdır ve o kanıt bugün
 * ALINAMIYOR: prod pm2 logları istek yolu kaydetmiyor (6000 satırda
 * `GET `/`POST ` = 0 — DURUM 2026-09-09 ④). Bu dosya o alet boşluğunu
 * kapatır: ölü slug istendiğinde TEK yapısal satır —
 *
 *     logger.info('leaderboard.olu_slug', { slug, appBuild })
 *
 * Kanıt birikince (N gün 0 satır) stub silinir; birikmezse silinmez.
 * Ölçülmeden karar yok.
 *
 * ═══ PII YOK ═════════════════════════════════════════════════════════════
 * userId · e-posta · IP · ham User-Agent YAZILMAZ. Yük tam olarak iki
 * anahtardır: `slug` + `appBuild`. Nöbet bunu anahtar-anahtar sayar.
 *
 * ═══ appBuild NEREDEN ════════════════════════════════════════════════════
 * Sunucuda `x-app-build` benzeri bir başlık SÖZLEŞMESİ YOK (ölçüldü: iOS
 * `APIClient.send` yalnız Content-Type / Accept / Accept-Language koyar;
 * uç başına `X-Side-Semantics` · `X-TpSl-Semantics` · `x-install-id` var,
 * build başlığı yok). Ama URLSession'ın VARSAYILAN User-Agent'ı
 * `<CFBundleName>/<CFBundleVersion> CFNetwork/… Darwin/…` biçimindedir ve
 * iOS bunu EZMİYOR (`forHTTPHeaderField: "User-Agent"` yok). Yani build
 * bugün her istekte ZATEN geliyor — bir sözleşme değil, platform varsayılanı.
 * Ayrıştırılamıyorsa `null` yazılır; uydurma yok. Ham UA asla loglanmaz.
 *
 * ⚠ Emin olunan: iOS UA'yı ezmiyor; PRODUCT_NAME = CryptoHighway. Emin
 *   olunmayan: sahadaki ilk satır gelene dek sayının CFBundleVersion (362)
 *   mi CFBundleShortVersionString (1.2) mi olduğu — desen ikisini de alır
 *   (`[0-9.]+`), ilk gerçek satır hangisi olduğunu söyler.
 */
import logger from '../../core/config/logger';

/** Sunucu switch'inde `getEmptyLeaderboard`a düşen etiketler — parite nöbeti var. */
export const OLU_TAHTA_SLUGLARI: ReadonlyArray<string> = ['dailychallenge', 'achievements', 'wallet'];

export const OLU_SLUG_OLAYI = 'leaderboard.olu_slug';

const UA_DESENI = /^CryptoHighway\/([0-9][0-9.]*)(?:\s|$)/;

/** `CryptoHighway/362 CFNetwork/… Darwin/…` → `"362"`; başka her şey → `null`. */
export function appBuildFromUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const m = UA_DESENI.exec(ua.trim());
  return m ? m[1] : null;
}

/** Ölü slug istendi: tek yapısal satır, PII yok. */
export function oluSlugOlc(slug: string, appBuild: string | null): void {
  logger.info(OLU_SLUG_OLAYI, { slug, appBuild });
}
