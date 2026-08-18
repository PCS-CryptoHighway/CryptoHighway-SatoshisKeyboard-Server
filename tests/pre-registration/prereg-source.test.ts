/**
 * ÖN-KAYIT KANAL ALANI (2026-08-18) — "bu insan NEREDEN geldi".
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Trafik hattı ölçüldü: landing page VAR ve canlı, formu ÇALIŞIYOR, ön-kayıt
 * backend'i hazır. Ama "hangi kanal getirdi" sorusunun hiçbir yerde cevabı
 * yoktu ve attribution SDK'sı da SIFIR (AppsFlyer/Adjust/Branch/SKAdNetwork
 * → 0 dosya, ölçüldü).
 *
 * ⚠ ZAMANLAMA: bu alan TRAFİK AKMADAN ÖNCE indi. **İlk kohort BİR KEZ gelir**
 * — kaynaksız toplanan bir liste sonradan etiketlenemez, ve geriye dönük
 * uydurma etiket kaynaksızlıktan KÖTÜDÜR.
 *
 * ═══ ÇİVİLENEN DÖRT DAVRANIŞ ═════════════════════════════════════════════
 * 1. Kanal isteğe yazılır ve doğrulamada `PreRegistration`a TAŞINIR.
 *    (Taşınmazsa yalnız "kim doğruladı" bilinir, "hangi kanal doğrulattı"
 *    bilinmez — oysa ölçülmesi gereken oran tam olarak odur.)
 * 2. Kanal yoksa `unknown` YAZILIR, NULL bırakılmaz. "Bilinmiyor" ile
 *    "hiç sorulmadı" aynı şey değildir — bu deponun en pahalı kayıtlı
 *    hatası (`/health` "hiç bakmadım"ı "clean" sanıyordu).
 * 3. Tekrar istekte İLK kanal EZİLMEZ — atıf ilk temasındır.
 * 4. Bozuk biçim kaydı DÜŞÜRMEZ (zod reddeder, ama servis katmanı
 *    normalize eder) — kanal uğruna kaydın kendisini kaybetmek en kötü
 *    takas olurdu.
 */
jest.mock('../../src/features/pre-registration/pre-registration.mailer', () => ({
  sendPreRegistrationEmail: jest.fn().mockResolvedValue({ messageId: 'test' }),
  sendPreRegistrationSuccessEmail: jest.fn().mockResolvedValue({ messageId: 'test' }),
}));

import prisma from '../../src/core/config/db';
import {
  preRegistrationRequest,
  preRegistrationVerify,
} from '../../src/features/pre-registration/pre-registration.service';
import { resetDatabase } from '../utils/resetDatabase';

/** İstek yolunda üretilen ham token'ı mailer mock'undan geri alır. */
const mailer = jest.requireMock(
  '../../src/features/pre-registration/pre-registration.mailer',
) as { sendPreRegistrationEmail: jest.Mock };

function sonToken(): string {
  const cagrilar = mailer.sendPreRegistrationEmail.mock.calls;
  return cagrilar[cagrilar.length - 1][1] as string;
}

beforeAll(async () => {
  await resetDatabase();
}, 60000);

beforeEach(async () => {
  await prisma.preRegistration.deleteMany({});
  await prisma.preRegistrationRequest.deleteMany({});
  mailer.sendPreRegistrationEmail.mockClear();
});

describe('ön-kayıt · kanal (source)', () => {
  it('kanal isteğe yazılır ve DOĞRULAMADA kayda TAŞINIR', async () => {
    const email = 'kanal1@example.com';
    await preRegistrationRequest(email, 'en', 'instagram');

    const istek = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    expect(istek!.source).toBe('instagram');

    await preRegistrationVerify(email, sonToken(), 'en');

    const kayit = await prisma.preRegistration.findUnique({ where: { email } });
    // Taşınmazsa "hangi kanal DOĞRULATTI" cevapsız kalır — istek ≠ doğrulama.
    expect(kayit!.source).toBe('instagram');
  });

  it('kanal YOKSA `unknown` yazılır — NULL bırakılmaz', async () => {
    const email = 'kanal2@example.com';
    await preRegistrationRequest(email, 'en');

    const istek = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    // NULL "hiç sorulmadı" demektir; 'unknown' AÇIK bir cevaptır.
    expect(istek!.source).toBe('unknown');

    await preRegistrationVerify(email, sonToken(), 'en');
    const kayit = await prisma.preRegistration.findUnique({ where: { email } });
    expect(kayit!.source).toBe('unknown');
  });

  it('bozuk biçim kaydı DÜŞÜRMEZ — normalize edilir', async () => {
    const email = 'kanal3@example.com';
    // Boşluk, büyük harf ve nokta içeren gerçekçi bir referrer host'u.
    await preRegistrationRequest(email, 'en', '  Instagram.COM ');

    const istek = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    expect(istek!.source).toBe('instagramcom');
  });

  it('yalnız yasak karakterden oluşan değer `unknown` olur, kayıt YAŞAR', async () => {
    const email = 'kanal4@example.com';
    await preRegistrationRequest(email, 'en', '!!!  ///');

    const istek = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    expect(istek).not.toBeNull(); // kayıt DÜŞMEDİ
    expect(istek!.source).toBe('unknown');
  });

  it('TEKRAR istekte İLK kanal EZİLMEZ — atıf ilk temasındır', async () => {
    const email = 'kanal5@example.com';
    await preRegistrationRequest(email, 'en', 'instagram');
    // Aynı kişi maili bulamayıp doğrudan geri döner (kanal bilgisi yok).
    await preRegistrationRequest(email, 'en');

    const istek = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    // 'unknown'a düşseydi Instagram'ın getirdiği kişi "direct" sayılırdı.
    expect(istek!.source).toBe('instagram');
  });
});
