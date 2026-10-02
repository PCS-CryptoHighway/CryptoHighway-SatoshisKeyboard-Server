/**
 * SK Merge Fall — tohum + tam replay (M4 · S5-b, 2026-09-29).
 * Kaynak: `M4-MIMARI-NOTU.md` §2.2 · §3.2 · §3.5 · §4.2 · §4.5 · §9 D5.
 *
 * ═══ AKIŞ ════════════════════════════════════════════════════════════════
 *  start  — taze BTC tiki yoksa 409 `MARKET_OFFLINE` (D5: sessiz sabit hız
 *           yok). Sunucu 32 bit tohum üretir, oyunun öncesindeki 60 sn'lik
 *           BTC örneklerini `volSamplesJson`a yazar (küme 10 dk saklar; uzun
 *           oyunda baş kısım kaybolmasın) ve aynı diziyi `volSamples` olarak
 *           döner (istemci hızı ısıtır; I5-c). Oyuncunun AÇIK oyunu varsa o oyun
 *           `VOID` (`ABANDONED`) olur: aynı anda tek oyun, bırakılan oyun
 *           sonradan bitirilemez.
 *  finish — istemci YALNIZ hamle defterini yollar (`[{ i, col }]`). Sunucu
 *           `replay.rules.mfReplay` ile tahtayı baştan kurar; skor, zincir,
 *           kademe, gold, drop sunucunundur. Defter kuralı bozarsa (sıra,
 *           sütun, taşmadan sonra hamle) oyun `VOID`. Oyunun süresi sunucunun
 *           KENDİ örnekleriyle ölçülen en yavaş düşüşün izin verdiğinden
 *           uzunsa `VOID` (`TOO_SLOW` — çevrim dışı hesaplanmış defter).
 *           İkinci finish aynı sonucu döner (yeniden hesaplamaz).
 *  ödül   — `SK_MERGE_FALL_REWARD` (anahtar `sk-merge-fall-reward:<id>`),
 *           gold = `mfGold(score)` (≤ 25), 0 gold'da da yazılır: tek Daily
 *           Streak'in tetikleyicisi bu satırdır (§3.6).
 *  drop   — zarlar sunucuda (`mfDrops`, ilk drop garantisi gerçek geçmişten).
 *           S5-c' (2026-10-02): M2 kozmetik envanteri `sk`de → drop'lar
 *           ödülle AYNI transaction'da `SK_COSMETIC` olarak BASILIR
 *           (`sk-arena/m4.kozmetik`, oyun başına tek kayıt
 *           `sk-merge-fall-drops:<id>`; kozmetik = `pickCosmetic(rarity,
 *           pickBps)`, prototip `mergeFallDrop` store.ts:1829-1838). S5-b'nin
 *           `PENDING_M2` bıraktığı eski oyunlar oyuncunun ilk `GET /games`
 *           okumasında geriye dönük, aynı sonuçla basılır (idempotent).
 *           Yanıt: `drops[].cosmetic` + `dropsMinted`; `dropsGrant` alanı
 *           (iOS/web sözleşmesi) yalnız basım BEKLİYORSA dolu ("PENDING_M2"
 *           değeri tarihseldir; katalog tohumlanmamış ortamda kalır).
 *  seri   — DONE bitiş tek Daily Streak'i ilerletir (transaction sonrası,
 *           `m4.seri.seriIlerlet`; DERSLER KARAR 3). VOID ilerletmez.
 *
 * İşçi yok (§4.2): finish senkron replay.
 */
import { randomInt } from 'crypto';

import { Prisma, SkRunStatus } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import logger from '../../core/config/logger';
import { mergeFallBoard, type Board, type MergeFallBoardRow } from '../sk-arena/board.reader';
import { kurulaKademe } from '../sk-arena/kurul.kademe';
import { MF_DROP_ANAHTARI, basilanSeriler, basilmisAnahtarlar, kozmetikDto, kozmetikleriBas, type KozmetikDto } from '../sk-arena/m4.kozmetik';
import { seriIlerlet } from '../sk-arena/m4.seri';
import { MF } from '../sk-arena/merge-fall.rules';
import { pickCosmetic } from '../sk-klavye/packs.rules';
import { TIK_SAKLAMA_MS, saniyeyeIndir, type MergeFallFiyatKaynagi } from './merge-fall.fiyat';
import {
  mfDrops,
  mfGameGold,
  mfMaxDurationMs,
  mfReplay,
  mfSpeed,
  type MfDrop,
  type MfMove,
  type MfSample,
  type MfSpeed,
} from './replay.rules';

export const MF_ODUL_ANAHTARI = (gameId: string) => `sk-merge-fall-reward:${gameId}`;
/** Oyun öncesi örnek penceresi: ilk kapağın hızı son 60 sn'den (`rangePct`). */
export const ONCESI_MS = 60_000;
/** Bir defterde en çok hamle (istek gövdesi sınırı; 6×9 kutuda birleşmesiz 54 kapak taşar). */
export const EN_COK_HAMLE = 20_000;
export const MF_KAYNAK_ANAHTARI = 'market:ticks:BTC:1s';

export type MfVoidNedeni = 'ABANDONED' | 'TOO_SLOW' | 'MOVE_OUT_OF_ORDER' | 'MOVE_OUT_OF_COLUMNS' | 'MOVE_AFTER_OVERFLOW';

type OrnekKaydi = { source: string; samples: MfSample[] };

export interface MfBaslangic {
  id: string;
  seed: number;
  startedAt: string;
  cols: number;
  rows: number;
  market: 'BTC';
  price: { price: number; at: string };
  abandoned: string[];
  /**
   * Oyun öncesi 60 sn BTC örnekleri — `volSamplesJson`a yazılan dizinin
   * AYNISI (yeni hesap yok). İstemci düşüş hızını bununla ısıtır; ilk
   * dakika kendi örnekleriyle sunucudan yavaş kalıp haksız TOO_SLOW
   * riskine girmesin (bulgu I5-c). `t` ms, eskiden yeniye, saniyede bir.
   */
  volSamples: MfSample[];
}

export interface MfSonuc {
  id: string;
  status: 'DONE' | 'VOID';
  seed: number;
  startedAt: string;
  finishedAt: string;
  voidReason: MfVoidNedeni | null;
  /** VOID'de null (sayılmadı). */
  score: number | null;
  merges: number | null;
  chainMax: number | null;
  tierMax: number | null;
  pals: number | null;
  keycaps: number;
  overflow: boolean | null;
  gold: number;
  /** S5-c': her drop'un kozmetiği (seri no basıldıysa dolu). */
  drops: Array<MfDrop & { cosmetic: KozmetikDto | null }>;
  /** Yalnız basım BEKLİYORSA dolu (tarihsel değer); basıldıysa ya da drop yoksa null. */
  dropsGrant: 'PENDING_M2' | null;
  /** S5-c': drop'lar envantere basıldı mı (drop yoksa false). */
  dropsMinted: boolean;
  speed: MfSpeed;
}

export interface MfOyunOzeti {
  id: string;
  status: 'OPEN' | 'DONE' | 'VOID';
  startedAt: string;
  finishedAt: string | null;
  score: number | null;
  chainMax: number | null;
  tierMax: number | null;
  gold: number | null;
  dropTier: number | null;
  voidReason: string | null;
}

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before Merge Fall', undefined, 'ACCOUNT_REQUIRED');
}

const marketOffline = () => new HttpError(409, 'Live BTC price is not available', { market: 'BTC' }, 'MARKET_OFFLINE');

function ornekleriOku(j: Prisma.JsonValue | null): MfSample[] {
  const o = j as Partial<OrnekKaydi> | null;
  return Array.isArray(o?.samples) ? o!.samples.filter((s) => Number.isFinite(s?.t) && Number.isFinite(s?.price)) : [];
}

function hamleleriOku(j: Prisma.JsonValue | null): MfMove[] {
  return Array.isArray(j) ? (j as MfMove[]) : [];
}

// ── start ────────────────────────────────────────────────────────────────────

export async function basla(uid: string, kaynak: MergeFallFiyatKaynagi, now = new Date()): Promise<MfBaslangic> {
  await hesapVarMi(uid);
  const t = now.getTime();
  const fiyat = await kaynak.olc(t);
  if (!fiyat) throw marketOffline();
  const oncesi = await kaynak.aralik(t - ONCESI_MS, t);
  const seed = randomInt(0, 2 ** 32);

  const { oyun, birakilan } = await prisma.$transaction(async (tx) => {
    const acik = await tx.skMergeFallGame.findMany({ where: { userId: uid, status: SkRunStatus.OPEN }, select: { id: true } });
    if (acik.length) {
      await tx.skMergeFallGame.updateMany({
        where: { id: { in: acik.map((a) => a.id) }, status: SkRunStatus.OPEN },
        data: { status: SkRunStatus.VOID, voidReason: 'ABANDONED', finishedAt: now },
      });
    }
    const kayit: OrnekKaydi = { source: MF_KAYNAK_ANAHTARI, samples: oncesi };
    const oyun = await tx.skMergeFallGame.create({
      data: { userId: uid, seed: String(seed), startedAt: now, volSamplesJson: kayit as unknown as Prisma.InputJsonValue },
    });
    return { oyun, birakilan: acik.map((a) => a.id) };
  });

  return {
    id: oyun.id,
    seed,
    startedAt: oyun.startedAt.toISOString(),
    cols: MF.cols,
    rows: MF.rows,
    market: 'BTC',
    price: { price: fiyat.price, at: new Date(fiyat.at).toISOString() },
    abandoned: birakilan,
    volSamples: ornekleriOku(oyun.volSamplesJson),
  };
}

// ── finish ───────────────────────────────────────────────────────────────────

type OyunSatiri = Prisma.SkMergeFallGameGetPayload<Record<string, never>>;

type HamSonuc = Omit<MfSonuc, 'drops' | 'dropsMinted'> & { drops: MfDrop[] };

/** Drop'un kozmetik kimliği — sunucunun zarıyla (`pickBps`), prototip `mergeFallDrop`. */
const dropKozmetigi = (d: MfDrop) => pickCosmetic(d.rarity, d.pickBps).id;

/** Ham yanıta basım durumu: seri numaraları basım kaydından (sıra = drop sırası). */
async function basimli(h: HamSonuc): Promise<MfSonuc> {
  const seriler = h.drops.length ? await basilanSeriler(MF_DROP_ANAHTARI(h.id)) : null;
  const basildi = seriler != null;
  return {
    ...h,
    drops: h.drops.map((d, i) => ({ ...d, cosmetic: kozmetikDto(dropKozmetigi(d), seriler?.[i] ?? null) })),
    dropsGrant: h.drops.length && !basildi ? 'PENDING_M2' : null,
    dropsMinted: basildi,
  };
}

/** Kayıtlı oyundan yanıt — replay yeniden koşar (saf, ucuz); sayılar kayıtla aynı. */
function sonucGovdesi(g: OyunSatiri, firstDropDoneOnce: boolean): HamSonuc {
  const seed = Number(g.seed);
  const moves = hamleleriOku(g.movesJson);
  const samples = ornekleriOku(g.volSamplesJson);
  const bitis = g.finishedAt ?? g.startedAt;
  const speed = mfSpeed(samples, g.startedAt.getTime(), bitis.getTime());
  const ortak = { id: g.id, seed, startedAt: g.startedAt.toISOString(), finishedAt: bitis.toISOString(), keycaps: moves.length, speed };
  const r = mfReplay(seed, moves);
  if (g.status !== SkRunStatus.DONE || !r.ok) {
    return { ...ortak, status: 'VOID', voidReason: (g.voidReason as MfVoidNedeni | null) ?? null, score: null, merges: null, chainMax: null, tierMax: null, pals: null, overflow: null, gold: 0, drops: [], dropsGrant: null };
  }
  const drops = mfDrops({ seed: g.seed, gameId: g.id, candidates: r.dropCandidates, firstDropDone: firstDropDoneOnce });
  return {
    ...ortak,
    status: 'DONE',
    voidReason: null,
    score: r.score,
    merges: r.merges,
    chainMax: r.chainMax,
    tierMax: r.tierMax,
    pals: r.pals,
    overflow: r.overflow,
    gold: g.gold ?? 0,
    drops,
    dropsGrant: drops.length ? 'PENDING_M2' : null,
  };
}

/** Drop'ları bas (çağıranın transaction'ı). Katalog yoksa bekler; oyun düşmez. */
async function droplariBas(tx: Prisma.TransactionClient, uid: string, gameId: string, drops: readonly MfDrop[]) {
  return kozmetikleriBas(tx, {
    uid,
    anahtar: MF_DROP_ANAHTARI(gameId),
    refId: gameId,
    kozmetikIdleri: drops.map(dropKozmetigi),
    kazanim: 'EARNED_DROP',
    etiket: 'Merge Fall',
    aciklama: `SK Merge Fall ${gameId} drops: ${drops.map((d) => `#${d.index} ${d.rarity}`).join(', ')}`,
  });
}

/**
 * Geriye dönük basım (S5-b'nin `PENDING_M2` oyunları): oyuncunun DONE ve
 * drop'lu, kaydı olmayan oyunları — drop'lar bitişteki AYNI hesapla (tohum +
 * kimlik + gerçek geçmiş) yeniden çıkarılır. İdempotent; basılan oyun sayısı.
 */
export async function bekleyenDroplariBas(uid: string, limit = 50): Promise<number> {
  const oyunlar = await prisma.skMergeFallGame.findMany({
    where: { userId: uid, status: SkRunStatus.DONE, dropTier: { not: null } },
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
  });
  const basilmis = await basilmisAnahtarlar(oyunlar.map((g) => MF_DROP_ANAHTARI(g.id)));
  let basilan = 0;
  for (const g of oyunlar.filter((x) => !basilmis.has(MF_DROP_ANAHTARI(x.id))).slice(0, limit)) {
    const h = sonucGovdesi(g, await oncekiDropVarMi(uid, g));
    if (h.status !== 'DONE' || h.drops.length === 0) continue;
    const s = await prisma.$transaction((tx) => droplariBas(tx, uid, g.id, h.drops));
    if (s === 'BASILDI') basilan += 1;
    if (s === 'KATALOG_YOK') break;
  }
  return basilan;
}

/** Bu oyundan ÖNCE bitmiş bir oyunda drop çıkmış mı (prototip `firstDropDone`). */
async function oncekiDropVarMi(uid: string, g: { id: string; startedAt: Date }): Promise<boolean> {
  const n = await prisma.skMergeFallGame.count({
    where: { userId: uid, status: SkRunStatus.DONE, dropTier: { not: null }, id: { not: g.id }, startedAt: { lt: g.startedAt } },
  });
  return n > 0;
}

export async function bitir(uid: string, gameId: string, moves: MfMove[], kaynak: MergeFallFiyatKaynagi, now = new Date()): Promise<MfSonuc> {
  const g = await prisma.skMergeFallGame.findFirst({ where: { id: gameId, userId: uid } });
  if (!g) throw new HttpError(404, 'Merge Fall game not found', { gameId }, 'GAME_NOT_FOUND');
  const firstDropDone = await oncekiDropVarMi(uid, g);
  if (g.status !== SkRunStatus.OPEN) return basimli(sonucGovdesi(g, firstDropDone));

  const t = now.getTime();
  const bas = g.startedAt.getTime();
  // Kümenin sakladığı kadar (10 dk); daha eskisi başlangıçta yazılan 60 sn + ölçülemeyen boşluk.
  const pencere = await kaynak.aralik(Math.max(bas - ONCESI_MS, t - TIK_SAKLAMA_MS), t);
  const samples = saniyeyeIndir([...ornekleriOku(g.volSamplesJson), ...pencere]);
  const speed = mfSpeed(samples, bas, t);
  const seed = Number(g.seed);
  const r = mfReplay(seed, moves);

  let voidReason: MfVoidNedeni | null = null;
  if (!r.ok) voidReason = r.reason;
  else if (t - bas > mfMaxDurationMs({ keycaps: r.keycaps, pals: r.pals, speed })) voidReason = 'TOO_SLOW';

  const drops = r.ok && !voidReason ? mfDrops({ seed: g.seed, gameId: g.id, candidates: r.dropCandidates, firstDropDone }) : [];
  const gold = r.ok && !voidReason ? mfGameGold(r.score) : 0;
  const kayit: OrnekKaydi = { source: MF_KAYNAK_ANAHTARI, samples };

  const odendi = await prisma.$transaction(async (tx) => {
    const yazildi = await tx.skMergeFallGame.updateMany({
      where: { id: g.id, status: SkRunStatus.OPEN },
      data: {
        status: voidReason ? SkRunStatus.VOID : SkRunStatus.DONE,
        voidReason,
        finishedAt: now,
        movesJson: moves as unknown as Prisma.InputJsonValue,
        volSamplesJson: kayit as unknown as Prisma.InputJsonValue,
        score: r.ok && !voidReason ? r.score : null,
        chainMax: r.ok && !voidReason ? r.chainMax : null,
        tierMax: r.ok && !voidReason ? r.tierMax : null,
        gold: voidReason ? null : gold,
        dropTier: drops.length ? Math.max(...drops.map((d) => d.tier)) : null,
      },
    });
    // Yarışan ikinci finish: satır artık OPEN değil → ödül yazılmaz, kayıtlı sonuç döner.
    if (yazildi.count === 0 || voidReason || !r.ok) return false;
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_MERGE_FALL_REWARD',
      source: 'GAMEPLAY',
      deltaGold: gold,
      idempotencyKey: MF_ODUL_ANAHTARI(g.id),
      refId: g.id,
      pool: 'MAIN',
      description: `SK Merge Fall ${g.id} score ${r.score} → ${gold} gold`,
    });
    if (drops.length) await droplariBas(tx, uid, g.id, drops);
    return true;
  });
  if (odendi) await seriIlerlet(uid, MF_ODUL_ANAHTARI(g.id));

  const son = await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id: g.id } });
  return basimli(sonucGovdesi(son, firstDropDone));
}

// ── okumalar ─────────────────────────────────────────────────────────────────

export async function oyunlarim(uid: string, limit = 20): Promise<{ games: MfOyunOzeti[] }> {
  await hesapVarMi(uid);
  // S5-c': bekleyen drop'lar (S5-b `PENDING_M2`) geriye dönük basılır; okuma düşmez.
  try {
    await bekleyenDroplariBas(uid);
  } catch (error) {
    logger.warn('sk.merge_fall.cosmetic_backfill_failed', { userId: uid, error: String((error as Error)?.message ?? error).slice(0, 200) });
  }
  const n = Math.min(Math.max(1, Math.floor(limit) || 20), 50);
  const satirlar = await prisma.skMergeFallGame.findMany({ where: { userId: uid }, orderBy: [{ startedAt: 'desc' }, { id: 'desc' }], take: n });
  return {
    games: satirlar.map((g) => ({
      id: g.id,
      status: g.status,
      startedAt: g.startedAt.toISOString(),
      finishedAt: g.finishedAt?.toISOString() ?? null,
      score: g.score,
      chainMax: g.chainMax,
      tierMax: g.tierMax,
      gold: g.gold,
      dropTier: g.dropTier,
      voidReason: g.voidReason,
    })),
  };
}

/** Bugünün (UTC) kurulu — yalnız gerçek DONE oyunlar; bot yok, boşsa `{rows:[], you:null, total:0}` (D10). */
export async function kurul(uid: string, now = new Date()): Promise<Board<MergeFallBoardRow> & { dayStart: string }> {
  await hesapVarMi(uid);
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const b = await kurulaKademe(await mergeFallBoard({ dayStart, now: new Date(now.getTime() + 1), viewerId: uid, top: 20 }), now);
  return { ...b, dayStart: dayStart.toISOString() };
}
