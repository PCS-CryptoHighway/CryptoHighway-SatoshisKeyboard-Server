import { Request, Response, NextFunction } from 'express';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import {
  DEFAULT_DISCLAIMERS,
  DISCLAIMER_CONFIG_KEY,
  DisclaimerOverride,
  DisclaimerPayload,
  defaultDisclaimersFor,
  istemciPlatformu,
  platformaGore,
} from './disclaimer.config';
import { POLICY_VERSION, POLICY_LAST_UPDATED } from './legal.route';

/**
 * Override satırından istenen dilin payload'ını seçer.
 *
 * İki şekli birden kabul eder:
 *   · YENİ  `{ en: {...}, tr: {...} }` — dil-farkında
 *   · ESKİ  `{ firstLaunch: {...}, ... }` — düz payload (yıllardır kullanılan)
 *
 * 🔴 EN ÖNEMLİ KARAR — düz override TR'ye DE gider (ve uyarı loglanır):
 * Override bir ACİL KOLDUR; var olması, yürürlükteki metnin YANLIŞ olduğu
 * anlamına gelir. O durumda TR oyuncuya "dili korumak için" bilinen-yanlış
 * metni göstermek, düzeltilmiş metni yanlış dilde göstermekten DAHA KÖTÜDÜR.
 * Çelişkide compliance yerelleştirmeyi yener. Uyarı logu boşluğu GÖRÜNÜR
 * kılar ve düzeltme yolu tek satırdır: satıra `tr` varyantı ekle.
 */
function overrideFor(data: unknown, locale: 'en' | 'tr'): DisclaimerPayload | null {
  if (!data || typeof data !== 'object') return null;
  const o = data as DisclaimerOverride;

  // Yeni şekil: dil anahtarları var mı?
  if ('en' in o || 'tr' in o) {
    const dilli = o as { en?: DisclaimerPayload; tr?: DisclaimerPayload };
    const istenen = dilli[locale];
    if (istenen?.firstLaunch) return istenen;
    // İstenen dil yoksa diğerine düş — override yine de kazanır (yukarıdaki karar).
    const diger = locale === 'tr' ? dilli.en : dilli.tr;
    if (diger?.firstLaunch) {
      logger.warn('disclaimer.override.locale_missing', { locale, servedInstead: locale === 'tr' ? 'en' : 'tr' });
      return diger;
    }
    return null;
  }

  // Eski (düz) şekil: EN yazımı varsayılır.
  const duz = o as DisclaimerPayload;
  if (!duz.firstLaunch) return null;
  if (locale === 'tr') {
    logger.warn('disclaimer.override.flat_served_to_tr', {
      why: 'override acil koldur; bilinen-yanlis metni TR icin korumak daha kotu',
      fix: `Configuration[${DISCLAIMER_CONFIG_KEY}].data.tr ekle`,
    });
  }
  return duz;
}

/**
 * GET /app-disclaimer
 *
 * Public endpoint (no auth required).
 * Returns the active disclaimer texts that the client must display.
 *
 * Priority:
 *   1. Dynamic override stored in `Configuration` table under key `app_disclaimer`.
 *   2. Static fallback from `disclaimer.config.ts` — İSTENEN DİLDE.
 *
 * ═══ DİL (2026-08-17) ═════════════════════════════════════════════════════
 * Bu handler `_req` ile isteği ATIYORDU; yani `resolveLocale`in yazdığı
 * `req.locale` buradan okunmuyordu ve uç HER ZAMAN İngilizce dönüyordu.
 * F3.1: **tüm compliance metni [Ç]**. Zincirin geri kalanı zaten canlıydı
 * (iOS `Accept-Language` · global middleware · `legal.route` tüketiyor).
 *
 * Yanıta `locale` alanı EKLENDİ ve bu alan bir SÖZLEŞMEDİR: istemci
 * "backend gerçekten TR döndü mü" sorusunu tahminle değil ALANLA yanıtlar.
 * Onsuz iOS'un TR dalını backend'e açmak REGRESYON olurdu — TR bilmeyen
 * eski bir sunucu EN döndürür, istemci onu TR sanıp basardı. İki yarı bu
 * alan sayesinde birbirinden BAĞIMSIZ güvenlidir.
 */
export const getDisclaimerHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // `resolveLocale` global mount (app.ts) — yoksa da EN'e düşer.
    const locale: 'en' | 'tr' = req.locale === 'tr' ? 'tr' : 'en';
    // Blok 448: abonelik maddesi platforma göre (iOS'ta Google Play/Android geçmez).
    const platform = istemciPlatformu(req.query, req.headers);

    const row = await prisma.configuration.findUnique({
      where: { key: DISCLAIMER_CONFIG_KEY },
    });

    // 🔴 POLİTİKA SÜRÜMÜ BURADAN TAŞINIR (2026-08-21, envanter [94]).
    //
    // §11/§14 "material changes … notify you within the App" diyor ama
    // istemcinin "değişti mi" sorusunu soracak bir alanı YOKTU
    // (`policyVersion` iki repoda da 0 isabet). Yeni bir uç açmak yerine
    // istemcinin ZATEN açılışta çektiği bu yanıta bindiriliyor — ek istek
    // yok, ek yaşam döngüsü yok.
    //
    // ⚠ Dinamik override (Configuration satırı) bu alanları EZEMEZ: sürüm
    // ve tarih METNİN kendisinden gelir, veritabanı satırından değil.
    // Aksi hâlde biri override yazıp sürümü geride bırakabilir ve bildirim
    // sessizce ölürdü.
    const politika = {
      policyVersion: POLICY_VERSION,
      policyLastUpdated: POLICY_LAST_UPDATED,
    };

    const override = overrideFor(row?.data, locale);
    if (override) {
      logger.debug('disclaimer.dynamic_hit', { key: DISCLAIMER_CONFIG_KEY, locale });
      return res.status(200).json({ data: { ...platformaGore(override, locale, platform), locale, ...politika } });
    }

    logger.debug('disclaimer.static_fallback', { locale });
    return res
      .status(200)
      .json({ data: { ...platformaGore(defaultDisclaimersFor(locale), locale, platform), locale, ...politika } });
  } catch (error) {
    next(error);
  }
};

/** Test yüzeyi — statik varsayılanın EN yazımı (regresyon referansı). */
export const __disclaimerEnDefault = DEFAULT_DISCLAIMERS;
