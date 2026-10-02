/**
 * TRAIN · ÖDÜL YAZIMI (TS-5, 2026-10-02) — DERSLER kural 3 · KARAR 4 · KARAR 35 ·
 * TRAIN-MIMARI-NOTU §3.9 · `ODUL-TABLOSU-NOTU.md` §2 (T1–T6) · §4.3.
 *
 * Tek okuyucu `odul.okuyucu.ts` › `odulSatiri()`; bu dosya yalnız YAZAR.
 *   · Satır yoksa ya da gold · rozetId · sezon üçü de null ise HİÇBİR ŞEY
 *     yazılmaz, `undefined` döner → uç ödül alanını göndermez (KARAR 35 b).
 *     Bugün dört Train satırı da null: Train hiç gold/rozet yazmaz.
 *   · Sayı tabloda; koda gömülmez (K1, nöbet O5). Geriye dönük ödeme yok:
 *     sayı sonradan gelirse yalnız sonraki olaylar alır (idempotency anahtarı
 *     olayın anıdır, tarama/ödeme işi YOK).
 *   · gold → `applyMutationTx` (`SK_TRAIN_REWARD` · `GAMEPLAY`), anahtar olayın
 *     kapsamı: T1 tur · T2/T3 sefer `sk-train:<turId|seferId>:odul` (§3.9),
 *     T4 `…:<seferId>:kosul:odul`, T5 yol ve T6 ustalık ÖMÜRDE BİR.
 *   · rozet → `SK_COSMETIC` eşyası + `cosmeticVariant` = rozetId
 *     (`sk-ilerleme/seri.service.ts` › `tasVer` kalıbı); rozet kimliği başına
 *     ömürde bir (aynı rozet iki kez basılmaz, seri no yakılmaz).
 *   · sezon → SK sezon puanı DEPOSU YOK (TRAIN-MIMARI-NOTU §1.3): tablo bir
 *     sezon sayısı verirse yazım `SEZON_DEPOSU_YOK` ile DURUR — sayı sessizce
 *     düşürülmez, gold da yarım yazılmaz (önce depo doğmalı).
 *   · Bağlanmamış hesap ödül ALMAZ (h.34 bağlama şartı · `sk-ilerleme/hesap.ts`);
 *     tamamlanma ve Daily Streak yine yazılır (onlar `ilerleme.service`te).
 *
 * SATIN ALINAMAZ: bu dosya yalnız `GAMEPLAY` kaynağıyla, yalnız pozitif ödül
 * yazar; ödeme/IAP/abonelik/mağaza modülü içe aktarmaz (`sk-train-odul` nöbeti).
 */
import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { applyMutationTx } from '../memoryCore/economy.service';
import { bagliMi } from '../sk-ilerleme/hesap';
import { odulSatiri, odulTablosu, type OdulTablosu } from './odul.okuyucu';
import type { OdulDto } from './train.schema';

/** T1 tur · T2/T3 sefer (§3.9: `sk-train:<turId|seferId>:odul`). */
export const ODUL_ANAHTARI = (id: string) => `sk-train:${id}:odul`;
/** T4 ders koşulu — sefer başına. */
export const KOSUL_ANAHTARI = (seferId: string) => `sk-train:${seferId}:kosul:odul`;
/** T5 yol kapandı — oyuncu × yol, ömürde bir. */
export const YOL_ANAHTARI = (uid: string, yolId: string) => `sk-train:${uid}:yol:${yolId}:odul`;
/** T6 ustalık bitti — oyuncu başına ömürde bir. */
export const USTALIK_ANAHTARI = (uid: string) => `sk-train:${uid}:ustalik:odul`;
/** Rozet — oyuncu × rozet kimliği, ömürde bir. */
export const ROZET_ANAHTARI = (uid: string, rozetId: string) => `sk-train:${uid}:rozet:${rozetId}`;

export type TrainOdulHataKodu = 'SEZON_DEPOSU_YOK' | 'SK_ITEM_NOT_SEEDED';

export class TrainOdulHatasi extends Error {
  constructor(readonly kod: TrainOdulHataKodu, mesaj: string) {
    super(mesaj);
    this.name = 'TrainOdulHatasi';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface OdulYazimi {
  /** `TRAIN_ODUL_OLAYLARI` kimliği. */
  olay: string;
  /** Olayın idempotency anahtarı (yukarıdaki üreticilerden). */
  anahtar: string;
  /** Denetim izi: tur/sefer kimliği. */
  refId: string;
}

/**
 * Olayın ödülünü yaz. Döner: yazılan (ya da daha önce aynı anahtarla yazılmış)
 * ödül; tablo sayı vermiyorsa ya da hesap bağlı değilse `undefined` (alan yok).
 */
export async function odulYaz(uid: string, y: OdulYazimi, tablo: OdulTablosu = odulTablosu()): Promise<OdulDto | undefined> {
  const odul = odulSatiri(tablo, y.olay);
  if (!odul) return undefined;
  if (odul.sezon !== null) {
    throw new TrainOdulHatasi('SEZON_DEPOSU_YOK', `train ödülü: ${y.olay} sezon sayısı taşıyor ama SK sezon puanı deposu yok`);
  }
  if (!(await bagliMi(uid))) {
    logger.info('sk.train.odul.hesap_bagli_degil', { userId: uid, olay: y.olay });
    return undefined;
  }
  await prisma.$transaction(async (tx) => {
    if (odul.gold !== null && odul.gold > 0) {
      await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_TRAIN_REWARD',
        source: 'GAMEPLAY',
        deltaGold: odul.gold,
        idempotencyKey: y.anahtar,
        refId: y.refId,
        description: `Train reward ${y.olay}`,
      });
    }
    if (odul.rozetId !== null) await rozetVer(tx, uid, odul.rozetId, y);
  });
  logger.info('sk.train.odul.yazildi', { userId: uid, olay: y.olay, gold: odul.gold, rozetId: odul.rozetId });
  return odul;
}

/** Rozet: kozmetik örneği (seri no'lu satır, varyant = rozet kimliği). Aynı rozet ikinci kez basılmaz. */
async function rozetVer(tx: TxOnly, uid: string, rozetId: string, y: OdulYazimi): Promise<void> {
  const anahtar = ROZET_ANAHTARI(uid, rozetId);
  if (await tx.economyMutation.findUnique({ where: { idempotencyKey: anahtar }, select: { id: true } })) return;
  const esya = await tx.item.findUnique({ where: { itemCode: 'SK_COSMETIC' }, select: { id: true } });
  if (!esya) throw new TrainOdulHatasi('SK_ITEM_NOT_SEEDED', 'Item SK_COSMETIC is not seeded');
  const { serialCounter: seri } = await tx.skWallet.upsert({
    where: { userId: uid },
    create: { userId: uid, serialCounter: 1 },
    update: { serialCounter: { increment: 1 } },
    select: { serialCounter: true },
  });
  await applyMutationTx(tx, {
    userId: uid,
    kind: 'SK_TRAIN_REWARD',
    source: 'GAMEPLAY',
    items: [{ itemCode: 'SK_COSMETIC', quantity: 1, level: seri }],
    acquisition: 'EARNED_EVENT',
    acquisitionLabel: `Train · ${rozetId}`,
    idempotencyKey: anahtar,
    refId: y.refId,
    description: `Train badge ${rozetId} (${y.olay})`,
  });
  await tx.userItem.update({
    where: { user_item_unique_user_item: { userId: uid, itemId: esya.id, level: seri } },
    data: { cosmeticVariant: rozetId },
  });
}

/** Rozet bu oyuncuya basıldı mı (yol rozetinin `kazanildi` alanı; uydurma yok, yazım kaydından). */
export async function rozetKazanildiMi(uid: string, rozetId: string): Promise<boolean> {
  return (await prisma.economyMutation.count({ where: { idempotencyKey: ROZET_ANAHTARI(uid, rozetId) } })) > 0;
}
