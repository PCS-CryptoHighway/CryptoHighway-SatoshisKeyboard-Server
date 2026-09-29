/**
 * CARAVAN · OFFICIAL — liste ve alım (h.50; katalog `caravan-official.katalog.ts`).
 *
 * Alım TEK transaction: sahiplenme (idempotency, İLK yazı) → Gold düşümü →
 * eşya teslimi. Biri düşerse hiçbiri olmaz. Eşleşme motoruna, emir defterine
 * ve `MarketDeployment`a HİÇ dokunulmaz: sistem ilanı yoktur, sistem satar.
 *
 * Köken: `origin 'EARNED'` (Gold rayı — oyuncu pazarında satılabilir, KARAR
 * "alınan eşya oyuncular arası satılabilir") · kazanım izi `PURCHASED_GOLD`
 * (rozet basmaz: satın alınan parça kazanılmışla aynı görünmez) · köken
 * etiketi `CARAVAN · OFFICIAL`. Emsal: `matching.engine.ts` alıcı kredisi.
 */
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { applyMutationTx } from '../../memoryCore/economy.service';
import { addUserItemByCode, consumeUserItemByCode } from '../../user/item/user.item.service';
import {
  RESMI_AZAMI_ADET,
  RESMI_ROZET,
  resmiKatalog,
  resmiSatir,
  type ResmiHat,
} from './caravan-official.katalog';

export type ResmiVitrinSatiri = {
  itemCode: string;
  name: string;
  imageUrl: string;
  description: string | null;
  priceGold: number;
  line: ResmiHat;
  badge: typeof RESMI_ROZET;
};

export type ResmiVitrin = {
  badge: typeof RESMI_ROZET;
  currency: 'GOLD';
  maxQuantity: number;
  items: ResmiVitrinSatiri[];
  /** Katalogda olup veritabanında ACTIVE bir eşyaya çözülmeyen kodlar — gizlenmez, söylenir. */
  unavailable: string[];
  catalogSize: number;
};

export async function resmiVitrin(): Promise<ResmiVitrin> {
  const katalog = resmiKatalog();
  const kayitlar = await prisma.item.findMany({
    where: { itemCode: { in: katalog.map(s => s.itemCode) }, status: 'ACTIVE' },
    select: { itemCode: true, name: true, imageUrl: true, description: true },
  });
  const kod = new Map(kayitlar.map(k => [k.itemCode, k]));
  const items: ResmiVitrinSatiri[] = [];
  const unavailable: string[] = [];
  for (const s of katalog) {
    const k = kod.get(s.itemCode);
    if (!k) {
      unavailable.push(s.itemCode);
      continue;
    }
    items.push({
      itemCode: s.itemCode,
      name: k.name,
      imageUrl: k.imageUrl,
      description: k.description,
      priceGold: s.priceGold,
      line: s.line,
      badge: RESMI_ROZET,
    });
  }
  return {
    badge: RESMI_ROZET,
    currency: 'GOLD',
    maxQuantity: RESMI_AZAMI_ADET,
    items,
    unavailable,
    catalogSize: katalog.length,
  };
}

export type ResmiAlimSonucu = {
  itemCode: string;
  quantity: number;
  spentGold: number;
  badge: typeof RESMI_ROZET;
  replayed: boolean;
};

const izMetni = (itemCode: string, adet: number, gold: number) =>
  `${RESMI_ROZET} · ${itemCode} × ${adet} · ${gold} Gold`;

export async function resmiAlim(
  userId: string,
  girdi: { itemCode: string; quantity: number; clientKey: string },
): Promise<ResmiAlimSonucu> {
  const satir = resmiSatir(girdi.itemCode);
  if (!satir) {
    throw new HttpError(404, 'Not sold by CARAVAN · OFFICIAL', { itemCode: girdi.itemCode }, 'NOT_IN_OFFICIAL_CATALOG');
  }
  const adet = girdi.quantity;
  if (!Number.isInteger(adet) || adet < 1 || adet > RESMI_AZAMI_ADET) {
    throw new HttpError(400, `quantity must be an integer from 1 to ${RESMI_AZAMI_ADET}`, undefined, 'INVALID_QUANTITY');
  }
  const gold = satir.priceGold * adet;
  const aciklama = izMetni(satir.itemCode, adet, gold);
  const anahtar = `caravan-official:${userId}:${girdi.clientKey}`;
  const istekIzi = `${satir.itemCode}x${adet}`;

  return prisma.$transaction(async tx => {
    // Kullanıcı başına seri kilit (emsal: cosmetic-purchase).
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`caravan-official:${userId}`}))::text`;

    const esya = await tx.item.findUnique({
      where: { itemCode: satir.itemCode },
      select: { status: true },
    });
    if (!esya || esya.status !== 'ACTIVE') {
      throw new HttpError(409, 'Item is not available', { itemCode: satir.itemCode }, 'ITEM_NOT_AVAILABLE');
    }

    // Sahiplenme transaction'ın İLK yazısı: aynı anahtarla ikinci istek
    // Gold ödemez (replay). Para bu fasaddan geçmez (deltaGold 0); bu satır
    // bedelin İZİ + tekrar korumasıdır (emsal: SHOWCASE_SLOT_PURCHASE).
    const iz = await applyMutationTx(tx, {
      userId,
      kind: 'CARAVAN_OFFICIAL_PURCHASE',
      source: 'SYSTEM',
      deltaGold: 0,
      idempotencyKey: anahtar,
      description: aciklama,
      // Tekrar denetimi bu alana bakar: aynı anahtar başka bir alım için
      // kullanılırsa 409 (ikinci alım sessizce "zaten yapıldı" sayılmaz).
      refId: istekIzi,
    });
    if (iz.replayed) {
      const onceki = await tx.economyMutation.findUnique({
        where: { idempotencyKey: anahtar },
        select: { refId: true },
      });
      if (onceki?.refId !== istekIzi) {
        throw new HttpError(409, 'clientKey was already used for a different purchase', undefined, 'CLIENT_KEY_REUSED');
      }
      return { itemCode: satir.itemCode, quantity: adet, spentGold: gold, badge: RESMI_ROZET, replayed: true };
    }

    // Gold ÖNCE düşer: yetersizse 400 INSUFFICIENT_GOLD, transaction geri sarılır.
    await consumeUserItemByCode(tx, userId, 'GOLD', gold);
    await addUserItemByCode(tx, userId, satir.itemCode, adet, 0, 'EARNED', 'PURCHASED_GOLD', RESMI_ROZET);

    logger.info('caravan.official.purchase', { userId, itemCode: satir.itemCode, adet, gold });
    return { itemCode: satir.itemCode, quantity: adet, spentGold: gold, badge: RESMI_ROZET, replayed: false };
  });
}
