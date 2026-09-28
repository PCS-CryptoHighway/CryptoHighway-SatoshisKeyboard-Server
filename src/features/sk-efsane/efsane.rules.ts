/**
 * efsane — Satoshi's Keyboard · konsey · oy · hall SAF kuralları (M3 · S3-B, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prototipin kuralları (`sk-topluluk/legend.rules.ts` · `community.rules.ts`
 * · `competition.rules.ts`) AYNEN kullanılır; burası yalnız servisin
 * gerçek satırlarla çalışması için gereken küçük saf adımları ekler:
 * serinin bugün canlı olup olmadığı, konsey koltuk değişimleri, oy sayımı,
 * sezon penceresi, bekçi zincirinin bütünlüğü, devrin koşulları.
 *
 * Sayılar DEĞİŞMEZ (DERSLER KARAR 10): bedel `LEGEND_PRICE_KEY` 0,21 KEYS,
 * kalkan `PROTECTION_KEY` ≤ 1 KEYS, 21 koltuk, sezon `DEMO.seasons.lengthDays`.
 * Kaynak: `M3-MIMARI-NOTU.md` §5.8 · §9 D6–D8.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Saat her fonksiyona `now` olarak gelir.
 */

import { DEMO } from '../sk-cekirdek/sk.config'
import { COUNCIL_SEATS, council, type PalOwner, type Seat } from '../sk-topluluk/community.rules'
import { DAY_MS, utcMidnight } from '../sk-topluluk/competition.rules'
import { LEGEND_PRICE_KEY } from '../sk-topluluk/legend.rules'

// ---------- Daily Streak: bugün canlı mı ----------

/**
 * CH serisi (`UserMissionProgress`) yalnız EYLEMDE güncellenir; kırılma bir
 * sonraki eyleme dek satırda görünmez. Konsey "seri kırılınca koltuk HEMEN
 * gider" der — o yüzden seri, son eylem günü dün ya da bugünse canlıdır,
 * değilse 0 sayılır (CH `kirilmaGercegi` ile aynı ölçü: son gün < bugün − 1).
 */
export function liveStreak(currentStreak: number, lastActiveMs: number | null, now: number): number {
  if (currentStreak <= 0 || lastActiveMs == null) return 0
  return utcMidnight(lastActiveMs) >= utcMidnight(now) - DAY_MS ? currentStreak : 0
}

// ---------- Konsey: koltuk değişimleri ----------

export type SeatRow = { seat: number; handle: string; streak: number }
export type SeatHandover = { seat: number; lost: string; to: string | null; toStreak: number | null }

/**
 * Dünkü ve bugünkü konseyi karşılaştırır: bugün koltuğu olmayan dünkü üye
 * koltuğunu kaybetmiştir; yerine bugün yeni oturanlar sırayla gelir.
 * Yeni gelen yoksa `to` null (koltuk boş kaldı — PAL sahibi yetmedi).
 */
export function seatHandovers(yesterday: readonly SeatRow[], today: readonly SeatRow[]): SeatHandover[] {
  const bugunAdlar = new Set(today.map((s) => s.handle))
  const dunAdlar = new Set(yesterday.map((s) => s.handle))
  const giden = yesterday.filter((s) => !bugunAdlar.has(s.handle)).sort((a, b) => a.seat - b.seat)
  const gelen = today.filter((s) => !dunAdlar.has(s.handle)).sort((a, b) => a.seat - b.seat)
  return giden.map((g, i) => ({ seat: g.seat, lost: g.handle, to: gelen[i]?.handle ?? null, toStreak: gelen[i]?.streak ?? null }))
}

/** 21 koltuk: dolu olanlar `council()` sırasıyla, eksikler BOŞ (uydurma üye yok). */
export function councilSeats(owners: readonly PalOwner[]): { seats: Array<Seat | { seat: number; empty: true }>; filled: number; waitlist: PalOwner[] } {
  const { seats, waitlist } = council(owners)
  const all: Array<Seat | { seat: number; empty: true }> = [...seats]
  for (let i = seats.length; i < COUNCIL_SEATS; i++) all.push({ seat: i + 1, empty: true })
  return { seats: all, filled: seats.length, waitlist }
}

// ---------- Oy sayımı ----------

export type Ballot = { optionKey: string; weightKey: number }
export type Tally = {
  options: Array<{ key: string; weightKey: number; voters: number }>
  totalWeightKey: number
  voters: number
  winner: string | null
  tie: boolean
}

/**
 * Gerçek oyların toplamı. En ağır seçenek kazanır; en ağır iki seçenek eşitse
 * kazanan YOK (`tie`) — sıra ya da ad bir beraberliği bozmaz. Hiç oy yoksa
 * kazanan yok, beraberlik de yok.
 */
export function tallyVotes(optionKeys: readonly string[], ballots: readonly Ballot[]): Tally {
  const map = new Map(optionKeys.map((k) => [k, { key: k, weightKey: 0, voters: 0 }]))
  for (const b of ballots) {
    const o = map.get(b.optionKey)
    if (!o) continue
    o.weightKey += Math.max(0, b.weightKey)
    o.voters += 1
  }
  const options = [...map.values()]
  const totalWeightKey = options.reduce((n, o) => n + o.weightKey, 0)
  const voters = options.reduce((n, o) => n + o.voters, 0)
  const sirali = [...options].sort((a, b) => b.weightKey - a.weightKey)
  const ilk = sirali[0]
  if (!ilk || ilk.weightKey <= 0) return { options, totalWeightKey, voters, winner: null, tie: false }
  const tie = (sirali[1]?.weightKey ?? -1) === ilk.weightKey
  return { options, totalWeightKey, voters, winner: tie ? null : ilk.key, tie }
}

// ---------- Sezon ----------

export const SEASON_DAYS = DEMO.seasons.lengthDays

/** Sezon penceresi: `from` UTC gün başına oturur, uzunluk `SEASON_DAYS`. */
export function seasonWindow(fromMs: number): { from: number; to: number } {
  const from = utcMidnight(fromMs)
  return { from, to: from + SEASON_DAYS * DAY_MS }
}

// ---------- Bekçi zinciri ----------

export type KeeperLink = { no: number; since: number; until: number | null }

/**
 * Kalıcı kaydın bütünlüğü (prototip m4: "unbroken chain of keepers with one
 * current keeper"): numaralar 1'den kesintisiz, en fazla bir güncel bekçi
 * (en yenisi), her bekçinin başlangıcı öncekinin bitişidir.
 */
export function chainIntact(records: readonly KeeperLink[]): boolean {
  const eskiden = [...records].sort((a, b) => a.no - b.no)
  for (let i = 0; i < eskiden.length; i++) {
    const r = eskiden[i]!
    if (r.no !== i + 1) return false
    const son = i === eskiden.length - 1
    if (son) {
      if (r.until !== null) return false
    } else {
      if (r.until === null || r.until !== eskiden[i + 1]!.since) return false
    }
  }
  return true
}

// ---------- Devir koşulları ----------

export type ClaimInput = {
  isKeeper: boolean
  walletConnected: boolean
  /** PAL kaynağı kurulu değilse null (M2 birleşmedi). */
  hasPal: boolean | null
  /** KEYS kaynağı kurulu değilse null (M3-A birleşmedi). */
  keyUnits: number | null
  keeperShielded: boolean
}

export type ClaimBlock = 'ALREADY_KEEPER' | 'WALLET_REQUIRED' | 'KEEPER_PROTECTED' | 'NOT_PAL_OWNER' | 'NO_KEYS'

/**
 * Taht devrinin koşulları ve ilk kırılan koşul (prototip ekranı: PAL · KEYS ·
 * kalkan; burada önce bekçi/KEYS kaynağı/hesap bağı, sonra kalkan · PAL · KEYS). Kaynağı kurulmamış koşul "sağlanmadı" sayılır —
 * kurulmamış bir şey sağlanmış gibi gösterilmez.
 */
export function claimCheck(i: ClaimInput): { requirements: { pal: boolean; keys: boolean; shieldDown: boolean; wallet: boolean }; block: ClaimBlock | null } {
  const requirements = {
    pal: i.hasPal === true,
    keys: i.keyUnits != null && i.keyUnits >= LEGEND_PRICE_KEY,
    shieldDown: !i.keeperShielded,
    wallet: i.walletConnected,
  }
  let block: ClaimBlock | null = null
  if (i.isKeeper) block = 'ALREADY_KEEPER'
  // KEYS oyunda yokken devir bütünüyle kapalıdır (`M3-MIMARI-NOTU.md` §8 S3-B:
  // "keyUnits yoksa NO_KEYS kapalı doğar") — öteki koşullar sorulmaz bile.
  else if (i.keyUnits == null) block = 'NO_KEYS'
  else if (!requirements.wallet) block = 'WALLET_REQUIRED'
  else if (!requirements.shieldDown) block = 'KEEPER_PROTECTED'
  else if (!requirements.pal) block = 'NOT_PAL_OWNER'
  else if (!requirements.keys) block = 'NO_KEYS'
  return { requirements, block }
}
