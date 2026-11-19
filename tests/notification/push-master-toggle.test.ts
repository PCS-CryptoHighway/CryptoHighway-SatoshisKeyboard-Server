/**
 * BİLDİRİM ANA ANAHTARI — ayar yalan söylemez (2026-08-21)
 *
 * ═══ KAPATILAN İKİ KUSUR ═════════════════════════════════════════════════
 * 1. `checkUserNotificationPreference` `pushEnabled`i **HİÇ okumuyordu**.
 *    Kullanıcı "Bildirimler" ana anahtarını kapatsa bile push gidiyordu.
 * 2. `SIGNAL` dalı bu kontrolden **ÖNCE** ve **KOŞULSUZ** `true` dönüyordu —
 *    yani ana anahtar okunmaya başlasa bile SIGNAL onu atlardı.
 *
 * "SIGNAL asla kapatılamaz" kuralı KONU düzeyinde doğrudur (tek tek konu
 * listesinden çıkarılamaz), ama ANA ANAHTARI yenemez: ana anahtar kullanıcının
 * "bana hiç push gönderme" kararıdır. Bir konu istisnası onu geçersiz kılarsa
 * ekrandaki ayar YALAN söylemiş olur.
 *
 * ═══ ÜÇÜNCÜ KUSUR: PAZARLAMA VARSAYILAN AÇIKTI ══════════════════════════
 * `DEFAULT_ALLOWED_TOPICS` içinde `MARKETING` vardı. Prod'da ölçüldü: **41/41**
 * kullanıcıda açık ve hiçbiri SEÇMEMİŞ — varsayılan yazmış. KVKK/İYS pazarlama
 * iletisi için AÇIK RIZA ister; opt-out modeli geçerli rıza sayılmaz.
 * ⚠ Mevcut 41 satıra DOKUNULMADI — toplu değişiklik prod veri kararıdır.
 *
 * ═══ NEDEN "BUGÜN ZARARSIZ" BİR SAVUNMA DEĞİL ═══════════════════════════
 * Prod: `pushEnabled = false` olan **0** kullanıcı → kusur GİZLİYDİ.
 * Ama **12 cihaz kayıtlı** (hepsi iOS, bugün güncellenmiş) ve push fiilen
 * gidiyor. Ana anahtarı kapatan İLK kullanıcıda ihlal canlı olurdu.
 */
import { NotificationTopic } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { checkUserNotificationPreference } from '../../src/features/notification/preference/preference.service';
import { resetDatabase } from '../utils/resetDatabase';

const EK = `push${Date.now()}`;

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

async function tercih(userId: string, pushEnabled: boolean, topics: NotificationTopic[]) {
  await prisma.userNotificationPreference.create({
    data: { userId, pushEnabled, locale: 'en-US', timezone: 'Etc/UTC', allowedTopics: topics } as any,
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Ana anahtar — kapalıysa HİÇBİR push gitmez', () => {
  it('🔴 VAKUM KORUMASI: kapı GERÇEKTEN çağrılabiliyor ve AÇIKTA true dönüyor', async () => {
    const uid = await kullanici('acik');
    await tercih(uid, true, [NotificationTopic.TRADE, NotificationTopic.SYSTEM]);
    // Pozitif yol çalışmıyorsa aşağıdaki "false" iddiaları bir şey kanıtlamaz.
    expect(await checkUserNotificationPreference(uid, NotificationTopic.TRADE)).toBe(true);
  }, 60000);

  it('🔴 ANA ANAHTAR KAPALI → konu açık olsa bile FALSE', async () => {
    const uid = await kullanici('kapali');
    await tercih(uid, false, [NotificationTopic.TRADE, NotificationTopic.SYSTEM]);
    expect(await checkUserNotificationPreference(uid, NotificationTopic.TRADE)).toBe(false);
    expect(await checkUserNotificationPreference(uid, NotificationTopic.SYSTEM)).toBe(false);
  }, 60000);

  it('🔴 ANA ANAHTAR KAPALI → SIGNAL de GEÇEMEZ (istisna anahtarı yenemez)', async () => {
    const uid = await kullanici('kapaliSignal');
    await tercih(uid, false, [NotificationTopic.SIGNAL]);
    // Eski kod burada KOŞULSUZ true dönüyordu — en tehlikeli dal buydu.
    expect(await checkUserNotificationPreference(uid, NotificationTopic.SIGNAL)).toBe(false);
  }, 60000);

  it('ANA ANAHTAR AÇIK → SIGNAL konu listesinde olmasa da geçer', async () => {
    // Konu düzeyindeki "SIGNAL kapatılamaz" kuralı KORUNUR.
    const uid = await kullanici('acikSignal');
    await tercih(uid, true, [NotificationTopic.SYSTEM]);
    expect(await checkUserNotificationPreference(uid, NotificationTopic.SIGNAL)).toBe(true);
  }, 60000);

  it('ANA ANAHTAR AÇIK → listede olmayan konu GEÇMEZ', async () => {
    const uid = await kullanici('konuKapali');
    await tercih(uid, true, [NotificationTopic.SYSTEM]);
    expect(await checkUserNotificationPreference(uid, NotificationTopic.TRADE)).toBe(false);
  }, 60000);
});

describe('🔴 PAZARLAMA — varsayılan olarak AÇIK DOĞMAZ (KVKK/İYS açık rıza)', () => {
  it('tercihi olmayan kullanıcıda MARKETING kapalı, ürün konuları açık', async () => {
    const uid = await kullanici('yeni');
    // Hiç tercih satırı YOK → fonksiyon varsayılanı yazar ve kararı verir.
    expect(await checkUserNotificationPreference(uid, NotificationTopic.MARKETING)).toBe(false);
    expect(await checkUserNotificationPreference(uid, NotificationTopic.TRADE)).toBe(true);
  }, 60000);

  it('yazılan varsayılan satırda MARKETING YOK ve yerel ayar UYDURULMAMIŞ', async () => {
    const kayit = await prisma.userNotificationPreference.findUniqueOrThrow({
      where: { userId: `${EK}-yeni` },
    });
    expect(kayit.allowedTopics).not.toContain(NotificationTopic.MARKETING);
    expect(kayit.allowedTopics).toContain(NotificationTopic.TRADE);
    // 🔴 Eskiden 'tr-TR'/'Europe/Istanbul' yazılıyordu — ölçülmemiş bir yerel
    // ayar, bildirim SAATİNİ yanlış hesaplatır. X325: «nötr varsayılan» da bir
    // uydurmaydı; bilinmiyorsa YAZILMAZ.
    expect(kayit.locale).toBeNull();
    expect(kayit.timezone).toBeNull();
  }, 60000);
});
