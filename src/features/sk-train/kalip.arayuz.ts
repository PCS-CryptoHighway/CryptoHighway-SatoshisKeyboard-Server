/**
 * TRAIN · KALIP ARAYÜZÜ + BELLEK İÇİ TUR MOTORU (TS-0, 2026-10-02)
 * TRAIN-MIMARI-NOTU §3.3 · §3.6 · §3.7 · §3.9 · §3.11.
 *
 * Bir ders = bir KALIP (saf kural) + ders sabitleri (pilot sayfasından aynen,
 * her biri kaynak izi kodlu). Kalıp DB/Redis/saat bilmez; tur makinesini
 * yürüten taraf (TS-1 `tur.service` — DB; burada `BellekTurMotoru` — test
 * ikizi) mumu, canlı fiyatı ve saati dışarıdan verir. Kalıplar (TS-2x) bu
 * ikize karşı vektörle sınanır; vektör = pilot sayfasının kendi hesabı.
 *
 * Tur makinesi: BEKLIYOR → ACIK → KAPANDI | VOID; sinyal turu BEKLIYOR →
 * KACIRILDI_GECERLI | KACIRILDI_HATA (KARAR 12/14). Her geçiş yalnız izinli
 * öncekiden (DB'de koşullu `UPDATE … WHERE durum = <önceki>`), terminal tur
 * no-op'tur (aynı tur iki kez kapanmaz); `idemKey` aynı turu iki kez açmaz.
 * Kapanmamış mum karar vermez: motor `closeTime < şimdi` olmayan mumu kalıba
 * hiç vermez. Canlı fiyat bayatsa (yaş > `tazeMs`) yeni tur BAŞLAMAZ
 * (`MARKET_OFFLINE`, §3.7). Sessiz sabit fiyat, tahmini mum, replay yok.
 *
 * Birim: P1X tamsayı (h.34: 1 P1X = 1 cent; ekranda VIRTUAL $). Dolum ücreti
 * = fiyat × adet × oran → en yakın cent; terminalle aynı yuvarlama: ücret $
 * olarak `perps.rules.ts:125` (`size * bps`), P1X'e `para.rules.ts:23-26`
 * `dolardanP1x` (Math.round). Oran ders sabitidir (KARAR 3, `UCT88WB1`).
 * Ders bakiyesi oyuncunun cüzdanına dokunmaz (KARAR 11; §3.3).
 *
 * Biten deneyim (§3.9): `oyuncuKarari ∧ KAPANDI`. VOID, kaçırma, oyuncu
 * yokken süresi dolan çağrı seriye/ödüle SAYILMAZ (KARAR 9b) → `bitenDeneyimMi`.
 *
 * ⚠ SAF: prisma/express/redis yok, `Date.now()` yok (saat enjekte).
 */
import type { SkTrainKapatan, SkTrainSeferDurum, SkTrainTurDurum } from '@prisma/client'

import { turYeriAta } from './tur.atama'

import { HttpError } from '../../core/types/error'
import type { Mum } from '../market/klines.service'
import { izlemeAdimi, type IzlemeSonrasi } from './izleme'
import { dolardanP1x } from '../sk-cekirdek/para.rules'

/** Bilinen kalıplar (§3.6 tablo). Yeni kalıp = yeni saf dosya + vektör + bu listeye satır (göç yok). */
export const TRAIN_KALIPLARI = [
  'tp-sl-tur',
  'sinyal-seferi',
  'cagri',
  'bolge',
  'zamana-yayma',
  'likidite',
  'tasfiye',
  'rejim',
  'ikili',
  'sikisma',
  'itki',
  'kabul-ret',
  'akis',
] as const
export type TrainKalipId = (typeof TRAIN_KALIPLARI)[number]

export type TrainTurDurumu = `${SkTrainTurDurum}`
export type TrainSeferDurumu = `${SkTrainSeferDurum}`
export type TrainKapatan = `${SkTrainKapatan}`

/** Terminal tur durumları: buradan çıkış yok. */
export const TERMINAL_TUR_DURUMLARI: ReadonlySet<TrainTurDurumu> = new Set([
  'KAPANDI',
  'KACIRILDI_GECERLI',
  'KACIRILDI_HATA',
  'VOID',
  'SURESI_DOLDU',
])

/** İzinli geçişler (aynı duruma kalmak "devam"dır, geçiş sayılmaz). */
export const TUR_GECISLERI: Readonly<Record<TrainTurDurumu, readonly TrainTurDurumu[]>> = {
  BEKLIYOR: ['ACIK', 'KACIRILDI_GECERLI', 'KACIRILDI_HATA', 'VOID'],
  ACIK: ['KAPANDI', 'VOID', 'SURESI_DOLDU'],
  KAPANDI: [],
  KACIRILDI_GECERLI: [],
  KACIRILDI_HATA: [],
  VOID: [],
  SURESI_DOLDU: [],
}

/** §3.4 hata kodları → HTTP. İstemci tek satır gösterir; hata ekranı yok. */
export const TRAIN_HATA_HTTP = {
  MARKET_OFFLINE: 409,
  LESSON_LOCKED: 409,
  WINDOW_CLOSED: 409,
  ROUND_CLOSED: 409,
  CAMPAIGN_CLOSED: 409,
  /** S-P09 (O2): görülen kutu ≠ kilitlenecek kutu · `details {neden: 'KAPANIS'|'OTURUYOR', kutuSonMumMs}`. */
  BOX_CHANGED: 409,
  /**
   * S-P10 (P10-PLAN §4 S7): kilit gövdesinin `pencereMs`i bugünün UTC gün sınırından ileride ya da `PENCERE_OMRU_GUN`den
   * eski → istemci önizlemeyi tazeler (yeni pencere, sürgü korunur; ara hâl 6).
   */
  PENCERE_ESKI: 409,
  /** S-P18-2 (P18-PLAN §3 «Pencere ve açılış»): bu seferde W'nin kartı zaten var (VOID / SEÇİLMEDİ biten de) · `details.anahtar` `train:p18.red.pencereKullanildi`. */
  PENCERE_KULLANILDI: 409,
  /** S-P18-2 (pilot `busy` H:530): aynı anda tek etkin kart (PENCERE · KAYIT · CAGRI) · `details.anahtar` `train:p18.red.kartAcik`. */
  KART_ACIK: 409,
  INVALID_DECISION: 400,
} as const
export type TrainHataKodu = keyof typeof TRAIN_HATA_HTTP

/**
 * Train'in istemciye açık hatası (DERSLER KARAR 85): `HttpError` + işaret;
 * gövde `{status, message, code: kod, details: ayrinti}` merkez katmandan.
 */
export class TrainHatasi extends HttpError {
  readonly kod: TrainHataKodu
  readonly ayrinti?: Record<string, unknown>
  constructor(kod: TrainHataKodu, mesaj: string, ayrinti?: Record<string, unknown>) {
    super(TRAIN_HATA_HTTP[kod], mesaj, ayrinti, kod, { istemciyeAcik: true })
    this.name = 'TrainHatasi'
    this.kod = kod
    this.ayrinti = ayrinti
    Object.setPrototypeOf(this, new.target.prototype)
  }
  get http(): number {
    return TRAIN_HATA_HTTP[this.kod]
  }
}

/**
 * X57 (DENETIM-INIS-SP17-2 N3): kalıbın kararı, kilit dışında okunmuş bir sefer anlığından kuruldu ve kilit
 * altında o anlık değişmiş (aynı oyuncunun eşzamanlı ikinci isteği araya girdi). İSTEMCİYE GİTMEZ: motor
 * (`TurServisi.turAc`) yakalar ve isteği TAZE okumayla yeniden kurar; sonuç dürüst kalıp cevabıdır (bölge
 * eklenir · 400 MAXZ/TUR_DOLU · 409 CAMPAIGN_CLOSED). Önceden `RangeError` → 500 idi.
 */
export class AnlikDegistiHatasi extends Error {
  constructor(readonly neden: string) {
    super(`train: sefer anlığı kilit altında değişti (${neden})`)
    this.name = 'AnlikDegistiHatasi'
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/** Ders sabiti: değer + kaynak izi kodu (ders JSON `sabitler`; kod zorunlu). */
export interface DersSabiti {
  deger: number | string | boolean
  kaynakIzi: string
}
export type DersSabitleri = Readonly<Record<string, DersSabiti>>

/** Sayısal sabit oku; yoksa ya da sayı değilse hata (sabit uydurulmaz). */
export function sayiSabiti(sabitler: DersSabitleri, ad: string): number {
  const s = sabitler[ad]
  if (!s || typeof s.deger !== 'number' || !Number.isFinite(s.deger)) {
    throw new RangeError(`train: sayısal sabit yok: ${ad}`)
  }
  return s.deger
}

/** Canlı giriş fiyatı (`market:ticks:<SYM>:1s` son örnek; TS-1 `canli.fiyat.ts`). */
export interface CanliFiyat {
  sembol: string
  fiyat: number
  zamanMs: number
  /** Dolum kaynağı adı (P08: `perp-son-islem:<a>`); yoksa "canli-1s". */
  kaynak?: string
  /** USDⓈ-M perp (P08, KARAR 40/41): canlı mark price, sıradaki funding anı, karar anının mark aralığı. */
  mark?: CanliMark
}

/** Karar anının mark aralığı (`perp.kaynak.ts › markAraligi`): kapanmış son mumdan sonraki 1m mark mumları. */
export interface MarkAraligi {
  basMs: number
  high: number
  low: number
  /** Aralığın mumları (açılış ms). */
  mumlar: number[]
}

export interface CanliMark {
  fiyat: number
  zamanMs: number
  /** Borsanın ilan ettiği sıradaki funding anı. */
  sonrakiFundingMs: number
  /** Yalnız tur içi kararda: işlenmemiş dakikaların mark uçları. */
  aralik?: MarkAraligi | null
}

/**
 * Funding olayı (KARAR 41): kalıba mumlarla zaman sırasında verilen NOKTA
 * (`perp.kaynak.ts › fundingOlayi`). `openTime` = nominal an − 1 ms (an tam
 * dakika sınırı; olay anı biten mumdan sonra, anda açılan mumdan önce). Gerçek
 * an `anMs`, kaydın ham zamanı `kayitMs`.
 */
export interface FundingOlayi extends Mum {
  olay: 'funding'
  anMs: number
  kayitMs: number
  oran: number
  markPrice: number
  /** Bu olaydan sonraki funding anı (kayıttan; yoksa canlı `nextFundingTime`). */
  sonrakiFundingMs: number
  kaynak: string
}

export function fundingOlayiMi(m: Mum): m is FundingOlayi {
  return (m as Partial<FundingOlayi>).olay === 'funding'
}

export type DolumYonu = 'BUY' | 'SELL'

/** Kalıbın ürettiği dolum (DB: `SkTrainDolum`). */
export interface KalipDolumu {
  zamanMs: number
  fiyat: number
  adet: number
  yon: DolumYonu
  ucretP1x: number
  /** "canli-1s" | "mum-15m:<openTime>" | "depth-500:<ts>" */
  kaynak: string
}

/** Dolum ücreti (KARAR 3): fiyat × adet × oran → P1X (en yakın cent, terminal yuvarlaması). */
export function dolumUcretiP1x(fiyat: number, adet: number, oran: number): number {
  if (!(oran >= 0) || !Number.isFinite(oran)) throw new RangeError(`train: geçersiz ücret oranı ${oran}`)
  return dolardanP1x(Math.abs(fiyat * adet) * oran)
}

/** Kalıba gösterilen tur (salt okunur). */
export interface TurGorunumu<K, S> {
  kalip: TrainKalipId
  durum: TrainTurDurumu
  sembol: string
  aralik: string
  karar: K
  durumVerisi: S
  acilisMumMs: number | null
  /** Kalıba en son verilen kapanmış mumun açılışı; yeni mumlar bundan sonrakilerdir. */
  sonIslenenMumMs: number | null
  dolumlar: readonly KalipDolumu[]
  oyuncuKarari: boolean
  /** S-P06 d2: turun gerçekten kapandığı an (worker'ın terminal geçişi; DB `kapandi`); açık turda null. Eski çağıran vermeyebilir. */
  kapandiMs?: number | null
}

/** Turun açılışı. */
export interface KalipAcilisi<S> {
  durum: 'BEKLIYOR' | 'ACIK'
  sembol: string
  /** Kalıbın beslendiği mum aralığı ("15m", "5m", …; P07 gibi anlık kalıpta "-"). */
  aralik: string
  dolumlar: readonly KalipDolumu[]
  durumVerisi: S
}

/** Bir ilerleme adımı. Terminal durumda `netP1x` ve `sonuc` zorunlu (VOID hariç: net yok). */
export interface KalipAdimi<S> {
  durum: TrainTurDurumu
  /** Yalnız BU adımda doğan dolumlar. */
  dolumlar: readonly KalipDolumu[]
  durumVerisi: S
  netP1x?: number
  sonuc?: Record<string, unknown>
  /** Kalıp seferi bu turla bitiriyorsa (ör. iflas çizgisi). Yoksa motor `hedefTur`a bakar. */
  seferSonu?: 'BITTI' | 'IFLAS' | 'SURESI_DOLDU'
  /**
   * S-P12-0 (P12-PLAN d1 E1 · S1-a): yalnız KAPANDI geçişinde — turun SONRASI izlenecek (P12 elle kapanış).
   * Motor aynı işlemde izleme kaydını açar; `t1Ms` = kapanış işleminin anı (`T ≤ t1Ms` sayılmaz). Öteki adımlarda yok.
   */
  izlemeAc?: { tp: number; sl: number; t1Ms: number }
}

/**
 * Saf kalıp (§3.6). `dogrula` karar gövdesini kalıbın Zod'uyla doğrular
 * (geçersizse `TrainHatasi('INVALID_DECISION')`); `ac` turu açar; `ilerlet`
 * yalnız KAPANMIŞ yeni mumlarla turu yürütür; `kararVer` açık tur içindeki
 * karardır (P02 giriş, P03 çağrı, P06 planı durdurma).
 */
export interface TrainKalibi<K, S> {
  readonly id: TrainKalipId
  /** Açılış canlı fiyat ister mi (ister ve bayatsa MARKET_OFFLINE). */
  readonly canliFiyatGerekir: boolean
  dogrula(sabitler: DersSabitleri, karar: unknown): K
  ac(sabitler: DersSabitleri, karar: K, canli: CanliFiyat | null): KalipAcilisi<S>
  ilerlet(sabitler: DersSabitleri, tur: TurGorunumu<K, S>, kapanmisMumlar: readonly Mum[]): KalipAdimi<S>
  kararVer?(sabitler: DersSabitleri, tur: TurGorunumu<K, S>, karar: unknown, canli: CanliFiyat | null, simdiMs: number): KalipAdimi<S>
  /**
   * Blok 517 A3 (KARAR-NOTU-517 §2 · KUYRUK 24): tur yeri. Tanımlıysa motor,
   * karar adımından sonra ve yazımdan önce (DB: sefer kilidi altında), tur
   * henüz yer almamışsa ve yeni durum `sayildiMi` ise, seferin aynı kalıptaki
   * turlarından sıradaki `{turNo, yer}`i `durumVerisi.turYeri`ne yazar
   * (`tur.atama.ts` › `turYeriAta`). Kalıp saf kalır.
   */
  readonly turYeri?: { boyu(sabitler: DersSabitleri): number; sayildiMi(durumVerisi: S): boolean }
  /**
   * Blok 517 A3: sefer tamam mı — motor terminal geçişte (VOID DÂHİL) sorar;
   * tanımlıysa `bitenTur ≥ hedefTur` kuralının yerini alır (`seferSonu` önce).
   * Turlar: aynı seferin aynı kalıptaki turları, sıra sırasıyla, geçiş sonrası hâl.
   */
  seferTamamMi?(turlar: readonly { durum: TrainTurDurumu; durumVerisi: S }[], sabitler: DersSabitleri): boolean
  /**
   * KARAR 140 (DEVIR-533 madde 1): gerçek veri alınamadı — motor turu bütünüyle VOID etmeden
   * önce sorar. Kalıp yalnız kaydı eksik parçayı işaretleyebiliyorsa adımı ve imlecin yeni
   * yerini (`sonIslenenMumMs`: boşluk tüketildi, süreklilik bozulmaz) döner; null = bütün tur
   * VOID (önceki davranış). Saf; iki motor (bellek · DB) aynı kancayı sorar.
   */
  kismiVoid?(sabitler: DersSabitleri, tur: TurGorunumu<unknown, S>, neden: string, ayrinti: Record<string, unknown>): KismiVoid<S> | null
  /**
   * 4a S-TRAIN-UYKU: tur ACIK ama mum bekleyen öğesi yok (her okuma/bölge sonuçlandı; tur boyu dolmadı). Kapanmış
   * mumlar böyle bir turun durumunu imleç dışında DEĞİŞTİRMEZ — kalıp bunu kendi yürüyüşüyle kanıtlar. Hat uykudaki
   * turu işlemez (yazım yok, mum isteği yok); oyuncu yeni öğe eklerken imleç tek adımda hattın o an ulaşacağı yere
   * atlar (`uyananImlec`). Saf. Tanımsız = uyumaz (bugünkü yol).
   * Kısıt (4a d1 Z2): `kopusVoidEdilirMi` ile birlikte taşınmaz — kopuş taraması `voidEt → kismiVoid`e HAM imleçle
   * gider; uykudaki turda `eksikMumMs !== imleç + aralık` olur ve bütün tur VOID düşerdi (`sk-train-uyku` T sabitler).
   */
  uykuda?(sabitler: DersSabitleri, durumVerisi: S): boolean
}

/**
 * `kismiVoid` sonucu: uygulanacak adım + boşluğun ötesindeki imleç. X22 (N4): `null` = imleç DEĞİŞMEZ — henüz hiç mum
 * işlenmemiş turda (imleç null) eksik olan bir yol mumu değil, ayrı bir örnekse (P14 adım kaydı) parça yine VOID edilir;
 * işlenmemiş mum imlece yazılmaz (E1), motor yolu açılıştan okumaya devam eder.
 */
export interface KismiVoid<S> {
  adim: KalipAdimi<S>
  sonIslenenMumMs: number | null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type HerhangiKalip = TrainKalibi<any, any>

/** §3.9 biten deneyim: oyuncunun kendi kararıyla açılmış VE gerçek mumla KAPANDI. */
export function bitenDeneyimMi(tur: { oyuncuKarari: boolean; durum: TrainTurDurumu }): boolean {
  return tur.oyuncuKarari && tur.durum === 'KAPANDI'
}

/**
 * Borsa saati ile yerel saat arasındaki kabul edilen kayma (ms). S-P08 saat (2026-11-02, log
 * `api-orkestra-1102-0631-ws`): Binance mark damgası yerel saatten 130–170 ms İLERİ geliyordu,
 * `zamanMs <= simdiMs` şartı her P08 seferini 409 CANLI_BAYAT yaptı. Bu kadar ileri damga
 * yaş 0 sayılır; daha ilerisi yine bayat (dürüst OFFLINE, KARAR 97). Tek sayı.
 */
export const SAAT_KAYMASI_MS = 1_000

/**
 * Canlı fiyat taze mi (yaş ≤ tazeMs). Kayma içindeki ileri damganın yaşı eksidir = 0 sayılır (her
 * `tazeMs ≥ 0` altında kalır); `SAAT_KAYMASI_MS`ten ileri gelen örnek bayattır. 409 ayrıntısındaki
 * `yasMs`/`markYasMs` ham farktır (eksi değer kaymayı gösterir — bu hata öyle bulundu).
 */
export function canliTazeMi(canli: CanliFiyat | null, simdiMs: number, tazeMs: number): boolean {
  return !!canli && Number.isFinite(canli.fiyat) && canli.fiyat > 0 && canli.zamanMs <= simdiMs + SAAT_KAYMASI_MS && simdiMs - canli.zamanMs <= tazeMs
}

// ─── BELLEK İÇİ TUR MOTORU (test ikizi; DB'li eşi TS-1 `tur.service`) ────────

export interface BellekSefer {
  id: string
  userId: string
  dersId: string
  icerikSurumu: number
  durum: TrainSeferDurumu
  baslangicP1x: number
  bakiyeP1x: number
  /** null = ders sayı vermiyor; sefer kalıpla biter (KARAR 39: P08). */
  hedefTur: number | null
  bitenTur: number
  sabitler: DersSabitleri
}

export interface BellekTur {
  id: string
  seferId: string
  userId: string
  sira: number
  kalip: TrainKalipId
  durum: TrainTurDurumu
  sembol: string
  aralik: string
  acilisMumMs: number | null
  kapanisMumMs: number | null
  sonIslenenMumMs: number | null
  karar: unknown
  durumVerisi: unknown
  sonuc: Record<string, unknown> | null
  netP1x: number | null
  ucretP1x: number
  oyuncuKarari: boolean
  kararAniMs: number | null
  kapatan: TrainKapatan | null
  /** Terminal geçişin anı (DB `kapandi` ikizi); açıkken null. */
  kapandiMs: number | null
  sinyalId: string | null
  idemKey: string
  dolumlar: KalipDolumu[]
  /** Geçiş günlüğü (önceki → sonraki); test makinenin yolunu okur. */
  gecisler: Array<[TrainTurDurumu, TrainTurDurumu]>
}

/** S-P12-0: `SkTrainIzleme` ikizi (bellek motoru). */
export interface BellekIzleme {
  turId: string
  seferId: string
  sembol: string
  tp: number
  sl: number
  t1Ms: number
  sonIslenenMs: number
  sonra: IzlemeSonrasi | null
  sonraMs: number | null
  durum: 'IZLENIYOR' | IzlemeSonrasi
}

export interface BellekMotorAyari {
  /** Enjekte saat (epoch ms). */
  saat: () => number
  /** Canlı fiyat tazelik sınırı — çağıran `strike.fiyat.ts` › `TAZE_MS`i verir (tek kaynak). */
  tazeMs: number
  kaliplar: readonly HerhangiKalip[]
}

export class BellekTurMotoru {
  readonly seferler = new Map<string, BellekSefer>()
  readonly turlar = new Map<string, BellekTur>()
  /** S-P12-0: turId → izleme (DB `SkTrainIzleme` ikizi; tekil `turId`). */
  readonly izlemeler = new Map<string, BellekIzleme>()
  private readonly idem = new Map<string, string>()
  private readonly kaliplar: ReadonlyMap<TrainKalipId, HerhangiKalip>
  private sayac = 0

  constructor(private readonly ayar: BellekMotorAyari) {
    this.kaliplar = new Map(ayar.kaliplar.map((k) => [k.id, k]))
  }

  private yeniId(on: string): string {
    this.sayac += 1
    return `${on}-${this.sayac}`
  }

  private kalip(id: TrainKalipId): HerhangiKalip {
    const k = this.kaliplar.get(id)
    if (!k) throw new RangeError(`train: kalıp yok: ${id}`)
    return k
  }

  /** Sefer aç (idempotent: aynı oyuncu + ders için açık sefer varsa onu döner — §3.2 tek açık sefer). */
  seferAc(g: { userId: string; dersId: string; icerikSurumu: number; baslangicP1x: number; hedefTur: number | null; sabitler: DersSabitleri }): BellekSefer {
    for (const s of this.seferler.values()) {
      if (s.userId === g.userId && s.dersId === g.dersId && s.durum === 'ACIK') return s
    }
    // KARAR 39: bakiye pilotta yoksa 0 = kararlaşmış sıfır (bakiyeP1x = Σ tur net); hedefTur null = kalıp bitirir.
    if (!Number.isSafeInteger(g.baslangicP1x) || g.baslangicP1x < 0) throw new RangeError('train: başlangıç bakiyesi ≥ 0 tamsayı P1X olmalı')
    if (g.hedefTur !== null && (!Number.isInteger(g.hedefTur) || g.hedefTur < 1)) throw new RangeError('train: hedef tur ≥ 1 ya da null')
    const s: BellekSefer = { id: this.yeniId('sefer'), durum: 'ACIK', bakiyeP1x: g.baslangicP1x, bitenTur: 0, ...g }
    this.seferler.set(s.id, s)
    return s
  }

  private gorunum(t: BellekTur): TurGorunumu<unknown, unknown> {
    return {
      kalip: t.kalip, durum: t.durum, sembol: t.sembol, aralik: t.aralik, karar: t.karar, durumVerisi: t.durumVerisi,
      acilisMumMs: t.acilisMumMs, sonIslenenMumMs: t.sonIslenenMumMs, dolumlar: [...t.dolumlar], oyuncuKarari: t.oyuncuKarari,
      kapandiMs: t.kapandiMs,
    }
  }

  /** Tur aç. Aynı `idemKey` ikinci kez gelirse ilk tur döner (yan etki yok). */
  turAc(g: { seferId: string; kalip: TrainKalipId; karar: unknown; canli: CanliFiyat | null; idemKey: string; oyuncuKarari: boolean; sinyalId?: string | null }): BellekTur {
    const onceki = this.idem.get(g.idemKey)
    if (onceki) return this.turlar.get(onceki)!
    const sefer = this.seferler.get(g.seferId)
    if (!sefer) throw new RangeError(`train: sefer yok: ${g.seferId}`)
    if (sefer.durum !== 'ACIK') throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign is closed', { durum: sefer.durum })
    const kalip = this.kalip(g.kalip)
    const simdi = this.ayar.saat()
    const karar = kalip.dogrula(sefer.sabitler, g.karar)
    if (kalip.canliFiyatGerekir && !canliTazeMi(g.canli, simdi, this.ayar.tazeMs)) {
      throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { yasMs: g.canli ? simdi - g.canli.zamanMs : null })
    }
    // TS-K: DB ile hizalı (TS-1 farkı 3) — biten + açık tur hedefi doldurduysa yeni tur yok (DB sırası: gövde + canlı fiyat önce).
    const acikTur = [...this.turlar.values()].filter((t) => t.seferId === sefer.id && (t.durum === 'BEKLIYOR' || t.durum === 'ACIK')).length
    if (sefer.hedefTur !== null && sefer.bitenTur + acikTur >= sefer.hedefTur) {
      throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign has all its rounds', { neden: 'hedef-tur', hedefTur: sefer.hedefTur })
    }
    const acilis = kalip.ac(sefer.sabitler, karar, g.canli)
    if (acilis.durum !== 'ACIK' && acilis.durum !== 'BEKLIYOR') throw new RangeError(`train: açılış durumu ${acilis.durum as string}`)
    const sira = [...this.turlar.values()].filter((t) => t.seferId === sefer.id).length + 1
    const tur: BellekTur = {
      id: this.yeniId('tur'), seferId: sefer.id, userId: sefer.userId, sira, kalip: g.kalip, durum: acilis.durum,
      sembol: acilis.sembol, aralik: acilis.aralik, acilisMumMs: null, kapanisMumMs: null, sonIslenenMumMs: null,
      karar, durumVerisi: acilis.durumVerisi, sonuc: null, netP1x: null,
      ucretP1x: acilis.dolumlar.reduce((a, d) => a + d.ucretP1x, 0), oyuncuKarari: g.oyuncuKarari,
      kararAniMs: g.oyuncuKarari ? simdi : null, kapatan: null, kapandiMs: null, sinyalId: g.sinyalId ?? null, idemKey: g.idemKey,
      dolumlar: [...acilis.dolumlar], gecisler: [],
    }
    this.turlar.set(tur.id, tur)
    this.idem.set(g.idemKey, tur.id)
    return tur
  }

  /** Koşullu geçiş: yalnız izinli öncekiden; terminal tur değişmez. */
  private uygula(tur: BellekTur, adim: KalipAdimi<unknown>, kapatan: TrainKapatan): BellekTur {
    const onceki = tur.durum
    if (adim.durum !== onceki && !TUR_GECISLERI[onceki].includes(adim.durum)) {
      throw new RangeError(`train: izinsiz geçiş ${onceki} → ${adim.durum}`)
    }
    if (adim.durum === 'KAPANDI' && adim.durum !== onceki && !Number.isInteger(adim.netP1x)) {
      throw new RangeError('train: KAPANDI tur tamsayı netP1x ister')
    }
    if (adim.izlemeAc && (adim.durum !== 'KAPANDI' || adim.durum === onceki)) throw new RangeError('train: izleme yalnız KAPANDI geçişinde açılır')
    tur.dolumlar.push(...adim.dolumlar)
    tur.ucretP1x += adim.dolumlar.reduce((a, d) => a + d.ucretP1x, 0)
    tur.durumVerisi = adim.durumVerisi
    if (adim.durum === onceki) return tur
    tur.gecisler.push([onceki, adim.durum])
    tur.durum = adim.durum
    if (!TERMINAL_TUR_DURUMLARI.has(adim.durum)) return tur
    tur.kapatan = kapatan
    tur.kapandiMs = this.ayar.saat()
    tur.sonuc = adim.sonuc ?? null
    const sefer = this.seferler.get(tur.seferId)!
    const tamamMi = this.kalip(tur.kalip).seferTamamMi
    // Blok 517 A3: kancalı kalıpta VOID de sefer bitişini değerlendirir (DB `yaz` ile hizalı).
    if (adim.durum === 'VOID' && !tamamMi) return tur
    if (adim.durum === 'KAPANDI') {
      tur.netP1x = adim.netP1x!
      sefer.bakiyeP1x += adim.netP1x!
      sefer.bitenTur += 1
      if (adim.izlemeAc) {
        const z = adim.izlemeAc
        this.izlemeler.set(tur.id, { turId: tur.id, seferId: tur.seferId, sembol: tur.sembol, tp: z.tp, sl: z.sl, t1Ms: z.t1Ms, sonIslenenMs: z.t1Ms, sonra: null, sonraMs: null, durum: 'IZLENIYOR' })
      }
    }
    // TS-K: DB ile hizalı (TS-1 farkı 1) — sefer durumu yalnız ACIK'tan değişir.
    if (sefer.durum !== 'ACIK') return tur
    if (adim.seferSonu) sefer.durum = adim.seferSonu
    else if (tamamMi) {
      const kardes = [...this.turlar.values()].filter((t) => t.seferId === sefer.id && t.kalip === tur.kalip)
      if (tamamMi(kardes, sefer.sabitler)) sefer.durum = 'BITTI'
    } else if (sefer.hedefTur !== null && sefer.bitenTur >= sefer.hedefTur) sefer.durum = 'BITTI'
    return tur
  }

  /**
   * Kapanmış mumları işle. Yalnız `closeTime < şimdi` olan VE bu tura daha
   * önce verilmemiş mumlar, eskiden yeniye kalıba gider. Terminal tur no-op.
   */
  mumlariIsle(turId: string, mumlar: readonly Mum[], kapatan: TrainKapatan = 'SUNUCU'): BellekTur {
    const tur = this.turlar.get(turId)
    if (!tur) throw new RangeError(`train: tur yok: ${turId}`)
    if (TERMINAL_TUR_DURUMLARI.has(tur.durum)) return tur
    const simdi = this.ayar.saat()
    const yeni = mumlar
      .filter((m) => m.closeTime < simdi && (tur.sonIslenenMumMs === null || m.openTime > tur.sonIslenenMumMs))
      .slice()
      .sort((a, b) => a.openTime - b.openTime)
    if (yeni.length === 0) return tur
    const sefer = this.seferler.get(tur.seferId)!
    const adim = this.kalip(tur.kalip).ilerlet(sefer.sabitler, this.gorunum(tur), yeni)
    tur.acilisMumMs ??= yeni[0]!.openTime
    tur.sonIslenenMumMs = yeni[yeni.length - 1]!.openTime
    const sonra = this.uygula(tur, adim, kapatan)
    if (TERMINAL_TUR_DURUMLARI.has(sonra.durum)) sonra.kapanisMumMs = sonra.sonIslenenMumMs
    return sonra
  }

  /** Açık tur içindeki oyuncu kararı (§3.4 POST /tur/:id/karar). */
  kararVer(turId: string, karar: unknown, canli: CanliFiyat | null): BellekTur {
    const tur = this.turlar.get(turId)
    if (!tur) throw new RangeError(`train: tur yok: ${turId}`)
    if (TERMINAL_TUR_DURUMLARI.has(tur.durum)) throw new TrainHatasi('ROUND_CLOSED', 'Round is closed', { durum: tur.durum })
    const kalip = this.kalip(tur.kalip)
    if (!kalip.kararVer) throw new TrainHatasi('INVALID_DECISION', 'This round takes no in-round decision')
    const simdi = this.ayar.saat()
    if (kalip.canliFiyatGerekir && !canliTazeMi(canli, simdi, this.ayar.tazeMs)) {
      throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale')
    }
    const sefer = this.seferler.get(tur.seferId)!
    let adim = kalip.kararVer(sefer.sabitler, this.gorunum(tur), karar, canli, simdi)
    if (kalip.turYeri) {
      // Blok 517 A3: DB motoru ile aynı nokta (adım sonrası, yazım öncesi); bellek motoru tek iş parçacıklı.
      const kardes = [...this.turlar.values()].filter((t) => t.seferId === tur.seferId && t.kalip === tur.kalip && t.id !== tur.id)
      const k = { boyu: kalip.turYeri.boyu(sefer.sabitler), sayildiMi: kalip.turYeri.sayildiMi }
      adim = { ...adim, durumVerisi: turYeriAta(k, tur.durumVerisi, adim.durumVerisi, kardes.map((t) => t.durumVerisi)) }
    }
    const sonra = this.uygula(tur, adim, 'OYUNCU')
    if (!sonra.oyuncuKarari) {
      sonra.oyuncuKarari = true
      sonra.kararAniMs = simdi
    }
    return sonra
  }

  /**
   * S-P12-0 · izleme (DB `TurServisi.izlemeIsle` ikizi): imleçten sonraki işlem kanıtı `izlemeAdimi`ne gider; değen
   * seviye tek geçişle yazılır (çözülmüş izleme no-op). Tur ve sefer değişmez. `kapsamSonuMs`: kanıtın eksiksiz olduğu son an.
   */
  izlemeIsle(turId: string, islemler: readonly Mum[], kapsamSonuMs: number | null = null): BellekIzleme {
    const z = this.izlemeler.get(turId)
    if (!z) throw new RangeError(`train: izleme yok: ${turId}`)
    if (z.durum !== 'IZLENIYOR') return z
    const simdi = this.ayar.saat()
    const yeni = islemler.filter((m) => m.openTime > z.sonIslenenMs && m.closeTime < simdi)
    const a = izlemeAdimi(z, yeni)
    if (a === 'devam') {
      z.sonIslenenMs = Math.max(z.sonIslenenMs, kapsamSonuMs ?? z.sonIslenenMs, ...yeni.map((m) => m.openTime))
      return z
    }
    Object.assign(z, { durum: a.sonra, sonra: a.sonra, sonraMs: a.sonraMs, sonIslenenMs: Math.max(z.sonIslenenMs, a.sonraMs) })
    return z
  }

  /** S-P12-0 · izleme kanıtı alınamadı (kalıbın kopuş kuralı, S6): `sonra = VOID`; tur ve sefer değişmez. */
  izlemeVoidEt(turId: string): BellekIzleme {
    const z = this.izlemeler.get(turId)
    if (!z) throw new RangeError(`train: izleme yok: ${turId}`)
    if (z.durum !== 'IZLENIYOR') return z
    Object.assign(z, { durum: 'VOID', sonra: 'VOID', sonraMs: this.ayar.saat() })
    return z
  }

  /**
   * Gerçek veri alınamadı (§3.7): tur VOID, kayıt kalır, bakiye/seri/ödül yok.
   * KARAR 140: kalıbın `kismiVoid`i önce sorulur (DB `TurServisi.voidEt` ile aynı yol).
   */
  voidEt(turId: string, neden: string, ayrinti: Record<string, unknown> = {}): BellekTur {
    const tur = this.turlar.get(turId)
    if (!tur) throw new RangeError(`train: tur yok: ${turId}`)
    if (TERMINAL_TUR_DURUMLARI.has(tur.durum)) return tur
    const sefer = this.seferler.get(tur.seferId)!
    const k = this.kalip(tur.kalip).kismiVoid?.(sefer.sabitler, this.gorunum(tur), neden, ayrinti) ?? null
    if (k) {
      if (k.sonIslenenMumMs !== null) {
        tur.acilisMumMs ??= k.sonIslenenMumMs
        tur.sonIslenenMumMs = k.sonIslenenMumMs
      }
      const sonra = this.uygula(tur, k.adim, 'SUNUCU')
      if (TERMINAL_TUR_DURUMLARI.has(sonra.durum)) sonra.kapanisMumMs = sonra.sonIslenenMumMs
      return sonra
    }
    return this.uygula(tur, { durum: 'VOID', dolumlar: [], durumVerisi: tur.durumVerisi, sonuc: { void: neden, ...ayrinti } }, 'SUNUCU')
  }
}
