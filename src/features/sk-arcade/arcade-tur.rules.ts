/**
 * Arcade turu — kural (M1-C · C5d, 2026-09-26 → M3 · S4-A, 2026-09-28)
 *
 * Kaynak: `sk-prototype/src/screens/onboarding/ArcadeStage.tsx` +
 * `config/demo-params.ts` › `arcade` (sunucuda `sk.config.ts` › DEMO) +
 * `config/arcade-markets.ts` (sunucuda `sk.config.ts` › `ARCADE_POOLS`, 22
 * havuz) + `sim/arcade.ts` (sunucuda `sk-arena/arcade.rules.ts`, AYNEN
 * taşınmış). Havuz ve uzlaşma matematiği ORADADIR; burada havuz seçimi,
 * çağrı kuralı, kimlik çözümü ve uzlaşmanın D1 sarmalayıcısı var.
 *
 * ── M3 · S4-A (M3-MIMARI-NOTU §5.2 · §9 D1–D2) ──────────────────────────────
 *   · 22 HAVUZ TEK SERVİSTEN, config'ten. Yayına yalnız GERÇEK sembolü olan
 *     havuz çıkar: `SIM:` sembolleri (SPCX · KEYS · H2O) hiç listelenmez —
 *     kurulmamış şey kurulu gibi gösterilmez (KARAR 16 · AI Automation
 *     `3. Selling The Future/Offer Blueprint/How-to Build An Offer/Proof Stack or Proof Proxy/02-ALTYAZI.md` L21;
 *     `4. Installing The Current AI Awareness Cycle/Website Engine Optimizations/WEO/Robots & Sitemap/02-ALTYAZI-ASR-SES.vtt` [00:03:27–00:03:55]).
 *     Config'ten hiçbir havuz silinmez (eksiltme yasak; yeni şey üstüne
 *     eklenir — AI `…/How-to Build An Offer/The Offer/00-ALTYAZI-en.vtt` [00:04:43–00:05:15]).
 *     Gerçek akış geldiği gün havuz kendiliğinden listelenir.
 *   · Tur kimliği `<poolId>-<lockAt>` (`BTC-1m-1790460000000`). Eski
 *     `BTC-60s-<lockAt>` kimlikleri OKUNUR (uyanış beat'i ve eski satırlar),
 *     yeni yazılmaz.
 *   · Her havuz kendi saat hizasında (`nextRound(roundMs)`); `callLeadMs`
 *     12 s eşiği her havuzda aynıdır (gerekçe aşağıda, S1-a).
 *   · Hisse havuzları (AAPL · NVDA) yalnız ABD borsası kilitten kapanışa
 *     açıkken tur açar (`us-market.rules.ts`, saf). 2026-10-01'den beri
 *     hiçbir hisse havuzu yayında değil (aşağıda KAPSAM); kural tasarım
 *     tablosu için yerinde durur (eksiltme yasak).
 *   · D1 — KAZANAN TARAFTA GİRİŞ YOKSA: bahis kurulmamıştır; her giriş
 *     `refund`, stake geri, `winningSide` dolu, gold KALIR (tur koştu);
 *     beraberlikle AYNI kural. Kasa/hazine yok, devir yok. KARAR 16 · SM
 *     `Live Call Recordings /Student Q&A/COPY DOMINATION CALLS/COPY DOMINATION CALL - 01/02-ALTYAZI.md` L238
 *     (sonuç yoksa ödeme tamamen iade) ·
 *     `5 - Advanced Persuasion/Writing for Influence/Create "Effects" In the Mind Of Your Reader/LIVE BEGINNER CALL #13 - ESTABLISH TRUST AND AUTHORITY/02-ALTYAZI.md` L187
 *     (tek olumsuz güven ihlali tek ödülden çok zarar). `settle()` bayt
 *     bayt aynı kalır (S4-B onu okur); D1 bu dosyadaki `uzlas` sarmalar.
 *
 * ── KAPSAM (2026-10-01 · MAGAZA-2.0 §14.9 bulgu 1 / §14.10 R3 · DERSLER KARAR 22) ──
 *   · Yayına YALNIZ ilan edilen coinlerin havuzu çıkar: `sk.config.ts` ›
 *     `arcadeCoverageMarket` (sembol = `ILAN_EDILEN_COINLER` × USDT). Uygulama
 *     içi feragat "BTC, ETH, SOL, JUP and PAXG appear only as live price
 *     references" der; hukuki metne dokunulmaz, ürün ona uyar. Hisse/şirket
 *     piyasaları (AAPL · NVDA · SPCX) ve KEYS · H2O listelenmez, OFFLINE diye
 *     de gösterilmez — fiyat akışı gelse bile. "Gerçek akış geldiği gün havuz
 *     kendiliğinden listelenir" artık YALNIZ ilan edilen coin için doğrudur.
 *   · Kimlik çözümü de aynı kapıdan: kapsam dışı havuzun `<poolId>-<lockAt>`
 *     kimliği null (giriş 409 ROUND_LOCKED, `?pool=` 404 POOL_NOT_FOUND).
 *     Var olan tur satırları kendi `market` alanıyla kilitlenir/uzlaşır;
 *     göç gerekmez (`tests/sk/sk-arcade.test.ts` A17).
 *
 * ── PROTOTİPTEN BİLEREK SAPAN (yazılı) ──────────────────────────────────────
 *   · Prototip turu İSTEMCİDE kuruyordu: `makeRound('BTC', now + callLeadMs,
 *     roundMs)` — oyuncu başına ayrı, kilidi 12 sn sonra bir tur. Sunucuda
 *     tur bütün gerçek oyuncular arasında PAYLAŞILIR; o yüzden turlar
 *     SAAT HİZALIDIR (`nextRound`) ve `callLeadMs` bir "kilide en az bu
 *     kadar kalmış olsun" eşiğidir: kilide 12 sn'den az kalan tur
 *     ÇAĞRILMAZ, sonraki çağrılır. Gerekçe (KARAR 16, AI Automation S1-a):
 *     süre işin kendisine bağlı gerçek bir penceredir, baskı aracı değil —
 *     `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/3. Selling The Future/Sales Training/Live Sales Training/How-To Sell A Website/02-ALTYAZI.md`
 *     [00:36:21–00:37:57].
 *   · `crowdPools` (tohumdan kalabalık), `jackpotPools` (sunum zorlaması),
 *     `poolScale` (kalabalık derinliği) BURAYA GİRMEZ: havuz yalnız gerçek
 *     girişlerin toplamı (plan §0.3).
 *   · `simulatedResults` yok: geçmiş sonuç uydurulmaz; seri (`streakOf`)
 *     yalnız gerçek uzlaşmış turlardan.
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
  type RoundResult,
  type Settlement,
} from '../sk-arena/arcade.rules'
import {
  ARCADE_MARKET_ORDER,
  ARCADE_ROUND_POOLS,
  DEMO,
  arcadeCoverageMarket,
  arcadeDesignMarket,
  arcadeDesignPool,
  arcadeSimMarket,
  type ArcadeMarket,
  type ArcadeMarketId,
  type ArcadePool,
} from '../sk-cekirdek/sk.config'
import { usMarketOpen } from '../sk-piyasa/us-market.rules'
import { P1X_PER_DOLAR } from '../sk-cekirdek/para.rules'

export const ARCADE_PAZARI: ArcadeMarketId = 'BTC'
export const ARCADE_TUR_MS: number = DEMO.arcade.roundMs
/** Kilide en az bu kadar kalmış tur çağrılır (dosya başlığı). */
export const ARCADE_CAGRI_MS: number = DEMO.arcade.callLeadMs
export const ARCADE_GIRIS_GOLD: number = DEMO.arcade.entryGold
export const ARCADE_MIKTARLAR: readonly number[] = DEMO.arcade.stakes
export const ARCADE_VARSAYILAN_MIKTAR: number = DEMO.arcade.defaultStake
export const ARCADE_TARAFLARI = ['up', 'down'] as const satisfies readonly ArcadeSide[]

export type { ArcadeSide, Pools, Round, RoundResult, Settlement, ArcadePool, ArcadeMarket, ArcadeMarketId }

/** Uyanış beat'inin havuzu (ve eski `BTC-60s-*` kimliklerin karşılığı). */
export const VARSAYILAN_HAVUZ_ID = 'BTC-1m'
export const VARSAYILAN_HAVUZ: ArcadePool = arcadeDesignPool(VARSAYILAN_HAVUZ_ID)!

/** Sembolü `SIM:` ile başlayan piyasa: gerçek akışı yok, yayına çıkmaz (D2). */
export function pazarSimMi(market: ArcadeMarketId): boolean {
  return arcadeSimMarket(arcadeDesignMarket(market))
}

/** Piyasa ilan edilen coin kapsamında mı (sembol = ilan edilen coin × USDT; dosya başlığı · KAPSAM). */
export function pazarKapsamdaMi(market: ArcadeMarketId): boolean {
  return arcadeCoverageMarket(arcadeDesignMarket(market))
}

/**
 * Yayındaki havuzlar: 22'den yalnız ilan edilen coinlerinkiler (bugün 12). Sıra:
 * piyasa (config sırası, BTC ilk) → süre (1 dk · 5 dk · 15 dk) — seçenekler
 * adım adım (AI `…/CRM = Customer Relationship Manager/User Dashboard/02-ALTYAZI-ASR-SES.vtt` [00:02:33–00:03:03]).
 */
export const YAYIN_HAVUZLARI: readonly ArcadePool[] = [...ARCADE_ROUND_POOLS]
  .sort((a, b) => (ARCADE_MARKET_ORDER.get(a.market)! - ARCADE_MARKET_ORDER.get(b.market)!) || a.roundMs - b.roundMs)

export function havuzBul(poolId: string): ArcadePool | null {
  const p = arcadeDesignPool(poolId)
  return p && pazarKapsamdaMi(p.market) ? p : null
}

export function pazarBilgisi(market: ArcadeMarketId): ArcadeMarket {
  return arcadeDesignMarket(market)
}

/** `<poolId>-<lockAt>` — M3 kimliği. */
export function turKimligi(pool: ArcadePool, lockAt: number): string {
  return `${pool.id}-${lockAt}`
}

/** Havuzun `lockAt`ta kilitlenen turu (kimlik M3 biçiminde). */
export function havuzTuru(pool: ArcadePool, lockAt: number): Round {
  return { ...makeRound(pool.market, lockAt, pool.roundMs), id: turKimligi(pool, lockAt) }
}

/** Şu an çağrılan tur: kilidine en az `ARCADE_CAGRI_MS` kalan ilk saat hizalı tur. */
export function cagriTuru(now: number, pool: ArcadePool = VARSAYILAN_HAVUZ): Round {
  const r = nextRound(pool.market, pool.roundMs, now)
  if (r.lockAt - now >= ARCADE_CAGRI_MS) return havuzTuru(pool, r.lockAt)
  return havuzTuru(pool, r.lockAt + pool.roundMs)
}

export type CozulmusTur = { pool: ArcadePool; round: Round }

/**
 * Kimlik → havuz + tur. İki biçim okunur:
 *   · M3: `<poolId>-<lockAt>` (`SOL-15m-1790460000000`)
 *   · eski: `BTC-60s-<lockAt>` (uyanış beat'inin ilk sürümü) → `BTC-1m`
 * Havuz yayında değilse ya da an hizalı değilse null.
 */
export function turKimligiCoz(id: string): CozulmusTur | null {
  const m3 = /^([A-Z0-9]+-\d+m)-(\d+)$/.exec(id)
  if (m3) {
    const pool = havuzBul(m3[1])
    if (!pool) return null
    const lockAt = Number(m3[2])
    return lockAt % pool.roundMs === 0 ? { pool, round: havuzTuru(pool, lockAt) } : null
  }
  const eski = /^([A-Z0-9]+)-(\d+)s-(\d+)$/.exec(id)
  if (eski) {
    const [, market, sn, lockAtS] = eski
    const pool = YAYIN_HAVUZLARI.find((p) => p.market === market && p.roundMs === Number(sn) * 1000)
    if (!pool) return null
    const lockAt = Number(lockAtS)
    return lockAt % pool.roundMs === 0 ? { pool, round: havuzTuru(pool, lockAt) } : null
  }
  return null
}

/**
 * Hisse havuzu yalnız kilitten kapanışa borsa açıkken tur açar. Hisse
 * olmayan piyasada her zaman true. Bugün yayında hisse havuzu yok (KAPSAM);
 * kural tasarım tablosunun hisse satırları için durur.
 */
export function turAcilabilirMi(pool: ArcadePool, round: Round): boolean {
  if (!arcadeDesignMarket(pool.market).stock) return true
  return usMarketOpen(round.lockAt) && usMarketOpen(round.closeAt)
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

/** Kapanışın kilide göre yönü; eşitse `flat`. */
export function turSonucu(lockPrice: number, closePrice: number): RoundResult {
  return closePrice === lockPrice ? 'flat' : closePrice > lockPrice ? 'up' : 'down'
}

/**
 * Uzlaşma — `arcade.rules.ts` › `settle` birebir, ÜSTÜNE D1: kazanan tarafta
 * giriş yoksa bahis kurulmamıştır → her giriş `refund` (stake geri),
 * `winningSide` yine yazılır (tur koştu, yön belli), kâr 0, jackpot yok.
 * Beraberlik `settle`ın kendi iadesidir (winningSide null). Gold iki hâlde
 * de kalır; yalnız VOID (tur koşmadı) gold'u geri verir — o servis kararı.
 */
export function uzlas(finalPools: Pools, side: ArcadeSide, stake: number, lockPrice: number, closePrice: number): Settlement {
  const s = settle(finalPools, side, stake, lockPrice, closePrice)
  if (s.winningSide) {
    const winPool = s.winningSide === 'up' ? finalPools.up : finalPools.down
    if (winPool === 0) return { outcome: 'refund', winningSide: s.winningSide, payout: stake, profit: 0, jackpot: false }
  }
  return s
}

/**
 * Tahta ve kesim kulvarının ORTAK skoru: Σ kâr, tamsayı P1X (sent) toplamı → $.
 * Her girişin kârı ödenen P1X'e eşit yuvarlanır (`dolardanP1x(payout) − stake`),
 * toplama sırası sonucu değiştirmez. Önce: double toplamı satır sırasına göre
 * son bitte değişiyor, "eşit skor → userId" kuralını gürültü atlatabiliyordu
 * (DENETIM-FLOAT-2026-10-02 › C, ölçüldü: aynı kâr çokluğu 3 935/10 000 eşit değil).
 */
export function arcadeKarToplami(karlar: readonly number[]): number {
  return karlar.reduce((n, k) => n + Math.round(k * P1X_PER_DOLAR), 0) / P1X_PER_DOLAR
}
