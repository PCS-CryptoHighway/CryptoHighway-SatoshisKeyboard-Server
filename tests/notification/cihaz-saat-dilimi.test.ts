/**
 * CİHAZ KAYDI — saat dilimi ve dil ham OS değeriyle 400 düşmez (2026-10-02)
 *
 * ═══ NEDEN YAZILDI ═══════════════════════════════════════════════════════
 * RN push onarımı ölçtü: `device.schema` `timezone`u regex'le
 * (`Bölge/Şehir`) zorunlu tutuyordu. İstemciler değeri işletim sisteminden
 * ham okur — iOS `TimeZone.current.identifier`, RN `RNLocalize.getTimeZone()`.
 * Cihaz sabit ofsete ayarlıysa `GMT`, `GMT+03:00` ya da `+03:00` gelir; regex
 * bunları VE geçerli IANA adlarını (`America/Port-au-Prince`, `Etc/GMT-3`,
 * `UTC`) 400'le düşürüyordu → push kaydı sessizce kayboluyordu. RN bu yüzden
 * `/` taşımayan her değeri `Europe/Istanbul` diye uyduruyor.
 *
 * Karar: düzeltme SUNUCUDA. App Store'daki 1.3 istemcisi değiştirilemez ve
 * üç istemci aynı ucu çağırır; sözleşme tek yerde genişler.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * T1 Eski regex'ten geçen her girdi AYNEN geçer (geriye uyum).
 * T2 Ofset biçimleri geçerli IANA'ya normalleşir (POSIX işareti TERS:
 *    UTC+3 = `Etc/GMT-3`); tam saat olmayan ofset Intl ofset dilimi olur.
 * T3 Regex dışı ama Intl'in tanıdığı IANA adı aynen geçer.
 * T4 Okunamayan değer hâlâ 400 — uydurma varsayılan yok.
 * T5 Dil: `en_US` → `en-US`, betik/varyant düşer, dil kodu kalır.
 * T6 Uçtan uca: `POST /notifications/devices/register` gövdesi 400 değil;
 *    servis normalleşmiş değeri DB'ye yazar.
 */
import prisma from '../../src/core/config/db';
import { normalizeLocale, normalizeTimezone } from '../../src/utils/time';
import {
  createDeviceTokenCommandSchema,
  createDeviceTokenSchema,
} from '../../src/features/notification/device/device.schema';
import { createUserNotificationPreferenceCommandSchema } from '../../src/features/notification/preference/preference.schema';
import { createOrRefreshDeviceToken } from '../../src/features/notification/device/device.service';
import { resetDatabase } from '../utils/resetDatabase';

const istek = (timezone: string, locale = 'en-US') =>
  createDeviceTokenSchema.safeParse({
    body: { token: 't', platform: 'ANDROID', locale, timezone },
  });

const gecerliIntl = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

describe('T1 · eski geçerli girdiler aynen geçer', () => {
  it.each(['Europe/Istanbul', 'Etc/UTC', 'America/Argentina/Buenos_Aires', 'America/New_York', 'Asia/Calcutta'])(
    '%s',
    tz => {
      expect(normalizeTimezone(tz)).toBe(tz);
      const r = istek(tz);
      expect(r.success && r.data.body.timezone).toBe(tz);
    },
  );
  it('eski regex biçimindeki her dize aynen geçer (1.3 istemcisi kırılmaz)', () => {
    expect(normalizeTimezone('Foo/Bar')).toBe('Foo/Bar');
  });
  it.each(['tr-TR', 'en-US', 'en', 'tr', 'fil'])('dil %s', l => {
    expect(normalizeLocale(l)).toBe(l);
  });
});

describe('T2 · ofset biçimleri IANA olur', () => {
  it.each([
    ['GMT+03:00', 'Etc/GMT-3'],
    ['GMT+0300', 'Etc/GMT-3'],
    ['GMT+3', 'Etc/GMT-3'],
    ['UTC-05:00', 'Etc/GMT+5'],
    ['+03:00', 'Etc/GMT-3'],
    ['GMT+00:00', 'Etc/UTC'],
    ['GMT+05:30', '+05:30'],
    ['GMT-09:30', '-09:30'],
    ['GMT-13:00', '-13:00'],
    ['GMT+14:00', 'Etc/GMT-14'],
  ])('%s → %s', (ham, beklenen) => {
    expect(normalizeTimezone(ham)).toBe(beklenen);
    expect(gecerliIntl(beklenen)).toBe(true);
    const r = istek(ham);
    expect(r.success && r.data.body.timezone).toBe(beklenen);
  });

  it('işaret ters: UTC+3 dilimi İstanbul ile aynı saati gösterir', () => {
    const an = new Date('2026-10-02T12:00:00Z');
    const saat = (tz: string) =>
      new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(an);
    expect(saat(normalizeTimezone('GMT+03:00')!)).toBe(saat('Europe/Istanbul'));
  });

  it('normalleşme kararlı: ikinci geçiş değeri değiştirmez', () => {
    for (const ham of ['GMT+03:00', 'GMT+05:30', 'GMT', 'UTC', 'zh_Hans_CN']) {
      const bir = normalizeTimezone(ham);
      if (bir) expect(normalizeTimezone(bir)).toBe(bir);
      const l = normalizeLocale(ham);
      if (l) expect(normalizeLocale(l)).toBe(l);
    }
  });
});

describe('T3 · regex dışı geçerli IANA adları geçer', () => {
  it.each(['UTC', 'GMT', 'Etc/GMT-3', 'America/Port-au-Prince', 'America/Blanc-Sablon'])('%s', tz => {
    expect(normalizeTimezone(tz)).toBe(tz);
    expect(istek(tz).success).toBe(true);
  });
});

describe('T4 · okunamayan değer 400 kalır', () => {
  it.each(['', '   ', 'Foo/Bar/Baz/Qux', 'GMT+15:00', 'GMT+03:75', 'Mars/Olympus Mons', 'yerel'])('%j', tz => {
    expect(normalizeTimezone(tz)).toBeNull();
    expect(istek(tz).success).toBe(false);
  });
  it.each(['', '1234', 'x', 'en-US-xyz-!!'])('dil %j', l => {
    expect(normalizeLocale(l)).toBeNull();
    expect(istek('Europe/Istanbul', l).success).toBe(false);
  });
});

describe('T5 · dil normalleşir', () => {
  it.each([
    ['en_US', 'en-US'],
    ['tr-tr', 'tr-TR'],
    ['zh-Hans-CN', 'zh-CN'],
    ['es-419', 'es'],
    ['de-DE-u-ca-gregory', 'de-DE'],
  ])('%s → %s', (ham, beklenen) => {
    expect(normalizeLocale(ham)).toBe(beklenen);
    const r = istek('Europe/Istanbul', ham);
    expect(r.success && r.data.body.locale).toBe(beklenen);
  });

  it('tercih şeması da aynı kuralı taşır', () => {
    const r = createUserNotificationPreferenceCommandSchema.safeParse({
      userId: 'u',
      pushEnabled: true,
      locale: 'en_GB',
      timezone: 'GMT+03:00',
      allowedTopics: [],
    });
    expect(r.success && [r.data.locale, r.data.timezone]).toEqual(['en-GB', 'Etc/GMT-3']);
  });

  it('komut şeması (servisin yeniden doğrulaması) aynı sonucu verir', () => {
    const r = createDeviceTokenCommandSchema.safeParse({
      userId: 'u',
      token: 't',
      platform: 'IOS',
      locale: 'en_US',
      timezone: 'GMT',
    });
    expect(r.success && [r.data.locale, r.data.timezone]).toEqual(['en-US', 'GMT']);
  });
});

describe('T6 · servis normalleşmiş değeri yazar', () => {
  const EK = `tz${Date.now()}`;
  let userId: string;

  beforeAll(async () => {
    await resetDatabase();
    const u = await prisma.user.create({
      data: {
        id: `${EK}-u`,
        email: `${EK}-u@t.local`,
        username: `${EK}-u`,
        identities: {},
        provider: 'password',
        platform: 'android',
        status: 'ACTIVE',
      } as any,
    });
    userId = u.id;
  }, 180000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('Android ham değeri (`GMT+03:00`, `en_US`) kayda IANA + BCP-47 olarak iner', async () => {
    await createOrRefreshDeviceToken({
      userId,
      token: `${EK}-tok`,
      platform: 'ANDROID',
      locale: 'en_US',
      timezone: 'GMT+03:00',
      appVersion: '2.0',
    });
    const satir = await prisma.deviceToken.findUnique({ where: { token: `${EK}-tok` } });
    expect([satir?.locale, satir?.timezone]).toEqual(['en-US', 'Etc/GMT-3']);
  });
});
