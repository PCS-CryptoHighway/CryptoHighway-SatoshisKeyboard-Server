/**
 * TRAIN · BİLDİRİM BÜTÇESİ + ZİL (TS-1, 2026-10-02) — TRAIN-MIMARI-NOTU §3.8 ·
 * §9 D6 · DERSLER KARAR 12 + 14(c).
 *
 * ZİL ÖLÇÜLDÜ (TS-1 ilk iş, DURUM): SK'nin uygulama içi zili VAR ve tek
 * kaynağı `NotificationDelivery`dir — oyuncunun SENT satırları gelen kutusu,
 * `openedAt = null` olanlar okunmamış. Web `src/api/sk.ts` › `GET
 * /users/:uid/notifications` + `/unread-count`; iOS `UserService.swift`
 * › `/users/:uid/notifications/unread-count` → `UserViewModel
 * .unreadNotificationCount` → `SKUstBar` zil rozeti. Sunucu
 * `delivery.service.ts` (oyuncu görünümü: yalnız kendi SENT satırları).
 * Satır çift amaçlıdır (`push.service.ts` › `markInAppDeliveriesAsSent`):
 * `deviceTokenId` doluysa FCM push + zil, boşsa YALNIZ zil (`IN_APP_ONLY`).
 * ⇒ Yeni inbox tablosu AÇILMADI; Train zile bu satırla yazar.
 *
 * KURALLAR
 *  · Olay başına TEK satır (gelen kutusunda tek kayıt): `dedupeKey =
 *    train:<uid>:<olay>` — aynı olay iki kez bildirilmez (14c).
 *  · Push yalnız AKSİYON isteyen olaya (P02 sinyal penceresi açıldı; Blok 533 · KARAR 138:
 *    P03 kırılım çağrısı ve P05 işaret de — aynı günlük bütçeyi paylaşır);
 *    tur sonucu ve VOID push ALMAZ → yalnız zil (D6).
 *  · Günlük bütçe kullanıcı başına 1 push (UTC gün; 14c "ilk varsayılan en
 *    temkinli"). Bütçe sayımı + yazım kullanıcı başına danışma kilidiyle
 *    (`pg_advisory_xact_lock`) tek işlemde: iki eşzamanlı olay ikinci push'u
 *    doğuramaz. Bütçe dolunca olay yine zile yazılır.
 *  · Tek dokunuş = tek cihaz: push en son görülen cihaza (`lastSeenAt`
 *    sırası, `device.service.ts`); her cihaza ayrı satır gelen kutusunu
 *    çoğaltırdı.
 *  · Satır oyuncunun dilinde (541-b): dil her satırda en son görülen
 *    cihazın `locale`ından — push almayan zil satırı da; cihaz yoksa EN.
 *    X309 · KARAR 166: satır iki dili de taşır (`textByLang`); zil listesi
 *    okuyanın o istekteki dilini seçer. `title · body · locale` push metnidir.
 *  · Push'u oyuncunun tercihi keser (`checkUserNotificationPreference`:
 *    ana anahtar + konu); zil kaydı yine yazılır (olay defteri, kesinti değil).
 *  · Oyuncu harekete geçince bekleyen push iptal (14c): `bekleyenPushuIptalEt`
 *    henüz gönderilmemiş (QUEUED) satırı yalnız-zile çevirir.
 *  · "Zamana duyarlı" işareti, uydurma aciliyet, ikinci hatırlatma YOK.
 *  · Sinyal başına push AYARI (14c "oyuncu kendisi açabilir"): alanı doğacak
 *    depo yok (göç yasak, TS-1) → bugün en temkinli varsayılan (günde 1)
 *    tek yoldur; `gunlukButce` parametresi ayar gelince oradan beslenir.
 *    E-posta özeti bu taşta yok (§3.8, §10).
 */
import { DeliveryStatus, NotificationTopic, Prisma, PrismaClient } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { getActiveDeviceTokensByUserId } from '../notification/device/device.service';
import { checkUserNotificationPreference } from '../notification/preference/preference.service';
import { sunucuZamaniMs } from '../sk-sunum/sunum.saat';

export const TRAIN_BILDIRIM_ONEKI = 'train:';
/**
 * Train bildiriminin varışı (S-train-link, 2026-10-08): iOS `DeepLinkRouter.acceptedPaths`
 * `/train` → Train LESSONS kökü (`PushDeepLinkHost.route`, TI-5 85ca8997). Push `data.deepLink`
 * ve zil satırı YOL taşır (seed şablonları gibi `/terminal`, `/store`); `cryptohighway://train`
 * URL'si de aynı yola iner. iOS `deeplink_sahipligi_guard` R7 bu dizindeki deepLink alanının dize
 * literalini kabul kümesine karşı sayar → değer burada literal kalır, çağıranlar yayar.
 */
export const TRAIN_VARISI = { deepLink: '/train' } as const;
/** Kullanıcı başına UTC günde en çok push (DERSLER KARAR 14c · AI "Law 1"). Kaynak izi SZXQEVMV (kayıt satırı TS-3'e devredildi, DURUM). */
export const GUNLUK_PUSH_BUTCESI = 1;
/** `dataJson` işareti: bu satır push hakkı harcadı (cihaz satırı sonradan silinse de sayılır). */
export const PUSH_ISARETI = 'trainPush';

export type TrainDil = 'en' | 'tr';
export interface TrainBildirimMetni {
  baslik: string;
  govde: string;
}

export interface TrainBildirimi {
  userId: string;
  /** Kullanıcı başına tekil olay: `sinyal:<sinyalId>` · `tur:<turId>:sonuc` · `tur:<turId>:void`. */
  olay: string;
  /** Aksiyon isteyen olay mı (yalnız bunlar push hakkı harcar). */
  aksiyon: boolean;
  konu: NotificationTopic;
  metin: Record<TrainDil, TrainBildirimMetni>;
  deepLink?: string | null;
  /** FCM `data` alanı string ister; değerler dize. */
  veri?: Record<string, string>;
}

export interface BildirimSonucu {
  zil: boolean;
  push: boolean;
  /** Neden push yok / neden satır yok (ölçüm ve test için). */
  neden?: 'tekrar' | 'aksiyon-degil' | 'tercih' | 'cihaz-yok' | 'butce';
}

type Db = PrismaClient | Prisma.TransactionClient;

export const zilAnahtari = (userId: string, olay: string) => `${TRAIN_BILDIRIM_ONEKI}${userId}:${olay}`;
/** Blok 533 · KARAR 138: P03/P05 olay anahtarı — oyuncu karar verince bekleyen push bu anahtarla iptal (14c). */
export const turOlayiAnahtari = (turId: string) => `olay:${turId}`;

/** UTC günün [başı, sonu). */
export function utcGunu(an: Date): { bas: Date; son: Date; gun: string } {
  const bas = new Date(Date.UTC(an.getUTCFullYear(), an.getUTCMonth(), an.getUTCDate()));
  return { bas, son: new Date(bas.getTime() + 86_400_000), gun: bas.toISOString().slice(0, 10) };
}

const dilOf = (locale: string | null | undefined): TrainDil => (locale?.toLowerCase().startsWith('tr') ? 'tr' : 'en');

export interface BildirimBagimliliklari {
  db: PrismaClient;
  tercih: (userId: string, konu: NotificationTopic) => Promise<boolean>;
  cihazlar: (userId: string) => Promise<Array<{ id: string; locale: string; timezone: string }>>;
  gunlukButce: number;
}

const varsayilan: BildirimBagimliliklari = {
  db: prisma,
  tercih: checkUserNotificationPreference,
  cihazlar: getActiveDeviceTokensByUserId,
  gunlukButce: GUNLUK_PUSH_BUTCESI,
};

/** Bugün (UTC) bu kullanıcıya Train push hakkı harcanmış satır sayısı. */
export async function bugunkuPushSayisi(db: Db, userId: string, an: Date): Promise<number> {
  const { bas, son } = utcGunu(an);
  return db.notificationDelivery.count({
    where: {
      userId,
      dedupeKey: { startsWith: `${TRAIN_BILDIRIM_ONEKI}${userId}:` },
      dataJson: { path: [PUSH_ISARETI], equals: '1' },
      queuedAt: { gte: bas, lt: son },
    },
  });
}

/**
 * Olayı zile yaz; aksiyon olayıysa ve bütçe varsa aynı satır push da taşır.
 * Hata iş akışını DURDURMAZ (bildirim defter değildir): loglanır, sonuç döner.
 */
export async function bildir(b: TrainBildirimi, an: Date = new Date(sunucuZamaniMs()), bag: Partial<BildirimBagimliliklari> = {}): Promise<BildirimSonucu> {
  const d = { ...varsayilan, ...bag };
  try {
    const anahtar = zilAnahtari(b.userId, b.olay);
    // Push için gereken dış okumalar işlem DIŞINDA (tercih okuyucusu eksik satırı kendisi yazar).
    const tercihVar = b.aksiyon ? await d.tercih(b.userId, b.konu) : false;
    // 541-b: dil her satırda en son görülen cihazdan (`notification.service.ts` ile aynı kaynak) —
    // aksiyonsuz/tercihi kapalı satır da oyuncunun dilinde. Okuma hatası satırı düşürmez: dil bilinmez → EN.
    // Tercih `locale`ı kaynak DEĞİL: sunucu tercih dilini yazmaz (X325); kaynak cihaz satırıdır.
    const dilCihazi = await d.cihazlar(b.userId).then((c) => c[0] ?? null, (error) => {
      logger.warn('sk.train.bildirim_dil_failed', { olay: b.olay, error: String((error as Error)?.message ?? error) });
      return null;
    });
    const cihaz = b.aksiyon && tercihVar ? dilCihazi : null;

    return await d.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`train-bildirim:${b.userId}`}))::text`;
      if (await tx.notificationDelivery.findUnique({ where: { dedupeKey: anahtar }, select: { id: true } })) {
        return { zil: false, push: false, neden: 'tekrar' as const };
      }
      let push = false;
      let neden: BildirimSonucu['neden'];
      if (!b.aksiyon) neden = 'aksiyon-degil';
      else if (!tercihVar) neden = 'tercih';
      else if (!cihaz) neden = 'cihaz-yok';
      else if ((await bugunkuPushSayisi(tx, b.userId, an)) >= d.gunlukButce) neden = 'butce';
      else push = true;

      const dil = dilOf(dilCihazi?.locale);
      const m = b.metin[dil];
      // K1: `createdAt` TIMESTAMP(3); aynı ms'deki iki satır gelen kutusunda (createdAt, id=uuid) rastgele sıralanır.
      // Kilit altında oyuncunun son satırından en az 1 ms sonra yaz → yazım sırası = gelen kutusu sırası.
      // Saat `@default(now())` ile aynı kaynak (Prisma istemcisi); ham SQL now() timestamptz, sütun dilimsiz → kullanılmaz.
      const son = await tx.notificationDelivery.findFirst({ where: { userId: b.userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
      // #436 istisna: `createdAt` sırası Train dışı satırların `@default(now())` duvar saatiyle aynı sütunda; ofset karışırsa gelen kutusu sırası bozulur.
      const olusma = new Date(Math.max(Date.now(), (son?.createdAt.getTime() ?? 0) + 1));
      await tx.notificationDelivery.create({
        data: {
          createdAt: olusma,
          userId: b.userId,
          deviceTokenId: push ? cihaz!.id : null,
          topic: b.konu,
          locale: dilCihazi?.locale ?? (dil === 'tr' ? 'tr-TR' : 'en-US'),
          timezone: dilCihazi?.timezone ?? 'Etc/UTC',
          title: m.baslik,
          body: m.govde,
          // X309 · KARAR 166 K1: metin iki dilli gelir → zil satırı ikisini de saklar.
          textByLang: { en: { title: b.metin.en.baslik, body: b.metin.en.govde }, tr: { title: b.metin.tr.baslik, body: b.metin.tr.govde } },
          dataJson: { ...(b.veri ?? {}), trainOlay: b.olay, ...(push ? { [PUSH_ISARETI]: '1' } : {}) },
          deepLink: b.deepLink ?? null,
          status: DeliveryStatus.QUEUED,
          dedupeKey: anahtar,
          queuedAt: an,
        },
      });
      return { zil: true, push, ...(neden ? { neden } : {}) };
    });
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2002') return { zil: false, push: false, neden: 'tekrar' };
    logger.warn('sk.train.bildirim_failed', { olay: b.olay, error: String((error as Error)?.message ?? error) });
    return { zil: false, push: false };
  }
}

/**
 * Oyuncu harekete geçti (14c "bekleyen her şey iptal"): henüz gönderilmemiş
 * push'u yalnız-zile çevirir. Zil kaydı kalır; harcanan bütçe geri verilmez
 * (günde en çok 1 sözü gönderim sayısını değil üst sınırı korur).
 */
export async function bekleyenPushuIptalEt(userId: string, olay: string, db: Db = prisma): Promise<boolean> {
  try {
    const r = await db.notificationDelivery.updateMany({
      where: { dedupeKey: zilAnahtari(userId, olay), status: DeliveryStatus.QUEUED, deviceTokenId: { not: null } },
      data: { deviceTokenId: null },
    });
    return r.count > 0;
  } catch (error) {
    logger.warn('sk.train.bildirim_iptal_failed', { olay, error: String((error as Error)?.message ?? error) });
    return false;
  }
}
