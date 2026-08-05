import { en } from 'zod/v4/locales';

/**
 * HTTP uyumlu hata tipi.
 * Status kodu ve isteğe bağlı detay nesnesi taşır.
 */
export class HttpError extends Error {
  public statusCode: number;
  public details?: Record<string, unknown>;
  public code?: string;

  constructor(
    statusCode: number,
    message: string,
    details?: Record<string, unknown>,
    code?: string,
  ) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.details = details;
    this.code = code;

    // Prototip zincirini düzeltmek için (özellikle transpile edilmiş kodda)
    Object.setPrototypeOf(this, new.target.prototype);

    // Stack trace'i düzgün almak için (opsiyonel)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

export enum ErrorCode {
  UNKNOWN = 'UNKNOWN_ERROR',
  ENTITY_NOT_FOUND = 'ENTITY_NOT_FOUND',
  INVALID_CREDENTIAL = 'INVALID_CREDENTİAL',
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
