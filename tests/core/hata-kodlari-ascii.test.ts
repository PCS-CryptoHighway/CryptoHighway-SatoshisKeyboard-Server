/**
 * HATA KODLARI ASCII — sunucu ↔ istemci sözleşmesi (2026-09-05, HAT ⑮)
 *
 * Ölçüldü (prod satırıyla): 403'ün kodu `INVALID_CREDENTİAL` — Türkçe NOKTALI İ —
 * gidiyordu; iOS `AppError.invalidCredential = "INVALID_CREDENTIAL"` (ASCII) ile
 * eşleşme HİÇ tutmuyordu → oyuncu ayırt edici mesaj yerine genel hata görüyordu.
 * Bir klavye dilinin sözleşmeye sızması: kod bir kimliktir, her bayt sayılır.
 *
 * Kural: `ErrorCode` enum'unun her değeri `^[A-Z0-9_]+$` (ASCII büyük harf, rakam,
 * alt çizgi). MUTASYON: değere `İ`/`ı`/`Ş` sokulur ⇒ kırmızı.
 */
import { ErrorCode } from '../../src/core/types/error';

describe('ErrorCode — her değer ASCII büyük harf', () => {
  it('🔴 hiçbir kodda ASCII dışı karakter yok (İ · ı · Ş · Ğ …)', () => {
    const bozuk = Object.entries(ErrorCode)
      .filter(([, v]) => typeof v === 'string' && !/^[A-Z0-9_]+$/.test(v))
      .map(([k, v]) => `${k} = '${v}'`);
    expect(bozuk).toEqual([]);
  });

  it('INVALID_CREDENTIAL tam olarak ASCII "INVALID_CREDENTIAL" (istemci sözleşmesi)', () => {
    expect(ErrorCode.INVALID_CREDENTIAL).toBe('INVALID_CREDENTIAL');
    expect(Buffer.from(ErrorCode.INVALID_CREDENTIAL, 'utf8').length).toBe('INVALID_CREDENTIAL'.length);
  });
});
