import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { createUserNotificationPreferenceCommandSchema } from './preference.schema';
import { prismaProblems } from '../../../utils/problems';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { NotificationTopic, Prisma } from '@prisma/client';

/**
 * Kullanıcının kayıtlı tercihi yokken VARSAYILAN olarak açık gelen konular.
 *
 * 🔴 `MARKETING` BU LİSTEDEN ÇIKARILDI (2026-08-21). Pazarlama iletisi için
 * KVKK/İYS **açık rıza** ister; varsayılan olarak açmak "opt-out" modelidir ve
 * Türkiye mevzuatında geçerli bir rıza sayılmaz. Prod'da ölçüldü: **41/41**
 * kullanıcıda `MARKETING` açıktı ve hiçbiri bunu SEÇMEMİŞTİ — varsayılan
 * yazmıştı.
 *
 * ⚠ MEVCUT SATIRLARA DOKUNULMADI: 41 kullanıcının kaydını toplu değiştirmek
 * bir PROD VERİ kararıdır ve ayrı raporlanır. Bu değişiklik BUGÜNDEN SONRA
 * doğan her kullanıcıyı kapsar; geriye dönük temizlik Reader'ın kalemidir.
 *
 * Diğer konular ürünün KENDİ işleyişine ait (işlem bildirimi, pazar yeri,
 * sistem) ve hizmetin sunulması için gereklidir — pazarlama değildir.
 */
// 🔴 DIŞA AKTARILDI (2026-08-22) — ÇÜNKÜ DÜZELTME ETKİSİZDİ.
// Yukarıdaki karar yalnız "kullanıcının kayıtlı tercihi YOKKEN" dalını
// kapatıyordu. Ama `user.service.ts` hesap yaratırken listeyi ELLE yazıyor ve
// o listede `MARKETING` VARDI — yani her yeni kullanıcı için kayıt ANINDA
// açık bir tercih satırı doğuyor, varsayılan dalı hiç çalışmıyor ve
// pazarlama izni yine "seçilmemiş ama açık" oluyordu. Karar bir yerde
// verilip başka yerde elle geçersiz kılınıyordu.
// Liste artık TEK KAYNAK; ikinci bir kopya yazılırsa aynı sessiz sapma geri
// gelir (aynı sınıf: [[feedback-ikiz-ekran]]).
export const DEFAULT_ALLOWED_TOPICS: NotificationTopic[] = [
  NotificationTopic.SYSTEM,
  NotificationTopic.MARKETPLACE,
  NotificationTopic.TRADE,
  NotificationTopic.SOCIAL,
  NotificationTopic.SIGNAL,
];

export const createOrUpdateUserNotificationPreference = async (data: unknown) => {
  try {
    const parsed = validate(createUserNotificationPreferenceCommandSchema, data);
    const result = await prisma.userNotificationPreference.upsert({
      where: { userId: parsed.userId },
      create: parsed,
      update: parsed,
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};

export const getUserNotificationPreference = async (userId: string) => {
  try {
    const result = await prisma.userNotificationPreference.findUnique({
      where: { userId },
    });
    if (!result)
      return await createOrUpdateUserNotificationPreference({
        userId: userId,
        pushEnabled: true,
        locale: 'tr-TR',
        timezone: 'Europe/Istanbul',
        allowedTopics: DEFAULT_ALLOWED_TOPICS,
      });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};

export const checkUserNotificationPreference = async (
  userId: string,
  preference: NotificationTopic,
) => {
  try {
    const result = await prisma.userNotificationPreference.findUnique({
      where: { userId },
    });

    if (!result) {
      // Kayıt yoksa varsayılanı YAZ ve varsayılan kararı uygula.
      // ⚠ `locale`/`timezone` ARTIK 'tr-TR'/'Europe/Istanbul' DEĞİL: bu uygulama
      // GLOBAL hedefliyor ve buradan doğan satır kullanıcının gerçek dilini
      // bilmiyor. Prod'da 41 satırın 39'u 'tr-TR', 41'i 'Europe/Istanbul' —
      // hiçbiri ÖLÇÜLMÜŞ değildi, hepsi bu satırdan geliyordu. Uydurulmuş bir
      // yerel ayar, bildirim SAATİNİ yanlış hesaplatır (Z-13'ün tam konusu).
      // Nötr varsayılan dürüsttür: bilinmiyorsa bilinmiyor gibi davranılır.
      await createOrUpdateUserNotificationPreference({
        userId: userId,
        pushEnabled: true,
        locale: 'en-US',
        timezone: 'Etc/UTC',
        allowedTopics: DEFAULT_ALLOWED_TOPICS,
      });
      return DEFAULT_ALLOWED_TOPICS.includes(preference);
    }

    // 🔴 ANA ANAHTAR ÖNCE — ve SIGNAL'DEN ÖNCE (2026-08-21).
    //
    // Eski hâl `pushEnabled`i HİÇ okumuyordu: kullanıcı "Bildirimler" ana
    // anahtarını kapatsa bile push gidiyordu. Üstelik `SIGNAL` dalı bu
    // kontrolden ÖNCE ve KOŞULSUZ `true` dönüyordu.
    //
    // "SIGNAL asla kapatılamaz" kuralı KONU düzeyinde doğrudur (tek tek konu
    // listesinden çıkarılamaz), ama ANA ANAHTARI yenemez: ana anahtar
    // kullanıcının "bana hiç push gönderme" kararıdır ve bir konu istisnası
    // onu geçersiz kılarsa ayar YALAN söylemiş olur. App Store 4.5.4 ve
    // kullanıcı güveni aynı yere bakıyor.
    //
    // Prod ölçümü: bugün `pushEnabled = false` olan 0 kullanıcı var — yani
    // kusur GİZLİYDİ. Ama 12 cihaz kayıtlı ve push fiilen gidiyor; ana
    // anahtarı kapatan İLK kullanıcıda ihlal canlı olurdu.
    if (!result.pushEnabled) return false;

    // Konu düzeyinde SIGNAL kapatılamaz (ana anahtar açıkken).
    if (preference === NotificationTopic.SIGNAL) return true;

    return result.allowedTopics.includes(preference);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};

type GetEligibleUserIdsForCampaignPayload = {
  includeTopics: NotificationTopic[];
  excludeTopics: NotificationTopic[];
};

/**
 * 🔴 PAZARLAMA RIZASI KAPISI (2026-08-23, READER_RUNBOOK §10 · seçenek C).
 *
 * `allowedTopics` bir TERCİHTİR, bir RIZA KANITI değil. Prod ölçümü: 43
 * kullanıcının 41'inde `MARKETING` açıktı ve **hiçbiri bunu seçmemişti** —
 * varsayılan yazmıştı. Varsayılan açık olmak "opt-out"tur ve KVKK/İYS'de
 * geçerli rıza sayılmaz.
 *
 * Reader'ın MERSİS'e kayıtlı şirketiyle ONAYLI İYS BAŞVURUSU var; ama İYS
 * kaydı *altyapıdır* ve her alıcının onayını AYRI AYRI yüklemeyi ister.
 * Yüklenecek onay yoktu, çünkü kim/ne zaman/hangi metin tutulmuyordu.
 *
 * ⇒ Bu kapı GERİYE DÖNÜK VERİ DEĞİŞTİRMEZ. 41 satırdaki açık bayrak yerinde
 * kalır; kanıtsız olduğu için gönderimi AÇMAZ. Rıza geldiğinde
 * (`MarketingConsent`) kapı kendiliğinden açılır — ve o kayıt İYS'ye
 * yüklenebilir hâldedir.
 *
 * ⚠ YALNIZ MARKETING'i kapsar. `SYSTEM`/`TRADE`/`MARKETPLACE`/`SOCIAL`/
 * `SIGNAL` hizmetin işleyişine aittir ve pazarlama değildir; onlara rıza
 * kapısı koymak, oyuncunun beklediği işlem bildirimini susturmak olurdu.
 */
const rizaliKullanicilar = async (): Promise<string[]> => {
  const kayitlar = await prisma.marketingConsent.findMany({
    where: { revokedAt: null },
    select: { userId: true },
  });
  return kayitlar.map(k => k.userId);
};

export const getEligibleUserIdsForCampaign = async (
  payload: GetEligibleUserIdsForCampaignPayload,
) => {
  const whereClause: Prisma.UserNotificationPreferenceWhereInput = {
    pushEnabled: true,
  };

  // MARKETING istenmişse: KANITLI rızası olmayan hiç kimseye gitmez.
  if (payload.includeTopics?.includes(NotificationTopic.MARKETING)) {
    const rizali = await rizaliKullanicilar();
    if (rizali.length === 0) {
      logger.warn('campaign.marketing.no_consent', {
        not: 'MARKETING kampanyası istendi ama KANITLI rızası olan kullanıcı YOK — 0 alıcı döndürüldü.',
      });
      return [];
    }
    whereClause.userId = { in: rizali };
  }
  if (payload.includeTopics && payload.includeTopics.length > 0) {
    whereClause.allowedTopics = {
      hasSome: payload.includeTopics,
    };
  }
  if (payload.excludeTopics && payload.excludeTopics.length > 0) {
    whereClause.NOT = {
      allowedTopics: {
        hasSome: payload.excludeTopics,
      },
    };
  }
  try {
    const preferences = await prisma.userNotificationPreference.findMany({
      where: whereClause,
      select: {
        userId: true,
      },
    });
    return preferences.map(p => p.userId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserNotificationPreference');
  }
};
