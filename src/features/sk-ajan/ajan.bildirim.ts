/**
 * SK·AI mesaj yazıcısı — olay başına TEK mesaj, TEK push (S6 · sk-ajan, 2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  · Mesaj `SkAgentMessage`a yazılır; `@@unique([userId, eventKey])` aynı olayın
 *    ikinci yazımını VERİTABANINDA keser (iki worker, yeniden başlatma, abonelik
 *    + tarama aynı anda gelse de). İkinci yazım `null` döner, push GİTMEZ.
 *  · Üç an (`UC_AN`: likidasyon yakın · kesim · ilk 100'den düşüş) zil
 *    listesine düşer (`notice = true`) — oyuncu push istemese de listede görür
 *    (prototip `NoticeBell` listesi anahtardan bağımsızdı).
 *  · Push YALNIZ "On · three moments only" açıkken (`SkAgentPreference`,
 *    kapalı doğar) ve yalnız üç an için; mevcut bildirim modülüyle
 *    (`sendNotificationEvent` → `notification-event-queue` → teslim). CH'nin
 *    kendi tercihi (`pushEnabled`, konu) teslim anında ayrıca sınanır.
 *  · İstemciye `sk:agent` dürtmesi (yalnız sahibine, `yon.to`); kare gizli veri
 *    taşımaz (id + tür), istemci `/sk/agent/feed`ten okur. En iyi çaba.
 */
import { NotificationTopic, Prisma } from '@prisma/client'

import prisma from '../../core/config/db'
import logger from '../../core/config/logger'
import { kesinJsonYaz } from '../../utils/kesinJson'
import { publisher } from '../../core/config/redis'
import { sendNotificationEvent } from '../notification/notification.queue'
import type { SablonVerisi } from '../notification/render-string'
import { SK_WS_KARE_TURU, SK_YAYIN_KANALI } from '../sk/sk.yayin'
import {
  UC_AN,
  fmtPrice,
  kesimOzeti,
  type DususVerisi,
  type KesimVerisi,
  type LikidasyonVerisi,
  type MesajTuru,
  type MesajVerisi,
} from './ajan.rules'

type UcAn = 'LIQUIDATION_CLOSE' | 'CUTOFF_REWARD' | 'CUTOFF_NONE' | 'RANK_DROPPED'

/** Üç anın push şablonları (`src/seed/notification-templates.data.ts`, aynı commit). */
export const PUSH_SABLONU: Record<UcAn, { templateKey: string; topic: NotificationTopic }> = {
  LIQUIDATION_CLOSE: { templateKey: 'sk_liquidation_close', topic: NotificationTopic.TRADE },
  CUTOFF_REWARD: { templateKey: 'sk_cutoff_reward', topic: NotificationTopic.SYSTEM },
  CUTOFF_NONE: { templateKey: 'sk_cutoff_none', topic: NotificationTopic.SYSTEM },
  RANK_DROPPED: { templateKey: 'sk_rank_dropped', topic: NotificationTopic.SIGNAL },
}

/**
 * Yeni alt tür `sk:agent` — `sk.yayin.ts` birliğine dokunmadan (ortak dosya) aynı
 * kanal ve kare biçimi; `wssOnline` `yon.to`yu okur, kareyi yalnız sahibine iletir.
 */
export const SK_AJAN_YAYIN_TURU = 'sk:agent' as const

/** Şablon değişkenleri — cihazın diline göre çözülür (`render-string`). */
export function sablonVerisi(kind: UcAn, data: MesajVerisi): SablonVerisi {
  switch (kind) {
    case 'LIQUIDATION_CLOSE': {
      const d = data as LikidasyonVerisi
      // KARAR 52 (i): fiyat cihazın dilinde — yerel haritası (`summary` gibi).
      return {
        market: d.market,
        side: d.side.toUpperCase(),
        price: { 'en-US': fmtPrice(d.price, 'en'), 'tr-TR': fmtPrice(d.price, 'tr') },
        liq: { 'en-US': fmtPrice(d.liq, 'en'), 'tr-TR': fmtPrice(d.liq, 'tr') },
      }
    }
    case 'CUTOFF_REWARD':
    case 'CUTOFF_NONE': {
      const o = kesimOzeti(data as KesimVerisi)
      return { summary: { 'en-US': o.en, 'tr-TR': o.tr } }
    }
    case 'RANK_DROPPED': {
      const d = data as DususVerisi
      return { label: d.label, before: String(d.before), after: String(d.after) }
    }
  }
}

export async function bildirimAcikMi(userId: string): Promise<boolean> {
  const p = await prisma.skAgentPreference.findUnique({ where: { userId }, select: { notifyOptIn: true } })
  return p?.notifyOptIn === true
}

async function durt(userId: string, id: string, kind: MesajTuru, notice: boolean, now: Date): Promise<void> {
  const kare = { type: SK_WS_KARE_TURU, payload: { tur: SK_AJAN_YAYIN_TURU, id, kind, notice, at: now.toISOString() }, yon: { to: [userId] } }
  try {
    if (!publisher.isOpen) return
    await publisher.publish(SK_YAYIN_KANALI, JSON.stringify(kare))
  } catch (error) {
    logger.warn('sk.ajan.durt_failed', { error: String((error as Error)?.message ?? error) })
  }
}

export type MesajGirdisi = { userId: string; kind: MesajTuru; eventKey: string; data: MesajVerisi; now?: Date }
export type MesajSonucu = { id: string; notice: boolean; pushed: boolean }

/**
 * Olayı yazar. Aynı `(userId, eventKey)` daha önce yazıldıysa `null` — ne mesaj
 * ne push ikinci kez. Bayrak denetimi ÇAĞIRANDA (worker kullanıcı başına sınar).
 */
export async function mesajYaz(g: MesajGirdisi): Promise<MesajSonucu | null> {
  const now = g.now ?? new Date()
  const notice = UC_AN.has(g.kind)
  let id: string
  try {
    // `data` (yuvarlanmamış `pct`, `liq`) HAM `::jsonb` — Prisma Json yazımı double'ı
    // 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › B). Yer tutucu + kesin yazım
    // aynı transaction'da: besleme `{}` gövdeli mesajı hiç görmez.
    id = await prisma.$transaction(async (tx) => {
      const row = await tx.skAgentMessage.create({
        data: { userId: g.userId, kind: g.kind, eventKey: g.eventKey, notice, data: {}, createdAt: now },
        select: { id: true },
      })
      await kesinJsonYaz(tx, 'SkAgentMessage', row.id, { data: g.data })
      return row.id
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null
    throw error
  }

  let pushed = false
  if (notice && (await bildirimAcikMi(g.userId))) {
    const s = PUSH_SABLONU[g.kind as UcAn]
    try {
      await sendNotificationEvent({ userId: g.userId, topic: s.topic, templateKey: s.templateKey, data: sablonVerisi(g.kind as UcAn, g.data) })
      await prisma.skAgentMessage.update({ where: { id }, data: { pushedAt: now } })
      pushed = true
    } catch (error) {
      // Mesaj zilde kalır; push kuyruğu düştüyse bir dahaki olayı bekler (tekrar denenmez: olay başına tek push).
      logger.error('sk.ajan.push_failed', { userId: g.userId, kind: g.kind, error: String((error as Error)?.message ?? error) })
    }
  }
  await durt(g.userId, id, g.kind, notice, now)
  return { id, notice, pushed }
}
