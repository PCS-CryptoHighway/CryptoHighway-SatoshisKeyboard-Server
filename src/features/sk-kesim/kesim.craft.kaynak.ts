/**
 * Craft (Ranked) KEYS kulvarlarının kaynağı — `tradeAvg` · `account`
 * (sk-craft-kulvar, 2026-10-02; M3 §5.1 · §10 #2; KEYS-PAKET notu F-1).
 *
 * Gerçek kayıt: kapanmış Ranked pozisyonları — `ActiveMission` `rulesVersion
 * SK_1` · `skMode RANKED` · `status CLOSED` · `matchId null` (maçlar arena
 * tahtasında), `closedAt ∈ [windowStart, cutoffAt)`. `GET /sk/terminal/lanes`
 * ile AYNI satır seçimi ve AYNI ölçü (`kesim.rules` › `craftOlculeri`).
 * `SkForgeLog` skor girdisi DEĞİLDİR (prototipte de değil); okunmaz. SALT OKUR.
 *
 * KAPI: Ranked bugün 409 `RANKED_NOT_OPEN` (M1-D K2). `girisAcik` =
 * `terminal.kapi` › `rankedAcikMi` — kapı kapalıyken bu kulvarlar listelenmez,
 * `SkLaneEntry` doğmaz, KEYS basılmaz, `keysKazanilir()` yanlış kalır (dürüst).
 * Ranked açıldığı gün kod değişmeden listelenir ve kesim KEYS öder.
 *
 * `team`: takılmaz — SK'de takım kaydı yok (`User.orderId` CH Orders'ıdır;
 * KARAR 28 b bir ad bir anlam). Haftalık/aylık: ayrı dilim (pencere-tipli kaynak).
 */
import prisma from '../../core/config/db'
import { rankedAcikMi } from '../sk-terminal/terminal.kapi'
import { kaynakTak, type LaneSource } from './kesim.kaynak'
import { craftOlculeri, type CraftOlcusu, type KulvarId } from './kesim.rules'

export const CRAFT_KAYNAK_IZI = 'ActiveMission:SK_1:RANKED:CLOSED'

const sayi = (d: { toNumber(): number } | null | undefined) => (d == null ? null : d.toNumber())

/** Pencere içindeki bütün oyuncuların Craft ölçüleri (tek sorgu, iki kulvar + işlem sayısı). */
export async function craftOlculeriPencerede(windowStart: number, cutoffAt: number): Promise<CraftOlcusu[]> {
  const satirlar = await prisma.activeMission.findMany({
    where: {
      rulesVersion: 'SK_1',
      skMode: 'RANKED',
      status: 'CLOSED',
      matchId: null,
      closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },
    },
    select: { userId: true, baseEnergy: true, payoutP1x: true },
  })
  return craftOlculeri(satirlar.map((s) => ({ userId: s.userId, marginUsd: (sayi(s.baseEnergy) ?? 0) / 100, payoutUsd: (sayi(s.payoutP1x) ?? 0) / 100 })))
}

/** Oyuncu → pencere içindeki Ranked işlem sayısı (`CutoffRecord.craftTrades`). */
export async function craftIslemSayilari(windowStart: number, cutoffAt: number): Promise<Map<string, number>> {
  return new Map((await craftOlculeriPencerede(windowStart, cutoffAt)).map((o) => [o.userId, o.trades]))
}

async function enEskiRanked(): Promise<number | null> {
  const r = await prisma.activeMission.findFirst({
    where: { rulesVersion: 'SK_1', skMode: 'RANKED', status: 'CLOSED', matchId: null, closedAt: { not: null } },
    orderBy: { closedAt: 'asc' },
    select: { closedAt: true },
  })
  return r?.closedAt?.getTime() ?? null
}

const craftKulvari = (lane: Extract<KulvarId, 'tradeAvg' | 'account'>): LaneSource => ({
  lane,
  source: `${CRAFT_KAYNAK_IZI}:${lane}`,
  async skorlar(windowStart, cutoffAt) {
    return (await craftOlculeriPencerede(windowStart, cutoffAt)).map((o) => ({ userId: o.userId, score: o[lane] }))
  },
  enEskiKayit: enEskiRanked,
  girisAcik: rankedAcikMi,
})

/** Craft · trade PnL average — Ranked işlemlerinin PnL % ortalaması. */
export const TRADE_AVG_KAYNAGI: LaneSource = craftKulvari('tradeAvg')
/** Craft · account % — Ranked Σ net / Σ teminat × 100. */
export const ACCOUNT_KAYNAGI: LaneSource = craftKulvari('account')

kaynakTak(TRADE_AVG_KAYNAGI)
kaynakTak(ACCOUNT_KAYNAGI)
