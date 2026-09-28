/**
 * Events — parimutuel `crypto-line` piyasası, KURAL (M3-S4-B, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Karar: `M3-MIMARI-NOTU.md` §5.3 · §9 D3 (DERSLER KARAR 16). Prototipin
 * olay piyasası (`sk-ilerleme/events.rules.ts`) YES/NO hisselerini
 * `normCdf` ile FİYATLIYORDU (`lineYesCents`) ve spor/ekonomi olaylarını
 * tohumdan üretip sonucunu da tohumdan çekiyordu (`demoMarkets`,
 * `demoYesCents`). İkisi de kurgusal bir piyasa yapıcıdır (plan §0.3) ve
 * servise GİRMEZ (`tools/nobet/sk_saf_kural_guard.py` K4b). Yerine:
 *
 *  · PARIMUTUEL — havuz yalnız gerçek stake'lerin toplamı; çözümde kazanan
 *    taraf havuzu arcade'in `settle()` kuralıyla bölüşür (`sk-arena/
 *    arcade.rules.ts`, OKUNUR, yazılmaz). YES ↔ `up`, NO ↔ `down`, çizgi ↔
 *    kilit fiyatı, çözüm fiyatı ↔ kapanış fiyatı: "aynı şeye tek kural"
 *    (D3 · AI `…/Admin - Sessions/02-ALTYAZI-ASR-SES.vtt` [00:02:59–00:03:13]).
 *    Ekranda FİYAT değil ORAN (`oran` = kazanırsa 1 $ ne döner).
 *  · YALNIZ `crypto-line` — canlı Binance sembolü, çizgi kuralla türer
 *    (`cizgi` = prototipin `cryptoMarket` çizgisi AYNEN: listeleme anındaki
 *    canlı fiyatın bir `step` üstü), çözüm `resolvesAt` ANININ canlı tiki.
 *    Spor/ekonomi: gerçek çözüm kaynağı bağlanmadan LİSTELENMEZ.
 *  · PENCERE — arcade turunun biçimi (`makeRound`: giriş penceresi =
 *    izleme penceresi, giriş kilitte kapanır) 12 saatlik pencereyle: piyasa
 *    UTC gece yarısı listelenir, 12:00'de kilitlenir, ertesi 00:00'da çözülür
 *    → "24 saatlik çizgi" (§5.3). Kilitten sonra giriş yok: sonucu gören
 *    son dakika girişi havuzu soymasın.
 *  · D1 İADE — kazanan tarafta stake yoksa (ya da fiyat TAM çizgideyse)
 *    kimse kaybetmez, her stake geri döner; para sessizce yanmaz, kasaya
 *    gitmez (§9 D1; S4-A aynı kuralı arcade'e yazar — o gelince buradaki
 *    koruma zararsız bir tekrar olur).
 *  · TAM BÖLÜŞÜM — P1X tamsayıdır; kazananların taban payları toplandıktan
 *    sonra kalan P1X'ler en büyük kesirden başlayarak birer birer dağıtılır:
 *    Σ ödeme = havuz, tek P1X bile yanmaz (`bolustur`).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat dışarıdan
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

import { payoutMultiple, settle, withStake, type ArcadeSide, type Pools } from '../sk-arena/arcade.rules'
import { CRYPTO_LINES, cryptoMarket } from '../sk-ilerleme/events.rules'
import { utcMidnight } from '../sk-topluluk/competition.rules'

export const ETKINLIK_TURU = 'crypto-line' as const
export type EtkinlikTarafi = 'yes' | 'no'
export const ETKINLIK_TARAFLARI = ['yes', 'no'] as const satisfies readonly EtkinlikTarafi[]

const SAAT_MS = 3_600_000
/** Giriş penceresi = izleme penceresi (arcade biçimi); iki pencere = 24 saatlik çizgi. */
export const ETKINLIK_PENCERE_MS = 12 * SAAT_MS

/**
 * Stake seçenekleri, sanal $ — prototip olay ekranının tuşları AYNEN
 * (`sk-prototype/src/screens/Events.tsx:18` `AMOUNTS`).
 */
export const ETKINLIK_MIKTARLARI: readonly number[] = [10, 50, 100, 250]
export const ETKINLIK_VARSAYILAN_MIKTAR = 50

/**
 * Listelenen semboller: prototipin çizgi tablosu (`CRYPTO_LINES`: çift ve
 * adım) AYNEN. Tablo dışı sembol (JUP: adım yok, canlı akış yok) listelenmez.
 */
export type EtkinlikSembolu = { symbol: string; pair: (typeof CRYPTO_LINES)[number]['symbol']; name: string; step: number }
export const ETKINLIK_SEMBOLLERI: readonly EtkinlikSembolu[] = CRYPTO_LINES.map((c) => ({
  symbol: c.symbol.replace(/USDT$/, ''),
  pair: c.symbol,
  name: c.name,
  step: c.step,
}))

/**
 * Kaynak izi (`src/content/sk/kaynak-izi/kayit.json`): çizgi ve çözüm
 * fiyatı sunucunun Binance raw trade akışı (`FKWJ4FXX`,
 * `market/binance.service.ts` → `market:ticks:<SYMBOL>:1s`), bölüşüm
 * Jupiter Prediction Arcade parimutuel kuralı (`EK4RZ0KA`).
 */
export const ETKINLIK_KAYNAK_KODLARI: readonly string[] = ['FKWJ4FXX', 'EK4RZ0KA']

export type GunPiyasasi = { id: string; symbol: string; pair: string; openAt: number; lockAt: number; resolvesAt: number }

export function piyasaKimligi(symbol: string, resolvesAt: number): string {
  return `${ETKINLIK_TURU}-${symbol}-${resolvesAt}`
}

/** `now`un UTC gününün piyasası: gece yarısı açılır, +12 s kilit, +24 s çözüm. */
export function gununPiyasasi(s: EtkinlikSembolu, now: number): GunPiyasasi {
  const openAt = utcMidnight(now)
  const lockAt = openAt + ETKINLIK_PENCERE_MS
  const resolvesAt = lockAt + ETKINLIK_PENCERE_MS
  return { id: piyasaKimligi(s.symbol, resolvesAt), symbol: s.symbol, pair: s.pair, openAt, lockAt, resolvesAt }
}

/** Çizgi: prototipin `cryptoMarket` kuralı (canlı fiyatın bir adım üstü). */
export function cizgi(s: EtkinlikSembolu, price: number, now: number): number {
  return cryptoMarket(s.pair, price, now).line!.price
}

export type EtkinlikHavuzu = { yes: number; no: number }

const arcadeHavuzu = (p: EtkinlikHavuzu): Pools => ({ up: p.yes, down: p.no })
const arcadeTarafi = (s: EtkinlikTarafi): ArcadeSide => (s === 'yes' ? 'up' : 'down')

/** Havuz = gerçek stake'lerin toplamı; kimse yoksa 0/0. */
export function havuzlar(pozisyonlar: readonly { side: EtkinlikTarafi; stake: number }[]): EtkinlikHavuzu {
  return pozisyonlar.reduce<EtkinlikHavuzu>((h, p) => (p.side === 'yes' ? { yes: h.yes + p.stake, no: h.no } : { yes: h.yes, no: h.no + p.stake }), { yes: 0, no: 0 })
}

/** Oran: bu tarafa 1 $ kazanırsa ne döner (stake dâhil); taraf boşsa null. */
export function oran(h: EtkinlikHavuzu, side: EtkinlikTarafi): number | null {
  const m = payoutMultiple(arcadeHavuzu(h), arcadeTarafi(side))
  return m > 0 ? m : null
}

/** Girişten önce: kendi stake'i eklenmiş havuzdan oran. */
export function girisOrani(h: EtkinlikHavuzu, side: EtkinlikTarafi, stake: number): number {
  return payoutMultiple(withStake(arcadeHavuzu(h), arcadeTarafi(side), stake), arcadeTarafi(side))
}

/** Olayın sonucu: fiyat çizginin üstü `yes`, altı `no`, tam çizgi `flat`. */
export type EtkinlikSonucu = 'yes' | 'no' | 'flat'
export function olaySonucu(line: number, price: number): EtkinlikSonucu {
  return price > line ? 'yes' : price < line ? 'no' : 'flat'
}

export type PozisyonCozumu = { outcome: 'win' | 'loss' | 'refund'; payout: number; profit: number }

/**
 * Tek pozisyon: arcade `settle` birebir (YES ↔ up, çizgi ↔ kilit fiyatı);
 * önce D1 — kazanan tarafta stake yoksa iade.
 */
export function pozisyonCozumu(final: EtkinlikHavuzu, side: EtkinlikTarafi, stake: number, line: number, price: number): PozisyonCozumu {
  const sonuc = olaySonucu(line, price)
  if (sonuc !== 'flat' && final[sonuc] <= 0) return { outcome: 'refund', payout: stake, profit: 0 }
  const s = settle(arcadeHavuzu(final), arcadeTarafi(side), stake, line, price)
  return { outcome: s.outcome, payout: s.payout, profit: s.profit }
}

export type Bolusum = { id: string; outcome: 'win' | 'loss' | 'refund'; payout: number; profit: number }

/**
 * Bütün pozisyonlar (P1X tamsayı): kazananın payı `pozisyonCozumu`nun
 * tabanı; kalan P1X'ler en büyük kesirden başlayarak (eşitlikte kimlik
 * sırası) birer birer — Σ ödeme = havuz.
 */
export function bolustur(pozisyonlar: readonly { id: string; side: EtkinlikTarafi; stake: number }[], line: number, price: number): Bolusum[] {
  const final = havuzlar(pozisyonlar)
  const ham = pozisyonlar.map((p) => ({ p, c: pozisyonCozumu(final, p.side, p.stake, line, price) }))
  const sonuc = ham.map(({ p, c }) => ({ id: p.id, outcome: c.outcome, payout: Math.floor(c.payout + 1e-9), kesir: c.payout - Math.floor(c.payout + 1e-9) }))
  const kazananlar = sonuc.filter((r) => r.outcome === 'win')
  if (kazananlar.length > 0) {
    let kalan = final.yes + final.no - sonuc.reduce((n, r) => n + r.payout, 0)
    const sira = [...kazananlar].sort((a, b) => b.kesir - a.kesir || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    for (let i = 0; kalan > 0 && sira.length > 0; i = (i + 1) % sira.length, kalan--) sira[i]!.payout += 1
  }
  const stakeOf = new Map(pozisyonlar.map((p) => [p.id, p.stake]))
  return sonuc.map((r) => ({ id: r.id, outcome: r.outcome, payout: r.payout, profit: r.payout - stakeOf.get(r.id)! }))
}
