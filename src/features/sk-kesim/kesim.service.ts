/**
 * Kesim servisi — kulvarları dondurur, kaydı kurar, BİR KEZ öder, imzalar
 * (M3 · S3-A, 2026-09-28; `M3-MIMARI-NOTU.md` §5.1 · §9 D7).
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  · Pencere = bir UTC günü (`competition.rules` › `nextCutoffAt`; kaynak izi
 *    `SZAYXQBK`). Dakikalık runner (`kesimTik`) BİTMİŞ ve işlenmemiş her
 *    pencereyi SIRAYLA işler; kaçan tick'ler böyle yakalanır. Bir pencere
 *    düşerse SONRAKİNE GEÇİLMEZ ve "başarılı" denmez (KARAR 16 · AI Agents
 *    L317/L321): defter satırı FAILED kalır, sonraki tick yeniden dener.
 *  · İddia: `LeaderboardRewardDistribution('sk-cutoff', DAILY, windowStart)`
 *    tekilliği — mevcut CH defteri, yeni satır türü. İlk yazan kazanır
 *    (`createMany skipDuplicates`); FAILED ya da 10 dk'dan eski IN_PROGRESS
 *    satır yeniden alınabilir (çöken süreç pencereyi kilitlemez). Aynı
 *    pencereyi iki süreç aynı anda işleyemez.
 *  · Dondurma: her AÇIK kulvar (`kesim.kaynak` › `acikKaynaklar`: takılı VE
 *    girişi açık — Craft kulvarları Ranked kapısına bağlı, sk-craft-kulvar) için
 *    skorlar okunur, `siralamaYap`, `SkLaneEntry` yazılır (`frozenAt`). Pencere
 *    için satır zaten varsa (yarım kalmış deneme) yeniden HESAPLANMAZ, okunur —
 *    donmuş sıra donmuş kalır. Kurulmamış kulvar için satır doğmaz (D7).
 *  · Kayıt: `kesim.rules` › `buildCutoffRecord` (prototip, saf). Kira yalnız
 *    ilk KEYS ödülünde (`firstKeysPaid` = daha önce totalKey > 0 bir kaydı var);
 *    SOL/USD ödeme ANININ canlı tiki (`market:ticks:SOL:1s`) — kira gerekiyor ve
 *    tik yoksa pencere DÜŞER (`RENT_PRICE_OFFLINE`), değer uydurulmaz. Keeper
 *    kalkanı S3-B'nin `SkKeeper`ından okunur; takılana dek `false`.
 *  · Ödeme: façade `sk-cutoff:<uid>:<windowStart>` — KEYS `deltaKeyUnits`,
 *    H2O `items[] 'H2O'` centi (M2 §8.3a; `Item 'H2O'`/`'GOLD'` yoksa pencere
 *    ödemeden ÖNCE `SK_ITEM_NOT_SEEDED` ile düşer — `kesim.tohum`; KEYS/gold
 *    da ödenmez: kısmi ödeme yok), gold `deltaGold` tam sayı
 *    (kuralın ondalıklı sonucu `goldQty`, verilen `goldPaid`). Oyuncuya pencere
 *    başına TEK `SkCutoff` satırı (tekil indeks) — tekrar koşu 0 öder.
 *  · İmza: `digest` (prototipin sha256'sı) sunucu Ed25519 anahtarıyla
 *    (`terminal.imza` anahtarı, ayrı kanon `sk-cutoff:<digest>`); anahtar
 *    yoksa üç alan null, ödeme YİNE olur (K4 kalıbı).
 *  · Seyrek board: 1 oyuncu 1. sırada havuzun 1/H₁₀₀'ünü alır; kalan BASILMAZ
 *    (h.42). "Havuzun %x'i ödendi" defter `meta`sına yazılır (S4-D okur).
 *
 * Saat her yazmada `now` parametresidir; varsayılan `kesim.saat` › `simdi()`.
 * WS `sk:cutoff` ve push: `sk.yayin.ts` S4-A ile geliyor — bugün yalnız log
 * (DURUM "ölçülemedi / yapılmadı").
 */
import { sign } from 'crypto'

import { Prisma } from '@prisma/client'

import prisma from '../../core/config/db'
import logger from '../../core/config/logger'
import { HttpError } from '../../core/types/error'
import { kesinJsonYaz } from '../../utils/kesinJson'
import { applyMutationTx } from '../memoryCore/economy.service'
import { redisFiyatKaynagi, type StrikeFiyatKaynagi } from '../sk-onboarding/strike.fiyat'
import { imzaAnahtari } from '../sk-terminal/terminal.imza'
import { KEY_PER_KEYS } from '../sk-cekirdek/sk.config'
import type { SayiDili } from '../sk-cekirdek/sayi.rules'
import { LANE_POOL_KEYS, laneReward } from '../sk-ilerleme/rewards.rules'
import { acik, acikKaynaklar, type LaneSource } from './kesim.kaynak'
import './kesim.craft.kaynak' // sk-craft-kulvar: Craft (tradeAvg · account) kaynağı takılır; girişi Ranked kapısına bağlı
import { craftIslemSayilari } from './kesim.craft.kaynak'
import {
  KESIM_KAYNAK_IZI,
  KULVARLAR,
  bekleyenPencereler,
  buildCutoffRecord,
  closesMonth,
  closesWeek,
  goldTamSayi,
  h2oCenti,
  kesimOzetMetni,
  kulvarOnizleme,
  kulvarTanimi,
  nextCutoffAt,
  odenenPay,
  siralamaYap,
  utcMidnight,
  type CutoffRecord,
  type KulvarId,
  type LaneBoard,
  type SiraliSatir,
} from './kesim.rules'
import { simdi } from './kesim.saat'
import { kesimEsyalariniGerektir, type KesimEsyasi } from './kesim.tohum'
import { kalkanUygula } from '../sk-efsane/efsane.service' // dalga 3: S3-B bekçi kalkanı
import { yayinla } from '../sk/sk.yayin' // dalga 3: S4-A `sk:cutoff`

export const KESIM_DEFTERI = 'sk-cutoff'
export const ODEME_ANAHTARI = (uid: string, windowStart: number) => `sk-cutoff:${uid}:${windowStart}`
export const SOL_TIK_ANAHTARI = 'market:ticks:SOL:1s'
export const KESIM_IMZA_SURUMU = 'v1-ed25519-cutoff'
/** Bu kadar süredir IN_PROGRESS duran iddia çökmüş sayılır ve yeniden alınır. */
export const ASILI_IDDIA_MS = 10 * 60_000
export const BOARD_SATIR = 100

// ── Bağımlılıklar (testler enjekte eder) ─────────────────────────────────────
export type KesimBagimliliklari = {
  solFiyat: StrikeFiyatKaynagi
  /** Oyuncu Satoshi's Keyboard'un bekçisi mi — S3-B `SkKeeper` (ACTIVE). */
  keeperMi: (uid: string) => Promise<boolean>
  /**
   * Bekçinin kalkanını ödeme transaction'ında YAZAR (S3-B `kalkanUygula`:
   * `protectedUntil`, `lastShieldWindow`, `shieldKeyUnits`) ve kesilen
   * keyUnits'i döner. Kayıttaki `protectionKey` ile aynı olmalı — değilse
   * ödeme düşer (bekçi kalkan öder de korunmaz durumu doğmaz).
   */
  kalkan: (tx: Prisma.TransactionClient, a: { userId: string; cutoffAt: Date; craftRewardKeyUnits: bigint }) => Promise<bigint>
}
// Dalga 3 birleşimi (2026-09-29): S3-B `sk`de → keeper kalkanı gerçek kaynaktan.
const URETIM_BAGIMLILIKLARI: KesimBagimliliklari = {
  solFiyat: redisFiyatKaynagi(undefined, SOL_TIK_ANAHTARI),
  keeperMi: async (uid) => (await prisma.skKeeper.count({ where: { userId: uid, status: 'ACTIVE' } })) > 0,
  kalkan: kalkanUygula,
}
let bagimlilik: KesimBagimliliklari = { ...URETIM_BAGIMLILIKLARI }
export function bagimliliklariKur(b: Partial<KesimBagimliliklari>): void {
  bagimlilik = { ...bagimlilik, ...b }
}
/** Testler için: üretim bağımlılıklarına geri dön. */
export function bagimliliklariSifirla(): void {
  bagimlilik = { ...URETIM_BAGIMLILIKLARI }
}

const hesapYok = () => new HttpError(409, 'Account required', undefined, 'ACCOUNT_REQUIRED')
async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } })
  if (!u) throw hesapYok()
}

// ── İmza ─────────────────────────────────────────────────────────────────────
export type KesimImzasi = { signature: string; signatureKeyId: string; signatureVersion: string }
/** Kanon: `sk-cutoff:<digest>` — terminal kanonundan ayrı, ayrı sürüm adı. */
export const kesimKanonu = (digest: string) => `sk-cutoff:${digest}`
export function kesimKaydiniImzalaVarsa(digest: string): KesimImzasi | null {
  const k = imzaAnahtari()
  if (!k) return null
  const imza = sign(null, Buffer.from(kesimKanonu(digest), 'utf8'), k.ozel)
  return { signature: imza.toString('base64'), signatureKeyId: k.keyId, signatureVersion: KESIM_IMZA_SURUMU }
}

// ── Log sesi (2026-10-02, `kesim.tohum` başlığındaki olay) ───────────────────
// Düşen pencere her dakika yeniden denenir; bu DOĞRU. Ama aynı pencere aynı
// sebeple düştükçe `error` yalnız İLK kez ve sonra saatte bir yazılır, arada
// `debug`. Süreç yeniden açılınca ilk düşüş yine sesli (bellek süreç-içi).
// Yazılan hata işaretlenir ki zamanlayıcı (`jobs/scheduler` › `sk.cutoff.tick`)
// aynı düşüşü ikinci kez `error` diye basmasın.
export const KESIM_SESLI_ARALIK_MS = 3_600_000
const sonSesli = new Map<string, number>()
const loglananHatalar = new WeakSet<object>()

function sesliMi(anahtar: string, t: number): boolean {
  const son = sonSesli.get(anahtar)
  if (son != null && t - son < KESIM_SESLI_ARALIK_MS) return false
  sonSesli.set(anahtar, t)
  return true
}

function pencereSesiniUnut(windowStart: number): void {
  for (const k of [...sonSesli.keys()]) if (k.startsWith(`${windowStart}:`)) sonSesli.delete(k)
}

/** Zamanlayıcı için: bu hata kesim servisinde zaten loglandı mı (sesli ya da sessiz). */
export function kesimHatasiLoglandiMi(err: unknown): boolean {
  return typeof err === 'object' && err !== null && loglananHatalar.has(err)
}

/**
 * Zamanlayıcının `catch`i (`jobs/scheduler` › `sk.cutoff.tick`): pencere
 * düşüşünü servis zaten logladıysa (ilk kez + saatte bir; arası debug) ikinci
 * kez `error` basılmaz. Servisin görmediği hata (ör. bekleyen pencere
 * sorgusu) her zamanki gibi yazılır.
 */
export function kesimTikHatasiniLogla(err: unknown): void {
  if (kesimHatasiLoglandiMi(err)) return
  logger.error('cron:sk.cutoff.tick.failed', { error: err instanceof Error ? err.message : String(err) })
}

/** Yalnız test: süreç başı hâli (hiçbir düşüş görülmemiş). */
export function __kesimSesiniSifirla(): void {
  sonSesli.clear()
}

// ── İddia (LeaderboardRewardDistribution) ────────────────────────────────────
type Iddia = 'alindi' | 'tamam' | 'mesgul'

async function pencereyiIddiaEt(windowStart: number, now: Date): Promise<Iddia> {
  const periodStart = new Date(windowStart)
  const yeni = await prisma.leaderboardRewardDistribution.createMany({
    data: [{ leaderboardId: KESIM_DEFTERI, periodType: 'DAILY', periodStart, processedAt: now, status: 'IN_PROGRESS' }],
    skipDuplicates: true,
  })
  if (yeni.count === 1) return 'alindi'
  const var_ = await prisma.leaderboardRewardDistribution.findUnique({
    where: { leaderboardId_periodType_periodStart: { leaderboardId: KESIM_DEFTERI, periodType: 'DAILY', periodStart } },
    select: { id: true, status: true, processedAt: true },
  })
  if (!var_) return 'mesgul'
  if (var_.status === 'COMPLETED') return 'tamam'
  const asili = var_.status === 'IN_PROGRESS' && now.getTime() - var_.processedAt.getTime() > ASILI_IDDIA_MS
  if (var_.status === 'FAILED' || asili) {
    const yeniden = await prisma.leaderboardRewardDistribution.updateMany({
      where: { id: var_.id, status: var_.status, processedAt: var_.processedAt },
      data: { status: 'IN_PROGRESS', processedAt: now },
    })
    if (yeniden.count === 1) {
      if (sesliMi(`${windowStart}:reclaim:${var_.status}`, now.getTime())) logger.warn('sk.cutoff.window_reclaimed', { windowStart, onceki: var_.status })
      else logger.debug('sk.cutoff.window_reclaimed', { windowStart, onceki: var_.status })
      return 'alindi'
    }
  }
  return 'mesgul'
}

async function iddiayiKapat(windowStart: number, status: 'COMPLETED' | 'FAILED', meta: Prisma.InputJsonValue, now: Date): Promise<void> {
  await prisma.leaderboardRewardDistribution.update({
    where: { leaderboardId_periodType_periodStart: { leaderboardId: KESIM_DEFTERI, periodType: 'DAILY', periodStart: new Date(windowStart) } },
    data: { status, processedAt: now, meta },
  })
}

// ── Dondurma ─────────────────────────────────────────────────────────────────
type Siralar = Map<KulvarId, SiraliSatir[]>

async function kulvarlariDondur(windowStart: number, cutoffAt: number, now: Date): Promise<Siralar> {
  const out: Siralar = new Map()
  for (const k of await acikKaynaklar()) {
    const donmus = await prisma.skLaneEntry.findMany({
      where: { lane: k.lane, windowStart: new Date(windowStart) },
      orderBy: { rank: 'asc' },
      select: { userId: true, score: true, rank: true },
    })
    if (donmus.length > 0) {
      out.set(k.lane, donmus)
      continue
    }
    const sirali = siralamaYap(await k.skorlar(windowStart, cutoffAt))
    if (sirali.length > 0) {
      await prisma.skLaneEntry.createMany({
        data: sirali.map((s) => ({ lane: k.lane, windowStart: new Date(windowStart), userId: s.userId, score: s.score, rank: s.rank, source: k.source, frozenAt: now })),
        skipDuplicates: true,
      })
    }
    out.set(k.lane, sirali)
  }
  return out
}

// ── Kayıt ────────────────────────────────────────────────────────────────────
const siram = (siralar: Siralar, lane: KulvarId, uid: string): SiraliSatir | null =>
  siralar.get(lane)?.find((s) => s.userId === uid) ?? null

function keysBoard(siralar: Siralar, lane: KulvarId, uid: string): LaneBoard {
  const s = siram(siralar, lane, uid)
  const k = kulvarTanimi(lane)
  const pool = k.odul.tip === 'keys' ? k.odul.pool : LANE_POOL_KEYS
  return { you: s ? { rank: s.rank, value: s.score } : null, yourReward: s ? laneReward(s.rank, pool) : 0 }
}

function kaydiKur(uid: string, windowStart: number, cutoffAt: number, siralar: Siralar, firstKeysPaid: boolean, solUsd: number, keeper: boolean, craftTrades: number): CutoffRecord {
  const rank = (lane: KulvarId) => ({ rank: siram(siralar, lane, uid)?.rank ?? null })
  // Craft, bu pencerede DONMUŞ sıra varsa kuruludur (kapı o gün açıktı); kapalı kapı → null, bugünkü gibi.
  const craftKurulu = siralar.has('tradeAvg') || siralar.has('account') || siralar.has('team')
  const team = siram(siralar, 'team', uid)
  const play = siram(siralar, 'play', uid)
  const donemKurulu = (a: KulvarId, b: KulvarId) => siralar.has(a) || siralar.has(b)
  return buildCutoffRecord({
    id: `cutoff-${windowStart}-${cutoffAt}`,
    cutoffAt,
    windowStart,
    scheduled: true,
    craft: craftKurulu
      ? {
          tradeAvg: keysBoard(siralar, 'tradeAvg', uid),
          account: keysBoard(siralar, 'account', uid),
          // Takım payı (`teamSplit`) takım kaynağı takılınca gelir; bugün pay 1 = kendi satırı.
          team: { you: team ? { rank: team.rank, name: '', score: team.score } : null, yourShare: team ? 1 : 0, yourReward: team ? laneReward(team.rank) : 0 },
        }
      : null,
    play: { rank: play?.rank ?? null, value: play?.score ?? null },
    arcade: rank('arcade'),
    manip: rank('manip'),
    lfa: rank('lfa'),
    mergeFall: rank('mergeFall'),
    arena: rank('arena'),
    weekly: closesWeek(cutoffAt) && donemKurulu('weeklyTradeAvg', 'weeklyAccount') ? { tradeAvg: keysBoard(siralar, 'weeklyTradeAvg', uid), account: keysBoard(siralar, 'weeklyAccount', uid) } : null,
    monthly: closesMonth(cutoffAt) && donemKurulu('monthlyTradeAvg', 'monthlyAccount') ? { tradeAvg: keysBoard(siralar, 'monthlyTradeAvg', uid), account: keysBoard(siralar, 'monthlyAccount', uid) } : null,
    firstKeysPaid,
    solUsd,
    craftTrades,
    keeper,
  })
}

async function dahaOnceKeysAldiMi(uid: string): Promise<boolean> {
  const r = await prisma.skCutoff.findFirst({ where: { userId: uid, totalKey: { gt: 0n } }, select: { id: true } })
  return r != null
}

// ── Ödeme ────────────────────────────────────────────────────────────────────
type OdemeOzeti = { keyUnits: bigint; h2oCenti: number; gold: number; odendi: boolean }

async function oyuncuyaOde(uid: string, windowStart: number, record: CutoffRecord, solUsd: number | null, now: Date): Promise<OdemeOzeti> {
  const keyUnits = BigInt(record.totalKey)
  const centi = h2oCenti(record.h2o)
  const gold = goldTamSayi(record.gold)
  const imza = kesimKaydiniImzalaVarsa(record.digest)
  return prisma.$transaction(async (tx) => {
    const var_ = await tx.skCutoff.findUnique({ where: { userId_windowStart: { userId: uid, windowStart: new Date(windowStart) } }, select: { id: true } })
    if (var_) return { keyUnits: 0n, h2oCenti: 0, gold: 0, odendi: false }
    if (record.keeper != null) {
      const kesilen = await bagimlilik.kalkan(tx, { userId: uid, cutoffAt: new Date(record.cutoffAt), craftRewardKeyUnits: BigInt(record.grossKey - record.rentKey) })
      if (kesilen !== BigInt(record.protectionKey)) {
        throw new HttpError(500, 'Keeper shield does not match the cutoff record', { windowStart, kayit: record.protectionKey, kalkan: kesilen.toString() }, 'KEEPER_SHIELD_MISMATCH')
      }
    }
    const odenecek = keyUnits > 0n || centi > 0 || gold > 0
    let mutationId: string | null = null
    if (odenecek) {
      const r = await applyMutationTx(tx, {
        userId: uid,
        kind: 'SK_CUTOFF_REWARD',
        source: 'GAMEPLAY',
        deltaKeyUnits: keyUnits,
        deltaGold: gold,
        items: centi > 0 ? [{ itemCode: 'H2O', quantity: centi }] : undefined,
        acquisition: 'EARNED_RANK',
        acquisitionLabel: `Daily cutoff · ${new Date(windowStart).toISOString().slice(0, 10)}`,
        idempotencyKey: ODEME_ANAHTARI(uid, windowStart),
        refId: record.id,
        pool: 'MAIN',
        description: `SK cutoff ${new Date(windowStart).toISOString().slice(0, 10)}: ${record.summary}`,
      })
      mutationId = r.mutationId
    }
    // `lines` (PnL ortalaması, hesap %) HAM `::jsonb` — Prisma Json yazımı double'ı
    // 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › B). Yer tutucu + kesin yazım.
    const kesim = await tx.skCutoff.create({
      data: {
        userId: uid,
        windowStart: new Date(windowStart),
        cutoffAt: new Date(record.cutoffAt),
        scheduled: record.scheduled,
        lines: [],
        grossKey: BigInt(record.grossKey),
        rentKey: BigInt(record.rentKey),
        shieldKey: BigInt(record.protectionKey),
        totalKey: keyUnits,
        h2oCenti: centi,
        goldQty: new Prisma.Decimal(record.gold),
        goldPaid: gold,
        solUsd: record.rentKey > 0 ? solUsd : null,
        craftTrades: record.craftTrades,
        summary: record.summary,
        digest: record.digest,
        signature: imza?.signature ?? null,
        signatureKeyId: imza?.signatureKeyId ?? null,
        signatureVersion: imza?.signatureVersion ?? null,
        mutationId,
        paidAt: odenecek ? now : null,
      },
      select: { id: true },
    })
    await kesinJsonYaz(tx, 'SkCutoff', kesim.id, { lines: record.lines })
    return { keyUnits, h2oCenti: centi, gold, odendi: odenecek }
  })
}

// ── Pencere ──────────────────────────────────────────────────────────────────
type KulvarOzeti = { players: number; paid: { key: number; h2o: number; gold: number }; pool: { key: number; h2o: number; gold: number }; paidPct: { key: number; h2o: number; gold: number } }
export type PencereOzeti = { windowStart: number; cutoffAt: number; players: number; paidUsers: number; keyUnits: string; h2oCenti: number; gold: number; lanes: Record<string, KulvarOzeti> }

async function pencereyiIsle(windowStart: number, now: Date): Promise<PencereOzeti> {
  const cutoffAt = nextCutoffAt(windowStart)
  const siralar = await kulvarlariDondur(windowStart, cutoffAt, now)
  const oyuncular = new Set<string>()
  for (const s of siralar.values()) for (const r of s) oyuncular.add(r.userId)

  let solUsd: number | null = null
  const toplam = { keyUnits: 0n, h2oCenti: 0, gold: 0, paidUsers: 0 }
  const lanes: Record<string, KulvarOzeti> = {}
  for (const [lane, satirlar] of siralar) {
    const k = kulvarTanimi(lane)
    const pool = k.odul.tip === 'keys' ? { key: k.odul.pool, h2o: 0, gold: 0 } : { key: 0, h2o: k.odul.h2oPool, gold: k.odul.goldPool }
    lanes[lane] = { players: satirlar.length, paid: { key: 0, h2o: 0, gold: 0 }, pool, paidPct: { key: 0, h2o: 0, gold: 0 } }
  }

  // Tohum denetimi ÖDEMEDEN ÖNCE (kesim.tohum): oyuncusu olan kulvarların
  // havuzları hangi eşyayı ödeyecekse o satır DB'de olmalı. Yoksa pencere
  // kimseye ödeme yapılmadan SK_ITEM_NOT_SEEDED ile düşer (kısmi ödeme yok).
  const gereken = new Set<KesimEsyasi>()
  for (const [lane, satirlar] of siralar) {
    if (satirlar.length === 0) continue
    const odul = kulvarTanimi(lane).odul
    if (odul.tip === 'keys') continue
    if (odul.h2oPool > 0) gereken.add('H2O')
    if (odul.goldPool > 0) gereken.add('GOLD')
  }
  await kesimEsyalariniGerektir([...gereken], now)

  // Craft işlem sayısı (`craftTrades`) yalnız Craft bu pencerede açıksa gerçek kayıttan; değilse 0 (giren yok).
  const craftSayilari = siralar.has('tradeAvg') || siralar.has('account') ? await craftIslemSayilari(windowStart, cutoffAt) : new Map<string, number>()
  for (const uid of [...oyuncular].sort()) {
    const firstKeysPaid = await dahaOnceKeysAldiMi(uid)
    const keeper = await bagimlilik.keeperMi(uid)
    const craftTrades = craftSayilari.get(uid) ?? 0
    let record = kaydiKur(uid, windowStart, cutoffAt, siralar, firstKeysPaid, 0, keeper, craftTrades)
    if (record.grossKey > 0 && !firstKeysPaid) {
      // Kira: SOL/USD ödeme ANININ canlı tiki. Yoksa değer uydurulmaz — pencere düşer, sonraki tick dener.
      if (solUsd == null) {
        const f = await bagimlilik.solFiyat.olc(now.getTime())
        if (!f) throw new HttpError(503, 'SOL price is offline; the KEYS rent cannot be priced', { windowStart }, 'RENT_PRICE_OFFLINE')
        solUsd = f.price
      }
      record = kaydiKur(uid, windowStart, cutoffAt, siralar, firstKeysPaid, solUsd, keeper, craftTrades)
    }
    const o = await oyuncuyaOde(uid, windowStart, record, solUsd, now)
    if (o.odendi) toplam.paidUsers += 1
    toplam.keyUnits += o.keyUnits
    toplam.h2oCenti += o.h2oCenti
    toplam.gold += o.gold
    if (o.odendi) {
      for (const l of record.lines) {
        const oz = lanes[l.lane]
        if (!oz) continue
        oz.paid.key += l.key / KEY_PER_KEYS
        oz.paid.h2o += l.h2o
        oz.paid.gold += l.gold
      }
    }
  }
  for (const oz of Object.values(lanes)) {
    oz.paidPct = { key: odenenPay(oz.paid.key, oz.pool.key), h2o: odenenPay(oz.paid.h2o, oz.pool.h2o), gold: odenenPay(oz.paid.gold, oz.pool.gold) }
  }
  return { windowStart, cutoffAt, players: oyuncular.size, paidUsers: toplam.paidUsers, keyUnits: toplam.keyUnits.toString(), h2oCenti: toplam.h2oCenti, gold: toplam.gold, lanes }
}

// ── Runner ───────────────────────────────────────────────────────────────────
async function sonIslenenBitis(): Promise<number | null> {
  const r = await prisma.leaderboardRewardDistribution.findFirst({
    where: { leaderboardId: KESIM_DEFTERI, status: 'COMPLETED' },
    orderBy: { periodStart: 'desc' },
    select: { periodStart: true },
  })
  return r ? nextCutoffAt(r.periodStart.getTime()) : null
}

async function ilkKayit(): Promise<number | null> {
  let en: number | null = null
  for (const k of await acikKaynaklar()) {
    const t = await k.enEskiKayit()
    if (t != null && (en == null || t < en)) en = t
  }
  return en
}

/**
 * Dakikalık tick. Bitmiş ve işlenmemiş pencereleri sırayla işler; ilk hatada
 * durur (FAILED defter satırı + fırlatır — `olcumlu()` sarmalayıcı loglar).
 */
export async function kesimTik(now: Date = simdi()): Promise<{ islenen: PencereOzeti[]; atlanan: number[] }> {
  const pencereler = bekleyenPencereler(await sonIslenenBitis(), await ilkKayit(), now.getTime())
  const islenen: PencereOzeti[] = []
  const atlanan: number[] = []
  for (const w of pencereler) {
    const iddia = await pencereyiIddiaEt(w, now)
    if (iddia === 'tamam') continue
    if (iddia === 'mesgul') {
      atlanan.push(w)
      break // başka bir süreç işliyor — sırayı bozma, sonraki tick bakar
    }
    try {
      const ozet = await pencereyiIsle(w, now)
      await iddiayiKapat(w, 'COMPLETED', ozet as unknown as Prisma.InputJsonValue, now)
      pencereSesiniUnut(w)
      logger.info('sk.cutoff.window_completed', ozet)
      // Kare gizli veri taşımaz; istemci kendi kaydını REST'ten okur (en iyi çaba).
      await yayinla('sk:cutoff', { windowStart: new Date(w).toISOString() }, now)
      islenen.push(ozet)
    } catch (error) {
      const sebep = error instanceof Error ? error.message : String(error)
      const kod = (error as HttpError)?.code ?? null
      await iddiayiKapat(w, 'FAILED', { error: sebep, code: kod }, now).catch(() => undefined)
      if (sesliMi(`${w}:fail:${kod ?? sebep}`, now.getTime())) logger.error('sk.cutoff.window_failed', { windowStart: w, error: sebep, code: kod })
      else logger.debug('sk.cutoff.window_failed', { windowStart: w, error: sebep, code: kod })
      if (typeof error === 'object' && error !== null) loglananHatalar.add(error)
      throw error
    }
  }
  return { islenen, atlanan }
}

// ── Okuma uçları ─────────────────────────────────────────────────────────────
async function handlelar(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const u = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true } })
  return new Map(u.map((x) => [x.id, x.username]))
}

/** `reward`: o sıranın kulvar ödülü, `boards/me` önizlemesiyle aynı kaynak (`kulvarOnizleme`; KEYS anahtar birimi). KARAR 76 b. */
export type BoardSatiri = { rank: number; userId: string; handle: string; score: number; you: boolean; reward: { key: number; h2o: number; gold: number } }
export type BoardDto = {
  lane: KulvarId
  lanes: KulvarId[]
  window: 'today' | string
  windowStart: string
  cutoffAt: string
  frozen: boolean
  source: string
  players: number
  rows: BoardSatiri[]
  me: BoardSatiri | null
}

/** Takılı VE girişi açık kulvar kimlikleri, katalog sırasıyla. */
async function acikIdler(): Promise<KulvarId[]> {
  const acikKume = new Set((await acikKaynaklar()).map((k) => k.lane))
  return KULVARLAR.map((k) => k.id).filter((id) => acikKume.has(id))
}

const pencereCoz = (window: string | undefined, now: number): { windowStart: number; today: boolean } => {
  if (!window || window === 'today') return { windowStart: utcMidnight(now), today: true }
  const ms = /^\d+$/.test(window) ? Number(window) : Date.parse(window)
  if (!Number.isFinite(ms)) throw new HttpError(400, 'window must be "today", epoch ms or an ISO date')
  const w = utcMidnight(ms)
  return { windowStart: w, today: w === utcMidnight(now) }
}

async function canliSiralar(k: LaneSource, windowStart: number, now: number): Promise<SiraliSatir[]> {
  return siralamaYap(await k.skorlar(windowStart, now))
}

async function donmusSiralar(lane: KulvarId, windowStart: number): Promise<SiraliSatir[]> {
  return prisma.skLaneEntry.findMany({ where: { lane, windowStart: new Date(windowStart) }, orderBy: { rank: 'asc' }, select: { userId: true, score: true, rank: true } })
}

export async function board(uid: string, laneParam: string | undefined, window: string | undefined, now: Date = simdi()): Promise<BoardDto> {
  await hesapVarMi(uid)
  const lanes = await acikIdler()
  const lane = (laneParam ?? lanes[0] ?? 'play') as KulvarId
  const k = await acik(lane)
  if (!k) throw new HttpError(404, `Lane ${lane} has no source yet`, { lanes }, 'LANE_NOT_INSTALLED')
  const { windowStart, today } = pencereCoz(window, now.getTime())
  const donmus = await donmusSiralar(lane, windowStart)
  const frozen = donmus.length > 0 || !today
  const sirali = frozen ? donmus : await canliSiralar(k, windowStart, now.getTime())
  const ust = sirali.slice(0, BOARD_SATIR)
  const benim = sirali.find((s) => s.userId === uid) ?? null
  const ad = await handlelar([...new Set([...ust.map((s) => s.userId), ...(benim ? [benim.userId] : [])])])
  const satir = (s: SiraliSatir): BoardSatiri => ({ rank: s.rank, userId: s.userId, handle: ad.get(s.userId) ?? '', score: s.score, you: s.userId === uid, reward: kulvarOnizleme(lane, s.rank) })
  return {
    lane,
    lanes,
    window: today ? 'today' : new Date(windowStart).toISOString(),
    windowStart: new Date(windowStart).toISOString(),
    cutoffAt: new Date(nextCutoffAt(windowStart)).toISOString(),
    frozen,
    source: k.source,
    players: sirali.length,
    rows: ust.map(satir),
    me: benim ? satir(benim) : null,
  }
}

export type BenimKulvarim = { lane: KulvarId; label: string; rank: number | null; score: number | null; players: number; preview: { key: number; h2o: number; gold: number } }
export async function benimBoardlarim(uid: string, now: Date = simdi()): Promise<{ windowStart: string; cutoffAt: string; lanes: BenimKulvarim[]; notInstalled: KulvarId[] }> {
  await hesapVarMi(uid)
  const windowStart = utcMidnight(now.getTime())
  const lanes: BenimKulvarim[] = []
  const acikKaynak = await acikKaynaklar()
  // Katalog sırası (`KULVARLAR`), board `lanes` ile aynı — takılma sırası değil.
  const sira = new Map(KULVARLAR.map((k, i) => [k.id, i]))
  for (const k of [...acikKaynak].sort((a, b) => sira.get(a.lane)! - sira.get(b.lane)!)) {
    const sirali = await canliSiralar(k, windowStart, now.getTime())
    const b = sirali.find((s) => s.userId === uid) ?? null
    lanes.push({ lane: k.lane, label: kulvarTanimi(k.lane).label, rank: b?.rank ?? null, score: b?.score ?? null, players: sirali.length, preview: kulvarOnizleme(k.lane, b?.rank ?? null) })
  }
  return {
    windowStart: new Date(windowStart).toISOString(),
    cutoffAt: new Date(nextCutoffAt(windowStart)).toISOString(),
    lanes,
    notInstalled: KULVARLAR.map((k) => k.id).filter((id) => !acikKaynak.some((k) => k.lane === id)),
  }
}

export async function sonrakiKesim(uid: string, now: Date = simdi()) {
  const ben = await benimBoardlarim(uid, now)
  const cutoffAt = nextCutoffAt(utcMidnight(now.getTime()))
  const onceki = await prisma.skCutoff.findFirst({ where: { userId: uid }, orderBy: { windowStart: 'desc' }, select: { windowStart: true, totalKey: true } })
  return {
    nextCutoffAt: new Date(cutoffAt).toISOString(),
    windowStart: ben.windowStart,
    remainingMs: Math.max(0, cutoffAt - now.getTime()),
    closesWeek: closesWeek(cutoffAt),
    closesMonth: closesMonth(cutoffAt),
    lanes: ben.lanes.map((l) => {
      const k = kulvarTanimi(l.lane)
      return { ...l, pool: k.odul.tip === 'keys' ? { key: k.odul.pool, h2o: 0, gold: 0 } : { key: 0, h2o: k.odul.h2oPool, gold: k.odul.goldPool } }
    }),
    notInstalled: ben.notInstalled,
    /** Kira yalnız ilk KEYS ödülünde: daha önce KEYS aldıysa `false`. */
    rentDue: !(await dahaOnceKeysAldiMi(uid)),
    lastCutoffAt: onceki ? new Date(onceki.windowStart).toISOString() : null,
    kaynakIzi: KESIM_KAYNAK_IZI,
  }
}

type KesimSatiri = Prisma.SkCutoffGetPayload<object>
/**
 * `summary` isteğin dilinde, kaydın sayılarından (KARAR 79 b); saklı EN `summary` yeni kayıtta EN ile bayt bayt aynı.
 * Gold VERİLEN tam sayıdır (`goldPaid`, cüzdana giden `deltaGold`; KARAR 79 F-2, Blok 113) — ajan özetiyle aynı alan.
 * `goldQty` (kuralın ondalıklı sonucu, imzanın konusu) veri olarak kalır.
 */
export const kesimDto = (r: KesimSatiri, dil: SayiDili) => ({
  windowStart: r.windowStart.toISOString(),
  cutoffAt: r.cutoffAt.toISOString(),
  scheduled: r.scheduled,
  lines: r.lines,
  grossKeyUnits: r.grossKey.toString(),
  rentKeyUnits: r.rentKey.toString(),
  shieldKeyUnits: r.shieldKey.toString(),
  totalKeyUnits: r.totalKey.toString(),
  keys: Number(r.totalKey) / KEY_PER_KEYS,
  h2o: r.h2oCenti / 100,
  goldQty: r.goldQty.toNumber(),
  goldPaid: r.goldPaid,
  solUsd: r.solUsd,
  /** Pencere içindeki Ranked işlem sayısı (sk-craft-kulvar; Craft kapalıyken 0). */
  craftTrades: r.craftTrades,
  summary: kesimOzetMetni({ keyUnits: Number(r.totalKey), h2o: r.h2oCenti / 100, gold: r.goldPaid }, dil),
  digest: r.digest,
  signature: r.signature,
  signatureKeyId: r.signatureKeyId,
  signatureVersion: r.signatureVersion,
  mutationId: r.mutationId,
  paidAt: r.paidAt?.toISOString() ?? null,
})
export type KesimKaydiDto = ReturnType<typeof kesimDto>

export const GECMIS_SAYFA = 20
export async function kesimGecmisi(uid: string, dil: SayiDili, cursor: string | undefined, limit = GECMIS_SAYFA) {
  await hesapVarMi(uid)
  const take = Math.min(Math.max(1, limit), 50)
  const once = cursor ? Number(cursor) : null
  if (cursor && !Number.isFinite(once)) throw new HttpError(400, 'cursor must be epoch ms')
  const rows = await prisma.skCutoff.findMany({
    where: { userId: uid, ...(once ? { windowStart: { lt: new Date(once) } } : {}) },
    orderBy: { windowStart: 'desc' },
    take: take + 1,
  })
  const sayfa = rows.slice(0, take)
  return { records: sayfa.map((r) => kesimDto(r, dil)), nextCursor: rows.length > take ? String(sayfa[sayfa.length - 1]!.windowStart.getTime()) : null }
}

export async function kesimKaydi(uid: string, windowStart: string, dil: SayiDili) {
  await hesapVarMi(uid)
  const ms = /^\d+$/.test(windowStart) ? Number(windowStart) : Date.parse(windowStart)
  if (!Number.isFinite(ms)) throw new HttpError(400, 'windowStart must be epoch ms or an ISO date')
  const r = await prisma.skCutoff.findUnique({ where: { userId_windowStart: { userId: uid, windowStart: new Date(utcMidnight(ms)) } } })
  if (!r) throw new HttpError(404, 'No cutoff record for this window', undefined, 'CUTOFF_NOT_FOUND')
  return { ...kesimDto(r, dil), canon: kesimKanonu(r.digest) }
}
