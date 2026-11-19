import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';
import { ErrorCode, HttpError } from '../types/error';
import { guvenliUrl } from '../http/guvenli-url';

// FIX (audit MEDIUM): hata loglarında ham req.body/query sızıyordu (şifre/token/secret).
// Bilinen hassas anahtarları maskeleyerek logla.
const SENSITIVE_KEYS = new Set([
  'password',
  'confirmpassword',
  'newpassword',
  'oldpassword',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'resettoken',
  'authorization',
  'secret',
  'apikey',
  'jws',
  'signedpayload',
  'code',
]);

function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => redactSensitive(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? '[REDACTED]' : redactSensitive(v, depth + 1);
  }
  return out;
}

/**
 * Global hata yakalama middleware'i.
 * `HttpError` değilse 500 seviyesine yükseltir ve tutarlı JSON çıktısı döner.
 */
export default function errorMiddleware(
  err: HttpError | Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const httpError =
    err instanceof HttpError
      ? err
      : new HttpError(
          500,
          err.message || 'Internal Server Error',
          undefined,
          ErrorCode.INTERNAL_ERROR,
        );
  if (httpError.statusCode >= 500) {
    logger.error({
      message: httpError.message,
      method: req.method,
      url: guvenliUrl(req), // #173: `url` anahtarı SENSITIVE_KEY_PATTERN'e takılmaz
      statusCode: httpError.statusCode,
      ip: req.ip,
      body: redactSensitive(req.body),
      query: redactSensitive(req.query),
      params: req.params,
      stack: httpError.stack,
      // Eğer detay varsa logla
      ...(httpError.details ? { details: httpError.details } : {}),
      // istersen error type'ı da ekleyebilirsin
      errorName: httpError.name,
      timestamp: new Date().toISOString(),
    });
  } else {
    logger.warn({
      message: httpError.message,
      method: req.method,
      url: guvenliUrl(req), // #173: `url` anahtarı SENSITIVE_KEY_PATTERN'e takılmaz
      statusCode: httpError.statusCode,
      ip: req.ip,
      body: redactSensitive(req.body),
      query: redactSensitive(req.query),
      params: req.params,
      stack: httpError.stack,
      ...(httpError.details ? { details: httpError.details } : {}),
      errorName: httpError.name,
      timestamp: new Date().toISOString(),
    });
  }

  const code = getCodeFromHttpStatus(httpError.statusCode);

  // KARAR 85: `details` yalnız hatanın kendisi "istemciye açık" işaretliyse gövdeye
  // girer (Arena/LFK/Terminal `ACIK_AYRINTILI` ve Train `TrainHatasi` kopyalarının
  // yerine tek yer). İşaretsiz hatanın ayrıntısı yukarıda yalnız log'a yazıldı.
  res.status(httpError.statusCode).json({
    status: 'error',
    message: httpError.message,
    code: httpError.code ?? code,
    ...(httpError.istemciyeAcik && httpError.details ? { details: httpError.details } : {}),
  });
}

const getCodeFromHttpStatus = (status: number) => {
  switch (status) {
    // 400 = DOĞRULAMA. 429'un başına gelenin aynısı buraya da gelmişti ama
    // fark edilmemişti: dal YOKTU → `default` → UNKNOWN_ERROR.
    //
    // Bu bir "kozmetik kod" değil, oyuncunun gördüğü CÜMLEYİ değiştiriyordu.
    // iOS `ErrorMapper` sunucunun `code` alanına ÖNCELİK verir ve ancak kod
    // haritada yoksa HTTP durumuna düşer (`fromAPIError` → `handleHTTPStatus`).
    // `UNKNOWN_ERROR` haritada VAR (`errors.backend.unknown` = "bir şeyler ters
    // gitti") ⇒ sunucunun UNKNOWN'ı, istemcinin 400 için ZATEN yazılı olan
    // doğru cümlesini (`errors.http.badRequest` / `errors.backend.validation` =
    // "Lütfen girdiğiniz bilgileri kontrol edip tekrar deneyin") EZİYORDU.
    //
    // Canlı kanıt (2026-09-06, 18.11 ölçümü): Android kayıt denemesi
    // `POST /users` → 400 `body.birthDate: Birth date is required` gövdesiyle
    // 32 kez düştü ve gövdede `code: "UNKNOWN_ERROR"` vardı. Yani "ne yanlış"
    // bilgisi sunucuda VARDI, istemcide karşılığı VARDI, aradaki tek satır
    // yüzünden oyuncuya ulaşmıyordu.
    //
    // `ErrorCode.VALIDATION_ERROR` enum'da 2026'dan beri duruyor ve iOS
    // haritasında karşılığı yazılı; burada kullanılmıyordu.
    case 400:
      return ErrorCode.VALIDATION_ERROR;
    case 401:
    case 403:
      return ErrorCode.INVALID_CREDENTIAL;
    case 404:
      return ErrorCode.ENTITY_NOT_FOUND;
    // 429 daha önce UNKNOWN_ERROR'a düşüyordu; istemci "bir şeyler ters gitti"
    // demek zorunda kalıyordu. Hız sınırı bekleyip tekrar denenebilir bir
    // durumdur ve kullanıcıya öyle anlatılabilmesi için ayrı kod ister.
    case 429:
      return ErrorCode.RATE_LIMITED;
    case 500:
      return ErrorCode.INTERNAL_ERROR;
    default:
      return ErrorCode.UNKNOWN;
  }
};
