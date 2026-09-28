/**
 * SK PERPS AKIŞI — servis (M3 · S4-D, 2026-09-28; M3-MIMARI-NOTU §4.1 · §5.6)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak tek: `ActiveMission` (`rulesVersion SK_1`, `skMode` dolu) — h.30
 * tek defter; ikinci pozisyon tablosu yok. Kural ve eşik `akis.rules.ts`.
 * Web (K10 `PerpsFlowPanel`) ve iOS (`SKAkisPaneli`) AYNI DTO'yu okur;
 * sözleşme tablosu Server DURUM › M3 · S4-D.
 *
 *   GET /sk/flow               şu an AÇIK büyük pozisyonlar + son 10 dk'nın
 *                              büyük likidasyonları + liq10m (panelin tek çağrısı)
 *   GET /sk/flow/totals        açık büyük pozisyon sayıları + liq10m
 *   GET /sk/flow/liquidations  son 24 saatin büyük likidasyonları
 *   WS  `sk` › `sk:flow`       büyük açılış/kapanış ve HER likidasyon
 *
 * Boş piyasada boş liste döner — sayı uydurulmaz, "0" satırı çizilmez.
 *
 * ═══ LİKİDASYON → SOHBET ══════════════════════════════════════════════════
 * Gözcünün (M1-D S1-c) likidasyonu `terminal.service › pozisyonuKapat` →
 * `terminalOlayiYayinla('CLOSED')` yolundan geçer; bu yol `akisOlayi`nı
 * çağırır (tek kanca: manuel, gözcü ve "hepsini kapat" aynı yerden geçer).
 * Büyük likidasyon karesi `chat: 'world'` taşır: istemci onu dünya
 * sohbetine SİSTEM satırı olarak çizer. `ChatMessage` tablosuna YAZILMAZ —
 * mesajın göndereni bir kullanıcı olmak zorunda (`senderId` FK) ve "sistem"
 * adına kullanıcı satırı açmak sahte oyuncu olurdu.
 */
import type { ActiveMission } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { yayinla } from '../sk/sk.yayin';
import { istemciDolari, pozisyonP1x, sayi } from '../sk-terminal/p1x';
import { dbdenYon } from '../sk-terminal/terminal.adapter';
import {
  AKIS_ESIK_KODU,
  AKIS_ESIK_USD,
  AKIS_LIKIDASYON_GERI_MS,
  AKIS_PENCERE_MS,
  AKIS_SATIR,
  anonimKimlik,
  boyutBandi,
  buyukMu,
  type BoyutBandi,
} from './akis.rules';

type Satir = Pick<ActiveMission, 'id' | 'symbol' | 'side' | 'skMode' | 'energyP1x' | 'baseEnergy' | 'openedAt' | 'closedAt'>;

const SECIM = {
  id: true,
  symbol: true,
  side: true,
  skMode: true,
  energyP1x: true,
  baseEnergy: true,
  openedAt: true,
  closedAt: true,
} as const;

/** SK satırı: yalnız SK_1 kural sürümü ve Fun/Ranked modu (Classic akışa girmez). */
const SK_SATIRI = { rulesVersion: 'SK_1', skMode: { not: null } } as const;

export type AkisSatiri = {
  id: string;
  kind: 'open' | 'liquidation';
  marketId: string;
  side: 'long' | 'short';
  mode: 'fun' | 'ranked';
  leverage: number;
  band: BoyutBandi;
  at: string;
};

export type AkisEsigi = { usd: number; op: 'gte'; sourceCode: string };

export const akisEsigi = (): AkisEsigi => ({ usd: AKIS_ESIK_USD, op: 'gte', sourceCode: AKIS_ESIK_KODU });

const boyutUsd = (r: Pick<Satir, 'energyP1x'>) => (sayi(r.energyP1x) ?? 0) / 100;

function kaldirac(r: Pick<Satir, 'energyP1x' | 'baseEnergy'>): number {
  const margin = (sayi(r.baseEnergy) ?? 0) / 100;
  return margin > 0 ? Math.round((boyutUsd(r) / margin) * 10) / 10 : 0;
}

function satirDto(r: Satir, kind: AkisSatiri['kind']): AkisSatiri | null {
  const band = boyutBandi(boyutUsd(r));
  if (!band) return null;
  const an = kind === 'liquidation' ? r.closedAt : r.openedAt;
  if (!an) return null;
  return {
    id: anonimKimlik(r.id),
    kind,
    marketId: r.symbol,
    side: dbdenYon(r.side),
    mode: r.skMode === 'RANKED' ? 'ranked' : 'fun',
    leverage: kaldirac(r),
    band,
    at: an.toISOString(),
  };
}

const esikP1x = () => pozisyonP1x(AKIS_ESIK_USD);

/** Son `AKIS_PENCERE_MS`te likidasyona giden HER SK pozisyonunun boyut toplamı (başlık). */
export async function likidasyon10dk(now: Date = new Date()) {
  const bas = new Date(now.getTime() - AKIS_PENCERE_MS);
  const satirlar = await prisma.activeMission.findMany({
    where: { ...SK_SATIRI, status: 'CLOSED', closeReason: 'LIQUIDATION', closedAt: { gte: bas, lte: now } },
    select: { side: true, energyP1x: true },
  });
  let longs = 0;
  let shorts = 0;
  for (const r of satirlar) {
    if (dbdenYon(r.side) === 'long') longs += boyutUsd(r);
    else shorts += boyutUsd(r);
  }
  return { longs: istemciDolari(longs), shorts: istemciDolari(shorts), count: satirlar.length };
}

async function acikBuyukler(now: Date): Promise<Satir[]> {
  return prisma.activeMission.findMany({
    where: { ...SK_SATIRI, status: 'OPEN', openedAt: { lte: now }, energyP1x: { gte: esikP1x() } },
    orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
    select: SECIM,
  });
}

async function buyukLikidasyonlar(bas: Date, now: Date): Promise<Satir[]> {
  return prisma.activeMission.findMany({
    where: {
      ...SK_SATIRI,
      status: 'CLOSED',
      closeReason: 'LIQUIDATION',
      closedAt: { gte: bas, lte: now },
      energyP1x: { gte: esikP1x() },
    },
    orderBy: [{ closedAt: 'desc' }, { id: 'desc' }],
    take: AKIS_SATIR,
    select: SECIM,
  });
}

const dolu = (x: AkisSatiri | null): x is AkisSatiri => x !== null;

// ── GET /sk/flow ────────────────────────────────────────────────────────────
/** Panelin tek çağrısı: şu an açık büyük pozisyonlar + son 10 dk'nın büyük likidasyonları, en yeni önce. */
export async function akis(now: Date = new Date()) {
  const [acik, liq, liq10m] = await Promise.all([
    acikBuyukler(now),
    buyukLikidasyonlar(new Date(now.getTime() - AKIS_PENCERE_MS), now),
    likidasyon10dk(now),
  ]);
  const items = [...acik.map((r) => satirDto(r, 'open')), ...liq.map((r) => satirDto(r, 'liquidation'))]
    .filter(dolu)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id.localeCompare(b.id)))
    .slice(0, AKIS_SATIR);
  return { threshold: akisEsigi(), items, liq10m, windowMs: AKIS_PENCERE_MS, at: now.toISOString() };
}

// ── GET /sk/flow/totals ─────────────────────────────────────────────────────
/**
 * Yalnız SAYI (tutar değil): tek pozisyonlu bir odada "longs $X" o
 * pozisyonun tam boyutunu, yani bandın sakladığını açığa çıkarırdı.
 * Likidasyon toplamı başlık sözleşmesidir (M1-D) ve tutar taşır.
 */
export async function akisToplamlari(now: Date = new Date()) {
  const [acik, liq10m] = await Promise.all([acikBuyukler(now), likidasyon10dk(now)]);
  const pazarlar = new Map<string, { marketId: string; longs: number; shorts: number }>();
  let longs = 0;
  let shorts = 0;
  for (const r of acik) {
    const p = pazarlar.get(r.symbol) ?? { marketId: r.symbol, longs: 0, shorts: 0 };
    if (dbdenYon(r.side) === 'long') {
      p.longs++;
      longs++;
    } else {
      p.shorts++;
      shorts++;
    }
    pazarlar.set(r.symbol, p);
  }
  return {
    threshold: akisEsigi(),
    open: { count: acik.length, longs, shorts },
    byMarket: [...pazarlar.values()].sort((a, b) => a.marketId.localeCompare(b.marketId)),
    liq10m,
    windowMs: AKIS_PENCERE_MS,
    at: now.toISOString(),
  };
}

// ── GET /sk/flow/liquidations ───────────────────────────────────────────────
export async function akisLikidasyonlari(now: Date = new Date()) {
  const satirlar = await buyukLikidasyonlar(new Date(now.getTime() - AKIS_LIKIDASYON_GERI_MS), now);
  const items = satirlar.map((r) => satirDto(r, 'liquidation')).filter(dolu);
  return { threshold: akisEsigi(), items, sinceMs: AKIS_LIKIDASYON_GERI_MS, at: now.toISOString() };
}

// ── WS `sk:flow` ────────────────────────────────────────────────────────────
type OlaySatiri = Pick<ActiveMission, 'id' | 'rulesVersion' | 'skMode' | 'symbol' | 'side' | 'energyP1x' | 'baseEnergy' | 'status' | 'closeReason'>;

/**
 * Terminal olayından akış karesi. Yayın gereken yerler:
 *   · büyük pozisyon AÇILDI (`CREATED`) → akış listesi değişti;
 *   · büyük pozisyon KAPANDI (`CLOSED`) → listeden düştü;
 *   · HER likidasyon (`CLOSED` + LIQUIDATION) → liq10m değişti; büyükse
 *     ayrıca dünya sohbetine sistem satırı (`chat: 'world'`).
 * `UPDATED` (tetik düzenleme) akışı değiştirmez. Kare kimlik taşımaz.
 * Asla fırlatmaz: yayın bir bildirimdir, defter değil.
 */
export function akisKaresi(type: 'CREATED' | 'UPDATED' | 'CLOSED', r: OlaySatiri): Record<string, unknown> | null {
  if (r.rulesVersion !== 'SK_1' || !r.skMode || type === 'UPDATED') return null;
  const size = boyutUsd(r);
  const buyuk = buyukMu(size);
  const likidasyon = type === 'CLOSED' && r.closeReason === 'LIQUIDATION';
  if (!buyuk && !likidasyon) return null;
  const kind = type === 'CREATED' ? 'open' : likidasyon ? 'liquidation' : 'close';
  return {
    kind,
    id: anonimKimlik(r.id),
    large: buyuk,
    marketId: r.symbol,
    side: dbdenYon(r.side),
    leverage: kaldirac(r),
    band: boyutBandi(size),
    chat: likidasyon && buyuk ? 'world' : null,
  };
}

export function akisOlayi(type: 'CREATED' | 'UPDATED' | 'CLOSED', r: OlaySatiri, now: Date = new Date()): void {
  let kare: Record<string, unknown> | null;
  try {
    kare = akisKaresi(type, r);
  } catch (e) {
    logger.warn('sk-akis:frame.build_failed', { type, err: String(e) });
    return;
  }
  if (kare) void yayinla('sk:flow', kare, now);
}
