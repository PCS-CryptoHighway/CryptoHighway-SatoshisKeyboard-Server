/**
 * TRAIN · KALIP `sikisma` — P15 · T099 «Forced exits feed the move / Sıkışan tarafın zorunlu çıkışı» (S-P15-2, 2026-11-06)
 * `P15-PLAN-2026-11-06.md` §3 «Kural» · «Tur içi» · kabul S-P15-2; P03 `cagri`'nin perp kardeşi (§0 Kalıp kararı).
 *
 * Kural pilottan (`icerik/pilotlar/P15-T099-zorunlu-cikis.html`, salt okur); çağrı doğumu P03 birebir:
 *   aralık / kırılım       → `cagri.ts` saf parçaları AYNEN içe aktarılır (`cagriAraligi` · `aralikTazeMi` ·
 *                            `kirilimAdimi` · `cagriAcilabilirMi` · `pilotDolumu`; P03 gövdeleri diff 0)
 *   seçim :362-364         → `kararVer` GİT (kırılım yönü) · TERS (ters yön) · GEÇ; bekle / hacim şartı YOK
 *   akış  :480-493         → `akisSinifi` (pilot `flowClass` sırası) · pencere [kırılım mumu açılışı, seçim anı];
 *                            seçimsizde süre sonu. Rozet İÇ KARARLA bir kez yazılır (`akis !== null` → değişmez)
 *   taker :570             → yalnız gösterim (açık perp kline `[9] ÷ [5]`); puana girmez (d1 K3)
 *   puan  (P03 kuralı)     → kırılım mumundan sonraki M. kapanış seviyenin ötesinde → TUTTU, değilse GERİ DÖNDÜ;
 *                            pencere ZAMANLA (j. mum = kırılım mumu + j·IV); delik → VOID `nodata`
 *   fill                   → `pilotDolumu` (pozisyon yönüyle: TERS'te −yön); iki bacak ücret
 *   VOID                   → `offline` (karar penceresinde perp tazeliği koptu; `kopusVoidEdilirMi` P03 yüklemi)
 *                            · `nodata` (motor tavanı ya da delik). Pilotun `closed`ı yok (V5), karşı olgu yok.
 *
 * Piyasa `usdm-perp-islem` (S-P15-M): canlı = perp son işlem, mumlar perp son-işlem 15m; mark okunmaz.
 *
 * ⚠ SAF: DB / Redis / ağ / saat yok (saat `simdiMs` / `canli.zamanMs` ile gelir). Okumalar kayıt ekinde.
 */
import { z } from 'zod'

import type { Mum } from '../../market/klines.service'
import {
  TERMINAL_TUR_DURUMLARI,
  TrainHatasi,
  dolumUcretiP1x,
  type BellekTurMotoru,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAdimi,
  type KalipDolumu,
  type TrainKalibi,
  type TrainTurDurumu,
  type TurGorunumu,
} from '../kalip.arayuz'
import {
  SikismaIcKarariSemasi,
  SikismaKarariSemasi,
  type AkisRozeti,
  type SikismaGorunurDurum,
  type SikismaKarnesi,
} from '../train.schema'
import { gecerliTurYeri, turTamamMi, yerleriCoz, type TurYeri } from '../tur.atama'
import type { AkisOkumasi } from '../zorunlu-akis.okuyucu'
import {
  CAGRI_KURAL_IZI,
  basaBasYuzdesi,
  cagriAcilabilirMi,
  cagriAraligi,
  aralikTazeMi,
  cagriSabitleri,
  isaretliP1x,
  kopusVoidEdilirMi as cagriKopusVoidEdilirMi,
  pilotDolumu,
  type CagriSabitleri,
  type CagriTurOzeti,
  type CagriYonu,
} from './cagri'

// ─── Akış sınıfı (pilot `flowClass` :493 — sıra ölçüldü) ────────────────────

export type AkisSinifi = AkisRozeti['sinif']

/** Okuma yok (null · hata) → part · kısmi → part · sıkışan $ > 0 ∧ > karşı $ → on · değilse off. */
export function akisSinifi(okuma: Pick<AkisOkumasi, 'sikisan$' | 'karsi$' | 'kismi'> | null): AkisSinifi {
  if (!okuma) return 'part'
  if (okuma.kismi) return 'part'
  return okuma.sikisan$ > 0 && okuma.sikisan$ > okuma.karsi$ ? 'on' : 'off'
}

/** Okuyucu çıktısı → rozet (sözleşme `AkisRozetiSemasi`). Okuma yoksa sayılar null, `kismi` true (dürüst «ölçülemedi»). */
export function akisRozeti(okuma: AkisOkumasi | null): AkisRozeti {
  if (!okuma) return { sinif: 'part', sikisan$: null, karsi$: null, nSikisan: null, nKarsi: null, kismi: true }
  return { sinif: akisSinifi(okuma), sikisan$: okuma.sikisan$, karsi$: okuma.karsi$, nSikisan: okuma.nSikisan, nKarsi: okuma.nKarsi, kismi: okuma.kismi }
}

// ─── Kalıp tipleri ──────────────────────────────────────────────────────────

const yonSemasi = z.union([z.literal(1), z.literal(-1)])
const pozitif = z.number().finite().positive()

/** Tur açılışı (YALNIZ sunucunun kırılım işi üretir — `sikismaAc`). P03 açılışı − `ortHacim` (P15'te hacim şartı yok). */
export const SikismaAcilisSemasi = z
  .object({
    sembol: z.string().regex(/^[A-Z0-9]{2,20}$/),
    yon: yonSemasi,
    kirilimMumMs: z.number().int().nonnegative(),
    aralikSonMumMs: z.number().int().nonnegative(),
    ust: pozitif,
    alt: pozitif,
    seviye: pozitif,
  })
  .strict()
export type SikismaAcilisi = z.infer<typeof SikismaAcilisSemasi>

export type SikismaSecimi = 'GIT' | 'TERS' | 'GEC'
export type SikismaSonSecimi = SikismaSecimi | 'YOK'

export interface SikismaDurumu {
  /** Kırılım mumu, yön, sembol: `kararSonrasi` (açılışı görmez) akış penceresini buradan kurar. */
  sembol: string
  yon: CagriYonu
  kirilimMumMs: number
  acildiMs: number
  /** Son karar anı (hariç): min(açılış + CALL_S, kırılım mumu kapanışı). */
  sonKararMs: number
  kirilimFiyati: number
  secim: SikismaSonSecimi | null
  /** Akış penceresinin sonu: seçim anı (kilit içinde yazılır, değişmez); seçimsizde süre sonu. */
  secimMs: number | null
  giris: number | null
  adet: number | null
  /** Kırılım mumundan sonra işlenen kapanmış mum sayısı. */
  sonraki: number
  /** Donmuş akış rozeti (iç karar, bir kez); okunana dek null. */
  akis: AkisRozeti | null
  takerPayi: number | null
  turYeri?: TurYeri | null
}

/** Pilot `counted`: seçim var ve SEÇİLMEDİ değil (GEÇ de sayılır). */
export function sikismaSayildiMi(dv: Pick<SikismaDurumu, 'secim'>): boolean {
  return dv.secim !== null && dv.secim !== 'YOK'
}

/** Pozisyon yönü: GİT kırılımla, TERS kırılıma karşı. */
export const pozisyonYonu = (yon: CagriYonu, secim: SikismaSecimi): CagriYonu => (secim === 'TERS' ? (-yon as CagriYonu) : yon)

const yonDolumu = (pozYon: CagriYonu, giris: boolean): 'BUY' | 'SELL' => ((pozYon > 0) === giris ? 'BUY' : 'SELL')

function dolum(c: CagriSabitleri, zamanMs: number, fiyat: number, adet: number, yon: 'BUY' | 'SELL', kaynak: string): KalipDolumu {
  return { zamanMs, fiyat, adet, yon, ucretP1x: dolumUcretiP1x(fiyat, adet, c.fee), kaynak }
}

function acilisiDogrula(sabitler: DersSabitleri, ham: unknown): SikismaAcilisi {
  const c = cagriSabitleri(sabitler)
  const p = SikismaAcilisSemasi.safeParse(ham)
  if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { sorunlar: p.error.issues.length })
  const k = p.data
  const hata = (neden: string) => new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { neden })
  if (!c.semboller.includes(k.sembol)) throw hata('sembol')
  if (!(k.ust >= k.alt)) throw hata('aralik')
  if (k.seviye !== (k.yon > 0 ? k.ust : k.alt)) throw hata('seviye')
  if (k.kirilimMumMs % c.ivMs !== 0 || k.aralikSonMumMs + c.ivMs !== k.kirilimMumMs) throw hata('mum')
  return k
}

/** Bu karar gövdesi sunucunun iç kararı mı (akış + taker)? Oyuncu gövdesi `istemciKarari`nda katı süzülür. */
export const sikismaIcKarariMi = (k: unknown): boolean => SikismaIcKarariSemasi.safeParse(k).success

// ─── Kalıp ──────────────────────────────────────────────────────────────────

export const sikismaKalibi: TrainKalibi<SikismaAcilisi, SikismaDurumu> = {
  id: 'sikisma',
  canliFiyatGerekir: true,

  dogrula: acilisiDogrula,

  ac(sabitler, karar, canli) {
    const c = cagriSabitleri(sabitler)
    if (!canli) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale')
    if (canli.sembol !== karar.sembol) throw new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { neden: 'canli-sembol' })
    if (Math.floor(canli.zamanMs / c.ivMs) * c.ivMs !== karar.kirilimMumMs) {
      throw new TrainHatasi('INVALID_DECISION', 'Invalid call opening', { neden: 'canli-mum' })
    }
    const out = canli.fiyat > karar.ust ? 1 : canli.fiyat < karar.alt ? -1 : 0
    if (out !== karar.yon) throw new TrainHatasi('INVALID_DECISION', 'Price has not broken the range', { neden: 'kirilim-yok' })
    const durumVerisi: SikismaDurumu = {
      sembol: karar.sembol,
      yon: karar.yon,
      kirilimMumMs: karar.kirilimMumMs,
      acildiMs: canli.zamanMs,
      sonKararMs: Math.min(canli.zamanMs + c.kararMs, karar.kirilimMumMs + c.ivMs),
      kirilimFiyati: canli.fiyat,
      secim: null,
      secimMs: null,
      giris: null,
      adet: null,
      sonraki: 0,
      akis: null,
      takerPayi: null,
    }
    return { durum: 'BEKLIYOR', sembol: karar.sembol, aralik: c.aralik, dolumlar: [], durumVerisi }
  },

  kararVer(sabitler, tur, ham, canli, simdiMs) {
    const c = cagriSabitleri(sabitler)
    const dv = tur.durumVerisi
    // İç karar (yalnız sunucu): donmuş akış rozeti + taker payı. Bir kez yazılır; ikincisi durumu DEĞİŞTİRMEZ.
    const ic = SikismaIcKarariSemasi.safeParse(ham)
    if (ic.success) {
      if (dv.akis !== null) return { durum: tur.durum, dolumlar: [], durumVerisi: dv }
      if (dv.secim === null && simdiMs < dv.sonKararMs) {
        throw new TrainHatasi('INVALID_DECISION', 'Flow is frozen at the choice', { sonKararMs: dv.sonKararMs })
      }
      return { durum: tur.durum, dolumlar: [], durumVerisi: { ...dv, akis: ic.data.akis, takerPayi: ic.data.takerPayi } }
    }
    const p = SikismaKarariSemasi.safeParse(ham)
    if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
    if (tur.durum !== 'BEKLIYOR' || dv.secim !== null) throw new TrainHatasi('WINDOW_CLOSED', 'Call is already decided', { secim: dv.secim })
    if (simdiMs >= dv.sonKararMs) throw new TrainHatasi('WINDOW_CLOSED', 'Decision window closed', { sonKararMs: dv.sonKararMs })
    const secim = p.data.secim
    const dolumlar: KalipDolumu[] = []
    let giris: number | null = null
    let adet: number | null = null
    if (secim !== 'GEC') {
      if (!canli || canli.sembol !== tur.sembol) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale')
      giris = canli.fiyat
      adet = c.size / giris
      dolumlar.push(dolum(c, simdiMs, giris, adet, yonDolumu(pozisyonYonu(tur.karar.yon, secim), true), canli.kaynak ?? 'perp-son-islem'))
    }
    return { durum: 'ACIK', dolumlar, durumVerisi: { ...dv, secim, secimMs: simdiMs, giris, adet } }
  },

  turYeri: { boyu: (s) => cagriSabitleri(s).tur, sayildiMi: sikismaSayildiMi },

  // Blok 517 A3: sefer = ROUND yer verilmiş ve hepsi terminal (VOID yer dâhil; P03 kuralı).
  seferTamamMi(turlar, sabitler) {
    const boyu = cagriSabitleri(sabitler).tur
    const yerler = yerleriCoz(turlar, (t) => gecerliTurYeri(t.durumVerisi.turYeri), (t) => sikismaSayildiMi(t.durumVerisi), boyu)
    return turTamamMi(turlar.map((t, i) => ({ turYeri: yerler[i]!, terminal: TERMINAL_TUR_DURUMLARI.has(t.durum) })), 1, boyu)
  },

  ilerlet(sabitler, tur, kapanmisMumlar): KalipAdimi<SikismaDurumu> {
    const c = cagriSabitleri(sabitler)
    const k = tur.karar
    const dv: SikismaDurumu = { ...tur.durumVerisi }
    const mumlar = kapanmisMumlar.filter((m) => m.openTime >= k.kirilimMumMs)
    for (const m of mumlar) {
      if (m.closeTime - m.openTime + 1 !== c.ivMs) throw new RangeError(`sikisma: ${c.aralik} olmayan mum (${m.openTime})`)
    }
    if (mumlar.length === 0) return { durum: tur.durum, dolumlar: [], durumVerisi: dv }
    // Kırılım mumu kapandıysa son karar anı geçmiştir (son karar ≤ kapanış): seçim yoksa SEÇİLMEDİ.
    if (dv.secim === null) {
      dv.secim = 'YOK'
      dv.secimMs = dv.sonKararMs
    }
    for (const m of mumlar) {
      if (m.openTime === k.kirilimMumMs) continue // kırılım mumu: puan penceresi ondan SONRA başlar
      const beklenen = k.kirilimMumMs + (dv.sonraki + 1) * c.ivMs
      if (m.openTime !== beklenen) {
        return { durum: 'VOID', dolumlar: [], durumVerisi: dv, sonuc: { void: 'nodata', beklenenMumMs: beklenen, gelenMumMs: m.openTime } }
      }
      dv.sonraki += 1
      if (dv.sonraki < c.m) continue
      return bitir(c, tur, dv, m)
    }
    return { durum: tur.durum, dolumlar: [], durumVerisi: dv }
  },
}

function bitir(c: CagriSabitleri, tur: TurGorunumu<SikismaAcilisi, SikismaDurumu>, dv: SikismaDurumu, x: Mum): KalipAdimi<SikismaDurumu> {
  const k = tur.karar
  const cikis = x.close
  const tuttu = k.yon > 0 ? cikis > k.seviye : cikis < k.seviye
  const giris = dv.giris
  const secim = dv.secim!
  const pozYon = secim === 'GIT' || secim === 'TERS' ? pozisyonYonu(k.yon, secim) : k.yon
  const dolumlar: KalipDolumu[] = []
  const girisDolumu = giris === null ? null : tur.dolumlar.find((d) => d.yon === yonDolumu(pozYon, true)) ?? null
  if (giris !== null && !girisDolumu) throw new RangeError('sikisma: giriş dolumu kayıp')
  const cikisDolumu = giris === null ? null : dolum(c, x.closeTime, cikis, dv.adet!, yonDolumu(pozYon, false), `mum-${c.aralik}-perp:${x.openTime}`)
  if (cikisDolumu) dolumlar.push(cikisDolumu)
  const f = pilotDolumu(c, giris, cikis, pozYon)
  const brutP1x = f ? isaretliP1x(f.gross!) : null
  const netP1x = f ? brutP1x! - girisDolumu!.ucretP1x - cikisDolumu!.ucretP1x : null
  const sayilir = secim !== 'YOK'
  const sonuc = {
    sonucTuru: tuttu ? 'tuttu' : 'geriDondu',
    sayilir,
    secim,
    yon: k.yon,
    seviye: k.seviye,
    ust: k.ust,
    alt: k.alt,
    kirilimFiyati: dv.kirilimFiyati,
    acildiMs: dv.acildiMs,
    sonKararMs: dv.sonKararMs,
    secimMs: dv.secimMs,
    giris,
    cikis,
    cikisMumMs: x.openTime,
    tuttu,
    islem: giris !== null,
    brutP1x,
    ucretGirisP1x: girisDolumu?.ucretP1x ?? 0,
    ucretCikisP1x: cikisDolumu?.ucretP1x ?? 0,
    netP1x,
    basaBasYuzdesi: basaBasYuzdesi(c, pozYon),
    akis: dv.akis,
    takerPayi: dv.takerPayi,
    kaynakIzi: CAGRI_KURAL_IZI,
  }
  if (!sayilir) return { durum: 'KACIRILDI_GECERLI', dolumlar, durumVerisi: dv, sonuc }
  return { durum: 'KAPANDI', dolumlar, durumVerisi: dv, sonuc, netP1x: netP1x ?? 0 }
}

// ─── Görünür durum (senkron; rozet donmuş) ──────────────────────────────────

export function sikismaGorunurDurum(s: DersSabitleri, d: SikismaDurumu): SikismaGorunurDurum {
  return {
    secim: d.secim,
    sonKararMs: d.sonKararMs,
    puanlanan: d.sonraki,
    puanMumu: cagriSabitleri(s).m,
    akis: d.akis,
    takerPayi: d.takerPayi,
    turYeri: gecerliTurYeri(d.turYeri) ?? null,
  }
}

// ─── Karne (pilot kare 4 iki tablo + kare 5) ────────────────────────────────

export interface SikismaKarneTuru { durum: TrainTurDurumu; ucretP1x?: number; sonuc: Record<string, unknown> | null }

const AKIS_ANAHTARLARI = ['on', 'off', 'part'] as const
const SECIM_ANAHTARLARI = ['GIT', 'TERS', 'GEC', 'YOK'] as const

/**
 * Puanlaması biten her çağrı (`sonuc.tuttu` boolean — KAPANDI ve SEÇİLMEDİ) akış sınıfına (rozet yoksa `part`) ve
 * seçimine göre toplanır; VOID ayrı. Hesap sunucuda (§3.11). `cumle` ve `puan` çağıranda.
 */
export function sikismaKarnesi(turlar: readonly SikismaKarneTuru[]): Omit<SikismaKarnesi, 'cumle' | 'puan'> {
  const biten = turlar.filter((t) => t.durum !== 'VOID' && t.sonuc !== null && typeof t.sonuc.tuttu === 'boolean').map((t) => t.sonuc!)
  const topla = (a: readonly number[]) => a.reduce((x, y) => x + y, 0)
  const ucret = (r: Record<string, unknown>) => Number(r.ucretGirisP1x ?? 0) + Number(r.ucretCikisP1x ?? 0)
  const sinif = (r: Record<string, unknown>): AkisSinifi => ((r.akis as AkisRozeti | null | undefined)?.sinif ?? 'part')
  const say = (a: readonly Record<string, unknown>[]) => ({ n: a.length, tuttu: a.filter((r) => r.tuttu === true).length, geriDondu: a.filter((r) => r.tuttu === false).length })
  const islemNet = (a: readonly Record<string, unknown>[]) => {
    const i = a.filter((r) => r.islem === true)
    return i.length ? topla(i.map((r) => Number(r.netP1x))) : null
  }
  const islemler = biten.filter((r) => r.islem === true)
  const voidler = turlar.filter((t) => t.durum === 'VOID')
  return {
    akis: Object.fromEntries(AKIS_ANAHTARLARI.map((s) => [s, say(biten.filter((r) => sinif(r) === s))])) as SikismaKarnesi['akis'],
    secim: Object.fromEntries(SECIM_ANAHTARLARI.map((s) => {
      const a = biten.filter((r) => r.secim === s)
      return [s, { n: a.length, netP1x: islemNet(a) }]
    })) as SikismaKarnesi['secim'],
    kirilim: biten.length,
    sayilan: biten.filter((r) => r.sayilir === true).length, // X27: GİT + TERS + GEÇ (YOK sayılmaz) — istemci saymaz
    tuttu: biten.filter((r) => r.tuttu === true).length,
    geriDondu: biten.filter((r) => r.tuttu === false).length,
    brutP1x: topla(islemler.map((r) => Number(r.brutP1x))),
    ucretP1x: topla(biten.map(ucret)),
    netP1x: topla(islemler.map((r) => Number(r.netP1x))),
    void: { n: voidler.length, ucretP1x: topla(voidler.map((t) => t.ucretP1x ?? 0)) },
  }
}

// ─── Sunucu: çağrı açma (P03 `cagriAc` eşi; kalıp adı `sikisma`) ────────────

export interface SikismaTurOzeti { sembol: string; durum: TrainTurDurumu; durumVerisi: SikismaDurumu }

/** P03 kapısı AYNEN (`cagriAcilabilirMi`: tek aktif çağrı · sembol boşta · yer < ROUND). Okuduğu alanlar ortak. */
export function sikismaAcilabilirMi(sabitler: DersSabitleri, turlar: readonly SikismaTurOzeti[], sembol: string, simdiMs: number): boolean {
  return cagriAcilabilirMi(sabitler, turlar as unknown as readonly CagriTurOzeti[], sembol, simdiMs)
}

/** Karar penceresinde kopuş → VOID offline (P03 yüklemi; okuduğu alanlar ortak). */
export function sikismaKopusVoidEdilirMi(tur: { durum: TrainTurDurumu; durumVerisi: SikismaDurumu }, simdiMs: number): boolean {
  return cagriKopusVoidEdilirMi(tur as unknown as Parameters<typeof cagriKopusVoidEdilirMi>[0], simdiMs)
}

type TurAcGirdisi = Parameters<BellekTurMotoru['turAc']>[0]

/**
 * Sunucunun kırılım işleyicisi: aralığı GERÇEK kapanmış perp son-işlem mumlarından kendisi hesaplar, kapı açıksa
 * turu `oyuncuKarari=false` ile açar. Kapı kapalıysa null. Akış yokluğu kırılımı DURDURMAZ (kabul g).
 */
export function sikismaAc<T>(
  motor: { turAc(g: TurAcGirdisi): T },
  g: { seferId: string; sabitler: DersSabitleri; kapanmisMumlar: readonly Mum[]; yon: CagriYonu; canli: CanliFiyat; turlar: readonly SikismaTurOzeti[] },
): T | null {
  const c = cagriSabitleri(g.sabitler)
  const aralik = cagriAraligi(g.sabitler, g.kapanmisMumlar)
  if (!aralik || !aralikTazeMi(g.sabitler, aralik, g.canli.zamanMs)) return null
  if (!sikismaAcilabilirMi(g.sabitler, g.turlar, g.canli.sembol, g.canli.zamanMs)) return null
  const kirilimMumMs = aralik.sonMumMs + c.ivMs
  const karar: SikismaAcilisi = {
    sembol: g.canli.sembol,
    yon: g.yon,
    kirilimMumMs,
    aralikSonMumMs: aralik.sonMumMs,
    ust: aralik.ust,
    alt: aralik.alt,
    seviye: g.yon > 0 ? aralik.ust : aralik.alt,
  }
  return motor.turAc({
    seferId: g.seferId,
    kalip: 'sikisma',
    karar,
    canli: g.canli,
    idemKey: `sikisma:${g.seferId}:${g.canli.sembol}:${kirilimMumMs}`,
    oyuncuKarari: false,
  })
}

/** POST /sefer/:id/tur (kalip `sikisma`) — oyuncu çağrı AÇAMAZ: çağrıyı perp aralık kırılımı açar. */
export function sikismaTurAcIsle(_govde: unknown): never {
  throw new TrainHatasi('INVALID_DECISION', 'Calls open on a live range breakout, not on request', { kalip: 'sikisma' })
}

/** Oyuncu gövdesi katı: yalnız `{secim}` (rozet/taker yalnız sunucunun). */
export function sikismaIstemciKarari(k: unknown): { secim: SikismaSecimi } {
  const p = SikismaKarariSemasi.safeParse(k)
  if (!p.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision')
  return p.data
}
