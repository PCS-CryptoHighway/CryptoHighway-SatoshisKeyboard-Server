/**
 * Uyanışın ilk strike'ı — sunucu açar, sunucu kapatır (M1-C, 2026-09-25)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `IOS-m1c/DURUM.md` › "C4c · STRIKE SUNUCU SÖZLEŞMESİ". Ekonomi
 * sayısı istemcide YOK; istemci yalnız çizer. Kural `strike.rules.ts`,
 * fiyat `strike.fiyat.ts`.
 *
 *  · Açılış canlı BTC ile; fiyat yoksa 409 `PRICE_OFFLINE` (SIM yok).
 *  · Oyuncu başına tek açık strike (veritabanının kısmi tekil indeksi);
 *    ikincisi 409 `STRIKE_OPEN`. "Revenge" = öncekinin kapanmasından sonra
 *    aynı uç.
 *  · Süre dolumu: kapanış fiyatı `endsAt` ANININ fiyatıdır, kim ne zaman
 *    işlerse işlesin (zamanlayıcı ya da ilk okuma). O an ölçülemediyse
 *    strike `VOID` olur: sonuç uydurulmaz, gold verilmez.
 *  · Gold yalnız hesabın İLK sonuçlanan strike'ına, CH'nin ekonomi
 *    geçidinden (`applyMutationTx`, anahtar `sk-first-strike:<uid>`).
 *  · Alan (field) öteki GERÇEK oyuncuların son 24 saatteki sonuçlarıdır;
 *    kimse yoksa dürüst boş.
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import { randomUUID } from 'crypto';

import { Prisma, SkStrikeDurum } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { kesinJsonYaz } from '../../utils/kesinJson';
import { applyMutationTx } from '../memoryCore/economy.service';
import type { Position, Side } from '../sk-piyasa/perps.rules';
import { kaydiImzalaVarsa } from '../sk-terminal/terminal.imza'; // S2-b'
import { strikeKaydiSatirdan } from '../sk-terminal/terminal.service'; // Server-3 (g): imza satırdan
import { canliOyuncuSayisi, type StrikeFiyatKaynagi } from './strike.fiyat';
import {
  ALAN_PENCERE_MS,
  SK_UCRET_BPS,
  STRIKE_SURE_MS,
  strikeAc as kuralAc,
  strikeAlani,
  strikeGoldu,
  strikeIsaretle,
  strikeKapat,
  type Alan,
  type SonucDokumu,
  ilkStrikeAltinAnahtari,
} from './strike.rules';

type Satir = Prisma.SkStrikeGetPayload<object>;

export interface StrikeAcilisi {
  strikeId: string;
  side: Side;
  marketId: string;
  openedAt: string;
  endsAt: string;
  entryPrice: number;
  markAtOpen: number;
  margin: number;
  leverage: number;
  size: number;
  /** Açılışta ödenen ücret ve KARAR 3 oranı — ekranda tek satır. */
  openFee: number;
  feeBps: number;
  waived: false;
}

export interface StrikeCanli {
  strikeId: string;
  status: 'OPEN';
  side: Side;
  endsAt: string;
  remainingMs: number;
  /** false = şu an taze fiyat yok (OFFLINE); sayılar null, uydurulmaz. */
  live: boolean;
  price: number | null;
  pnlNet: number | null;
  pnlPct: number | null;
}

export interface StrikeSonucu {
  strikeId: string;
  status: 'SETTLED' | 'VOID';
  side: Side;
  openedAt: string;
  closedAt: string;
  reason: string;
  entryPrice: number;
  exitPrice: number | null;
  pnlNet: number | null;
  pnlPct: number | null;
  won: boolean | null;
  gold: number;
  gross: number | null;
  costs: SonucDokumu['costs'] | null;
  movePct: number | null;
  breakEvenMovePct: number | null;
  /** `strikers` = pencerede strike yapan öteki oyuncular; `playersLive` = şu an bağlı oyuncular (ölçülemezse null). */
  field: (Alan & { playersLive: number | null }) | null;
}

const ALTIN_ANAHTARI = ilkStrikeAltinAnahtari;

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before the strike', undefined, 'ACCOUNT_REQUIRED');
}

const fiyatYok = () =>
  new HttpError(409, 'Live BTC price is not available', undefined, 'PRICE_OFFLINE');

/*
 * Gösterim sayıları İMZANIN KAYNAĞINDAN (DENETIM-FLOAT-2026-10-02 › B): `position` ve
 * `result` ham `::jsonb` (kayıpsız); `strikeKaydiSatirdan` kanonu aynı alanlardan kurar.
 * `Float` sütunlar (`entryPrice`, `exitPrice`, `pnlNet`, `pnlPct` …) 16 haneye kırpılır →
 * yalnız sorgu ve sıralama (`alanOlc`) için kalır. Böylece DTO = imza = gösterim.
 */
function acilisGovdesi(s: Satir): StrikeAcilisi {
  const p = s.position as unknown as Position;
  return {
    strikeId: s.id,
    side: s.side as Side,
    marketId: s.marketId,
    openedAt: s.openedAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    entryPrice: p.entryPrice,
    markAtOpen: p.markAtOpen,
    margin: p.margin,
    leverage: p.leverage,
    size: p.size,
    openFee: p.openFee,
    feeBps: SK_UCRET_BPS,
    waived: false,
  };
}

/** Öteki gerçek oyuncuların pencere içindeki sonuçları → alan. */
async function alanOlc(uid: string, pnlPct: number, t: Date): Promise<Alan> {
  const akran = await prisma.skStrike.findMany({
    where: {
      status: SkStrikeDurum.SETTLED,
      userId: { not: uid },
      closedAt: { gte: new Date(t.getTime() - ALAN_PENCERE_MS), lte: t },
      pnlPct: { not: null },
    },
    select: { userId: true, pnlPct: true, user: { select: { username: true } } },
  });
  return strikeAlani(
    pnlPct,
    akran.map((a) => ({ userId: a.userId, handle: a.user.username, pnlPct: a.pnlPct as number })),
  );
}

async function sonucGovdesi(s: Satir): Promise<StrikeSonucu> {
  const d = (s.result ?? null) as unknown as SonucDokumu | null;
  const settled = s.status === SkStrikeDurum.SETTLED && d != null && s.pnlPct != null;
  const p = s.position as unknown as Position;
  return {
    strikeId: s.id,
    status: s.status as 'SETTLED' | 'VOID',
    side: s.side as Side,
    openedAt: s.openedAt.toISOString(),
    closedAt: (s.closedAt as Date).toISOString(),
    reason: s.closeReason ?? '',
    entryPrice: p.entryPrice,
    // Sayılar `result`tan (imzanın kaynağı); VOID'de döküm yok → sütunlar (null).
    exitPrice: settled ? d.exitPrice : s.exitPrice,
    pnlNet: settled ? d.pnlNet : s.pnlNet,
    pnlPct: settled ? d.pnlPct : s.pnlPct,
    won: s.won,
    gold: s.gold,
    gross: settled ? d.gross : null,
    costs: settled ? d.costs : null,
    movePct: settled ? d.movePct : null,
    breakEvenMovePct: settled ? d.breakEvenMovePct : null,
    field: settled
      ? { ...(await alanOlc(s.userId, s.pnlPct as number, s.closedAt as Date)), playersLive: await canliOyuncuSayisi() }
      : null,
  };
}

/**
 * Kapanışı yazar. Koşullu `updateMany` (status OPEN → …) sahiplenmedir:
 * zamanlayıcı ile manuel kapanış yarışırsa yalnız biri yazar, öteki
 * kazananın satırını okur. Gold aynı transaction'da, ekonomi geçidinin
 * idempotency anahtarıyla — ikinci sonuç `replayed` olur, gold 0 kalır.
 */
async function sonuclandir(
  s: Satir,
  reason: 'manual' | 'strike-timer',
  fiyat: number | null,
  kapanis: Date,
): Promise<Satir> {
  await prisma.$transaction(async (tx) => {
    if (fiyat == null) {
      await tx.skStrike.updateMany({
        where: { id: s.id, status: SkStrikeDurum.OPEN },
        data: { status: SkStrikeDurum.VOID, closedAt: kapanis, closeReason: 'price-offline' },
      });
      return;
    }
    const d = strikeKapat(s.position as unknown as Position, fiyat, kapanis.getTime(), reason);
    const r = await tx.skStrike.updateMany({
      where: { id: s.id, status: SkStrikeDurum.OPEN },
      data: {
        status: SkStrikeDurum.SETTLED,
        closedAt: kapanis,
        closeReason: reason,
        exitPrice: d.exitPrice,
        pnlNet: d.pnlNet,
        pnlPct: d.pnlPct,
        won: d.won,
      },
    });
    if (r.count === 0) return; // başka bir yol önce kapattı
    // Server-3 (g): döküm HAM `::jsonb` ile yazılır — Prisma Json yazımı JS double'ı
    // 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › M9: 100 bin kapanışta 176
    // `exitPrice` kanonu değişiyor, imza düşüyordu). JSON.stringify double'ı kaybetmez.
    await tx.$executeRaw`UPDATE "SkStrike" SET "result" = ${JSON.stringify(d)}::jsonb WHERE "id" = ${s.id}`;
    // S2-b': First Strike imzalı kayda girer — terminalle aynı kanon V2 + Ed25519.
    // İmza YAZILAN satırdan, DTO'nun (`/sk/terminal/trades`) kurduğu AYNI fonksiyonla
    // (terminal kapanış kalıbı): imzalanan metin = okunan metin. Anahtar yoksa null (K4).
    const yazilan = await tx.skStrike.findUniqueOrThrow({ where: { id: s.id } });
    const imza = kaydiImzalaVarsa(strikeKaydiSatirdan(yazilan).t);
    if (imza) await tx.skStrike.update({ where: { id: s.id }, data: imza });

    const gold = strikeGoldu(true, d.won);
    const { replayed } = await applyMutationTx(tx, {
      userId: s.userId,
      kind: 'MINIGAME_REWARD',
      source: 'GAMEPLAY',
      deltaGold: gold,
      idempotencyKey: ALTIN_ANAHTARI(s.userId),
      refId: s.id,
      description: `SK first strike (${d.won ? 'win' : 'loss'})`,
    });
    if (!replayed) await tx.skStrike.update({ where: { id: s.id }, data: { gold } });
  });
  return prisma.skStrike.findUniqueOrThrow({ where: { id: s.id } });
}

async function suresiDolduysaKapat(s: Satir, kaynak: StrikeFiyatKaynagi, now: Date): Promise<Satir> {
  if (s.status !== SkStrikeDurum.OPEN || now < s.endsAt) return s;
  const f = await kaynak.olc(s.endsAt.getTime());
  return sonuclandir(s, 'strike-timer', f?.price ?? null, s.endsAt);
}

async function strikeOku(uid: string, id: string): Promise<Satir> {
  const s = await prisma.skStrike.findFirst({ where: { id, userId: uid } });
  if (!s) throw new HttpError(404, 'Strike not found', undefined, 'STRIKE_NOT_FOUND');
  return s;
}

export async function strikeBaslat(
  uid: string,
  side: Side,
  kaynak: StrikeFiyatKaynagi,
  now: Date = new Date(),
): Promise<StrikeAcilisi> {
  await hesapVarMi(uid);

  // Süresi dolmuş ama henüz işlenmemiş açık strike "revenge"i kilitlemesin.
  const acik = await prisma.skStrike.findFirst({ where: { userId: uid, status: SkStrikeDurum.OPEN } });
  if (acik) {
    const son = await suresiDolduysaKapat(acik, kaynak, now);
    if (son.status === SkStrikeDurum.OPEN) {
      throw new HttpError(409, 'A strike is already running', { strikeId: acik.id }, 'STRIKE_OPEN');
    }
  }

  const f = await kaynak.olc(now.getTime());
  if (!f) throw fiyatYok();

  const id = randomUUID();
  const pos = kuralAc({ id, side, markPrice: f.price, now: now.getTime() });
  try {
    // Konum (kapanış ve işaretleme onu okur) HAM `::jsonb` ile — Prisma Json yazımı
    // double'ı 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › B; 3 000 açılışın
    // 1 830'unda en az bir alan). Yer tutucu + kesin yazım aynı transaction'da.
    const s = await prisma.$transaction(async (tx) => {
      await tx.skStrike.create({
        data: {
          id,
          userId: uid,
          side,
          marketId: pos.marketId,
          position: {},
          entryPrice: pos.entryPrice,
          markAtOpen: pos.markAtOpen,
          margin: pos.margin,
          leverage: pos.leverage,
          openedAt: now,
          endsAt: new Date(now.getTime() + STRIKE_SURE_MS),
        },
      });
      await kesinJsonYaz(tx, 'SkStrike', id, { position: pos });
      return tx.skStrike.findUniqueOrThrow({ where: { id } });
    });
    return acilisGovdesi(s);
  } catch (e) {
    // Kısmi tekil indeks: aynı anda iki açılış — kaybeden 409.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new HttpError(409, 'A strike is already running', undefined, 'STRIKE_OPEN');
    }
    throw e;
  }
}

export async function strikeDurumu(
  uid: string,
  id: string,
  kaynak: StrikeFiyatKaynagi,
  now: Date = new Date(),
): Promise<StrikeCanli | StrikeSonucu> {
  await hesapVarMi(uid);
  const s = await suresiDolduysaKapat(await strikeOku(uid, id), kaynak, now);
  if (s.status !== SkStrikeDurum.OPEN) return sonucGovdesi(s);

  const f = await kaynak.olc(now.getTime());
  const m = f ? strikeIsaretle(s.position as unknown as Position, f.price, now.getTime()) : null;
  return {
    strikeId: s.id,
    status: 'OPEN',
    side: s.side as Side,
    endsAt: s.endsAt.toISOString(),
    remainingMs: Math.max(0, s.endsAt.getTime() - now.getTime()),
    live: m != null,
    price: m?.price ?? null,
    pnlNet: m?.pnlNet ?? null,
    pnlPct: m?.pnlPct ?? null,
  };
}

export async function strikeKapatUc(
  uid: string,
  id: string,
  kaynak: StrikeFiyatKaynagi,
  now: Date = new Date(),
): Promise<StrikeSonucu> {
  await hesapVarMi(uid);
  let s = await suresiDolduysaKapat(await strikeOku(uid, id), kaynak, now);
  if (s.status === SkStrikeDurum.OPEN) {
    const f = await kaynak.olc(now.getTime());
    if (!f) throw fiyatYok(); // strike açık kalır; süre dolunca sunucu kapatır
    s = await sonuclandir(s, 'manual', f.price, now);
  }
  return sonucGovdesi(s);
}

/** Zamanlayıcının çağrısı: oyuncu hiç geri gelmese de strike süresinde kapanır. */
export async function strikeSuresiDoldu(id: string, kaynak: StrikeFiyatKaynagi, now: Date = new Date()): Promise<void> {
  const s = await prisma.skStrike.findUnique({ where: { id } });
  if (s) await suresiDolduysaKapat(s, kaynak, now);
}
