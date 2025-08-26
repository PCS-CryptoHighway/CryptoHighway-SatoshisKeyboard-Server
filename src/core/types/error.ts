/**
 * HTTP uyumlu hata tipi.
 * Status kodu ve isteğe bağlı detay nesnesi taşır.
 */
export class HttpError extends Error {
  public statusCode: number;
  public details?: Record<string, unknown>;

  constructor(statusCode: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.details = details;

    // Prototip zincirini düzeltmek için (özellikle transpile edilmiş kodda)
    Object.setPrototypeOf(this, new.target.prototype);

    // Stack trace'i düzgün almak için (opsiyonel)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}
