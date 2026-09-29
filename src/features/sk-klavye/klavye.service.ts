/**
 * SK klavye ve Master örnekleri — tek envanterde (M2 · S2-a, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §3.2 (h.30 tek defter · D2 tek envanter): klavye bir
 * `UserItem` satırıdır (kod `SK_KEYBOARD` / `SK_MASTER`), SK ayrıntısı 1:1
 * `SkKeyboard`da. Inventory ekranı `UserItem` listesinden okur; kademe,
 * seviye, seri, batarya ve kuşanma buradan.
 *
 * ═══ ÖRNEK BAŞINA SATIR ══════════════════════════════════════════════════
 * `UserItem` kullanıcı+eşya+`level` başına TEKİLDİR (yığın kalıbı). SK
 * eşyalarında `level` kademe DEĞİL, hesap içi SERİ NO'dur: iki Standard +0
 * klavye iki ayrı satır olur, şema değişmez. Seri `SkWallet.serialCounter`dan
 * artarak alınır (`#0001`); sayaç satırı yoksa açılır (bağlanma yazmaz).
 *
 * ═══ ÇAĞIRANLAR ══════════════════════════════════════════════════════════
 * S2-a başlangıç kiti (`sk-cuzdan`) · S2-d trial klavyeleri · S2-b forge
 * okur/yazar (`klavyeDTO`, tier eşlemesi). Yeni örnek yalnız `klavyeYarat`
 * ile doğar — ikinci bir yaratma yolu, bir gün seriyi ya da 1:1 bağı
 * atlardı.
 */
import { SkForgeKind, SkKeyboardStatus, SkTier } from '@prisma/client';

import type { TxOnly } from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import type { ItemAcquisition } from '../user/item/kazanim';
import type { ItemOrigin } from '../user/item/user.item.service';
import { displayName, leverageOf, tierName, type Tier } from './keyboard.rules';

/** `keyboard.rules` `Tier` ↔ Prisma `SkTier` — birebir, 7 = 7. */
export const TIER_ENUM: Record<Tier, SkTier> = {
  standard: 'STANDARD',
  paragon: 'PARAGON',
  ancient: 'ANCIENT',
  legendary: 'LEGENDARY',
  'ancient-legendary': 'ANCIENT_LEGENDARY',
  primal: 'PRIMAL',
  pal: 'PAL',
};
export const ENUM_TIER = Object.fromEntries(
  Object.entries(TIER_ENUM).map(([k, v]) => [v, k]),
) as Record<SkTier, Tier>;

export const ESYA_KODU: Record<SkForgeKind, string> = { KEYBOARD: 'SK_KEYBOARD', MASTER: 'SK_MASTER' };

export interface SkKeyboardDTO {
  id: string;
  userItemId: string;
  kind: SkForgeKind;
  tier: Tier;
  plus: number;
  /** Kuşanılınca kaldıraç (Master için de bandın değeri; Master kuşanılmaz). */
  leverage: number;
  /** Ekranda kısaltmasız ad (T18: mekaniğin adı Quantum Reforge). */
  name: string;
  serial: number;
  season: number;
  batteryPlay: number;
  batteryRanked: number;
  equipped: boolean;
  trialEndsAt: string | null;
  status: SkKeyboardStatus;
  /** Satoshi's Keyboard (yanmış PAL) — bekçide ya da kaybedilmiş; PAL diye listelenmez. */
  legend: boolean;
  /**
   * DERSLER KARAR 28 (b): kaybedilmiş Satoshi's Keyboard (`legend && EMBER`).
   * `status` EMBER'ın iki anlamı var; biten deneme `!legend && EMBER`dır.
   * Ekran bunu deneme diye DEĞİL, "lost to Keeper No. N" diye gösterir.
   */
  lost: boolean;
  /** Kaybedildiyse onu alan bekçinin no'su (`SkKeeper`); değilse null. */
  lostToKeeperNo: number | null;
}

type KlavyeSatiri = {
  id: string;
  userItemId: string;
  kind: SkForgeKind;
  tier: SkTier;
  plus: number;
  serial: number;
  season: number;
  batteryPlay: number;
  batteryRanked: number;
  equipped: boolean;
  trialEndsAt: Date | null;
  status: SkKeyboardStatus;
  legend?: boolean;
};

/**
 * `lostToKeeperNo` yalnız listeleyen uçta bilinir (`kayipBekciNolari`); öteki
 * çağıranlar kaybedilmiş klavye döndürmez (forge `LEGEND_LOST`, deneme,
 * kuşanılmış). `.map(klavyeDTO)` indeksi ikinci argümana geçirmesin diye
 * ikinci argüman nesnedir.
 */
export function klavyeDTO(k: KlavyeSatiri, ek?: { kayipBekciNolari?: ReadonlyMap<number, number> }): SkKeyboardDTO {
  const tier = ENUM_TIER[k.tier];
  const legend = k.legend === true;
  const lost = legend && k.status === SkKeyboardStatus.EMBER;
  return {
    id: k.id,
    userItemId: k.userItemId,
    kind: k.kind,
    tier,
    plus: k.plus,
    leverage: leverageOf(tier, k.plus),
    name: k.kind === 'MASTER' ? `Quantum Reforge Master ${tierName(tier)} +${k.plus}` : displayName({ tier, plus: k.plus, legend }),
    serial: k.serial,
    season: k.season,
    batteryPlay: k.batteryPlay,
    batteryRanked: k.batteryRanked,
    equipped: k.equipped,
    trialEndsAt: k.trialEndsAt?.toISOString() ?? null,
    status: k.status,
    legend,
    lost,
    lostToKeeperNo: lost ? (ek?.kayipBekciNolari?.get(k.serial) ?? null) : null,
  };
}

/**
 * Oyuncunun kaybettiği her Satoshi's Keyboard için: seri no → onu alan
 * bekçinin no'su. Önceki bekçinin satırı `palSerial` (yanan PAL'in seri no'su)
 * taşır; alan bekçi, devirde açılan bir sonraki satırdır (`no + 1`, tek
 * transaction — `tahtiAl`). Ardılı yazılı değilse eşleme yapılmaz (uydurma no yok).
 */
export async function kayipBekciNolari(tx: TxOnly, userId: string): Promise<Map<number, number>> {
  const oncekiler = await tx.skKeeper.findMany({
    where: { userId, status: 'HANDED', palSerial: { not: null } },
    select: { no: true, palSerial: true },
  });
  if (oncekiler.length === 0) return new Map();
  const ardillar = await tx.skKeeper.findMany({
    where: { no: { in: oncekiler.map((b) => b.no + 1) } },
    select: { no: true },
  });
  const var_ = new Set(ardillar.map((b) => b.no));
  return new Map(oncekiler.filter((b) => var_.has(b.no + 1)).map((b) => [b.palSerial!, b.no + 1]));
}

export interface KlavyeYaratGirdisi {
  kind: SkForgeKind;
  tier?: Tier;
  plus?: number;
  /** Yalnız KEYBOARD kuşanılır; öteki kuşanılmış klavye çıkarılır. */
  equipped?: boolean;
  trialEndsAt?: Date | null;
  origin: ItemOrigin;
  acquisition: ItemAcquisition;
  sourceLabel?: string | null;
}

/**
 * Yeni bir klavye/Master örneği: seri al → `UserItem` (level = seri) →
 * `SkKeyboard`. Çağıranın transaction'ında koşar.
 */
export async function klavyeYarat(tx: TxOnly, userId: string, g: KlavyeYaratGirdisi): Promise<KlavyeSatiri> {
  if (g.equipped && g.kind !== 'KEYBOARD') {
    throw new HttpError(400, 'Only a keyboard can be equipped', undefined, 'MASTER_NOT_EQUIPPABLE');
  }
  const tier = g.tier ?? 'standard';
  const plus = g.plus ?? 0;
  const esya = await tx.item.findUnique({ where: { itemCode: ESYA_KODU[g.kind] }, select: { id: true } });
  if (!esya) throw new HttpError(500, `Item ${ESYA_KODU[g.kind]} is not seeded`, undefined, 'SK_ITEM_NOT_SEEDED');

  const { serialCounter: serial } = await tx.skWallet.upsert({
    where: { userId },
    create: { userId, serialCounter: 1 },
    update: { serialCounter: { increment: 1 } },
    select: { serialCounter: true },
  });

  const satir = await tx.userItem.create({
    data: {
      userId,
      itemId: esya.id,
      level: serial,
      quantity: 1,
      origin: g.origin,
      acquisition: g.acquisition,
      sourceLabel: g.sourceLabel ?? null,
    },
    select: { id: true },
  });

  if (g.equipped) {
    await tx.skKeyboard.updateMany({ where: { userId, equipped: true }, data: { equipped: false } });
  }
  return tx.skKeyboard.create({
    data: {
      userId,
      userItemId: satir.id,
      kind: g.kind,
      tier: TIER_ENUM[tier],
      plus,
      serial,
      equipped: g.equipped ?? false,
      trialEndsAt: g.trialEndsAt ?? null,
    },
  });
}

/** Kuşanılmış klavye (yoksa null). */
export async function kusanilmisKlavye(tx: TxOnly, userId: string): Promise<KlavyeSatiri | null> {
  return tx.skKeyboard.findFirst({ where: { userId, equipped: true } });
}
