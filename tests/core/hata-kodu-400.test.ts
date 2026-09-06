import express from 'express';
import request from 'supertest';
import app from '../../src/app';
import { ErrorCode, HttpError } from '../../src/core/types/error';
import errorMiddleware from '../../src/core/middlewares/error';

/**
 * 400 = DOĞRULAMA — "bir şeyler ters gitti" DEĞİL.
 *
 * ═══ ÖLÇÜLEN KUSUR (2026-09-06, 18.11 hattı) ════════════════════════════
 * `getCodeFromHttpStatus` 401/403/404/429/500 için ad veriyor, **400 için
 * hiçbir dal taşımıyordu** → `default` → `UNKNOWN_ERROR`.
 *
 * Bunun bedeli istemcide ödeniyordu: iOS `ErrorMapper.fromAPIError` önce
 * sunucunun `code` alanına bakar (`backendErrorMap`), ANCAK kod haritada
 * yoksa HTTP durumuna düşer. `UNKNOWN_ERROR` haritada VAR
 * (`errors.backend.unknown`) ⇒ 400 için zaten yazılı olan doğru cümle
 * (`errors.backend.validation` = "Lütfen girdiğiniz bilgileri kontrol edip
 * tekrar deneyin" / EN "Please check your input and try again") HİÇ
 * kullanılamıyordu. Sunucu, istemcinin doğru davranışını EZİYORDU.
 *
 * Canlı kanıt: Android kayıt yolu `POST /users` → 400
 * `body.birthDate: Birth date is required...` gövdesiyle 32 kez düştü ve
 * gövdede `code: "UNKNOWN_ERROR"` vardı (prod `UiErrorLog`, 2026-09-06).
 *
 * ⚠ Bu testler sınırın SAYISINI değil, HANGİ ADIN döndüğünü sınar; ve
 * komşu durumların (401/403/404/429/500) DEĞİŞMEDİĞİNİ ayrıca çivileler —
 * "düzeltme" adına kapsamı taşırmak bu dosyanın ikinci koruduğu şeydir.
 */

const probeApp = (durum: number, kod?: ErrorCode) => {
  const a = express();
  a.use(express.json());
  a.post('/probe', (_req, _res, next) => {
    next(new HttpError(durum, 'olculen mesaj', undefined, kod));
  });
  a.use(errorMiddleware);
  return a;
};

describe('400 doğrulama hatası ADIYLA döner', () => {
  it('400 → VALIDATION_ERROR (UNKNOWN_ERROR DEĞİL)', async () => {
    const r = await request(probeApp(400)).post('/probe').send({});
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('VALIDATION_ERROR');
    expect(r.body.code).not.toBe('UNKNOWN_ERROR');
  });

  it('GERÇEK uçta da geçerli: public ön-kayıt ucu bozuk e-postayı adıyla reddeder', async () => {
    // Uydurma bir probe değil, oyuncunun gerçekten çağırdığı public uç:
    // `validator(preRegistrationRequestSchema)` → zod → HttpError(400).
    const r = await request(app)
      .post('/pre-registrations/request')
      .send({ email: 'bu-bir-eposta-degil' });

    expect(r.status).toBe(400);
    expect(r.body.code).toBe('VALIDATION_ERROR');
  });

  it('açıkça verilen kod EZİLMEZ (400 + LIMIT_REACHED kendi adını korur)', async () => {
    const r = await request(probeApp(400, ErrorCode.LIMIT_REACHED)).post('/probe').send({});
    expect(r.body.code).toBe('LIMIT_REACHED');
  });

  it('komşu durumlar DEĞİŞMEDİ — kapsam taşmadı', async () => {
    const beklenen: Array<[number, string]> = [
      [401, 'INVALID_CREDENTIAL'],
      [403, 'INVALID_CREDENTIAL'],
      [404, 'ENTITY_NOT_FOUND'],
      [429, 'RATE_LIMITED'],
      [500, 'INTERNAL_ERROR'],
    ];
    for (const [durum, kod] of beklenen) {
      const r = await request(probeApp(durum)).post('/probe').send({});
      expect([durum, r.body.code]).toEqual([durum, kod]);
    }
  });

  it('adlandırılmamış bir durum HÂLÂ UNKNOWN_ERROR (default dalı yaşıyor)', async () => {
    // Vakum koruması: testin yeşili "her şey VALIDATION_ERROR oldu"dan
    // gelmiyor — default dalı hâlâ kendi işini yapıyor.
    const r = await request(probeApp(418)).post('/probe').send({});
    expect(r.body.code).toBe('UNKNOWN_ERROR');
  });
});
