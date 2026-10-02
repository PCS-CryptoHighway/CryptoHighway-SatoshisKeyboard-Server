/**
 * LaneSource — bir kulvarın skorunu NEREDEN okuduğumuz (M3 · S3-A, 2026-09-28; not §5.1).
 *
 * Kesim kulvarları farklı taşlarda kurulur: play + arcade BU dilimde, craft
 * M2 (`SkForgeLog` / Ranked işlemler — S2-b `sk`ye birleşince S3-A takar,
 * M2 §8.3a #2), manip S4-C, lfa/mergeFall/arena M4. Arayüz tek: kaynağı
 * TAKILI kulvar board'da listelenir ve öder; takılı olmayan LİSTELENMEZ ve
 * ödemez (KARAR 16 · AI L238 "hazır olmayan listelenmez"; M3 §9 D7).
 *
 * Kaydolma: `kaynakTak(kaynak)`. Üretimde bu dosya yalnız play ve arcade'i
 * takar; M2/M4 dilimleri kendi kaynağını kendi dosyasından takar (bu dosyaya
 * satır eklemez — `SkLaneEntry.source` hangi kaynağın yazdığını söyler).
 *
 *  · play   = `ActiveMission` `rulesVersion SK_1` · `skMode FUN` · CLOSED,
 *             `closedAt` pencerede; skor = Σ net / Σ teminat × 100 — Fun
 *             tahtasıyla (`terminal.service` › `tahta`) AYNI ölçü, tek kural.
 *  · arcade = `SkArcadeEntry` uzlaşmış (`settledAt` pencerede, `profit` dolu);
 *             skor = Σ profit ($) — S4-A `/sk/arcade/board` ile aynı ölçü.
 *
 * Kimlik yok: satır `userId` taşır, handle'ı servis `User.username`dan okur.
 */
import prisma from '../../core/config/db'
import { disla } from '../sk-sunum/sunum.kumHavuzu'
import type { KulvarId, SkorSatiri } from './kesim.rules'
import { netPnlYuzdesi } from './kesim.rules'

export interface LaneSource {
  lane: KulvarId
  /** Kaynak izi: hangi tablo/kural (SkLaneEntry.source). */
  source: string
  /** Pencere `[windowStart, cutoffAt]` içindeki skorlar — yalnız gerçek satırlar. */
  skorlar(windowStart: number, cutoffAt: number): Promise<SkorSatiri[]>
  /** Kaynağın en eski kaydı (ms) — ilk kesim penceresi bundan başlar; kayıt yoksa null. */
  enEskiKayit(): Promise<number | null>
}

const kayitli = new Map<KulvarId, LaneSource>()

export function kaynakTak(k: LaneSource): void {
  kayitli.set(k.lane, { ...k, skorlar: async (w, c) => disla(await k.skorlar(w, c)) }) // M5 · S6-c: kum havuzu board/kesim/ödülde yok
}
export function kaynakSok(lane: KulvarId): void {
  kayitli.delete(lane)
}
export function kurulu(lane: KulvarId): LaneSource | undefined {
  return kayitli.get(lane)
}
export function kuruluKaynaklar(): LaneSource[] {
  return [...kayitli.values()]
}

/**
 * DERSLER KARAR 55 (b) — KEYS bugün kazanılabilir mi. GEÇİCİ: sahibi
 * `sk-craft-kulvar` (aynı imza, `acikKaynaklar()` üstünden); o dal inince bu
 * satır onun gövdesiyle değişir. Bugün yanlış: hiçbir KEYS kulvarı açık değil.
 */
export async function keysKazanilir(): Promise<boolean> { return false } // craft dalı inince silinir

const sayi = (d: { toNumber(): number } | null | undefined) => (d == null ? null : d.toNumber())

/** Play · cryptomarket — Fun (`skMode FUN`) kapanmış SK_1 pozisyonları. */
export const PLAY_KAYNAGI: LaneSource = {
  lane: 'play',
  source: 'ActiveMission:SK_1:FUN:CLOSED',
  async skorlar(windowStart, cutoffAt) {
    const satirlar = await prisma.activeMission.findMany({
      where: {
        rulesVersion: 'SK_1',
        skMode: 'FUN',
        status: 'CLOSED',
        closedAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) },
      },
      select: { userId: true, baseEnergy: true, payoutP1x: true },
    })
    const m = new Map<string, { pnl: number; margin: number }>()
    for (const s of satirlar) {
      const margin = (sayi(s.baseEnergy) ?? 0) / 100
      const pnl = (sayi(s.payoutP1x) ?? 0) / 100 - margin
      const o = m.get(s.userId) ?? { pnl: 0, margin: 0 }
      o.pnl += pnl
      o.margin += margin
      m.set(s.userId, o)
    }
    return [...m.entries()].map(([userId, o]) => ({ userId, score: netPnlYuzdesi(o.pnl, o.margin) }))
  },
  async enEskiKayit() {
    const r = await prisma.activeMission.findFirst({
      where: { rulesVersion: 'SK_1', skMode: 'FUN', status: 'CLOSED', closedAt: { not: null } },
      orderBy: { closedAt: 'asc' },
      select: { closedAt: true },
    })
    return r?.closedAt?.getTime() ?? null
  },
}

/** Play · Arcade — uzlaşmış girişlerin net kârı. */
export const ARCADE_KAYNAGI: LaneSource = {
  lane: 'arcade',
  source: 'SkArcadeEntry.profit',
  async skorlar(windowStart, cutoffAt) {
    const satirlar = await prisma.skArcadeEntry.findMany({
      where: { settledAt: { gte: new Date(windowStart), lt: new Date(cutoffAt) }, profit: { not: null } },
      select: { userId: true, profit: true },
    })
    const m = new Map<string, number>()
    for (const s of satirlar) m.set(s.userId, (m.get(s.userId) ?? 0) + (s.profit ?? 0))
    return [...m.entries()].map(([userId, score]) => ({ userId, score }))
  },
  async enEskiKayit() {
    const r = await prisma.skArcadeEntry.findFirst({
      where: { settledAt: { not: null } },
      orderBy: { settledAt: 'asc' },
      select: { settledAt: true },
    })
    return r?.settledAt?.getTime() ?? null
  },
}

kaynakTak(PLAY_KAYNAGI)
kaynakTak(ARCADE_KAYNAGI)
