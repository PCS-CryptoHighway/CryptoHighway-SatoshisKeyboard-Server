import { AuthRequest } from '../../src/core/types/request';
import { HttpError } from '../../src/core/types/error';
import { calendarAgeInYears, toCreateCommand } from '../../src/features/user/user.mapper';
import { createUserSchema } from '../../src/features/user/user.schema';

/**
 * YAŞ KAPISI — TAKVİM BAZLI OLDUĞUNUN KANITI.
 *
 * Canlı kilit: yaş `365.25 gün/yıl` ile hesaplanıyordu. 17 yıllık aralıkta 4
 * artık gün varsa (insanların kabaca yarısı) 17. doğum gününün sabahında geçen
 * süre 6209 gün olur ve 6209,25 günlük eşiğin altında kalır — kullanıcı tam o
 * gün 17 yaşına girmesine rağmen 403 yer. Kayıt olamayan kullanıcı ödeme yapamaz.
 */

const buildRequest = (body: Record<string, unknown>): AuthRequest =>
  ({
    user: {
      uid: 'test-uid',
      email: 'reader@cryptohighway.app',
      email_verified: true,
      firebase: {
        sign_in_provider: 'password',
        identities: { email: ['reader@cryptohighway.app'] },
      },
    },
    body,
  }) as unknown as AuthRequest;

const VALID_BODY = {
  username: 'reader',
  platform: 'IOS',
};

/** Bozuk formülün ölçüsü: yıl = 365,25 gün. Kanıtın referans noktası. */
const legacyDriftAge = (birthDate: Date, now: Date) =>
  (now.getTime() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);

describe('takvim yaşı', () => {
  it('17. doğum gününün sabahında tam 17 vermeli (artık gün kayması yok)', () => {
    // 2009-08-05 → 2026-08-05 aralığında 4 artık gün var (2012/2016/2020/2024):
    // toplam 6209 gün. Eski formül 6209,25 beklediği için 16,99… üretiyordu.
    const birthDate = new Date('2009-08-05T00:00:00.000Z');
    const now = new Date('2026-08-05T00:00:00.000Z');

    // Önce hatanın gerçekten bu tarihte oluştuğunu göster — yoksa test,
    // düzeltmediği bir şeyi "kanıtlamış" olur.
    expect(legacyDriftAge(birthDate, now)).toBeLessThan(17);
    expect(calendarAgeInYears(birthDate, now)).toBe(17);
  });

  it('doğum gününden bir gün önce hâlâ 16 demeli (kapı gevşemedi)', () => {
    const birthDate = new Date('2009-08-05T00:00:00.000Z');
    const now = new Date('2026-08-04T23:59:59.000Z');

    expect(calendarAgeInYears(birthDate, now)).toBe(16);
  });

  it('29 Şubat doğumlu kullanıcıda da takvim yılını saymalı', () => {
    const birthDate = new Date('2008-02-29T00:00:00.000Z');

    expect(calendarAgeInYears(birthDate, new Date('2025-02-28T12:00:00.000Z'))).toBe(16);
    expect(calendarAgeInYears(birthDate, new Date('2025-03-01T00:00:00.000Z'))).toBe(17);
  });
});

describe('POST /users yaş kapısı', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('17. doğum gününü bugün dolduran kullanıcıyı KABUL etmeli', () => {
    // Saat KASITLI olarak sabahın erken saati: eski formülün açığı doğum
    // gününün ilk ~6 saatidir (6209 gün < 6209,25 gün). Kullanıcı sabah kayıt
    // olmaya kalktığında reddediliyordu; kanıt tam o pencerede durmalı.
    jest.useFakeTimers().setSystemTime(new Date('2026-08-05T01:00:00.000Z'));

    const command = toCreateCommand(buildRequest({ ...VALID_BODY, birthDate: '2009-08-05' }));

    expect(command.birthDate.toISOString()).toBe('2009-08-05T00:00:00.000Z');
    expect(command.username).toBe('reader');
  });

  it('17 yaşından küçüğü ayırt edici kodla reddetmeli', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-05T09:00:00.000Z'));

    expect.assertions(3);
    try {
      toCreateCommand(buildRequest({ ...VALID_BODY, birthDate: '2016-08-05' }));
    } catch (error) {
      const httpError = error as HttpError;
      expect(httpError.statusCode).toBe(403);
      // Ayırt edici kod olmadan istemci "yetkiniz yok" demek zorunda kalıyordu.
      expect(httpError.code).toBe('AGE_REQUIREMENT_NOT_MET');
      expect(httpError.message).toMatch(/at least 17 years old/i);
    }
  });
});

describe('doğum tarihi sözleşmesi', () => {
  it('şemanın görünür parçası olmalı — dokümanı takip eden istemci 400 almamalı', () => {
    // Alan eskiden şemada HİÇ YOKTU; yalnızca mapper içinde elle kontrol
    // ediliyordu. Şemaya bakan istemci alanı göndermiyor ve son adımda düşüyordu.
    const withBirthDate = createUserSchema.safeParse({
      body: { ...VALID_BODY, birthDate: '1990-01-01' },
    });
    const withoutBirthDate = createUserSchema.safeParse({ body: { ...VALID_BODY } });

    expect(withBirthDate.success).toBe(true);
    expect(withoutBirthDate.success).toBe(false);
    if (!withoutBirthDate.success) {
      expect(withoutBirthDate.error.errors[0].path).toEqual(['body', 'birthDate']);
    }
  });

  it('null/boolean gibi değerler tarihe çevrilip yaş kapısını GEÇMEMELİ', () => {
    // `new Date(null)` 1970 verir: "alan yok" hâli sessizce "56 yaşında"
    // anlamına gelirdi. Kapı, boş değerin üstünden atlanabiliyorsa kapı değildir.
    for (const value of [null, true, {}, []]) {
      expect(
        createUserSchema.safeParse({ body: { ...VALID_BODY, birthDate: value } }).success,
      ).toBe(false);
    }
  });

  it('eksik/geçersiz doğum tarihi mapper katmanında da 400 olmalı', () => {
    expect.assertions(4);
    for (const value of [undefined, 'not-a-date']) {
      try {
        toCreateCommand(buildRequest({ ...VALID_BODY, birthDate: value }));
      } catch (error) {
        const httpError = error as HttpError;
        expect(httpError.statusCode).toBe(400);
        expect(httpError.message).toMatch(/birthDate/);
      }
    }
  });
});
