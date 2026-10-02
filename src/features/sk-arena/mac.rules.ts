/**
 * Maç kuralları — bankrol, nakit, eşleşme penceresi, süre sınırları
 * (M4 · S5-c, 2026-09-29; `M4-MIMARI-NOTU.md` §2.3 · §3.1 · §4.5 · §9 D6 D7)
 *
 *  · D7 — maç bankrolu CÜZDANDAN AYRILIR: maç başında `MAC_BANKROLU_P1X`
 *    (1.000 $ = 100.000 P1X, prototip `ARENA.balance`) MAIN'den düşer
 *    (`SK_ARENA_STAKE`), bitişte KALAN NAKİT MAIN'e döner
 *    (`SK_ARENA_PAYOUT`). Maç içi pozisyonlar cüzdana DOKUNMAZ; nakit
 *    yalnız maç satırlarından (`ActiveMission.matchId`) türer — bir veri
 *    bir yer: ek "bankrol bakiyesi" sütunu YOK.
 *  · Nakit = bankrol − Σ teminat (bütün satırlar) + Σ ödeme (kapanmışlar).
 *    Equity = nakit + Σ açık pozisyonların mark equity'si.
 *  · Yüzde PnL = (equity / bankrol − 1) × 100 (prototip `finishDuel`).
 *  · Eşleşme penceresi: `50 × (1 + ⌊bekleme / 10 s⌋)` ELO (not §2.3, arşiv E;
 *    clash'in `eslesmeAraligi` kalıbı — genişlemeyen pencere merdivenin
 *    ucundakini sonsuza dek bekletirdi).
 *  · D6 — kuyruk 10 dk sonra kendiliğinden düşer (para henüz alınmadı, iade
 *    gerekmez). Royale başlangıcında < 2 gerçek koltuk → CANCELLED + iade.
 *  · D5 — kopuş ≥ 60 s → maç VOID/CANCELLED + iade (iki tarafa aynı).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat dışarıdan.
 */
import type { MarketId } from '../sk-cekirdek/sk.config'
import { seedHash, unitHash } from '../sk-cekirdek/hash.rules'
import { markPosition, type Position } from '../sk-piyasa/perps.rules'
import { FUN_KALDIRACI, funBataryasi } from '../sk-terminal/terminal.rules'
import { ARENA } from './arena.rules'

/** 1.000 $ → 100.000 P1X (h.34: 100 P1X = 1 $). */
export const MAC_BANKROLU_P1X = ARENA.balance * 100

/** Maç bataryası: terminalin K1 kuralı (kaldıraç × 1 gold, en az 1); maç başına BİR. */
export const MAC_BATARYASI_GOLD = funBataryasi(FUN_KALDIRACI).gold

export const DUELLO_SURELERI_S: readonly number[] = ARENA.duelDurationsMs.map((ms) => ms / 1000)

/** Eşleşme penceresi tabanı (ELO) ve genişleme adımı (s). */
export const ESLESME_TABAN_ELO = 50
export const ESLESME_GENISLEME_SN = 10

/** Kuyruk kendiliğinden düşer (D6). */
export const KUYRUK_SURESI_MS = 10 * 60_000

/** Kopuş eşiği (D5): bu kadar süre canlı tik yoksa maç VOID + iade. */
export const KOPUS_VOID_MS = 60_000

export const ROYALE_KOLTUK_SAYISI = ARENA.royalePlayers

export function eslesmeAraligi(bekleyenSaniye: number): number {
  const adim = Math.floor(Math.max(0, bekleyenSaniye) / ESLESME_GENISLEME_SN)
  return ESLESME_TABAN_ELO * (1 + adim)
}

export function duelloSuresiGecerliMi(durationS: number): boolean {
  return DUELLO_SURELERI_S.includes(durationS)
}

type Ondalik = { toString(): string } | number | string

/** Maç satırının nakit için gereken alanları (`ActiveMission`, yapısal). */
export type MacSatiri = { status: string; baseEnergy: Ondalik; payoutP1x: Ondalik | null }

const n = (x: Ondalik | null | undefined): number => {
  if (x == null) return 0
  const v = typeof x === 'number' ? x : Number(x.toString())
  return Number.isFinite(v) ? v : 0
}

/** Nakit (P1X): bankrol − Σ teminat + Σ kapanış ödemesi. Açık pozisyonun teminatı nakitte DEĞİLDİR. */
export function nakitP1x(bankrolP1x: number, satirlar: readonly MacSatiri[]): number {
  let nakit = bankrolP1x
  for (const s of satirlar) {
    nakit -= n(s.baseEnergy)
    if (s.status === 'CLOSED') nakit += n(s.payoutP1x)
  }
  return nakit
}

/** Equity (P1X): nakit + açık pozisyonların mark equity'si (fiyat yoksa açıklar teminat değerinde sayılmaz → null). */
export function equityP1x(
  nakit: number,
  aciklar: readonly Position[],
  price: number | null,
  now: number,
): number | null {
  if (aciklar.length === 0) return nakit
  if (price == null) return null
  let e = nakit
  for (const p of aciklar) e += markPosition(p, price, now).equity * 100
  return e
}

export function pnlYuzdesi(equityP1x: number, bankrolP1x: number): number {
  return (equityP1x / bankrolP1x - 1) * 100
}

/** Prototip `duelloTrade`: elde kalan nakit 1 $'ın altındaysa pozisyon açılamaz. */
export const EN_AZ_TEMINAT_P1X = 100

// ── S5-f birleşimi: iki iskelet vektörün saf kuralları (davranış S5-c ile aynı) ──

/** D6: royale başlangıcı için gereken en az GERÇEK koltuk; bot doldurmaz. */
export const ROYALE_EN_AZ_KOLTUK = 2

/** Royale başlangıç hükmü (`vektorler/arena.json` royale-iptal-01): < 2 gerçek koltuk → CANCELLED. */
export function royaleBaslangici(gercekKoltuk: number): 'LIVE' | 'CANCELLED' {
  return gercekKoltuk < ROYALE_EN_AZ_KOLTUK ? 'CANCELLED' : 'LIVE'
}

/** İptal/VOID iadesi, koltuk başına: bankrol + batarya aynen (iki tarafa aynı). */
export function macIadesi(): { p1x: number; gold: number } {
  return { p1x: MAC_BANKROLU_P1X, gold: MAC_BATARYASI_GOLD }
}

export type MacFiyatHukmu = { durum: 'CANLI'; price: number } | { durum: 'MARKET_OFFLINE'; http: 409 }

/**
 * Canlı fiyat hükmü (D5 · §4.5; `vektorler/arena.json` offline-409-01): son tik
 * `[now − tazeMs, now]` içinde değilse `MARKET_OFFLINE` (409) — sessiz sabit
 * fiyat, eski tik ya da gelecekten tik YOK. `tazeMs` = terminalin `TAZE_MS`i
 * (tek sayı; çağıran verir, saf dosya Redis okuyucusunu ithal etmez).
 */
export function macFiyatHukmu(tik: { price: number; at: number } | null, now: number, tazeMs: number): MacFiyatHukmu {
  if (!tik || !(tik.price > 0) || tik.at > now || now - tik.at > tazeMs) return { durum: 'MARKET_OFFLINE', http: 409 }
  return { durum: 'CANLI', price: tik.price }
}

// ── S5-c' bağları (2026-10-02): klavye bataryası · düello piyasası · kürsü kozmetiği ──

/** Maç bataryası kaldıraçtan (K1, prototip `batteryCost('play', leverage).gold`): kaldıraç × 1 gold, en az 1. */
export function macBataryasi(leverage: number): number {
  return funBataryasi(leverage).gold
}

/** Düelloda seçilebilen piyasalar (prototip `ArenaDuel.tsx:205-210` seçici; royale rotasyonuyla aynı küme). */
export const DUELLO_PIYASALARI: readonly MarketId[] = ARENA.royaleMarkets

export function duelloPiyasasiGecerliMi(m: string): m is MarketId {
  return (DUELLO_PIYASALARI as readonly string[]).includes(m)
}

/**
 * Kuyruk satırının ETKİN piyasası: oyuncu seçtiyse o, seçmediyse o anki
 * sunucu rotasyonu (`rotasyon`, `royaleMarket(now)`). Eşleşme anahtarı
 * süre + etkin piyasa — seçmeyen oyuncu rotasyondaki piyasayı seçen
 * oyuncuyla eşleşir (ikisi de aynı piyasada oynar).
 */
export function etkinPiyasa(secim: string | null | undefined, rotasyon: MarketId): MarketId {
  return secim != null && duelloPiyasasiGecerliMi(secim) ? secim : rotasyon
}

/**
 * Royale kürsü kozmetiğinin seçim zarı (baz puan, 0…9.999): prototip
 * `store.ts:2053` `unitHash(seedHash(`${worldSeed}:${r.id}:podium`), place)`.
 * Sunucuda dünya tohumu yok; tohum royale kimliğinin kendisidir (sunucu
 * üretir, istemci seçemez). Aynı royale + aynı yer → aynı kozmetik (geriye
 * dönük basım aynı sonucu verir).
 */
export function royaleKursuBps(royaleId: string, place: number): number {
  return Math.floor(unitHash(seedHash(`${royaleId}:podium`), place) * 10_000)
}
