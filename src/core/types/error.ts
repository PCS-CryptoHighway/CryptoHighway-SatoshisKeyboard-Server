import { en } from 'zod/v4/locales';

/**
 * HTTP uyumlu hata tipi.
 * Status kodu ve isteğe bağlı detay nesnesi taşır.
 *
 * `details` varsayılan olarak yalnız log'a gider (iç ayrıntı sızmasın). İstemciye
 * gitmesi hatanın KENDİ işaretiyle olur: `istemciyeAcik` (DERSLER KARAR 85; tek
 * yer). Gövdeye yazan tek yer merkez katman `core/middlewares/error.ts`.
 */
export class HttpError extends Error {
  public statusCode: number;
  public details?: Record<string, unknown>;
  public code?: string;
  /** KARAR 85: `details` istemciye açık mı (yalnız `istemciHatasi` / `oyuncuHatasi` ile). */
  public readonly istemciyeAcik: boolean;

  constructor(
    statusCode: number,
    message: string,
    details?: Record<string, unknown>,
    code?: string,
    secenek?: { istemciyeAcik?: boolean },
  ) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.details = details;
    this.code = code;
    this.istemciyeAcik = secenek?.istemciyeAcik === true;

    // Prototip zincirini düzeltmek için (özellikle transpile edilmiş kodda)
    Object.setPrototypeOf(this, new.target.prototype);

    // Stack trace'i düzgün almak için (opsiyonel)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * KARAR 85 (b): `details`ı istemciye açık hata. Ayrıntı yalnız istemcinin çizdiği,
 * iç bilgi taşımayan alanlardır (oyuncunun kendi kimlikleri, bedel, alan adı…);
 * rol listesi, başka oyuncunun kimliği, sunucu komutu buraya girmez.
 */
export function istemciHatasi(
  statusCode: number,
  message: string,
  details: Record<string, unknown> | undefined,
  code: string,
): HttpError {
  return new HttpError(statusCode, message, details, code, { istemciyeAcik: true });
}

/**
 * KARAR 85 (c): oyuncu cümlesi taşıyan hata — `details: {<bağlam>, en, tr}` düz,
 * `message` = `en`. EN + TR tek fonksiyondan gelir (çağıranın metin kaynağı).
 */
export function oyuncuHatasi(
  statusCode: number,
  code: string,
  baglam: Record<string, unknown>,
  metin: { en: string; tr: string },
): HttpError {
  return istemciHatasi(statusCode, metin.en, { ...baglam, en: metin.en, tr: metin.tr }, code);
}

export enum ErrorCode {
  UNKNOWN = 'UNKNOWN_ERROR',
  ENTITY_NOT_FOUND = 'ENTITY_NOT_FOUND',
  INVALID_CREDENTIAL = 'INVALID_CREDENTIAL',
  CONFLICT = 'CONFLICT',
  ENTITY_ALREADY_EXISTS = 'ENTITY_ALREADY_EXISTS',
  FOREIGN_KEY_CONSTRAINT_FAILED = 'FOREIGN_KEY_CONSTRAINT_FAILED',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  EXPIRED_TOKEN = 'EXPIRED_TOKEN',
  LIMIT_REACHED = 'LIMIT_REACHED',
  UNAUTHORIZED_REQUEST = 'UNAUTHORIZED_REQUEST',
  FORBIDDEN_REQUEST = 'FORBIDDEN_REQUEST',
  /**
   * 17+ yaş kapısı. 403'ün varsayılan kodu INVALID_CREDENTIAL'dı; istemci
   * "yetkiniz yok" diyordu. Ayrı kod olmadan doğru cümle kurulamıyor.
   */
  AGE_REQUIREMENT_NOT_MET = 'AGE_REQUIREMENT_NOT_MET',
  /** 429'un varsayılanı: hız sınırı (ayrıntısı olmayan hâl). */
  RATE_LIMITED = 'RATE_LIMITED',
  /** Aynı ağdan (NAT/ev/ofis/okul Wi-Fi) gelen toplam trafik sınırı. */
  RATE_LIMITED_NETWORK = 'RATE_LIMITED_NETWORK',
  /** Tek bir oturum açmış kullanıcının kendi trafiği sınırı. */
  RATE_LIMITED_USER = 'RATE_LIMITED_USER',
  /** Tek bir e-posta kimliği üzerinden kayıt/giriş denemesi sınırı. */
  RATE_LIMITED_SIGNUP = 'RATE_LIMITED_SIGNUP',
}
