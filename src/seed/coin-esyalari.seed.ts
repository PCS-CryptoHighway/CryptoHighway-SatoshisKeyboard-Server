/**
 * COIN EŞYALARI TOHUMU (M1-E D6 · KARAR 25 · G3, 2026-09-29)
 *
 * İlan edilen beş coin (`market/coin-kapsami.ts` ILAN_EDILEN_COINLER — tek
 * kaynak, burada ikinci liste YOK) birer `Item` satırı olarak doğar:
 * `coinSymbol` dolu (coin eşyasının TEK kimliği), `itemCode` `COIN_<SEMBOL>`.
 * Her biri için sanal $ (P1X) quote'lu bir `TechNetwork` açılır,
 * `minQuantityE8 = 1` (en küçük emir 0,00000001 coin). Coin ağı ITEM quote
 * alamaz — veritabanı trigger'ı zaten reddeder.
 *
 * İdempotent: eşya `itemCode` ile upsert (update yalnız `coinSymbol`), ağ
 * sabit id + bileşik anahtarla "varsa dokunma". Yalnız dev/test DB'de koşar;
 * CANLI DB'ye tohumlamak Reader'ındır (not §4.2 G3).
 *
 * ⚠ Görsel: `imageUrl` BOŞ dizedir — uydurma CDN adresi yazılmaz ("her şey
 * gerçek"); istemci coin görselini `itemCode`/`coinSymbol`dan kendi çizer
 * (iOS ItemIcon yerel eşleme). Arz alanları (`totalSupply/circulatingSupply`)
 * 0 kalır ve arz işi coin eşyasını ATLAR (G5): oyun içi sanal coinin "arzı"
 * gerçek dünya sayısı değildir.
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import { ILAN_EDILEN_COINLER, type IlanEdilenCoin } from '../features/market/coin-kapsami';

export const COIN_ITEM_CODE = (sembol: IlanEdilenCoin) => `COIN_${sembol}`;
export const COIN_PAIR_ID = (sembol: IlanEdilenCoin) => `tradepair-coin-${sembol.toLowerCase()}-p1x`;

/** Oyuncuya görünen ad — sembolün açılımı, pazarlama metni değil. */
const COIN_ADI: Record<IlanEdilenCoin, string> = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  JUP: 'Jupiter',
  PAXG: 'PAX Gold',
};

type Istemci = PrismaClient | Prisma.TransactionClient;

export async function seedCoinEsyalari(prisma: Istemci): Promise<{ esya: number; ag: number }> {
  let esya = 0;
  let ag = 0;
  for (const sembol of ILAN_EDILEN_COINLER) {
    const item = await prisma.item.upsert({
      where: { itemCode: COIN_ITEM_CODE(sembol) },
      update: { coinSymbol: sembol },
      create: {
        itemCode: COIN_ITEM_CODE(sembol),
        coinSymbol: sembol,
        name: COIN_ADI[sembol],
        description: `${COIN_ADI[sembol]} (${sembol}) — virtual holding, traded for virtual $ only.`,
        imageUrl: '',
        consumable: false,
        status: 'ACTIVE',
      },
    });
    esya++;

    const varOlan =
      (await prisma.techNetwork.findUnique({ where: { id: COIN_PAIR_ID(sembol) } })) ??
      (await prisma.techNetwork.findFirst({
        where: { baseItemId: item.id, quoteAsset: 'P1X', quoteItemId: null },
      }));
    if (varOlan) continue;

    await prisma.techNetwork.create({
      data: {
        id: COIN_PAIR_ID(sembol),
        baseItemId: item.id,
        quoteAsset: 'P1X',
        quoteItemId: null,
        status: 'ACTIVE',
        minQuantity: 1, // coin ağında okunmaz; varsayılan olduğu gibi kalır
        minQuantityE8: 1n,
        pricePrecision: 2,
      },
    });
    ag++;
  }
  return { esya, ag };
}
