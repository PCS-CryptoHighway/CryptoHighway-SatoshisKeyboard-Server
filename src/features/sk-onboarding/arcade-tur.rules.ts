/**
 * Uyanışın arcade turu — kural (M1-C · C5d, 2026-09-26)
 *
 * Kaynak: `sk-prototype/src/screens/onboarding/ArcadeStage.tsx` +
 * `config/demo-params.ts` › `arcade` (sunucuda `sk.config.ts` › DEMO) +
 * `sim/arcade.ts` (sunucuda `sk-arena/arcade.rules.ts`, AYNEN taşınmış).
 * Havuz ve uzlaşma matematiği ORADADIR; burada yalnız uyanış turuna özgü
 * sabitler, çağrı kuralı ve kimlik çözümü var.
 *
 * ── PROTOTİPTEN BİLEREK SAPAN (yazılı) ──────────────────────────────────────
 *   · Prototip turu İSTEMCİDE kuruyordu: `makeRound('BTC', now + callLeadMs,
 *     roundMs)` — oyuncu başına ayrı, kilidi 12 sn sonra bir tur. Sunucuda
 *     tur bütün gerçek oyuncular arasında PAYLAŞILIR; o yüzden turlar
 *     prototipin Arcade modülündeki gibi SAAT HİZALIDIR (`nextRound`: 1
 *     dakikalık tur dakikanın başında kilitlenir) ve `callLeadMs` bir
 *     "kilide en az bu kadar kalmış olsun" eşiğidir: kilide 12 sn'den az
 *     kalan tur ÇAĞRILMAZ, sonraki çağrılır. Gerekçe (KARAR 16, AI
 *     Automation S1-a): süre işin kendisine bağlı gerçek bir penceredir,
 *     baskı aracı değil — `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/3. Selling The Future/Sales Training/Live Sales Training/How-To Sell A Website/02-ALTYAZI.md`
 *     [00:36:21–00:37:57]; 1 sn kalmış bir turu çağırmak oyuncuya karar
 *     süresi bırakmaz, kaçırılmış bir pencere sunar.
 *   · `crowdPools` (tohumdan kalabalık) ve `jackpotPools` (sunum zorlaması)
 *     BURAYA GİRMEZ: havuz yalnız gerçek girişlerin toplamı (plan §0.3).
 *   · `streakOf`/`simulatedResults` yok: geçmiş sonuç uydurulmaz.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat dışarıdan
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

import {
  makeRound,
  nextRound,
  payoutMultiple,
  settle,
  withStake,
  type ArcadeSide,
  type Pools,
  type Round,
  type Settlement,
} from '../sk-arena/arcade.rules'
import { DEMO, type ArcadeMarketId } from '../sk-cekirdek/sk.config'

export const ARCADE_PAZARI: ArcadeMarketId = 'BTC'
export const ARCADE_TUR_MS: number = DEMO.arcade.roundMs
/** Kilide en az bu kadar kalmış tur çağrılır (dosya başlığı). */
export const ARCADE_CAGRI_MS: number = DEMO.arcade.callLeadMs
export const ARCADE_GIRIS_GOLD: number = DEMO.arcade.entryGold
export const ARCADE_MIKTARLAR: readonly number[] = DEMO.arcade.stakes
export const ARCADE_VARSAYILAN_MIKTAR: number = DEMO.arcade.defaultStake
export const ARCADE_TARAFLARI = ['up', 'down'] as const satisfies readonly ArcadeSide[]

export type { ArcadeSide, Pools, Round, Settlement }

/** Şu an çağrılan tur: kilidine en az `ARCADE_CAGRI_MS` kalan ilk saat hizalı tur. */
export function cagriTuru(now: number): Round {
  const r = nextRound(ARCADE_PAZARI, ARCADE_TUR_MS, now)
  if (r.lockAt - now >= ARCADE_CAGRI_MS) return r
  return makeRound(ARCADE_PAZARI, r.lockAt + ARCADE_TUR_MS, ARCADE_TUR_MS)
}

/** `BTC-60s-<lockAt>` → tur; pazar ya da süre uymuyorsa null. */
export function turKimligiCoz(id: string): Round | null {
  const m = /^([A-Z0-9]+)-(\d+)s-(\d+)$/.exec(id)
  if (!m) return null
  const [, market, sn, lockAt] = m
  if (market !== ARCADE_PAZARI || Number(sn) * 1000 !== ARCADE_TUR_MS) return null
  const r = makeRound(ARCADE_PAZARI, Number(lockAt), ARCADE_TUR_MS)
  return r.id === id ? r : null
}

/** Havuz = gerçek girişlerin toplamı; kimse yoksa 0/0. */
export function havuzlar(girisler: readonly { side: ArcadeSide; stake: number }[]): Pools {
  return girisler.reduce<Pools>((p, g) => withStake(p, g.side, g.stake), { up: 0, down: 0 })
}

/** Girişten önce: "×N if it wins" — kendi stake'i havuza eklenmiş hâliyle. */
export function girisKati(pools: Pools, side: ArcadeSide, stake: number): number {
  return payoutMultiple(withStake(pools, side, stake), side)
}

/** Kilitten sonra: son havuzdan (kendi stake'i zaten içinde). */
export function sonKat(finalPools: Pools, side: ArcadeSide): number {
  return payoutMultiple(finalPools, side)
}

/** Uzlaşma — `arcade.rules.ts` › `settle` birebir (finalPools kendi stake'ini içerir). */
export function uzlas(finalPools: Pools, side: ArcadeSide, stake: number, lockPrice: number, closePrice: number): Settlement {
  return settle(finalPools, side, stake, lockPrice, closePrice)
}
