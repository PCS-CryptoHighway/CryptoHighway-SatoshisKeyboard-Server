/**
 * PAZARLAMA RIZASI KAPISI — READER_RUNBOOK §10 · seçenek C (2026-08-23)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `UserNotificationPreference.allowedTopics` bir TERCİHTİR, bir RIZA KANITI
 * değil. Prod ölçümü: 43 kullanıcının **41'inde `MARKETING` açıktı ve
 * hiçbiri bunu seçmemişti** — varsayılan yazmıştı. Varsayılan açık olmak
 * "opt-out"tur ve KVKK/İYS'de geçerli rıza sayılmaz.
 *
 * Reader'ın MERSİS'e kayıtlı şirketiyle ONAYLI İYS BAŞVURUSU var — ama İYS
 * kaydı *altyapıdır* ve her alıcının onayını AYRI AYRI yüklemeyi ister.
 * Yüklenecek onay yoktu, çünkü kim/ne zaman/hangi metin TUTULMUYORDU.
 *
 * ═══ ÇÖZÜM: VERİ DEĞİL KAPI ══════════════════════════════════════════════
 * 41 satırdaki açık bayrağı toplu silmek (seçenek A) rızayı YOK EDER;
 * dokunmamak (B) kanıtlanamayan rızayı sürdürür. Seçenek C, kapıyı
 * `MarketingConsent`e taşır: bayrak yerinde kalır ama **kanıtsız olduğu için
 * gönderimi açmaz.** Rıza geldiğinde kapı kendiliğinden açılır ve o kayıt
 * İYS'ye yüklenebilir hâldedir.
 *
 * ⚠ KAPSAM YALNIZ MARKETING. `SYSTEM`/`TRADE`/`MARKETPLACE`/`SOCIAL`/`SIGNAL`
 * hizmetin işleyişine aittir; onlara rıza kapısı koymak, oyuncunun BEKLEDİĞİ
 * işlem bildirimini susturmak olurdu.
 */
import prisma from '../../src/core/config/db';
import { getEligibleUserIdsForCampaign } from '../../src/features/notification/preference/preference.service';
import { NotificationTopic } from '@prisma/client';
import { resetDatabase } from '../utils/resetDatabase';

const EK = 'rzk';

async function kullanici(ad: string) {
  const u = await prisma.user.create({
    data: {
      id: `${EK}-${ad}`,
      email: `${EK}-${ad}@t.local`,
      username: `${EK}-${ad}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  return u.id;
}

/** Eski dünyanın hâli: MARKETING AÇIK ama rıza kaydı YOK. */
async function eskiDunyaTercihi(userId: string) {
  await prisma.userNotificationPreference.create({
    data: {
      userId,
      pushEnabled: true,
      locale: 'en-US',
      timezone: 'Etc/UTC',
      allowedTopics: [
        NotificationTopic.SYSTEM,
        NotificationTopic.TRADE,
        NotificationTopic.MARKETING,
      ],
    },
  });
}

async function riza(userId: string, revoked = false) {
  await prisma.marketingConsent.create({
    data: {
      userId,
      textVersion: 'tr-2026-08-23-v1',
      source: 'IN_APP_CARD',
      revokedAt: revoked ? new Date() : null,
    },
  });
}

describe('PAZARLAMA RIZASI KAPISI — §10 seçenek C', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('🔴 VAKUM: eski dünya kurulumu GERÇEKTEN kurulabiliyor', async () => {
    // Kapının anlamı, kurulumun "MARKETING açık ama rızasız" olmasına dayanır.
    // Kurulum sessizce kurulamazsa bütün dosya boşluğa yeşil yanardı.
    const u = await kullanici('vakum');
    await eskiDunyaTercihi(u);
    const p = await prisma.userNotificationPreference.findUnique({ where: { userId: u } });
    expect(p?.allowedTopics).toContain(NotificationTopic.MARKETING);
    expect(await prisma.marketingConsent.findUnique({ where: { userId: u } })).toBeNull();
  });

  it('🔴 MARKETING açık AMA rıza YOK → kampanya alıcısı DEĞİL', async () => {
    const u = await kullanici('rizasiz');
    await eskiDunyaTercihi(u);
    const alicilar = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING],
      excludeTopics: [],
    });
    expect(alicilar).not.toContain(u);
  });

  it('✅ KANITLI rızası olan → alıcı', async () => {
    const u = await kullanici('rizali');
    await eskiDunyaTercihi(u);
    await riza(u);
    const alicilar = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING],
      excludeTopics: [],
    });
    expect(alicilar).toContain(u);
  });

  it('🔴 RIZA GERİ ALINMIŞSA (`revokedAt`) → alıcı DEĞİL', async () => {
    const u = await kullanici('geri-alan');
    await eskiDunyaTercihi(u);
    await riza(u, true);
    const alicilar = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING],
      excludeTopics: [],
    });
    expect(alicilar).not.toContain(u);
  });

  it('✅ MARKETING DIŞI konular kapıdan ETKİLENMEZ (hizmet bildirimi susmaz)', async () => {
    // Rızası OLMAYAN bir kullanıcı, TRADE kampanyasının alıcısı olmalı —
    // aksi hâlde rıza kapısı, oyuncunun beklediği işlem bildirimini de
    // susturmuş olurdu.
    const u = await kullanici('trade');
    await eskiDunyaTercihi(u);
    const alicilar = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.TRADE],
      excludeTopics: [],
    });
    expect(alicilar).toContain(u);
  });

  it('🔴 HİÇ rıza yoksa MARKETING kampanyası BOŞ küme döner', async () => {
    // Tüm rıza kayıtlarını kaldır — "kimseye gitmez" hâli.
    await prisma.marketingConsent.deleteMany({});
    const alicilar = await getEligibleUserIdsForCampaign({
      includeTopics: [NotificationTopic.MARKETING],
      excludeTopics: [],
    });
    expect(alicilar).toEqual([]);
  });
});
