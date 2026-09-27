/**
 * BEKLEYEN TESLİM İŞİ — Apple'a yeniden sorar ve ödenmiş ürünü teslim eder.
 * (DERSLER KARAR 19b, 2026-09-27; defter: `features/purchase/bekleyen-teslim.ts`)
 *
 * Geçici doğrulama hatasında düşen satın alma `PurchaseIncident`
 * (`validation_transient`, açık) olarak durur. Bu iş açık satırları yaşına
 * göre yeniden dener: kaydedilen komutu, oyuncunun kimliğiyle
 * (`setSecureContext`) AYNI teslim yolundan geçirir — yeni bir yol yok, aynı
 * `purchase()` / `purchaseSubscription()`. Sonuçlar:
 *   · teslim  → servis içinden `bekleyenTeslimiKapat` (resolvedAt)
 *   · 503     → yine geçici; defter `denemeler`i artırdı; bir sonraki tur
 *   · 409     → zaten işlenmiş/başka hesap: teslim var; satır kapanır (not)
 *   · 4xx     → Apple KALICI hüküm verdi ya da katalog reddetti: `bitti:'kalici_hata'`
 *               — iş bir daha denemez, satır AÇIK kalır (operatör: iade/telafi)
 *   · tükenme → `BEKLEYEN_TESLIM_EN_COK_DENEME` ⇒ `bitti:'tukendi'`, hata günlüğü
 *
 * Bekleme: 5 dk · 2^(deneme-1), tavan 6 saat. Tur başına en çok 50 satır.
 */
import { Prisma } from '@prisma/client';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { HttpError } from '../core/types/error';
import { setSecureContext } from '../core/config/context';
import {
  BEKLEYEN_TESLIM_EN_COK_DENEME,
  BEKLEYEN_TESLIM_STAGE,
  bekleyenTeslimiKapat,
  isKaynagi,
  yukuOku,
  type BekleyenTeslimYuku,
} from '../features/purchase/bekleyen-teslim';
import { purchase } from '../features/purchase/purchase.service';
import { purchaseSubscription } from '../features/subscription/subscription-purchase.service';

export const BEKLEYEN_TESLIM_TUR_TAVANI = 50;
const DAKIKA = 60_000;
const TABAN_BEKLEME_MS = 5 * DAKIKA;
const TAVAN_BEKLEME_MS = 6 * 60 * DAKIKA;

export function beklemeMs(denemeler: number): number {
  const kat = Math.pow(2, Math.max(0, denemeler - 1));
  return Math.min(TABAN_BEKLEME_MS * kat, TAVAN_BEKLEME_MS);
}

export type BekleyenTeslimOzeti = {
  bakilan: number;
  vadesiGelmeyen: number;
  teslim: number;
  yineGecici: number;
  zatenTeslim: number;
  kalici: number;
  tukenen: number;
};

async function yukuGuncelle(id: string, yuk: BekleyenTeslimYuku, degisim: Partial<BekleyenTeslimYuku>) {
  await prisma.purchaseIncident.update({
    where: { id },
    data: { payloadJson: { ...yuk, ...degisim } as unknown as Prisma.InputJsonValue },
  });
}

export async function processBekleyenTeslimler(simdi: Date = new Date()): Promise<BekleyenTeslimOzeti> {
  const ozet: BekleyenTeslimOzeti = {
    bakilan: 0, vadesiGelmeyen: 0, teslim: 0, yineGecici: 0, zatenTeslim: 0, kalici: 0, tukenen: 0,
  };
  const acik = await prisma.purchaseIncident.findMany({
    where: { stage: BEKLEYEN_TESLIM_STAGE, resolvedAt: null },
    orderBy: { createdAt: 'asc' },
    take: BEKLEYEN_TESLIM_TUR_TAVANI,
    select: { id: true, userId: true, provider: true, transactionId: true, payloadJson: true },
  });

  for (const satir of acik) {
    const yuk = yukuOku(satir.payloadJson);
    if (!yuk || yuk.bitti || !satir.userId) continue;
    ozet.bakilan += 1;

    if (yuk.denemeler >= BEKLEYEN_TESLIM_EN_COK_DENEME) {
      await yukuGuncelle(satir.id, yuk, { bitti: 'tukendi' });
      ozet.tukenen += 1;
      logger.error('purchase.pending.exhausted', {
        incidentId: satir.id,
        transactionId: satir.transactionId,
        userId: satir.userId,
        attempts: yuk.denemeler,
        why: 'Yeniden sorma tükendi; satır AÇIK — operatör iade/telafi kararı verir.',
      });
      continue;
    }
    const vade = new Date(yuk.sonAt).getTime() + beklemeMs(yuk.denemeler);
    if (vade > simdi.getTime()) {
      ozet.vadesiGelmeyen += 1;
      continue;
    }

    const ctx = { userId: satir.userId, roles: ['USER'], permissions: [] as string[] };
    try {
      await isKaynagi.run('is', () =>
        setSecureContext(ctx, async () => {
          if (yuk.komut.kind === 'SUBSCRIPTION') {
            await purchaseSubscription(yuk.komut.body);
          } else {
            await purchase(yuk.komut.body);
          }
        }),
      );
      ozet.teslim += 1;
      logger.info('purchase.pending.delivered_by_job', {
        incidentId: satir.id,
        transactionId: satir.transactionId,
        attempts: yuk.denemeler + 1,
      });
    } catch (err) {
      const http = err instanceof HttpError ? err : null;
      if (http?.statusCode === 503) {
        ozet.yineGecici += 1; // defter içeride denemeleri artırdı
        continue;
      }
      if (http?.statusCode === 409) {
        // Zaten işlenmiş ya da başka hesapta: teslim VAR, bekleyen değil.
        await bekleyenTeslimiKapat(satir.provider, satir.transactionId, `job:409:${http.code ?? ''}`);
        ozet.zatenTeslim += 1;
        continue;
      }
      const mesaj = err instanceof Error ? err.message : String(err);
      if (http && http.statusCode >= 400 && http.statusCode < 500) {
        // KALICI hüküm (400 geçersiz makbuz, 404 katalog, 410 teslim edilemez, 403 sahip
        // değil): iş bir daha denemez; satır açık kalır — para alınmış olabilir.
        await yukuGuncelle(satir.id, yuk, {
          bitti: 'kalici_hata',
          sonHata: `${http.statusCode} ${http.code ?? ''} ${mesaj}`.trim(),
          sonAt: simdi.toISOString(),
          sonKaynak: 'is',
        });
        ozet.kalici += 1;
        logger.error('purchase.pending.permanent_error', {
          incidentId: satir.id,
          transactionId: satir.transactionId,
          status: http.statusCode,
          code: http.code,
          message: mesaj,
        });
        continue;
      }
      // Beklenmeyen (kod/DB): geçici sayılır, bir sonraki tur; ama görünür.
      await yukuGuncelle(satir.id, yuk, {
        denemeler: yuk.denemeler + 1,
        sonHata: mesaj,
        sonAt: simdi.toISOString(),
        sonKaynak: 'is',
      });
      ozet.yineGecici += 1;
      logger.error('purchase.pending.retry_error', {
        incidentId: satir.id,
        transactionId: satir.transactionId,
        message: mesaj,
      });
    }
  }
  if (ozet.bakilan > 0) logger.info('purchase.pending.sweep', ozet);
  return ozet;
}
