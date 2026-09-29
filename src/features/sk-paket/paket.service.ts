/**
 * SK PAKET — açık oranlı paketler, sunucu tarafı (M2 · S2-c, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.2 · §3.4 · §4.3 · §9 D4. Kurallar `paket.rules.ts`
 * (prototip `packs.rules.ts` AYNEN), zar `sk-zar/zar.service.ts` (forge ile
 * ORTAK tohum/nonce; her atış gerçek bir `SkRoll` satırı).
 *
 * ═══ AÇILIŞ (tek `$transaction`) ═════════════════════════════════════════
 *  kilit → aynı `openingId` varsa AYNI cevap (ikinci ücret yok) → geçit
 *  kaydı `sk-pack:<uid>:<openingId>` (ilk yazı) → ücret (fiyat + zincir
 *  ücreti, `consumeUserItemByCode`; yetmezse 409 `INSUFFICIENT_<GOLD|H2O>`)
 *  → zar → oran satırı → (kozmetikse ikinci zar kozmetiği seçer) → ödül
 *  envantere (`addUserItemByCode`) → `SkPackOpening`. Biri düşerse hepsi
 *  geri sarılır. Sonra (transaction DIŞINDA) seri: `recordActivity EXECUTE`
 *  (paket açmak oyuncunun o an verdiği gerçek karar — arcade emsali).
 *
 * ═══ ÖDÜLÜN KÖKENİ (GEREK-1353) ═════════════════════════════════════════
 *  · gold ile açılan paketin ödülü `EARNED` (not §3.4; gold tek yığın, §9 D4).
 *  · H2O ile açılanın ödülü H2O YIĞININ kökenini alır: H2O IAP'le gelir
 *    (`PURCHASE`, nakit rayı, §3.5). Ödülü `EARNED` yazmak nakit→scroll→gold
 *    aklama rayını açardı; kafes EN KISITLAYICI olana kapanır.
 *  · Kazanım izi `PURCHASED_GOLD` (oyun içi parayla alındı; kazanılmadı —
 *    `UNKNOWN`dan güçlü, hiçbir `EARNED_*`dan değil). Etiket paket adı.
 *
 * ═══ GERİ ALIM (%85) ═════════════════════════════════════════════════════
 *  Yalnız SON açılış, `buybackUntil` içinde, bir kez, ödül dokunulmamışsa
 *  (scroll harcandıysa / kozmetik gittiyse 409 `BUYBACK_CLOSED`). Ödül geri
 *  alınır, fiyatın %85'i (zincir ücreti hariç) geçitten iade edilir
 *  (`SK_PACK_BUYBACK`, `sk-pack-buyback:<uid>:<openingId>`).
 *
 * ═══ DOPAMİN SINIRI (§9 D4) ═════════════════════════════════════════════
 *  Toplu açma, "bir daha aç", indirimli ikinci paket YOK: uç tek paket açar,
 *  cevapta bir sonraki açılışa kısayol taşımaz.
 */
import { Prisma, SkPackCurrency, SkPackId } from '@prisma/client';

import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { skBakiyeleri } from '../sk-cuzdan/cuzdan.service';
import { skCuzdanDurt } from '../sk-cuzdan/cuzdan.socket';
import { PACK_BY_ID, pickCosmetic, pickOdds, type PackDef } from '../sk-klavye/packs.rules';
import { atisDTO, zarAt } from '../sk-zar/zar.service';
import { isRewardEligible } from '../user/account-link.guard';
import type { ItemOrigin } from '../user/item/user.item.service';
import { addUserItemByCode, consumeUserItemByCode } from '../user/item/user.item.service';
import {
  GERI_ALIM_PENCERESI_MS,
  geriAlimSonu,
  kozmetikOdulu,
  paketBedeli,
  paketKatalogu,
  type PaketDTO,
  type PaketOdulu,
  type PaketParasi,
} from './paket.rules';

/** Kozmetik sezonu — prototip `season: 1`; sezonlar M3'te. */
const KOZMETIK_SEZONU = 1;
/** Defter sayfası (keyset). */
export const DEFTER_SAYFASI = 20;

const PAKET_ENUM: Record<PackDef['id'], SkPackId> = { scroll: 'SCROLL', cosmetic: 'COSMETIC' };
const ENUM_PAKET: Record<SkPackId, PackDef['id']> = { SCROLL: 'scroll', COSMETIC: 'cosmetic' };
const PARA_ENUM: Record<PaketParasi, SkPackCurrency> = { gold: 'GOLD', h2o: 'H2O' };
const ENUM_PARA: Record<SkPackCurrency, PaketParasi> = { GOLD: 'gold', H2O: 'h2o' };
const PARA_ESYASI: Record<PaketParasi, string> = { gold: 'GOLD', h2o: 'H2O' };

const acilisAnahtari = (uid: string, openingId: string) => `sk-pack:${uid}:${openingId}`;
const geriAlimAnahtari = (uid: string, openingId: string) => `sk-pack-buyback:${uid}:${openingId}`;

type Atis = { nonce: number; clientSeed: string; bps: number; seedHash: string; serverSeed: string | null };

export interface PaketAcilisiDTO {
  id: string;
  packId: PackDef['id'];
  currency: PaketParasi;
  price: number;
  chainFee: number;
  oddsId: string;
  rarity: string;
  reward: PaketOdulu;
  roll: Atis;
  cosmeticRoll: Atis | null;
  buybackUntil: string;
  buybackAmount: number;
  soldBackAt: string | null;
  createdAt: string;
}

type Bakiyeler = Awaited<ReturnType<typeof skBakiyeleri>>;

/** `rewardJson` — yüzey ödülü + geri alım için gereken iç kayıt. */
type OdulKaydi = PaketOdulu & { rarityRow: string; origin: ItemOrigin; userItemId?: string };

const ACILIS_ILISKILERI = {
  roll: { include: { seed: true } },
  cosmeticRoll: { include: { seed: true } },
} satisfies Prisma.SkPackOpeningInclude;
type AcilisSatiri = Prisma.SkPackOpeningGetPayload<{ include: typeof ACILIS_ILISKILERI }>;

// ── Kapılar ─────────────────────────────────────────────────────────────────

/**
 * Paket yalnız BAĞLI hesapta açılır (h.34 "bağlama şartı durur"; prototip
 * "Connect a wallet to open packs"). Hesap yok · misafir · doğrulanmamış
 * bağlama · cüzdan bağlanmamış → 409 `ACCOUNT_REQUIRED`.
 */
async function bagliHesap(uid: string): Promise<void> {
  const [hesap, cuzdan] = await Promise.all([
    prisma.user.findUnique({ where: { id: uid }, select: { isGuest: true, linkedAt: true, isVerified: true } }),
    prisma.skWallet.findUnique({ where: { userId: uid }, select: { connectedAt: true } }),
  ]);
  if (!hesap || !isRewardEligible(hesap) || !cuzdan?.connectedAt) {
    throw new HttpError(409, 'Link your account to open packs', undefined, 'ACCOUNT_REQUIRED');
  }
}

async function kilitle(tx: TxOnly, uid: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-paket:${uid}`}::text))`;
}

// ── DTO ─────────────────────────────────────────────────────────────────────

function odulKaydi(json: Prisma.JsonValue): OdulKaydi {
  return json as unknown as OdulKaydi;
}

function yuzeyOdulu(k: OdulKaydi): PaketOdulu {
  if (k.type === 'scrolls') return { type: 'scrolls', copy: k.copy, boost: k.boost };
  return { type: 'cosmetic', cosmeticId: k.cosmeticId, name: k.name, kind: k.kind, rarity: k.rarity, serial: k.serial, season: k.season };
}

/** `sonrakiMs`: aynı oyuncunun daha YENİ açılışının anı (yoksa null). */
function acilisDTO(o: AcilisSatiri, sonrakiMs: number | null): PaketAcilisiDTO {
  const para = ENUM_PARA[o.currency];
  const pack = PACK_BY_ID[ENUM_PAKET[o.packId]];
  const kayit = odulKaydi(o.rewardJson);
  const son = Math.min(o.buybackUntil.getTime(), geriAlimSonu(o.createdAt.getTime(), sonrakiMs));
  return {
    id: o.openingId,
    packId: ENUM_PAKET[o.packId],
    currency: para,
    price: o.price,
    chainFee: o.chainFee,
    oddsId: o.oddsRowId,
    rarity: kayit.rarityRow,
    reward: yuzeyOdulu(kayit),
    roll: atisDTO(o.roll, o.roll.seed),
    cosmeticRoll: o.cosmeticRoll ? atisDTO(o.cosmeticRoll, o.cosmeticRoll.seed) : null,
    buybackUntil: new Date(son).toISOString(),
    buybackAmount: paketBedeli(pack, para).buyback,
    soldBackAt: o.soldBackAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
  };
}

const YENIDEN_ESKIYE = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

/** Oyuncunun bu açılıştan daha yeni ilk açılışının anı. */
async function sonrakiAcilisMs(uid: string, o: { createdAt: Date; id: string }): Promise<number | null> {
  const s = await prisma.skPackOpening.findFirst({
    where: { userId: uid, OR: [{ createdAt: { gt: o.createdAt } }, { createdAt: o.createdAt, id: { gt: o.id } }] },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { createdAt: true },
  });
  return s?.createdAt.getTime() ?? null;
}

// ── Uçlar ───────────────────────────────────────────────────────────────────

export function paketListesi(): PaketDTO[] {
  return paketKatalogu();
}

export interface AcGirdisi {
  openingId: string;
  packId: PackDef['id'];
  currency: PaketParasi;
}

/** Ücreti düşer; yetmezse 409 `INSUFFICIENT_<GOLD|H2O>` (tx zehirlenmez: hata yazıdan önce). */
async function ucretAl(tx: TxOnly, uid: string, para: PaketParasi, miktar: number): Promise<void> {
  try {
    await consumeUserItemByCode(tx, uid, PARA_ESYASI[para], miktar);
  } catch (e) {
    // 404 (eşya tohumlanmamış) bakiye eksiği DEĞİLDİR — olduğu gibi yükselir.
    if (e instanceof HttpError && e.code?.startsWith('INSUFFICIENT_')) {
      const kod = para === 'gold' ? 'INSUFFICIENT_GOLD' : 'INSUFFICIENT_H2O';
      throw new HttpError(409, `Not enough ${para === 'gold' ? 'gold' : 'H2O'} for this pack`, { need: miktar }, kod);
    }
    throw e;
  }
}

/**
 * Ödül nakitten mi — gold'da hayır, H2O'da H2O yığınının kökeni (dosya başlığı).
 * Köken çağrı yerinde LİTERAL yazılır (tests/user/koken-acik-yazilir §2).
 */
async function odulNakittenMi(tx: TxOnly, uid: string, para: PaketParasi): Promise<boolean> {
  if (para === 'gold') return false;
  const satir = await tx.userItem.findFirst({
    where: { userId: uid, level: 0, item: { itemCode: 'H2O' } },
    select: { origin: true },
  });
  return satir?.origin === 'PURCHASE';
}

export async function paketAc(
  uid: string,
  g: AcGirdisi,
  now: Date = new Date(),
): Promise<{ created: boolean; opening: PaketAcilisiDTO; balances: Bakiyeler }> {
  await bagliHesap(uid);
  const pack = PACK_BY_ID[g.packId];
  if (!pack) throw new HttpError(400, 'Unknown pack', undefined, 'UNKNOWN_PACK');

  const { satir, created } = await prisma.$transaction(async (tx) => {
    await kilitle(tx, uid);
    const once = await tx.skPackOpening.findUnique({
      where: { userId_openingId: { userId: uid, openingId: g.openingId } },
      include: ACILIS_ILISKILERI,
    });
    if (once) return { satir: once, created: false };

    const bedel = paketBedeli(pack, g.currency);
    const { replayed } = await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_PACK_OPEN',
      source: 'GAMEPLAY',
      deltaGold: 0,
      idempotencyKey: acilisAnahtari(uid, g.openingId),
      refId: g.openingId,
      description: `SK ${pack.name} · ${bedel.price + bedel.chainFee} ${g.currency === 'gold' ? 'gold' : 'centi-H2O'} (price ${bedel.price} + chain fee ${bedel.chainFee})`,
    });
    if (replayed) {
      // Kilit altında satır yokken kayıt varsa: yarım kalmış bir yazım — uydurma cevap verilmez.
      throw new HttpError(409, 'Opening could not be claimed', { openingId: g.openingId }, 'OPENING_CLAIM_LOST');
    }
    await ucretAl(tx, uid, g.currency, bedel.price + bedel.chainFee);
    const nakit = await odulNakittenMi(tx, uid, g.currency);
    const origin: ItemOrigin = nakit ? 'PURCHASE' : 'EARNED';

    const atis = await zarAt(tx, uid, { purpose: 'PACK', refId: g.openingId, now });
    const satirOrani = pickOdds(pack, atis.bps);
    const etiket = pack.name;
    let odul: OdulKaydi;
    let kozmetikAtisId: string | null = null;

    if (satirOrani.reward.type === 'cosmetic') {
      const ikinci = await zarAt(tx, uid, { purpose: 'PACK', refId: g.openingId, now });
      kozmetikAtisId = ikinci.rollId;
      const def = pickCosmetic(satirOrani.reward.rarity, ikinci.bps);
      const { serialCounter: seri } = await tx.skWallet.upsert({
        where: { userId: uid },
        create: { userId: uid, serialCounter: 1 },
        update: { serialCounter: { increment: 1 } },
        select: { serialCounter: true },
      });
      const esya = await addUserItemByCode(tx, uid, 'SK_COSMETIC', 1, seri, nakit ? 'PURCHASE' : 'EARNED', 'PURCHASED_GOLD', etiket);
      await tx.userItem.update({ where: { id: esya.id }, data: { cosmeticVariant: def.id } });
      const yuzey = kozmetikOdulu(def.id, seri, KOZMETIK_SEZONU) as PaketOdulu;
      odul = { ...yuzey, rarityRow: satirOrani.rarity, origin, userItemId: esya.id };
    } else {
      const { copy, boost } = satirOrani.reward;
      if (copy > 0) await addUserItemByCode(tx, uid, 'REFINEMENT_COPY_SCROLL', copy, 0, nakit ? 'PURCHASE' : 'EARNED', 'PURCHASED_GOLD', etiket);
      if (boost > 0) await addUserItemByCode(tx, uid, 'REFINEMENT_BOOST_SCROLL', boost, 0, nakit ? 'PURCHASE' : 'EARNED', 'PURCHASED_GOLD', etiket);
      odul = { type: 'scrolls', copy, boost, rarityRow: satirOrani.rarity, origin };
    }

    const yeni = await tx.skPackOpening.create({
      data: {
        userId: uid,
        openingId: g.openingId,
        packId: PAKET_ENUM[pack.id],
        currency: PARA_ENUM[g.currency],
        price: bedel.price,
        chainFee: bedel.chainFee,
        rollId: atis.rollId,
        oddsRowId: satirOrani.id,
        rewardJson: odul as unknown as Prisma.InputJsonValue,
        cosmeticRollId: kozmetikAtisId,
        buybackUntil: new Date(now.getTime() + GERI_ALIM_PENCERESI_MS),
        createdAt: now,
      },
      include: ACILIS_ILISKILERI,
    });
    return { satir: yeni, created: true };
  });

  if (created) {
    logger.info('sk.pack.opened', { userId: uid, openingId: g.openingId, packId: g.packId, currency: g.currency, oddsId: satir.oddsRowId });
    try {
      await recordActivity(uid, 'EXECUTE');
    } catch (error) {
      logger.warn('sk.pack.streak_failed', { openingId: g.openingId, error: String((error as Error)?.message ?? error) });
    }
    skCuzdanDurt(uid, 'pack');
  }
  const [sonraki, balances] = await Promise.all([sonrakiAcilisMs(uid, satir), skBakiyeleri(uid)]);
  return { created, opening: acilisDTO(satir, sonraki), balances };
}

const geriAlimKapali = (neden: string) =>
  new HttpError(409, 'This item can no longer be sold back', { reason: neden }, 'BUYBACK_CLOSED');

/** Ödülü envanterden geri al; dokunulmuşsa 409 `BUYBACK_CLOSED`. */
async function odulGeriAl(tx: TxOnly, uid: string, k: OdulKaydi): Promise<void> {
  const al = async (kod: string, miktar: number, level = 0) => {
    try {
      await consumeUserItemByCode(tx, uid, kod, miktar, level);
    } catch (e) {
      if (e instanceof HttpError && e.code?.startsWith('INSUFFICIENT_')) throw geriAlimKapali('reward_used');
      throw e;
    }
  };
  if (k.type === 'cosmetic') {
    await al('SK_COSMETIC', 1, k.serial);
    return;
  }
  if (k.copy > 0) await al('REFINEMENT_COPY_SCROLL', k.copy);
  if (k.boost > 0) await al('REFINEMENT_BOOST_SCROLL', k.boost);
}

export async function paketGeriSat(
  uid: string,
  openingId: string,
  now: Date = new Date(),
): Promise<{ refund: number; currency: PaketParasi; balances: Bakiyeler }> {
  const sonuc = await prisma.$transaction(async (tx) => {
    await kilitle(tx, uid);
    const o = await tx.skPackOpening.findUnique({ where: { userId_openingId: { userId: uid, openingId } } });
    if (!o) throw new HttpError(404, 'Opening not found', undefined, 'OPENING_NOT_FOUND');
    const son = await tx.skPackOpening.findFirst({ where: { userId: uid }, orderBy: YENIDEN_ESKIYE, select: { id: true } });
    if (son?.id !== o.id) throw geriAlimKapali('not_latest');
    if (o.soldBackAt) throw geriAlimKapali('already_sold');
    if (now.getTime() >= o.buybackUntil.getTime()) throw geriAlimKapali('expired');

    await odulGeriAl(tx, uid, odulKaydi(o.rewardJson));
    const para = ENUM_PARA[o.currency];
    const iade = paketBedeli(PACK_BY_ID[ENUM_PAKET[o.packId]], para).buyback;
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_PACK_BUYBACK',
      source: 'GAMEPLAY',
      deltaGold: para === 'gold' ? iade : 0,
      items: para === 'h2o' ? [{ itemCode: 'H2O', quantity: iade }] : undefined,
      acquisition: 'UNKNOWN',
      idempotencyKey: geriAlimAnahtari(uid, openingId),
      refId: openingId,
      description: `SK pack sell-back 85% · ${iade} ${para === 'gold' ? 'gold' : 'centi-H2O'}`,
    });
    await tx.skPackOpening.update({ where: { id: o.id }, data: { soldBackAt: now } });
    return { refund: iade, currency: para };
  });
  logger.info('sk.pack.sold_back', { userId: uid, openingId, refund: sonuc.refund, currency: sonuc.currency });
  skCuzdanDurt(uid, 'pack');
  return { ...sonuc, balances: await skBakiyeleri(uid) };
}

/** Açılış defteri — yeniden eskiye, keyset (`cursor` = son görülen `id`). */
export async function acilisDefteri(uid: string, cursor?: string | null): Promise<PaketAcilisiDTO[]> {
  let imlec: { createdAt: Date; id: string } | null = null;
  if (cursor) {
    imlec = await prisma.skPackOpening.findUnique({
      where: { userId_openingId: { userId: uid, openingId: cursor } },
      select: { createdAt: true, id: true },
    });
    if (!imlec) throw new HttpError(400, 'Unknown cursor', undefined, 'INVALID_CURSOR');
  }
  const satirlar = await prisma.skPackOpening.findMany({
    where: {
      userId: uid,
      ...(imlec
        ? { OR: [{ createdAt: { lt: imlec.createdAt } }, { createdAt: imlec.createdAt, id: { lt: imlec.id } }] }
        : {}),
    },
    orderBy: YENIDEN_ESKIYE,
    take: DEFTER_SAYFASI,
    include: ACILIS_ILISKILERI,
  });
  return satirlar.map((o, i) => acilisDTO(o, i > 0 ? satirlar[i - 1].createdAt.getTime() : (imlec?.createdAt.getTime() ?? null)));
}
