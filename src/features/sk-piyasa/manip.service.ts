/**
 * Manipulation — gerçek oyuncu defteri ve pozisyonları (M3-C · S4-C, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `M3-MIMARI-NOTU.md` §4.1 sk-piyasa (manip) · §5.4 · §9 D4; DTO
 * tablosu `DURUM.md` (I4-B okur). Kural `manip-defter.rules.ts` (gerçek limit
 * defteri) + `manip-market.rules.ts` (pozisyon matematiği), eğri işlemleri
 * `piyasa.service.ts › egriIslemi` (tek yazma yolu).
 *
 *  · ENSTRÜMAN = gerçek bir oyuncunun çıkardığı token (`SkTokenLaunch`;
 *    EXPIRED listelenmez). "Sim KEYS/H2O/gold/Paragon" çapaları ve 12
 *    kademeli sentetik defter YOK (h.42, kaynak izi EKT800A0, §9 D4).
 *  · DEFTER = yalnız gerçek OPEN limit emirleri. Derinlik yoksa `bids: []`,
 *    `asks: []` — boş defter dürüstçe boş. Eşleşme fiyat-zaman önceliğiyle
 *    maker fiyatından; kendi emrinle eşleşmezsin. Ücret yok (ⓘ manip.book).
 *    BUY emri `price × size` sanal $ rezerve eder (SK_MANIP_OPEN), SELL emri
 *    tokenı çantadan ayırır; dolumda alıcıya token, satıcıya $ (SK_MANIP_CLOSE);
 *    iptal/tamamlanmada kalan rezerv iade.
 *  · POZİSYON: KARAR 75 (b) (2026-10-08) kaldıraç terminalle AYNI kuraldan:
 *    kuşanılmış klavye (`kusanilmisKlavye` → `klavyeKaldiraci`), klavye yoksa
 *    K3 varsayılan yuvası 1,0× (M1-D K3 istisnası kapandı). Long = teminat ×
 *    kaldıraç kadar eğriden gerçek alım (token pozisyonda tutulur, çantaya
 *    girmez); cüzdandan yalnız teminat düşer. Kapanış eğriye satış; ödeme =
 *    satış − ödünç kısım (büyüklük − teminat), en az 0 (`closePayoutP1x`;
 *    prototip `teminat + PnL`) — hiçbir şey basılmaz. Gold 1 gold/1×, yukarı
 *    yuvarlı (ⓘ manip.position). Satır klavyeyi (`keyboardId`) ve kapanış
 *    sebebini (`closeReason`: manual · liquidation · trial-ended · legend-lost) taşır;
 *    deneme bitince deneme klavyesindeki pozisyon `trial-ended`, taht el
 *    değiştirince kaybedilen Satoshi's Keyboard'daki pozisyon `legend-lost`
 *    kapanır (`manip.deneme`; terminalle aynı kural). Likidasyon: eğri fiyatı `liq`i
 *    geçtiyse zorunlu kapanış, her eğri işleminden sonra aynı transaction'da.
 *    SHORT: ödünç token veren yok → `SHORT_NOT_AVAILABLE` (kapsam sınırı
 *    ⓘ'de yazılı; D5 kalıbı "dahil/hariç yazılır"). Oyuncu + enstrüman
 *    başına TEK açık pozisyon (`openKey`).
 *  · ETKİ kaydı gerçek ve ANONİM okunur; balina = pencerenin en büyük gerçek
 *    işlemleri (eşik uydurulmaz); board = günün gerçekleşen kâr/zararı
 *    (`SkManipRealized`), kesim kulvarına S3-A takar.
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import { randomUUID } from 'crypto';

import { Prisma, SkManipEmirDurumu, SkManipPozisyonDurumu, SkTokenIslemYonu, SkTokenLaunchDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import { DEMO } from '../sk-cekirdek/sk.config';
import { P1X_PER_DOLAR, dolardanP1x, p1xtenDolar } from '../sk-cekirdek/para.rules';
import { curvePrice, marketCap } from './bonding-curve.rules';
import { balinalar, defterOlustur, dolumP1x, enIyiFiyatlar, eslestir, kalanAdet, rezervP1x, type AcikEmir, type Defter } from './manip-defter.rules';
import { closePayoutP1x, liquidationPrice, positionGold, positionSizeP1x, type ManipKapanisSebebi, type ManipSide } from './manip-market.rules';
import { recentChange } from './launchpad.rules';
import { kusanilmisGorunum, kusanilmisKilitli, kusanilmisKlavye } from '../sk-klavye/kusanma.service';
import { VARSAYILAN_KLAVYE, klavyeKaldiraci, klavyeOzeti, type KlavyeOzeti } from '../sk-terminal/terminal.rules';
import {
  egri,
  egriIslemi,
  egriyiOynat,
  gunAnahtari,
  hesapVarMi,
  islemSonrasi,
  lansmaniTut,
  likidasyonlariDenetle,
  pozisyonKapaticisiniKaydet,
  suresiDolanlariIsle,
  yayinla,
} from './piyasa.service';

type Tx = Prisma.TransactionClient;
type EmirSatiri = Prisma.SkManipOrderGetPayload<object>;
type PozisyonSatiri = Prisma.SkManipPositionGetPayload<object>;

export const EMIR_ANAHTARI = (orderId: string) => `sk-manip-order:${orderId}`;
export const EMIR_IADE_ANAHTARI = (orderId: string) => `sk-manip-refund:${orderId}`;
export const DOLUM_ANAHTARI = (fillId: string, userId: string) => `sk-manip-fill:${fillId}:${userId}`;
export const POZISYON_ANAHTARI = (id: string) => `sk-manip-position:${id}`;
export const POZISYON_KAPANIS_ANAHTARI = (id: string) => `sk-manip-position-close:${id}`;
/** Balina penceresi ve sayısı (ⓘ manip.whale: en çok beş). */
export const BALINA_PENCERESI_MS = 30 * 60_000;
export const BALINA_SAYISI = 5;
export const SERIT_UZUNLUGU = 60;
export const MARGINLER: readonly number[] = DEMO.manipulation.margins;

const iso = (d: Date | number) => new Date(d).toISOString();

const enstrumanYok = () => new HttpError(404, 'Instrument not found', undefined, 'INSTRUMENT_NOT_FOUND');
const emirYok = () => new HttpError(404, 'Order not found', undefined, 'ORDER_NOT_FOUND');
const emirAcikDegil = () => new HttpError(409, 'This order is no longer open', undefined, 'ORDER_NOT_OPEN');
const pozisyonYok = () => new HttpError(404, 'Position not found', undefined, 'POSITION_NOT_FOUND');
const pozisyonAcikDegil = () => new HttpError(409, 'This position is no longer open', undefined, 'POSITION_NOT_OPEN');
const zatenPozisyon = (id: string) => new HttpError(409, 'You already have an open position on this instrument', { positionId: id }, 'POSITION_OPEN');
const shortYok = () =>
  new HttpError(409, 'Shorting needs a lender of tokens; there is none in the game yet. Long only for now.', undefined, 'SHORT_NOT_AVAILABLE');
const paraYok = () => new HttpError(409, 'Not enough virtual dollars', undefined, 'NO_FUNDS');
const goldYok = (n: number) => new HttpError(409, `Not enough gold (${n})`, undefined, 'NO_GOLD');
const suresiDolmus = () => new HttpError(409, 'This launch expired: no new positions or buy orders', undefined, 'LAUNCH_EXPIRED');
const klavyeDegisti = () => new HttpError(409, 'Your equipped keyboard changed; check the leverage and open again', undefined, 'KEYBOARD_CHANGED');

const ENSTRUMAN_DURUMLARI: SkTokenLaunchDurumu[] = [SkTokenLaunchDurumu.ACTIVE, SkTokenLaunchDurumu.GRADUATED, SkTokenLaunchDurumu.RUGGED];

// ── YARDIMCILAR ─────────────────────────────────────────────────────────────

function acikEmir(e: EmirSatiri): AcikEmir {
  return { id: e.id, userId: e.userId, side: e.side, price: e.price, size: e.size, filled: e.filled, createdAt: e.createdAt.getTime() };
}

async function acikEmirler(tx: Tx | typeof prisma, instrument: string): Promise<EmirSatiri[]> {
  return tx.skManipOrder.findMany({ where: { instrument, status: SkManipEmirDurumu.OPEN }, orderBy: { createdAt: 'asc' } });
}

async function enstrumanFiyati(tx: Tx | typeof prisma, instrument: string): Promise<{ price: number; status: SkTokenLaunchDurumu; ticker: string }> {
  const r = await tx.skTokenLaunch.findUnique({ where: { id: instrument } });
  if (!r || !ENSTRUMAN_DURUMLARI.includes(r.status)) throw enstrumanYok();
  return { price: curvePrice(egri(r)), status: r.status, ticker: r.ticker };
}

/** Kalan rezervi iade eder (0 ise yazmaz) ve emri verilen duruma taşır. */
async function emriKapat(tx: Tx, e: EmirSatiri, durum: SkManipEmirDurumu, kalanRezerv: number, sebep: string): Promise<void> {
  if (e.side === SkTokenIslemYonu.BUY && kalanRezerv > 0) {
    await applyMutationTx(tx, {
      userId: e.userId,
      kind: 'SK_MANIP_CLOSE',
      source: 'GAMEPLAY',
      deltaP1x: kalanRezerv,
      idempotencyKey: EMIR_IADE_ANAHTARI(e.id),
      refId: e.id,
      pool: 'MAIN',
      description: `SK manip order ${e.id} ${sebep}: refund $${(kalanRezerv / P1X_PER_DOLAR).toFixed(2)}`,
    });
  }
  if (e.side === SkTokenIslemYonu.SELL && durum === SkManipEmirDurumu.CANCELLED) {
    const kalan = kalanAdet(e);
    if (kalan > 0) {
      const maliyet = e.size > 0 ? Math.round(e.costBasisP1x * (kalan / e.size)) : 0;
      const b = await tx.skTokenBag.findUnique({ where: { launchId_userId: { launchId: e.instrument, userId: e.userId } } });
      if (b) await tx.skTokenBag.update({ where: { id: b.id }, data: { amount: b.amount + kalan, costBasisP1x: b.costBasisP1x + maliyet } });
      else await tx.skTokenBag.create({ data: { launchId: e.instrument, userId: e.userId, amount: kalan, costBasisP1x: maliyet } });
    }
  }
  await tx.skManipOrder.update({ where: { id: e.id }, data: { status: durum, reservedP1x: 0 } });
}

// ── UÇLAR: DEFTER ───────────────────────────────────────────────────────────

export interface EnstrumanKarti {
  id: string;
  ticker: string;
  name: string;
  glyph: number;
  status: SkTokenLaunchDurumu;
  priceUsd: number;
  marketCapUsd: number;
  change1h: number;
  volumeUsd: number;
  openOrders: number;
  bestBid: number | null;
  bestAsk: number | null;
  /** Defterde tek gerçek emir bile yok. */
  emptyBook: boolean;
  myOpenOrders: number;
  myPosition: boolean;
}

export async function enstrumanlar(uid: string, now: Date = new Date()): Promise<{ instruments: EnstrumanKarti[] }> {
  await hesapVarMi(uid);
  await suresiDolanlariIsle(now);
  const rows = await prisma.skTokenLaunch.findMany({ where: { status: { in: ENSTRUMAN_DURUMLARI } }, orderBy: { lastTradeAt: 'desc' }, take: 100 });
  if (rows.length === 0) return { instruments: [] };
  const ids = rows.map((r) => r.id);
  const emirler = await prisma.skManipOrder.findMany({ where: { instrument: { in: ids }, status: SkManipEmirDurumu.OPEN } });
  const pozisyonlar = await prisma.skManipPosition.findMany({ where: { instrument: { in: ids }, userId: uid, status: SkManipPozisyonDurumu.OPEN }, select: { instrument: true } });
  const out: EnstrumanKarti[] = [];
  for (const r of rows) {
    const islemler = await prisma.skTokenTrade.findMany({ where: { launchId: r.id }, orderBy: { seq: 'asc' } });
    const state = egriyiOynat(r, islemler);
    const benim = emirler.filter((e) => e.instrument === r.id);
    const d = defterOlustur(benim.map(acikEmir));
    const { bid, ask } = enIyiFiyatlar(d);
    out.push({
      id: r.id,
      ticker: r.ticker,
      name: r.name,
      glyph: r.glyph,
      status: r.status,
      priceUsd: curvePrice(state.curve),
      marketCapUsd: marketCap(state.curve),
      change1h: recentChange(state, now.getTime(), 60 * 60_000),
      volumeUsd: state.curve.volume,
      openOrders: benim.length,
      bestBid: bid,
      bestAsk: ask,
      emptyBook: benim.length === 0,
      myOpenOrders: benim.filter((e) => e.userId === uid).length,
      myPosition: pozisyonlar.some((p) => p.instrument === r.id),
    });
  }
  return { instruments: out };
}

export interface DefterDto extends Defter {
  instrument: string;
  ticker: string;
  curvePriceUsd: number;
  bestBid: number | null;
  bestAsk: number | null;
  spread: number | null;
  empty: boolean;
  openOrders: number;
}

export async function defter(uid: string, instrument: string): Promise<DefterDto> {
  await hesapVarMi(uid);
  const f = await enstrumanFiyati(prisma, instrument);
  const emirler = await acikEmirler(prisma, instrument);
  const d = defterOlustur(emirler.map(acikEmir));
  const b = enIyiFiyatlar(d);
  return { instrument, ticker: f.ticker, ...d, curvePriceUsd: f.price, bestBid: b.bid, bestAsk: b.ask, spread: b.spread, empty: emirler.length === 0, openOrders: emirler.length };
}

export interface EmirDto {
  id: string;
  instrument: string;
  side: 'BUY' | 'SELL';
  price: number;
  size: number;
  filled: number;
  remaining: number;
  status: SkManipEmirDurumu;
  reservedUsd: number;
  createdAt: string;
}

const emirDto = (e: EmirSatiri): EmirDto => ({
  id: e.id,
  instrument: e.instrument,
  side: e.side,
  price: e.price,
  size: e.size,
  filled: e.filled,
  remaining: kalanAdet(e),
  status: e.status,
  reservedUsd: p1xtenDolar(e.reservedP1x),
  createdAt: iso(e.createdAt),
});

export interface DolumDto {
  fillId: string;
  price: number;
  qty: number;
  quoteUsd: number;
  makerOrderId: string;
}

export async function emirVer(uid: string, instrument: string, g: { side: 'BUY' | 'SELL'; price: number; size: number }, now: Date = new Date()): Promise<{ order: EmirDto; fills: DolumDto[] }> {
  await hesapVarMi(uid);
  await suresiDolanlariIsle(now);
  if (!Number.isFinite(g.price) || g.price <= 0) throw new HttpError(400, 'price must be positive');
  if (!Number.isFinite(g.size) || g.size <= 0) throw new HttpError(400, 'size must be positive');
  const id = randomUUID();
  const sonuc = await prisma.$transaction(async (tx) => {
    const r = await lansmaniTut(tx, instrument);
    if (!ENSTRUMAN_DURUMLARI.includes(r.status)) throw enstrumanYok();
    if (r.status === SkTokenLaunchDurumu.EXPIRED && g.side === 'BUY') throw suresiDolmus();
    const mark = curvePrice(egri(r));
    const rezerv = g.side === 'BUY' ? rezervP1x(g.price, g.size) : 0;
    let maliyet = 0;

    if (g.side === 'BUY') {
      try {
        await applyMutationTx(tx, {
          userId: uid,
          kind: 'SK_MANIP_OPEN',
          source: 'GAMEPLAY',
          deltaP1x: -rezerv,
          idempotencyKey: EMIR_ANAHTARI(id),
          refId: id,
          pool: 'MAIN',
          description: `SK manip ${r.ticker} BUY ${g.size} @ $${g.price}: reserve $${(rezerv / P1X_PER_DOLAR).toFixed(2)}`,
        });
      } catch (e) {
        if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') throw paraYok();
        throw e;
      }
    } else {
      // Token çantadan emre geçer (dev çantası dâhil; kural: önce serbest, sonra lansman çantası).
      const b = await tx.skTokenBag.findUnique({ where: { launchId_userId: { launchId: instrument, userId: uid } } });
      if (!b || b.amount + 1e-9 < g.size) throw new HttpError(409, 'Not enough tokens in your bag', undefined, 'NO_TOKENS');
      const yeniAmount = Math.max(0, b.amount - g.size);
      maliyet = Math.round(b.costBasisP1x * Math.min(1, g.size / b.amount));
      await tx.skTokenBag.update({ where: { id: b.id }, data: { amount: yeniAmount, devAmount: Math.min(b.devAmount, yeniAmount), costBasisP1x: Math.max(0, b.costBasisP1x - maliyet) } });
    }

    const bekleyen = await acikEmirler(tx, instrument);
    const { fills, kalan } = eslestir({ userId: uid, side: g.side, price: g.price, size: g.size }, bekleyen.map(acikEmir));
    let taker = await tx.skManipOrder.create({ data: { id, instrument, userId: uid, side: g.side, price: g.price, size: g.size, reservedP1x: rezerv, costBasisP1x: maliyet } });
    const dolumlar: DolumDto[] = [];
    let takerRezerv = rezerv;
    let sonFiyat = mark;

    for (const f of fills) {
      const maker = bekleyen.find((e) => e.id === f.makerId)!;
      const fillId = randomUUID();
      const quoteP1x = dolumP1x(f.price, f.qty);
      const alici = g.side === 'BUY' ? uid : maker.userId;
      const satici = g.side === 'BUY' ? maker.userId : uid;
      const aliciEmir = g.side === 'BUY' ? taker : maker;
      // Satıcıya $ (alıcının rezervinden).
      await applyMutationTx(tx, {
        userId: satici,
        kind: 'SK_MANIP_CLOSE',
        source: 'GAMEPLAY',
        deltaP1x: quoteP1x,
        idempotencyKey: DOLUM_ANAHTARI(fillId, satici),
        refId: fillId,
        pool: 'MAIN',
        description: `SK manip ${r.ticker} fill ${f.qty} @ $${f.price} → seller`,
      });
      // Satıcının gerçekleşen kârı: dolum − emre taşınan orantılı maliyet (ⓘ manip.board: satılan token sayılır).
      const saticiEmir = g.side === 'BUY' ? maker : taker;
      const maliyetPayi = saticiEmir.size > 0 ? Math.round(saticiEmir.costBasisP1x * (f.qty / saticiEmir.size)) : 0;
      await tx.skManipRealized.create({ data: { instrument, userId: satici, kind: 'sale', refId: fillId, pnlP1x: quoteP1x - maliyetPayi, day: gunAnahtari(now), at: now } });
      // Satıcı çantasının birikmiş gerçekleşen kârı (çanta emir açılırken vardı; silinmez).
      await tx.skTokenBag.update({
        where: { launchId_userId: { launchId: instrument, userId: satici } },
        data: { realizedP1x: { increment: quoteP1x - maliyetPayi } },
      });
      // Alıcıya token.
      const bag = await tx.skTokenBag.findUnique({ where: { launchId_userId: { launchId: instrument, userId: alici } } });
      if (bag) await tx.skTokenBag.update({ where: { id: bag.id }, data: { amount: bag.amount + f.qty, costBasisP1x: bag.costBasisP1x + quoteP1x } });
      else await tx.skTokenBag.create({ data: { launchId: instrument, userId: alici, amount: f.qty, costBasisP1x: quoteP1x } });
      // Rezerv düşer (alıcı hangi tarafsa).
      if (g.side === 'BUY') takerRezerv = Math.max(0, takerRezerv - quoteP1x);
      else await tx.skManipOrder.update({ where: { id: maker.id }, data: { reservedP1x: Math.max(0, aliciEmir.reservedP1x - quoteP1x) } });
      // Maker dolumu.
      const makerFilled = maker.filled + f.qty;
      const makerBitti = makerFilled >= maker.size - 1e-9;
      await tx.skManipOrder.update({ where: { id: maker.id }, data: { filled: makerFilled } });
      if (makerBitti) {
        const guncel = await tx.skManipOrder.findUniqueOrThrow({ where: { id: maker.id } });
        await emriKapat(tx, guncel, SkManipEmirDurumu.FILLED, guncel.side === SkTokenIslemYonu.BUY ? guncel.reservedP1x : 0, 'filled');
      }
      maker.filled = makerFilled;
      // Şerit: iki taraf için birer `book` satırı (eğriye dokunmaz).
      for (const [kisi, yon] of [[alici, SkTokenIslemYonu.BUY], [satici, SkTokenIslemYonu.SELL]] as const) {
        const seq = await tx.skTokenLaunch.update({ where: { id: instrument }, data: { lastSeq: { increment: 1 } }, select: { lastSeq: true } });
        await tx.skTokenTrade.create({
          data: { launchId: instrument, userId: kisi, seq: seq.lastSeq, side: yon, kind: 'book', quoteP1x, tokens: f.qty, feeP1x: 0, priceAfter: f.price, refId: fillId, at: now },
        });
      }
      await tx.skManipImpact.create({
        data: { instrument, userId: uid, kind: 'book-fill', refId: fillId, sizeUsd: p1xtenDolar(quoteP1x), priceBefore: sonFiyat, priceAfter: f.price, at: now },
      });
      sonFiyat = f.price;
      dolumlar.push({ fillId, price: f.price, qty: f.qty, quoteUsd: p1xtenDolar(quoteP1x), makerOrderId: maker.id });
    }

    const filled = g.size - kalan;
    taker = await tx.skManipOrder.update({ where: { id }, data: { filled, reservedP1x: takerRezerv } });
    if (kalan <= 1e-9) {
      await emriKapat(tx, taker, SkManipEmirDurumu.FILLED, takerRezerv, 'filled');
      taker = await tx.skManipOrder.findUniqueOrThrow({ where: { id } });
    }
    return { order: taker, fills: dolumlar, ticker: r.ticker };
  });
  yayinla({ tur: 'sk:manip', instrument });
  if (sonuc.fills.length > 0) {
    try {
      await recordActivity(uid, 'EXECUTE');
    } catch (error) {
      logger.warn('sk.manip.streak_failed', { orderId: id, error: String((error as Error)?.message ?? error) });
    }
  }
  return { order: emirDto(sonuc.order), fills: sonuc.fills };
}

export async function emirIptal(uid: string, orderId: string, now: Date = new Date()): Promise<EmirDto> {
  await hesapVarMi(uid);
  const e = await prisma.$transaction(async (tx) => {
    const on = await tx.skManipOrder.findFirst({ where: { id: orderId, userId: uid } });
    if (!on) throw emirYok();
    await lansmaniTut(tx, on.instrument);
    const e = await tx.skManipOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (e.status !== SkManipEmirDurumu.OPEN) throw emirAcikDegil();
    await emriKapat(tx, e, SkManipEmirDurumu.CANCELLED, e.reservedP1x, 'cancelled');
    return tx.skManipOrder.findUniqueOrThrow({ where: { id: orderId } });
  });
  void now;
  yayinla({ tur: 'sk:manip', instrument: e.instrument });
  return emirDto(e);
}

// ── UÇLAR: POZİSYON ─────────────────────────────────────────────────────────

export interface PozisyonDto {
  id: string;
  instrument: string;
  side: ManipSide;
  marginUsd: number;
  leverage: number;
  qty: number;
  entry: number;
  liq: number;
  gold: number;
  status: SkManipPozisyonDurumu;
  openedAt: string;
  closedAt: string | null;
  closePrice: number | null;
  pnlUsd: number | null;
  /** Açıkken: şu anki eğri fiyatıyla kapansa ne olur (bilgi; kapanış eğriyi yürütür). */
  markPrice: number | null;
  unrealizedUsd: number | null;
  /** Açılıştaki klavye (terminalin `klavyeOzeti`; varsayılan yuvada `id: null`). KARAR 75'ten önceki satırda null. */
  keyboard: KlavyeOzeti | null;
  /** `manual` · `liquidation` · `trial-ended` · `legend-lost`; açıkken ve KARAR 75'ten önceki satırda null. */
  closeReason: ManipKapanisSebebi | null;
}

/** Satırların klavye özetleri (tek sorgu). Satır klavyesi artık kuşanılı olmasa da (EMBER) açılıştaki klavye budur. */
async function klavyeOzetleri(rows: Pick<PozisyonSatiri, 'keyboardId'>[]): Promise<Map<string, KlavyeOzeti>> {
  const ids = [...new Set(rows.map((p) => p.keyboardId).filter((k): k is string => k != null && k !== VARSAYILAN_KLAVYE))];
  if (ids.length === 0) return new Map();
  const kbs = await prisma.skKeyboard.findMany({ where: { id: { in: ids } } });
  return new Map(kbs.map((k) => [k.id, klavyeOzeti(kusanilmisGorunum(k))]));
}

function satirKlavyesi(p: Pick<PozisyonSatiri, 'keyboardId'>, harita: Map<string, KlavyeOzeti>): KlavyeOzeti | null {
  if (p.keyboardId == null) return null; // KARAR 75'ten önce açıldı — uydurulmaz
  if (p.keyboardId === VARSAYILAN_KLAVYE) return klavyeOzeti(null);
  return harita.get(p.keyboardId) ?? null;
}

function pozisyonDto(p: PozisyonSatiri, mark: number | null, harita: Map<string, KlavyeOzeti>): PozisyonDto {
  const acik = p.status === SkManipPozisyonDurumu.OPEN;
  return {
    id: p.id,
    instrument: p.instrument,
    side: p.side as ManipSide,
    marginUsd: p1xtenDolar(p.marginP1x),
    leverage: p.leverage,
    qty: p.qty,
    entry: p.entry,
    liq: p.liq,
    gold: p.gold,
    status: p.status,
    openedAt: iso(p.openedAt),
    closedAt: p.closedAt ? iso(p.closedAt) : null,
    closePrice: p.closePrice,
    pnlUsd: p.pnlP1x == null ? null : p1xtenDolar(p.pnlP1x),
    markPrice: acik ? mark : null,
    unrealizedUsd: acik && mark != null ? (p.side === 'long' ? p.qty * (mark - p.entry) : p.qty * (p.entry - mark)) : null,
    keyboard: satirKlavyesi(p, harita),
    closeReason: (p.closeReason as ManipKapanisSebebi | null) ?? null,
  };
}

export async function pozisyonAc(uid: string, instrument: string, g: { side: ManipSide; margin: number }, now: Date = new Date()): Promise<PozisyonDto> {
  await hesapVarMi(uid);
  await suresiDolanlariIsle(now);
  if (g.side === 'short') throw shortYok();
  if (!MARGINLER.includes(g.margin)) throw new HttpError(400, `margin must be one of ${MARGINLER.join(', ')}`);
  // KARAR 75 (b): terminalle AYNI yardımcı — önce `trialIsle` (bitmiş deneme
  // kuşanılı sayılmaz), bayrak kapalı ya da klavye yoksa K3 varsayılan yuvası.
  const kb = await kusanilmisKlavye(uid, now);
  const leverage = klavyeKaldiraci(kb);
  const keyboardId = kb?.id ?? VARSAYILAN_KLAVYE;
  const gold = positionGold(leverage);
  const id = randomUUID();
  const marginP1x = dolardanP1x(g.margin);
  const sizeP1x = positionSizeP1x(marginP1x, leverage);

  const sonuc = await prisma.$transaction(async (tx) => {
    const r = await lansmaniTut(tx, instrument);
    if (!ENSTRUMAN_DURUMLARI.includes(r.status)) throw enstrumanYok();
    // Kuşanılı klavye kilit altında yeniden okunur (FOR SHARE; terminal deseni):
    // arada değiştiyse kaldıraç ve gold yanlış olurdu.
    const kilitli = kb ? await kusanilmisKilitli(tx, uid, now) : null;
    if (kb && (kilitli?.id !== kb.id || kilitli.tier !== kb.tier || kilitli.plus !== kb.plus)) throw klavyeDegisti();
    const zaten = await tx.skManipPosition.findUnique({ where: { openKey: `${uid}:${instrument}` }, select: { id: true } });
    if (zaten) throw zatenPozisyon(zaten.id);
    // Önce gold (NO_GOLD), sonra $ (NO_FUNDS) — arcade sırası; ikisi de bu transaction'da.
    try {
      await consumeUserItemByCode(tx, uid, 'GOLD', gold);
    } catch (e) {
      if (e instanceof HttpError && (e.code === 'INSUFFICIENT_GOLD' || e.statusCode === 404)) throw goldYok(gold);
      throw e;
    }
    try {
      await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_MANIP_OPEN',
        source: 'GAMEPLAY',
        deltaP1x: -marginP1x,
        idempotencyKey: POZISYON_ANAHTARI(id),
        refId: id,
        pool: 'MAIN',
        description: `SK manip ${r.ticker} ${g.side} ${leverage}x margin $${g.margin} + ${gold} gold`,
      });
    } catch (e) {
      if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') throw paraYok();
      throw e;
    }
    // Büyüklük (teminat × kaldıraç) eğriden gerçek alım (token pozisyonda kalır; cüzdandan
    // yalnız teminat düştü, kalanı kapanışta satıştan geri ödenir — `closePayoutP1x`).
    const s = await egriIslemi(tx, { launchId: instrument, userId: uid, side: 'buy', quoteUsd: p1xtenDolar(sizeP1x), kind: 'position-open', cantayaDokunma: true, paraDisarida: true, now });
    const entry = s.tokens > 0 ? p1xtenDolar(sizeP1x) / s.tokens : s.priceAfter;
    const p = await tx.skManipPosition.create({
      data: {
        id,
        instrument,
        userId: uid,
        side: g.side,
        marginP1x,
        leverage,
        qty: s.tokens,
        entry,
        liq: liquidationPrice(g.side, entry, leverage),
        gold,
        keyboardId,
        openKey: `${uid}:${instrument}`,
        openedAt: now,
      },
    });
    await likidasyonlariDenetle(tx, instrument, s.priceAfter, now);
    return { p, trade: s.trade, mark: s.priceAfter };
  });
  await islemSonrasi(sonuc.trade);
  yayinla({ tur: 'sk:manip', instrument });
  const guncel = await prisma.skManipPosition.findUniqueOrThrow({ where: { id } });
  return pozisyonDto(guncel, sonuc.mark, await klavyeOzetleri([guncel]));
}

type KapanisTuru = 'position-close' | 'liquidation' | 'trial-ended' | 'legend-lost';
const KAPANIS_SEBEBI: Record<KapanisTuru, ManipKapanisSebebi> = { 'position-close': 'manual', liquidation: 'liquidation', 'trial-ended': 'trial-ended', 'legend-lost': 'legend-lost' };

/**
 * Kapanış (manuel, likidasyon, deneme bitişi ya da taht kaybı): eğriye satış; ödeme = satış − ödünç
 * kısım (`closePayoutP1x`), gerçekleşen = ödeme − teminat. Transaction içinde. Deneme ve
 * taht kaybı kapanışı eğride sıradan bir kapanış satışıdır (`position-close`); sebep satırda.
 */
async function pozisyonuKapatTx(tx: Tx, id: string, now: Date, kind: KapanisTuru): Promise<{ p: PozisyonSatiri; tradeId: string }> {
  const p = await tx.skManipPosition.findUnique({ where: { id } });
  if (!p) throw pozisyonYok();
  if (p.status !== SkManipPozisyonDurumu.OPEN) throw pozisyonAcikDegil();
  const egriTuru = kind === 'liquidation' ? 'liquidation' : 'position-close';
  const s = await egriIslemi(tx, { launchId: p.instrument, userId: p.userId, side: 'sell', tokens: p.qty, kind: egriTuru, cantayaDokunma: true, paraDisarida: true, now });
  const payoutP1x = closePayoutP1x(s.quoteP1x, p.marginP1x, p.leverage);
  if (payoutP1x > 0) {
    await applyMutationTx(tx, {
      userId: p.userId,
      kind: 'SK_MANIP_CLOSE',
      source: 'GAMEPLAY',
      deltaP1x: payoutP1x,
      idempotencyKey: POZISYON_KAPANIS_ANAHTARI(id),
      refId: id,
      pool: 'MAIN',
      description: `SK manip position ${id} ${kind}: $${(payoutP1x / P1X_PER_DOLAR).toFixed(2)} back`,
    });
  }
  const pnlP1x = payoutP1x - p.marginP1x;
  const guncel = await tx.skManipPosition.update({
    where: { id },
    data: { status: kind === 'liquidation' ? SkManipPozisyonDurumu.LIQUIDATED : SkManipPozisyonDurumu.CLOSED, openKey: null, closedAt: now, closePrice: s.priceAfter, pnlP1x, closeReason: KAPANIS_SEBEBI[kind] },
  });
  await tx.skManipRealized.create({ data: { instrument: p.instrument, userId: p.userId, kind: kind === 'liquidation' ? 'liquidation' : 'position', refId: id, pnlP1x, day: gunAnahtari(now), at: now } });
  if (kind === 'liquidation') logger.warn('sk.manip.liquidated', { positionId: id, instrument: p.instrument, liq: p.liq, price: s.priceAfter });
  return { p: guncel, tradeId: s.trade.id };
}
pozisyonKapaticisiniKaydet(async (tx, id, now, kind) => ({ closePrice: (await pozisyonuKapatTx(tx, id, now, kind)).p.closePrice }));

export async function pozisyonKapat(uid: string, id: string, now: Date = new Date()): Promise<PozisyonDto> {
  await hesapVarMi(uid);
  const sonuc = await prisma.$transaction(async (tx) => {
    const on = await tx.skManipPosition.findFirst({ where: { id, userId: uid }, select: { instrument: true } });
    if (!on) throw pozisyonYok();
    await lansmaniTut(tx, on.instrument);
    const r = await pozisyonuKapatTx(tx, id, now, 'position-close');
    await likidasyonlariDenetle(tx, on.instrument, r.p.closePrice ?? 0, now);
    return r;
  });
  const trade = await prisma.skTokenTrade.findUniqueOrThrow({ where: { id: sonuc.tradeId } });
  await islemSonrasi(trade);
  yayinla({ tur: 'sk:manip', instrument: sonuc.p.instrument });
  return pozisyonDto(sonuc.p, null, await klavyeOzetleri([sonuc.p]));
}

/**
 * Deneme bitişi (KARAR 75 b; `manip.deneme` çağırır): pozisyon eğriye gerçek satışla
 * `trial-ended` kapanır — manuel kapanışla aynı ödeme, aynı gerçekleşen kaydı, aynı yayın.
 * Başka yol (oyuncu, likidasyon) önce kapattıysa `false`.
 */
export async function pozisyonuDenemeIleKapat(id: string, now: Date): Promise<boolean> {
  return pozisyonuSistemKapat(id, now, 'trial-ended');
}

/**
 * Taht kaybı (KARAR 75 b + efsane #8; `manip.deneme` › `efsaneKaybindaManipleriKapat` çağırır):
 * kaybedilen Satoshi's Keyboard'la açılmış pozisyon eğriye gerçek satışla `legend-lost`
 * kapanır — deneme bitişiyle aynı yol, aynı ödeme formülü. Başka yol önce kapattıysa `false`.
 */
export async function pozisyonuEfsaneKaybiIleKapat(id: string, now: Date): Promise<boolean> {
  return pozisyonuSistemKapat(id, now, 'legend-lost');
}

/** Oyuncunun eylemi olmayan kapanış (deneme bitişi · taht kaybı): tek yol. */
async function pozisyonuSistemKapat(id: string, now: Date, kind: 'trial-ended' | 'legend-lost'): Promise<boolean> {
  const sonuc = await prisma.$transaction(async (tx) => {
    const on = await tx.skManipPosition.findUnique({ where: { id }, select: { instrument: true } });
    if (!on) return null;
    await lansmaniTut(tx, on.instrument);
    const p = await tx.skManipPosition.findUniqueOrThrow({ where: { id }, select: { status: true } });
    if (p.status !== SkManipPozisyonDurumu.OPEN) return null;
    const r = await pozisyonuKapatTx(tx, id, now, kind);
    await likidasyonlariDenetle(tx, on.instrument, r.p.closePrice ?? 0, now);
    return r;
  });
  if (!sonuc) return false;
  const trade = await prisma.skTokenTrade.findUniqueOrThrow({ where: { id: sonuc.tradeId } });
  await islemSonrasi(trade);
  yayinla({ tur: 'sk:manip', instrument: sonuc.p.instrument });
  return true;
}

// ── OKUMALAR ────────────────────────────────────────────────────────────────

export interface SeritSatiri {
  at: string;
  side: 'buy' | 'sell';
  kind: string;
  price: number;
  tokens: number;
  quoteUsd: number;
  venue: 'curve' | 'book';
  mine: boolean;
}

/** Gerçek işlemler, en yeni başta, AD YOK (`mine` yalnız kendi satırların). */
export async function serit(uid: string, instrument: string, limit = SERIT_UZUNLUGU): Promise<{ instrument: string; rows: SeritSatiri[] }> {
  await hesapVarMi(uid);
  await enstrumanFiyati(prisma, instrument);
  const rows = await prisma.skTokenTrade.findMany({ where: { launchId: instrument }, orderBy: { seq: 'desc' }, take: Math.max(1, Math.min(200, limit)) * 2 });
  // `book` dolumu iki satır (alıcı/satıcı); şeritte bir kez, alıcı tarafından okunur.
  const gorulen = new Set<string>();
  const out: SeritSatiri[] = [];
  for (const t of rows) {
    if (t.kind === 'book') {
      if (t.refId && gorulen.has(t.refId)) continue;
      if (t.refId) gorulen.add(t.refId);
    }
    out.push({ at: iso(t.at), side: t.side === SkTokenIslemYonu.BUY ? 'buy' : 'sell', kind: t.kind, price: t.priceAfter, tokens: t.tokens, quoteUsd: p1xtenDolar(t.quoteP1x), venue: t.kind === 'book' ? 'book' : 'curve', mine: t.userId === uid });
    if (out.length >= limit) break;
  }
  return { instrument, rows: out };
}

export interface BalinaDto {
  at: string;
  kind: string;
  sizeUsd: number;
  priceBefore: number;
  priceAfter: number;
  movePct: number;
}

/** Pencerenin en büyük gerçek işlemleri — kimlik YOK; kimse yoksa `[]`. */
export async function balinaUyarilari(uid: string, instrument: string, now: Date = new Date()): Promise<{ instrument: string; windowMs: number; whales: BalinaDto[] }> {
  await hesapVarMi(uid);
  await enstrumanFiyati(prisma, instrument);
  const etkiler = await prisma.skManipImpact.findMany({ where: { instrument, at: { gt: new Date(now.getTime() - BALINA_PENCERESI_MS), lte: now } }, orderBy: { sizeUsd: 'desc' }, take: 200 });
  const secilen = balinalar(etkiler.map((e) => ({ ...e, at: e.at.getTime() })), now.getTime(), BALINA_PENCERESI_MS, BALINA_SAYISI);
  return {
    instrument,
    windowMs: BALINA_PENCERESI_MS,
    whales: secilen.map((e) => ({ at: iso(e.at), kind: e.kind, sizeUsd: e.sizeUsd, priceBefore: e.priceBefore, priceAfter: e.priceAfter, movePct: e.priceBefore > 0 ? e.priceAfter / e.priceBefore - 1 : 0 })),
  };
}

export interface BoardSatiri {
  rank: number;
  username: string;
  pnlUsd: number;
  trades: number;
}

/** Günün gerçekleşen kâr/zararı (UTC gün). Kimse yoksa `rows: []`, `me: null`. Kesim kulvarını S3-A takar. */
export async function board(uid: string, now: Date = new Date()): Promise<{ day: string; rows: BoardSatiri[]; me: (BoardSatiri & { unranked: boolean }) | null }> {
  await hesapVarMi(uid);
  const day = gunAnahtari(now);
  const toplam = await prisma.skManipRealized.groupBy({ by: ['userId'], where: { day }, _sum: { pnlP1x: true }, _count: { _all: true } });
  const sirali = toplam
    .map((t) => ({ userId: t.userId, pnlP1x: t._sum.pnlP1x ?? 0, trades: t._count._all }))
    .sort((a, b) => b.pnlP1x - a.pnlP1x || a.userId.localeCompare(b.userId));
  const users = await prisma.user.findMany({ where: { id: { in: sirali.map((s) => s.userId) } }, select: { id: true, username: true } });
  const ad = new Map(users.map((u) => [u.id, u.username]));
  const rows = sirali.map((s, i) => ({ rank: i + 1, username: ad.get(s.userId) ?? '—', pnlUsd: p1xtenDolar(s.pnlP1x), trades: s.trades }));
  const beni = sirali.findIndex((s) => s.userId === uid);
  return { day, rows: rows.slice(0, 100), me: beni >= 0 ? { ...rows[beni]!, unranked: false } : null };
}

export interface BenimDurumum {
  instrument: string;
  bag: { amount: number; devAmount: number; costUsd: number } | null;
  openOrders: EmirDto[];
  position: PozisyonDto | null;
  markPrice: number;
}

export async function benimDurumum(uid: string, instrument: string): Promise<BenimDurumum> {
  await hesapVarMi(uid);
  const f = await enstrumanFiyati(prisma, instrument);
  const [bag, orders, position] = await Promise.all([
    prisma.skTokenBag.findUnique({ where: { launchId_userId: { launchId: instrument, userId: uid } } }),
    prisma.skManipOrder.findMany({ where: { instrument, userId: uid, status: SkManipEmirDurumu.OPEN }, orderBy: { createdAt: 'desc' } }),
    prisma.skManipPosition.findUnique({ where: { openKey: `${uid}:${instrument}` } }),
  ]);
  return {
    instrument,
    bag: bag && bag.amount > 1e-9 ? { amount: bag.amount, devAmount: bag.devAmount, costUsd: p1xtenDolar(bag.costBasisP1x) } : null,
    openOrders: orders.map(emirDto),
    position: position ? pozisyonDto(position, f.price, await klavyeOzetleri([position])) : null,
    markPrice: f.price,
  };
}

export async function pozisyonlarim(uid: string): Promise<{ positions: PozisyonDto[] }> {
  await hesapVarMi(uid);
  const rows = await prisma.skManipPosition.findMany({ where: { userId: uid }, orderBy: { openedAt: 'desc' }, take: 100 });
  const ids = [...new Set(rows.map((p) => p.instrument))];
  const launches = await prisma.skTokenLaunch.findMany({ where: { id: { in: ids } } });
  const mark = new Map(launches.map((l) => [l.id, curvePrice(egri(l))]));
  const klavyeler = await klavyeOzetleri(rows);
  return { positions: rows.map((p) => pozisyonDto(p, mark.get(p.instrument) ?? null, klavyeler)) };
}
