/**
 * SK·AI — izleme, koşul ve üç an kuralları (S6 · sk-ajan, 2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak (bayt-bayt taşınan sayılar ve cümleler):
 *  · `sk-prototype/src/sim/agent.ts:12-23`  — `AGENT_SCOPE` (kademe başına
 *    izleme/koşul sayısı). Sayı oynatılmaz (KARAR 10).
 *  · `:477-491` — `WATCH_MOVE_PCT`, `WATCH_WINDOW_MS`, `watchMove`,
 *    `conditionMet` (aynen).
 *  · `:493-502` — `AGENT_SAYS` (ajanın kendiliğinden söylediği satırlar; EN
 *    aynen, TR bu dilimin çevirisi).
 *  · `store/engine.ts:115-128` — likidasyon yakın: fiyat likidasyona giden
 *    yolun dörtte üçünü geçince (`|fiyat − liq| / |giriş − liq| < 0,25`), pozisyon
 *    başına bir kez.
 *  · `store/engine.ts:355-363` — ilk 100'den düşüş: önceki sıra ≤ 100, yeni
 *    sıra > 100 (önceki sıra yoksa haber yok).
 *  · `store/store.ts:1127-1141` — kesim haberi: ödül varsa "Rewards landed in
 *    your wallet", yoksa "Cutoff: no reward this time"; gövde kaydın özeti.
 *  · `components/layout/NoticeBell.tsx:5-8` — üç tür (LIQUIDATION · REWARD ·
 *    RANK); "three moments only" (`screens/Streak.tsx:186-202`).
 *
 * Prototipten AYRILAN yer: prototip bu kontrolleri tarayıcıda, oyuncu
 * sayfadayken koşturuyordu (5 dk geçmişi oyuncunun izlemeye başladığı andan).
 * Burada sunucu worker'ı pazarın kendi tik geçmişine (`market:ticks:<SYM>:1s`)
 * bakar — oyuncu uygulamada olmasa da konuşur. Eşikler aynı.
 *
 * Ajan KONUŞUR, işlem AÇMAZ (`agent.ts:493` "It speaks; it never acts"):
 * koşul tetiklenince yalnız mesaj (öneri) yazılır; `then` istemcide formu
 * doldurur, tuşa oyuncu basar.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ.
 */
import { KEY_PER_KEYS, MARKETS, type MarketId } from '../sk-cekirdek/sk.config'
import { fiyatBasamagi, fiyatSayisi, sayiMetni, yuzdeMetni, type SayiDili } from '../sk-cekirdek/sayi.rules'
import type { Tier } from '../sk-klavye/keyboard.rules'
import { kesimOzetMetni } from '../sk-kesim/kesim.rules'

// ═══ Kapsam (agent.ts:12-27) ═══════════════════════════════════════════════

export type AgentScope = { watches: number; conditions: number; deep: boolean; crossMarket: boolean }

export const AGENT_SCOPE: Record<Tier, AgentScope> = {
  standard: { watches: 1, conditions: 0, deep: false, crossMarket: false },
  paragon: { watches: 2, conditions: 1, deep: false, crossMarket: false },
  ancient: { watches: 3, conditions: 2, deep: true, crossMarket: false },
  legendary: { watches: 4, conditions: 3, deep: true, crossMarket: false },
  'ancient-legendary': { watches: 4, conditions: 5, deep: true, crossMarket: true },
  primal: { watches: 4, conditions: 8, deep: true, crossMarket: true },
  pal: { watches: 4, conditions: 12, deep: true, crossMarket: true },
}

export function scopeOf(tier: Tier | null | undefined): AgentScope {
  return AGENT_SCOPE[tier ?? 'standard']
}

export const AJAN_PAZARLARI: readonly MarketId[] = MARKETS.map((m) => m.id)

export function pazarMi(x: unknown): x is MarketId {
  return typeof x === 'string' && (AJAN_PAZARLARI as readonly string[]).includes(x)
}

// ═══ Hızlı hareket ve koşul (agent.ts:477-491, aynen) ══════════════════════

// A watched market speaks up after a fast five-minute move (demo thresholds).
export const WATCH_MOVE_PCT: Record<MarketId, number> = { BTC: 0.4, ETH: 0.6, SOL: 0.8, JUP: 1.2 }
export const WATCH_WINDOW_MS = 5 * 60_000

export function watchMove(market: MarketId, history: ReadonlyArray<{ at: number; price: number }>, now: number): number | null {
  const start = history.find((h) => now - h.at <= WATCH_WINDOW_MS)
  const last = history[history.length - 1]
  if (!start || !last || last.at - start.at < 60_000) return null
  const pct = (last.price / start.price - 1) * 100
  return Math.abs(pct) >= WATCH_MOVE_PCT[market] ? pct : null
}

export type KosulYonu = 'above' | 'below'
export type Yon = 'long' | 'short'

export function conditionMet(c: { op: KosulYonu; price: number }, price: number): boolean {
  return c.op === 'above' ? price >= c.price : price <= c.price
}

// ═══ Üç an ═════════════════════════════════════════════════════════════════

/** Likidasyona kalan yol bu payın ALTINA inince (yolun dörtte üçü geçildi) uyarı. */
export const LIKIDASYON_KALAN_PAY = 0.25

/** engine.ts:117-119 — `room > 0 && |price − liq| / room < 0.25`. */
export function likidasyonYakinMi(entryPrice: number, liqPrice: number, price: number): boolean {
  const room = Math.abs(entryPrice - liqPrice)
  return room > 0 && Math.abs(price - liqPrice) / room < LIKIDASYON_KALAN_PAY
}

/** Ödenen ilk 100 (`laneReward` yalnız ilk 100'e öder). */
export const ODENEN_ILK = 100

/** engine.ts:357 — `before != null && before <= 100 && rank > 100`. */
export function ilkYuzdenDustuMu(before: number | null | undefined, after: number): boolean {
  return before != null && before <= ODENEN_ILK && after > ODENEN_ILK
}

/** store.ts:1129 — ödül VAR mı: KEYS, H2O ya da (ödenen, tam sayı) gold. */
export function odulVarMi(r: { totalKeyUnits: number; h2o: number; gold: number }): boolean {
  return r.totalKeyUnits > 0 || r.h2o > 0 || r.gold > 0
}

// ═══ Biçim (sk-prototype core/format.ts şekli; KARAR 52) ════════════════════
// Prototip her sayıyı en-US yazıyordu (format.ts:1). KARAR 52 (a, i): her dil
// kendi kuralıyla — TR cümlede TR sayı; tek biçimleyici `sk-cekirdek/sayi.rules`.
// Eksi ASCII `-` (d). Şekil aynı: fiyat `priceDigits` hane, yüzde 2 hane işaretli.

/** Prototip `fmtNum(n, digits)` — sabit hane, gruplu, dilin ayracıyla. */
export function fmtNum(n: number, dil: SayiDili, digits = 2): string {
  return sayiMetni(n, dil, { min: digits, max: digits })
}

/** Prototip `fmtPct`: EN `+9.38%` · TR `+%9,38`; sıfır işaretsiz. */
export function fmtPct(n: number, dil: SayiDili, digits = 2): string {
  return yuzdeMetni(n, dil, digits)
}

export const priceDigits = fiyatBasamagi

/** Prototip `fmtPrice` (`$` cümlede): EN `81,108.11` · TR `81.108,11`. */
export function fmtPrice(price: number, dil: SayiDili): string {
  return fiyatSayisi(price, dil)
}

// ═══ Metin ═════════════════════════════════════════════════════════════════

export type Iki = { en: string; tr: string }

export type MesajTuru = 'WATCH_MOVE' | 'CONDITION_HIT' | 'LIQUIDATION_CLOSE' | 'CUTOFF_REWARD' | 'CUTOFF_NONE' | 'RANK_DROPPED'

/** Zil listesine düşen üç an (NoticeBell.tsx:5-8). Öteki türler yalnız ajan akışında. */
export const UC_AN: ReadonlySet<MesajTuru> = new Set<MesajTuru>(['LIQUIDATION_CLOSE', 'CUTOFF_REWARD', 'CUTOFF_NONE', 'RANK_DROPPED'])

export type NoticeTuru = 'liquidation' | 'reward' | 'dropped'
export const NOTICE_TURU: Partial<Record<MesajTuru, NoticeTuru>> = {
  LIQUIDATION_CLOSE: 'liquidation',
  CUTOFF_REWARD: 'reward',
  CUTOFF_NONE: 'reward',
  RANK_DROPPED: 'dropped',
}

export type WatchMoveVerisi = { market: MarketId; pct: number }
export type KosulVerisi = { conditionId: string; market: MarketId; op: KosulYonu; price: number; now: number; then: Yon | null }
export type LikidasyonVerisi = { positionId: string; market: MarketId; side: Yon; price: number; liq: number }
export type KesimVerisi = { windowStart: string; cutoffAt: string; summary: string; keys: number; h2o: number; gold: number }
export type DususVerisi = { lane: string; label: string; windowStart: string; before: number; after: number }

export type MesajVerisi = WatchMoveVerisi | KosulVerisi | LikidasyonVerisi | KesimVerisi | DususVerisi

/** Ödülsüz kesim başlığı — ajan cümlesi, zil satırı ve bildirim şablonu aynı söz ("sefer" Train'in adı, KARAR 44). */
export const KESIM_ODULSUZ: Iki = { en: 'Cutoff: no reward this time', tr: 'Kesim: bu kez ödül yok' }

const opTr = (op: KosulYonu) => (op === 'above' ? 'üstünde' : 'altında')

// agent.ts:494-502 (EN aynen).
export const AGENT_SAYS = {
  liquidationClose: (market: MarketId, side: Yon, price: number, liq: number): Iki => ({
    en: `Your ${market} ${side} is close to liquidation: $${fmtPrice(price, 'en')} against $${fmtPrice(liq, 'en')}. Say "close" and I arm the key.`,
    tr: `${market} ${side} pozisyonun likidasyona yakın: $${fmtPrice(price, 'tr')}, likidasyon $${fmtPrice(liq, 'tr')}. "close" de, tuşu kurayım.`,
  }),
  rankDropped: (label: string, before: number, after: number): Iki => ({
    en: `We slipped out of the top 100 on ${label}: #${before} to #${after}. One good trade climbs back.`,
    tr: `${label} kulvarında ilk 100'ün dışına düştük: #${before} → #${after}. İyi bir işlem geri çıkarır.`,
  }),
  watchMove: (market: MarketId, pct: number): Iki => ({
    en: `${market} moved ${fmtPct(pct, 'en')} in five minutes. Say "brief ${market.toLowerCase()}" for a reading.`,
    tr: `${market} beş dakikada ${fmtPct(pct, 'tr')} oynadı. Okuma için "brief ${market.toLowerCase()}" de.`,
  }),
  conditionHit: (c: { market: MarketId; op: KosulYonu; price: number; then: Yon | null }, price: number): Iki => ({
    en: `${c.market} is ${c.op} $${fmtPrice(c.price, 'en')}, now $${fmtPrice(price, 'en')}.${c.then ? ` I filled a ${c.then.toUpperCase()} on ${c.market}. Press the key if you still want it.` : ''}`,
    tr: `${c.market} $${fmtPrice(c.price, 'tr')} ${opTr(c.op)}, şimdi $${fmtPrice(price, 'tr')}.${c.then ? ` ${c.market} için ${c.then.toUpperCase()} formunu doldurdum. Hâlâ istiyorsan tuşa sen bas.` : ''}`,
  }),
  /** Kesim haberi ajanda da söylenir (zildekiyle aynı cümle). */
  cutoff: (rewarded: boolean, summary: Iki): Iki => ({
    en: `${rewarded ? 'Rewards landed in your wallet' : KESIM_ODULSUZ.en}. ${summary.en}`,
    tr: `${rewarded ? 'Ödüller cüzdanına indi' : KESIM_ODULSUZ.tr}. ${summary.tr}`,
  }),
} as const

/**
 * Kesim özeti EN + TR — `kesim.rules` › `kesimOzetMetni` (tek fonksiyon, KARAR 79 b).
 * İki dil de kaydın SAYILARINDAN kurulur; saklı `summary` (eski kayıtlarda 2 haneli
 * KEYS) cümleye girmez, EN ile TR aynı haneyi taşır.
 */
export function kesimOzeti(v: Pick<KesimVerisi, 'keys' | 'h2o' | 'gold'>): Iki {
  const t = { keyUnits: Math.round(v.keys * KEY_PER_KEYS), h2o: v.h2o, gold: v.gold }
  return { en: kesimOzetMetni(t, 'en'), tr: kesimOzetMetni(t, 'tr') }
}

/** Ajan akışındaki cümle (her tür). */
export function mesajMetni(kind: MesajTuru, data: MesajVerisi): Iki {
  switch (kind) {
    case 'WATCH_MOVE': {
      const d = data as WatchMoveVerisi
      return AGENT_SAYS.watchMove(d.market, d.pct)
    }
    case 'CONDITION_HIT': {
      const d = data as KosulVerisi
      return AGENT_SAYS.conditionHit(d, d.now)
    }
    case 'LIQUIDATION_CLOSE': {
      const d = data as LikidasyonVerisi
      return AGENT_SAYS.liquidationClose(d.market, d.side, d.price, d.liq)
    }
    case 'CUTOFF_REWARD':
    case 'CUTOFF_NONE':
      return AGENT_SAYS.cutoff(kind === 'CUTOFF_REWARD', kesimOzeti(data as KesimVerisi))
    case 'RANK_DROPPED': {
      const d = data as DususVerisi
      return AGENT_SAYS.rankDropped(d.label, d.before, d.after)
    }
  }
}

/** Zil satırı (başlık + gövde) — engine.ts:122-123, :358-359; store.ts:1137. */
export function bildirimMetni(kind: MesajTuru, data: MesajVerisi): { title: Iki; body: Iki } | null {
  switch (kind) {
    case 'LIQUIDATION_CLOSE': {
      const d = data as LikidasyonVerisi
      return {
        title: { en: `Liquidation is close · ${d.market} ${d.side.toUpperCase()}`, tr: `Likidasyon yakın · ${d.market} ${d.side.toUpperCase()}` },
        body: { en: `Price $${fmtPrice(d.price, 'en')}, liquidation at $${fmtPrice(d.liq, 'en')}.`, tr: `Fiyat $${fmtPrice(d.price, 'tr')}, likidasyon $${fmtPrice(d.liq, 'tr')}.` },
      }
    }
    case 'CUTOFF_REWARD':
    case 'CUTOFF_NONE': {
      const ozet = kesimOzeti(data as KesimVerisi)
      return kind === 'CUTOFF_REWARD'
        ? { title: { en: 'Rewards landed in your wallet', tr: 'Ödüller cüzdanına indi' }, body: ozet }
        : { title: { en: KESIM_ODULSUZ.en, tr: KESIM_ODULSUZ.tr }, body: ozet }
    }
    case 'RANK_DROPPED': {
      const d = data as DususVerisi
      return {
        title: { en: `Out of the top 100 · ${d.label}`, tr: `İlk 100'ün dışında · ${d.label}` },
        body: { en: `You slipped from #${d.before} to #${d.after}.`, tr: `#${d.before} sıradan #${d.after} sıraya düştün.` },
      }
    }
    default:
      return null
  }
}

/** Olay anahtarları — olay başına TEK mesaj (`SkAgentMessage @@unique([userId, eventKey])`). */
export const OLAY_ANAHTARI = {
  likidasyon: (positionId: string) => `liq:${positionId}`,
  kesim: (windowStartMs: number) => `cutoff:${windowStartMs}`,
  kosul: (conditionId: string) => `cond:${conditionId}`,
  izleme: (market: MarketId, alertAtMs: number) => `watch:${market}:${alertAtMs}`,
  dusus: (lane: string, windowStartMs: number, before: number, after: number, atMs: number) => `drop:${lane}:${windowStartMs}:${before}:${after}:${atMs}`,
} as const
