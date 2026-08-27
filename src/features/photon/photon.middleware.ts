import { NextFunction, Request, Response } from 'express';
import prisma from '../../core/config/db';
import crypto from 'crypto';
import { ErrorCode, HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { hizSiniriUygula } from './photon.ratelimit';
import { MINE_COOLDOWN_MS } from './room/room.config';
import { AuthRequest } from '../../core/types/request';
const calculateSaltLookup = (rawKey: string): string => {
  return crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, 16);
};

/**
 * API Anahtarını doğrulayan ve scope kontrolü yapan bir Express middleware'i oluşturan fabrika fonksiyonu.
 * @param requiredScopes Bu endpoint'e erişim için gerekli olan scope'ların (yetkilerin) listesi.
 */
/**
 * BİRİNCİ-TARAF DAKİKA SINIRI — **türetilmiş, uydurulmuş değil**.
 *
 * En sıkı meşru döngü madenciliktir: `MINE_COOLDOWN_MS = 1000` ⇒ bir oyuncu
 * dakikada en çok **60** kez madencilik yapabilir. Sınır bunun **iki katı**:
 * oda durumu okuma, katılımcı sorgusu, anahtar listesi gibi diğer çağrılara
 * pay bırakır ama madencilik frekansını KATLAMAYA yer bırakmaz.
 *
 * ⚠ Sıfır DEĞİL: sıfır "sınır yok" demektir ve bu uç **P1X BASIYOR**.
 */
export const BIRINCI_TARAF_DAKIKA_SINIRI = (60_000 / MINE_COOLDOWN_MS) * 2;

/**
 * 🔴 API ANAHTARI BİR **ENTEGRASYON** KİMLİĞİDİR, KULLANICI KİMLİĞİ DEĞİL.
 *
 * Bu kapı üçüncü-taraf bir istemci (React Native mini-oyun) için yazıldı:
 * anahtar hangi ENTEGRASYONUN çağırdığını söyler, scope'ları ve kendi hız
 * sınırını taşır. Ama BİRİNCİ-TARAF native uygulama için aynı model bir
 * güvenlik açığıdır: gizli anahtarı IPA'ya gömmek, onu **herkese** vermektir
 * — ve o anahtar `mine` ucunu, yani **P1X basan** yolu açar.
 *
 * ⇒ İki yol, biri diğerinin yerine geçmez:
 *   · Başlık VARSA  → üçüncü-taraf yolu (DEĞİŞMEDİ, mutasyon-kanıtlı).
 *   · Başlık YOKSA  → birinci-taraf yolu: **kullanıcı kimliği yetkidir**
 *     (`authenticator` bu rotadan ÖNCE koşuyor) ve hız sınırı KULLANICI
 *     başına uygulanır.
 *
 * ⚠ SINIR KALDIRILMADI, TAŞINDI: frekans musluğu bu oturumda kapatıldı ve
 * birinci-taraf yolu onu yeniden açamaz. Kimliksiz istek 401.
 *
 * ⚠ SCOPE BİRİNCİ-TARAFTA SORULMAZ ve bu kasıtlı: scope bir ENTEGRASYONUN
 * neyi yapmaya yetkili olduğunu söyler; birinci-taraf uygulama zaten oyunun
 * kendisidir. Yetki sorusu orada kullanıcı kimliğidir.
 */
export const validateApiKey = (requiredScopes: string[], apiKeyName: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawKey = req.headers[`x-api-key-${apiKeyName}`] as string;

      // ── BİRİNCİ-TARAF YOLU ───────────────────────────────────────────────
      if (!rawKey) {
        const userId = (req as AuthRequest).user?.uid;
        if (!userId) {
          throw new HttpError(
            401,
            'Unauthorized Request',
            undefined,
            ErrorCode.UNAUTHORIZED_REQUEST,
          );
        }
        const hizBt = await hizSiniriUygula(
          userId,
          BIRINCI_TARAF_DAKIKA_SINIRI,
          Date.now(),
          undefined,
          'user',
        );
        if (!hizBt.izin) {
          logger.warn('firstparty.rate.limited', { limit: BIRINCI_TARAF_DAKIKA_SINIRI, kaynak: hizBt.kaynak });
          throw new HttpError(429, 'Rate limit exceeded', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
        }
        logger.info('validateApiKey.firstParty', { requiredScopes });
        next();
        return;
      }
      // ─────────────────────────────────────────────────────────────────────
      // GÜVENLİK (audit HIGH): ham API anahtarı (rawKey) loglanmaz — log erişimi olan biri
      // anahtarı ele geçirebilirdi. Sadece scope'lar loglanır.
      logger.debug('validateApiKey.start', { requiredScopes });
      // Adım 1: Gelen anahtardan `saltLookup` değerini hesapla
      const saltLookup = calculateSaltLookup(rawKey);

      // Adım 2: Veritabanından anahtarı `saltLookup` ile bul
      const apiKey = await prisma.apiKey.findUnique({
        where: { saltLookup },
      });

      // Anahtar bulunamazsa veya temel kontrollerden geçemezse reddet
      if (!apiKey) {
        throw new HttpError(401, 'Unauthorized', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
      }
      if (apiKey.revokedAt) {
        throw new HttpError(401, 'Unauthorized', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
      }
      if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
        throw new HttpError(401, 'Unauthorized', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
      }

      // Adım 3: Hash'leri zamanlama saldırılarına karşı güvenli bir şekilde karşılaştır
      const keyHashToCompare = crypto
        .createHash('sha256')
        .update(apiKey.salt + rawKey) // DB'deki salt + Gelen rawKey
        .digest('hex');

      const isKeyValid = crypto.timingSafeEqual(
        Buffer.from(apiKey.keyHash),
        Buffer.from(keyHashToCompare),
      );

      if (!isKeyValid) {
        throw new HttpError(401, 'Unauthorized', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
      }

      // Adım 4: Scope (Yetki) kontrolü
      const hasAllScopes = requiredScopes.every(scope => apiKey.scopes.includes(scope));

      if (!hasAllScopes) {
        throw new HttpError(
          403,
          'Forbidden: Missing required scopes',
          undefined,
          ErrorCode.FORBIDDEN_REQUEST,
        );
      }

      // Adım 4.5: HIZ SINIRI (2026-08-27)
      //
      // 🔴 `rateLimitPerMin` şemada VARDI, yönetim ucundan yazılabiliyordu ve
      // BURADA HİÇ OKUNMUYORDU — yani sınır bir niyet beyanıydı. Ve bu, P1X
      // BASAN bir uçta: miktar `usdMultiplier` ile sınırlıydı (FAZ-0) ama
      // FREKANS sınırsızdı. Küçük ödülü çok kez almak, büyük ödülü bir kez
      // almakla aynı kapıya çıkar.
      //
      // ⚠ SIRA ÖNEMLİ: scope'tan SONRA (yetkisiz istek sayaca girmesin),
      // iş yapılmadan ÖNCE (reddedilen istek ödül üretmesin).
      const hiz = await hizSiniriUygula(apiKey.id, apiKey.rateLimitPerMin);
      if (!hiz.izin) {
        logger.warn('apikey.rate.limited', {
          apiKeyId: apiKey.id,
          limit: apiKey.rateLimitPerMin,
          kaynak: hiz.kaynak,
        });
        throw new HttpError(
          429,
          'Rate limit exceeded',
          undefined,
          ErrorCode.UNAUTHORIZED_REQUEST,
        );
      }

      // Adım 5: Kullanım istatistiklerini güncelle (bu işlemi beklemeden de yapabiliriz)
      await prisma.apiKey
        .update({
          where: { id: apiKey.id },
          data: {
            lastUsedAt: new Date(),
            usageCount: {
              increment: 1,
            },
          },
        })
        .catch(err => {
          logger.warn('apikey.usage.update.failed', {
            apiKeyId: apiKey.id,
            error: String((err as Error)?.message ?? err),
          });
        });

      // Doğrulama başarılı. İsteğe bağlı olarak sonraki adımlarda kullanmak üzere
      // `req` objesine kullanıcı/anahtar bilgilerini ekleyebiliriz.
      // Örneğin: (req as any).apiKeyOwner = apiKey.owner;
      // GÜVENLİK (audit HIGH): tüm apiKey kaydı (salt/keyHash dahil) loglanmaz — sadece id.
      logger.info('validateApiKey.end', { apiKeyId: apiKey.id, hasAllScopes });
      next();
    } catch (error) {
      next(error);
    }
  };
};

