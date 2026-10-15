/**
 * Store Offers servisi — FAZ-1 Genesis Founder (route'tan çıkarıldı ki
 * testler Express/Firebase'siz uçtan uca koşsun).
 *
 * Kurallar (master plan guardrail'leri):
 *  - OFFERS_ENABLED kapalıysa HERKESE available:false (dark-launch).
 *  - Pencere GERÇEK: user.createdAt + founderWindowHours (server saati).
 *  - Non-consumable kontrolü PACK-SPESİFİK: yalnız founder pack'inin kendi
 *    satın alması engeller (packId eşleşmesi; packId NULL legacy satırlar
 *    emniyet için sayılır) — starter_099 gibi başka pack alımları founder
 *    hakkını YAKMAZ.
 *  - GUARDRAIL #6: spendVelocityFlag yüksek kullanıcıda teklif BASTIRILIR
 *    (asla güçlendirilmez) — savunmasız kullanıcı koruması.
 */

import prisma from '../../core/config/db';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { packYuzeyiCizilebilir } from '../purchase/storefront-guard';
import { esyaAdlari, paketKodlari, paketSatirlarinaAd } from '../items/esya-adi';

const FOUNDER_PACK_KEY = 'genesis_founder';

export interface FounderOfferResult {
  available: boolean;
  serverNow: string;
  windowEndsAt?: string | null;
  pack?: {
    key: string;
    appleProductId: string;
    name: string;
    description: string | null;
    gold: number;
    items: unknown;
    priceUsd: number;
  };
}

export async function getFounderOffer(
  userId: string,
  now: Date = new Date(),
): Promise<FounderOfferResult> {
  const serverNow = now.toISOString();
  const unavailable: FounderOfferResult = { available: false, serverNow };

  const flags = await evaluateFlagsForUser(userId);
  if (!flags.OFFERS_ENABLED?.enabled) return unavailable;

  const pack = await prisma.packDefinition.findUnique({
    where: { key: FOUNDER_PACK_KEY },
  });
  if (!pack || !pack.active) return unavailable;

  /**
   * 🔴 D1 (PARA YOLU KALKANI) KAPISI EKSİKTİ (2026-08-28).
   *
   * Bu fonksiyonun başlığı beş guardrail sayıyor — ve teslim edilebilirlik
   * O LİSTEDE YOKTU. Kardeş rota `/rail` (offer-engine) iki kapıyı da
   * okuyordu; `/founder` hiçbirini. **Aynı dosyanın iki kapısı, tek kural,
   * biri muaf** ([[feedback_muhur_kapsami_tiptir]]).
   *
   * `pack.active` bunu KAPATMAZ: bir paket AKTİF olup ürünü satılamaz
   * olabilir (ör. ürün pasif, fiyatı 0, ya da abonelik tipine bağlı).
   * O hâlde Genesis penceresi açılır, düğme çizilir, ödeme kapısı reddeder.
   */
  if (!packYuzeyiCizilebilir(pack)) return unavailable;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true },
  });
  if (!user) return unavailable;

  // Pencere: createdAt + N saat (server-side; client saati güvenilmez).
  let windowEndsAt: Date | null = null;
  if (pack.founderWindowHours != null) {
    windowEndsAt = new Date(user.createdAt.getTime() + pack.founderWindowHours * 60 * 60 * 1000);
    if (now >= windowEndsAt) return unavailable;
  }

  // Non-consumable: yalnız BU pack'in alımı engeller (+ packId NULL legacy emniyeti).
  const purchased = await prisma.purchase.findFirst({
    where: {
      userId,
      status: 'COMPLETED',
      type: 'PACK',
      OR: [{ packId: pack.id }, { packId: null }],
    },
    select: { id: true },
  });
  if (purchased) return unavailable;

  // GUARDRAIL #6 — yüksek harcama hızındaki kullanıcıya teklif BASTIRILIR.
  const segment = await prisma.userSegment.findUnique({
    where: { userId },
    select: { spendVelocityFlag: true },
  });
  if (segment?.spendVelocityFlag) return unavailable;

  return {
    available: true,
    serverNow,
    windowEndsAt: windowEndsAt?.toISOString() ?? null,
    pack: {
      key: pack.key,
      appleProductId: pack.appleProductId,
      name: pack.name,
      description: pack.description,
      gold: pack.gold,
      // KARAR 105 (c) · Blok 290: satıra add-only `name` (katalog adı; yoksa null).
      items: paketSatirlarinaAd(pack.itemsJson ?? [], await esyaAdlari(paketKodlari(pack.itemsJson))),
      priceUsd: pack.priceUsd,
    },
  };
}
