/**
 * KULLANICI ADI UGC KAPISI — TEK YER (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Kural-bazlı tarama (`isProfane` kullanıcıları) iki yüzey buldu: `chat` ve
 * `identity-claim`. **KAYIT ANI listede yoktu.**
 *
 * `usernameSchema` yalnız uzunluk + karakter seti denetliyor; `isProfane` ve
 * rezerve `bot_` öneki YALNIZ isim töreninde (`claimIdentity`) sorulmuştu.
 * Yani oyuncu **kayıt olurken** küfürlü ya da bot-taklidi bir ad seçebiliyor,
 * töreni hiç açmadan o adla oynayabiliyordu.
 *
 * Ve gerekçe `identity-claim`in kendi yorumunda yazılıydı:
 *   *"Global leaderboard bu ismi herkese gösterir — kapı sunucuda, istemci
 *    nezaketinde değil."*
 * Sıralama, kayıt anında seçilen adı da gösteriyor.
 *
 * ⚠ App Store 1.2: kullanıcı içeriği taşıyan uygulamada filtre ZORUNLU.
 * Filtrenin bir kapıda olup diğerinde olmaması, olmamasıyla aynı sonucu
 * verir ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ═══ NEDEN KOPYALANMADI ══════════════════════════════════════════════════
 * İki satırı kayıt yoluna KOPYALAMAK en kısa yoldu ve kuralı ikiye
 * bölerdi: biri sertleşince öteki sessizce eski kuralı uygulamaya devam
 * ederdi. Kural buraya çıkarıldı; **iki yüzey de bunu çağırır**.
 *
 * ⚠ Hata kodları DEĞİŞMEDİ (`USERNAME_NOT_ALLOWED` / `USERNAME_RESERVED`):
 * istemci onları zaten tanıyor, sözleşme korunur.
 */
import { HttpError } from '../../core/types/error';
import { isProfane } from '../../utils/profane';
import { BOT_ID_PREFIX } from '../bots/bot.identity';

/**
 * Oyuncunun SEÇTİĞİ bir kullanıcı adı kabul edilebilir mi.
 *
 * ⚠ Sunucunun ÜRETTİĞİ adlar (misafir kod adı) bu kapıdan geçmez ve
 * geçmemeli: üretim listesi zaten temiz, ve `bot_` öneki üretilmiyor.
 */
export function assertUsernameAllowed(username: string): void {
  if (isProfane(username)) {
    throw new HttpError(400, 'This name is not allowed', undefined, 'USERNAME_NOT_ALLOWED');
  }
  if (username.toLowerCase().startsWith(BOT_ID_PREFIX)) {
    throw new HttpError(400, 'This name is reserved', undefined, 'USERNAME_RESERVED');
  }
}
