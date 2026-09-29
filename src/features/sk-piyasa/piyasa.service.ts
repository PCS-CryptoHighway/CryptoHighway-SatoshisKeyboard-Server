/**
 * Launchpad — gerçek oyuncuların sanal token lansmanları (M3-C · S4-C, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `M3-MIMARI-NOTU.md` §4.1 sk-piyasa · §5.5 · §9 D5; DTO tablosu
 * `DURUM.md` (I4-B okur). Kural `launchpad.rules.ts` + `bonding-curve.rules.ts`
 * (saf; matematik prototiple aynı), para `sk-cekirdek/para.rules.ts`
 * (100 P1X = 1 $, h.34), ekonomi geçidi `economy.service.ts`.
 *
 *  · KALABALIK YOK. Token'ı gerçek bir oyuncu çıkarır, gerçek oyuncular alır
 *    satar; eğri fiyatını yalnız bu işlemler oynatır. Kimse yokken feed boş,
 *    tape boş, holders 0 — sayı uydurulmaz (plan §0.3, 2026-09-21 KARAR).
 *  · YENİDEN OYNATMA: her işlem `SkTokenTrade(launchId, seq)` sırasıyla
 *    yazılır; eğri durumu `egriyiOynat` ile bu sıradan yeniden kurulur ve
 *    satırdaki (`SkTokenLaunch.curve*`) ile eşit olmak zorundadır. Redis
 *    akışı `sk:token:<id>` sıcak kopyadır (WS/şerit); yoksa DB'den yeniden
 *    yazılır — sunucu yeniden başlasa da aynı eğri (plan kabulü).
 *  · PARA: alım tutarı sanal $ (kuruş hassasiyeti) → P1X düşer; satış
 *    çıktısı $ → P1X AŞAĞI yuvarlanır (kasa asla fazla ödemez). Ücret %1
 *    (anti-sniper dakikasında daha çok; `feeBpsAt`), yarısı kurucuya
 *    (`creatorFeeUnpaidP1x`, `claim-fees` ile günde bir alınır), yarısı yanar.
 *  · RUG gerçek olay etiketidir: kurucunun eğriye satışı fiyatı en az beşte
 *    bir düşürdüyse (`RUG_DROP`) `RUGGED`; işlem sürer, kimse senin yerine
 *    satmaz (`PANIC_SHARE` yok — D5).
 *  · EXPIRED: 6 saat işlemsiz (`ACTIVE_MS`) → yeni alım yok (LAUNCH_EXPIRED),
 *    eğriye satış açık kalır (paranı geri alma hakkı dondurulmaz).
 *  · Manipülasyon pozisyonları da eğriden geçer (`manip.service.ts` bu
 *    dosyanın `egriIslemi`ni çağırır); likidasyon her eğri işleminden sonra
 *    aynı transaction'da denetlenir.
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import { randomUUID } from 'crypto';

import { Prisma, SkTokenIslemYonu, SkTokenLaunchDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import redisClient, { publisher } from '../../core/config/redis';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import { DEMO } from '../sk-cekirdek/sk.config';
import { P1X_PER_DOLAR, dolardanP1x, p1xtenDolar } from '../sk-cekirdek/para.rules';
import { CURVE, curvePrice, feeBpsAt, graduationProgress, marketCap, sellCurve, type Curve } from './bonding-curve.rules';
import {
  ACTIVE_MS,
  RUG_DROP,
  applyTrade,
  expiredMi,
  glyphOf,
  initialToken,
  recentChange,
  rugDrop,
  tickerGecerli,
  tokenStatus,
  type TokenDef,
  type TokenState,
  type TokenStatus,
  type TradeKind,
} from './launchpad.rules';
import { SK_PIYASA_KANALI, type SkPiyasaMesaji } from './piyasa.channel';

type Tx = Prisma.TransactionClient;
type LansmanSatiri = Prisma.SkTokenLaunchGetPayload<object>;
type IslemSatiri = Prisma.SkTokenTradeGetPayload<object>;

export const LANSMAN_ANAHTARI = (launchId: string) => `sk-launch:${launchId}`;
export const ISLEM_ANAHTARI = (tradeId: string) => `sk-token-trade:${tradeId}`;
export const UCRET_TALEBI_ANAHTARI = (launchId: string, gun: string) => `sk-launch-fee:${launchId}:${gun}`;
export const AKIS_ANAHTARI = (launchId: string) => `sk:token:${launchId}`;
/** Redis akışının tavanı (`M3-MIMARI-NOTU.md` §6 "MAXLEN ~10000"). */
export const AKIS_TAVANI = 10_000;
export const LANSMAN_UCRETI_GOLD = DEMO.manipulation.launchFeeGold;
export const FEED_PENCERESI_MS = DEMO.manipulation.feedWindowMs;
export const AD_EN_COK = 24;

export const gunAnahtari = (d: Date) => d.toISOString().slice(0, 10);
const iso = (ms: number | Date) => new Date(ms).toISOString();

// ── HATALAR ─────────────────────────────────────────────────────────────────

const lansmanYok = () => new HttpError(404, 'Launch not found', undefined, 'LAUNCH_NOT_FOUND');
const tickerGecersiz = () =>
  new HttpError(400, 'Ticker must be 2–8 characters, A–Z and digits, and not a reserved ticker', undefined, 'TICKER_INVALID');
const tickerAlinmis = (ticker: string) => new HttpError(409, 'This ticker is taken', { ticker }, 'TICKER_TAKEN');
const paraYok = () => new HttpError(409, 'Not enough virtual dollars', undefined, 'NO_FUNDS');
const goldYok = (n: number) => new HttpError(409, `Not enough gold (${n})`, undefined, 'NO_GOLD');
const tokenYok = () => new HttpError(409, 'Not enough tokens in your bag', undefined, 'NO_TOKENS');
const suresiDolmus = () => new HttpError(409, 'This launch expired: no new buys, selling back stays open', undefined, 'LAUNCH_EXPIRED');
const kurucuDegil = () => new HttpError(403, 'Only the creator can claim fees', undefined, 'NOT_CREATOR');
const alinacakYok = () => new HttpError(409, 'No creator fees to claim', undefined, 'NOTHING_TO_CLAIM');
const bugunAlinmis = () => new HttpError(409, 'Creator fees are claimed once a day per launch', undefined, 'ALREADY_CLAIMED_TODAY');

export async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before the market', undefined, 'ACCOUNT_REQUIRED');
}

// ── DÖNÜŞÜMLER ──────────────────────────────────────────────────────────────

export function tanim(r: LansmanSatiri): TokenDef {
  return {
    id: r.id,
    ticker: r.ticker,
    name: r.name,
    creatorId: r.creatorId,
    launchedAt: r.launchedAt.getTime(),
    antiSniper: r.antiSniper,
    vestPct: r.vestPct,
    devBuy: p1xtenDolar(r.devBuyP1x),
    glyph: r.glyph,
  };
}

export function egri(r: LansmanSatiri): Curve {
  return {
    quote: r.curveQuote,
    tokens: r.curveTokens,
    raised: r.curveRaised,
    sold: r.curveSold,
    graduated: r.status === SkTokenLaunchDurumu.GRADUATED || r.graduatedAt != null,
    creatorFees: p1xtenDolar(r.creatorFeeTotalP1x),
    volume: r.volumeUsd,
    scale: r.curveScale,
  };
}

/**
 * Eğri durumunu `SkTokenTrade` sırasından YENİDEN OYNATIR (kaynak gerçek).
 * `book` türü işlemler eğriye dokunmaz, atlanır. Satırdaki eğriyle
 * uyuşmazlık `sk.piyasa.replay_mismatch` uyarısı düşürür — sessiz değil.
 */
export function egriyiOynat(r: LansmanSatiri, islemler: readonly IslemSatiri[]): TokenState {
  const def = tanim(r);
  const state = initialToken(def);
  for (const t of [...islemler].sort((a, b) => a.seq - b.seq)) {
    if (t.kind === 'book' || t.kind === 'dev' && t.seq === 0) continue;
    applyTrade(def, state, {
      at: t.at.getTime(),
      userId: t.userId,
      side: t.side === SkTokenIslemYonu.BUY ? 'buy' : 'sell',
      quote: t.side === SkTokenIslemYonu.BUY ? p1xtenDolar(t.quoteP1x) : 0,
      tokens: t.tokens,
      dev: t.dev,
      kind: t.kind as TradeKind,
    });
  }
  return state;
}

function egriUyusuyorMu(a: Curve, b: Curve): boolean {
  const yakin = (x: number, y: number) => Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x), Math.abs(y));
  return yakin(a.quote, b.quote) && yakin(a.tokens, b.tokens) && yakin(a.raised, b.raised) && a.graduated === b.graduated;
}

// ── REDIS AKIŞI (sıcak kopya) ───────────────────────────────────────────────

function akisAlani(t: IslemSatiri): Record<string, string> {
  return {
    seq: String(t.seq),
    at: String(t.at.getTime()),
    side: t.side,
    kind: t.kind,
    quoteP1x: String(t.quoteP1x),
    tokens: String(t.tokens),
    priceAfter: String(t.priceAfter),
  };
}

async function akisaYaz(t: IslemSatiri): Promise<void> {
  try {
    if (!redisClient.isOpen) return;
    await redisClient.xAdd(AKIS_ANAHTARI(t.launchId), '*', akisAlani(t), {
      TRIM: { strategy: 'MAXLEN', strategyModifier: '~', threshold: AKIS_TAVANI },
    });
  } catch (error) {
    logger.warn('sk.piyasa.stream_write_failed', { launchId: t.launchId, seq: t.seq, error: String((error as Error)?.message ?? error) });
  }
}

/** Akış yoksa ya da DB'den kısaysa DB sırasıyla yeniden yazar; akış uzunluğunu döner (ölçülemezse null). */
export async function akisiOnar(launchId: string, islemler: readonly IslemSatiri[]): Promise<number | null> {
  try {
    if (!redisClient.isOpen) return null;
    const anahtar = AKIS_ANAHTARI(launchId);
    const uzunluk = await redisClient.xLen(anahtar);
    if (uzunluk >= Math.min(islemler.length, AKIS_TAVANI)) return uzunluk;
    await redisClient.del(anahtar);
    for (const t of [...islemler].sort((a, b) => a.seq - b.seq)) {
      await redisClient.xAdd(anahtar, '*', akisAlani(t), { TRIM: { strategy: 'MAXLEN', strategyModifier: '~', threshold: AKIS_TAVANI } });
    }
    return redisClient.xLen(anahtar);
  } catch (error) {
    logger.warn('sk.piyasa.stream_repair_failed', { launchId, error: String((error as Error)?.message ?? error) });
    return null;
  }
}

export function yayinla(m: SkPiyasaMesaji): void {
  publisher.publish(SK_PIYASA_KANALI, JSON.stringify(m)).catch((error) => {
    logger.warn('sk.piyasa.publish_failed', { tur: m.tur, error: String((error as Error)?.message ?? error) });
  });
}

// ── KİLİT ───────────────────────────────────────────────────────────────────

/** Lansman satırını `FOR UPDATE` tutar — eğri işlemleri, defter ve pozisyonlar enstrüman başına sıralanır. */
export async function lansmaniTut(tx: Tx, id: string): Promise<LansmanSatiri> {
  const r = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SkTokenLaunch" WHERE "id" = ${id} FOR UPDATE`;
  if (r.length === 0) throw lansmanYok();
  return tx.skTokenLaunch.findUniqueOrThrow({ where: { id } });
}

// ── ÇANTA ───────────────────────────────────────────────────────────────────

async function cantayaEkle(tx: Tx, launchId: string, userId: string, tokens: number, costP1x: number, dev: boolean): Promise<void> {
  const b = await tx.skTokenBag.findUnique({ where: { launchId_userId: { launchId, userId } } });
  if (!b) {
    await tx.skTokenBag.create({ data: { launchId, userId, amount: tokens, devAmount: dev ? tokens : 0, costBasisP1x: costP1x } });
    return;
  }
  await tx.skTokenBag.update({
    where: { id: b.id },
    data: { amount: b.amount + tokens, devAmount: dev ? b.devAmount + tokens : b.devAmount, costBasisP1x: b.costBasisP1x + costP1x },
  });
}

/**
 * Çantadan düşer; orantılı maliyeti döner (gerçekleşen kâr için). `dev`
 * yalnız lansman çantasından düşer. Yetmezse NO_TOKENS.
 */
export async function cantadanDus(tx: Tx, launchId: string, userId: string, tokens: number, dev: boolean): Promise<{ costP1x: number; amount: number }> {
  const b = await tx.skTokenBag.findUnique({ where: { launchId_userId: { launchId, userId } } });
  if (!b) throw tokenYok();
  const havuz = dev ? b.devAmount : b.amount - b.devAmount;
  const eps = 1e-9 * Math.max(1, havuz);
  if (tokens <= 0 || tokens > havuz + eps) throw tokenYok();
  const amount = Math.min(tokens, havuz);
  const pay = b.amount > 0 ? Math.min(1, amount / b.amount) : 0;
  const costP1x = Math.round(b.costBasisP1x * pay);
  await tx.skTokenBag.update({
    where: { id: b.id },
    data: {
      amount: Math.max(0, b.amount - amount),
      devAmount: dev ? Math.max(0, b.devAmount - amount) : b.devAmount,
      costBasisP1x: Math.max(0, b.costBasisP1x - costP1x),
    },
  });
  return { costP1x, amount };
}

// ── EĞRİ İŞLEMİ (tek yazma yolu) ────────────────────────────────────────────

export interface EgriIslemiGirdisi {
  launchId: string;
  userId: string;
  side: 'buy' | 'sell';
  /** Alımda sanal $; satışta yok sayılır. */
  quoteUsd?: number;
  /** Satışta token adedi; alımda yok sayılır. */
  tokens?: number;
  /** Kurucunun lansman çantasından satış. */
  dev?: boolean;
  kind?: TradeKind;
  /** Pozisyon işlemlerinde token çantaya girmez/çantadan çıkmaz. */
  cantayaDokunma?: boolean;
  /** Pozisyon işlemlerinde para bu anahtarla değil, çağıranın anahtarıyla oynar. */
  paraDisarida?: boolean;
  now: Date;
}

export interface EgriIslemiSonucu {
  trade: IslemSatiri;
  launch: LansmanSatiri;
  tokens: number;
  /** Alımda ödenen, satışta alınan P1X (ücret sonrası). */
  quoteP1x: number;
  feeP1x: number;
  priceBefore: number;
  priceAfter: number;
  crashed: boolean;
}

/**
 * Bir eğri işlemi: kilit → yeniden oynat → uygula → satır + `SkTokenTrade`
 * (seq) + çanta + para + etki kaydı → likidasyon denetimi. Çağıran
 * transaction'ı açar (defter/pozisyon aynı transaction'da devam eder).
 */
export async function egriIslemi(tx: Tx, g: EgriIslemiGirdisi): Promise<EgriIslemiSonucu> {
  const r = await lansmaniTut(tx, g.launchId);
  const islemler = await tx.skTokenTrade.findMany({ where: { launchId: r.id }, orderBy: { seq: 'asc' } });
  const def = tanim(r);
  const state = egriyiOynat(r, islemler);
  if (!egriUyusuyorMu(state.curve, egri(r))) {
    logger.warn('sk.piyasa.replay_mismatch', { launchId: r.id, satir: egri(r), oynatma: state.curve });
  }
  const now = g.now.getTime();
  const kind: TradeKind = g.kind ?? 'trade';

  if (g.side === 'buy') {
    const usd = g.quoteUsd ?? 0;
    if (!Number.isFinite(usd) || usd <= 0) throw new HttpError(400, 'amount must be a positive virtual dollar amount');
    if (expiredMi(state, now) || r.status === SkTokenLaunchDurumu.EXPIRED) throw suresiDolmus();
  } else {
    const t = g.tokens ?? 0;
    if (!Number.isFinite(t) || t <= 0) throw new HttpError(400, 'amount must be a positive token amount');
  }

  const quoteUsd = g.side === 'buy' ? p1xtenDolar(dolardanP1x(g.quoteUsd ?? 0)) : 0;
  let tokens = g.tokens ?? 0;
  let costP1x = 0;
  if (g.side === 'sell' && !g.cantayaDokunma) {
    const d = await cantadanDus(tx, r.id, g.userId, tokens, g.dev === true);
    tokens = d.amount;
    costP1x = d.costP1x;
  }

  const uygulanan = applyTrade(def, state, { at: now, userId: g.userId, side: g.side, quote: quoteUsd, tokens, dev: g.dev === true, kind });
  const quoteP1x = g.side === 'buy' ? dolardanP1x(quoteUsd) : Math.floor(uygulanan.quote * P1X_PER_DOLAR);
  const feeP1x = Math.floor(uygulanan.fee * P1X_PER_DOLAR);
  const kurucuPayiP1x = Math.floor((uygulanan.fee * CURVE.creatorShare) * P1X_PER_DOLAR);
  const tradeId = randomUUID();
  const seq = r.lastSeq + 1;

  // Para: alım düşer (NO_FUNDS), satış yatar (aşağı yuvarlanmış).
  if (!g.paraDisarida) {
    try {
      await applyMutationTx(tx, {
        userId: g.userId,
        kind: 'SK_TOKEN_TRADE',
        source: 'GAMEPLAY',
        deltaP1x: g.side === 'buy' ? -quoteP1x : quoteP1x,
        idempotencyKey: ISLEM_ANAHTARI(tradeId),
        refId: tradeId,
        pool: 'MAIN',
        description: `SK launch ${r.ticker} ${uygulanan.crashed ? 'rug' : kind} ${g.side} ${g.side === 'buy' ? `$${quoteUsd}` : `${tokens} tokens → $${(quoteP1x / P1X_PER_DOLAR).toFixed(2)}`}`,
      });
    } catch (e) {
      if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') throw paraYok();
      throw e;
    }
  }
  if (g.side === 'buy' && !g.cantayaDokunma) await cantayaEkle(tx, r.id, g.userId, uygulanan.tokens, quoteP1x, false);

  const trade = await tx.skTokenTrade.create({
    data: {
      id: tradeId,
      launchId: r.id,
      userId: g.userId,
      seq,
      side: g.side === 'buy' ? SkTokenIslemYonu.BUY : SkTokenIslemYonu.SELL,
      kind: uygulanan.crashed ? 'rug' : kind,
      quoteP1x,
      tokens: g.side === 'buy' ? uygulanan.tokens : tokens,
      feeP1x,
      priceAfter: uygulanan.priceAfter,
      dev: g.dev === true,
      at: g.now,
    },
  });

  let status: SkTokenLaunchDurumu = r.status;
  if (state.ruggedAt != null) status = SkTokenLaunchDurumu.RUGGED;
  else if (state.graduatedAt != null) status = SkTokenLaunchDurumu.GRADUATED;
  else if (r.status === SkTokenLaunchDurumu.EXPIRED) status = SkTokenLaunchDurumu.EXPIRED; // satış EXPIRED'ı canlandırmaz
  else status = SkTokenLaunchDurumu.ACTIVE;

  const launch = await tx.skTokenLaunch.update({
    where: { id: r.id },
    data: {
      curveQuote: state.curve.quote,
      curveTokens: state.curve.tokens,
      curveRaised: state.curve.raised,
      curveSold: state.curve.sold,
      volumeUsd: state.curve.volume,
      status,
      graduatedAt: state.graduatedAt != null && r.graduatedAt == null ? new Date(state.graduatedAt) : r.graduatedAt,
      ruggedAt: state.ruggedAt != null && r.ruggedAt == null ? new Date(state.ruggedAt) : r.ruggedAt,
      creatorFeeUnpaidP1x: r.creatorFeeUnpaidP1x + kurucuPayiP1x,
      creatorFeeTotalP1x: r.creatorFeeTotalP1x + kurucuPayiP1x,
      lastSeq: seq,
      lastTradeAt: g.now,
      peakCapUsd: Math.max(r.peakCapUsd, state.peakCap),
    },
  });

  // Gerçekleşen kâr: çantadan eğriye satış (pozisyonlar kendi kaydını yazar).
  if (g.side === 'sell' && !g.cantayaDokunma) {
    await tx.skManipRealized.create({
      data: { instrument: r.id, userId: g.userId, kind: g.dev ? 'dev-sale' : 'sale', refId: tradeId, pnlP1x: quoteP1x - costP1x, day: gunAnahtari(g.now), at: g.now },
    });
    // Çantanın birikmiş gerçekleşen kârı — aynı kalem, aynı transaction (şema alanı
    // S4-C'den beri yazılmıyordu: tests/schema/okunmayan-alan-guard).
    await tx.skTokenBag.update({
      where: { launchId_userId: { launchId: r.id, userId: g.userId } },
      data: { realizedP1x: { increment: quoteP1x - costP1x } },
    });
  }
  // GERÇEK etki kaydı (anonim okunur).
  if (uygulanan.priceBefore !== uygulanan.priceAfter) {
    await tx.skManipImpact.create({
      data: {
        instrument: r.id,
        userId: g.userId,
        kind: uygulanan.crashed ? 'rug' : `curve-${g.side}${kind.startsWith('position') || kind === 'liquidation' ? `:${kind}` : ''}`,
        refId: tradeId,
        sizeUsd: g.side === 'buy' ? quoteUsd : uygulanan.quote,
        priceBefore: uygulanan.priceBefore,
        priceAfter: uygulanan.priceAfter,
        at: g.now,
      },
    });
  }

  return { trade, launch, tokens: g.side === 'buy' ? uygulanan.tokens : tokens, quoteP1x, feeP1x, priceBefore: uygulanan.priceBefore, priceAfter: uygulanan.priceAfter, crashed: uygulanan.crashed };
}

/** Yazma sonrası, transaction dışı: akış + WS + seri (en iyi çaba; ölçülemezse uydurulmaz). */
export async function islemSonrasi(trade: IslemSatiri, seri = true): Promise<void> {
  await akisaYaz(trade);
  yayinla({ tur: 'sk:token', launchId: trade.launchId, seq: trade.seq });
  if (seri) {
    try {
      await recordActivity(trade.userId, 'EXECUTE');
    } catch (error) {
      logger.warn('sk.piyasa.streak_failed', { tradeId: trade.id, error: String((error as Error)?.message ?? error) });
    }
  }
}

// ── SÜRE DOLUMU ─────────────────────────────────────────────────────────────

/** 6 saat işlemsiz ACTIVE lansmanlar EXPIRED olur (tembel; her okumada ve yazmada). */
export async function suresiDolanlariIsle(now: Date = new Date()): Promise<number> {
  const r = await prisma.skTokenLaunch.updateMany({
    where: { status: SkTokenLaunchDurumu.ACTIVE, lastTradeAt: { lte: new Date(now.getTime() - ACTIVE_MS) } },
    data: { status: SkTokenLaunchDurumu.EXPIRED, expiredAt: now },
  });
  return r.count;
}

// ── UÇLAR: LANSMAN ──────────────────────────────────────────────────────────

export interface LansmanGirdisi {
  name: string;
  ticker: string;
  devBuy: number;
  antiSniper: boolean;
  vestPct: number;
}

export async function lansmanYap(uid: string, g: LansmanGirdisi, now: Date = new Date()): Promise<LansmanDetayi> {
  await hesapVarMi(uid);
  const ticker = g.ticker.trim().toUpperCase();
  if (!tickerGecerli(ticker)) throw tickerGecersiz();
  const name = g.name.trim();
  if (name.length < 1 || name.length > AD_EN_COK) throw new HttpError(400, `name must be 1–${AD_EN_COK} characters`);
  if (!(DEMO.manipulation.devBuys as readonly number[]).includes(g.devBuy)) throw new HttpError(400, `devBuy must be one of ${DEMO.manipulation.devBuys.join(', ')}`);
  if (!(DEMO.manipulation.vestPcts as readonly number[]).includes(g.vestPct)) throw new HttpError(400, `vestPct must be one of ${DEMO.manipulation.vestPcts.join(', ')}`);
  if ((await prisma.skTokenLaunch.findUnique({ where: { ticker }, select: { id: true } })) != null) throw tickerAlinmis(ticker);

  const id = randomUUID();
  const def: TokenDef = { id, ticker, name, creatorId: uid, launchedAt: now.getTime(), antiSniper: g.antiSniper, vestPct: g.vestPct, devBuy: g.devBuy, glyph: glyphOf(id) };
  const state = initialToken(def);
  const devBuyP1x = dolardanP1x(g.devBuy);
  const devFee = state.trades[0] ? (g.devBuy * CURVE.feeBps) / 10_000 : 0;
  const kurucuPayiP1x = Math.floor(devFee * CURVE.creatorShare * P1X_PER_DOLAR);

  let devTrade: IslemSatiri | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      // Lansman ücreti gold (ⓘ launch.page: 20 gold); iz `SK_LAUNCH_FEE`.
      try {
        await consumeUserItemByCode(tx, uid, 'GOLD', LANSMAN_UCRETI_GOLD);
      } catch (e) {
        if (e instanceof HttpError && (e.code === 'INSUFFICIENT_GOLD' || e.statusCode === 404)) throw goldYok(LANSMAN_UCRETI_GOLD);
        throw e;
      }
      await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_LAUNCH_FEE',
        source: 'GAMEPLAY',
        deltaGold: 0,
        idempotencyKey: LANSMAN_ANAHTARI(id),
        refId: id,
        pool: 'MAIN',
        description: `SK launch ${ticker}: fee ${LANSMAN_UCRETI_GOLD} gold`,
      });
      // Dev alımı sanal $ (0 olabilir).
      if (devBuyP1x > 0) {
        try {
          await applyMutationTx(tx, {
            userId: uid,
            kind: 'SK_TOKEN_TRADE',
            source: 'GAMEPLAY',
            deltaP1x: -devBuyP1x,
            idempotencyKey: ISLEM_ANAHTARI(`${id}:dev`),
            refId: id,
            pool: 'MAIN',
            description: `SK launch ${ticker} dev buy $${g.devBuy}`,
          });
        } catch (e) {
          if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') throw paraYok();
          throw e;
        }
      }
      await tx.skTokenLaunch.create({
        data: {
          id,
          creatorId: uid,
          name,
          ticker,
          antiSniper: g.antiSniper,
          vestPct: g.vestPct,
          devBuyP1x,
          glyph: def.glyph,
          curveQuote: state.curve.quote,
          curveTokens: state.curve.tokens,
          curveRaised: state.curve.raised,
          curveSold: state.curve.sold,
          curveScale: state.curve.scale,
          volumeUsd: state.curve.volume,
          feeBps: CURVE.feeBps,
          creatorFeeUnpaidP1x: kurucuPayiP1x,
          creatorFeeTotalP1x: kurucuPayiP1x,
          lastSeq: 0,
          lastTradeAt: now,
          peakCapUsd: state.peakCap,
          launchedAt: now,
        },
      });
      if (state.trades[0]) {
        devTrade = await tx.skTokenTrade.create({
          data: {
            launchId: id,
            userId: uid,
            seq: 0,
            side: SkTokenIslemYonu.BUY,
            kind: 'dev',
            quoteP1x: devBuyP1x,
            tokens: state.trades[0].tokens,
            feeP1x: Math.floor(devFee * P1X_PER_DOLAR),
            priceAfter: state.trades[0].price,
            dev: true,
            at: now,
          },
        });
        await cantayaEkle(tx, id, uid, state.trades[0].tokens, devBuyP1x, true);
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw tickerAlinmis(ticker);
    throw e;
  }
  if (devTrade) await islemSonrasi(devTrade);
  else yayinla({ tur: 'sk:token', launchId: id, seq: 0 });
  return lansmanDetayi(uid, id, now);
}

export interface IslemGirdisi {
  side: 'buy' | 'sell';
  amount: number;
  dev?: boolean;
}

export async function islemYap(uid: string, launchId: string, g: IslemGirdisi, now: Date = new Date()): Promise<IslemSonucu> {
  await hesapVarMi(uid);
  await suresiDolanlariIsle(now);
  const sonuc = await prisma.$transaction(async (tx) => {
    const s = await egriIslemi(tx, {
      launchId,
      userId: uid,
      side: g.side,
      quoteUsd: g.side === 'buy' ? g.amount : undefined,
      tokens: g.side === 'sell' ? g.amount : undefined,
      dev: g.dev === true,
      now,
    });
    await likidasyonlariDenetle(tx, launchId, s.priceAfter, now);
    return s;
  });
  await islemSonrasi(sonuc.trade);
  return {
    tradeId: sonuc.trade.id,
    seq: sonuc.trade.seq,
    side: g.side,
    kind: sonuc.trade.kind,
    tokens: sonuc.tokens,
    quoteUsd: p1xtenDolar(sonuc.quoteP1x),
    feeUsd: p1xtenDolar(sonuc.feeP1x),
    priceBefore: sonuc.priceBefore,
    priceAfter: sonuc.priceAfter,
    rug: sonuc.crashed,
    status: sonuc.launch.status,
  };
}

export interface IslemSonucu {
  tradeId: string;
  seq: number;
  side: 'buy' | 'sell';
  kind: string;
  tokens: number;
  quoteUsd: number;
  feeUsd: number;
  priceBefore: number;
  priceAfter: number;
  rug: boolean;
  status: SkTokenLaunchDurumu;
}

export async function ucretTalepEt(uid: string, launchId: string, now: Date = new Date()): Promise<UcretTalebiSonucu> {
  await hesapVarMi(uid);
  const gun = gunAnahtari(now);
  const sonuc = await prisma.$transaction(async (tx) => {
    const r = await lansmaniTut(tx, launchId);
    if (r.creatorId !== uid) throw kurucuDegil();
    if (r.creatorFeeUnpaidP1x <= 0) throw alinacakYok();
    const bugun = await tx.skFeeClaim.findUnique({ where: { launchId_day: { launchId, day: gun } } });
    if (bugun) throw bugunAlinmis();
    const amountP1x = r.creatorFeeUnpaidP1x;
    const claim = await tx.skFeeClaim.create({ data: { launchId, creatorId: uid, day: gun, amountP1x, claimedAt: now } });
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_CREATOR_FEES',
      source: 'GAMEPLAY',
      deltaP1x: amountP1x,
      idempotencyKey: UCRET_TALEBI_ANAHTARI(launchId, gun),
      refId: claim.id,
      pool: 'MAIN',
      description: `SK launch ${r.ticker} creator fees $${(amountP1x / P1X_PER_DOLAR).toFixed(2)} (${gun})`,
    });
    await tx.skTokenLaunch.update({ where: { id: launchId }, data: { creatorFeeUnpaidP1x: 0 } });
    await tx.skManipRealized.create({ data: { instrument: launchId, userId: uid, kind: 'fees', refId: claim.id, pnlP1x: amountP1x, day: gun, at: now } });
    return { claimId: claim.id, amountUsd: p1xtenDolar(amountP1x), day: gun, claimedAt: iso(now) };
  });
  yayinla({ tur: 'sk:token', launchId, seq: -1 });
  return sonuc;
}

export interface UcretTalebiSonucu {
  claimId: string;
  amountUsd: number;
  day: string;
  claimedAt: string;
}

// ── OKUMALAR ────────────────────────────────────────────────────────────────

export interface LansmanKarti {
  id: string;
  ticker: string;
  name: string;
  glyph: number;
  mine: boolean;
  status: TokenStatus;
  launchedAt: string;
  lastTradeAt: string;
  priceUsd: number;
  marketCapUsd: number;
  graduation: number;
  change5m: number;
  holders: number;
  volumeUsd: number;
  antiSniper: boolean;
  vestPct: number;
  trades: number;
}

async function sahipSayilari(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.skTokenBag.groupBy({ by: ['launchId'], where: { launchId: { in: ids }, amount: { gt: 1e-9 } }, _count: { _all: true } });
  return new Map(rows.map((x) => [x.launchId, x._count._all]));
}

function kart(r: LansmanSatiri, state: TokenState, holders: number, uid: string, now: Date): LansmanKarti {
  const def = tanim(r);
  const st = r.status === SkTokenLaunchDurumu.EXPIRED ? 'expired' : tokenStatus(def, state, now.getTime());
  return {
    id: r.id,
    ticker: r.ticker,
    name: r.name,
    glyph: r.glyph,
    mine: r.creatorId === uid,
    status: st,
    launchedAt: iso(r.launchedAt),
    lastTradeAt: iso(r.lastTradeAt),
    priceUsd: curvePrice(state.curve),
    marketCapUsd: marketCap(state.curve),
    graduation: graduationProgress(state.curve),
    change5m: recentChange(state, now.getTime(), 5 * 60_000),
    holders,
    volumeUsd: state.curve.volume,
    antiSniper: r.antiSniper,
    vestPct: r.vestPct,
    trades: r.lastSeq + (r.devBuyP1x > 0 ? 1 : 0),
  };
}

/** Son 90 dakikanın lansmanları + oyuncunun kendi lansmanları (ⓘ launch.feed). Kimse yoksa `[]`. */
export async function feed(uid: string, now: Date = new Date()): Promise<{ windowMs: number; launches: LansmanKarti[] }> {
  await hesapVarMi(uid);
  await suresiDolanlariIsle(now);
  const rows = await prisma.skTokenLaunch.findMany({
    where: { OR: [{ launchedAt: { gte: new Date(now.getTime() - FEED_PENCERESI_MS) } }, { creatorId: uid }] },
    orderBy: { launchedAt: 'desc' },
    take: 100,
  });
  const holders = await sahipSayilari(rows.map((r) => r.id));
  const launches: LansmanKarti[] = [];
  for (const r of rows) {
    const islemler = await prisma.skTokenTrade.findMany({ where: { launchId: r.id }, orderBy: { seq: 'asc' } });
    launches.push(kart(r, egriyiOynat(r, islemler), holders.get(r.id) ?? 0, uid, now));
  }
  return { windowMs: FEED_PENCERESI_MS, launches };
}

export interface LansmanDetayi extends LansmanKarti {
  creatorIsYou: boolean;
  curve: { priceUsd: number; marketCapUsd: number; raisedUsd: number; graduationUsd: number; graduation: number; graduated: boolean; feeBpsNow: number; supply: number };
  candles: { time: number; open: number; high: number; low: number; close: number }[];
  /** Son 60 gerçek işlem, ad YOK (ⓘ manip.records: gün içinde şerit fiyat ve büyüklük gösterir). */
  tape: { seq: number; at: string; side: 'buy' | 'sell'; kind: string; quoteUsd: number; tokens: number; price: number; mine: boolean }[];
  rug: { ruggedAt: string | null; drop: number };
  graduatedAt: string | null;
  expiredAt: string | null;
  bag: { amount: number; devAmount: number; costUsd: number; valueIfSoldNowUsd: number; pnlUsd: number } | null;
  creatorFees: { unpaidUsd: number; totalUsd: number; claimedToday: boolean } | null;
  replay: { dbTrades: number; streamLength: number | null };
}

export async function lansmanDetayi(uid: string, launchId: string, now: Date = new Date()): Promise<LansmanDetayi> {
  await hesapVarMi(uid);
  await suresiDolanlariIsle(now);
  const r = await prisma.skTokenLaunch.findUnique({ where: { id: launchId } });
  if (!r) throw lansmanYok();
  const islemler = await prisma.skTokenTrade.findMany({ where: { launchId: r.id }, orderBy: { seq: 'asc' } });
  const state = egriyiOynat(r, islemler);
  if (!egriUyusuyorMu(state.curve, egri(r))) logger.warn('sk.piyasa.replay_mismatch', { launchId: r.id, satir: egri(r), oynatma: state.curve });
  const streamLength = await akisiOnar(r.id, islemler);
  const holders = (await sahipSayilari([r.id])).get(r.id) ?? 0;
  const bag = await prisma.skTokenBag.findUnique({ where: { launchId_userId: { launchId: r.id, userId: uid } } });
  const k = kart(r, state, holders, uid, now);
  const feeBpsNow = feeBpsAt(r.launchedAt.getTime(), r.antiSniper, now.getTime());
  let bagDto: LansmanDetayi['bag'] = null;
  if (bag && bag.amount > 1e-9) {
    const sim = sellCurve(state.curve, bag.amount, feeBpsNow);
    const costUsd = p1xtenDolar(bag.costBasisP1x);
    bagDto = { amount: bag.amount, devAmount: bag.devAmount, costUsd, valueIfSoldNowUsd: sim.out, pnlUsd: sim.out - costUsd };
  }
  let creatorFees: LansmanDetayi['creatorFees'] = null;
  if (r.creatorId === uid) {
    const bugun = await prisma.skFeeClaim.findUnique({ where: { launchId_day: { launchId: r.id, day: gunAnahtari(now) } }, select: { id: true } });
    creatorFees = { unpaidUsd: p1xtenDolar(r.creatorFeeUnpaidP1x), totalUsd: p1xtenDolar(r.creatorFeeTotalP1x), claimedToday: bugun != null };
  }
  return {
    ...k,
    creatorIsYou: r.creatorId === uid,
    curve: {
      priceUsd: curvePrice(state.curve),
      marketCapUsd: marketCap(state.curve),
      raisedUsd: state.curve.raised,
      graduationUsd: CURVE.graduationQuote,
      graduation: graduationProgress(state.curve),
      graduated: state.curve.graduated,
      feeBpsNow,
      supply: CURVE.supply,
    },
    candles: state.candles,
    tape: islemler
      .filter((t) => t.kind !== 'book')
      .slice(-60)
      .reverse()
      .map((t) => ({ seq: t.seq, at: iso(t.at), side: t.side === SkTokenIslemYonu.BUY ? 'buy' : 'sell', kind: t.kind, quoteUsd: p1xtenDolar(t.quoteP1x), tokens: t.tokens, price: t.priceAfter, mine: t.userId === uid })),
    rug: { ruggedAt: r.ruggedAt ? iso(r.ruggedAt) : null, drop: rugDrop(state) },
    graduatedAt: r.graduatedAt ? iso(r.graduatedAt) : null,
    expiredAt: r.expiredAt ? iso(r.expiredAt) : null,
    bag: bagDto,
    creatorFees,
    replay: { dbTrades: islemler.length, streamLength },
  };
}

// ── LİKİDASYON (pozisyonlar `manip.service.ts`te; eğri işlemi sonrası buradan çağrılır) ──

/**
 * Enstrümanın açık long pozisyonları `liq >= price` ise likide edilir:
 * zorunlu kapanış eğriye satış olarak vurur (`kind: 'liquidation'`), teminat
 * gider, kalan (varsa) oyuncuya döner. Sonuç uydurulmaz: her adım kayıt.
 */
export async function likidasyonlariDenetle(tx: Tx, instrument: string, price: number, now: Date): Promise<number> {
  const acik = await tx.skManipPosition.findMany({ where: { instrument, status: 'OPEN' }, orderBy: { openedAt: 'asc' } });
  let sayi = 0;
  let fiyat = price;
  for (const p of acik) {
    const kesildi = p.side === 'long' ? fiyat <= p.liq : fiyat >= p.liq;
    if (!kesildi) continue;
    // Zorunlu kapanış eğriyi düşürür; sıradaki pozisyon YENİ fiyata karşı denetlenir (zincir).
    const r = await pozisyonuKapatTx(tx, p.id, now, 'liquidation');
    if (r.closePrice != null) fiyat = r.closePrice;
    sayi++;
  }
  return sayi;
}

/** `manip.service.ts` bağlar (döngüsel import yerine kayıt). */
let pozisyonuKapatTx: (tx: Tx, id: string, now: Date, kind: 'position-close' | 'liquidation') => Promise<{ closePrice: number | null }> = async () => {
  throw new Error('manip.service not registered');
};
export function pozisyonKapaticisiniKaydet(f: typeof pozisyonuKapatTx): void {
  pozisyonuKapatTx = f;
}

export { RUG_DROP, ACTIVE_MS };
