/**
 * SK — Satoshi's Keyboard yüzeyinin sunucu tarafı (M1-B1, 2026-09-21)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Bugün iki şey verir: **sunucu saati** ve **bootstrap**. İkisi de uyanışın
 * (M1-C) ilk milisaniyesinde gereken şeylerdir: istemci daha oturum
 * açmadan, ekranın zamanlamasını ve hangi yüzeylerin açık olduğunu bilmek
 * zorundadır.
 *
 * ═══ KAPALI DOĞAR — VE BU BİR CÜMLE DEĞİL, BİR KAPI ═══════════════════════
 * Koruma kuralı 4: 2.0 üretime ancak M9'da, kapalı doğan `SK_*` bayraklarıyla
 * iner. Bu yüzden `/sk` yüzeyinin TAMAMI tek bir bayrağın arkasındadır:
 * `SK_BOOTSTRAP_ENABLED`. Bayrak kapalıyken uçlar **404** döner.
 *
 * ⚠ NEDEN 404, NEDEN 403 YA DA 503 DEĞİL: kapalı bir 2.0 yüzeyi, 1.3
 *   istemcisi ve dışarıdan bakan herkes için **var olmamalıdır**. 403 "burada
 *   bir şey var ama giremezsin", 503 "vardı, bozuldu" der; ikisi de 2.0'ın
 *   varlığını ilan eder. 404 "böyle bir uç yok" der ve bayrak açılana kadar
 *   doğrudur.
 *
 * ⚠ BELİRSİZLİKTE KAPALI: bayrak okunamazsa (DB/Redis erişilemez) uç AÇIK
 *   sayılmaz. `bot.runner.botsEnabled`ın kayıtlı kuralı: "belirsizlikte
 *   oynamaz". Burada da öyle — bir arıza 2.0'ı sessizce yayına sokmaz.
 *
 * ═══ SAHTE VERİ YOK ═══════════════════════════════════════════════════════
 * `bootstrap` yalnız GERÇEKTEN VAR OLAN şeyi döner: sunucunun kendi saati,
 * `SK_` önekli bayrakların **global** durumu ve (varsa) iOS ve Android
 * `AppInfo` satırları. Uydurma sürüm numarası, sahte bakiye, örnek oyuncu yoktur; kayıt
 * yoksa alan `null` gelir ve istemci bunu OFFLINE/bilinmiyor diye gösterir.
 *
 * ⚠ GLOBAL okuma, kullanıcı-bazlı DEĞİL: bu uçlar kimlik ÖNCESİdir
 *   (`app.use(authenticator)` satırının üstünde kayıtlıdır). Rollout yüzdesi
 *   ve allowlist kullanıcı gerektirir; burada kullanıcı yok. Bu yüzden
 *   dönen şey "dünya için açık mı"dır ve alan adı bunu söyler.
 */
import { Platform } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { sunumSaatOfsetiMs } from '../sk-sunum/sunum.saat';

/** 2.0'a ayrılmış bayrak öneki (`tests/sk/sk-bayrak-kapisi.test.ts` Y3). */
export const SK_BAYRAK_ONEKI = 'SK_';

/** `/sk` yüzeyinin tamamını açan/kapayan bayrak. Kapalı doğar. */
export const SK_KAPI_BAYRAGI = 'SK_BOOTSTRAP_ENABLED';

/** KAYNAK İZİ uçları (`/sk/kaynak-izi*`) — şemsiyenin altında, kapalı doğar. */
export const SK_KAYNAK_IZI_BAYRAGI = 'SK_KAYNAK_IZI_ENABLED';

/** M2 · S2-e — H2O TOPUP (`POST /purchases`, `com.cryptohighway.h2o_tier_*`); şemsiye + bu bayrak, kapalı doğar. */
export const SK_IAP_H2O_BAYRAGI = 'SK_IAP_H2O_ENABLED';

/** M2 · S2-e — `sk_h2o_daily` ödüllü reklam yerleşimi; `ADS_ENABLED` + şemsiye + bu bayrak, kapalı doğar. */
export const SK_ADS_BAYRAGI = 'SK_ADS_ENABLED';

/** Tek bayrağın GLOBAL durumu. Okunamazsa `false` (belirsizlikte kapalı). */
export async function bayrakAcikMi(key: string): Promise<boolean> {
  try {
    const row = await prisma.featureFlag.findUnique({
      where: { key },
      select: { enabled: true },
    });
    return row?.enabled === true;
  } catch (error) {
    logger.warn('sk.flag.unreadable', {
      key,
      error: String((error as Error)?.message ?? error),
    });
    return false;
  }
}

/** `/sk` açık mı. */
export async function skAcikMi(): Promise<boolean> {
  return bayrakAcikMi(SK_KAPI_BAYRAGI);
}

/**
 * Kimlikli bir SK modülünün bayrağı BU KULLANICI için açık mı (M1-C · S1).
 *
 * Şemsiye (`SK_BOOTSTRAP_ENABLED`) global okunur; modül bayrağı ise
 * kullanıcı-bazlı: rollout yüzdesi ve `payload.allowUserIds` (testçiler)
 * burada anlam taşır, çünkü oturum vardır. Okunamazsa `false`.
 */
export async function skModulAcikMi(userId: string, key: string): Promise<boolean> {
  try {
    const flags = await evaluateFlagsForUser(userId);
    return flags[key]?.enabled === true;
  } catch (error) {
    logger.warn('sk.moduleFlag.unreadable', {
      key,
      error: String((error as Error)?.message ?? error),
    });
    return false;
  }
}

/**
 * `SK_` önekli bayrakların global durumu. Kullanıcı-bazlı değerlendirme
 * DEĞİL (bkz. dosya başlığı); rollout ve allowlist oturum ister.
 */
export async function skBayraklari(): Promise<Record<string, boolean>> {
  try {
    const rows = await prisma.featureFlag.findMany({
      where: { key: { startsWith: SK_BAYRAK_ONEKI } },
      select: { key: true, enabled: true },
    });
    return Object.fromEntries(rows.map((r) => [r.key, r.enabled === true]));
  } catch (error) {
    logger.warn('sk.flags.unreadable', {
      error: String((error as Error)?.message ?? error),
    });
    return {};
  }
}

export interface SunucuZamani {
  /** ISO-8601, UTC. */
  iso: string;
  /** Unix epoch, milisaniye — uyanış beat'lerinin saydığı sayı. */
  epochMs: number;
  /**
   * #436 yol 1: sunum ofseti (ms) — `epochMs` = duvar saati + `saatOfsetMs`. Üretimde HER ZAMAN 0.
   * Borsa verisiyle yaşayan yüzeyler (Train geri sayımı) duvar saatini `epochMs − saatOfsetMs` ile bulur;
   * Train sunucusu karar penceresini duvar saatiyle kıyaslar (`tur.service.ts` `varsayilanOrtam`).
   */
  saatOfsetMs: number;
}

/**
 * Sunucu saati. İstemcinin kendi saati YANLIŞ olabilir (kullanıcı değiştirir,
 * cihaz sürüklenir) ve uyanışın 13 beat'i ile seri/gün sınırı aynı saate
 * bakmak zorundadır.
 */
export function sunucuZamani(): SunucuZamani {
  const saatOfsetMs = sunumSaatOfsetiMs(); // M5 · S6-c: presenter ofseti, yalnız üretim dışı (`sk-sunum/sunum.saat.ts`)
  const now = new Date(Date.now() + saatOfsetMs);
  return { iso: now.toISOString(), epochMs: now.getTime(), saatOfsetMs };
}

export interface SkBootstrap {
  time: SunucuZamani;
  /** `SK_` önekli bayrakların DÜNYA için açık olup olmadığı. */
  globalFlags: Record<string, boolean>;
  /** iOS `AppInfo` satırı — YOKSA `null`, uydurulmaz. */
  ios: { minVersion: string; currentVersion: string } | null;
  /**
   * Android `AppInfo` satırı — YOKSA `null`, uydurulmaz (S-A1, 2026-10-01).
   * Android istemcisinin sürüm kapısı: `minVersion` altındaki kurulum güncelleme
   * ister. Kaynak `/app-info/ANDROID` ile aynı satır (`Platform.ANDROID`).
   */
  android: { minVersion: string; currentVersion: string } | null;
}

/** Uyanışın ilk isteği. Yalnız gerçekten var olan veriyi taşır. */
export async function bootstrap(): Promise<SkBootstrap> {
  const [globalFlags, ios, android] = await Promise.all([skBayraklari(), iosSurumu(), androidSurumu()]);
  return { time: sunucuZamani(), globalFlags, ios, android };
}

async function iosSurumu(): Promise<SkBootstrap['ios']> {
  try {
    const row = await prisma.appInfo.findFirst({
      where: { platform: Platform.IOS },
      select: { minVersion: true, currentVersion: true },
    });
    return row ? { minVersion: row.minVersion, currentVersion: row.currentVersion } : null;
  } catch (error) {
    // Okunamadı ≠ yok. İstemciye `null` gider ama kayıt burada durur —
    // "ölçülemeyen şey ölçülemedi yazılır".
    logger.warn('sk.appInfo.unreadable', {
      error: String((error as Error)?.message ?? error),
    });
    return null;
  }
}

/** S-A1 · Android sürüm kapısı — `iosSurumu`nun ikizi; satır yoksa ya da okunamazsa `null`. */
async function androidSurumu(): Promise<SkBootstrap['android']> {
  try {
    const row = await prisma.appInfo.findFirst({
      where: { platform: Platform.ANDROID },
      select: { minVersion: true, currentVersion: true },
    });
    return row ? { minVersion: row.minVersion, currentVersion: row.currentVersion } : null;
  } catch (error) {
    logger.warn('sk.appInfo.unreadable', {
      platform: Platform.ANDROID,
      error: String((error as Error)?.message ?? error),
    });
    return null;
  }
}
