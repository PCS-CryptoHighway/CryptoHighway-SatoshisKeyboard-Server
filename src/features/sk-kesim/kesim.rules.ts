/**
 * kesim — günlük kesim kaydı, prototipten taşındı (M3 · S3-A, 2026-09-28).
 *
 * Kaynak: `sk-prototype/src/store/cutoff.ts` › `buildCutoffRecord` (dondurulmuş
 * klon `SatoshisKeyboardApp/`; `v1.0-prototype-frozen`). Prototipte bu
 * fonksiyon STORE katmanındaydı (12 saf olmayan bağımlılık; Server DURUM
 * 09-21 "Taşınmayanlar"). Burada SAF hâliyle durur: matematik ve sayılar
 * DEĞİŞTİRİLMEDİ; imza ve ödeme servis katmanında (`kesim.service.ts`).
 *
 * Prototipten AYRILAN dört yer (hepsi "her şey gerçek" gereği, plan §0.3):
 *  1. `txSignature: demoMintAddress(...)` ve `confirmMs` (uydurma Solana
 *     imzası ve onay süresi) YOK. Kayıt `digest` taşır — prototipin kendi
 *     sha256'sı, AYNI girdi (`<id>:<totalKey>:<h2o>:<gold>`) — ve servis onu
 *     sunucunun Ed25519 anahtarıyla imzalar (`sk-terminal/terminal.imza`
 *     kalıbı; anahtar yoksa imza alanları null, ödeme YİNE olur).
 *  2. `presenterTopRanks` (sunum modu: oyuncuyu ilk 3'e YERLEŞTİRİR) taşınmadı —
 *     sıra uydurmaktır. `forced` alanı okunur ama her zaman `false` gelir.
 *  3. `fmtKeys`/`fmtAmount` (arayüz biçimi, `core/format.ts`) taşınmadı;
 *     `summary` `kesimOzetMetni`den: KEYS Server'ın tek biçimleyicisi
 *     `keysMetni` (4 sabit hane, KARAR 79), H2O/gold `fmtAmount` (aynı şekil).
 *  4. `DEMO.rewards` havuzları `sk.config.ts`ten okunur (DEĞİŞMEDİ; kaynak
 *     izi `EO3FX7NX` 625 KEYS/gün · harmonik eğri; `SZAYXQBK` 00:00 UTC;
 *     `UC704WC1` token hesabı kirası). KARAR 10: ayar oynatılmaz.
 *
 * Kulvar adları prototipin `RewardLine.lane` adlarıdır (`tradeAvg` · `account` ·
 * `team` · `play` · `arcade` · `manip` · `lfa` · `mergeFall` · `arena` ·
 * `weeklyTradeAvg` · `weeklyAccount` · `monthlyTradeAvg` · `monthlyAccount`).
 * Hangi kulvarın KAYNAĞI kurulu olduğuna servis karar verir (`LaneSource`);
 * kaynağı olmayan kulvar listelenmez ve ödemez (M3 notu §9 D7).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok,
 * saat dışarıdan (`now`).
 */
import { DEMO, KEY_PER_KEYS } from '../sk-cekirdek/sk.config'
import { sayiMetni, type SayiDili } from '../sk-cekirdek/sayi.rules'
import { keysMetni } from '../sk-forge/engel.rules'
import { sha256Hex } from '../sk-cekirdek/sha256.rules'
import { LANE_POOL_KEYS, laneReward, rentInKeys } from '../sk-ilerleme/rewards.rules'
import { protectionFor } from '../sk-topluluk/legend.rules'
import { DAY_MS, closesMonth, closesWeek, nextCutoffAt, utcMidnight } from '../sk-topluluk/competition.rules'

export { DAY_MS, closesMonth, closesWeek, nextCutoffAt, utcMidnight }

// ── Prototip tipleri (store.ts / craft-field.ts) — yalnız kullanılan alanlar ──
export type LaneBoard = { you: { rank: number; value: number } | null; yourReward: number }
export type TeamBoard = { you: { rank: number; name: string; score: number } | null; yourShare: number; yourReward: number }
export type CraftBoards = { tradeAvg: LaneBoard; account: LaneBoard; team: TeamBoard }
export type PeriodLanes = { tradeAvg: LaneBoard; account: LaneBoard }

export type RewardLine = {
  lane: string
  label: string
  rank: number | null
  value: number | null
  /** keyUnits (1 KEYS = `KEY_PER_KEYS`). */
  key: number
  h2o: number
  gold: number
  share: number | null
}

export type CutoffRecord = {
  id: string
  cutoffAt: number
  windowStart: number
  scheduled: boolean
  lines: RewardLine[]
  grossKey: number
  rentKey: number
  totalKey: number
  h2o: number
  gold: number
  summary: string
  /** sha256(`<id>:<totalKey>:<h2o>:<gold>`) — prototipin kendi özeti; imzanın konusu. */
  digest: string
  tradeAvg: number | null
  account: number | null
  craftTrades: number
  forced: boolean
  protectionKey: number
  keeper: 'protected' | 'vulnerable' | null
}

export type CutoffInput = {
  id: string
  cutoffAt: number
  windowStart: number
  scheduled: boolean
  craft: CraftBoards | null
  play: { rank: number | null; value: number | null }
  // The Arcade board pays H2O and gold like every Play module.
  arcade?: { rank: number | null }
  // So does manipulation mode's.
  manip?: { rank: number | null }
  lfa?: { rank: number | null }
  mergeFall?: { rank: number | null }
  arena?: { rank: number | null }
  weekly: PeriodLanes | null
  monthly: PeriodLanes | null
  firstKeysPaid: boolean
  solUsd: number
  craftTrades: number
  forced?: boolean
  // The player holds Satoshi's Keyboard: its 1 KEYS shield comes out of this reward.
  keeper?: boolean
}

const toKey = (keys: number) => Math.round(keys * KEY_PER_KEYS)
const iki = (n: number) => Math.round(n * 100) / 100

/** Prototip `fmtAmount(n, 2)`: 0–2 hane, gruplu ("40 H2O", "12.5 gold"); dil oyuncunun (KARAR 52 b). */
export function fmtAmount(n: number, dil: SayiDili): string {
  return sayiMetni(n, dil, { min: 0, max: 2 })
}

/**
 * Ödenen bir sıra yokken özet (ajan ve zil de aynı cümleyi söyler). Metnin evi i18n
 * `kesimKayit:odulYok` (web zil ve Profil aynı anahtarı çizer); kural dosyası saf
 * kaldığı için (ithal çemberi) burada aynası durur, `sk-tr-tek-cumle` S1 bayt bayt
 * eşitliği kilitler (Blok 118; "sefer" Train'in adı, KARAR 44 → "bu kez").
 */
export const BOS_KESIM_OZETI: Readonly<Record<SayiDili, string>> = {
  en: 'No rank in a paid top 100 this time.',
  tr: 'Bu kez ödüllü bir ilk 100\'de sıran yok.',
}

/**
 * Kesim özeti — TEK fonksiyon (DERSLER KARAR 79 b): "+1,120.4900 KEYS · +40 H2O ·
 * +12.5 gold". Kayıt `summary`si EN saklanır (`buildCutoffRecord`, defter
 * açıklaması); oyuncuya giden özet (`GET /sk/cutoff*`, ajan, zil) aynı
 * sayılardan isteğin dilinde kurulur. KEYS yalnız `keysMetni`den (4 sabit hane);
 * prototipin 2 haneli `fmtKeys`i kalktı.
 */
export function kesimOzetMetni(t: { keyUnits: number; h2o: number; gold: number }, dil: SayiDili): string {
  const parts = [
    t.keyUnits > 0 ? `+${keysMetni(t.keyUnits, dil)}` : '',
    t.h2o > 0 ? `+${fmtAmount(t.h2o, dil)} H2O` : '',
    t.gold > 0 ? `+${fmtAmount(t.gold, dil)} gold` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : BOS_KESIM_OZETI[dil]
}

// Pure: final boards in, the lines and totals that land in the wallet out.
export function buildCutoffRecord(a: CutoffInput): CutoffRecord {
  const lines: RewardLine[] = []
  const lane = (id: string, label: string, board: LaneBoard | undefined) => {
    const you = board?.you ?? null
    lines.push({ lane: id, label, rank: you?.rank ?? null, value: you?.value ?? null, key: toKey(board?.yourReward ?? 0), h2o: 0, gold: 0, share: null })
  }
  lane('tradeAvg', 'Craft · trade PnL average', a.craft?.tradeAvg)
  lane('account', 'Craft · account %', a.craft?.account)
  const team = a.craft?.team
  lines.push({
    lane: 'team',
    label: team?.you ? `Craft · team ${team.you.name}` : 'Craft · team',
    rank: team?.you?.rank ?? null,
    value: team?.you?.score ?? null,
    key: toKey(team?.yourReward ?? 0),
    h2o: 0,
    gold: 0,
    share: team?.you ? team.yourShare : null,
  })
  const playRank = a.play.rank
  lines.push({
    lane: 'play',
    label: 'Play · cryptomarket',
    rank: playRank,
    value: a.play.value,
    key: 0,
    h2o: playRank ? iki(laneReward(playRank, DEMO.rewards.playH2OPool)) : 0,
    gold: playRank ? iki(laneReward(playRank, DEMO.rewards.playGoldPool)) : 0,
    share: null,
  })
  if (a.arcade?.rank) {
    const rank = a.arcade.rank
    lines.push({ lane: 'arcade', label: 'Play · Arcade', rank, value: null, key: 0, h2o: iki(laneReward(rank, DEMO.rewards.arcadeH2OPool)), gold: iki(laneReward(rank, DEMO.rewards.arcadeGoldPool)), share: null })
  }
  if (a.manip?.rank) {
    const rank = a.manip.rank
    lines.push({ lane: 'manip', label: 'Play · manipulation mode', rank, value: null, key: 0, h2o: iki(laneReward(rank, DEMO.rewards.manipH2OPool)), gold: iki(laneReward(rank, DEMO.rewards.manipGoldPool)), share: null })
  }
  if (a.lfa?.rank) {
    const rank = a.lfa.rank
    lines.push({ lane: 'lfa', label: 'Play · LFK', rank, value: null, key: 0, h2o: iki(laneReward(rank, DEMO.rewards.lfaH2OPool)), gold: iki(laneReward(rank, DEMO.rewards.lfaGoldPool)), share: null })
  }
  if (a.mergeFall?.rank) {
    const rank = a.mergeFall.rank
    lines.push({ lane: 'mergeFall', label: 'Play · Merge Fall', rank, value: null, key: 0, h2o: iki(laneReward(rank, DEMO.rewards.mergeH2OPool)), gold: iki(laneReward(rank, DEMO.rewards.mergeGoldPool)), share: null })
  }
  if (a.arena?.rank) {
    const rank = a.arena.rank
    lines.push({ lane: 'arena', label: 'Play · PvP Arena', rank, value: null, key: 0, h2o: iki(laneReward(rank, DEMO.rewards.arenaH2OPool)), gold: iki(laneReward(rank, DEMO.rewards.arenaGoldPool)), share: null })
  }
  if (a.weekly) {
    lane('weeklyTradeAvg', 'Weekly · trade PnL average', a.weekly.tradeAvg)
    lane('weeklyAccount', 'Weekly · account %', a.weekly.account)
  }
  if (a.monthly) {
    lane('monthlyTradeAvg', 'Monthly · trade PnL average', a.monthly.tradeAvg)
    lane('monthlyAccount', 'Monthly · account %', a.monthly.account)
  }

  const grossKey = lines.reduce((n, l) => n + l.key, 0)
  const rentKey = !a.firstKeysPaid && grossKey > 0 ? Math.min(grossKey, toKey(rentInKeys(a.solUsd, DEMO.rewards.keysUsd))) : 0
  const afterRent = grossKey - rentKey
  const shield = a.keeper ? protectionFor(afterRent) : { protected: false, feeKey: 0 }
  const totalKey = afterRent - shield.feeKey
  const h2o = iki(lines.reduce((n, l) => n + l.h2o, 0))
  const gold = iki(lines.reduce((n, l) => n + l.gold, 0))
  const digest = sha256Hex(`${a.id}:${totalKey}:${h2o}:${gold}`)

  return {
    id: a.id,
    cutoffAt: a.cutoffAt,
    windowStart: a.windowStart,
    scheduled: a.scheduled,
    lines,
    grossKey,
    rentKey,
    totalKey,
    h2o,
    gold,
    // Oyuncuya ve deftere giden cümle VERİLEN gold'u söyler (`goldTamSayi`; KARAR 79 F-2, Blok 113);
    // `gold` (ondalıklı) imzanın konusu olarak kayıtta kalır.
    summary: kesimOzetMetni({ keyUnits: totalKey, h2o, gold: goldTamSayi(gold) }, 'en'),
    digest,
    tradeAvg: a.craft?.tradeAvg.you?.value ?? null,
    account: a.craft?.account.you?.value ?? null,
    craftTrades: a.craftTrades,
    forced: a.forced ?? false,
    protectionKey: shield.feeKey,
    keeper: a.keeper ? (shield.protected ? 'protected' : 'vulnerable') : null,
  }
}

// ═══ Kulvar kataloğu (servis bunu `LaneSource` ile eşler) ════════════════════

export type KulvarId =
  | 'tradeAvg' | 'account' | 'team'
  | 'play' | 'arcade' | 'manip' | 'lfa' | 'mergeFall' | 'arena'
  | 'weeklyTradeAvg' | 'weeklyAccount' | 'monthlyTradeAvg' | 'monthlyAccount'

export type KulvarOdulu =
  | { tip: 'keys'; pool: number }
  | { tip: 'h2o-gold'; h2oPool: number; goldPool: number }

export type KulvarTanimi = { id: KulvarId; grup: 'craft' | 'play' | 'weekly' | 'monthly'; label: string; odul: KulvarOdulu }

/** Kaynak izi kodları (`src/content/sk/kaynak-izi/kayit.json`). */
export const KESIM_KAYNAK_IZI = {
  /** Ranked 3 şerit × 625 KEYS/gün, 625 ÷ (5,187 × sıra); haftalık 1.250 / aylık 2.500. */
  keysHavuzu: 'EO3FX7NX',
  /** Günlük kesim 00:00 UTC; hafta Pazartesi; ay 1'i. */
  kesimSaati: 'SZAYXQBK',
  /** KEYS token hesabı kirası 0,00203928 SOL. */
  kira: 'UC704WC1',
  /** Play havuzları (1.000/500 · 400/250) — prototip `demo-params` değeri; kayıt satırı yok. */
  playHavuzu: null,
} as const

const R = DEMO.rewards
export const KULVARLAR: readonly KulvarTanimi[] = [
  { id: 'tradeAvg', grup: 'craft', label: 'Craft · trade PnL average', odul: { tip: 'keys', pool: LANE_POOL_KEYS } },
  { id: 'account', grup: 'craft', label: 'Craft · account %', odul: { tip: 'keys', pool: LANE_POOL_KEYS } },
  { id: 'team', grup: 'craft', label: 'Craft · team', odul: { tip: 'keys', pool: LANE_POOL_KEYS } },
  { id: 'play', grup: 'play', label: 'Play · cryptomarket', odul: { tip: 'h2o-gold', h2oPool: R.playH2OPool, goldPool: R.playGoldPool } },
  { id: 'arcade', grup: 'play', label: 'Play · Arcade', odul: { tip: 'h2o-gold', h2oPool: R.arcadeH2OPool, goldPool: R.arcadeGoldPool } },
  { id: 'manip', grup: 'play', label: 'Play · manipulation mode', odul: { tip: 'h2o-gold', h2oPool: R.manipH2OPool, goldPool: R.manipGoldPool } },
  { id: 'lfa', grup: 'play', label: 'Play · LFK', odul: { tip: 'h2o-gold', h2oPool: R.lfaH2OPool, goldPool: R.lfaGoldPool } },
  { id: 'mergeFall', grup: 'play', label: 'Play · Merge Fall', odul: { tip: 'h2o-gold', h2oPool: R.mergeH2OPool, goldPool: R.mergeGoldPool } },
  { id: 'arena', grup: 'play', label: 'Play · PvP Arena', odul: { tip: 'h2o-gold', h2oPool: R.arenaH2OPool, goldPool: R.arenaGoldPool } },
  { id: 'weeklyTradeAvg', grup: 'weekly', label: 'Weekly · trade PnL average', odul: { tip: 'keys', pool: R.weeklyPool } },
  { id: 'weeklyAccount', grup: 'weekly', label: 'Weekly · account %', odul: { tip: 'keys', pool: R.weeklyPool } },
  { id: 'monthlyTradeAvg', grup: 'monthly', label: 'Monthly · trade PnL average', odul: { tip: 'keys', pool: R.monthlyPool } },
  { id: 'monthlyAccount', grup: 'monthly', label: 'Monthly · account %', odul: { tip: 'keys', pool: R.monthlyPool } },
]

export const kulvarTanimi = (id: KulvarId): KulvarTanimi => KULVARLAR.find((k) => k.id === id)!

/** Bir sıranın önizleme ödülü (saf `laneReward`; `paid` ilk 100). */
export function kulvarOnizleme(id: KulvarId, rank: number | null): { key: number; h2o: number; gold: number } {
  const k = kulvarTanimi(id)
  if (!rank) return { key: 0, h2o: 0, gold: 0 }
  if (k.odul.tip === 'keys') return { key: toKey(laneReward(rank, k.odul.pool)), h2o: 0, gold: 0 }
  return { key: 0, h2o: iki(laneReward(rank, k.odul.h2oPool)), gold: iki(laneReward(rank, k.odul.goldPool)) }
}

// ═══ Sıralama ve pencereler ═══════════════════════════════════════════════════

export type SkorSatiri = { userId: string; score: number }
export type SiraliSatir = SkorSatiri & { rank: number }

/**
 * Skor azalan; eşitlikte `userId` artan (deterministik — aynı girdi aynı sıra).
 * Sıra 1'den başlar, boşluksuz (eşit skor farklı sıra alır; prototipin
 * board'ları da öyle: `rows.map((r, i) => ({ ...r, rank: i + 1 }))`).
 */
export function siralamaYap(satirlar: readonly SkorSatiri[]): SiraliSatir[] {
  return [...satirlar]
    .sort((a, b) => (b.score - a.score) || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0))
    .map((s, i) => ({ ...s, rank: i + 1 }))
}

/**
 * Terminal Fun tahtasıyla AYNI ölçü (`sk-terminal/terminal.service.ts` ›
 * `oyuncuOzeti`): net PnL % = Σ net / Σ teminat × 100. Teminat 0 ise 0.
 */
export function netPnlYuzdesi(toplamPnl: number, toplamMargin: number): number {
  return toplamMargin > 0 ? (toplamPnl / toplamMargin) * 100 : 0
}

// ═══ Craft (Ranked) ölçüsü — TEK KURAL, İKİ YÜZEY (sk-craft-kulvar, 2026-10-02) ══

/** Kapanmış bir Ranked pozisyonu: teminat ve ödeme $ (cent değil). */
export type RankedKapanis = { userId: string; marginUsd: number; payoutUsd: number }
export type CraftOlcusu = { userId: string; tradeAvg: number; account: number; trades: number }

/**
 * Ranked'ın iki bireysel KEYS kulvarı, `GET /sk/terminal/lanes` (iOS
 * `SKKulvarPaneli` "TRADE PNL AVERAGE · ACCOUNT %") ile AYNI ölçü — kesim ve
 * terminal bu fonksiyonu paylaşır (rol kuralı: iki yüzey, bir söz).
 *
 *  · tradeAvg = Σ( (payout − margin) / margin × 100 ) / n   — prototip
 *    `craft-field.ts` › `playerStat` `tradeAvg = Σ pnlPct / n` ile aynı.
 *  · account  = Σ net / Σ teminat × 100 (`netPnlYuzdesi`) — prototip
 *    `net / startBalance × 100` diyor; sunucu bakiye anlık görüntüsü tutmaz,
 *    `startBalance` ÖLÇÜLEMEDİ → yazılı sapma (Server DURUM 1778, `kulvar()`
 *    S1-b.2'den beri böyle). Sayı uydurulmaz.
 *  · teminatı 0 ya da negatif satır (defterde oluşmaz) iki ölçüye de girmez.
 *  Satır sırası sonucu değiştirmez; çıktı `userId` artan.
 */
export function craftOlculeri(satirlar: readonly RankedKapanis[]): CraftOlcusu[] {
  const m = new Map<string, { yuzdeler: number; n: number; pnl: number; margin: number }>()
  for (const s of satirlar) {
    if (!(s.marginUsd > 0)) continue
    const pnl = s.payoutUsd - s.marginUsd
    const o = m.get(s.userId) ?? { yuzdeler: 0, n: 0, pnl: 0, margin: 0 }
    o.yuzdeler += (pnl / s.marginUsd) * 100
    o.n += 1
    o.pnl += pnl
    o.margin += s.marginUsd
    m.set(s.userId, o)
  }
  return [...m.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([userId, o]) => ({ userId, tradeAvg: o.yuzdeler / o.n, account: netPnlYuzdesi(o.pnl, o.margin), trades: o.n }))
}

/**
 * İşlenmesi gereken pencereler: `sonIslenenBitis` (son işlenen pencerenin
 * bitişi = bir sonraki pencerenin başı; hiç yoksa `ilkKayitMs`in UTC gün
 * başı) ile `now` arasında BİTMİŞ her UTC günü, sırayla. Kaçan tick'ler
 * böyle yakalanır (M3 notu §5.1 D-c). Hiç kayıt yoksa boş.
 */
export function bekleyenPencereler(sonIslenenBitis: number | null, ilkKayitMs: number | null, now: number): number[] {
  const bas = sonIslenenBitis ?? (ilkKayitMs == null ? null : utcMidnight(ilkKayitMs))
  if (bas == null) return []
  const out: number[] = []
  for (let w = utcMidnight(bas); nextCutoffAt(w) <= now; w = nextCutoffAt(w)) out.push(w)
  return out
}

/** Gold tam sayı eşyadır: kuralın ondalıklı sonucu en yakın tam sayıya. İkisi de kayda yazılır. */
export const goldTamSayi = (gold: number): number => Math.round(gold)
/** H2O `Item 'H2O'` centi (`H2O_UNIT_SCALE = 100`, M2 §8.3a). */
export const h2oCenti = (h2o: number): number => Math.round(h2o * 100)

/** "Havuzun %x'i ödendi": ödenen / havuz (0..1); havuz 0 ise 0. */
export function odenenPay(odenen: number, havuz: number): number {
  return havuz > 0 ? odenen / havuz : 0
}
