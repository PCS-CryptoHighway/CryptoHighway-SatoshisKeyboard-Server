/**
 * QUANTUM REFORGE — SK motoru, sunucu tarafı (M2 · S2-b, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.1 · §3.4 · §4.2. Tek örs, iki motor (h.29 B): CH
 * motoru `refinement/` (DOKUNULMAZ), bu dosya SK klavye ve Master'ının
 * motoru. Kural `sk-klavye/forge.rules.ts` (prototipten aynen) +
 * `engel.rules.ts` (engel kodları), zar `sk-zar` (commit-reveal), eşya
 * `sk-klavye/klavye.service` (tek envanter).
 *
 * ═══ VURUŞ — TEK TRANSACTION ════════════════════════════════════════════
 *  kilit → aynı strikeId? (aynı cevap) → önizleme (engel ⇒ 409/402, hiçbir
 *  şey yazılmaz) → malzeme (Copy Scroll −1 YA DA aynı-eşya kopyası harcanır)
 *  · Boost Scroll −1 (boost ise) → gold → sanal $ + KEYS (`SK_FORGE_COST`,
 *  anahtar `sk-forge:<uid>:<strikeId>`; KEYS `deltaKeyUnits` negatif) → zar
 *  (`SkRoll`, refId = strikeId) → başarıysa eşya +1 / dönüşüm; `keysSpent`
 *  her vuruşta bedel kadar artar → `SkForgeLog` (+ `resultJson` = istemciye
 *  dönen cevap). Biri düşerse hepsi geri sarılır.
 *  · Başarısızlıkta eşya YANMAZ (prototip): yalnız bedel ve malzeme gider.
 *  · KEYS (S2-k): Standard +10'dan sonraki her adım ve her dönüşüm KEYS de
 *    ister (prototip `stepCost`); bakiye `SkWallet.keyUnits` (M3 S3-A).
 *    Prototip gibi başarısızlıkta da harcanır ve `keysSpent`e yazılır (efsane
 *    oy ağırlığı bu sütundan okur). Core NFT basımı yok (M2 §9 D8).
 *  · Aynı-eşya malzemesi (S2-k): kopya `CONSUMED` olur (satır kalır, defter
 *    ona bağlı), `UserItem` adedi 0'a iner (envanterden düşer), bataryaları
 *    hayatta kalan klavyeye geçer, kuşanılmışsa kuşanma ona geçer (prototip
 *    "The copy is used up; its batteries move to the keyboard that survives").
 *  · Scroll'lar CH'nin `REFINEMENT_COPY_SCROLL` / `REFINEMENT_BOOST_SCROLL`
 *    yığınları (KARAR 21: tek Boost, tek Copy; `SK_*_SCROLL` kodu YOK). Boost
 *    burada şansı %100 yapar (SK kuralı); CH örsünde +5/scroll — iki motor.
 *  · Seri: CH'nin kendi kapısı `recordActivity(uid, 'EXECUTE')` transaction
 *    SONRASI (kendi Serializable tx'i; arcade deseni) — ölçülemezse `streak`
 *    null kalır, sayı uydurulmaz.
 *
 * ═══ İDEMPOTENT ══════════════════════════════════════════════════════════
 *  `strikeId` istemcide üretilir; `SkForgeLog @@unique(userId, strikeId)`.
 *  Aynı kimlik aynı cevabı alır (ikinci bedel yok). Aynı kimlik BAŞKA bir
 *  vuruş için gelirse 409 `STRIKE_ID_REUSED`. Geçit anahtarı uid'i TAŞIR:
 *  istemci kimliği küresel tekil olmayabilir; başka oyuncunun anahtarını
 *  bilen biri kendi bedelini "replay" diye atlatamaz.
 *
 * ═══ YARIŞ ═══════════════════════════════════════════════════════════════
 *  Oyuncuya özel `pg_advisory_xact_lock('sk-forge:<uid>')` transaction'ın ilk
 *  işi: aynı oyuncunun iki vuruşu aynı eşya durumunu okuyamaz. Kilit sırası
 *  hep forge → zar (`zarAt` kendi `sk-zar:` kilidini alır); paket yalnız zar
 *  kilidini alır → döngü yok.
 *
 * ═══ HESAP ═══════════════════════════════════════════════════════════════
 *  h.34 "bağlama şartı durur": bağlanmamış hesapta (KARAR 36 tek tanım,
 *  `sk-ilerleme/hesap.ts` — Apple/Google kanıtı) her forge ucu 409
 *  `ACCOUNT_REQUIRED`.
 *
 * Saat: yazmalar sunucu saati; testler `now` enjekte eder.
 */
import { Prisma, SkRollPurpose, type SkForgeLog, type SkKeyboard, type SkRoll, type SkSeed } from '@prisma/client';

import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError, oyuncuHatasi } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { skCuzdanDurt } from '../sk-cuzdan/cuzdan.socket';
import { bagliMi, hesapGerekli } from '../sk-ilerleme/hesap';
import { globalLevel, type ForgeStep, type Forgeable } from '../sk-klavye/forge.rules';
import { ENUM_TIER, TIER_ENUM, kayipBekciNolari, klavyeDTO, type SkKeyboardDTO } from '../sk-klavye/klavye.service';
import type { Tier } from '../sk-klavye/keyboard.rules';
import {
  acikTohumlar,
  atisDTO,
  istemciTohumunuDegistir,
  tohumDurumu,
  zarAt,
  type AcilmisTohum,
  type TohumDurumu,
} from '../sk-zar/zar.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import { BAKIYE_ENGELLERI, KAYIP_BEYANI, engelMetni, onizle, type Engel, type Onizleme } from './engel.rules';
import { keysKazanilir } from '../sk-kesim/kesim.kaynak';

export const COPY_SCROLL = 'REFINEMENT_COPY_SCROLL';
export const BOOST_SCROLL = 'REFINEMENT_BOOST_SCROLL';
/** İstemcinin vuruş kimliği: 8–64, harf/rakam/-/_ (UUID sığar). */
export const STRIKE_ID_DESENI = /^[A-Za-z0-9_-]{8,64}$/;
export const DEFTER_SAYFA = 20;
export const DEFTER_TAVAN = 60;

const GECIT_ANAHTARI = (uid: string, strikeId: string) => `sk-forge:${uid}:${strikeId}`;

// ── DTO'lar (iOS `SKOrsServisi` sözleşmesi) ─────────────────────────────────

export type BedelDTO = { gold: number; usd: number; keys: number };
export type AtisDTO = ReturnType<typeof atisDTO>;

export interface ForgeItemsDTO {
  keyboards: SkKeyboardDTO[];
  masters: SkKeyboardDTO[];
  scrolls: { copy: number; boost: number };
  seed: { hash: string; nonceCount: number; rotateAt: number };
  clientSeed: string;
}

/** Aynı-eşya malzemesi adayı (prototip `Recipe` düğmesi "Paragon +3 No. 7"). */
export interface KopyaDTO {
  id: string;
  tier: Tier;
  plus: number;
  serial: number;
  equipped: boolean;
  /** Üstünde açık pozisyon var — seçilirse `MATERIAL_IN_USE`. */
  openPosition: boolean;
}

export interface OnizlemeDTO {
  step: { type: ForgeStep['type']; from: Forgeable | null; to: Forgeable | null; index: number | null };
  cost: BedelDTO;
  chanceBps: number;
  /** Engel KODU (`engel.rules` › `EngelKodu`); null = vurulabilir. */
  blocker: string | null;
  blockerText: { en: string; tr: string } | null;
  masterOk: boolean;
  /** S2-k · bakiyeler (`have` satırları): gold tam · usd cent · keys keyUnits. */
  balances: BedelDTO;
  /** S2-k · seçili malzeme: Copy Scroll ya da aynı-eşya kopyasının kimliği. */
  material: { type: 'copy' } | { type: 'item'; keyboardId: string | null };
  /** S2-k · aynı-eşya adayları (yalnız klavyede; Master'a yalnız Copy Scroll). */
  copies: KopyaDTO[];
  /** S2-k · vuruş öncesi beyan, her kotasyonda (prototip `Recipe` alt satırı). */
  failNote: { en: string; tr: string };
}

export interface DefterDTO {
  /** = strikeId */
  id: string;
  keyboardId: string;
  kind: SkKeyboard['kind'];
  stepIndex: number;
  fromTier: Tier;
  fromPlus: number;
  toTier: Tier;
  toPlus: number;
  boost: boolean;
  copy: boolean;
  /** S2-k · harcanan aynı-eşya kopyası; null = Copy Scroll. */
  materialKeyboardId: string | null;
  cost: BedelDTO;
  chanceBps: number;
  success: boolean;
  createdAt: string;
  roll: AtisDTO;
}

export interface VurusDTO {
  success: boolean;
  roll: AtisDTO;
  item: SkKeyboardDTO;
  log: DefterDTO;
  /** Bu vuruştan sonra sıradaki taahhüt (dönüş olduysa YENİ tohum). */
  seed: { hash: string; rotated: boolean };
  streak: { currentStreak: number } | null;
}

export interface VurusGirdisi {
  strikeId: string;
  keyboardId: string;
  boost: boolean;
  copy: boolean;
  /** S2-k · `copy: false` iken harcanacak aynı-eşya kopyası (`SkKeyboard.id`). */
  materialId?: string | null;
}

// ── yardımcılar ─────────────────────────────────────────────────────────────

async function bagliHesap(uid: string): Promise<void> {
  if (!(await bagliMi(uid))) throw hesapGerekli();
}

async function kilitle(tx: TxOnly, uid: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-forge:${uid}`}::text))`;
}

/** CH `getScrollInventory` ile aynı okuma: `level 0` yığını. */
async function kitOku(db: TxOnly, uid: string): Promise<{ copy: number; boost: number }> {
  const satirlar = await db.userItem.findMany({
    where: { userId: uid, level: 0, item: { itemCode: { in: [COPY_SCROLL, BOOST_SCROLL] } } },
    select: { quantity: true, item: { select: { itemCode: true } } },
  });
  const say = (kod: string) => satirlar.filter((s) => s.item.itemCode === kod).reduce((n, s) => n + s.quantity, 0);
  return { copy: say(COPY_SCROLL), boost: say(BOOST_SCROLL) };
}

/** `consumeUserItemByCode('GOLD')` ile aynı satır: `level 0`. */
async function goldOku(db: TxOnly, uid: string): Promise<number> {
  const s = await db.userItem.findFirst({
    where: { userId: uid, level: 0, item: { itemCode: 'GOLD' } },
    select: { quantity: true },
  });
  return s?.quantity ?? 0;
}

/** Vuruşun çektiği havuz (MAIN; CROSS modda da MAIN) — P1X = cent. */
async function usdCentOku(db: TxOnly, uid: string): Promise<number> {
  const mc = await db.memoryCore.findUnique({ where: { userId: uid }, select: { id: true } });
  if (!mc) return 0;
  const pb = await db.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    select: { p1xBalance: true },
  });
  return pb ? Math.floor(Number(pb.p1xBalance)) : 0;
}

/** `SkWallet.keyUnits` (M3 S3-A) — satır yoksa 0. */
async function keyUnitsOku(db: TxOnly, uid: string): Promise<bigint> {
  const w = await db.skWallet.findUnique({ where: { userId: uid }, select: { keyUnits: true } });
  return w?.keyUnits ?? 0n;
}

/**
 * Aynı-eşya adayları: aynı oyuncunun BAŞKA, kalıcı (deneme değil), ACTIVE,
 * efsane olmayan, aynı kademe + aynı + KLAVYESİ (prototip `Recipe` `copies`).
 * Master'a kopya yok (prototip yalnız klavyede listeler).
 */
async function kopyalar(db: TxOnly, uid: string, k: SkKeyboard): Promise<KopyaDTO[]> {
  if (k.kind !== 'KEYBOARD') return [];
  const satirlar = await db.skKeyboard.findMany({
    where: {
      userId: uid,
      kind: 'KEYBOARD',
      id: { not: k.id },
      tier: k.tier,
      plus: k.plus,
      status: 'ACTIVE',
      trialEndsAt: null,
      legend: false,
    },
    orderBy: { serial: 'asc' },
    select: { id: true, tier: true, plus: true, serial: true, equipped: true },
  });
  if (satirlar.length === 0) return [];
  const pozisyonlu = await pozisyonluKlavyeler(db, uid, satirlar.map((x) => x.id));
  return satirlar.map((x) => ({
    id: x.id,
    tier: ENUM_TIER[x.tier],
    plus: x.plus,
    serial: x.serial,
    equipped: x.equipped,
    openPosition: pozisyonlu.has(x.id),
  }));
}

/**
 * Açık pozisyon taşıyan klavyeler — ⓘ `forge.copy`: "A copy that carries an open
 * position can’t be used." Açık pozisyon iki yerde durur: terminal
 * (`ActiveMission.keyboardRef`) ve manipülasyon (`SkManipPosition.keyboardId`,
 * KARAR 75 b). Blok 89: kapı yalnız terminale bakıyordu; manip pozisyonlu kopya
 * harcanınca pozisyon `CONSUMED` klavyede açık kalıyordu.
 */
async function pozisyonluKlavyeler(db: TxOnly, uid: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const [terminal, manip] = await Promise.all([
    db.activeMission.findMany({ where: { userId: uid, status: 'OPEN', keyboardRef: { in: ids } }, select: { keyboardRef: true } }),
    db.skManipPosition.findMany({ where: { userId: uid, status: 'OPEN', keyboardId: { in: ids } }, select: { keyboardId: true } }),
  ]);
  return new Set([...terminal.map((a) => a.keyboardRef), ...manip.map((m) => m.keyboardId)].filter((x): x is string => x != null));
}

/** Oyuncunun en yüksek etkin (trial olmayan) Master'ı. */
async function enIyiMaster(db: TxOnly, uid: string): Promise<Forgeable | null> {
  const ms = await db.skKeyboard.findMany({
    where: { userId: uid, kind: 'MASTER', status: 'ACTIVE', trialEndsAt: null },
    select: { tier: true, plus: true },
  });
  let en: Forgeable | null = null;
  for (const m of ms) {
    const f = { tier: ENUM_TIER[m.tier], plus: m.plus };
    if (!en || globalLevel(f) > globalLevel(en)) en = f;
  }
  return en;
}

// KARAR 28 (b): `EMBER` iki şeyi taşır; ayrım yalnız burada ve `klavyeDTO`da, adıyla.
const kayipMi = (k: Pick<SkKeyboard, 'legend' | 'status'>) => k.legend && k.status === 'EMBER';
const trialMi = (k: Pick<SkKeyboard, 'trialEndsAt' | 'status' | 'legend'>) =>
  k.trialEndsAt != null || (k.status === 'EMBER' && !k.legend);
const nesne = (k: Pick<SkKeyboard, 'tier' | 'plus'>): Forgeable => ({ tier: ENUM_TIER[k.tier], plus: k.plus });

async function esyaBul(db: TxOnly, uid: string, keyboardId: string): Promise<SkKeyboard> {
  const k = await db.skKeyboard.findFirst({ where: { id: keyboardId, userId: uid } });
  if (!k) throw new HttpError(404, 'Keyboard not found', undefined, 'KEYBOARD_NOT_FOUND');
  return k;
}

type OnizlemeHali = Onizleme & {
  balances: { gold: number; usdCents: number; keyUnits: bigint };
  copies: KopyaDTO[];
  /** Seçilen ve harcanabilir kopya (yalnız `copy: false`). */
  kopya: KopyaDTO | null;
};

async function onizlemeHesapla(
  db: TxOnly,
  uid: string,
  k: SkKeyboard,
  boost: boolean,
  copy: boolean,
  materialId: string | null,
): Promise<OnizlemeHali> {
  const [scrolls, gold, usdCents, keyUnits, master, copies, keysEarnable] = await Promise.all([
    kitOku(db, uid),
    goldOku(db, uid),
    usdCentOku(db, uid),
    keyUnitsOku(db, uid),
    enIyiMaster(db, uid),
    kopyalar(db, uid, k),
    keysKazanilir(), // KARAR 55 (f); sahibi sk-craft-kulvar
  ]);
  const kopya = !copy && materialId ? (copies.find((c) => c.id === materialId) ?? null) : null;
  const balances = { gold, usdCents, keyUnits };
  const o = onizle({
    kind: k.kind === 'MASTER' ? 'master' : 'keyboard',
    item: nesne(k),
    lost: kayipMi(k),
    trial: trialMi(k),
    master,
    scrolls,
    balances,
    keysEarnable, // KARAR 55 (f): NO_KEYS kaynak satırı
    boost,
    copy,
    // Kimlik verildi ama aday değilse (başka kademe, deneme, başka oyuncu, kendisi): özdeş DEĞİL.
    malzeme: copy || !materialId ? null : { ozdes: kopya != null, acikPozisyon: kopya?.openPosition ?? false },
  });
  return { ...o, balances, copies, kopya };
}

function onizlemeDTO(o: OnizlemeHali, copy: boolean, materialId: string | null): OnizlemeDTO {
  const s = o.step;
  return {
    step:
      s.type === 'max'
        ? { type: 'max', from: null, to: null, index: null }
        : { type: s.type, from: s.from, to: s.to, index: s.index },
    cost: o.cost,
    chanceBps: o.chanceBps,
    blocker: o.engel?.kod ?? null,
    blockerText: o.engel ? engelMetni(o.engel) : null,
    masterOk: o.masterOk,
    balances: { gold: o.balances.gold, usd: o.balances.usdCents, keys: Number(o.balances.keyUnits) },
    material: copy ? { type: 'copy' } : { type: 'item', keyboardId: materialId },
    copies: o.copies,
    failNote: { ...KAYIP_BEYANI },
  };
}

/** Vuruş reddi: oyuncu cümlesi `details: {blocker, en, tr}` istemciye açık (DERSLER KARAR 83 + 85). */
export function engelHatasi(e: Engel): HttpError {
  return oyuncuHatasi(BAKIYE_ENGELLERI.has(e.kod) ? 402 : 409, e.kod, { blocker: e.kod }, engelMetni(e));
}

type DefterSatiri = SkForgeLog & { roll: SkRoll & { seed: SkSeed }; keyboard: Pick<SkKeyboard, 'kind'> };
const DEFTER_ICERIGI = { roll: { include: { seed: true } }, keyboard: { select: { kind: true } } } as const;

function defterDTO(l: DefterSatiri): DefterDTO {
  return {
    id: l.strikeId,
    keyboardId: l.keyboardId,
    kind: l.keyboard.kind,
    stepIndex: l.stepIndex,
    fromTier: ENUM_TIER[l.fromTier],
    fromPlus: l.fromPlus,
    toTier: ENUM_TIER[l.toTier],
    toPlus: l.toPlus,
    boost: l.boost,
    copy: l.copy,
    materialKeyboardId: l.materialKeyboardId ?? null,
    cost: { gold: l.costGold, usd: Number(l.costP1x), keys: Number(l.costKeys) },
    chanceBps: l.chanceBps,
    success: l.success,
    createdAt: l.createdAt.toISOString(),
    roll: atisDTO(l.roll, l.roll.seed),
  };
}

// ── uçlar ───────────────────────────────────────────────────────────────────

/** `GET /sk/forge/items` */
export async function esyalar(uid: string): Promise<ForgeItemsDTO> {
  await bagliHesap(uid);
  const [satirlar, scrolls, tohum, bekciNolari] = await Promise.all([
    // S2-k: malzeme olarak harcanan kopya (`CONSUMED`) listelenmez — satırı defter için kalır.
    prisma.skKeyboard.findMany({
      where: { userId: uid, status: { not: 'CONSUMED' } },
      orderBy: [{ equipped: 'desc' }, { serial: 'asc' }],
    }),
    kitOku(prisma, uid),
    tohumDurumu(uid),
    kayipBekciNolari(prisma, uid),
  ]);
  const dto = (k: SkKeyboard) => klavyeDTO(k, { kayipBekciNolari: bekciNolari });
  return {
    keyboards: satirlar.filter((k) => k.kind === 'KEYBOARD').map(dto),
    masters: satirlar.filter((k) => k.kind === 'MASTER').map(dto),
    scrolls,
    seed: tohum.seed,
    clientSeed: tohum.clientSeed,
  };
}

/** `GET /sk/forge/preview/:keyboardId?boost&copy&material` — saf kural, yazma yok. */
export async function onizleme(
  uid: string,
  keyboardId: string,
  boost: boolean,
  copy: boolean,
  materialId: string | null = null,
): Promise<OnizlemeDTO> {
  await bagliHesap(uid);
  const k = await esyaBul(prisma, uid, keyboardId);
  return onizlemeDTO(await onizlemeHesapla(prisma, uid, k, boost, copy, materialId), copy, materialId);
}

/** `GET /sk/forge/kit` — CH scroll yığınları (`/refinement/scrolls` ile aynı sayı). */
export async function kit(uid: string): Promise<{ copy: number; boost: number }> {
  await bagliHesap(uid);
  return kitOku(prisma, uid);
}

function tekrar(onceki: SkForgeLog, g: VurusGirdisi): VurusDTO {
  const malzeme = g.copy ? null : (g.materialId ?? null);
  if (
    onceki.keyboardId !== g.keyboardId ||
    onceki.boost !== g.boost ||
    onceki.copy !== g.copy ||
    (onceki.materialKeyboardId ?? null) !== malzeme
  ) {
    throw new HttpError(409, 'This strikeId belongs to another strike', { strikeId: g.strikeId }, 'STRIKE_ID_REUSED');
  }
  return onceki.resultJson as unknown as VurusDTO;
}

/** `POST /sk/forge/strike` */
export async function vur(uid: string, g: VurusGirdisi, now: Date = new Date()): Promise<{ cevap: VurusDTO; yeni: boolean }> {
  if (!STRIKE_ID_DESENI.test(g.strikeId)) {
    throw new HttpError(400, 'strikeId must be 8 to 64 letters, digits, - or _', undefined, 'INVALID_STRIKE_ID');
  }
  await bagliHesap(uid);
  const onceki = await prisma.skForgeLog.findUnique({ where: { userId_strikeId: { userId: uid, strikeId: g.strikeId } } });
  if (onceki) return { cevap: tekrar(onceki, g), yeni: false };

  let sonuc: { cevap: VurusDTO; yeni: boolean };
  try {
    sonuc = await prisma.$transaction(async (tx) => {
      await kilitle(tx, uid);
      const yarisan = await tx.skForgeLog.findUnique({ where: { userId_strikeId: { userId: uid, strikeId: g.strikeId } } });
      if (yarisan) return { cevap: tekrar(yarisan, g), yeni: false };

      const k = await esyaBul(tx, uid, g.keyboardId);
      const materialId = g.copy ? null : (g.materialId ?? null);
      const o = await onizlemeHesapla(tx, uid, k, g.boost, g.copy, materialId);
      if (o.engel) throw engelHatasi(o.engel);
      const step = o.step as Exclude<ForgeStep, { type: 'max' }>;
      const kopya = g.copy ? null : o.kopya; // engel yoksa copy:false ⇒ kopya dolu

      // Bedel: malzeme → Boost → gold → sanal $ + KEYS. Önizleme bakiyeyi zaten
      // gördü; yarışta düşen tüketim yine kod taşır (aşağıdaki catch).
      if (kopya) {
        await kopyayiHarca(tx, uid, k.id, kopya.id);
      } else {
        await consumeUserItemByCode(tx, uid, COPY_SCROLL, 1);
      }
      if (g.boost) await consumeUserItemByCode(tx, uid, BOOST_SCROLL, 1);
      if (o.cost.gold > 0) await consumeUserItemByCode(tx, uid, 'GOLD', o.cost.gold);
      const gecit = await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_FORGE_COST',
        source: 'GAMEPLAY',
        deltaP1x: -o.cost.usd, // 100 P1X = 1 $ ⇒ P1X = cent
        // KEYS (keyUnits): yetmezse geçit 409 NO_KEYS atar, hepsi geri sarılır.
        deltaKeyUnits: -BigInt(o.cost.keys),
        // Harcanan kalemler iz için (negatif miktar grant DEĞİL: geçit ≤ 0'ı atlar).
        items: [
          kopya ? { itemCode: 'SK_KEYBOARD', quantity: -1, level: kopya.serial } : { itemCode: COPY_SCROLL, quantity: -1 },
          ...(g.boost ? [{ itemCode: BOOST_SCROLL, quantity: -1 }] : []),
          { itemCode: 'GOLD', quantity: -o.cost.gold },
        ],
        idempotencyKey: GECIT_ANAHTARI(uid, g.strikeId),
        refId: g.strikeId,
        pool: 'MAIN',
        description: `SK Quantum Reforge ${k.kind} ${step.from.tier}+${step.from.plus} → ${step.to.tier}+${step.to.plus}`,
      });
      if (gecit.replayed) {
        // Kilit altında log yoktu ama geçit anahtarı sahipli: tutarsız durum —
        // ikinci bedel kesilmez, vuruş da yapılmaz.
        throw new HttpError(409, 'Strike cost already claimed', { strikeId: g.strikeId }, 'ECONOMY_CLAIM_LOST');
      }

      const zar = await zarAt(tx, uid, { purpose: SkRollPurpose.FORGE, refId: g.strikeId, now });
      const success = zar.bps < o.chanceBps;
      // Eşya YANMAZ; KEYS başarısızlıkta da harcandı → `keysSpent` her vuruşta (prototip `upgrade`).
      const esya = await tx.skKeyboard.update({
        where: { id: k.id },
        data: {
          ...(success ? { tier: TIER_ENUM[step.to.tier], plus: step.to.plus } : {}),
          ...(o.cost.keys > 0 ? { keysSpent: { increment: o.cost.keys } } : {}),
        },
      });

      const log = await tx.skForgeLog.create({
        data: {
          userId: uid,
          strikeId: g.strikeId,
          keyboardId: k.id,
          stepIndex: step.index,
          fromTier: TIER_ENUM[step.from.tier],
          fromPlus: step.from.plus,
          toTier: TIER_ENUM[step.to.tier],
          toPlus: step.to.plus,
          boost: g.boost,
          copy: g.copy,
          materialKeyboardId: kopya?.id ?? null,
          costGold: o.cost.gold,
          costP1x: o.cost.usd,
          costKeys: o.cost.keys,
          chanceBps: o.chanceBps,
          rollId: zar.rollId,
          success,
          createdAt: now,
        },
        include: DEFTER_ICERIGI,
      });

      const logDTO = defterDTO(log);
      const cevap: VurusDTO = {
        success,
        roll: logDTO.roll,
        item: klavyeDTO(esya),
        log: logDTO,
        seed: { hash: zar.nextSeedHash, rotated: zar.rotated },
        streak: null,
      };
      await tx.skForgeLog.update({ where: { id: log.id }, data: { resultJson: cevap as unknown as Prisma.InputJsonValue } });
      return { cevap, yeni: true };
    });
  } catch (e) {
    if (e instanceof HttpError) {
      const kod: Engel['kod'] | null =
        e.code === 'INSUFFICIENT_GOLD'
          ? 'NO_GOLD'
          : e.code === 'INSUFFICIENT_USD'
            ? 'NO_FUNDS'
            : e.code === 'NO_KEYS'
              ? 'NO_KEYS'
              : e.code === `INSUFFICIENT_${COPY_SCROLL}`
                ? 'NO_COPY_SCROLL'
                : e.code === `INSUFFICIENT_${BOOST_SCROLL}`
                  ? 'NO_BOOST_SCROLL'
                  : e.code === 'MATERIAL_GONE'
                    ? 'MATERIAL_NOT_IDENTICAL'
                    : null;
      if (kod) throw await yarisEngeli(uid, g, kod);
    }
    throw e;
  }

  if (!sonuc.yeni) return sonuc;

  // Seri: CH kapısı, transaction dışında; ölçülemezse null (uydurulmaz).
  try {
    const s = await recordActivity(uid, 'EXECUTE');
    sonuc.cevap.streak = { currentStreak: s.progress.currentStreak };
    await prisma.skForgeLog.update({
      where: { userId_strikeId: { userId: uid, strikeId: g.strikeId } },
      data: { resultJson: sonuc.cevap as unknown as Prisma.InputJsonValue },
    });
  } catch (error) {
    logger.warn('sk.forge.streak_failed', { userId: uid, strikeId: g.strikeId, error: String((error as Error)?.message ?? error) });
  }
  skCuzdanDurt(uid, 'forge');
  logger.info('sk.forge.strike', { userId: uid, strikeId: g.strikeId, success: sonuc.cevap.success });
  return sonuc;
}

/**
 * Yarışta (önizleme geçti, tüketim düştü) engeli GÜNCEL durumdan yeniden
 * hesapla — cümledeki sayılar (bedel, bakiye) uydurulmasın. Transaction geri
 * sarıldı; okunan durum vuruştan öncekidir. Önizleme artık geçiyorsa sayı
 * taşımayan dürüst cümle döner (kod aynı).
 */
async function yarisEngeli(uid: string, g: VurusGirdisi, kod: Engel['kod']): Promise<HttpError> {
  try {
    const k = await esyaBul(prisma, uid, g.keyboardId);
    const o = await onizlemeHesapla(prisma, uid, k, g.boost, g.copy, g.copy ? null : (g.materialId ?? null));
    if (o.engel) return engelHatasi(o.engel);
  } catch {
    /* yeniden okuma düşerse aşağıdaki sayısız cümle döner */
  }
  return new HttpError(
    409,
    'Your balances changed during the strike. Nothing was spent; try again.',
    { blocker: kod },
    kod,
  );
}

/**
 * Aynı-eşya kopyasını harca (S2-k): kopya `CONSUMED`, kuşanılmışsa kuşanma
 * hayatta kalana geçer, bataryaları ona eklenir, `UserItem` adedi 0'a iner.
 * Kilit altında açık pozisyon (terminal ya da manip) çıkarsa 409 `MATERIAL_IN_USE`.
 * Koşullu güncelleme: kopya bu arada değiştiyse (başka vuruş, deneme bitişi)
 * 409 `MATERIAL_GONE` — transaction geri sarılır.
 */
async function kopyayiHarca(tx: TxOnly, uid: string, hayattaKalanId: string, kopyaId: string): Promise<void> {
  const kopya = await tx.skKeyboard.findFirst({
    where: { id: kopyaId, userId: uid, status: 'ACTIVE' },
    select: { userItemId: true, equipped: true, batteryPlay: true, batteryRanked: true },
  });
  const dus = await tx.skKeyboard.updateMany({
    where: { id: kopyaId, userId: uid, status: 'ACTIVE' },
    data: { status: 'CONSUMED', equipped: false },
  });
  if (!kopya || dus.count !== 1) throw new HttpError(409, 'That copy is no longer available', { kopyaId }, 'MATERIAL_GONE');
  // Blok 89 · yarış: kotasyon satır kilidinden ÖNCE okudu. Pozisyon açılışı kuşanılı
  // satırı FOR SHARE tutarken (`kusanilmisKilitli`) pozisyon arada doğmuş olabilir;
  // satır kilidi artık bizde — yeniden bak, varsa hepsi geri sarılır.
  if ((await pozisyonluKlavyeler(tx, uid, [kopyaId])).size > 0) throw engelHatasi({ kod: 'MATERIAL_IN_USE' });
  const adet = await tx.userItem.updateMany({
    where: { id: kopya.userItemId, userId: uid, quantity: { gte: 1 } },
    data: { quantity: { decrement: 1 } },
  });
  if (adet.count !== 1) throw new HttpError(409, 'That copy is no longer available', { kopyaId }, 'MATERIAL_GONE');
  await tx.skKeyboard.update({
    where: { id: hayattaKalanId },
    data: {
      batteryPlay: { increment: kopya.batteryPlay },
      batteryRanked: { increment: kopya.batteryRanked },
      // Tek kuşanılmış klavye (kısmi tekil): kopya yukarıda çıkarıldı, sıra hayatta kalanda.
      ...(kopya.equipped ? { equipped: true } : {}),
    },
  });
}

/** `GET /sk/forge/log?cursor&limit` — keyset (createdAt desc, id desc); imleç = strikeId. */
export async function defter(
  uid: string,
  opts: { cursor?: string | null; limit?: number } = {},
): Promise<{ satirlar: DefterDTO[]; sonraki: string | null }> {
  await bagliHesap(uid);
  const limit = Math.min(Math.max(1, Math.trunc(opts.limit ?? DEFTER_SAYFA)), DEFTER_TAVAN);
  let where: Prisma.SkForgeLogWhereInput = { userId: uid };
  if (opts.cursor) {
    const c = await prisma.skForgeLog.findUnique({
      where: { userId_strikeId: { userId: uid, strikeId: opts.cursor } },
      select: { id: true, createdAt: true },
    });
    if (!c) throw new HttpError(400, 'Unknown cursor', undefined, 'INVALID_CURSOR');
    where = {
      userId: uid,
      OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }],
    };
  }
  const satirlar = await prisma.skForgeLog.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    include: DEFTER_ICERIGI,
  });
  const sayfa = satirlar.slice(0, limit);
  return {
    satirlar: sayfa.map(defterDTO),
    sonraki: satirlar.length > limit ? sayfa[sayfa.length - 1].strikeId : null,
  };
}

/** `GET /sk/forge/seeds` — açığa çıkmışlar (sırrıyla) + açık tohumun taahhüdü (her zaman dolu). */
export async function tohumlar(
  uid: string,
): Promise<{ revealed: AcilmisTohum[]; active: { hash: string; nonceCount: number; rotateAt: number } }> {
  await bagliHesap(uid);
  const d = await tohumDurumu(uid); // açık tohum yoksa açar
  const t = await acikTohumlar(uid);
  return { revealed: t.revealed, active: t.active ?? d.seed };
}

/** `POST /sk/forge/client-seed` — açık tohum açığa çıkar, yenisi açılır. */
export async function istemciTohumu(
  uid: string,
  clientSeed: string,
): Promise<TohumDurumu & { revealed: AcilmisTohum | null }> {
  await bagliHesap(uid);
  return istemciTohumunuDegistir(uid, clientSeed);
}
