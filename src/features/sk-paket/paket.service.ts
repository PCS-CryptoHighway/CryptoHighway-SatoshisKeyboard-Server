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
 *  geri sarılır. Seri İŞLENMEZ (KARAR 129 b, Blok 423): paket açmak satın
 *  almadır; eskiden `recordActivity EXECUTE` çağrılıyordu ve nakitle alınmış
 *  Gold seriyi, günün ilk eylem P1X'ini ve zincir sayaçlarını açıyordu.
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
 * ═══ KEYS (S2-k, 2026-10-02) ═════════════════════════════════════════════
 *  KEYS ile açılışta ücret (fiyat + zincir ücreti, keyUnits) geçit kaydının
 *  KENDİSİNDE düşer (`deltaKeyUnits` negatif; yetmezse geçit 409 `NO_KEYS` →
 *  409 `INSUFFICIENT_KEYS`, hiçbir şey yazılmaz). Geri alım aynı geçitten
 *  pozitif `deltaKeyUnits` (kaynak GAMEPLAY — oyuncunun kendi KEYS'inin
 *  %85'i; satın alma yolu değil, h.42 invaryantı yerinde). KEYS yalnız
 *  kazanılır → ödül kökeni `EARNED`.
 *
 * ═══ KEYS SÜTUNU YÜKLEMİ (DERSLER KARAR 55, 2026-10-02) ═══════════════════
 *  Tek yüklem `keysKazanilir()` (`sk-kesim/kesim.kaynak`, async; sahibi
 *  `sk-craft-kulvar`: KEYS ödeyen bir kulvar açık mı). Katalog `keys`i yalnız doğruyken taşır;
 *  yanlışken `currency: 'keys'` → 409 `PACK_CURRENCY_CLOSED` — kilit altında,
 *  aynı `openingId`in eski cevabından SONRA, geçide gitmeden: hiçbir şey
 *  yazılmaz, `keyUnits` ve `EconomyMutation` değişmez. Sunucu göstermediği
 *  parayı kabul etmez (gizlemek istemcinin yumuşak sınırı; ret sert sınır).
 *  Geri alım yüklemden bağımsızdır: oyuncunun kendi KEYS'idir.
 *
 * ═══ HEDİYE PAKETİ (S2-k) ════════════════════════════════════════════════
 *  Cüzdan başına BİR KEZ ücretsiz Cosmetic Pack (prototip `openPack({gift})`).
 *  Tekillik üç katlı: geçit anahtarı `sk-pack-gift:<uid>` (ilk yazı; ikinci
 *  deneme replay → 409 `GIFT_PACK_USED`) · `SkWallet.giftPackOpenedAt` ·
 *  kısmi tekil `SkPackOpening_one_gift_per_user`. Aynı `openingId` aynı
 *  cevabı alır. Fiyat 0, zincir ücreti 0; geri alım `giftPackValueGold`un
 *  %85'i gold. Ödül `EARNED`, kazanım izi `UNKNOWN` (bedava verilen şey
 *  kazanılmış sayılmaz — rozet basmaz), etiket "Gift Pack".
 *
 * ═══ DOPAMİN SINIRI (§9 D4) ═════════════════════════════════════════════
 *  Toplu açma, "bir daha aç", indirimli ikinci paket YOK: uç tek paket açar,
 *  cevapta bir sonraki açılışa kısayol taşımaz.
 */
import { Prisma, SkPackCurrency, SkPackId } from '@prisma/client';

import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError, oyuncuHatasi } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { skBakiyeleri } from '../sk-cuzdan/cuzdan.service';
import { skCuzdanDurt } from '../sk-cuzdan/cuzdan.socket';
import { PACK_BY_ID, pickCosmetic, pickOdds, type PackDef } from '../sk-klavye/packs.rules';
import { atisDTO, zarAt } from '../sk-zar/zar.service';
import { bagliMi, hesapGerekli } from '../sk-ilerleme/hesap';
import type { ItemOrigin } from '../user/item/user.item.service';
import { addUserItemByCode, consumeUserItemByCode } from '../user/item/user.item.service';
import { keysKaynakSatiri } from '../sk-forge/engel.rules';
import { keysKazanilir } from '../sk-kesim/kesim.kaynak';
import {
  GERI_ALIM_PENCERESI_MS,
  HEDIYE_PAKETI,
  geriAlimSonu,
  hediyeBedeli,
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
const PARA_ENUM: Record<PaketParasi, SkPackCurrency> = { gold: 'GOLD', h2o: 'H2O', keys: 'KEYS' };
const ENUM_PARA: Record<SkPackCurrency, PaketParasi> = { GOLD: 'gold', H2O: 'h2o', KEYS: 'keys' };
/** Eşya olarak tutulan paralar; KEYS eşya değil, `SkWallet.keyUnits` (geçitten düşer). */
const PARA_ESYASI: Record<Exclude<PaketParasi, 'keys'>, string> = { gold: 'GOLD', h2o: 'H2O' };
const BIRIM: Record<PaketParasi, string> = { gold: 'gold', h2o: 'centi-H2O', keys: 'keyUnits' };

const acilisAnahtari = (uid: string, openingId: string) => `sk-pack:${uid}:${openingId}`;
/** Hediye paketi: oyuncu başına TEK anahtar — ikinci hediye açılışı replay olur. */
const hediyeAnahtari = (uid: string) => `sk-pack-gift:${uid}`;
const HEDIYE_ETIKETI = 'Gift Pack';
const geriAlimAnahtari = (uid: string, openingId: string) => `sk-pack-buyback:${uid}:${openingId}`;

type Atis = { nonce: number; clientSeed: string; bps: number; seedHash: string; serverSeed: string | null };

export interface PaketAcilisiDTO {
  id: string;
  packId: PackDef['id'];
  /** Hediye açılışında `gold` (prototip `currency: gift ? 'gold' : currency`). */
  currency: PaketParasi;
  /** S2-k · cüzdan başına tek ücretsiz Cosmetic Pack. */
  gift: boolean;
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

/** S2-k: `skBakiyeleri` (sk-cuzdan) + KEYS (`SkWallet.keyUnits`, keyUnits). */
type Bakiyeler = Awaited<ReturnType<typeof skBakiyeleri>> & { keyUnits: number };

async function bakiyeler(uid: string): Promise<Bakiyeler> {
  const [b, w] = await Promise.all([
    skBakiyeleri(uid),
    prisma.skWallet.findUnique({ where: { userId: uid }, select: { keyUnits: true } }),
  ]);
  return { ...b, keyUnits: Number(w?.keyUnits ?? 0n) };
}

/** Bir açılışın geri alım tutarı — hediyede `giftPackValueGold`un %85'i gold. */
const geriAlimTutari = (pack: PackDef, para: PaketParasi, gift: boolean) =>
  gift ? hediyeBedeli().buyback : paketBedeli(pack, para).buyback;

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
 * "Connect a wallet to open packs"). "Bağlı" tek tanım (KARAR 36,
 * `sk-ilerleme/hesap.ts`): Apple/Google kanıtı; misafir ve e-posta hesabı
 * → 409 `ACCOUNT_REQUIRED`.
 */
async function bagliHesap(uid: string): Promise<void> {
  if (!(await bagliMi(uid))) throw hesapGerekli();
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
    gift: o.gift,
    price: o.price,
    chainFee: o.chainFee,
    oddsId: o.oddsRowId,
    rarity: kayit.rarityRow,
    reward: yuzeyOdulu(kayit),
    roll: atisDTO(o.roll, o.roll.seed),
    cosmeticRoll: o.cosmeticRoll ? atisDTO(o.cosmeticRoll, o.cosmeticRoll.seed) : null,
    buybackUntil: new Date(son).toISOString(),
    buybackAmount: geriAlimTutari(pack, para, o.gift),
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

/**
 * `GET /sk/packs` — katalog + bu oyuncunun hediye paketi hâlâ açılabilir mi
 * (bağlı cüzdan ve `giftPackOpenedAt` boş). Bağlı olmayan oyuncuya da katalog
 * döner; hediye `available: false` (açılış zaten `ACCOUNT_REQUIRED` der).
 */
export async function paketListesi(uid: string): Promise<PaketDTO[]> {
  const [w, keysAcik] = await Promise.all([
    prisma.skWallet.findUnique({ where: { userId: uid }, select: { connectedAt: true, giftPackOpenedAt: true } }),
    keysKazanilir(),
  ]);
  return paketKatalogu(w?.connectedAt != null && w.giftPackOpenedAt == null, keysAcik);
}

export interface AcGirdisi {
  openingId: string;
  packId: PackDef['id'];
  currency: PaketParasi;
  /** S2-k · hediye paketi (yalnız Cosmetic; ücretsiz; cüzdan başına bir kez). */
  gift?: boolean;
}

/**
 * KARAR 55 (d): yüklem yanlışken KEYS ile açılış reddedilir. Cümle KEYS'in
 * kaynak satırıyla aynı (`keysKaynakSatiri`, rol kuralı); TR KARAR 23 denetimini bekler.
 * Oyuncu cümlesi `details: {currency, en, tr}` istemciye açık (DERSLER KARAR 85).
 */
export function keysKapali(): HttpError {
  const kaynak = keysKaynakSatiri(false);
  const metin = { en: `KEYS can't open packs yet. ${kaynak.en}`, tr: `KEYS ile henüz paket açılamaz. ${kaynak.tr}` };
  return oyuncuHatasi(409, 'PACK_CURRENCY_CLOSED', { currency: 'keys' }, metin);
}

const hediyeKullanildi = () =>
  new HttpError(409, 'The gift pack is already open.', undefined, 'GIFT_PACK_USED');

/** Ücreti düşer; yetmezse 409 `INSUFFICIENT_<GOLD|H2O>` (tx zehirlenmez: hata yazıdan önce). */
async function ucretAl(tx: TxOnly, uid: string, para: Exclude<PaketParasi, 'keys'>, miktar: number): Promise<void> {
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

/** Ödül kökeni — gold'da ve KEYS'te EARNED, H2O'da H2O yığınının kökeni (dosya başlığı). */
async function odulKokeni(tx: TxOnly, uid: string, para: PaketParasi): Promise<ItemOrigin> {
  if (para === 'gold') return 'EARNED';
  if (para === 'keys') return 'EARNED'; // S2-k: KEYS yalnız kazanılır (h.42; satın alma kaynağı basamaz)
  const satir = await tx.userItem.findFirst({
    where: { userId: uid, level: 0, item: { itemCode: 'H2O' } },
    select: { origin: true },
  });
  return satir?.origin === 'PURCHASE' ? 'PURCHASE' : 'EARNED';
}

export async function paketAc(
  uid: string,
  g: AcGirdisi,
  now: Date = new Date(),
): Promise<{ created: boolean; opening: PaketAcilisiDTO; balances: Bakiyeler }> {
  await bagliHesap(uid);
  const pack = PACK_BY_ID[g.packId];
  if (!pack) throw new HttpError(400, 'Unknown pack', undefined, 'UNKNOWN_PACK');
  const gift = g.gift === true;
  if (gift && pack.id !== HEDIYE_PAKETI) {
    throw new HttpError(400, 'The gift pack is a Cosmetic Pack.', undefined, 'GIFT_PACK_COSMETIC_ONLY');
  }
  // Hediye açılışı gold diye kaydedilir (prototip); istekteki para yok sayılır.
  const para: PaketParasi = gift ? 'gold' : g.currency;
  // KARAR 55: yüklem transaction DIŞINDA okunur (kendi sorgusu var); ret kilit altında, tekrardan sonra.
  const keysKapaliMi = para === 'keys' && !(await keysKazanilir());

  let sonuc: { satir: AcilisSatiri; created: boolean };
  try {
    sonuc = await prisma.$transaction(async (tx) => {
      await kilitle(tx, uid);
      const once = await tx.skPackOpening.findUnique({
        where: { userId_openingId: { userId: uid, openingId: g.openingId } },
        include: ACILIS_ILISKILERI,
      });
      if (once) return { satir: once, created: false };
      // KARAR 55 (d): katalog göstermediği parayı kabul etmez — geçitten ÖNCE, yazım yok.
      if (keysKapaliMi) throw keysKapali();

      const bedel = gift ? { price: 0, chainFee: 0, buyback: hediyeBedeli().buyback } : paketBedeli(pack, para);
      const toplam = bedel.price + bedel.chainFee;
      const { replayed } = await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_PACK_OPEN',
        source: 'GAMEPLAY',
        deltaGold: 0,
        // KEYS ile açılışta ücret geçidin kendisinde düşer (yetmezse 409 NO_KEYS, hiçbir şey yazılmaz).
        deltaKeyUnits: para === 'keys' ? -BigInt(toplam) : 0n,
        idempotencyKey: gift ? hediyeAnahtari(uid) : acilisAnahtari(uid, g.openingId),
        refId: g.openingId,
        description: gift
          ? `SK ${pack.name} · gift pack (free, once per wallet)`
          : `SK ${pack.name} · ${toplam} ${BIRIM[para]} (price ${bedel.price} + chain fee ${bedel.chainFee})`,
      });
      if (replayed) {
        // Hediye: anahtar oyuncu başına tek — başka openingId ile ikinci hediye.
        if (gift) throw hediyeKullanildi();
        // Kilit altında satır yokken kayıt varsa: yarım kalmış bir yazım — uydurma cevap verilmez.
        throw new HttpError(409, 'Opening could not be claimed', { openingId: g.openingId }, 'OPENING_CLAIM_LOST');
      }
      if (gift) {
        const w = await tx.skWallet.updateMany({
          where: { userId: uid, giftPackOpenedAt: null },
          data: { giftPackOpenedAt: now },
        });
        if (w.count !== 1) throw hediyeKullanildi();
      } else if (para !== 'keys') {
        await ucretAl(tx, uid, para, toplam);
      }
      const origin = await odulKokeni(tx, uid, para);
      // Köken çağrı yerinde LİTERAL yazılır (tests/user/koken-acik-yazilir §2).
      const nakit = origin === 'PURCHASE';
      // Kazanım izi: oyun içi parayla alındı (`PURCHASED_GOLD`); hediye bedava → `UNKNOWN` (rozet basmaz).
      const iz = gift ? 'UNKNOWN' : 'PURCHASED_GOLD';

      const atis = await zarAt(tx, uid, { purpose: 'PACK', refId: g.openingId, now });
      const satirOrani = pickOdds(pack, atis.bps);
      const etiket = gift ? HEDIYE_ETIKETI : pack.name;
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
        const esya = await addUserItemByCode(tx, uid, 'SK_COSMETIC', 1, seri, nakit ? 'PURCHASE' : 'EARNED', iz, etiket);
        await tx.userItem.update({ where: { id: esya.id }, data: { cosmeticVariant: def.id } });
        const yuzey = kozmetikOdulu(def.id, seri, KOZMETIK_SEZONU) as PaketOdulu;
        odul = { ...yuzey, rarityRow: satirOrani.rarity, origin, userItemId: esya.id };
      } else {
        const { copy, boost } = satirOrani.reward;
        if (copy > 0) await addUserItemByCode(tx, uid, 'REFINEMENT_COPY_SCROLL', copy, 0, nakit ? 'PURCHASE' : 'EARNED', iz, etiket);
        if (boost > 0) await addUserItemByCode(tx, uid, 'REFINEMENT_BOOST_SCROLL', boost, 0, nakit ? 'PURCHASE' : 'EARNED', iz, etiket);
        odul = { type: 'scrolls', copy, boost, rarityRow: satirOrani.rarity, origin };
      }

      const yeni = await tx.skPackOpening.create({
        data: {
          userId: uid,
          openingId: g.openingId,
          packId: PAKET_ENUM[pack.id],
          currency: PARA_ENUM[para],
          gift,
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
  } catch (e) {
    if (e instanceof HttpError && e.code === 'NO_KEYS') {
      const bedel = paketBedeli(pack, 'keys');
      throw new HttpError(409, 'Not enough KEYS for this pack', { need: bedel.price + bedel.chainFee }, 'INSUFFICIENT_KEYS');
    }
    throw e;
  }
  const { satir, created } = sonuc;

  if (created) {
    logger.info('sk.pack.opened', { userId: uid, openingId: g.openingId, packId: g.packId, currency: para, gift, oddsId: satir.oddsRowId });
    // KARAR 129 (b): paket açılışı SATIN ALMADIR, oyun eylemi değil — seriyi
    // ilerletmez (`auth.ts` seri tanımı). Gold nakitle alınır; seri burada
    // ilerleseydi günün ilk eylem P1X'i nakitle alınmış olurdu (Ölçüm 422 S4).
    skCuzdanDurt(uid, 'pack');
  }
  const [sonraki, balances] = await Promise.all([sonrakiAcilisMs(uid, satir), bakiyeler(uid)]);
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
    const iade = geriAlimTutari(PACK_BY_ID[ENUM_PAKET[o.packId]], para, o.gift);
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_PACK_BUYBACK',
      source: 'GAMEPLAY',
      deltaGold: para === 'gold' ? iade : 0,
      // KEYS: oyuncunun kendi KEYS'inin %85'i geri (GAMEPLAY; satın alma yolu değil — h.42 invaryantı yerinde).
      deltaKeyUnits: para === 'keys' ? BigInt(iade) : 0n,
      items: para === 'h2o' ? [{ itemCode: 'H2O', quantity: iade }] : undefined,
      acquisition: 'UNKNOWN',
      idempotencyKey: geriAlimAnahtari(uid, openingId),
      refId: openingId,
      description: `SK ${o.gift ? 'gift pack' : 'pack'} sell-back 85% · ${iade} ${BIRIM[para]}`,
    });
    await tx.skPackOpening.update({ where: { id: o.id }, data: { soldBackAt: now } });
    return { refund: iade, currency: para };
  });
  logger.info('sk.pack.sold_back', { userId: uid, openingId, refund: sonuc.refund, currency: sonuc.currency });
  skCuzdanDurt(uid, 'pack');
  return { ...sonuc, balances: await bakiyeler(uid) };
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
