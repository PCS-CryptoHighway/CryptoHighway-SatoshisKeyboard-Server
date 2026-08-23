/**
 * PAZARLAMA RIZASI — VERME / GERİ ALMA (§10 · C·SOR, 2026-08-23)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Rıza KAPISI 2026-08-23'te indi ve doğru çalışıyordu: kanıtlı rızası
 * olmayana MARKETING gitmiyor. Ama **yazan hiçbir yol yoktu** — tek referans
 * bir `findMany`di. Yani kapı sağlamdı ve ARKASI BOŞTU: hiç kimse asla rıza
 * veremiyor, MARKETING kanalı kalıcı olarak ölüydü.
 *
 * Bu dosya iki şeyi birden çiviler: rızanın hukuken geçerli biçimde
 * yazıldığını, VE kapının o rızayla gerçekten açıldığını (uçtan uca).
 *
 * ═══ HUKUK KATMANI (KVKK + 6563/İYS) ═════════════════════════════════════
 * ① AÇIK rıza — aktif çağrı, varsayılan YOK
 * ② HANGİ metne — `textVersion`, ve o SUNUCUDAN gelir
 * ③ NE ZAMAN — `grantedAt`, ikinci onayda TAZELENMEZ (an bir kanıttır)
 * ④ RET her zaman mümkün, anında işler, kayıt SİLİNMEZ
 */
import prisma from '../../src/core/config/db';
import {
  getMarketingConsent,
  grantMarketingConsent,
  revokeMarketingConsent,
  MARKETING_CONSENT_TEXT_VERSION,
} from '../../src/features/notification/consent/marketing-consent.service';
import { getEligibleUserIdsForCampaign } from '../../src/features/notification/preference/preference.service';
import { NotificationTopic } from '@prisma/client';
import { resetDatabase } from '../utils/resetDatabase';

const EK = 'rzv';
const A = `${EK}-a`;
const B = `${EK}-b`;

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id, username: id, email: `${id}@t.local`, name: id,
      identities: {}, provider: 'password', platform: 'IOS',
      status: 'ACTIVE', isVerified: true,
    } as never,
  });
  await prisma.userNotificationPreference.create({
    data: {
      userId: id, pushEnabled: true, locale: 'en-US', timezone: 'Etc/UTC',
      allowedTopics: [NotificationTopic.SYSTEM, NotificationTopic.MARKETING],
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await kullanici(A);
  await kullanici(B);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('§10 C·SOR — pazarlama rızası verme/geri alma', () => {
  it('🔴 VAKUM: iki kullanıcı kuruldu ve İKİSİNİN DE MARKETING tercihi AÇIK', async () => {
    // Kurulumun anlamı buna dayanır: tercih açık ama RIZA yok — kapının
    // ayırt etmesi gereken tam bu durumdur. Kurulum sessizce düşerse
    // aşağıdaki "alıcı değil" iddiası boşluğa yeşil yanar.
    const n = await prisma.userNotificationPreference.count({
      where: { userId: { in: [A, B] }, allowedTopics: { has: NotificationTopic.MARKETING } },
    });
    expect(n).toBe(2);
    expect(await prisma.marketingConsent.count()).toBe(0);
  });

  it('rıza YOKKEN durum: granted=false, yürürlükteki metin sürümü bildirilir', async () => {
    const s = await getMarketingConsent(A);
    expect(s.granted).toBe(false);
    expect(s.grantedAt).toBeNull();
    // İstemci hangi metni göstereceğini SUNUCUDAN öğrenir.
    expect(s.currentTextVersion).toBe(MARKETING_CONSENT_TEXT_VERSION);
  });

  it('🔴 UÇTAN UCA: rıza verilince kampanya alıcısı OLUR', async () => {
    // Bu, tüm işin sebebi. Kapı vardı ama arkası boştu.
    const oncesi = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING], excludeTopics: [],
    });
    expect(oncesi).not.toContain(A);

    await grantMarketingConsent(A, 'IN_APP_CARD');

    const sonrasi = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING], excludeTopics: [],
    });
    expect(sonrasi).toContain(A);
    // B rıza VERMEDİ — hâlâ dışarıda.
    expect(sonrasi).not.toContain(B);
  });

  it('🔴 METİN SÜRÜMÜ SUNUCUDAN — istemci uyduramaz', async () => {
    const c = await prisma.marketingConsent.findUniqueOrThrow({ where: { userId: A } });
    expect(c.textVersion).toBe(MARKETING_CONSENT_TEXT_VERSION);
    // Servis imzası `textVersion` ALMIYOR: uydurma bir sürüm İYS'ye yanlış
    // kanıt olarak yüklenirdi. (Tip düzeyinde de imkânsız — bu test o
    // kararın YAZILI hâli.)
    expect(grantMarketingConsent.length).toBeLessThanOrEqual(2);
  });

  it('🔴 İKİNCİ ONAY `grantedAt`i TAZELEMEZ — rızanın ANI bir kanıttır', async () => {
    const once = await prisma.marketingConsent.findUniqueOrThrow({ where: { userId: A } });
    await new Promise(r => setTimeout(r, 15));
    await grantMarketingConsent(A, 'SETTINGS');
    const sonra = await prisma.marketingConsent.findUniqueOrThrow({ where: { userId: A } });
    expect(sonra.grantedAt.getTime()).toBe(once.grantedAt.getTime());
  });

  it('bilinmeyen kaynak reddedilir (serbest metin YOK)', async () => {
    await expect(grantMarketingConsent(B, 'TELEPATI')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('🔴 RET: anında işler, kayıt SİLİNMEZ, alıcılıktan düşer', async () => {
    const s = await revokeMarketingConsent(A);
    expect(s.granted).toBe(false);
    expect(s.revokedAt).not.toBeNull();

    // Kayıt DURUR — silinen bir ret, hiç verilmemiş bir ret gibi görünür.
    const c = await prisma.marketingConsent.findUnique({ where: { userId: A } });
    expect(c).not.toBeNull();
    expect(c!.revokedAt).not.toBeNull();

    const alicilar = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING], excludeTopics: [],
    });
    expect(alicilar).not.toContain(A);
  });

  it('rızası olmayanın RET çağrısı da 200 döner (idempotent)', async () => {
    // Başarısız olsaydı kullanıcı "hâlâ gönderiliyorum" sanısına düşerdi.
    const s = await revokeMarketingConsent(B);
    expect(s.granted).toBe(false);
  });

  it('🔴 RET SONRASI YENİ RIZA: tarih yenilenir ve İYS DAMGASI SIFIRLANIR', async () => {
    // Damga sıfırlanmasaydı, eski yüklemenin izi yeni rızayı "zaten
    // bildirildi" gibi gösterir ve İYS bildirimi hiç yapılmazdı.
    await prisma.marketingConsent.update({
      where: { userId: A },
      data: { iysUploadedAt: new Date() },
    });
    const s = await grantMarketingConsent(A, 'IN_APP_CARD');
    expect(s.granted).toBe(true);
    const c = await prisma.marketingConsent.findUniqueOrThrow({ where: { userId: A } });
    expect(c.revokedAt).toBeNull();
    expect(c.iysUploadedAt).toBeNull();
  });
});
