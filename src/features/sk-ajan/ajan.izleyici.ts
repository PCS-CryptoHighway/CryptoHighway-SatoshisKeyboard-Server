/**
 * SK·AI izleyicisi — worker'ın beyni (S6 · sk-ajan, 2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Üç ritim (`src/workers/sk-ajan.worker.ts` çağırır; testler doğrudan):
 *
 *  1. `fiyatTik` (1 sn) — canlı tik (`market:ticks:<SYM>:1s`, terminalle aynı
 *     kaynak, tazelik `TAZE_MS` 5 sn; bayat pazar OFFLINE → o pazarda HİÇBİR
 *     şey değerlendirilmez, değer uydurulmaz):
 *       · izlenen pazar 5 dk'da eşiği aştıysa (`watchMove`) izleyen her
 *         oyuncuya WATCH_MOVE — pazar başına 5 dk'da bir (Redis `SET NX PX`).
 *       · bekleyen koşul sağlandıysa (`conditionMet`) PENDING → FIRED koşullu
 *         güncelleme (bir kez) + CONDITION_HIT. İŞLEM AÇILMAZ.
 *       · açık SK_1 pozisyon likidasyon yolunun 3/4'ünü geçtiyse
 *         LIQUIDATION_CLOSE (pozisyon başına bir kez). Terminal gözcüsüne
 *         (`terminal.gozcu.ts`) DOKUNULMAZ: satırlar DB'den okunur, kapanış
 *         gözcünün işidir.
 *  2. `boardTik` (10 sn, prototip `engine.ts:331` ile aynı) — kurulu her
 *     kulvarın bugünkü canlı sırası; `SkAgentRank` son sırayı tutar; ≤ 100 →
 *     > 100 geçişi koşullu güncellemeyle BİR KEZ yakalanır → RANK_DROPPED.
 *  3. `kesimTara` (60 sn) + `sk:update` aboneliği (`sk:cutoff {windowStart}`) —
 *     son 24 saatin `SkCutoff` satırları; ödül varsa CUTOFF_REWARD, yoksa
 *     CUTOFF_NONE. Abonelik hızlı yol, tarama kaçan yayının yedeği; ikisi de
 *     aynı `eventKey`e yazar → tek mesaj.
 *
 * Bayrak: tik başında `herhangiAcikMi` (şemsiye + SK_AJAN_ENABLED dünya için
 * açık YA DA allowlist dolu) — değilse tik hiç iş yapmaz. Yazmadan önce
 * kullanıcı başına `ajanAcikMi` (allowUserIds). Kapalı kullanıcıya mesaj
 * yazılmaz, push gitmez; koşulu tetiklenmez (PENDING kalır).
 */
import type { ActiveMission } from '@prisma/client'

import prisma from '../../core/config/db'
import logger from '../../core/config/logger'
import redisClient from '../../core/config/redis'
import { KEY_PER_KEYS, type MarketId } from '../sk-cekirdek/sk.config'
import { acikKaynaklar } from '../sk-kesim/kesim.kaynak' // sk-craft-kulvar: takılı VE girişi açık kulvarlar (kapalı Craft izlenmez)
import { kulvarTanimi, siralamaYap, utcMidnight, type KulvarId } from '../sk-kesim/kesim.rules'
import { TAZE_MS, tikCoz, type OlculmusFiyat } from '../sk-onboarding/strike.fiyat'
import { markPosition } from '../sk-piyasa/perps.rules'
import { satirdanPozisyon } from '../sk-terminal/terminal.adapter'
import { CANLI_TIK_ONEKI, tikAnahtari } from '../sk-terminal/terminal.fiyat'
import { skAcikMi } from '../sk/sk.service'
import { SK_YAYIN_KANALI } from '../sk/sk.yayin'
import { mesajYaz } from './ajan.bildirim'
import {
  OLAY_ANAHTARI,
  WATCH_WINDOW_MS,
  conditionMet,
  ilkYuzdenDustuMu,
  likidasyonYakinMi,
  odulVarMi,
  pazarMi,
  watchMove,
  ODENEN_ILK,
  type KesimVerisi,
  type Yon,
} from './ajan.rules'
import { SK_AJAN_BAYRAGI, ajanAcikMi } from './ajan.service'

// ── Bağımlılıklar (testte enjekte) ───────────────────────────────────────────
export interface AjanFiyatKaynagi {
  /** `[t − TAZE_MS, t]` içindeki SON tik; yoksa null (OFFLINE). */
  olc(sym: MarketId, t: number): Promise<OlculmusFiyat | null>
  /** `[from, to]` içindeki İLK tik; yoksa null. */
  ilk(sym: MarketId, from: number, to: number): Promise<OlculmusFiyat | null>
}

type ZRange = Pick<typeof redisClient, 'zRange'>

export function ajanFiyatKaynagi(r: ZRange = redisClient, onek = CANLI_TIK_ONEKI): AjanFiyatKaynagi {
  return {
    async olc(sym, t) {
      const [son] = await r.zRange(tikAnahtari(onek, sym), t, t - TAZE_MS, { BY: 'SCORE', REV: true, LIMIT: { offset: 0, count: 1 } })
      return son ? tikCoz(son) : null
    },
    async ilk(sym, from, to) {
      const [bas] = await r.zRange(tikAnahtari(onek, sym), from, to, { BY: 'SCORE', LIMIT: { offset: 0, count: 1 } })
      return bas ? tikCoz(bas) : null
    },
  }
}

export type AjanBagimliliklari = {
  fiyat: AjanFiyatKaynagi
  /** Kullanıcı başına bayrak (şemsiye + SK_AJAN_ENABLED, allowUserIds). */
  acikMi: (uid: string) => Promise<boolean>
  /** Tik ön kapısı: bayrak kimse için açık değilse iş yapılmaz. */
  herhangiAcikMi: () => Promise<boolean>
  /** Pazar başına hızlı-hareket kilidi (`SET NX PX`); alındıysa true. */
  kilit: (anahtar: string, ms: number) => Promise<boolean>
}

export async function ajanHerhangiAcikMi(): Promise<boolean> {
  try {
    if (!(await skAcikMi())) return false
    const row = await prisma.featureFlag.findUnique({ where: { key: SK_AJAN_BAYRAGI }, select: { enabled: true, payload: true } })
    if (!row) return false
    if (row.enabled) return true
    const ids = (row.payload as { allowUserIds?: unknown } | null)?.allowUserIds
    return Array.isArray(ids) && ids.length > 0
  } catch (error) {
    logger.warn('sk.ajan.flag_unreadable', { error: String((error as Error)?.message ?? error) })
    return false
  }
}

export const IZLEME_KILIDI = (m: MarketId) => `sk:ajan:izle:${m}`

const URETIM: AjanBagimliliklari = {
  fiyat: ajanFiyatKaynagi(),
  acikMi: ajanAcikMi,
  herhangiAcikMi: ajanHerhangiAcikMi,
  kilit: async (anahtar, ms) => (await redisClient.set(anahtar, String(Date.now()), { NX: true, PX: ms })) === 'OK',
}

export type FiyatTikSonucu = { izleme: number; kosul: number; likidasyon: number; offline: MarketId[] }

export class AjanIzleyici {
  /** Uyarısı yazılmış pozisyonlar (DB tekilliği asıl kapı; bu küme tekrar denemeyi keser). */
  private uyarilan = new Set<string>()

  constructor(private readonly b: AjanBagimliliklari = URETIM) {}

  sifirla(): void {
    this.uyarilan.clear()
  }

  private acikOnbellek(): (uid: string) => Promise<boolean> {
    const m = new Map<string, Promise<boolean>>()
    return (uid) => {
      let p = m.get(uid)
      if (!p) {
        p = this.b.acikMi(uid).catch(() => false)
        m.set(uid, p)
      }
      return p
    }
  }

  // ═══ 1 · fiyat ═══════════════════════════════════════════════════════════
  async fiyatTik(now: Date = new Date()): Promise<FiyatTikSonucu> {
    const sonuc: FiyatTikSonucu = { izleme: 0, kosul: 0, likidasyon: 0, offline: [] }
    if (!(await this.b.herhangiAcikMi())) return sonuc
    const t = now.getTime()
    const acik = this.acikOnbellek()

    // Classic'te açılan SK_1 satırları (MARKETPLACE, skMode null) BİLEREK dâhil:
    // uyarı pozisyona aittir, ekrana değil (DERSLER KARAR 45; h.30 tek defter).
    const [izlemeler, kosullar, pozisyonlar] = await Promise.all([
      prisma.skAgentWatch.findMany({ select: { userId: true, market: true } }),
      prisma.skAgentCondition.findMany({ where: { status: 'PENDING' } }),
      prisma.activeMission.findMany({ where: { rulesVersion: 'SK_1', status: 'OPEN' } }),
    ])

    const pazarlar = new Set<MarketId>()
    for (const w of izlemeler) if (pazarMi(w.market)) pazarlar.add(w.market)
    for (const c of kosullar) if (pazarMi(c.market)) pazarlar.add(c.market)
    for (const p of pozisyonlar) if (pazarMi(p.symbol)) pazarlar.add(p.symbol)

    const fiyat = new Map<MarketId, OlculmusFiyat>()
    for (const m of pazarlar) {
      const f = await this.b.fiyat.olc(m, t)
      if (f) fiyat.set(m, f)
      else sonuc.offline.push(m)
    }

    // Hızlı hareket (agent.ts:481-487) — pazar başına bir karar, izleyen herkese.
    const izleyenler = new Map<MarketId, string[]>()
    for (const w of izlemeler) {
      if (!pazarMi(w.market)) continue
      izleyenler.set(w.market, [...(izleyenler.get(w.market) ?? []), w.userId])
    }
    for (const [m, kullanicilar] of izleyenler) {
      const son = fiyat.get(m)
      if (!son) continue
      const bas = await this.b.fiyat.ilk(m, t - WATCH_WINDOW_MS, t)
      const pct = bas ? watchMove(m, [bas, son], t) : null
      if (pct == null) continue
      if (!(await this.b.kilit(IZLEME_KILIDI(m), WATCH_WINDOW_MS))) continue
      for (const uid of kullanicilar) {
        if (!(await acik(uid))) continue
        const r = await mesajYaz({ userId: uid, kind: 'WATCH_MOVE', eventKey: OLAY_ANAHTARI.izleme(m, t), data: { market: m, pct }, now })
        if (r) sonuc.izleme += 1
      }
    }

    // Koşullar (agent.ts:489-491) — tetik bir kez (PENDING → FIRED koşullu).
    for (const c of kosullar) {
      if (!pazarMi(c.market)) continue
      const f = fiyat.get(c.market)
      if (!f) continue
      const op = c.op === 'ABOVE' ? 'above' : 'below'
      const esik = c.price.toNumber()
      if (!conditionMet({ op, price: esik }, f.price)) continue
      if (!(await acik(c.userId))) continue
      const u = await prisma.skAgentCondition.updateMany({ where: { id: c.id, status: 'PENDING' }, data: { status: 'FIRED', firedAt: now, firedPrice: String(f.price) } })
      if (u.count !== 1) continue
      const r = await mesajYaz({
        userId: c.userId,
        kind: 'CONDITION_HIT',
        eventKey: OLAY_ANAHTARI.kosul(c.id),
        data: { conditionId: c.id, market: c.market, op, price: esik, now: f.price, then: (c.thenSide as Yon | null) ?? null },
        now,
      })
      if (r) sonuc.kosul += 1
    }

    // Likidasyon yakın (engine.ts:115-128) — pozisyon başına bir kez.
    const acikIdler = new Set(pozisyonlar.map((p) => p.id))
    for (const id of this.uyarilan) if (!acikIdler.has(id)) this.uyarilan.delete(id)
    for (const row of pozisyonlar) {
      if (this.uyarilan.has(row.id) || !pazarMi(row.symbol)) continue
      const f = fiyat.get(row.symbol)
      if (!f) continue
      const n = await this.likidasyonaBak(row, f.price, now, acik)
      if (n) sonuc.likidasyon += 1
    }
    return sonuc
  }

  private async likidasyonaBak(row: ActiveMission, price: number, now: Date, acik: (uid: string) => Promise<boolean>): Promise<boolean> {
    let pos
    try {
      pos = satirdanPozisyon(row)
    } catch (error) {
      // Okunamayan satır sessiz düşmez (terminal gözcüsüyle aynı kural).
      logger.error('sk.ajan.position_unreadable', { positionId: row.id, error: String((error as Error)?.message ?? error) })
      return false
    }
    const m = markPosition(pos, price, now.getTime())
    if (!likidasyonYakinMi(pos.entryPrice, m.liqPrice, price)) return false
    if (!(await acik(row.userId))) return false
    const r = await mesajYaz({
      userId: row.userId,
      kind: 'LIQUIDATION_CLOSE',
      eventKey: OLAY_ANAHTARI.likidasyon(row.id),
      data: { positionId: row.id, market: pos.marketId, side: pos.side, price, liq: m.liqPrice },
      now,
    })
    this.uyarilan.add(row.id)
    return r != null
  }

  // ═══ 2 · board ═══════════════════════════════════════════════════════════
  async boardTik(now: Date = new Date()): Promise<{ dusus: number; kulvar: number }> {
    if (!(await this.b.herhangiAcikMi())) return { dusus: 0, kulvar: 0 }
    const t = now.getTime()
    const windowStart = utcMidnight(t)
    const ws = new Date(windowStart)
    const acik = this.acikOnbellek()
    let dusus = 0
    let kulvar = 0
    for (const k of await acikKaynaklar()) {
      kulvar += 1
      const sirali = siralamaYap(await k.skorlar(windowStart, t))
      if (sirali.length === 0) continue
      const once = new Map(
        (await prisma.skAgentRank.findMany({ where: { lane: k.lane, windowStart: ws }, select: { userId: true, rank: true, inTop: true } })).map((r) => [r.userId, r]),
      )
      const yeni = sirali.filter((s) => !once.has(s.userId))
      if (yeni.length) {
        await prisma.skAgentRank.createMany({ data: yeni.map((s) => ({ userId: s.userId, lane: k.lane, windowStart: ws, rank: s.rank, inTop: s.rank <= ODENEN_ILK })), skipDuplicates: true })
      }
      for (const s of sirali) {
        const o = once.get(s.userId)
        if (!o || o.rank === s.rank) continue
        const ust = s.rank <= ODENEN_ILK
        if (o.inTop && ilkYuzdenDustuMu(o.rank, s.rank)) {
          // Geçiş KOŞULLU: yalnız `inTop = true` satırı düşürür → iki worker aynı düşüşü iki kez yazamaz.
          const u = await prisma.skAgentRank.updateMany({ where: { userId: s.userId, lane: k.lane, windowStart: ws, inTop: true }, data: { inTop: false, rank: s.rank } })
          if (u.count !== 1 || !(await acik(s.userId))) continue
          const r = await mesajYaz({
            userId: s.userId,
            kind: 'RANK_DROPPED',
            eventKey: OLAY_ANAHTARI.dusus(k.lane, windowStart, o.rank, s.rank, t),
            data: { lane: k.lane, label: kulvarTanimi(k.lane as KulvarId).label, windowStart: ws.toISOString(), before: o.rank, after: s.rank },
            now,
          })
          if (r) dusus += 1
        } else {
          await prisma.skAgentRank.updateMany({ where: { userId: s.userId, lane: k.lane, windowStart: ws }, data: { rank: s.rank, inTop: ust } })
        }
      }
    }
    return { dusus, kulvar }
  }

  // ═══ 3 · kesim ═══════════════════════════════════════════════════════════
  /** Son 24 saatin (ya da tek pencerenin) kesim kayıtlarına haber; zaten yazılmışı atlar. */
  async kesimTara(now: Date = new Date(), windowStart?: number): Promise<{ odul: number; bos: number }> {
    const sonuc = { odul: 0, bos: 0 }
    if (!(await this.b.herhangiAcikMi())) return sonuc
    const kayitlar = await prisma.skCutoff.findMany({
      where: windowStart != null ? { windowStart: new Date(windowStart) } : { createdAt: { gte: new Date(now.getTime() - KESIM_TARAMA_MS) } },
      select: { userId: true, windowStart: true, cutoffAt: true, totalKey: true, h2oCenti: true, goldPaid: true, summary: true, paidAt: true },
    })
    if (kayitlar.length === 0) return sonuc
    const anahtar = (r: { windowStart: Date }) => OLAY_ANAHTARI.kesim(r.windowStart.getTime())
    const yazilmis = new Set(
      (
        await prisma.skAgentMessage.findMany({
          where: { kind: { in: ['CUTOFF_REWARD', 'CUTOFF_NONE'] }, eventKey: { in: [...new Set(kayitlar.map(anahtar))] }, userId: { in: [...new Set(kayitlar.map((r) => r.userId))] } },
          select: { userId: true, eventKey: true },
        })
      ).map((m) => `${m.userId}|${m.eventKey}`),
    )
    const acik = this.acikOnbellek()
    for (const r of kayitlar) {
      if (yazilmis.has(`${r.userId}|${anahtar(r)}`)) continue
      if (!(await acik(r.userId))) continue
      const data: KesimVerisi = {
        windowStart: r.windowStart.toISOString(),
        cutoffAt: r.cutoffAt.toISOString(),
        summary: r.summary,
        keys: Number(r.totalKey) / KEY_PER_KEYS,
        h2o: r.h2oCenti / 100,
        gold: r.goldPaid,
      }
      const odul = r.paidAt != null && odulVarMi({ totalKeyUnits: Number(r.totalKey), h2o: r.h2oCenti, gold: r.goldPaid })
      const y = await mesajYaz({ userId: r.userId, kind: odul ? 'CUTOFF_REWARD' : 'CUTOFF_NONE', eventKey: anahtar(r), data, now })
      if (y) sonuc[odul ? 'odul' : 'bos'] += 1
    }
    return sonuc
  }

  /** `sk:update` kanal mesajı: yalnız yönsüz `sk:cutoff {windowStart}` karesi işlenir. */
  async kanalMesaji(message: string, now: Date = new Date()): Promise<boolean> {
    let kare: { payload?: { tur?: string; windowStart?: string }; yon?: unknown }
    try {
      kare = JSON.parse(message)
    } catch {
      return false
    }
    if (kare.yon || kare.payload?.tur !== 'sk:cutoff' || typeof kare.payload.windowStart !== 'string') return false
    const w = Date.parse(kare.payload.windowStart)
    if (!Number.isFinite(w)) return false
    await this.kesimTara(now, w)
    return true
  }
}

/** Kaçan yayın için yedek taramanın geriye bakışı. */
export const KESIM_TARAMA_MS = 24 * 3_600_000

export { SK_YAYIN_KANALI }
