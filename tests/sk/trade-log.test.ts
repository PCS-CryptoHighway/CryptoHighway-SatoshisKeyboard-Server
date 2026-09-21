/**
 * trade-log — prototipin test vektörleri, 1:1 (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/tests/trade-log.test.ts`. Beklenen değerler
 * DEĞİŞTİRİLMEDİ; değişen yalnız ithal yolları ve koşucu (vitest → jest;
 * ikisinde de `describe/it/expect` globaldir).
 *
 * ⚠ Bu süit VERİTABANI İSTEMEZ. Kural dosyaları saftır; testleri de saf
 *   kalmalı — bir gün bu dosya `prisma` isterse, ölçtüğü şey kural değil
 *   servis olmuş demektir.
 *
 * ⚠ TAŞINMAYAN VAKA(LAR) — konusu taşınmadığı için ERTELENDİ:
 *   · extends the current minute and opens the next one
 *   Silinmedi, ertelendi: konusu taşındığı gün vektörü de gelir.
 *   "Test azaldı" ile "kapsam daraldı" aynı şey değildir; hangisi olduğu
 *   burada YAZILI.
 */

import type { Market } from '../../src/features/sk-cekirdek/sk.config'
import { closePosition, openPosition } from '../../src/features/sk-piyasa/perps.rules'
import { sessionSecret, signTrade, verifyTrade } from '../../src/features/sk-piyasa/trade-log.rules'

const SOL: Market = {
  id: 'SOL',
  symbol: 'SOLUSDT',
  name: 'Solana',
  openFeeBps: 6,
  closeFeeBps: 6,
  impactUsdPerBps: 1_000_000,
  borrowPctPerHour: 0.0018,
  slippageBps: 2,
}

describe('signed trade record', () => {
  it('verifies an untouched record and rejects a changed one', () => {
    const pos = openPosition({ id: 't1', market: SOL, side: 'short', margin: 250, leverage: 5, markPrice: 200, now: 1_000, keyboardId: 'kb' })
    const trade = closePosition(pos, 198, 61_000, 'manual')
    const secret = sessionSecret('world', 'DemoAddress111')
    const signed = signTrade(trade, secret)
    expect(verifyTrade(signed, secret)).toBe(true)
    expect(verifyTrade({ ...signed, pnlNet: signed.pnlNet + 1 }, secret)).toBe(false)
    expect(verifyTrade(signed, sessionSecret('world', 'OtherAddress'))).toBe(false)
  })
})

describe('live candles', () => {
})
