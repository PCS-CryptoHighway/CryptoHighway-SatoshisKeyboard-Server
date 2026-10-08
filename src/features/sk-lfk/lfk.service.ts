/**
 * sk-lfk — LASER koşusu + LSA odak seansı + LFK eşyaları (M4 · S5-a, 2026-09-29)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `M4-MIMARI-NOTU.md` §2.1 · §3 · §4.1 · §4.2 · §4.5 · §9 D2/D7/D10.
 * Kurallar saf dosyalarda: `sk-arena/lfa.rules.ts` (prototip `lfa.ts` AYNEN),
 * `laser-replay.rules.ts` (koşunun yeniden oynatılması), `focus.rules.ts`
 * (seans bitişi). Burası yalnız yazar: DB, ekonomi geçidi, yayın.
 *
 *  · LASER: `start` tohum verir (açık koşu varsa ONU döndürür, idempotent);
 *    koşu başındaki takılı eşyalar `loadoutJson`a donar. `finish` defteri
 *    SUNUCUDA yeniden oynar; skor/not/gold/drop yalnız replay'den. Tutmayan
 *    defter → `VOID` + 422 `LASER_REPLAY_MISMATCH` (ödül yok, kayıt kalır).
 *    10 dk içinde bitmeyen koşu `VOID` (`RUN_EXPIRED`; worker da süpürür).
 *  · Ödül: `SK_LFK_REWARD` (`sk-lfk-reward:<runId>`), gold 0 olsa da yazılır —
 *    tek Daily Streak'in tetikleyicisi bu satırdır (not §3.6).
 *  · Gold TAMSAYIDIR (`UserItem.quantity`); kural 0,1 gold hassasiyetinde
 *    (`runGold`) → ödeme `Math.round` (DURUM › açık kalemler).
 *  · Drop'lar `SkLfkItem` satırıdır; ilk boş yuvaya takılır (prototip
 *    `grantLfaDrop` 1615-1617; yuva = en çok 3 takılı). Hesabın ilk drop'u
 *    kesin eşyadır (prototip `firstDropDone`) ⇔ hesapta hiç LFK eşyası yok.
 *  · LSA: `focus/start` batarya (Fun kaldıracı gold'u, terminal K1) +
 *    100.000 P1X bankrol MAIN'den (`SK_FOCUS_STAKE`) TEK transaction; tek
 *    açık seans. Emirler `sk-terminal` + `matchId` (S5-c köprüsü,
 *    `lfk.odak-koprusu.ts`). Bitiş worker'da (`endsAt` ya da equity < 1 $)
 *    ya da oyuncunun erken bitişinde (`focus/:id/end`, aynı hesap):
 *    açıklar kapanır, bankrol MAIN'e döner + gold (`SK_FOCUS_PAYOUT`),
 *    `sk:lfk ended` yayını. Fiyat yoksa bitiş BEKLER; `endsAt`ten 60 s sonra
 *    hâlâ yoksa `VOID` + iade (bankrol + batarya; not §4.5).
 *  · Eşya `plus`/`reforge` M2'nin doğrulanabilir zarıyla (S5-a′, 2026-10-02;
 *    `sk-zar` `zarAt` = `rollBps` + nonce ilerlemesi, prototip `advanceDice`):
 *    bedel gold, atış(lar) `SkRoll`, deneme `SkLfkForgeLog` (adalet kaydı).
 *    409 `FORGE_NOT_OPEN` kalktı.
 *  · S5-a′ bağları: LASER bitişi (DONE) ve odak seansı başlangıcı tek Daily
 *    Streak'i CH kapısından işler (`recordActivity(uid, 'EXECUTE')`,
 *    transaction SONRASI; ölçülemezse `streak: null`, uydurulmaz). Eşya seri
 *    no (No. 1001…) + sezon + reforge sayısı taşır. LSA kaldıracı ve bataryası
 *    kuşanılmış klavyeden (`lfk.klavye.ts`, tek okuma noktası). Kurul
 *    satırları klavye kademesini (tier + plus) taşır.
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import { randomBytes } from 'crypto';

import { Prisma, SkFocusSession, SkLfkForgeLog, SkLfkItem, SkLfkItemMode, SkLfkRun, SkRollPurpose } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError, istemciHatasi } from '../../core/types/error';
import { kesinJsonYaz } from '../../utils/kesinJson';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { atisDTO, tohumDurumu, zarAt, type AtisSonucu } from '../sk-zar/zar.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import { lfkBoard, type LfkBoardRow } from '../sk-arena/board.reader';
import {
  LFA_AFFIXES,
  LFA_BASE_BY_ID,
  LFA_MAX_PLUS,
  REFLEX,
  affixValue,
  passiveValue,
  plusChanceBps,
  plusCostGold,
  reforgeAffix,
  reforgeCostGold,
  type LfaAffixId,
  type LfaBaseId,
  type LfaDrop,
  type LfaItemStats,
} from '../sk-arena/lfa.rules';
import type { Rarity } from '../sk-klavye/cosmetics.rules';
import { MARKET_BY_ID, type MarketId } from '../sk-cekirdek/sk.config';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { pozisyonDto } from '../sk-terminal/terminal.service';
import { macPozisyonKlavyesi } from '../sk-arena/mac.klavye';
import { p1xToUsd, usdToP1x } from '../sk-terminal/p1x';
import { sanalDolarMetni } from '../sk-cekirdek/para.rules';
import { skDegisti, skOdasi } from '../sk/sk.yayin';
import {
  LASER_RUN_TTL_MS,
  laserTargetSeed,
  replayLaser,
  type LaserLedger,
  type LaserLoadoutItem,
} from './laser-replay.rules';
import {
  FOCUS_DURATIONS_S,
  FOCUS_MIN_EQUITY_USD,
  FOCUS_OFFLINE_VOID_MS,
  FOCUS_STAKE_USD,
  focusPowerAllowed,
  focusResult,
  type FocusLoadoutItem,
  type FocusPower,
  type FocusTrade,
} from './focus.rules';
import { AcikPozisyonKaldi, MAC_BITIS_DENEME, acikKaldiysaDur, macMesgul } from '../sk-arena/mac.service';
import { odakNakdi, type OdakTerminalKoprusu } from './lfk.odak-koprusu';
import { odakKlavyesi, type OdakKlavyesi } from './lfk.klavye';

/** Bayrak adı (`sk.config.ts` › `MODULE_FLAG.lfa`). */
export const SK_LFK_BAYRAGI = 'SK_LFK_ENABLED';
/** Takılı eşya yuvası (prototip `EMPTY_LFA.loadout` 3 yuva). */
export const LFK_YUVA = 3;
/** `/me` son koşular listesi uzunluğu. */
export const LFK_SON_KOSU = 20;

export const ODUL_ANAHTARI = (runId: string) => `sk-lfk-reward:${runId}`;
export const ODAK_STAKE_ANAHTARI = (id: string) => `sk-focus-stake:${id}`;
export const ODAK_ODEME_ANAHTARI = (id: string) => `sk-focus-payout:${id}`;
export const DEMIRCI_ANAHTARI = (uid: string, attemptId: string) => `sk-lfk-forge:${uid}:${attemptId}`;
/** Prototip `grantLfaDrop`: `serial = 1_000 + serialCounter + 1` ("No. 1001"). */
export const SERI_TABANI = 1_000;
/** İstemcinin deneme kimliği (forge `strikeId` kalıbı). */
export const DENEME_DESENI = /^[A-Za-z0-9_-]{8,64}$/;

const ODAK_BANKROL_P1X = usdToP1x(FOCUS_STAKE_USD);

// ── hatalar ─────────────────────────────────────────────────────────────────
const kosuYok = () => new HttpError(404, 'LASER run not found', undefined, 'RUN_NOT_FOUND');
const seansYok = () => new HttpError(404, 'Focus session not found', undefined, 'SESSION_NOT_FOUND');
const esyaYok = () => new HttpError(404, 'LFK item not found', undefined, 'ITEM_NOT_FOUND');

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before playing', undefined, 'ACCOUNT_REQUIRED');
}

// ── eşya DTO ────────────────────────────────────────────────────────────────
export interface LfkEsya {
  id: string;
  baseId: LfaBaseId;
  name: string;
  mode: 'reflex' | 'focus' | 'both';
  rarity: Rarity;
  plus: number;
  roll: number;
  affix: LfaAffixId;
  affixRoll: number;
  passive: { label: string; unit: string; value: number };
  secondary: { label: string; unit: string; value: number };
  active: { id: string; name: string; describe: string; durationMs: number };
  equipped: boolean;
  nftItemId: string | null;
  acquiredAt: string;
  /** S5-a′: "No. 1001…" (göçten önce doğan eşyada null). */
  serial: number | null;
  /** S5-a′: düştüğü sezon. */
  season: number;
  /** S5-a′: yapılan reforge sayısı. */
  reforges: number;
}

const istatistik = (e: SkLfkItem): LfaItemStats => ({
  baseId: e.baseId as LfaBaseId,
  rarity: e.rarity as Rarity,
  plus: e.plus,
  roll: e.roll,
  affix: e.affixId as LfaAffixId,
  affixRoll: e.affixRoll,
});

export function esyaDto(e: SkLfkItem): LfkEsya {
  const s = istatistik(e);
  const base = LFA_BASE_BY_ID[s.baseId];
  const ek = LFA_AFFIXES[s.affix];
  return {
    id: e.id,
    baseId: s.baseId,
    name: base.name,
    mode: base.mode,
    rarity: s.rarity,
    plus: s.plus,
    roll: s.roll,
    affix: s.affix,
    affixRoll: s.affixRoll,
    passive: { label: base.passive.label, unit: base.passive.unit, value: passiveValue(s) },
    secondary: { label: ek.label, unit: ek.unit, value: affixValue(s) },
    active: { ...base.active },
    equipped: e.equipped,
    nftItemId: e.nftItemId,
    acquiredAt: e.createdAt.toISOString(),
    serial: e.serial,
    season: e.season,
    reforges: e.reforges,
  };
}

const MOD: Record<'reflex' | 'focus' | 'both', SkLfkItemMode> = { reflex: 'REFLEX', focus: 'FOCUS', both: 'BOTH' };

/** Takılı eşyalar, takılış sırasıyla (yuva 1, 2, 3 = güç tuşu 1, 2, 3). */
async function takililar(db: Prisma.TransactionClient | typeof prisma, uid: string): Promise<SkLfkItem[]> {
  return db.skLfkItem.findMany({ where: { userId: uid, equipped: true }, orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }], take: LFK_YUVA });
}

const goruntu = (esyalar: SkLfkItem[]): LaserLoadoutItem[] => esyalar.map((e) => ({ id: e.id, ...istatistik(e) }));

function goruntuOku(j: Prisma.JsonValue | null): LaserLoadoutItem[] {
  return Array.isArray(j) ? (j as unknown as LaserLoadoutItem[]) : [];
}

/** Eşyanın sezonu: `now`a kadar başlamış en son sezon; sezon hiç doğmadıysa 1 (prototip `season: 1`). */
async function sezonNo(tx: Prisma.TransactionClient, now: Date): Promise<number> {
  const s = await tx.skSeason.findFirst({ where: { from: { lte: now } }, orderBy: { no: 'desc' }, select: { no: true } });
  return s?.no ?? 1;
}

/** Hesap içi seri sayacından bir numara (klavye/kozmetikle ORTAK sayaç; prototip tek `serialCounter`). */
async function seriAl(tx: Prisma.TransactionClient, uid: string): Promise<number> {
  const { serialCounter } = await tx.skWallet.upsert({
    where: { userId: uid },
    create: { userId: uid, serialCounter: 1 },
    update: { serialCounter: { increment: 1 } },
    select: { serialCounter: true },
  });
  return SERI_TABANI + serialCounter;
}

/**
 * Drop'ları yazar: eşyalar `SkLfkItem` (boş yuva varsa takılı; seri no +
 * sezon), gold toplamı döner. Transaction içinde; çağıran ödemeyi aynı
 * transaction'da yapar.
 */
async function droplariYaz(tx: Prisma.TransactionClient, uid: string, drops: readonly LfaDrop[], now: Date): Promise<SkLfkItem[]> {
  const yeni: SkLfkItem[] = [];
  let takili = await tx.skLfkItem.count({ where: { userId: uid, equipped: true } });
  const sezon = drops.some((d) => d.kind === 'item') ? await sezonNo(tx, now) : 1;
  for (const d of drops) {
    if (d.kind !== 'item') continue;
    const e = await tx.skLfkItem.create({
      data: {
        userId: uid,
        serial: await seriAl(tx, uid),
        season: sezon,
        baseId: d.baseId,
        rarity: d.rarity,
        roll: d.roll,
        affixId: d.affix,
        affixRoll: d.affixRoll,
        mode: MOD[LFA_BASE_BY_ID[d.baseId].mode],
        equipped: takili < LFK_YUVA,
      },
    });
    if (e.equipped) takili += 1;
    yeni.push(e);
  }
  return yeni;
}

const altin = (g: number) => Math.round(g);

// ═══ LASER ══════════════════════════════════════════════════════════════════

export interface LaserBaslangic {
  runId: string;
  seed: string;
  /** `seedHash(`${seed}:${runId}`)` — `targetCode(targetSeed, i, lit)` bununla. */
  targetSeed: number;
  rules: typeof REFLEX;
  loadout: LfkEsya[];
  startedAt: string;
  expiresAt: string;
  /** true = açık koşu geri döndü (yeni tohum verilmedi). */
  resumed: boolean;
}

function baslangicDto(r: SkLfkRun, esyalar: LfkEsya[], resumed: boolean): LaserBaslangic {
  return {
    runId: r.id,
    seed: r.seed,
    targetSeed: laserTargetSeed(r.seed, r.id),
    rules: REFLEX,
    loadout: esyalar,
    startedAt: r.startedAt.toISOString(),
    expiresAt: new Date(r.startedAt.getTime() + LASER_RUN_TTL_MS).toISOString(),
    resumed,
  };
}

async function kosuyuSurele(r: SkLfkRun, now: Date): Promise<void> {
  await prisma.skLfkRun.updateMany({
    where: { id: r.id, status: 'OPEN' },
    data: { status: 'VOID', voidReason: 'RUN_EXPIRED', finishedAt: now, resultJson: { reason: 'RUN_EXPIRED', atMs: null, detail: `not finished within ${LASER_RUN_TTL_MS} ms` } },
  });
}

export async function laserBasla(uid: string, now: Date = new Date()): Promise<LaserBaslangic> {
  await hesapVarMi(uid);
  const acik = await prisma.skLfkRun.findFirst({ where: { userId: uid, status: 'OPEN' }, orderBy: { startedAt: 'desc' } });
  if (acik) {
    if (now.getTime() - acik.startedAt.getTime() < LASER_RUN_TTL_MS) {
      const ids = goruntuOku(acik.loadoutJson).map((x) => x.id);
      const esyalar = ids.length ? await prisma.skLfkItem.findMany({ where: { id: { in: ids } } }) : [];
      const sirali = ids.map((id) => esyalar.find((e) => e.id === id)).filter((e): e is SkLfkItem => e != null);
      return baslangicDto(acik, sirali.map(esyaDto), true);
    }
    await kosuyuSurele(acik, now);
  }
  const esyalar = await takililar(prisma, uid);
  const r = await prisma.skLfkRun.create({
    data: {
      userId: uid,
      mode: 'LASER',
      seed: randomBytes(16).toString('hex'),
      startedAt: now,
      loadoutJson: goruntu(esyalar) as unknown as Prisma.InputJsonValue,
    },
  });
  return baslangicDto(r, esyalar.map(esyaDto), false);
}

export interface LaserSonucu {
  runId: string;
  status: 'DONE';
  points: number;
  quality: number;
  grade: string;
  /** Ödenen gold (tamsayı). */
  gold: number;
  runGold: number;
  pouchGold: number;
  hits: number;
  misses: number;
  wrong: number;
  maxCombo: number;
  avgReactionRatio: number;
  drops: LfaDrop[];
  items: LfkEsya[];
  finishedAt: string;
  /**
   * S5-a′: bu bitişin işlediği tek Daily Streak (CH `recordActivity`). Yalnız
   * ilk (ödenen) bitişte dolu; tekrar çağrı ve ölçülemeyen yazım null.
   */
  streak: { currentStreak: number } | null;
}

type KosuOzeti = Omit<LaserSonucu, 'runId' | 'status' | 'points' | 'quality' | 'grade' | 'gold' | 'items' | 'finishedAt' | 'streak'> & { items: string[] };

async function sonucDto(r: SkLfkRun): Promise<LaserSonucu> {
  const o = (r.resultJson ?? {}) as unknown as KosuOzeti;
  const esyalar = o.items?.length ? await prisma.skLfkItem.findMany({ where: { id: { in: o.items } } }) : [];
  return {
    runId: r.id,
    status: 'DONE',
    points: r.points ?? 0,
    quality: r.quality ?? 0,
    grade: r.grade ?? 'C',
    gold: r.gold ?? 0,
    runGold: o.runGold,
    pouchGold: o.pouchGold,
    hits: o.hits,
    misses: o.misses,
    wrong: o.wrong,
    maxCombo: o.maxCombo,
    avgReactionRatio: o.avgReactionRatio,
    drops: o.drops,
    items: (o.items ?? []).map((id) => esyalar.find((e) => e.id === id)).filter((e): e is SkLfkItem => e != null).map(esyaDto),
    finishedAt: r.finishedAt!.toISOString(),
    streak: null,
  };
}

/**
 * Tek Daily Streak — CH'nin kendi kapısı (`recordActivity(uid, 'EXECUTE')`,
 * kendi Serializable transaction'ı; forge/arcade deseni). Para yazımı çoktan
 * commit oldu; seri yazılamazsa oyun bozulmaz, `null` döner (uydurulmaz).
 */
async function seriIsle(uid: string, olay: string, refId: string): Promise<{ currentStreak: number } | null> {
  try {
    const s = await recordActivity(uid, 'EXECUTE');
    return { currentStreak: s.progress.currentStreak };
  } catch (error) {
    logger.warn('sk.lfk.streak_failed', { userId: uid, event: olay, refId, error: String((error as Error)?.message ?? error) });
    return null;
  }
}

const replayHatasi = (runId: string, o: { reason: string; atMs: number | null; detail: string }) =>
  istemciHatasi(422, 'The hit ledger does not replay', { runId, ...o }, 'LASER_REPLAY_MISMATCH');

export type LaserBitisGovdesi = { runId: string } & LaserLedger;

/**
 * Defteri yeniden oynar ve sonucu yazar. Aynı koşunun ikinci `finish`i
 * ilk sonucu döner (DONE) ya da aynı 422'yi (VOID) — ödeme bir kez.
 */
export async function laserBitir(uid: string, b: LaserBitisGovdesi, now: Date = new Date()): Promise<LaserSonucu> {
  await hesapVarMi(uid);
  const defter: LaserLedger = { hits: b.hits, misses: b.misses, powers: b.powers ?? [], endedMs: b.endedMs };
  const sonuc = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SkLfkRun" WHERE "id" = ${b.runId} FOR UPDATE`;
    const r = await tx.skLfkRun.findUnique({ where: { id: b.runId } });
    if (!r || r.userId !== uid) throw kosuYok();
    if (r.status === 'DONE') return { tur: 'eski' as const, r };
    if (r.status === 'VOID') return { tur: 'void' as const, r };

    if (now.getTime() - r.startedAt.getTime() >= LASER_RUN_TTL_MS) {
      const v = await tx.skLfkRun.update({ where: { id: r.id }, data: { status: 'VOID', voidReason: 'RUN_EXPIRED', finishedAt: now, hitsJson: defter as unknown as Prisma.InputJsonValue, resultJson: { reason: 'RUN_EXPIRED', atMs: null, detail: `not finished within ${LASER_RUN_TTL_MS} ms` } } });
      return { tur: 'void' as const, r: v };
    }

    const ilkEsya = (await tx.skLfkItem.count({ where: { userId: uid } })) === 0;
    const rep = replayLaser({
      seed: r.seed,
      runId: r.id,
      ledger: defter,
      loadout: goruntuOku(r.loadoutJson),
      forceFirstItem: ilkEsya,
      serverElapsedMs: now.getTime() - r.startedAt.getTime(),
    });
    if (!rep.ok) {
      const ozet = { reason: rep.reason, atMs: rep.atMs, detail: rep.detail };
      await tx.skLfkRun.update({
        where: { id: r.id },
        data: { status: 'VOID', voidReason: rep.reason, finishedAt: now, hitsJson: defter as unknown as Prisma.InputJsonValue },
      });
      await kesinJsonYaz(tx, 'SkLfkRun', r.id, { resultJson: ozet });
      return { tur: 'void' as const, r: await tx.skLfkRun.findUniqueOrThrow({ where: { id: r.id } }) };
    }

    const esyalar = await droplariYaz(tx, uid, rep.drops, now);
    const gold = altin(rep.gold);
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_LFK_REWARD',
      source: 'GAMEPLAY',
      deltaGold: gold,
      idempotencyKey: ODUL_ANAHTARI(r.id),
      refId: r.id,
      description: `SK LASER run ${rep.points} pts grade ${rep.grade} (${gold} gold, ${esyalar.length} item drop${esyalar.length === 1 ? '' : 's'})`,
    });
    const ozet: KosuOzeti = {
      runGold: rep.runGold,
      pouchGold: rep.pouchGold,
      hits: rep.hits,
      misses: rep.misses,
      wrong: rep.wrong,
      maxCombo: rep.maxCombo,
      avgReactionRatio: rep.avgReactionRatio,
      drops: rep.drops,
      items: esyalar.map((e) => e.id),
    };
    await tx.skLfkRun.update({
      where: { id: r.id },
      data: {
        status: 'DONE',
        finishedAt: now,
        hitsJson: defter as unknown as Prisma.InputJsonValue,
        points: rep.points,
        quality: rep.quality,
        grade: rep.grade,
        gold,
        dropItemId: esyalar[0]?.id ?? null,
      },
    });
    // Özet (`avgReactionRatio`, drop `chance/roll`) HAM `::jsonb` — Prisma Json yazımı
    // double'ı 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › B).
    await kesinJsonYaz(tx, 'SkLfkRun', r.id, { resultJson: ozet });
    return { tur: 'yeni' as const, r: await tx.skLfkRun.findUniqueOrThrow({ where: { id: r.id } }) };
  });
  if (sonuc.tur === 'void') {
    const o = (sonuc.r.resultJson ?? {}) as { reason?: string; atMs?: number | null; detail?: string };
    if (sonuc.r.voidReason === 'RUN_EXPIRED') {
      throw istemciHatasi(409, 'This LASER run expired before it was finished', { runId: sonuc.r.id }, 'RUN_EXPIRED');
    }
    throw replayHatasi(sonuc.r.id, { reason: o.reason ?? sonuc.r.voidReason ?? 'UNKNOWN', atMs: o.atMs ?? null, detail: o.detail ?? '' });
  }
  const dto = await sonucDto(sonuc.r);
  if (sonuc.tur === 'yeni') {
    logger.info('sk.lfk.laser.finished', { runId: sonuc.r.id, userId: uid, points: sonuc.r.points, grade: sonuc.r.grade, gold: sonuc.r.gold });
    dto.streak = await seriIsle(uid, 'laser.finish', sonuc.r.id);
  }
  return dto;
}

/** Worker: 10 dk'yı geçmiş açık LASER koşularını VOID eder. Dönüş: süpürülen sayı. */
export async function laserleriSurele(now: Date = new Date()): Promise<number> {
  const r = await prisma.skLfkRun.updateMany({
    where: { status: 'OPEN', startedAt: { lte: new Date(now.getTime() - LASER_RUN_TTL_MS) } },
    data: { status: 'VOID', voidReason: 'RUN_EXPIRED', finishedAt: now, resultJson: { reason: 'RUN_EXPIRED', atMs: null, detail: `not finished within ${LASER_RUN_TTL_MS} ms` } },
  });
  return r.count;
}

// ═══ LSA · ODAK SEANSI ══════════════════════════════════════════════════════

export interface OdakSeansi {
  sessionId: string;
  status: 'OPEN' | 'DONE' | 'VOID';
  market: MarketId;
  durationS: number;
  startedAt: string;
  endsAt: string;
  remainingMs: number;
  /** Bankrolun nakit kısmı (açık pozisyonların teminatı hariç), P1X. */
  bankrollP1x: number;
  stakeP1x: number;
  /** Girişte alınan batarya (S5-a′: kaldıraç × 1 gold, kesir aşağı, en az 1). */
  battery: { gold: number };
  /** S5-a′: seansa donmuş kaldıraç (kuşanılmış klavye; yoksa Standard +0 = 1,0). */
  leverage: number;
  /** S5-a′: kaldıracın geldiği `SkKeyboard.id` (null = varsayılan yuva). */
  keyboardId: string | null;
  loadout: LfkEsya[];
  powers: FocusPower[];
  /**
   * Seansın AÇIK pozisyonu (web W8, 2026-10-02): terminalin `PositionDTO`su
   * (düello/royale `you.position` ile aynı biçim); `leverage` seansa donmuş
   * kaldıraç (`odakKaldiraci`), `keyboard` seansın klavyesi. Açık yoksa ya da
   * seans bittiyse null.
   */
  position: OdakPozisyonu | null;
  /** Yalnız DONE/VOID. */
  result: {
    points: number;
    grade: string;
    gold: number;
    equityEndP1x: number;
    pnlPct: number;
    trades: number;
    wins: number;
    maxCombo: number;
    drops: LfaDrop[];
    items: LfkEsya[];
    voidReason: string | null;
  } | null;
}

type OdakPozisyonu = Extract<ReturnType<typeof pozisyonDto>, { rulesVersion: 'SK_1' }>;

/**
 * Odak seansının açık pozisyonu. Satır terminalin maç dalının yazdığı satırdır
 * (`matchContext: 'FOCUS'`, `matchId` = seans; maç başına tek açık). Pozisyon
 * varsayılan yuvada açılır (maç bankrolu, klavyenin maç dışı yuvasını doldurmaz)
 * → `pozisyonDto`nun `keyboard`u Standard +0 derdi; burada seansa DONMUŞ klavye
 * yazılır (`mac.klavye.macPozisyonKlavyesi`, düello/royale ile tek kural; seans klavyesizse varsayılan yuva).
 */
async function odakPozisyonu(s: SkFocusSession, now: Date): Promise<OdakPozisyonu | null> {
  if (s.status !== 'OPEN') return null;
  const r = await prisma.activeMission.findFirst({
    where: { userId: s.userId, matchContext: 'FOCUS', matchId: s.id, status: 'OPEN' },
    orderBy: { openedAt: 'asc' },
  });
  if (!r) return null;
  const d = pozisyonDto(r, now.getTime());
  if (d.rulesVersion !== 'SK_1') return null; // maç satırı hep SK_1 (1.3 satırı maça bağlanmaz)
  return { ...d, keyboard: await macPozisyonKlavyesi(s.keyboardId) };
}

type OdakOzeti = { trades: number; wins: number; maxCombo: number; pnlUsd: number; runGold: number; pouchGold: number; drops: LfaDrop[]; items: string[]; steps: unknown[] };

async function odakDto(s: SkFocusSession, now: Date): Promise<OdakSeansi> {
  const gor = goruntuOku(s.loadoutJson);
  const o = (s.resultJson ?? null) as unknown as OdakOzeti | null;
  const ids = [...gor.map((x) => x.id), ...(o?.items ?? [])];
  const esyalar = ids.length ? await prisma.skLfkItem.findMany({ where: { id: { in: ids } } }) : [];
  const bul = (id: string) => esyalar.find((e) => e.id === id);
  return {
    sessionId: s.id,
    status: s.status as OdakSeansi['status'],
    market: s.market as MarketId,
    durationS: s.durationS,
    startedAt: s.startedAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    remainingMs: s.status === 'OPEN' ? Math.max(0, s.endsAt.getTime() - now.getTime()) : 0,
    bankrollP1x: await odakNakdi(s),
    stakeP1x: ODAK_BANKROL_P1X,
    battery: { gold: s.batteryGold },
    leverage: Number(s.leverage),
    keyboardId: s.keyboardId,
    loadout: gor.map((x) => bul(x.id)).filter((e): e is SkLfkItem => e != null).map(esyaDto),
    powers: Array.isArray(s.powersJson) ? (s.powersJson as unknown as FocusPower[]) : [],
    position: await odakPozisyonu(s, now),
    result:
      s.status === 'OPEN'
        ? null
        : {
            points: s.points ?? 0,
            grade: s.grade ?? 'C',
            gold: s.gold ?? 0,
            equityEndP1x: Number(s.equityEndP1x ?? 0),
            pnlPct: Number(s.pnlPct ?? 0),
            trades: o?.trades ?? 0,
            wins: o?.wins ?? 0,
            maxCombo: o?.maxCombo ?? 0,
            drops: o?.drops ?? [],
            items: (o?.items ?? []).map(bul).filter((e): e is SkLfkItem => e != null).map(esyaDto),
            voidReason: s.voidReason,
          },
  };
}

export type OdakBaslatGovdesi = { durationS: number; market: MarketId; clientKey?: string };

export async function odakBasla(
  uid: string,
  b: OdakBaslatGovdesi,
  kaynak: TerminalFiyatKaynagi,
  now: Date = new Date(),
): Promise<{ yeni: boolean; dto: OdakSeansi; streak: { currentStreak: number } | null }> {
  await hesapVarMi(uid);
  if (!FOCUS_DURATIONS_S.includes(b.durationS)) throw new HttpError(400, `durationS must be one of ${FOCUS_DURATIONS_S.join(', ')}`, { field: 'durationS' });
  const market = MARKET_BY_ID[b.market];
  if (!market) throw new HttpError(400, 'market is not a terminal market', { field: 'market' });
  if (b.clientKey) {
    const onceki = await prisma.skFocusSession.findUnique({ where: { userId_clientKey: { userId: uid, clientKey: b.clientKey } } });
    if (onceki) return { yeni: false, dto: await odakDto(onceki, now), streak: null };
  }
  const f = await kaynak.olc(market.id, now.getTime());
  if (!f) throw istemciHatasi(409, `Live ${market.id} price is not available`, { market: market.id }, 'MARKET_OFFLINE');
  // S5-a′: kaldıraç + batarya kuşanılmış klavyeden (prototip `startFocus`); seansa donar.
  const klavye = await odakKlavyesi(uid, now);
  const gold = klavye.battery.gold;
  const id = `focus_${randomBytes(12).toString('hex')}`;

  let s: SkFocusSession;
  try {
    s = await prisma.$transaction(async (tx) => {
      // Para yolunun kilidi (terminal emsali): aynı oyuncunun başlatmaları sıraya girer.
      await tx.$queryRaw`SELECT 1 FROM "MemoryCore" WHERE "userId" = ${uid} FOR UPDATE`;
      const acik = await tx.skFocusSession.findFirst({ where: { userId: uid, status: 'OPEN' }, select: { id: true } });
      if (acik) throw istemciHatasi(409, 'A focus session is already running', { sessionId: acik.id }, 'FOCUS_OPEN');
      try {
        await consumeUserItemByCode(tx, uid, 'GOLD', gold);
      } catch (e) {
        if (e instanceof HttpError && (e.code === 'INSUFFICIENT_GOLD' || e.statusCode === 404)) {
          throw istemciHatasi(409, `Not enough gold to load the battery (${gold})`, { gold }, 'NO_BATTERY');
        }
        throw e;
      }
      try {
        await applyMutationTx(tx, {
          userId: uid,
          kind: 'SK_FOCUS_STAKE',
          source: 'GAMEPLAY',
          deltaP1x: -ODAK_BANKROL_P1X,
          idempotencyKey: ODAK_STAKE_ANAHTARI(id),
          refId: id,
          pool: 'MAIN',
          description: `SK focus session ${market.id} ${b.durationS}s stake $${FOCUS_STAKE_USD} ${klavye.leverage}x (battery ${gold} gold)`,
        });
      } catch (e) {
        if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') {
          throw istemciHatasi(409, `A focus session needs ${sanalDolarMetni(usdToP1x(FOCUS_STAKE_USD), 'en')} in the wallet`, { stakeUsd: FOCUS_STAKE_USD }, 'NO_FUNDS');
        }
        throw e;
      }
      const esyalar = await takililar(tx, uid);
      return tx.skFocusSession.create({
        data: {
          id,
          userId: uid,
          durationS: b.durationS,
          market: market.id,
          bankrollP1x: ODAK_BANKROL_P1X,
          startedAt: now,
          endsAt: new Date(now.getTime() + b.durationS * 1_000),
          clientKey: b.clientKey ?? null,
          loadoutJson: goruntu(esyalar) as unknown as Prisma.InputJsonValue,
          powersJson: [],
          leverage: new Prisma.Decimal(klavye.leverage.toFixed(1)),
          batteryGold: gold,
          keyboardId: klavye.keyboardId,
        },
      });
    });
  } catch (e) {
    if (b.clientKey && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const kazanan = await prisma.skFocusSession.findUnique({ where: { userId_clientKey: { userId: uid, clientKey: b.clientKey } } });
      if (kazanan) return { yeni: false, dto: await odakDto(kazanan, now), streak: null };
    }
    throw e;
  }
  // Tek Daily Streak: prototip `startFocus` → `markStreak(now)` (seans BAŞLANGICI).
  const streak = await seriIsle(uid, 'focus.start', s.id);
  return { yeni: true, dto: await odakDto(s, now), streak };
}

/** Lock-on ya da Lucky Strike: seansta eşya başına bir kez, sunucu saatiyle yazılır. */
export async function odakGucu(uid: string, sessionId: string, itemId: string, now: Date = new Date()): Promise<OdakSeansi> {
  await hesapVarMi(uid);
  const s = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SkFocusSession" WHERE "id" = ${sessionId} FOR UPDATE`;
    const s0 = await tx.skFocusSession.findUnique({ where: { id: sessionId } });
    if (!s0 || s0.userId !== uid) throw seansYok();
    if (s0.status !== 'OPEN' || now >= s0.endsAt) throw new HttpError(409, 'This focus session has ended', { sessionId }, 'SESSION_ENDED');
    const it = goruntuOku(s0.loadoutJson).find((x) => x.id === itemId);
    if (!it) throw new HttpError(422, 'That item was not equipped when the session began', { itemId }, 'ITEM_NOT_IN_LOADOUT');
    if (!focusPowerAllowed(it)) throw new HttpError(422, 'Only Lock-on and Lucky Strike work in a focus session', { itemId }, 'POWER_NOT_FOCUS');
    const guc = Array.isArray(s0.powersJson) ? (s0.powersJson as unknown as FocusPower[]) : [];
    if (guc.some((p) => p.itemId === itemId)) throw new HttpError(409, 'This power was already used in this session', { itemId }, 'POWER_USED');
    return tx.skFocusSession.update({ where: { id: sessionId }, data: { powersJson: [...guc, { itemId, at: now.getTime() }] as unknown as Prisma.InputJsonValue } });
  });
  return odakDto(s, now);
}

/** GET: seansın hâli; vadesi geldiyse tembel bitirir (worker yedeği). */
export async function odakDurumu(uid: string, sessionId: string, kopru: OdakTerminalKoprusu, now: Date = new Date()): Promise<OdakSeansi> {
  await hesapVarMi(uid);
  let s = await prisma.skFocusSession.findUnique({ where: { id: sessionId } });
  if (!s || s.userId !== uid) throw seansYok();
  if (s.status === 'OPEN' && now >= s.endsAt) {
    await odakBitir(s.id, kopru, now);
    s = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: sessionId } });
  }
  return odakDto(s, now);
}

/**
 * LSA erken bitiş (bulgu I5-b; prototip `FocusSession.tsx` "End session" →
 * `store.ts` `finishFocus`). Vade bitişinin AYNI yolu (`odakBitir`, `erken`):
 * açıklar terminalin tek kapanış yolundan gerçek ücretle kapanır (KARAR 10),
 * not/puan/gold `focusResult`. Prototipte erken bitişin puana ayrı etkisi
 * YOK — aynı `finishFocus`; kapanış nedeni yalnız 'manual' etiketidir.
 * Bitiş anı `endsAt`e yazılır (prototip `run.at = now`; kurul penceresi ve
 * son koşular gerçek bitiş anını okur). DONE/VOID seans aynen döner
 * (idempotent); açık pozisyon var ve fiyat yoksa seans değişmez → 409
 * `MARKET_OFFLINE` (prototip: `f.position && !q` → bitirmez).
 */
export async function odakErkenBitir(uid: string, sessionId: string, kopru: OdakTerminalKoprusu, now: Date = new Date()): Promise<OdakSeansi> {
  await hesapVarMi(uid);
  const s0 = await prisma.skFocusSession.findUnique({ where: { id: sessionId } });
  if (!s0 || s0.userId !== uid) throw seansYok();
  if (s0.status === 'OPEN') await odakBitir(s0.id, kopru, now, { erken: true });
  const s = await prisma.skFocusSession.findUniqueOrThrow({ where: { id: sessionId } });
  if (s.status === 'OPEN') {
    throw istemciHatasi(409, `Live ${s.market} price is not available to close the open position`, { market: s.market, sessionId }, 'MARKET_OFFLINE');
  }
  return odakDto(s, now);
}

/**
 * Seansı bitirmeyi dener. Dönüş: 'DONE' · 'VOID' · null (bitmedi: vade
 * gelmedi, ya da fiyat yok ve 60 s bekleme sürüyor). `erken`: oyuncu vadeden
 * önce bitirir (`odakErkenBitir`) — vade kapısı atlanır, `endsAt` bitiş anı olur.
 */
export async function odakBitir(sessionId: string, kopru: OdakTerminalKoprusu, now: Date = new Date(), secenek: { erken?: boolean } = {}): Promise<'DONE' | 'VOID' | null> {
  const s0 = await prisma.skFocusSession.findUnique({ where: { id: sessionId } });
  if (!s0 || s0.status !== 'OPEN') return null;
  const erken = secenek.erken === true && now < s0.endsAt;
  let vade = erken || now >= s0.endsAt;
  if (!vade) {
    const eq = await kopru.equityP1x(s0, now);
    vade = eq != null && eq < usdToP1x(FOCUS_MIN_EQUITY_USD);
    if (!vade) return null;
  }
  // Yarış onarımı (2026-09-30): köprü açıkları kapattıktan sonra, sonuç kilidinden önce
  // gelen emir yeni açık doğurabilir. Kilidin altında açık (ya da köprünün okumadığı
  // kapanış) varsa sonuç yazılmaz; açıklar yeniden kapatılır (`MAC_BITIS_DENEME`).
  let islemler: FocusTrade[] = [];
  const kapatVeOku = async (): Promise<boolean> => {
    if (!(await kopru.acikKapat(s0, now))) return false;
    islemler = await kopru.kapanmislar(sessionId);
    return true;
  };
  const yaz = () => prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SkFocusSession" WHERE "id" = ${sessionId} FOR UPDATE`;
    const s = await tx.skFocusSession.findUniqueOrThrow({ where: { id: sessionId } });
    if (s.status !== 'OPEN') return null;
    await acikKaldiysaDur(tx, sessionId);
    const kapali = await tx.activeMission.count({ where: { matchContext: 'FOCUS', matchId: sessionId, status: 'CLOSED', rulesVersion: 'SK_1' } });
    if (kapali !== islemler.length) throw new AcikPozisyonKaldi();
    // Bitiş nakdi = giriş bankrolü − Σ teminat + Σ kapanış ödemesi (açıklar köprüde kapandı).
    const bankrol = await odakNakdi(s, tx);
    const res = focusResult({
      seed: s.id,
      sessionId: s.id,
      stakeUsd: FOCUS_STAKE_USD,
      equityEndUsd: p1xToUsd(bankrol),
      trades: islemler,
      powers: Array.isArray(s.powersJson) ? (s.powersJson as unknown as FocusPower[]) : [],
      loadout: goruntuOku(s.loadoutJson) as FocusLoadoutItem[],
    });
    const esyalar = await droplariYaz(tx, s.userId, res.drops, now);
    const gold = altin(res.gold);
    await applyMutationTx(tx, {
      userId: s.userId,
      kind: 'SK_FOCUS_PAYOUT',
      source: 'GAMEPLAY',
      deltaP1x: Math.max(0, bankrol),
      deltaGold: gold,
      idempotencyKey: ODAK_ODEME_ANAHTARI(s.id),
      refId: s.id,
      pool: 'MAIN',
      description: `SK focus session ${s.market} end: stake ${bankrol} P1X back, ${res.points} pts grade ${res.grade} (${gold} gold)`,
    });
    const ozet: OdakOzeti = {
      trades: res.trades,
      wins: res.wins,
      maxCombo: res.maxCombo,
      pnlUsd: res.pnlUsd,
      runGold: res.runGold,
      pouchGold: res.pouchGold,
      drops: res.drops,
      items: esyalar.map((e) => e.id),
      steps: res.steps,
    };
    await tx.skFocusSession.update({
      where: { id: s.id },
      data: {
        status: 'DONE',
        ...(erken && now < s.endsAt ? { endsAt: now } : {}),
        equityEndP1x: bankrol,
        pnlPct: new Prisma.Decimal(res.pnlPct.toFixed(6)),
        points: res.points,
        grade: res.grade,
        gold,
        dropItemId: esyalar[0]?.id ?? null,
      },
    });
    // Özet (`pnlUsd`, `steps[].pnlNetUsd`) HAM `::jsonb` (DENETIM-PRISMA-JSON-2026-10-02 › B).
    await kesinJsonYaz(tx, 'SkFocusSession', s.id, { resultJson: ozet });
    return tx.skFocusSession.findUniqueOrThrow({ where: { id: s.id } });
  });

  let sonuc: Awaited<ReturnType<typeof yaz>> = null;
  for (let deneme = 1; ; deneme++) {
    if (!(await kapatVeOku())) {
      if (now.getTime() < s0.endsAt.getTime() + FOCUS_OFFLINE_VOID_MS) return null;
      await kopru.acikIptal(s0, now);
      return odakIptal(sessionId, now);
    }
    try {
      sonuc = await yaz();
      break;
    } catch (e) {
      if (!(e instanceof AcikPozisyonKaldi)) throw e;
      if (deneme >= MAC_BITIS_DENEME) throw macMesgul(sessionId);
    }
  }
  if (!sonuc) return null;
  logger.info('sk.lfk.focus.finished', { sessionId, userId: sonuc.userId, points: sonuc.points, grade: sonuc.grade, gold: sonuc.gold });
  await skDegisti('sk:lfk', { matchId: sessionId, kind: 'ended' }, { room: skOdasi(sessionId), to: [sonuc.userId] }, now);
  return 'DONE';
}

/**
 * Fiyat ≥ 60 s yok: sonuç uydurulmaz — giriş bankrolü + batarya iade, puan yok
 * (S5-c VOID emsali `iadeEt`: kapanmış işlemlerin kârı/zararı sayılmaz; açıklar
 * arena worker'ın VOID süpürmesinde ödemesiz kapanır).
 */
async function odakIptal(sessionId: string, now: Date): Promise<'VOID' | null> {
  const s1 = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SkFocusSession" WHERE "id" = ${sessionId} FOR UPDATE`;
    const s = await tx.skFocusSession.findUniqueOrThrow({ where: { id: sessionId } });
    if (s.status !== 'OPEN') return null;
    const bankrol = Number(s.bankrollP1x);
    const battery = s.batteryGold; // S5-a′: girişte ALINAN batarya (kaldıraçla)
    await applyMutationTx(tx, {
      userId: s.userId,
      kind: 'SK_FOCUS_PAYOUT',
      source: 'GAMEPLAY',
      deltaP1x: Math.max(0, bankrol),
      deltaGold: battery,
      idempotencyKey: ODAK_ODEME_ANAHTARI(s.id),
      refId: s.id,
      pool: 'MAIN',
      description: `SK focus session ${s.market} VOID (no live price for ${FOCUS_OFFLINE_VOID_MS / 1_000}s): stake ${bankrol} P1X + battery ${battery} gold back`,
    });
    await tx.skFocusSession.update({
      where: { id: s.id },
      data: { status: 'VOID', voidReason: 'MARKET_OFFLINE', equityEndP1x: bankrol, gold: 0 },
    });
    await kesinJsonYaz(tx, 'SkFocusSession', s.id, { resultJson: { reason: 'MARKET_OFFLINE', refundedBatteryGold: battery } });
    return tx.skFocusSession.findUniqueOrThrow({ where: { id: s.id } });
  });
  if (!s1) return null;
  logger.warn('sk.lfk.focus.void', { sessionId, userId: s1.userId, reason: 'MARKET_OFFLINE' });
  await skDegisti('sk:lfk', { matchId: sessionId, kind: 'ended' }, { room: skOdasi(sessionId), to: [s1.userId] }, now);
  return 'VOID';
}

/** Worker: açık seansların hepsini dener (vade ya da equity < 1 $). Dönüş: biten sayı. */
export async function odaklariIsle(kopru: OdakTerminalKoprusu, now: Date = new Date()): Promise<number> {
  const aciklar = await prisma.skFocusSession.findMany({ where: { status: 'OPEN' }, select: { id: true } });
  let biten = 0;
  for (const { id } of aciklar) {
    try {
      if (await odakBitir(id, kopru, now)) biten += 1;
    } catch (error) {
      logger.error('sk.lfk.focus.finish_failed', { sessionId: id, error: String((error as Error)?.message ?? error), code: (error as HttpError)?.code });
    }
  }
  return biten;
}

// ═══ EŞYALAR · /me ══════════════════════════════════════════════════════════

export async function esyaTak(uid: string, itemId: string, tak: boolean): Promise<{ item: LfkEsya; loadout: LfkEsya[] }> {
  await hesapVarMi(uid);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SkLfkItem" WHERE "userId" = ${uid} FOR UPDATE`;
    const e = await tx.skLfkItem.findUnique({ where: { id: itemId } });
    if (!e || e.userId !== uid) throw esyaYok();
    if (e.equipped === tak) return;
    if (tak && (await tx.skLfkItem.count({ where: { userId: uid, equipped: true } })) >= LFK_YUVA) {
      throw istemciHatasi(409, `All ${LFK_YUVA} slots are full — take an item off first`, { slots: LFK_YUVA }, 'LOADOUT_FULL');
    }
    await tx.skLfkItem.update({ where: { id: itemId }, data: { equipped: tak } });
  });
  const [e, takili] = await Promise.all([prisma.skLfkItem.findUniqueOrThrow({ where: { id: itemId } }), takililar(prisma, uid)]);
  return { item: esyaDto(e), loadout: takili.map(esyaDto) };
}

// ═══ DEMİRCİ · `+` ve REFORGE (S5-a′) ═══════════════════════════════════════

export type AtisYuzeyi = ReturnType<typeof atisDTO>;

export interface DemirciSonucu {
  attemptId: string;
  action: 'plus' | 'reforge';
  /** `+`: zar eşiğin altına düştü mü · reforge: her zaman true (eşya yeni ikincil gücü aldı). */
  success: boolean;
  costGold: number;
  /** `+`: eşik (bps) · reforge: null. */
  chanceBps: number | null;
  /** Atışlar, sırayla (`+` 1 · reforge 2). `serverSeed` yalnız tohum açığa çıktıysa dolu. */
  rolls: AtisYuzeyi[];
  /** Sıradaki atışın taahhüdü (dönüş olduysa YENİ tohumun hash'i). */
  seed: { hash: string; rotated: boolean };
  item: LfkEsya;
  createdAt: string;
}

type EsyaHali = { plus: number; affix: string; affixRoll: number; reforges: number };
const hal = (e: SkLfkItem): EsyaHali => ({ plus: e.plus, affix: e.affixId, affixRoll: e.affixRoll, reforges: e.reforges });

const ISLEM: Record<'plus' | 'reforge', { action: 'PLUS' | 'REFORGE'; purpose: SkRollPurpose }> = {
  plus: { action: 'PLUS', purpose: SkRollPurpose.LFK_PLUS },
  reforge: { action: 'REFORGE', purpose: SkRollPurpose.LFK_REFORGE },
};

function tekrarDenemesi(l: SkLfkForgeLog, itemId: string, is: 'plus' | 'reforge'): DemirciSonucu {
  if (l.itemId !== itemId || l.action !== ISLEM[is].action) {
    throw istemciHatasi(409, 'This attemptId belongs to another attempt', { attemptId: l.attemptId }, 'ATTEMPT_ID_REUSED');
  }
  return l.resultJson as unknown as DemirciSonucu;
}

/**
 * `POST /sk/lfk/items/:id/{plus,reforge}` — prototip `plusLfa` / `reforgeLfa`
 * (`store.ts` 1637-1673) sunucuda, M2'nin doğrulanabilir zarıyla:
 *  · `+`: bedel `plusCostGold(plus)`, tek atış; `bps < plusChanceBps(plus)` ⇒
 *    +1. Başarısızlıkta eşya OLDUĞU GİBİ kalır (yanmaz); bedel gider. +10'da 409 `MAX_PLUS`.
 *  · reforge: bedel `reforgeCostGold(rarity)`, iki atış `reforgeAffix(a, b)` →
 *    yeni ikincil güç + aralıktaki yeri; `reforges` +1. Eşya yanmaz.
 *  · Tek transaction: kilit → gold (`consumeUserItemByCode`, yetmezse 402
 *    `NO_GOLD`) → bedelin izi (`SK_LFK_FORGE_COST`) → zar (`SkRoll`) → eşya →
 *    adalet kaydı (`SkLfkForgeLog`). Biri düşerse hepsi geri sarılır.
 *  · İdempotent: `attemptId` (istemci) aynıysa aynı cevap, ikinci bedel yok;
 *    başka bir deneme için yeniden kullanılırsa 409 `ATTEMPT_ID_REUSED`.
 *    Kimlik gelmezse sunucu üretir (ağ tekrarı o zaman ikinci denemedir).
 *  · Yarış: oyuncuya özel `sk-lfk-forge:` kilidi ilk iş; sıra hep
 *    demirci → zar (`zarAt` kendi `sk-zar:` kilidini alır), forge ile aynı.
 */
export async function esyaDemirci(
  uid: string,
  itemId: string,
  is: 'plus' | 'reforge',
  girdi: { attemptId?: string | null } = {},
  now: Date = new Date(),
): Promise<{ yeni: boolean; sonuc: DemirciSonucu }> {
  const attemptId = girdi.attemptId ?? `lfk_${randomBytes(12).toString('hex')}`;
  if (!DENEME_DESENI.test(attemptId)) {
    throw new HttpError(400, 'attemptId must be 8 to 64 letters, digits, - or _', { field: 'attemptId' }, 'INVALID_ATTEMPT_ID');
  }
  await hesapVarMi(uid);
  const onceki = await prisma.skLfkForgeLog.findUnique({ where: { userId_attemptId: { userId: uid, attemptId } } });
  if (onceki) return { yeni: false, sonuc: tekrarDenemesi(onceki, itemId, is) };

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-lfk-forge:${uid}`}::text))`;
      const yarisan = await tx.skLfkForgeLog.findUnique({ where: { userId_attemptId: { userId: uid, attemptId } } });
      if (yarisan) return { yeni: false, sonuc: tekrarDenemesi(yarisan, itemId, is) };

      const e = await tx.skLfkItem.findUnique({ where: { id: itemId } });
      if (!e || e.userId !== uid) throw esyaYok();
      if (is === 'plus' && e.plus >= LFA_MAX_PLUS) {
        throw istemciHatasi(409, `This item is already at +${LFA_MAX_PLUS}`, { plus: e.plus, maxPlus: LFA_MAX_PLUS }, 'MAX_PLUS');
      }
      const costGold = is === 'plus' ? plusCostGold(e.plus) : reforgeCostGold(e.rarity as Rarity);
      const chanceBps = is === 'plus' ? plusChanceBps(e.plus) : null;

      await consumeUserItemByCode(tx, uid, 'GOLD', costGold);
      const gecit = await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_LFK_FORGE_COST',
        source: 'GAMEPLAY',
        deltaGold: 0,
        // Harcanan gold iz için (negatif miktar grant DEĞİL; düşüm yukarıda).
        items: [{ itemCode: 'GOLD', quantity: -costGold }],
        idempotencyKey: DEMIRCI_ANAHTARI(uid, attemptId),
        refId: e.id,
        description: `SK LFK ${is} ${e.baseId} +${e.plus} (${costGold} gold)`,
      });
      if (gecit.replayed) {
        throw new HttpError(409, 'Attempt cost already claimed', { attemptId }, 'ECONOMY_CLAIM_LOST');
      }

      const once = hal(e);
      const atislar: AtisSonucu[] = [];
      const at = async () => {
        const a = await zarAt(tx, uid, { purpose: ISLEM[is].purpose, refId: attemptId, now });
        atislar.push(a);
        return a.bps;
      };
      let success: boolean;
      let sonra: SkLfkItem;
      if (is === 'plus') {
        success = (await at()) < (chanceBps as number);
        sonra = success ? await tx.skLfkItem.update({ where: { id: e.id }, data: { plus: e.plus + 1 } }) : e; // eşya YANMAZ
      } else {
        const next = reforgeAffix(await at(), await at());
        success = true;
        sonra = await tx.skLfkItem.update({
          where: { id: e.id },
          data: { affixId: next.affix, affixRoll: next.affixRoll, reforges: e.reforges + 1 },
        });
      }

      const tohumlar = await tx.skSeed.findMany({ where: { id: { in: [...new Set(atislar.map((a) => a.seedId))] } } });
      const tohum = (id: string) => tohumlar.find((t) => t.id === id)!;
      const son = atislar[atislar.length - 1]!;
      const sonuc: DemirciSonucu = {
        attemptId,
        action: is,
        success,
        costGold,
        chanceBps,
        rolls: atislar.map((a) => atisDTO(a, tohum(a.seedId))),
        seed: { hash: son.nextSeedHash, rotated: atislar.some((a) => a.rotated) },
        item: esyaDto(sonra),
        createdAt: now.toISOString(),
      };
      const log = await tx.skLfkForgeLog.create({
        data: {
          userId: uid,
          itemId: e.id,
          attemptId,
          action: ISLEM[is].action,
          costGold,
          chanceBps,
          success,
          beforeJson: {},
          afterJson: {},
          rollIds: atislar.map((a) => a.rollId),
          resultJson: {},
          createdAt: now,
        },
        select: { id: true },
      });
      // Adillik defteri (`affixRoll = rollBps/9999`) HAM `::jsonb` — Prisma Json yazımı
      // double'ı 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › B). Aynı transaction.
      await kesinJsonYaz(tx, 'SkLfkForgeLog', log.id, { beforeJson: once, afterJson: hal(sonra), resultJson: sonuc });
      logger.info('sk.lfk.forge', { userId: uid, itemId: e.id, action: is, success, costGold, attemptId });
      return { yeni: true, sonuc };
    });
  } catch (err) {
    if (err instanceof HttpError && err.code === 'INSUFFICIENT_GOLD') {
      const e = await prisma.skLfkItem.findUnique({ where: { id: itemId } });
      const costGold = e ? (is === 'plus' ? plusCostGold(e.plus) : reforgeCostGold(e.rarity as Rarity)) : null;
      throw istemciHatasi(402, `Not enough gold (${costGold ?? '?'})`, { costGold, action: is }, 'NO_GOLD');
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const kazanan = await prisma.skLfkForgeLog.findUnique({ where: { userId_attemptId: { userId: uid, attemptId } } });
      if (kazanan) return { yeni: false, sonuc: tekrarDenemesi(kazanan, itemId, is) };
    }
    throw err;
  }
}

/** Bir eşyanın demirci geçmişi (yeniden eskiye, en çok 20) — adalet kaydının okunuşu. */
export async function esyaDemirciDefteri(uid: string, itemId: string): Promise<DemirciSonucu[]> {
  await hesapVarMi(uid);
  const e = await prisma.skLfkItem.findUnique({ where: { id: itemId }, select: { userId: true } });
  if (!e || e.userId !== uid) throw esyaYok();
  const satirlar = await prisma.skLfkForgeLog.findMany({ where: { userId: uid, itemId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20 });
  // Atış yüzeyi tazelenir: o günden beri açığa çıkan tohumun `serverSeed`i artık görünür.
  const rollIds = satirlar.flatMap((l) => l.rollIds);
  const atislar = rollIds.length ? await prisma.skRoll.findMany({ where: { id: { in: rollIds } }, include: { seed: true } }) : [];
  return satirlar.map((l) => {
    const r = l.resultJson as unknown as DemirciSonucu;
    const tazeler = l.rollIds.map((id) => atislar.find((a) => a.id === id)).filter((a): a is (typeof atislar)[number] => a != null);
    return { ...r, rolls: tazeler.length === l.rollIds.length ? tazeler.map((a) => atisDTO(a, a.seed)) : r.rolls };
  });
}

export interface LfkKosuOzeti {
  kind: 'laser' | 'focus';
  id: string;
  status: 'DONE' | 'VOID';
  at: string;
  points: number | null;
  grade: string | null;
  gold: number | null;
  maxCombo: number | null;
  hits: number | null;
  misses: number | null;
  drops: number | null;
  market: string | null;
  pnlPct: number | null;
  voidReason: string | null;
}

export interface LfkBen {
  items: LfkEsya[];
  loadout: LfkEsya[];
  slots: number;
  runs: LfkKosuOzeti[];
  openRun: { runId: string; startedAt: string; expiresAt: string } | null;
  openFocus: OdakSeansi | null;
  /** Satırlar `board.reader` `LfkBoardRow`; S5-a′: `tier`/`plus` kuşanılmış klavyeden (yoksa Standard +0). */
  board: { windowStart: string; rows: LfkBoardRow[]; you: LfkBoardRow | null; total: number };
  /**
   * S5-a′: demirci açık (M2 zarı). `seed` = sıradaki atışın taahhüdü (hash,
   * atıştan ÖNCE yüzeyde), `clientSeed` oyuncunun tohumu. `code`/`requires`
   * yalnız kapalıyken doluydu (geriye uyum: alan kalır, null).
   */
  forge: { open: true; code: null; requires: null; seed: { hash: string; nonceCount: number; rotateAt: number }; clientSeed: string };
  /** S5-a′: sıradaki LSA seansının klavyesi, kaldıracı ve bataryası (prototip başlatma kartı). */
  focusKeyboard: OdakKlavyesi;
}

const gunBasi = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export async function ben(uid: string, now: Date = new Date()): Promise<LfkBen> {
  await hesapVarMi(uid);
  const dayStart = gunBasi(now);
  const [esyalar, takili, laser, odak, acikKosu, acikOdak, kurul, zar, odakKlavye] = await Promise.all([
    prisma.skLfkItem.findMany({ where: { userId: uid }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
    takililar(prisma, uid),
    prisma.skLfkRun.findMany({ where: { userId: uid, status: { in: ['DONE', 'VOID'] } }, orderBy: { finishedAt: 'desc' }, take: LFK_SON_KOSU }),
    prisma.skFocusSession.findMany({ where: { userId: uid, status: { in: ['DONE', 'VOID'] } }, orderBy: { endsAt: 'desc' }, take: LFK_SON_KOSU }),
    prisma.skLfkRun.findFirst({ where: { userId: uid, status: 'OPEN', startedAt: { gt: new Date(now.getTime() - LASER_RUN_TTL_MS) } }, orderBy: { startedAt: 'desc' } }),
    prisma.skFocusSession.findFirst({ where: { userId: uid, status: 'OPEN' } }),
    lfkBoard({ dayStart, now, viewerId: uid }),
    tohumDurumu(uid),
    odakKlavyesi(uid, now),
  ]);
  // Kademe `lfkBoard`ın kendisinden (`kurulaKademe`); klavyesiz satır Standard +0 (prototip `kb?.tier ?? 'standard'`).
  const kademeli = (r: LfkBoardRow): LfkBoardRow => ({ ...r, tier: r.tier ?? 'standard', plus: r.plus ?? 0 });
  const kosular: LfkKosuOzeti[] = [
    ...laser.map((r): LfkKosuOzeti => {
      const o = (r.resultJson ?? {}) as Partial<KosuOzeti>;
      return {
        kind: 'laser',
        id: r.id,
        status: r.status as 'DONE' | 'VOID',
        at: (r.finishedAt ?? r.startedAt).toISOString(),
        points: r.points,
        grade: r.grade,
        gold: r.gold,
        maxCombo: o.maxCombo ?? null,
        hits: o.hits ?? null,
        misses: o.hits != null ? (o.misses ?? 0) + (o.wrong ?? 0) : null,
        drops: o.drops ? o.drops.filter((d) => d.kind !== 'none').length : null,
        market: null,
        pnlPct: null,
        voidReason: r.voidReason,
      };
    }),
    ...odak.map((s): LfkKosuOzeti => {
      const o = (s.resultJson ?? {}) as Partial<OdakOzeti>;
      return {
        kind: 'focus',
        id: s.id,
        status: s.status as 'DONE' | 'VOID',
        at: s.endsAt.toISOString(),
        points: s.points,
        grade: s.grade,
        gold: s.gold,
        maxCombo: o.maxCombo ?? null,
        hits: o.wins ?? null,
        misses: o.trades != null ? o.trades - (o.wins ?? 0) : null,
        drops: o.drops ? o.drops.filter((d) => d.kind !== 'none').length : null,
        market: s.market,
        pnlPct: s.pnlPct != null ? Number(s.pnlPct) : null,
        voidReason: s.voidReason,
      };
    }),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, LFK_SON_KOSU);
  return {
    items: esyalar.map(esyaDto),
    loadout: takili.map(esyaDto),
    slots: LFK_YUVA,
    runs: kosular,
    openRun: acikKosu
      ? { runId: acikKosu.id, startedAt: acikKosu.startedAt.toISOString(), expiresAt: new Date(acikKosu.startedAt.getTime() + LASER_RUN_TTL_MS).toISOString() }
      : null,
    openFocus: acikOdak ? await odakDto(acikOdak, now) : null,
    board: { windowStart: dayStart.toISOString(), rows: kurul.rows.map(kademeli), you: kurul.you ? kademeli(kurul.you) : null, total: kurul.total },
    forge: { open: true, code: null, requires: null, seed: zar.seed, clientSeed: zar.clientSeed },
    focusKeyboard: odakKlavye,
  };
}
