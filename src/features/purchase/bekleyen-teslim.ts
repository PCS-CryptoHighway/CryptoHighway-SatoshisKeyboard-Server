/**
 * BEKLEYEN TESLİM DEFTERİ — geçici doğrulama hatasında ödenmiş teslim KAYBOLMAZ.
 * (DERSLER KARAR 19b, 2026-09-27; teşhis `wf_6217c4df-57c`)
 *
 * ═══ KUSUR ════════════════════════════════════════════════════════════════
 * Apple 5xx/ağ hatası verdiğinde adaptör 4 kez deniyor (doğru), sonra
 * `success:false` dönüyor ve `purchase.service` bunu "geçersiz makbuz" ile
 * AYNI 400'e çeviriyordu. Anahtar dosyası okunamadığında (ENOENT) ise genel
 * 500. İki hâlde de: oyuncu ödemiş, sunucuda TEK SATIR yok, oyuncuya
 * "doğrulama hatası" denmiş, sonraki teslim yalnız StoreKit'in kuyruğuna
 * kalmış. Dersler: geçici hata kalıcı arıza sayılmaz; aralıkla sınırlı
 * yeniden deneme; yine olmazsa AYRI hata yolu + bildirim; ödenmiş teslim
 * kaydı kaybolmaz.
 *
 * ═══ SÖZLEŞME ═════════════════════════════════════════════════════════════
 *  1. `transient:true` doğrulama ⇒ `PurchaseIncident` `stage='validation_transient'`
 *     (aynı işlem için TEK açık satır; her geliş `denemeler`i artırır).
 *  2. İstemciye 400 değil **503** + `code` (…_VALIDATION_UNAVAILABLE): iOS 409
 *     dışını finish etmez, işlem StoreKit kuyruğunda yaşar (doğru).
 *  3. İlk kayıtta oyuncuya bildirim (`purchase_delivery_pending`, SYSTEM).
 *  4. Teslim gerçekleştiğinde (aynı işlem başarıyla yazıldığında ya da zaten
 *     yazılmış bulunduğunda) açık satır `resolvedAt` ile KAPANIR.
 *  5. `bekleyen-teslim.job` açık satırları yaşına göre yeniden dener
 *     (Apple'a yeniden sorar ve teslim eder); `BEKLEYEN_TESLIM_EN_COK_DENEME`
 *     aşılınca `bitti:'tukendi'` + hata günlüğü — satır AÇIK kalır (borç).
 *
 * ⚠ Defter yazımı asıl akışı DÜŞÜRMEZ: kendi hatası yutulur ve loglanır
 *   (purchase.service `grant_failed` emsali).
 */
import { AsyncLocalStorage } from 'async_hooks';
import { NotificationTopic, PaymentProvider, Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { sendNotification } from '../notification/notification.service';

export const BEKLEYEN_TESLIM_STAGE = 'validation_transient';
export const BEKLEYEN_TESLIM_SABLONU = 'purchase_delivery_pending';
/** İş tarafı en çok bu kadar yeniden sorar; sonrası operatöre kalır (satır açık). */
export const BEKLEYEN_TESLIM_EN_COK_DENEME = 8;
/** 503 gövdesinde istemciye söylenen bekleme (sn). */
export const BEKLEYEN_TESLIM_RETRY_AFTER_SN = 60;

export type BekleyenTeslimKomutu =
  | { kind: 'PURCHASE'; body: Record<string, unknown> }
  | {
      kind: 'SUBSCRIPTION';
      body: { storeProductId: string; receipt: string; provider: PaymentProvider };
    };

export type BekleyenTeslimYuku = {
  komut: BekleyenTeslimKomutu;
  /** Sunucuya kaç kez geldi — istemci + iş birlikte. */
  denemeler: number;
  ilkAt: string;
  sonAt: string;
  sonHata: string | null;
  sonKaynak: 'istemci' | 'is';
  /** İş artık denemez: deneme tükendi ya da Apple KALICI hüküm verdi. Satır AÇIK kalır. */
  bitti?: 'tukendi' | 'kalici_hata';
};

/** Yeniden deneme İŞİ çağırırken bunu kurar; defter kaynağı doğru yazar. */
export const isKaynagi = new AsyncLocalStorage<'is'>();

export function yukuOku(payloadJson: Prisma.JsonValue | null): BekleyenTeslimYuku | null {
  if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) return null;
  const y = payloadJson as unknown as BekleyenTeslimYuku;
  if (!y.komut || typeof y.denemeler !== 'number') return null;
  return y;
}

export async function bekleyenTeslimiDefterle(o: {
  userId: string;
  provider: PaymentProvider;
  transactionId: string;
  productRef: string | undefined;
  komut: BekleyenTeslimKomutu;
  hata: string | null;
}): Promise<{ yeni: boolean; denemeler: number }> {
  const simdi = new Date().toISOString();
  const kaynak: 'istemci' | 'is' = isKaynagi.getStore() ?? 'istemci';
  try {
    const acik = await prisma.purchaseIncident.findFirst({
      where: {
        provider: o.provider,
        transactionId: o.transactionId,
        stage: BEKLEYEN_TESLIM_STAGE,
        resolvedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, payloadJson: true },
    });
    if (acik) {
      const eski = yukuOku(acik.payloadJson);
      const yeni: BekleyenTeslimYuku = {
        komut: o.komut,
        denemeler: (eski?.denemeler ?? 0) + 1,
        ilkAt: eski?.ilkAt ?? simdi,
        sonAt: simdi,
        sonHata: o.hata,
        sonKaynak: kaynak,
        ...(eski?.bitti ? { bitti: eski.bitti } : {}),
      };
      await prisma.purchaseIncident.update({
        where: { id: acik.id },
        data: {
          errorCode: o.hata?.slice(0, 64) ?? null,
          payloadJson: yeni as unknown as Prisma.InputJsonValue,
        },
      });
      return { yeni: false, denemeler: yeni.denemeler };
    }
    const yuk: BekleyenTeslimYuku = {
      komut: o.komut,
      denemeler: 1,
      ilkAt: simdi,
      sonAt: simdi,
      sonHata: o.hata,
      sonKaynak: kaynak,
    };
    await prisma.purchaseIncident.create({
      data: {
        userId: o.userId,
        provider: o.provider,
        transactionId: o.transactionId,
        productRef: o.productRef ?? null,
        stage: BEKLEYEN_TESLIM_STAGE,
        errorCode: o.hata?.slice(0, 64) ?? null,
        errorMessage:
          'Mağaza doğrulaması GEÇİCİ olarak yapılamadı (sağlayıcı/anahtar/ağ). ' +
          'İşlem geçersiz sayılmadı; teslim bekliyor. bekleyen-teslim.job yeniden sorar; ' +
          'istemci de StoreKit kuyruğundan yeniden gönderir. Kapanış: teslim yazılınca resolvedAt.',
        payloadJson: yuk as unknown as Prisma.InputJsonValue,
      },
    });
    // 🔴 BİLDİRİM — ayrı hata yolu sessiz değildir (KARAR 19b). Yalnız İLK
    // kayıtta: her yeniden deneme oyuncuya aynı cümleyi göndermez.
    // Şablon yoksa ya da tercih kapalıysa servis kendisi susar (non-fatal).
    void sendNotification({
      userId: o.userId,
      topic: NotificationTopic.SYSTEM,
      templateKey: BEKLEYEN_TESLIM_SABLONU,
    }).catch(err =>
      logger.warn('purchase.pending.notification_failed', {
        transactionId: o.transactionId,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return { yeni: true, denemeler: 1 };
  } catch (defterHatasi) {
    logger.error('purchase.pending.ledger_write_failed', {
      transactionId: o.transactionId,
      userId: o.userId,
      why: 'Bekleyen teslim kaydı yazılamadı — 503 yine de dönüyor, istemci kuyruğu tutar.',
      error: defterHatasi instanceof Error ? defterHatasi.message : String(defterHatasi),
    });
    return { yeni: false, denemeler: 0 };
  }
}

/** Teslim gerçekleşti (ya da zaten gerçekleşmişti): açık bekleyen satır kapanır. */
export async function bekleyenTeslimiKapat(
  provider: PaymentProvider,
  transactionId: string,
  not: string,
): Promise<number> {
  try {
    const r = await prisma.purchaseIncident.updateMany({
      where: { provider, transactionId, stage: BEKLEYEN_TESLIM_STAGE, resolvedAt: null },
      data: { resolvedAt: new Date(), resolutionNote: not.slice(0, 500) },
    });
    if (r.count > 0) {
      logger.info('purchase.pending.resolved', { provider, transactionId, count: r.count, not });
    }
    return r.count;
  } catch (err) {
    logger.error('purchase.pending.resolve_failed', {
      provider,
      transactionId,
      error: err instanceof Error ? err.message : String(err),
    });
    return 0;
  }
}

/** Ayrı hata yolu: 400 DEĞİL 503 — "geçersiz" ile "sorulamadı" aynı cümle olamaz. */
export function geciciDogrulamaHatasi(
  code: 'PURCHASE_VALIDATION_UNAVAILABLE' | 'SUBSCRIPTION_PURCHASE_VALIDATION_UNAVAILABLE',
  provider: PaymentProvider,
  transactionId: string,
  denemeler: number,
): HttpError {
  return new HttpError(
    503,
    'Store validation is temporarily unavailable. Your purchase is recorded and delivery will be retried.',
    { provider, transactionId, attempts: denemeler, retryAfterSec: BEKLEYEN_TESLIM_RETRY_AFTER_SN },
    code,
  );
}
