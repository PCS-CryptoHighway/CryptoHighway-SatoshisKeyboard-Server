/**
 * TRAIN · KALIP `tp-sl-tur` — P01 (risk/ödül turu) + P05 (geç giriş) (TS-2a, 2026-10-02).
 * TRAIN-MIMARI-NOTU §3.3 · §3.6 (kalıp satırı) · §3.7 · §3.9 · §3.11; DERSLER KARAR 3, 5, 6, 7, 9, 10, 34, 35.
 *
 * DERS İÇERİĞİ DEĞİŞMEZ (KARAR 10). Sabitler pilot sayfalarından AYNEN
 * (`icerik/pilotlar/P01-T024-risk-odul.html`, `P05-T030-gec-giris.html`),
 * her biri kaynak izi kodlu (`P01_SABITLERI`, `P05_SABITLERI`). Hesap
 * fonksiyonları pilotun kendi fonksiyonlarının birebir karşılığıdır:
 *   P01 `plan()` · `settle()` · `stats()` · `beMove()`  →  p01Plani · p01Kapanis · p01Karne · basaBas
 *   P05 `hesap()` · `detect()` + `maybeFlag()` · `decide()` · `close()` · `stats()`  →  p05Hesap · p05IsaretAra · kararVer · p05Kapanis · p05Karne
 * Vektör: `tests/sk/train/vektorler/{p01,p05}.json` = pilotun kendi fonksiyonu
 * başsız Chrome'da gerçek Binance mumlarıyla çağrılarak üretildi.
 *
 * TEK İSTİSNA — ATR (KARAR 34): pilot son 14 true range'in BASİT ortalamasını
 * alıyordu; burada ATR yalnız `../atr.ts` (Wilder ATR(14)). Vektörde SMA ve
 * Wilder ayrı alandır; kural, eşik ve oranlar değişmez. Wilder yumuşatması
 * geçmiş uzunluğuna bağlıdır → `TP_SL_ATR_GECMISI` kapanmış mum (tohum etkisi
 * (13/14)^485 ≈ 3e-16: yakınsamış standart değer; sayı ders sabiti değil, tanımın
 * hesaplanma koşuludur).
 *
 * SUNUCU ÇEVİRİSİ — ders metni (P01 `nasilCalisir`, soru `cikis-cifti`):
 * "The first trade that touches TP or SL closes it." KARAR 10: metin değil
 * KALIP düzelir. Pilot canlı işlem akışında ilk `p >= tp` / `p <= sl` tikinde,
 * o tikin fiyatıyla kapatır.
 *  · Giriş = canlı fiyat (`market:ticks:<SYM>:1s`, taze), giriş anı = o örneğin
 *    zamanı. ATR = girişten önce KAPANMIŞ 15m mumlar (KARAR 6, `MAVJMJWV`).
 *  · ÇIKIŞ KANITI = gerçek fiyat ÖRNEKLERİ, zaman sırasıyla (`FiyatOrnegi`;
 *    arayüzün `Mum[]` yuvasından nokta olarak girer): `canli-1s` (fiyat yazıcısının
 *    500 ms'lik son-işlem örneği) ve canlı akış boşluğunda aynı borsanın gerçek
 *    kaydı `gecmis-aggTrades` (KARAR 33; sıra = aggTrade kimliği). TP/SL'ye
 *    değen İLK işlem turu kapatır. Ara değer/tahmin yok; eski "aynı mumda
 *    TP+SL → SL" alt kuralı YOK: sıra gerçek kayıttan gelir.
 *  · DOLUM FİYATI (DERSLER KARAR 42 c, TS-K): TP seviyede BEKLEYEN emirdir →
 *    değen ilk işlemle kapanır (fitil değip içeri dönse de), dolum SEVİYEDEN
 *    (kural `seviye`); SL TETİKLENEN piyasa emridir → dolum tetikleyen işlemin
 *    fiyatından (kural `ornek`/`acilis`; kayma görünür, −RISK'ten kötü olabilir).
 *    Dayanak: trading kampüsü White Belt "Prof Backtesting Demo Live"
 *    [701–746 · 1371–1397 sn] (kâr al emri seviyede bekler, deftere çıkış =
 *    seviye) · Purple Belt Stage 2 [1080–1110 sn] (seviyeden hesap ücretsiz ve
 *    kaymasız VARSAYIMSAL geri testtir) → SL'de kayma kalır.
 *  · Kapanmış mum yalnız "DOKUNUŞ YOK" kanıtıdır (KARAR 42 b): seviyeye değen
 *    mum işlem kaydı ister (`tpSlIslemKaydiGerekir`), verilmezse tur VOID
 *    "veri yok" (eski "tek seviye → seviyeden, yaklaşık" yedeği kalktı).
 *    Girişten sonra açılıp seviyenin ötesinde AÇILAN mumun açılışı o mumun ilk
 *    işlemidir: SL → açılıştan, TP → seviyeden. Giriş/süre/pencere anını
 *    kapsayan mumda seviye varsa da sıra mumda YOK → VOID.
 *    `tpSlIslemKaydiGerekir` bunu TS-1'e mumu vermeden ÖNCE söyler (o dakikanın
 *    aggTrades'ini çeksin). Ölçüm (2026-10-02, gerçek BTCUSDT 15m son 1000 mum):
 *    15m mumla izlense TP ve SL aynı mumda kalan tur 0,5×/0,5×'te %6,1 · 1×/1×
 *    %0,9 · 1×/2× %0,5 · 3×/3× %0 — mum çıkış kanıtı olamaz.
 *  · Süre (P05 2 saat): süre anından sonraki ilk örnek; pilot sırası korunur
 *    (önce stop, hedef, sonra süre). İşaret penceresi (15:00): önce "geri", sonra
 *    "süre doldu".
 *  · P05 işareti `p05IsaretAra` (pilot `detect()` + `maybeFlag()` birebir; ATR
 *    Wilder). Çağıran (TS-1 worker) son mumu ister KAPANMIŞ (o mumun son anı)
 *    ister 1m mumlardan birleştirilmiş OLUŞAN mum olarak verir (`mumBirlestir`).
 *    15 dk karar penceresi oyuncunundur (KARAR 5, `SZ9YJ698`): karar yoksa tur
 *    kaçırılır, seriye/ödüle sayılmaz (§3.9). Tür (KARAR 42 d = KARAR 14 a,
 *    P02 `kacirmaTuru` kalıbı): işaret pencere içinde GÖRÜLDÜYSE (`gorulduMs`,
 *    sunucu `GET /sefer/:id`'de yazar) `KACIRILDI_HATA`, görülmediyse
 *    `KACIRILDI_GECERLI`.
 *  · Oyuncu yokken (§3.6 satırı): açık tur örnek örnek izlenir; TP/SL/süre
 *    kapanışını sunucu yazar (`kapatan: SUNUCU`).
 *
 * Para: P1X tamsayı (1 P1X = 1 cent). Dolum ücreti = `dolumUcretiP1x` (her
 * dolum ayrı yuvarlanır, KARAR 3 `UCT88WB1`). Tur NET'i pilotun net'inin
 * cent'i (sıfırdan uzağa); örnek fiyatıyla dolan stop'ta kayma görünür (net
 * −RISK'ten kötü olabilir), seviyeden dolumda tam −RISK (`UCVGN0WK`); brüt =
 * net + ücretler. ⚠ `durumVerisi`/`sonuc` double taşır: DB'ye ham SQL `::jsonb`
 * ile yazılır (Prisma Json double'ı 16 haneye kırpar; TS-1).
 *
 * ⚠ SAF: prisma/express/redis yok, saat okuması yok (saat enjekte). Uç
 * işleyicileri (`tpSlTurAcUcu`, `tpSlKararUcu`, `p05IsaretUcu`) motoru ve
 * veri kaynaklarını parametre alır; bugün `BellekTurMotoru`na karşı sınanır,
 * DB'li eşi (TS-1) aynı imzayı verir.
 */
import { z } from 'zod'

import { KLINE_ARALIK_MS } from '../../market/klines.schema'
import type { Mum } from '../../market/klines.service'
import type { FiyatOrnegi, OrnekKaynagi } from '../mum.service'
import type { CumleSatiri } from '../sonuc.cumlesi'
import { dolardanP1x } from '../../sk-cekirdek/para.rules'
import { ATR_GECMISI, ATR_KAYNAK_IZI, wilderAtr } from '../atr'
import {
  TERMINAL_TUR_DURUMLARI,
  TrainHatasi,
  dolumUcretiP1x,
  sayiSabiti,
  type BellekTur,
  type BellekTurMotoru,
  type CanliFiyat,
  type DersSabitleri,
  type KalipAcilisi,
  type KalipAdimi,
  type KalipDolumu,
  type TrainKalibi,
  type TurGorunumu,
} from '../kalip.arayuz'
import { KararGovdesiSemasi, P01OnizlemeDtoSemasi, P11OnizlemeDtoSemasi, P12OnizlemeDtoSemasi, TpSlGorunurDurumSemasi, TurAcGovdesiSemasi, type P01OnizlemeDto, type P11OnizlemeDto, type P12OnizlemeDto, type TpSlGorunurDurum } from '../train.schema'

// ─── SABİTLER (pilottan aynen; ad = pilot kodundaki ad) ─────────────────────

/** P01 · `P01-T024-risk-odul.html:352-355` + kaydırıcı `:92-94`. */
export const P01_SABITLERI: DersSabitleri = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' }, // :352 her dolumda %0,1 (KARAR 3)
  RISK: { deger: 100, kaynakIzi: 'BK69CW0G' }, // :355 tur başı risk $
  N: { deger: 10, kaynakIzi: 'EPPPYHXV' }, // :355 sefer 10 tur
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' }, // :355 mum + ATR 15m (KARAR 6)
  ATRN: { deger: 14, kaynakIzi: ATR_KAYNAK_IZI }, // `_canli.js:75` atr(k, n = 14) → Wilder (KARAR 34)
  TP_SL_MIN: { deger: 0.5, kaynakIzi: 'EKFC0HVF' }, // :92/:94 min="0.5"
  TP_SL_MAX: { deger: 3, kaynakIzi: 'EKFC0HVF' }, // max="3"
  TP_SL_ADIM: { deger: 0.25, kaynakIzi: 'EKFC0HVF' }, // step="0.25"
  TP_SL_VARSAYILAN: { deger: 1, kaynakIzi: 'EKFC0HVF' }, // value="1"
  YON: { deger: 'LONG', kaynakIzi: 'EK4T40YP' }, // plan(): tp = e + a·atr, sl = e − b·atr
  SEMBOL: { deger: 'BTCUSDT', kaynakIzi: 'FKFSJ7D8' }, // loadKl('BTCUSDT')
}

/** P05 · `P05-T030-gec-giris.html:293` (FEE) · `:314` (SYMS) · `:316-317` (IV, sabitler) · `:319` (TH) · `:374` (0.75) · `:447` (CHASE). */
export const P05_SABITLERI: DersSabitleri = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  SYMS: { deger: 'BTCUSDT,ETHUSDT,SOLUSDT', kaynakIzi: 'FKFSJ7D8' },
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' },
  WIN: { deger: 3, kaynakIzi: 'EP5KAEQE' },
  ATRN: { deger: 14, kaynakIzi: ATR_KAYNAK_IZI },
  TH: { deger: 2.5, kaynakIzi: 'EP5KAEQE' }, // `let TH=2.5` (eşik düğmeleri yalnız taslak aracı)
  YENIDEN_KURMA: { deger: 0.75, kaynakIzi: 'EP5KAEQE' }, // `ratio<TH*.75` → armed
  FLAG_MS: { deger: 15 * 60_000, kaynakIzi: 'EP5KAEQE' },
  ROUND_MS: { deger: 120 * 60_000, kaynakIzi: 'EP5KAEQE' },
  COOL: { deger: 15 * 60_000, kaynakIzi: 'EP5KAEQE' },
  CHASE: { deger: 0.5, kaynakIzi: 'EP5KAEQE' },
  SERIES: { deger: 5, kaynakIzi: 'EP5KAEQE' },
  NEED: { deger: 3, kaynakIzi: 'EP5KAEQE' },
  SIZE: { deger: 1000, kaynakIzi: 'BK69CW0G' },
  START_BAL: { deger: 10_000, kaynakIzi: 'BK69CW0G' },
  HEDEF_ORAN: { deger: 1, kaynakIzi: 'EP5KAEQE' }, // `tp = entry + dir × dist` (1:1); TS-K: ders sabitinden okunur
}

/**
 * P12 · `P12-T067-kayip-aynasi.html:317` · `:320` (FEE · RISK · K → `TP_KAT` · B → `SL_ATR` · N · TF → `IV`) — değerler pilottan,
 * adlar Server'da (P12-PLAN §3 «Ders sabitleri»). `ELLE_KAPANIS` P12 kipinin işareti (dersin tek kararı: açık turu elle kapatma).
 * Eski build güvenliği (§3 ders 9): `TP_SL_*` · `FLAG_MS` · `IVLER` · `STOP_*` · `SERIES` · `SYMS` YOK. Tek kaynak `p12.json`; bu tablo testte ona eşitlenir.
 */
export const P12_SABITLERI: DersSabitleri = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  RISK: { deger: 100, kaynakIzi: 'BK69CW0G' },
  N: { deger: 10, kaynakIzi: 'EP6642J8' },
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' },
  ATRN: { deger: 14, kaynakIzi: 'AT5HM347' },
  SL_ATR: { deger: 1, kaynakIzi: 'EP6642J8' },
  TP_KAT: { deger: 2, kaynakIzi: 'EP6642J8' },
  ELLE_KAPANIS: { deger: 1, kaynakIzi: 'EP6642J8' },
  YON: { deger: 'LONG', kaynakIzi: 'EP6642J8' },
  SEMBOL: { deger: 'BTCUSDT', kaynakIzi: 'FKFSJ7D8' },
}

/** Tur aralığı = çıkış kanıtı: canlı 1s örnek akışı (`market:ticks:<SYM>:1s`); boşlukta aggTrades. */
export const TP_SL_IZLEME_ARALIGI = '1s'
/** Wilder ATR için kapanmış mum geçmişi — Train'in tek sabiti `atr.ts › ATR_GECMISI` (TS-K). */
export const TP_SL_ATR_GECMISI = ATR_GECMISI

const TP_SL_DERSLERI = ['P01', 'P05', 'P11', 'P12'] as const
export type TpSlDersi = (typeof TP_SL_DERSLERI)[number]

/**
 * Blok 532: işaret dersi mi (turu sunucu açar: canlı 15m işareti → BEKLIYOR tur)? Ders SABİTLERİNDEN:
 * işaret kuralının sabitleri `SERIES` + `SYMS` (P05); yoksa oyuncu açar (P01 `POST /sefer/:id/tur`).
 * Sunucu işinin ders seçimi (`sunucu.isleri.ts` › P05) ve ders kartının `sunucuAcar`ı aynı yüklem.
 */
export function p05IsaretDersiMi(s: DersSabitleri): boolean {
  return 'SERIES' in s && 'SYMS' in s
}

type Yon = 1 | -1

// ─── KÜÇÜK YARDIMCILAR ──────────────────────────────────────────────────────

function metinSabiti(s: DersSabitleri, ad: string): string {
  const v = s[ad]
  if (!v || typeof v.deger !== 'string' || v.deger.length === 0) throw new RangeError(`train: metin sabiti yok: ${ad}`)
  return v.deger
}

/** $ → P1X, sıfırdan uzağa (pilot `toLocaleString` 2 hane ile aynı yön). */
export function isaretliP1x(usd: number): number {
  if (!Number.isFinite(usd)) throw new RangeError(`train: sonlu olmayan tutar ${usd}`)
  return usd < 0 ? -dolardanP1x(-usd) : dolardanP1x(usd)
}

/** Mumun aralık adı (kapanış − açılış + 1 → `KLINE_ARALIK_MS`); bilinmezse "<ms>ms". */
export function mumAraligi(m: Mum): string {
  const ms = m.closeTime - m.openTime + 1
  for (const [ad, sure] of Object.entries(KLINE_ARALIK_MS)) if (sure === ms) return ad
  return `${ms}ms`
}

/** Kapanmış, ardışık, eskiden yeniye mumlar (aynı açılış tekrarı elenir). */
function siraliMumlar(mumlar: readonly Mum[]): Mum[] {
  const s = mumlar.slice().sort((a, b) => a.openTime - b.openTime)
  return s.filter((m, i) => i === 0 || m.openTime !== s[i - 1]!.openTime)
}

/**
 * 1m (ya da daha ince) mumları tek mumda birleştir: aralık sınırından beri
 * OLUŞAN mum (pilotun "son mum"u). Kapanış zamanı aralığın sonu (Binance
 * oluşan mum kuralı). P05 işaretini mum ortasında aramak için.
 */
export function mumBirlestir(ince: readonly Mum[], baslangicMs: number, aralikMs: number): Mum | null {
  const ic = siraliMumlar(ince).filter((m) => m.openTime >= baslangicMs && m.closeTime < baslangicMs + aralikMs)
  if (ic.length === 0) return null
  return {
    openTime: baslangicMs,
    open: ic[0]!.open,
    high: Math.max(...ic.map((m) => m.high)),
    low: Math.min(...ic.map((m) => m.low)),
    close: ic[ic.length - 1]!.close,
    volume: ic.reduce((a, m) => a + m.volume, 0),
    closeTime: baslangicMs + aralikMs - 1,
  }
}

// ─── FİYAT ÖRNEKLERİ (çıkış kanıtı) ──────────────────────────────────────────

/**
 * Gerçek fiyat örneği — TEK TANIM `mum.service.ts › FiyatOrnegi` (TS-K; çift
 * tanım kalktı, yalnız TİP içe aktarılır → kalıp saf kalır). Arayüzün
 * `kapanmisMumlar: Mum[]` yuvasından NOKTA olarak girer: açılış = kapanış zamanı
 * = örnek anı, OHLC = fiyat. `volume` örnekte kullanılmaz (canlı örnekte 0,
 * aggTrade'de işlem adedi). `sira` aynı ms'deki örneklerin gerçek sırası
 * (aggTrade kimliği `a`; canlı örnekte yazım anı); `kaynak` dolum adı (tek biçim).
 * ⚠ Motor `openTime > sonIslenen` süzer: aynı ms'deki aggTrade'ler bir partide verilir.
 */
export type { FiyatOrnegi, OrnekKaynagi }

export function ornekMi(m: Mum): m is FiyatOrnegi {
  const o = (m as Partial<FiyatOrnegi>).ornek
  return o === 'canli-1s' || o === 'gecmis-aggTrades'
}
function nokta(zamanMs: number, fiyat: number, ornek: OrnekKaynagi, sira: number, adet: number): FiyatOrnegi {
  if (!Number.isInteger(zamanMs) || !Number.isFinite(fiyat) || !(fiyat > 0)) throw new RangeError('train: geçersiz fiyat örneği')
  return {
    openTime: zamanMs, closeTime: zamanMs, open: fiyat, high: fiyat, low: fiyat, close: fiyat, volume: adet, ornek, sira,
    kaynak: ornek === 'canli-1s' ? 'canli-1s' : `gecmis-aggTrades:${sira}`,
  }
}
/** `market:ticks:<SYM>:1s` üyesi ("<ms>:<fiyat>"; `strike.fiyat.ts › tikCoz` biçimi). */
export function canliOrnegi(zamanMs: number, fiyat: number): FiyatOrnegi {
  return nokta(zamanMs, fiyat, 'canli-1s', zamanMs, 0)
}
/** Binance `GET /api/v3/aggTrades` satırı ({a, p, q, T}). */
export function aggTradeOrnegi(r: { a: number; p: string | number; q: string | number; T: number }): FiyatOrnegi {
  return nokta(r.T, Number(r.p), 'gecmis-aggTrades', r.a, Number(r.q))
}

/** Kanıtı zaman sırasına koy: aynı ms'de örnekler `sira`yla (gerçek işlem sırası); tekrar eden kanıt elenir. */
export function kanitSirala(k: readonly Mum[]): Mum[] {
  const s = k.slice().sort((a, b) => {
    if (a.openTime !== b.openTime) return a.openTime - b.openTime
    if (ornekMi(a) && ornekMi(b)) return a.sira - b.sira
    return ornekMi(a) ? -1 : ornekMi(b) ? 1 : 0
  })
  const gorulen = new Set<string>()
  return s.filter((m) => {
    const anahtar = ornekMi(m) ? `${m.ornek}:${m.sira}:${m.openTime}` : `mum:${m.openTime}:${m.closeTime}`
    if (gorulen.has(anahtar)) return false
    gorulen.add(anahtar)
    return true
  })
}

/** Dolum kaynağı: `canli-1s` · `gecmis-aggTrades:<a>` · `mum-<aralık>:<açılış>`. */
export function kanitKaynagi(m: Mum): string {
  if (!ornekMi(m)) return `mum-${mumAraligi(m)}:${m.openTime}`
  return m.ornek === 'canli-1s' ? 'canli-1s' : `gecmis-aggTrades:${m.sira}`
}

/**
 * Canlı örnek akışındaki boşluklar: `[basMs, sonMs]` içinde ardışık iki
 * `canli-1s` örneği (ya da aralık başı/sonu) arasında `esikMs`'ten uzun süre.
 * TS-1 bu aralıkları Binance aggTrades ile doldurur (KARAR 33); dolduramazsa tur
 * VOID "veri yok". `esikMs` = canlı fiyat tazelik sınırı (`TAZE_MS`, çağıran verir).
 */
export function canliBosluklari(ornekler: readonly Mum[], basMs: number, sonMs: number, esikMs: number): Array<[number, number]> {
  const t = kanitSirala(ornekler).filter((m) => ornekMi(m) && m.ornek === 'canli-1s' && m.openTime >= basMs && m.openTime <= sonMs).map((m) => m.openTime)
  const noktalar = [basMs, ...t, sonMs]
  const out: Array<[number, number]> = []
  for (let i = 1; i < noktalar.length; i++) if (noktalar[i]! - noktalar[i - 1]! > esikMs) out.push([noktalar[i - 1]!, noktalar[i]!])
  return out
}

/**
 * Wilder ATR (`../atr.ts`); mum dizisi bozuksa (boşluk, tutarsız OHLC) ATR
 * ÖLÇÜLEMEDİ = null — sessiz yanlış değer yok, uydurma değer yok.
 */
function guvenliAtr(mumlar: readonly Mum[], n: number): number | null {
  try {
    return wilderAtr(mumlar, n)
  } catch (h) {
    if (h instanceof RangeError) return null
    throw h
  }
}

/** Girişten (ya da ölçüm anından) önce KAPANMIŞ mumlardan Wilder ATR; yetmezse null. */
export function kapanmisAtr(mumlar: readonly Mum[], simdiMs: number, n: number): { atr: number; sonMumMs: number; mumSayisi: number } | null {
  const kapali = siraliMumlar(mumlar).filter((m) => m.closeTime < simdiMs).slice(-TP_SL_ATR_GECMISI)
  const atr = guvenliAtr(kapali, n)
  if (atr === null || !(atr > 0)) return null
  return { atr, sonMumMs: kapali[kapali.length - 1]!.openTime, mumSayisi: kapali.length }
}

/** Başa baş hareketi (gösterim; mekanik değil) — P01 `beMove` · P05 `basabas`. */
export function basaBas(fee: number, giris: number, yon: Yon, atr: number | null): { d: number; p: number; x: number | null } {
  const d = (2 * fee * giris) / (yon > 0 ? 1 - fee : 1 + fee)
  return { d, p: (d / giris) * 100, x: atr ? d / atr : null }
}

// ─── P01 HESABI (pilot `plan` / `settle`) ───────────────────────────────────

export interface P01Plani {
  entry: number; atr: number; a: number; b: number; tp: number; sl: number; qty: number
  gTp: number; fTp: number; nTp: number; gSl: number; fSl: number; nSl: number; rrG: number; rrN: number
}

/** P01 `plan(e, atr, a, b)` — boyut = RISK ÷ (SL mesafesi + FEE×giriş + FEE×SL) → SL'de net = −RISK. */
export function p01Plani(s: DersSabitleri, e: number, atr: number, a: number, b: number): P01Plani {
  const FEE = sayiSabiti(s, 'FEE')
  const RISK = sayiSabiti(s, 'RISK')
  const tp = e + a * atr
  const sl = e - b * atr
  const qty = RISK / (e - sl + FEE * e + FEE * sl)
  const gTp = qty * (tp - e)
  const fTp = FEE * qty * (e + tp)
  const gSl = -qty * (e - sl)
  const fSl = FEE * qty * (e + sl)
  return { entry: e, atr, a, b, tp, sl, qty, gTp, fTp, nTp: gTp - fTp, gSl, fSl, nSl: gSl - fSl, rrG: a / b, rrN: (gTp - fTp) / -(gSl - fSl) }
}

/** P01 `settle(o, p)` — gerçek çıkış fiyatıyla brüt, iki dolumun ücreti, net. */
export function p01Kapanis(s: DersSabitleri, o: { qty: number; entry: number }, p: number): { gross: number; fee: number; net: number } {
  const FEE = sayiSabiti(s, 'FEE')
  const gross = o.qty * (p - o.entry)
  const fee = FEE * o.qty * (o.entry + p)
  return { gross, fee, net: gross - fee }
}

// ─── P05 HESABI (pilot `hesap`) ─────────────────────────────────────────────

export interface P05Hesabi {
  qty: number; feeIn: number; feeStop: number; riskGross: number; risk: number
  feeOut?: number; fee?: number; gross?: number; net?: number; R?: number | null
}

/** P05 `hesap(o)` — risk = qty×|giriş−stop| + giriş ücreti + stop'taki çıkış ücreti → stop'ta net −1R. */
export function p05Hesap(s: DersSabitleri, o: { dir: Yon; qty: number; entry: number; stop: number; exit?: number | null }): P05Hesabi {
  const FEE = sayiSabiti(s, 'FEE')
  const q = o.qty
  const feeIn = FEE * q * o.entry
  const feeStop = FEE * q * o.stop
  const riskGross = q * Math.abs(o.entry - o.stop)
  const risk = riskGross + feeIn + feeStop
  const h: P05Hesabi = { qty: q, feeIn, feeStop, riskGross, risk }
  if (o.exit != null) {
    h.feeOut = FEE * q * o.exit
    h.fee = feeIn + h.feeOut
    h.gross = o.dir * q * (o.exit - o.entry)
    h.net = h.gross - h.fee
    h.R = risk > 0 ? h.net / risk : null
  }
  return h
}

// ─── P05 İŞARET (pilot `detect` + `topSym` + `maybeFlag`) ───────────────────

export interface P05Olcum {
  sembol: string; atr: number; p: number; dir: Yon; origin: number; originT: number; ratio: number; zirve: number
  /** Verinin anı: son mum kapanmışsa kapanışı + 1 ms, oluşuyorsa ölçüm anı (çağıran). */
  sonMumKapanisMs: number
}
export interface P05Isareti {
  sembol: string; dir: Yon; atr: number; th: number; origin: number; originT: number
  flagT: number; flagP: number
  /** Başlangıç mumundan SONRAKİ pencere mumlarının yön uç değeri + flagP (pilot `close()` › `seg`). */
  zirve: number
}
/** Sembol başına "yeniden kurulu" (pilot `armed`). İlk hâl: hepsi true. */
export type P05Kurulum = Readonly<Record<string, boolean>>

/** Pilot `detect(s)`: son WIN mumun (sonuncusu "şimdiki") uçları + ATR (son mum hariç). */
export function p05Olc(s: DersSabitleri, sembol: string, mumlar: readonly Mum[]): P05Olcum | null {
  const WIN = sayiSabiti(s, 'WIN')
  const ATRN = sayiSabiti(s, 'ATRN')
  const k = siraliMumlar(mumlar)
  if (k.length < ATRN + WIN + 1) return null
  const a = guvenliAtr(k.slice(0, -1).slice(-TP_SL_ATR_GECMISI), ATRN)
  if (!a) return null
  const w = k.slice(-WIN)
  const p = k[k.length - 1]!.close
  let lo = Infinity
  let loT = 0
  let hi = -Infinity
  let hiT = 0
  for (const c of w) {
    if (c.low < lo) { lo = c.low; loT = c.openTime }
    if (c.high > hi) { hi = c.high; hiT = c.openTime }
  }
  const up = p - lo
  const dn = hi - p
  const dir: Yon = up >= dn ? 1 : -1
  const origin = dir > 0 ? lo : hi
  const originT = dir > 0 ? loT : hiT
  const sonra = w.filter((c) => c.openTime > originT)
  const uclar = [p, ...sonra.map((c) => (dir > 0 ? c.high : c.low))]
  return { sembol, atr: a, p, dir, origin, originT, ratio: Math.max(up, dn) / a, zirve: dir > 0 ? Math.max(...uclar) : Math.min(...uclar), sonMumKapanisMs: k[k.length - 1]!.closeTime }
}

/**
 * Pilot `maybeFlag()`. Önce her sembolde oran < 0,75×TH ise kurulur; açık tur
 * varsa ya da bekleme sürüyorsa işaret yok; en yüksek oranlı sembol (eşitlikte
 * SYMS sırası) eşiği geçti VE kuruluysa işaret, o sembol kurulumdan düşer.
 * İşaret anı (flagT) = VERİNİN anı: son mum kapanmışsa onun kapanışı + 1 ms
 * (pilotta o mumun son işlemi), oluşan mumsa `simdiMs` — worker'ın gecikmesi
 * oyuncunun gecikmesine yazılmaz. Çağıran canlı veri taze değilse çağırmaz.
 */
export function p05IsaretAra(
  s: DersSabitleri,
  g: { mumlar: Readonly<Record<string, readonly Mum[]>>; simdiMs: number; kurulum: P05Kurulum; acikTurVar: boolean; beklemeBitisMs: number },
): { isaret: P05Isareti | null; kurulum: P05Kurulum; olcumler: Record<string, P05Olcum | null> } {
  const SYMS = metinSabiti(s, 'SYMS').split(',')
  const TH = sayiSabiti(s, 'TH')
  const YK = sayiSabiti(s, 'YENIDEN_KURMA')
  const kurulum: Record<string, boolean> = {}
  const olcumler: Record<string, P05Olcum | null> = {}
  for (const sym of SYMS) {
    kurulum[sym] = g.kurulum[sym] ?? true
    const d = p05Olc(s, sym, g.mumlar[sym] ?? [])
    olcumler[sym] = d
    if (d && d.ratio < TH * YK) kurulum[sym] = true
  }
  if (g.acikTurVar || g.simdiMs < g.beklemeBitisMs) return { isaret: null, kurulum, olcumler }
  const ust = p05UstOlcum(SYMS, olcumler)
  if (!ust || !(ust.ratio >= TH) || !kurulum[ust.sembol]) return { isaret: null, kurulum, olcumler }
  kurulum[ust.sembol] = false
  return {
    isaret: { sembol: ust.sembol, dir: ust.dir, atr: ust.atr, th: TH, origin: ust.origin, originT: ust.originT, flagT: Math.min(g.simdiMs, ust.sonMumKapanisMs + 1), flagP: ust.p, zirve: ust.zirve },
    kurulum,
    olcumler,
  }
}

/** Pilot `topSym`: en yüksek oranlı ölçüm (eşitlikte SYMS sırası). İşaret ve ölçer aynı seçimi okur. */
function p05UstOlcum(SYMS: readonly string[], olcumler: Readonly<Record<string, P05Olcum | null>>): P05Olcum | null {
  let ust: P05Olcum | null = null
  for (const sym of SYMS) {
    const d = olcumler[sym]
    if (d && (!ust || d.ratio > ust.ratio)) ust = d
  }
  return ust
}

/**
 * R3-PLAN (g) · KARAR 146 — P05 bekleme ölçeri (pilot P05-T030:550-552 `f2olcer`). Sembol başına
 * algılayıcının KENDİ ölçümü (`p05Olc`, işaretin okuduğu kapanmış mumlarla): `hareketAtr` = pilot
 * `ratio` (pencere hareketi ÷ ATR) · `oran` = hareketAtr ÷ TH (1 = eşik; pilot çubuğu oran/1,5, eşik
 * işareti %66,7) · `esikteMi` = ratio ≥ TH · `ust` = işaretin seçeceği sembol (`p05UstOlcum`).
 * Bir sembolün mumu eksikse ya da canlı fiyat taze değilse null (OFFLINE; worker da o tikte aramaz).
 */
export interface P05OlcerSatiri {
  sembol: string
  hareketAtr: number
  oran: number
  yon: 'LONG' | 'SHORT'
  esikteMi: boolean
  ust: boolean
}
export function p05Olcer(
  s: DersSabitleri,
  g: { mumlar: Readonly<Record<string, readonly Mum[] | null>>; canliTaze: boolean },
): P05OlcerSatiri[] | null {
  if (!g.canliTaze) return null
  const SYMS = metinSabiti(s, 'SYMS').split(',')
  const TH = sayiSabiti(s, 'TH')
  const olcumler: Record<string, P05Olcum | null> = {}
  for (const sym of SYMS) {
    const m = g.mumlar[sym]
    if (!m) return null
    const d = p05Olc(s, sym, m)
    if (!d) return null
    olcumler[sym] = d
  }
  const ust = p05UstOlcum(SYMS, olcumler)
  return SYMS.map((sym) => {
    const d = olcumler[sym]!
    return { sembol: sym, hareketAtr: d.ratio, oran: d.ratio / TH, yon: d.dir > 0 ? 'LONG' : 'SHORT', esikteMi: d.ratio >= TH, ust: d === ust }
  })
}

/** Pilot `close()` sonrası `coolUntil = kapanış + COOL`. */
export function p05BeklemeBitisi(s: DersSabitleri, sonKapanisMs: number | null): number {
  return sonKapanisMs === null ? 0 : sonKapanisMs + sayiSabiti(s, 'COOL')
}

// ─── KARAR ŞEMALARI (Zod) ───────────────────────────────────────────────────

const sonlu = z.number().finite()
const pozitif = sonlu.positive()
const zamanMs = z.number().int().nonnegative()

/** Oyuncunun P01 gövdesi: yalnız TP ve SL mesafesi (ATR biriminde). ATR'yi istemci GÖNDEREMEZ (§3.11). */
export const P01OyuncuGovdesiSemasi = z.object({ tpAtr: sonlu, slAtr: sonlu }).strict()
/** Oyuncunun P05 kararı: hareketin peşinden git ya da bırak. */
export const P05OyuncuKarariSemasi = z.object({ secim: z.enum(['gir', 'birak']) }).strict()

const P01KarariSemasi = z
  .object({ ders: z.literal('P01'), tpAtr: sonlu, slAtr: sonlu, atr: pozitif, atrMumMs: zamanMs, atrMumSayisi: z.number().int().positive(), atrAraligi: z.string() })
  .strict()
const P05IsaretSemasi = z
  .object({
    sembol: z.string().regex(/^[A-Z0-9]{2,20}USDT$/), dir: z.union([z.literal(1), z.literal(-1)]), atr: pozitif, th: pozitif,
    origin: pozitif, originT: zamanMs, flagT: zamanMs, flagP: pozitif, zirve: pozitif,
  })
  .strict()
/** `gorulduMs`: sunucu yazar (pencere içinde `GET /sefer/:id` — KARAR 42 d); istemci veremez (uç gövdesi işaret taşımaz). */
const P05KarariSemasi = z.object({ ders: z.literal('P05'), isaret: P05IsaretSemasi, gorulduMs: zamanMs.nullable().optional() }).strict()
/** S-P11-2 · oyuncunun P11 gövdesi: mum + stop çarpanı (ATR biriminde). TP = `TP_KAT` × stop Server'da — `tpAtr` YOK (`.strict()`). */
export const P11OyuncuGovdesiSemasi = z.object({ iv: z.string(), slAtr: sonlu }).strict()
/** İç P11 kararı: `atrAraligi` = seçili `iv` (ATR o mumdan); `tpAtr` = `TP_KAT` × `slAtr` (sunucu kurar, `dogrula` sınar). */
const P11KarariSemasi = z
  .object({ ders: z.literal('P11'), iv: z.string(), slAtr: sonlu, tpAtr: sonlu, atr: pozitif, atrMumMs: zamanMs, atrMumSayisi: z.number().int().positive(), atrAraligi: z.string() })
  .strict()
/** S-P12-2 · oyuncunun P12 tur gövdesi BOŞ (`{}`): stop `SL_ATR` × ATR, TP `TP_KAT` × stop ders sabiti (P12-PLAN §3 kapı 5; alan gelirse 400). */
export const P12OyuncuGovdesiSemasi = z.object({}).strict()
/** P12 tur içi karar (ŞİMDİ KAPAT, §3 «Elle kapatma kararının kapıları» 8): yalnız `{islem:'kapat'}`; istek anını Server yazar. */
export const P12KapatKarariSemasi = z.object({ islem: z.literal('kapat') }).strict()
/** İç P12 kararı: P01 alanları; `tpAtr` = `TP_KAT` × `SL_ATR`, `slAtr` = `SL_ATR`, `atrAraligi` = `IV` (sunucu kurar, `dogrula` sınar). */
const P12KarariSemasi = z
  .object({ ders: z.literal('P12'), tpAtr: sonlu, slAtr: sonlu, atr: pozitif, atrMumMs: zamanMs, atrMumSayisi: z.number().int().positive(), atrAraligi: z.string() })
  .strict()
const TpSlKarariSemasi = z.discriminatedUnion('ders', [P01KarariSemasi, P05KarariSemasi, P11KarariSemasi, P12KarariSemasi])

export type P11Karari = z.infer<typeof P11KarariSemasi>
export type P12Karari = z.infer<typeof P12KarariSemasi>
export type P01Karari = z.infer<typeof P01KarariSemasi>
export type P05Karari = z.infer<typeof P05KarariSemasi>
export type TpSlKarari = z.infer<typeof TpSlKarariSemasi>

function gecersiz(mesaj: string, ayrinti?: Record<string, unknown>): never {
  throw new TrainHatasi('INVALID_DECISION', mesaj, ayrinti)
}

/** TP/SL çarpanı kaydırıcının ızgarasında mı (min…max, adım). */
function izgaradaMi(s: DersSabitleri, v: number): boolean {
  const MIN = sayiSabiti(s, 'TP_SL_MIN')
  const MAX = sayiSabiti(s, 'TP_SL_MAX')
  const ADIM = sayiSabiti(s, 'TP_SL_ADIM')
  if (v < MIN - 1e-9 || v > MAX + 1e-9) return false
  const k = (v - MIN) / ADIM
  return Math.abs(k - Math.round(k)) < 1e-9
}

/**
 * Oyuncu gövdesi + sunucunun ölçtüğü ATR → iç P01 kararı. ATR girişten önce
 * KAPANMIŞ 15m mumdan (KARAR 6); ölçülemiyorsa tur başlamaz (`FK21ZV72`,
 * pilot `canStart`: fiyat + ATR yoksa kilitli) → 409 MARKET_OFFLINE.
 */
export function p01KararKur(s: DersSabitleri, govde: unknown, mumlar15m: readonly Mum[], simdiMs: number): P01Karari {
  const g = P01OyuncuGovdesiSemasi.safeParse(govde)
  if (!g.success) gecersiz('P01 decision: { tpAtr, slAtr } only', { alanlar: g.error.issues.map((i) => i.path.join('.')) })
  for (const [ad, v] of [['tpAtr', g.data.tpAtr], ['slAtr', g.data.slAtr]] as const) {
    if (!izgaradaMi(s, v)) gecersiz(`P01 ${ad} outside the slider`, { [ad]: v })
  }
  const olcum = kapanmisAtr(mumlar15m, simdiMs, sayiSabiti(s, 'ATRN'))
  if (!olcum) throw new TrainHatasi('MARKET_OFFLINE', 'ATR is not measurable from closed candles')
  return { ders: 'P01', tpAtr: g.data.tpAtr, slAtr: g.data.slAtr, atr: olcum.atr, atrMumMs: olcum.sonMumMs, atrMumSayisi: olcum.mumSayisi, atrAraligi: metinSabiti(s, 'IV') }
}

/** Kaydırıcının ızgarası (min…max, adım) — ders sabitlerinden. */
function izgara(s: DersSabitleri): number[] {
  const MIN = sayiSabiti(s, 'TP_SL_MIN')
  const MAX = sayiSabiti(s, 'TP_SL_MAX')
  const ADIM = sayiSabiti(s, 'TP_SL_ADIM')
  const n = Math.round((MAX - MIN) / ADIM)
  return Array.from({ length: n + 1 }, (_, i) => MIN + i * ADIM)
}

/**
 * Blok 528 · P01 önizleme (tur açılmadan; §3.11 istemci hesaplamaz). Seçim kaydırıcının
 * ızgarasında olmalı (değilse 400). Canlı fiyat (taze; çağıran süzer) ya da kapanmış 15m
 * mumlardan Wilder ATR yoksa ilgili alan null — 409 değil, dürüst boşluk. Plan = `p01Plani`
 * (POST /sefer/:id/tur'un aynı hesabı) şu anki canlı fiyatla.
 */
export function p01Onizleme(s: DersSabitleri, sorgu: { tpAtr?: number; slAtr?: number }, mumlar15m: readonly Mum[] | null, canli: CanliFiyat | null, simdiMs: number): P01OnizlemeDto {
  const VARS = sayiSabiti(s, 'TP_SL_VARSAYILAN')
  const tpAtr = sorgu.tpAtr ?? VARS
  const slAtr = sorgu.slAtr ?? VARS
  for (const [ad, v] of [['tpAtr', tpAtr], ['slAtr', slAtr]] as const) {
    if (!izgaradaMi(s, v)) gecersiz(`P01 ${ad} outside the slider`, { [ad]: v })
  }
  const sembol = metinSabiti(s, 'SEMBOL')
  const c = canli && canli.sembol === sembol ? canli : null
  const olcum = mumlar15m ? kapanmisAtr(mumlar15m, simdiMs, sayiSabiti(s, 'ATRN')) : null
  const pl = c && olcum ? p01Plani(s, c.fiyat, olcum.atr, tpAtr, slAtr) : null
  return P01OnizlemeDtoSemasi.parse({
    ders: 'P01', sembol, tpAtr, slAtr,
    kaydirici: { min: sayiSabiti(s, 'TP_SL_MIN'), max: sayiSabiti(s, 'TP_SL_MAX'), adim: sayiSabiti(s, 'TP_SL_ADIM'), varsayilan: VARS },
    canli: c ? { fiyat: c.fiyat, zaman: new Date(c.zamanMs).toISOString() } : null,
    atr: olcum ? { deger: olcum.atr, aralik: metinSabiti(s, 'IV'), mumSayisi: olcum.mumSayisi, sonMumMs: olcum.sonMumMs } : null,
    // Blok 533 (DENETIM-KAYIP P01 #17/#23): iki olası çıkışın ücreti + başa baş hareketi (pilot bilet :100, :294).
    plan: pl
      ? {
          giris: pl.entry, tp: pl.tp, sl: pl.sl, adet: pl.qty, hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: pl.rrG, rrNet: pl.rrN,
          ucretTpP1x: isaretliP1x(pl.fTp), ucretSlP1x: isaretliP1x(pl.fSl), basaBas: basaBas(sayiSabiti(s, 'FEE'), pl.entry, 1, pl.atr),
        }
      : null,
    secenekler: c && olcum
      ? { tp: izgara(s).map((k) => ({ kat: k, fiyat: c.fiyat + k * olcum.atr })), sl: izgara(s).map((k) => ({ kat: k, fiyat: c.fiyat - k * olcum.atr })) }
      : null,
  })
}

// ─── P11 (pilot `P11-T130-ucret-r.html` :486-500 `plan` · `minStop` · `settle`; P01 hesabının `a = TP_KAT·b` hâli) ──
//
// Sabitler `p11.json` (C-P11): FEE · RISK · N · IV (varsayılan mum) · IVLER (oyuncunun seçebileceği iki mum) · ATRN ·
// STOP_MIN/MAX/ADIM/VARSAYILAN (tek kaydırıcı, × ATR) · TP_KAT (TP = 2 × stop, türetildi §4 S1) · AYNI_UCRET (kare 3
// tablosunun satırları) · YON · SEMBOL. Adlar `TP_SL_*` DEĞİL (eski iOS build P11'i P01 kipiyle çizmesin, §4 S7).
// Hesabın hepsi Server'da (KARAR 61); P01 ve P05 fonksiyonları değişmez — P11 `p01Plani` / `p01Kapanis`'ı aynen çağırır.

/** Oyuncunun seçebileceği mumlar (`IVLER` "1m,15m"; gömülü liste yok). */
export function p11Ivleri(s: DersSabitleri): string[] {
  return metinSabiti(s, 'IVLER').split(',')
}

/** Stop çarpanı tek kaydırıcının ızgarasında mı (`STOP_MIN`…`STOP_MAX`, `STOP_ADIM`). */
function stopIzgaradaMi(s: DersSabitleri, v: number): boolean {
  const MIN = sayiSabiti(s, 'STOP_MIN')
  const MAX = sayiSabiti(s, 'STOP_MAX')
  const ADIM = sayiSabiti(s, 'STOP_ADIM')
  if (v < MIN - 1e-9 || v > MAX + 1e-9) return false
  const k = (v - MIN) / ADIM
  return Math.abs(k - Math.round(k)) < 1e-9
}

function stopIzgarasi(s: DersSabitleri): number[] {
  const MIN = sayiSabiti(s, 'STOP_MIN')
  const ADIM = sayiSabiti(s, 'STOP_ADIM')
  const n = Math.round((sayiSabiti(s, 'STOP_MAX') - MIN) / ADIM)
  return Array.from({ length: n + 1 }, (_, i) => MIN + i * ADIM)
}

/** Pilot `plan(e, atr, b)`: `d = b·ATR` · SL = e − d · TP = e + TP_KAT·d · qty = RISK ÷ (d + FEE·e + FEE·SL) = `p01Plani(…, TP_KAT·b, b)`. */
export function p11Plani(s: DersSabitleri, e: number, atr: number, slAtr: number): P01Plani {
  return p01Plani(s, e, atr, sayiSabiti(s, 'TP_KAT') * slAtr, slAtr)
}

/** Pilot `fr = fSl ÷ RISK`: SL çıkışındaki iki dolumun ücreti ÷ RISK (önizleme ve bilet ÜCRET ÷ R). */
export function p11UcretOrani(s: DersSabitleri, pl: P01Plani): number {
  return pl.fSl / sayiSabiti(s, 'RISK')
}

/**
 * Pilot `minStop(e, atr)` (:496) birebir — NET TP İÇİN STOP ≥: `TP_KAT·d > FEE·(2e + TP_KAT·d)` ⇒
 * `d = 2·FEE·e ÷ (TP_KAT·(1 − FEE))`. `basaBas` DEĞİL (d1 E1: o TP'nin brüt başa baş hareketi, bunun TP_KAT katı).
 */
export function p11Esik(s: DersSabitleri, giris: number, atr: number | null): { d: number; p: number; x: number | null } {
  const FEE = sayiSabiti(s, 'FEE')
  const d = (2 * FEE * giris) / (sayiSabiti(s, 'TP_KAT') * (1 - FEE))
  return { d, p: (d / giris) * 100, x: atr ? d / atr : null }
}

/** `AYNI_UCRET` "1m:1,1m:3,…" → satırlar (sıra korunur); bozuk sabit hata (uydurma yok). */
export function p11AyniUcretSatirlari(s: DersSabitleri): Array<{ iv: string; slAtr: number }> {
  const ivler = p11Ivleri(s)
  return metinSabiti(s, 'AYNI_UCRET').split(',').map((x) => {
    const [iv, k] = x.split(':')
    const slAtr = Number(k)
    if (!iv || !ivler.includes(iv) || !Number.isFinite(slAtr) || !(slAtr > 0)) throw new RangeError(`train: AYNI_UCRET satırı bozuk: ${x}`)
    return { iv, slAtr }
  })
}

/**
 * Kapılar 5–7 (P11-PLAN §3, sırayla): gövde `.strict()` (`tpAtr` gelirse 400) → `iv ∉ IVLER` 400 `LISTE_DISI` →
 * `slAtr` ızgara dışı 400 `IZGARA_DISI`. Önizleme sorgusu aynı iki kapıdan geçer.
 */
export function p11GovdeCoz(s: DersSabitleri, govde: unknown): { iv: string; slAtr: number } {
  const g = P11OyuncuGovdesiSemasi.safeParse(govde)
  if (!g.success) gecersiz('P11 decision: { iv, slAtr } only', { alanlar: g.error.issues.map((i) => i.path.join('.')) })
  return p11Secim(s, g.data.iv, g.data.slAtr)
}

function p11Secim(s: DersSabitleri, iv: string, slAtr: number): { iv: string; slAtr: number } {
  if (!p11Ivleri(s).includes(iv)) gecersiz('P11 candle is not in the lesson', { neden: 'LISTE_DISI', iv })
  if (!stopIzgaradaMi(s, slAtr)) gecersiz('P11 slAtr outside the slider', { neden: 'IZGARA_DISI', slAtr })
  return { iv, slAtr }
}

/**
 * Kapı 8: seçili `iv`'nin girişten önce KAPANMIŞ mumlarından Wilder ATR (1m turda 1m, 15m turda 15m); ölçülemiyorsa
 * 409 MARKET_OFFLINE (`FK21ZV72`, pilot `canStart` `atr>0`). İç karar `tpAtr = TP_KAT × slAtr`.
 */
export function p11KararKur(s: DersSabitleri, g: { iv: string; slAtr: number }, mumlar: readonly Mum[], simdiMs: number): P11Karari {
  const olcum = kapanmisAtr(mumlar, simdiMs, sayiSabiti(s, 'ATRN'))
  if (!olcum) throw new TrainHatasi('MARKET_OFFLINE', 'ATR is not measurable from closed candles', { iv: g.iv })
  return {
    ders: 'P11', iv: g.iv, slAtr: g.slAtr, tpAtr: sayiSabiti(s, 'TP_KAT') * g.slAtr,
    atr: olcum.atr, atrMumMs: olcum.sonMumMs, atrMumSayisi: olcum.mumSayisi, atrAraligi: g.iv,
  }
}

/**
 * P11 önizleme (tur açılmadan ve açık turda; §3 Uçlar). `mumlar` = `IVLER`'in her aralığının kapanmış mumları (yoksa
 * null). Null kuralı P01 ile aynı (409 değil, dürüst boşluk): canlı yok → `canli` · `plan` · `esik` · `ayniUcret` ·
 * `secenekler` null; seçili mumun ATR'si yok → `atr` · `plan` · `secenekler` null, `esik.x` null; «aynı ücret»
 * satırının mumunun ATR'si yoksa tablo null (pilot D-F «—»).
 */
export function p11Onizleme(
  s: DersSabitleri, sorgu: { iv?: string; slAtr?: number }, mumlar: Readonly<Record<string, readonly Mum[] | null>>, canli: CanliFiyat | null, simdiMs: number,
): P11OnizlemeDto {
  const { iv, slAtr } = p11Secim(s, sorgu.iv ?? metinSabiti(s, 'IV'), sorgu.slAtr ?? sayiSabiti(s, 'STOP_VARSAYILAN'))
  const sembol = metinSabiti(s, 'SEMBOL')
  const c = canli && canli.sembol === sembol && canli.fiyat > 0 ? canli : null
  const ATRN = sayiSabiti(s, 'ATRN')
  const olc = Object.fromEntries(p11Ivleri(s).map((x) => [x, mumlar[x] ? kapanmisAtr(mumlar[x]!, simdiMs, ATRN) : null]))
  const olcum = olc[iv] ?? null
  const pl = c && olcum ? p11Plani(s, c.fiyat, olcum.atr, slAtr) : null
  const satirlar = p11AyniUcretSatirlari(s)
  const ayniUcret = c && satirlar.every((x) => olc[x.iv])
    ? satirlar.map((x) => {
        const p = p11Plani(s, c.fiyat, olc[x.iv]!.atr, x.slAtr)
        return { iv: x.iv, slAtr: x.slAtr, stopYuzde: ((c.fiyat - p.sl) / c.fiyat) * 100, ucretOrani: p11UcretOrani(s, p), hedefNetP1x: isaretliP1x(p.nTp) }
      })
    : null
  return P11OnizlemeDtoSemasi.parse({
    ders: 'P11', sembol, iv, slAtr,
    kaydirici: { min: sayiSabiti(s, 'STOP_MIN'), max: sayiSabiti(s, 'STOP_MAX'), adim: sayiSabiti(s, 'STOP_ADIM'), varsayilan: sayiSabiti(s, 'STOP_VARSAYILAN') },
    canli: c ? { fiyat: c.fiyat, zaman: new Date(c.zamanMs).toISOString() } : null,
    atr: olcum ? { deger: olcum.atr, aralik: iv, mumSayisi: olcum.mumSayisi, sonMumMs: olcum.sonMumMs } : null,
    plan: pl
      ? {
          giris: pl.entry, tp: pl.tp, sl: pl.sl, adet: pl.qty, hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: pl.rrG, rrNet: pl.rrN,
          ucretTpP1x: isaretliP1x(pl.fTp), ucretSlP1x: isaretliP1x(pl.fSl), basaBas: basaBas(sayiSabiti(s, 'FEE'), pl.entry, 1, pl.atr), ucretOrani: p11UcretOrani(s, pl),
        }
      : null,
    esik: c ? p11Esik(s, c.fiyat, olcum?.atr ?? null) : null,
    ayniUcret,
    secenekler: c && olcum ? { sl: stopIzgarasi(s).map((k) => ({ kat: k, fiyat: c.fiyat - k * olcum.atr })) } : null,
  })
}

// ─── P12 (pilot `P12-T067-kayip-aynasi.html` :461-465 `plan` · :479-480 `check` · :495-503 `stats`; P01 hesabının `a = TP_KAT·SL_ATR`, `b = SL_ATR` hâli) ──
//
// Sabitler `p12.json` (C-P12): FEE · RISK · N · IV · ATRN · SL_ATR · TP_KAT · ELLE_KAPANIS · YON · SEMBOL. Oyuncu stop/TP seçmez;
// dersin tek kararı açık turu ŞİMDİ KAPAT (istek → istekten SONRAKİ ilk işlem, KARAR 42 a/b). Hesap Server'da (KARAR 61); P01 ·
// P05 · P11 fonksiyonları değişmez — P12 `p01Plani` / `p01Kapanis`'ı aynen çağırır.

/** P12 TP ve stop çarpanları (ATR biriminde): `[TP_KAT × SL_ATR, SL_ATR]`. */
export function p12Katlari(s: DersSabitleri): { tpAtr: number; slAtr: number } {
  const slAtr = sayiSabiti(s, 'SL_ATR')
  return { tpAtr: sayiSabiti(s, 'TP_KAT') * slAtr, slAtr }
}

/** Pilot `plan(e, atr)`: d = `SL_ATR` × ATR · sl = e − d · tp = e + `TP_KAT`·d · qty = RISK ÷ (d + FEE·e + FEE·sl) = `p01Plani(s, e, atr, TP_KAT·SL_ATR, SL_ATR)`. */
export function p12Plani(s: DersSabitleri, e: number, atr: number): P01Plani {
  const k = p12Katlari(s)
  return p01Plani(s, e, atr, k.tpAtr, k.slAtr)
}

/**
 * Oyuncu gövdesi (`{}`) + sunucunun ölçtüğü ATR → iç P12 kararı (P12-PLAN §3 kapılar 5–6): gövdede alan → 400 `INVALID_DECISION`;
 * girişten önce kapanmış `IV` mumlarından Wilder ATR ölçülemiyorsa 409 `MARKET_OFFLINE` (pilot `canStart`: `S.atr > 0`).
 */
/** P12-PLAN §3 kapı 5: iç karar `{}` `.strict()` — alan gelirse 400 (mum okunmadan, kapı 6'dan ÖNCE). */
export function p12GovdeDogrula(govde: unknown): void {
  const g = P12OyuncuGovdesiSemasi.safeParse(govde)
  if (!g.success) gecersiz('P12 decision: {} only (stop and TP are lesson constants)', { alanlar: g.error.issues.map((i) => i.path.join('.')) })
}

export function p12KararKur(s: DersSabitleri, govde: unknown, mumlar: readonly Mum[], simdiMs: number): P12Karari {
  p12GovdeDogrula(govde)
  const olcum = kapanmisAtr(mumlar, simdiMs, sayiSabiti(s, 'ATRN'))
  if (!olcum) throw new TrainHatasi('MARKET_OFFLINE', 'ATR is not measurable from closed candles')
  return { ders: 'P12', ...p12Katlari(s), atr: olcum.atr, atrMumMs: olcum.sonMumMs, atrMumSayisi: olcum.mumSayisi, atrAraligi: metinSabiti(s, 'IV') }
}

/**
 * P12 önizleme (tur açılmadan; §3 Uçlar): canlı fiyat (taze; çağıran süzer) ya da `IV` ATR'si yoksa alan null — 409 değil,
 * dürüst boşluk (P01 emsali). Plan = `p12Plani` (POST /sefer/:id/tur'un aynı hesabı) şu anki canlı fiyatla.
 */
export function p12Onizleme(s: DersSabitleri, mumlar: readonly Mum[] | null, canli: CanliFiyat | null, simdiMs: number): P12OnizlemeDto {
  const sembol = metinSabiti(s, 'SEMBOL')
  const c = canli && canli.sembol === sembol ? canli : null
  const olcum = mumlar ? kapanmisAtr(mumlar, simdiMs, sayiSabiti(s, 'ATRN')) : null
  const pl = c && olcum ? p12Plani(s, c.fiyat, olcum.atr) : null
  return P12OnizlemeDtoSemasi.parse({
    ders: 'P12', sembol,
    canli: c ? { fiyat: c.fiyat, zaman: new Date(c.zamanMs).toISOString() } : null,
    atr: olcum ? { deger: olcum.atr, aralik: metinSabiti(s, 'IV'), mumSayisi: olcum.mumSayisi, sonMumMs: olcum.sonMumMs } : null,
    plan: pl
      ? {
          giris: pl.entry, tp: pl.tp, sl: pl.sl, adet: pl.qty, hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl),
          ucretTpP1x: isaretliP1x(pl.fTp), ucretSlP1x: isaretliP1x(pl.fSl),
        }
      : null,
  })
}

// ─── DURUM VERİSİ ───────────────────────────────────────────────────────────

interface Ortak {
  ders: TpSlDersi
  sembol: string
  yon: Yon
  atr: number
  /** Belirsiz/kısmi mum kullanıldı mı (sonuca yazılır). */
  yaklasik: boolean
}
export interface PozisyonDurumu extends Ortak {
  faz: 'pozisyon'
  girisMs: number
  giris: number
  tp: number
  sl: number
  adet: number
  /** P05: karar + ROUND_MS; P01: süre yok. */
  bitisMs: number | null
  /** P05 izleme: işaretten beri yön ucu (zirve) — P01'de giriş fiyatı. */
  zirve: number
  /** Blok 542-c: P05 iz ucu (pilot `hiP/loP` → `bestSoFar`; `IsaretDurumu.izUc`). */
  izUc?: number
  p05?: P05Izi
  /**
   * S-P12-2 · ŞİMDİ KAPAT isteğinin anı (Server saati, sefer kilidi içinde — `kararAniKilitte`, d1 E3); yalnız P12 turunda,
   * istek yokken null. Dolum `kararVer`'de DEĞİL: hat `T ≥ kapatIstegiMs` ilk işlemden yazar (KARAR 42 a). P01/P05/P11'de yok.
   */
  kapatIstegiMs?: number | null
}
export interface BirakDurumu extends Ortak {
  faz: 'birak'
  girisMs: number
  giris: number
  bitisMs: number
  /** Karardan beri lehteki en iyi fiyat (pilot `best`). */
  enIyi: number
  zirve: number
  izUc?: number
  p05: P05Izi
}
export interface IsaretDurumu extends Ortak {
  faz: 'isaret'
  isaret: P05Isareti
  zirve: number
  /**
   * Blok 542-c · KARAR 146: işaret ANINDAN beri işaret yönündeki en iyi fiyat (pilot `hiP/loP` işaret
   * fiyatından başlar → `bestSoFar`). `zirve`den farkı: işaret öncesi mumların ucu girmez. Eski kayıtta yok.
   */
  izUc?: number
}
/** Yön ucu: LONG en yüksek, SHORT en düşük; iz ucu olmayan eski kayıt öyle kalır. */
const izUcuKat = (y: Yon, uc: number | undefined, f: number): number | undefined => (uc === undefined ? undefined : y > 0 ? Math.max(uc, f) : Math.min(uc, f))
/** P05 kayıt izi (pilot `close()` girdileri). */
export interface P05Izi { isaret: P05Isareti; decT: number; decP: number }
export type TpSlDurumu = PozisyonDurumu | BirakDurumu | IsaretDurumu

/**
 * Blok 528 · `TurDto.gorunurDurum` (B9): istemcinin çizeceği TP/SL/giriş + saatler, turun KENDİ iç
 * durumundan (sunucunun hesabı; istemci a·ATR hesaplamaz §3.11). Null kuralı `TpSlGorunurDurumSemasi`.
 */
export function tpSlGorunurDurum(
  s: DersSabitleri, d: TpSlDurumu, karar?: TpSlKarari | null, canli?: CanliFiyat | null,
  /** Blok 542-c: tur açık mı (BEKLIYOR · ACIK); bitmiş turda `iz.enIyiP` null. */
  acik = false,
): TpSlGorunurDurum {
  // Blok 533 (DENETIM-KAYIP P05 #17 iz): START → FLAG (→ karar) noktaları; NOW = `canli`. P01'de null.
  const i5 = d.ders === 'P05' ? (d.faz === 'isaret' ? d.isaret : d.p05!.isaret) : null
  const kararIzi = d.ders === 'P05' && d.faz !== 'isaret' ? d.p05! : null
  // Blok 542-c (pilot izHTML `bestSoFar` = hiP/loP ∪ şimdiki fiyat): saklı iz ucu + son taze fiyat; bitmiş tur / eski kayıt null.
  const izUc = d.ders === 'P05' && acik && d.izUc !== undefined ? d.izUc : null
  const enIyiP = izUc === null ? null : canli && canli.sembol === d.sembol && canli.fiyat > 0 ? izUcuKat(d.yon, izUc, canli.fiyat)! : izUc
  const iz = i5 ? { originT: i5.originT, origin: i5.origin, flagT: i5.flagT, flagP: i5.flagP, decT: kararIzi?.decT ?? null, decP: kararIzi?.decP ?? null, enIyiP } : null
  const ortak = {
    ders: d.ders, faz: d.faz, sembol: d.sembol, yon: d.yon > 0 ? 'LONG' : 'SHORT', atr: d.atr, iz,
    plan: d.faz === 'pozisyon' ? tpSlPlani(s, d, karar ?? null) : null,
    canli: canli === undefined ? null : tpSlCanliDurum(s, d, canli),
    // S-P11-2: P11 turunun mumu + bilet ÜCRET ÷ R (kilitli plandan, `fSl ÷ RISK`); P01 · P05 null.
    iv: karar?.ders === 'P11' ? karar.iv : null,
    ucretOrani: karar?.ders === 'P11' && d.faz === 'pozisyon' ? p11UcretOrani(s, p11Plani(s, d.giris, d.atr, karar.slAtr)) : null,
    // S-P12-1/2: ŞİMDİ KAPAT isteğinin anı (P12-PLAN §3, ara hâl 6); yalnız P12 pozisyonunda dolu. P01 · P05 · P11 null.
    kapatIstegiMs: d.ders === 'P12' && d.faz === 'pozisyon' ? (d.kapatIstegiMs ?? null) : null,
    // X56: olay cümlesi turun `sonuc`undan, tur sırasıyla — iç durum taşımaz; motor (`tur.service › gorunurDurum`) `tpSlKapanisCumlesi` ile doldurur.
    olay: null,
  }
  const baslangic = d.ders === 'P05' ? (d.faz === 'isaret' ? d.isaret.origin : d.p05!.isaret.origin) : null
  if (d.faz === 'isaret') {
    return TpSlGorunurDurumSemasi.parse({
      ...ortak, giris: null, girisMs: null, tp: null, sl: null, bitisMs: null,
      pencereBitisMs: d.isaret.flagT + sayiSabiti(s, 'FLAG_MS'), baslangic,
    })
  }
  if (d.faz === 'birak') {
    return TpSlGorunurDurumSemasi.parse({ ...ortak, giris: d.giris, girisMs: d.girisMs, tp: null, sl: null, bitisMs: d.bitisMs, pencereBitisMs: null, baslangic })
  }
  return TpSlGorunurDurumSemasi.parse({ ...ortak, giris: d.giris, girisMs: d.girisMs, tp: d.tp, sl: d.sl, bitisMs: d.bitisMs, pencereBitisMs: null, baslangic })
}

/**
 * X56 · olay cümlesi dersleri: P01 · P11 (pilot kare 2 `#son2`: P01-T024:655-656 · P11-T130:613-616). P05 · P12 yok (pilotlarında
 * bu satır yok) → null; motor genel tur zilini korur.
 */
const OLAY_CUMLESI_DERSLERI: ReadonlySet<TpSlDersi> = new Set(['P01', 'P11'])

/**
 * X56 (P04 `bolgeOlayCumlesi` rolü, KARAR 61/140): kapanan ya da VOID turun olay cümlesi — `train:<ders>.olay.*` (i18n). Sunucu
 * değeri: `{{p1}}` tur sırası · `{{p2}}` net (P1X, işaretli) · `{{p3}}` brüt (P1X; yalnız P11 «TP geldi ama net eksi»). Pilot dalları:
 * VOID → `void` · TP → `tpVurdu` (P11'de net < 0 ise `tpVurduEksi`, pilot `r.res==='TP'&&r.pnl<0`) · SL → `slVurdu`. Açık tur,
 * olay cümlesi olmayan ders ya da başka çıkış nedeni → null (uydurma cümle yok). Saf.
 */
export function tpSlKapanisCumlesi(
  tur: { sira: number; durum: string; netP1x: number | null; sonuc: Record<string, unknown> | null; durumVerisi: unknown },
): CumleSatiri | null {
  const ders = (tur.durumVerisi as { ders?: TpSlDersi } | null)?.ders
  if (!ders || !OLAY_CUMLESI_DERSLERI.has(ders)) return null
  const on = `train:${ders.toLowerCase()}.olay`
  const p1 = { tur: 'sayi' as const, deger: tur.sira, ondalik: 0 }
  if (tur.durum === 'VOID') return { anahtar: `${on}.void`, degerler: { p1 } }
  if (tur.durum !== 'KAPANDI' || tur.netP1x === null) return null
  const p2 = { tur: 'para' as const, deger: tur.netP1x, ondalik: 2 }
  const res = tur.sonuc?.res
  if (res === 'SL') return { anahtar: `${on}.slVurdu`, degerler: { p1, p2 } }
  if (res !== 'TP') return null
  const brut = tur.sonuc?.brutP1x
  if (ders === 'P11' && tur.netP1x < 0 && typeof brut === 'number') {
    return { anahtar: `${on}.tpVurduEksi`, degerler: { p1, p2, p3: { tur: 'para', deger: brut, ondalik: 2 } } }
  }
  return { anahtar: `${on}.tpVurdu`, degerler: { p1, p2 } }
}

/**
 * Blok 533 (DENETIM-KAYIP P01 #29 bilet): açık pozisyonun kilitli planı — iki çıkışın neti, R:R, başa baş.
 * P01 `p01Plani` (kilitli giriş + ATR + kat) · P05 `p05Hesap` (stop = hareketin başı, hedef 1:1). Hesap sunucuda.
 */
export function tpSlPlani(s: DersSabitleri, d: PozisyonDurumu, karar: TpSlKarari | null) {
  const FEE = sayiSabiti(s, 'FEE')
  // d2 Y1: P11 plan P01 alanlarıyla (`plan.basaBas` P01 anlamıyla dolu; P11 bileti onu çizmez — eşik önizlemede).
  if (d.ders === 'P11') {
    if (!karar || karar.ders !== 'P11') return null
    const pl = p11Plani(s, d.giris, d.atr, karar.slAtr)
    return { hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: pl.rrG, rrNet: pl.rrN, basaBas: basaBas(FEE, d.giris, 1, d.atr) }
  }
  if (d.ders === 'P12') {
    if (!karar || karar.ders !== 'P12') return null
    const pl = p12Plani(s, d.giris, d.atr)
    return { hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: pl.rrG, rrNet: pl.rrN, basaBas: basaBas(FEE, d.giris, 1, d.atr) }
  }
  if (d.ders === 'P01') {
    if (!karar || karar.ders !== 'P01') return null
    const pl = p01Plani(s, d.giris, d.atr, karar.tpAtr, karar.slAtr)
    return { hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: pl.rrG, rrNet: pl.rrN, basaBas: basaBas(FEE, d.giris, 1, d.atr) }
  }
  const o = { dir: d.yon, qty: d.adet, entry: d.giris, stop: d.sl }
  const hedef = p05Hesap(s, { ...o, exit: d.tp }).net!
  const stop = p05Hesap(s, { ...o, exit: d.sl }).net!
  return {
    hedefNetP1x: isaretliP1x(hedef), stopNetP1x: isaretliP1x(stop), rrBrut: Math.abs(d.tp - d.giris) / Math.abs(d.giris - d.sl),
    rrNet: stop < 0 ? hedef / -stop : null, basaBas: basaBas(FEE, d.giris, d.yon, d.atr),
  }
}

/**
 * Blok 533 (DENETIM-KAYIP P01 #25 · P05 #15/#17/#28): turun CANLI hâli, son taze fiyatla (yoksa null → «—»,
 * OFFLINE; uydurma yok). Kapanış hesabının aynısı (çıkış = şimdiki fiyat, iki ücret düşülmüş):
 *  · pozisyon → `acik` (brüt · ücret · net · P05'te R)
 *  · P05 işaret penceresi → `simdiGirersen` (ENTRY DELAY: karar anı = şimdi; `p05Kaydi` ile aynı ölçü —
 *    gecikme, işaretten beri mum, işaretin ötesi, stop ATR, kovalama) + `stopIsaretteAtr` + risk/ücret $
 *  · bırakış → `birakSonrasiAtr` (karar fiyatından lehte hareket, ATR katı).
 */
export function tpSlCanliDurum(s: DersSabitleri, d: TpSlDurumu, canli: CanliFiyat | null) {
  if (!canli || canli.sembol !== d.sembol || !(canli.fiyat > 0)) return null
  const p = canli.fiyat
  const temel = { fiyat: p, zamanMs: canli.zamanMs, acik: null, simdiGirersen: null, birakSonrasiAtr: null }
  if (d.faz === 'pozisyon') {
    if (d.ders === 'P11') {
      const k = p01Kapanis(s, { qty: d.adet, entry: d.giris }, p) // pilot `settle` = P01 kapanışı
      return { ...temel, acik: { brutP1x: isaretliP1x(k.gross), ucretP1x: isaretliP1x(k.fee), netP1x: isaretliP1x(k.net), R: null } }
    }
    if (d.ders === 'P12') {
      const k = p01Kapanis(s, { qty: d.adet, entry: d.giris }, p) // pilot `settle` = P01 kapanışı
      return { ...temel, acik: { brutP1x: isaretliP1x(k.gross), ucretP1x: isaretliP1x(k.fee), netP1x: isaretliP1x(k.net), R: null } }
    }
    if (d.ders === 'P01') {
      const k = p01Kapanis(s, { qty: d.adet, entry: d.giris }, p)
      return { ...temel, acik: { brutP1x: isaretliP1x(k.gross), ucretP1x: isaretliP1x(k.fee), netP1x: isaretliP1x(k.net), R: null } }
    }
    const h = p05Hesap(s, { dir: d.yon, qty: d.adet, entry: d.giris, stop: d.sl, exit: p })
    return { ...temel, acik: { brutP1x: isaretliP1x(h.gross!), ucretP1x: isaretliP1x(h.fee!), netP1x: isaretliP1x(h.net!), R: h.R ?? null } }
  }
  if (d.faz === 'birak') return { ...temel, birakSonrasiAtr: (d.yon * (p - d.giris)) / d.atr }
  const i = d.isaret
  const zirve = i.dir * (p - d.zirve) > 0 ? p : d.zirve
  const r = p05Kaydi(s, { isaret: i, decT: canli.zamanMs, decP: p }, i, zirve, canli.zamanMs)
  const h = p05Hesap(s, { dir: i.dir, qty: sayiSabiti(s, 'SIZE') / p, entry: p, stop: i.origin })
  return {
    ...temel,
    simdiGirersen: {
      delayS: r.delayS, delayC: r.delayC, pastATR: r.pastATR, stopATR: r.stopATR, chase: r.chase, pct: r.pct,
      stopIsaretteAtr: Math.abs(i.flagP - i.origin) / i.atr, riskP1x: isaretliP1x(h.risk), ucretP1x: isaretliP1x(h.feeIn + h.feeStop),
    },
  }
}

// ─── ÖRNEK YÜRÜTÜCÜSÜ ───────────────────────────────────────────────────────

/** `HAND`: P12 ŞİMDİ KAPAT — istekten sonraki ilk işlem, o işlemin fiyatından (KARAR 42 a; yalnız P12). */
type CikisNedeni = 'TP' | 'SL' | 'SURE' | 'HAND'
/**
 * `ornek`: tetikleyen işlemin/örneğin fiyatı (SL, süre) · `acilis`: mumun açılışı (ilk işlem; SL, süre) ·
 * `seviye`: TP bekleyen emir — dolum seviyeden (KARAR 42 c). Eski `seviye-mum-yedek` kalktı (KARAR 42 b → VOID).
 */
type CikisKurali = 'ornek' | 'acilis' | 'seviye'
interface Cikis { neden: CikisNedeni; fiyat: number; zamanMs: number; kanit: Mum; kural: CikisKurali }
interface Yurutme { cikis: Cikis | null; voidNeden?: string; voidKanit?: Mum; zirve: number; izUc?: number; yaklasik: boolean }

/** Seviye testi: `yonu` yönünde seviyeye vardı ya da geçti. */
const otesinde = (f: number, seviye: number, yonu: Yon) => yonu * (f - seviye) >= 0

/**
 * Pozisyonu gerçek kanıtla yürüt (yukarıdaki kurallar). `zirve` = hareketin
 * işaretten beri yön ucu (pilot `close()` › `seg` + `hiP/loP`; P01'de girişten).
 */
function pozisyonuYurut(d: PozisyonDurumu, kanit: readonly Mum[]): Yurutme {
  const y = d.yon
  const slOtesi = (f: number) => otesinde(f, d.sl, (-y) as Yon)
  const tpOtesi = (f: number) => otesinde(f, d.tp, y)
  const zirveBasMs = d.p05 ? d.p05.isaret.flagT : d.girisMs
  let zirve = d.zirve
  let izUc = d.izUc
  let yaklasik = d.yaklasik
  const kat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f); izUc = izUcuKat(y, izUc, f) }
  const tamUc = (m: Mum) => kat(y > 0 ? m.high : m.low)
  const bitti = (neden: CikisNedeni, fiyat: number, k: Mum, kural: CikisKurali, zamanMs: number): Yurutme => ({ cikis: { neden, fiyat, zamanMs, kanit: k, kural }, zirve, yaklasik })
  const bos = (neden: string, k: Mum): Yurutme => ({ cikis: null, voidNeden: neden, voidKanit: k, zirve, yaklasik })
  for (const k of kanitSirala(kanit)) {
    if (ornekMi(k)) {
      const t = k.openTime
      const p = k.close
      if (t <= zirveBasMs) continue
      kat(p)
      if (t <= d.girisMs) continue // işaretten karara kadar (P05): yalnız zirve
      if (slOtesi(p)) return bitti('SL', p, k, 'ornek', t)
      if (tpOtesi(p)) return bitti('TP', d.tp, k, 'seviye', t) // KARAR 42 c: TP bekleyen emir → seviyeden
      if (d.bitisMs !== null && t >= d.bitisMs) return bitti('SURE', p, k, 'ornek', t)
      // S-P12-2 (pilot `check` :479-480): bekleyen emirler önce; değmediyse istekten sonraki ilk işlem → HAND o işlemin fiyatından.
      if (d.kapatIstegiMs != null && t >= d.kapatIstegiMs) return bitti('HAND', p, k, 'ornek', t)
      continue
    }
    const m = k
    if (m.closeTime <= zirveBasMs) continue
    if (m.closeTime <= d.girisMs) { tamUc(m); continue }
    // S-P12-2 · KARAR 42 b: istek anını kapsayan / izleyen mumda «ilk işlem» yalnız işlem kaydında → verilmediyse VOID (tahmin yok).
    if (d.kapatIstegiMs != null && m.closeTime >= d.kapatIstegiMs) return bos('istek-anini-kapsayan-mum', m)
    if (d.bitisMs !== null && m.openTime >= d.bitisMs) {
      kat(m.open)
      if (slOtesi(m.open)) return bitti('SL', m.open, m, 'acilis', m.openTime)
      if (tpOtesi(m.open)) return bitti('TP', d.tp, m, 'seviye', m.openTime)
      return bitti('SURE', m.open, m, 'acilis', m.openTime)
    }
    const slDegdi = y > 0 ? m.low <= d.sl : m.high >= d.sl
    const tpDegdi = y > 0 ? m.high >= d.tp : m.low <= d.tp
    const girisiKapsar = m.openTime <= d.girisMs
    const bitisiKapsar = d.bitisMs !== null && m.closeTime >= d.bitisMs
    if (!girisiKapsar) {
      if (slOtesi(m.open)) { kat(m.open); return bitti('SL', m.open, m, 'acilis', m.openTime) }
      if (tpOtesi(m.open)) { kat(m.open); return bitti('TP', d.tp, m, 'seviye', m.openTime) }
    }
    if (girisiKapsar || bitisiKapsar || (slDegdi && tpDegdi)) {
      // sıra mumda yok → işlem kaydı gerekir; verilmediyse VOID (tahmin yok)
      if (slDegdi || tpDegdi) return bos(girisiKapsar ? 'giris-anini-kapsayan-mum' : bitisiKapsar ? 'sure-anini-kapsayan-mum' : 'ayni-mumda-tp-ve-sl', m)
      tamUc(m)
      continue
    }
    // KARAR 42 b: seviyeye değen mum işlem kaydı ister; verilmediyse VOID "veri yok" (seviyeden tahmin yok).
    if (slDegdi || tpDegdi) return bos('seviyeye-degen-mum', m)
    tamUc(m)
  }
  return { cikis: null, zirve, izUc, yaklasik }
}

/**
 * TS-1 sorar: bu kapanmış mum açık tur için işlem kaydı (aggTrades) ister mi?
 * Mumda ilgili seviyeye (TP/SL; işaret penceresinde başlangıç) dokunuş varsa
 * evet — doğru sıra ve dolum fiyatı yalnız işlem kaydındadır. Bırakılan hareket
 * yalnız gösterim değeri taşır → hayır.
 */
export function tpSlIslemKaydiGerekir(d: TpSlDurumu, m: Mum): boolean {
  if (d.faz === 'birak') return false
  if (d.faz === 'isaret') return d.yon > 0 ? m.low <= d.isaret.origin : m.high >= d.isaret.origin
  // S-P12-2: ŞİMDİ KAPAT isteği varsa istek anını kapsayan / izleyen mum da işlem kaydı ister («ilk işlem» yalnız orada).
  if (d.kapatIstegiMs != null && m.closeTime >= d.kapatIstegiMs && m.closeTime > d.girisMs) return true
  return (d.yon > 0 ? m.low <= d.sl || m.high >= d.tp : m.high >= d.sl || m.low <= d.tp) && m.closeTime > d.girisMs
}

function dolum(zamanMs: number, fiyat: number, adet: number, alis: boolean, fee: number, kaynak: string): KalipDolumu {
  return { zamanMs, fiyat, adet, yon: alis ? 'BUY' : 'SELL', ucretP1x: dolumUcretiP1x(fiyat, adet, fee), kaynak }
}

function voidAdimi(d: TpSlDurumu, zirve: number, yaklasik: boolean, neden: string, k: Mum): KalipAdimi<TpSlDurumu> {
  return {
    durum: 'VOID', dolumlar: [], durumVerisi: { ...d, zirve, yaklasik },
    sonuc: { void: 'veri yok', neden, kanitMs: k.openTime, kanitKaynagi: kanitKaynagi(k), ders: d.ders },
  }
}

// ─── P05 KAYIT (pilot `close()` alanları) ───────────────────────────────────

const kirp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function p05Kaydi(s: DersSabitleri, iz: P05Izi | null, isaret: P05Isareti, zirve: number, sonucMs: number) {
  const IV_MS = KLINE_ARALIK_MS['15m']
  const d = isaret.dir
  const mv = d * (zirve - isaret.origin)
  const r: Record<string, unknown> = {
    sembol: isaret.sembol, dir: d, th: isaret.th, atr: isaret.atr, origin: isaret.origin, originT: isaret.originT,
    flagT: isaret.flagT, flagP: isaret.flagP, peak: zirve, exitT: sonucMs,
    flagPct: mv > 0 ? kirp((100 * d * (isaret.flagP - isaret.origin)) / mv, 0, 100) : null,
  }
  if (iz) {
    const stopATR = Math.abs(iz.decP - isaret.origin) / isaret.atr
    // "İşaretin ötesi" = girişin İŞARET FİYATINDAN uzaklığı (ders JSON P05 `nasilCalisir`
    // "entry < 0.5×ATR past the flag" · `sonucCumleleri.isaretOtesi`). Pilot :425 eşikten
    // ölçüyordu (stopATR − TH): pilot işareti tik tik eşiği geçtiği anda verdiği için orada
    // ikisi çakışır; sunucu işareti mum kapanışında verir, işaret fiyatı eşiğin ötesinde
    // olabilir → eşikten ölçmek işarette giren oyuncuyu "kovalıyor" sayardı. KARAR 10:
    // metin değil kalıp düzelir. Vektörde pilotun değeri ayrı alan (`kayit` ↔ `kayitMetin`).
    const pastATR = Math.max(0, (d * (iz.decP - isaret.flagP)) / isaret.atr)
    Object.assign(r, {
      decT: iz.decT, decP: iz.decP, delayS: (iz.decT - isaret.flagT) / 1000,
      delayC: Math.floor(iz.decT / IV_MS) - Math.floor(isaret.flagT / IV_MS),
      pct: mv > 0 ? kirp((100 * d * (iz.decP - isaret.origin)) / mv, 0, 100) : null,
      stopATR, pastATR,
      chase: pastATR >= sayiSabiti(s, 'CHASE'),
    })
  }
  return r
}

// ─── KALIP ──────────────────────────────────────────────────────────────────

function pozisyonKapat(s: DersSabitleri, tur: TurGorunumu<TpSlKarari, TpSlDurumu>, d: PozisyonDurumu, c: Cikis, zirve: number, yaklasik: boolean): KalipAdimi<TpSlDurumu> {
  const FEE = sayiSabiti(s, 'FEE')
  const cikisDolumu = dolum(c.zamanMs, c.fiyat, d.adet, d.yon < 0, FEE, kanitKaynagi(c.kanit))
  const girisUcreti = tur.dolumlar.reduce((a, x) => a + x.ucretP1x, 0)
  const sonDurum: PozisyonDurumu = { ...d, zirve, yaklasik }
  const ortak = { cikis: c.fiyat, cikisNedeni: c.neden, cikisKaynagi: kanitKaynagi(c.kanit), cikisFiyatiKurali: c.kural, yaklasik, cikisMs: c.zamanMs }
  if (d.ders === 'P11') {
    // Pilot `close`/`settle`: P01 kapanışı + mum (`iv`) + turun gerçek ödediği ücret ÷ RISK + stop mesafesi % (defter sütunları).
    const k = tur.karar as P11Karari
    const k1 = p01Kapanis(s, { qty: d.adet, entry: d.giris }, c.fiyat)
    const netP1x = isaretliP1x(k1.net)
    const pl = p11Plani(s, d.giris, d.atr, k.slAtr)
    const ucretP1x = girisUcreti + cikisDolumu.ucretP1x
    return {
      durum: 'KAPANDI', dolumlar: [cikisDolumu], durumVerisi: sonDurum, netP1x,
      sonuc: {
        ...ortak, ders: 'P11', res: c.neden, entry: d.giris, atr: d.atr, a: pl.a, b: pl.b, tp: d.tp, sl: d.sl, qty: d.adet,
        brutP1x: netP1x + ucretP1x, ucretP1x,
        nTpP1x: isaretliP1x(pl.nTp), nSlP1x: isaretliP1x(pl.nSl), rrG: pl.rrG, rrN: pl.rrN, basaBas: basaBas(FEE, d.giris, 1, d.atr), t0: d.girisMs, t1: c.zamanMs,
        sureS: (c.zamanMs - d.girisMs) / 1000,
        iv: k.iv, ucretOrani: ucretP1x / dolardanP1x(sayiSabiti(s, 'RISK')), stopYuzde: ((d.giris - d.sl) / d.giris) * 100,
      },
    }
  }
  if (d.ders === 'P12') {
    // Pilot `close`/`settle`: P01 kapanışı; tutma = t1 − t0 (sunucu kaydı). HAND → istek anı + izlenecek seviyeler, izleme kaydı
    // AYNI adımda (`izlemeAc`; motor KAPANDI yazımıyla aynı işlemde açar — P12-PLAN S-P12-2 (g)). TP/SL kapanışında izleme yok.
    const k1 = p01Kapanis(s, { qty: d.adet, entry: d.giris }, c.fiyat)
    const netP1x = isaretliP1x(k1.net)
    const pl = p12Plani(s, d.giris, d.atr)
    const ucretP1x = girisUcreti + cikisDolumu.ucretP1x
    const elle = c.neden === 'HAND'
    return {
      durum: 'KAPANDI', dolumlar: [cikisDolumu], durumVerisi: sonDurum, netP1x,
      sonuc: {
        ...ortak, ders: 'P12', res: c.neden, entry: d.giris, atr: d.atr, a: pl.a, b: pl.b, tp: d.tp, sl: d.sl, qty: d.adet,
        brutP1x: netP1x + ucretP1x, ucretP1x,
        nTpP1x: isaretliP1x(pl.nTp), nSlP1x: isaretliP1x(pl.nSl), rrG: pl.rrG, rrN: pl.rrN, basaBas: basaBas(FEE, d.giris, 1, d.atr), t0: d.girisMs, t1: c.zamanMs,
        sureS: (c.zamanMs - d.girisMs) / 1000,
        ...(elle ? { kapatIstegiMs: d.kapatIstegiMs!, izleme: { tp: d.tp, sl: d.sl } } : {}),
      },
      ...(elle ? { izlemeAc: { tp: d.tp, sl: d.sl, t1Ms: c.zamanMs } } : {}),
    }
  }
  if (d.ders === 'P01') {
    const k = p01Kapanis(s, { qty: d.adet, entry: d.giris }, c.fiyat)
    const netP1x = isaretliP1x(k.net)
    const pl = p01Plani(s, d.giris, d.atr, (tur.karar as P01Karari).tpAtr, (tur.karar as P01Karari).slAtr)
    const be = basaBas(FEE, d.giris, 1, d.atr)
    return {
      durum: 'KAPANDI', dolumlar: [cikisDolumu], durumVerisi: sonDurum, netP1x,
      sonuc: {
        ...ortak, ders: 'P01', res: c.neden, entry: d.giris, atr: d.atr, a: pl.a, b: pl.b, tp: d.tp, sl: d.sl, qty: d.adet,
        brutP1x: netP1x + girisUcreti + cikisDolumu.ucretP1x, ucretP1x: girisUcreti + cikisDolumu.ucretP1x,
        nTpP1x: isaretliP1x(pl.nTp), nSlP1x: isaretliP1x(pl.nSl), rrG: pl.rrG, rrN: pl.rrN, basaBas: be, t0: d.girisMs, t1: c.zamanMs,
        // Blok 534-d3 (K2): pilot defter SÜRE sütunu `mmss(r.t1-r.t0)` (P01-T024:697) — fark sunucuda, istemci çıkarmaz.
        sureS: (c.zamanMs - d.girisMs) / 1000,
      },
    }
  }
  const iz = d.p05!
  const h = p05Hesap(s, { dir: d.yon, qty: d.adet, entry: d.giris, stop: d.sl, exit: c.fiyat })
  const netP1x = isaretliP1x(h.net!)
  const reason = c.neden === 'TP' ? 'target' : c.neden === 'SL' ? 'stop' : 'time'
  return {
    durum: 'KAPANDI', dolumlar: [cikisDolumu], durumVerisi: sonDurum, netP1x,
    sonuc: {
      ...ortak, ...p05Kaydi(s, iz, iz.isaret, zirve, c.zamanMs), ders: 'P05', mode: 'enter', reason, exitP: c.fiyat,
      sl: d.sl, tp: d.tp, qty: d.adet, riskP1x: isaretliP1x(h.risk), riskGrossP1x: isaretliP1x(h.riskGross), R: h.R,
      brutP1x: netP1x + girisUcreti + cikisDolumu.ucretP1x, ucretP1x: girisUcreti + cikisDolumu.ucretP1x,
      basaBas: basaBas(sayiSabiti(s, 'FEE'), d.giris, d.yon, iz.isaret.atr),
    },
  }
}

/**
 * P12 ŞİMDİ KAPAT (§3 «Elle kapatma kararının kapıları» 8; kapılar 1–7 motorda): iç karar `.strict()` `{islem:'kapat'}` dışı → 400 ·
 * istek zaten var → tur DEĞİŞMEZ (ilk dokunuşun anı kalır; 200) · yoksa `kapatIstegiMs = simdiMs` (motorun karar anı; P12'de kilit
 * içinde, `kararAniKilitte`). Dolum BURADA YAZILMAZ (dolumlar boş; `pozisyonuYurut` istekten sonraki ilk işlemden yazar).
 */
function p12KapatKarari(d: TpSlDurumu, karar: unknown, simdiMs: number): KalipAdimi<TpSlDurumu> {
  if (!P12KapatKarariSemasi.safeParse(karar).success) gecersiz('P12 decision: { islem: "kapat" } only')
  if (d.faz !== 'pozisyon') throw new RangeError('train: P12 turu pozisyon fazında açılır')
  if (d.kapatIstegiMs != null) return { durum: 'ACIK', dolumlar: [], durumVerisi: d }
  return { durum: 'ACIK', dolumlar: [], durumVerisi: { ...d, kapatIstegiMs: simdiMs } }
}

export const tpSlKalibi: TrainKalibi<TpSlKarari, TpSlDurumu> = {
  id: 'tp-sl-tur',
  canliFiyatGerekir: true,

  dogrula(s, karar) {
    const r = TpSlKarariSemasi.safeParse(karar)
    if (!r.success) gecersiz('tp-sl-tur decision is invalid', { alanlar: r.error.issues.map((i) => i.path.join('.')) })
    const k = r.data
    if (k.ders === 'P11') {
      if (!p11Ivleri(s).includes(k.iv) || k.atrAraligi !== k.iv) gecersiz('P11 candle is not in the lesson', { neden: 'LISTE_DISI', iv: k.iv })
      if (!stopIzgaradaMi(s, k.slAtr)) gecersiz('P11 slAtr outside the slider', { neden: 'IZGARA_DISI', slAtr: k.slAtr })
      if (Math.abs(k.tpAtr - sayiSabiti(s, 'TP_KAT') * k.slAtr) > 1e-9) gecersiz('P11 TP is TP_KAT × stop', { tpAtr: k.tpAtr })
      return k
    }
    if (k.ders === 'P12') {
      const kat = p12Katlari(s)
      if (k.atrAraligi !== metinSabiti(s, 'IV')) gecersiz('P12 ATR candle is the lesson candle', { atrAraligi: k.atrAraligi })
      if (Math.abs(k.slAtr - kat.slAtr) > 1e-9 || Math.abs(k.tpAtr - kat.tpAtr) > 1e-9) gecersiz('P12 stop and TP are lesson constants', { tpAtr: k.tpAtr, slAtr: k.slAtr })
      return k
    }
    if (k.ders === 'P01') {
      if (!izgaradaMi(s, k.tpAtr) || !izgaradaMi(s, k.slAtr)) gecersiz('P01 TP/SL outside the slider')
    } else {
      const SYMS = metinSabiti(s, 'SYMS').split(',')
      const i = k.isaret
      if (!SYMS.includes(i.sembol)) gecersiz('P05 symbol is not in the lesson', { sembol: i.sembol })
      if (i.th !== sayiSabiti(s, 'TH')) gecersiz('P05 threshold is a lesson constant', { th: i.th })
      if (!(i.dir * (i.flagP - i.origin) > 0)) gecersiz('P05 flag price must be past its start')
    }
    return k
  },

  ac(s, karar, canli): KalipAcilisi<TpSlDurumu> {
    if (karar.ders === 'P05') {
      const i = karar.isaret
      return {
        durum: 'BEKLIYOR', sembol: i.sembol, aralik: TP_SL_IZLEME_ARALIGI, dolumlar: [],
        durumVerisi: { faz: 'isaret', ders: 'P05', sembol: i.sembol, yon: i.dir, atr: i.atr, yaklasik: false, isaret: i, zirve: i.zirve, izUc: i.flagP },
      }
    }
    const sembol = metinSabiti(s, 'SEMBOL')
    if (!canli || canli.sembol !== sembol) throw new TrainHatasi('MARKET_OFFLINE', `Live ${sembol} price is required`)
    if (karar.ders === 'P12') {
      // P12-PLAN S-P12-2 (m): izleme aralığı `'1s'` (P11 d2 Y2 ile aynı; kopuş tavanı P01 ile aynı). İstek yok (`kapatIstegiMs` null).
      const p = p12Plani(s, canli.fiyat, karar.atr)
      return {
        durum: 'ACIK', sembol, aralik: TP_SL_IZLEME_ARALIGI,
        dolumlar: [dolum(canli.zamanMs, canli.fiyat, p.qty, true, sayiSabiti(s, 'FEE'), 'canli-1s')],
        durumVerisi: { faz: 'pozisyon', ders: 'P12', sembol, yon: 1, atr: karar.atr, yaklasik: false, girisMs: canli.zamanMs, giris: canli.fiyat, tp: p.tp, sl: p.sl, adet: p.qty, bitisMs: null, zirve: canli.fiyat, kapatIstegiMs: null },
      }
    }
    if (karar.ders === 'P11') {
      // d2 Y2: izleme aralığı `'1s'` sabit (kopuş tavanı P01 ile aynı); seçili `iv` yalnız ATR'de (`atrAraligi`).
      const p = p11Plani(s, canli.fiyat, karar.atr, karar.slAtr)
      return {
        durum: 'ACIK', sembol, aralik: TP_SL_IZLEME_ARALIGI,
        dolumlar: [dolum(canli.zamanMs, canli.fiyat, p.qty, true, sayiSabiti(s, 'FEE'), 'canli-1s')],
        durumVerisi: { faz: 'pozisyon', ders: 'P11', sembol, yon: 1, atr: karar.atr, yaklasik: false, girisMs: canli.zamanMs, giris: canli.fiyat, tp: p.tp, sl: p.sl, adet: p.qty, bitisMs: null, zirve: canli.fiyat },
      }
    }
    const pl = p01Plani(s, canli.fiyat, karar.atr, karar.tpAtr, karar.slAtr)
    return {
      durum: 'ACIK', sembol, aralik: TP_SL_IZLEME_ARALIGI,
      dolumlar: [dolum(canli.zamanMs, canli.fiyat, pl.qty, true, sayiSabiti(s, 'FEE'), 'canli-1s')],
      durumVerisi: { faz: 'pozisyon', ders: 'P01', sembol, yon: 1, atr: karar.atr, yaklasik: false, girisMs: canli.zamanMs, giris: canli.fiyat, tp: pl.tp, sl: pl.sl, adet: pl.qty, bitisMs: null, zirve: canli.fiyat },
    }
  },

  ilerlet(s, tur, kanit): KalipAdimi<TpSlDurumu> {
    const d = tur.durumVerisi
    if (d.faz === 'pozisyon') {
      const r = pozisyonuYurut(d, kanit)
      if (r.voidNeden) return voidAdimi(d, r.zirve, r.yaklasik, r.voidNeden, r.voidKanit!)
      if (!r.cikis) return { durum: 'ACIK', dolumlar: [], durumVerisi: { ...d, zirve: r.zirve, izUc: r.izUc, yaklasik: r.yaklasik } }
      return pozisyonKapat(s, tur, d, r.cikis, r.zirve, r.yaklasik)
    }
    if (d.faz === 'birak') {
      // bırakılan hareket: süre dolana dek izlenir, işlem yok (net 0). `enIyi` =
      // karardan beri lehteki en iyi fiyat (pilot `best`); zirve başlangıçtan.
      const y = d.yon
      let enIyi = d.enIyi
      let zirve = d.zirve
      let izUc = d.izUc
      let yaklasik = d.yaklasik
      const zirveyeKat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f); izUc = izUcuKat(y, izUc, f) }
      const enIyiyeKat = (f: number) => { enIyi = y > 0 ? Math.max(enIyi, f) : Math.min(enIyi, f) }
      const kapat = (fiyat: number, k: Mum, zamanMs: number): KalipAdimi<TpSlDurumu> => ({
        durum: 'KAPANDI', dolumlar: [], netP1x: 0, durumVerisi: { ...d, enIyi, zirve, yaklasik },
        sonuc: {
          ...p05Kaydi(s, d.p05, d.p05.isaret, zirve, zamanMs), ders: 'P05', mode: 'pass', reason: 'time', exitP: fiyat,
          after: (y * (enIyi - d.giris)) / d.atr, endATR: (y * (fiyat - d.giris)) / d.atr,
          yaklasik, cikisKaynagi: kanitKaynagi(k), cikisFiyatiKurali: ornekMi(k) ? 'ornek' : 'acilis', cikisMs: zamanMs,
        },
      })
      for (const k of kanitSirala(kanit)) {
        if (ornekMi(k)) {
          const t = k.openTime
          if (t <= d.p05.isaret.flagT) continue
          zirveyeKat(k.close)
          if (t <= d.girisMs) continue
          enIyiyeKat(k.close)
          if (t >= d.bitisMs) return kapat(k.close, k, t)
          continue
        }
        const m = k
        const uc = y > 0 ? m.high : m.low
        if (m.closeTime <= d.p05.isaret.flagT) continue
        if (m.closeTime <= d.girisMs) { zirveyeKat(uc); continue }
        if (m.openTime >= d.bitisMs) { zirveyeKat(m.open); enIyiyeKat(m.open); return kapat(m.open, m, m.openTime) }
        zirveyeKat(uc)
        const girisiKapsar = m.openTime <= d.girisMs
        if (girisiKapsar || m.closeTime >= d.bitisMs) {
          // kısmi mumun ucu karar öncesinde / süre sonrasında olabilir: yalnız kesin fiyat
          if (y * (uc - enIyi) > 0) yaklasik = true
          enIyiyeKat(girisiKapsar ? m.close : m.open)
          continue
        }
        enIyiyeKat(uc)
      }
      return { durum: 'ACIK', dolumlar: [], durumVerisi: { ...d, enIyi, zirve, izUc, yaklasik } }
    }
    // işaret: karar penceresi (oyuncu yoksa karar yok → KACIRILDI_GECERLI, seriye sayılmaz)
    const i = d.isaret
    const sonMs = i.flagT + sayiSabiti(s, 'FLAG_MS')
    const y = i.dir
    const geriMi = (f: number) => otesinde(f, i.origin, (-y) as Yon)
    let zirve = d.zirve
    let izUc = d.izUc
    let yaklasik = d.yaklasik
    const zirveyeKat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f); izUc = izUcuKat(y, izUc, f) }
    // KARAR 42 d: pencere içinde görüldüyse HATA, görülmediyse GEÇERLİ (P02 `kacirmaTuru` kalıbı).
    const goruldu = (tur.karar as P05Karari).gorulduMs
    const kacirmaTuru = goruldu != null && goruldu < sonMs ? 'KACIRILDI_HATA' : 'KACIRILDI_GECERLI'
    const kacirildi = (alt: 'back' | 'expired', zamanMs: number, exitP: number | null, k: Mum | null, kural: CikisKurali | null): KalipAdimi<TpSlDurumu> => ({
      durum: kacirmaTuru, dolumlar: [], durumVerisi: { ...d, zirve, yaklasik },
      sonuc: { ...p05Kaydi(s, null, i, zirve, zamanMs), ders: 'P05', mode: 'missed', reason: alt, exitP, yaklasik, cikisKaynagi: k ? kanitKaynagi(k) : null, cikisFiyatiKurali: kural, cikisMs: zamanMs, kacirma: kacirmaTuru === 'KACIRILDI_HATA' ? 'hata' : 'gecerli', gorulduMs: goruldu ?? null },
    })
    for (const k of kanitSirala(kanit)) {
      if (ornekMi(k)) {
        const t = k.openTime
        if (t <= i.flagT) continue
        zirveyeKat(k.close)
        if (geriMi(k.close)) return kacirildi('back', t, k.close, k, 'ornek')
        if (t >= sonMs) return kacirildi('expired', sonMs, null, null, null)
        continue
      }
      const m = k
      if (m.closeTime <= i.flagT) continue
      if (m.openTime >= sonMs) {
        zirveyeKat(m.open)
        return geriMi(m.open) ? kacirildi('back', m.openTime, m.open, m, 'acilis') : kacirildi('expired', sonMs, null, null, null)
      }
      const degdi = y > 0 ? m.low <= i.origin : m.high >= i.origin
      const basiKapsar = m.openTime <= i.flagT
      const sonuKapsar = m.closeTime >= sonMs
      if (!basiKapsar && geriMi(m.open)) { zirveyeKat(m.open); return kacirildi('back', m.openTime, m.open, m, 'acilis') }
      zirveyeKat(y > 0 ? m.high : m.low)
      if (basiKapsar || sonuKapsar) {
        if (degdi) return voidAdimi(d, zirve, yaklasik, basiKapsar ? 'isaret-anini-kapsayan-mum' : 'pencere-sonunu-kapsayan-mum', m)
        if (sonuKapsar) return kacirildi('expired', sonMs, null, null, null)
        continue
      }
      if (degdi) return voidAdimi(d, zirve, yaklasik, 'seviyeye-degen-mum', m) // KARAR 42 b: "geri" kanıtı yalnız işlem kaydı
      if (m.closeTime >= sonMs - 1) return kacirildi('expired', sonMs, null, null, null)
    }
    return { durum: 'BEKLIYOR', dolumlar: [], durumVerisi: { ...d, zirve, izUc, yaklasik } }
  },

  kararVer(s, tur, karar, canli, simdiMs): KalipAdimi<TpSlDurumu> {
    const d = tur.durumVerisi
    if (d.ders === 'P12') return p12KapatKarari(d, karar, simdiMs)
    if (d.ders === 'P11') gecersiz('P11 rounds take no in-round decision (the ticket is locked)')
    if (d.ders !== 'P05') gecersiz('P01 rounds take no in-round decision (the ticket is locked)')
    if (d.faz !== 'isaret') throw new TrainHatasi('WINDOW_CLOSED', 'Decision already made', { faz: d.faz })
    const k = P05OyuncuKarariSemasi.safeParse(karar)
    if (!k.success) gecersiz('P05 decision: { secim: "gir" | "birak" }')
    const i = d.isaret
    if (simdiMs - i.flagT >= sayiSabiti(s, 'FLAG_MS')) throw new TrainHatasi('WINDOW_CLOSED', 'Decision window closed', { neden: 'expired' })
    if (!canli || canli.sembol !== i.sembol) throw new TrainHatasi('MARKET_OFFLINE', `Live ${i.sembol} price is required`)
    const p = canli.fiyat
    if (i.dir * (p - i.origin) <= 0) throw new TrainHatasi('WINDOW_CLOSED', 'Price is back at the start of the move', { neden: 'back' })
    const iz: P05Izi = { isaret: i, decT: simdiMs, decP: p }
    const zirve = i.dir > 0 ? Math.max(d.zirve, p) : Math.min(d.zirve, p)
    const izUc = izUcuKat(i.dir, d.izUc, p)
    const bitisMs = simdiMs + sayiSabiti(s, 'ROUND_MS')
    if (k.data.secim === 'birak') {
      return { durum: 'ACIK', dolumlar: [], durumVerisi: { faz: 'birak', ders: 'P05', sembol: i.sembol, yon: i.dir, atr: i.atr, yaklasik: d.yaklasik, girisMs: canli.zamanMs, giris: p, bitisMs, enIyi: p, zirve, izUc, p05: iz } }
    }
    // Hedef = giriş ± HEDEF_ORAN × |giriş − başlangıç| (ders sabiti, 1:1 — EP5KAEQE; TS-K: koda gömülü değil)
    const dist = Math.abs(p - i.origin) * sayiSabiti(s, 'HEDEF_ORAN')
    const qty = sayiSabiti(s, 'SIZE') / p
    return {
      durum: 'ACIK',
      dolumlar: [dolum(canli.zamanMs, p, qty, i.dir > 0, sayiSabiti(s, 'FEE'), 'canli-1s')],
      durumVerisi: { faz: 'pozisyon', ders: 'P05', sembol: i.sembol, yon: i.dir, atr: i.atr, yaklasik: d.yaklasik, girisMs: canli.zamanMs, giris: p, tp: p + i.dir * dist, sl: i.origin, adet: qty, bitisMs, zirve, izUc, p05: iz },
    }
  },
}

// ─── KARNE (pilot `stats`) ──────────────────────────────────────────────────

export interface TpSlTurOzeti { durum: string; oyuncuKarari: boolean; netP1x: number | null; sonuc: Record<string, unknown> | null }

type KarneSatiri = Record<string, unknown> & { pnl: number }
const satir = (t: TpSlTurOzeti): KarneSatiri => ({ ...t.sonuc!, pnl: t.netP1x! })
const ort = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const top = (a: number[]) => a.reduce((x, y) => x + y, 0)
const sayi = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * P01 karnesi (pilot `stats(r)`): yalnız KAPANDI turlar, hepsi NET. Para P1X
 * (Σ tur netP1x = defter); ortalamalar P1X ondalıklı. Kazanılan tur = net > 0
 * (`EP27B521`); başa baş isabeti = −SLnet ÷ (TPnet − SLnet).
 */
export function p01Karne(turlar: readonly TpSlTurOzeti[]) {
  const r = turlar.filter((t) => t.durum === 'KAPANDI' && t.sonuc && t.netP1x !== null).map(satir)
  const n = r.length
  const TP = r.filter((x) => x.res === 'TP')
  const SL = r.filter((x) => x.res === 'SL')
  const w = r.filter((x) => x.pnl > 0).length
  const aw = ort(TP.map((x) => x.pnl))
  const al = ort(SL.map((x) => x.pnl))
  const eW = aw ?? ort(r.map((x) => sayi(x.nTpP1x)))
  const eL = al ?? ort(r.map((x) => sayi(x.nSlP1x)))
  let be: number | null = null
  let beNo = false
  if (eW !== null && eL !== null) { if (eW > 0) be = -eL / (eW - eL); else beNo = true }
  const bes = r.map((x) => x.basaBas as { d: number; p: number; x: number | null })
  return {
    n, w, l: n - w, tp: TP.length, sl: SL.length,
    netP1x: top(r.map((x) => x.pnl)), brutP1x: top(r.map((x) => sayi(x.brutP1x))), ucretP1x: top(r.map((x) => sayi(x.ucretP1x))),
    aw, al, be, beNo, hr: n ? TP.length / n : null,
    atrAvg: ort(r.map((x) => sayi(x.atr))), rr: ort(r.map((x) => sayi(x.rrG))), rrN: ort(r.map((x) => sayi(x.rrN))),
    beAvg: n ? { d: top(bes.map((b) => b.d)) / n, p: top(bes.map((b) => b.p)) / n, x: top(bes.map((b) => b.x ?? 0)) / n } : null,
    yaklasik: r.filter((x) => x.yaklasik === true).length,
  }
}

/**
 * P11 karnesi (pilot `stats(r)` :517-526): yalnız KAPANDI turlar, hepsi NET. `kayip` = brüt > 0 ∧ net < 0 (ÜCRETLE EKSİYE
 * DÖNEN TP; net tam 0 kayıp değil). Pay = turun gerçek ödediği ücret ÷ RISK (`sonuc.ucretOrani`). `ort` tüm turların,
 * `ort1m`/`ort15m` o mumla kapanan turların ortalaması (+ adet); `enDar` en büyük pay, `enGenis` en küçük pay. VOID sayılır,
 * tur sayısına girmez. `turlar[]` = defter satırları, kapanış sırasıyla (`g.turlar` sefer sırası).
 */
export function p11Karne(turlar: readonly TpSlTurOzeti[]) {
  const r = turlar.filter((t) => t.durum === 'KAPANDI' && t.sonuc && t.netP1x !== null).map(satir)
  const n = r.length
  const pay = (x: KarneSatiri) => sayi(x.ucretOrani)
  const mum = (iv: string) => r.filter((x) => x.iv === iv)
  const paylar = r.map(pay)
  return {
    n, tp: r.filter((x) => x.res === 'TP').length, sl: r.filter((x) => x.res !== 'TP').length,
    kayip: r.filter((x) => sayi(x.brutP1x) > 0 && x.pnl < 0).length,
    brutP1x: top(r.map((x) => sayi(x.brutP1x))), ucretP1x: top(r.map((x) => sayi(x.ucretP1x))), netP1x: top(r.map((x) => x.pnl)),
    ort: ort(paylar), ort1m: ort(mum('1m').map(pay)), n1m: mum('1m').length, ort15m: ort(mum('15m').map(pay)), n15m: mum('15m').length,
    enDar: n ? Math.max(...paylar) : null, enGenis: n ? Math.min(...paylar) : null,
    void: turlar.filter((t) => t.durum === 'VOID').length,
    turlar: r.map((x, i) => ({ i: i + 1, iv: x.iv, stopYuzde: sayi(x.stopYuzde), ucretOrani: pay(x), res: x.res, brutP1x: sayi(x.brutP1x), netP1x: x.pnl, sureS: sayi(x.sureS) })),
  }
}

/** S-P12-2 · karnenin gördüğü izleme (`KarneGirdisi.izlemeler`'in saf alt kümesi; tura `t1Ms` = turun `sonuc.t1`'i ile bağlanır). */
export interface P12KarneIzlemesi { t1Ms: number; sonra: 'TP' | 'SL' | 'VOID' | null; sonraMs: number | null }

/**
 * P12 karnesi = «Kayıp aynası» (pilot `stats(r)` :495-503, NOT-5 + DÜZELT-1 ile): yalnız KAPANDI turlar, hepsi NET. Kazanç net > 0,
 * kayıp net ≤ 0 (net tam 0 kayıp). Tutma = t1 − t0 (ms, sunucu kaydı); `hw`/`hl` taraf ortalaması, taraf yoksa null. `oran` = hl ÷ hw
 * yalnız `hw > 0 ∧ hl != null`. Elle (HAND) turların sonrası izleme kaydından (E1): `*Tp`/`*Sl` çözülen izlemeden, `*Bitti` TP ya da
 * SL ile çözülen, `*Izleniyor` = `sonra` null, `*Void` ayrı (paydaya girmez). `sonra` yalnız HAND turda anlamlı (öteki turda null,
 * «—» `res`'ten türer, d1 K4). `kalan` = N − n. `puan` YOK (d1 K3). VOID tur sayılır, tur sayısına girmez.
 */
export function p12Karne(s: DersSabitleri, turlar: readonly TpSlTurOzeti[], izlemeler: readonly P12KarneIzlemesi[]) {
  const r = turlar.filter((t) => t.durum === 'KAPANDI' && t.sonuc && t.netP1x !== null).map(satir)
  const n = r.length
  const izi = (x: KarneSatiri): P12KarneIzlemesi | null => {
    if (x.res !== 'HAND') return null
    const z = izlemeler.find((y) => y.t1Ms === x.t1)
    if (!z) throw new RangeError(`train: P12 HAND turunun izlemesi yok (t1 ${String(x.t1)})`) // KAPANDI + izleme aynı işlemde (S-P12-0)
    return z
  }
  const satirlar = r.map((x) => ({ x, tutma: sayi(x.t1) - sayi(x.t0), z: izi(x) }))
  type S = (typeof satirlar)[number]
  const W = satirlar.filter((y) => y.x.pnl > 0)
  const L = satirlar.filter((y) => y.x.pnl <= 0)
  const H = satirlar.filter((y) => y.x.res === 'HAND')
  const HW = H.filter((y) => y.x.pnl > 0)
  const HL = H.filter((y) => y.x.pnl <= 0)
  const hw = ort(W.map((y) => y.tutma))
  const hl = ort(L.map((y) => y.tutma))
  const say = (a: S[], f: (y: S) => boolean) => a.filter(f).length
  const sonra = (y: S) => y.z?.sonra ?? null
  const bitti = (y: S) => sonra(y) === 'TP' || sonra(y) === 'SL'
  const sonEl = H.length ? H[H.length - 1]! : null
  const sira = (y: S) => satirlar.indexOf(y) + 1
  return {
    n, w: W.length, l: L.length, hw, hl, oran: hw !== null && hw > 0 && hl !== null ? hl / hw : null,
    h: H.length, hwN: HW.length, hlN: HL.length,
    hwTp: say(HW, (y) => sonra(y) === 'TP'), hwBitti: say(HW, bitti), hwIzleniyor: say(HW, (y) => sonra(y) === null), hwVoid: say(HW, (y) => sonra(y) === 'VOID'),
    hlSl: say(HL, (y) => sonra(y) === 'SL'), hlBitti: say(HL, bitti), hlIzleniyor: say(HL, (y) => sonra(y) === null), hlVoid: say(HL, (y) => sonra(y) === 'VOID'),
    izleniyor: say(H, (y) => sonra(y) === null),
    brutP1x: top(r.map((x) => sayi(x.brutP1x))), ucretP1x: top(r.map((x) => sayi(x.ucretP1x))), netP1x: top(r.map((x) => x.pnl)),
    void: turlar.filter((t) => t.durum === 'VOID').length,
    kalan: Math.max(0, sayiSabiti(s, 'N') - n),
    turlar: satirlar.map((y, i) => ({ i: i + 1, res: y.x.res, sureS: sayi(y.x.sureS), netP1x: y.x.pnl, sonra: sonra(y), sonraMs: y.z?.sonraMs ?? null })),
    sonTur: sonEl
      ? { i: sira(sonEl), res: sonEl.x.res, cikis: sayi(sonEl.x.cikis), tp: sayi(sonEl.x.tp), sl: sayi(sonEl.x.sl), sonra: sonra(sonEl), sonraMs: sonEl.z?.sonraMs ?? null }
      : null,
  }
}

/** P05 karnesi (pilot `stats(list)`): yalnız GİRİŞLER; kovalama = pastATR (işaret fiyatından) ≥ CHASE (giriş anında bilinen ölçü). */
export function p05Karne(s: DersSabitleri, turlar: readonly TpSlTurOzeti[]) {
  const CHASE = sayiSabiti(s, 'CHASE')
  const e = turlar.filter((t) => t.durum === 'KAPANDI' && t.sonuc?.mode === 'enter' && t.netP1x !== null).map(satir)
  const grp = (a: KarneSatiri[]) => ({ n: a.length, win: a.filter((x) => x.pnl > 0).length, R: ort(a.map((x) => sayi(x.R))), stop: ort(a.map((x) => sayi(x.stopATR))) })
  return {
    n: e.length, past: ort(e.map((x) => sayi(x.pastATR))), delay: ort(e.map((x) => sayi(x.delayS))), stop: ort(e.map((x) => sayi(x.stopATR))),
    ucretP1x: top(e.map((x) => sayi(x.ucretP1x))), netP1x: top(e.map((x) => x.pnl)),
    // Blok 533 (DENETIM-KAYIP P05 #30, pilot kare 5 GROSS · BREAK-EVEN · AVG): brüt toplam + başa baş ortalaması.
    brutP1x: top(e.map((x) => sayi(x.brutP1x))),
    basaBas: e.length ? { d: ort(e.map((x) => sayi((x.basaBas as { d?: unknown } | undefined)?.d))), p: ort(e.map((x) => sayi((x.basaBas as { p?: unknown } | undefined)?.p))), x: ort(e.map((x) => sayi((x.basaBas as { x?: unknown } | undefined)?.x))) } : null,
    feeR: ort(e.map((x) => (sayi(x.riskP1x) > 0 ? sayi(x.ucretP1x) / sayi(x.riskP1x) : 0))),
    early: grp(e.filter((x) => sayi(x.pastATR) < CHASE)), late: grp(e.filter((x) => sayi(x.pastATR) >= CHASE)),
    kararlar: turlar.filter((t) => t.durum === 'KAPANDI' && t.oyuncuKarari).length,
    cumleHazir: e.length >= sayiSabiti(s, 'NEED'),
  }
}

// ─── UÇ İŞLEYİCİLERİ (karar gövdesi Zod; motor + veri kaynağı enjekte) ──────

type Belki<T> = T | Promise<T>
export interface TpSlUcBaglami {
  motor: BellekTurMotoru
  saat: () => number
  /** Kapanmış 15m mumlar, eskiden yeniye (ATR + P05 işareti). */
  mumlar15m: (sembol: string) => Belki<readonly Mum[]>
  /** Canlı fiyat (`market:ticks:<SYM>:1s` son örnek). */
  canli: (sembol: string) => Belki<CanliFiyat | null>
}

function seferDersi(motor: BellekTurMotoru, seferId: string): { ders: TpSlDersi; sabitler: DersSabitleri } {
  const sefer = motor.seferler.get(seferId)
  if (!sefer) throw new RangeError(`train: sefer yok: ${seferId}`)
  if (!(TP_SL_DERSLERI as readonly string[]).includes(sefer.dersId)) gecersiz('Lesson does not use tp-sl-tur', { dersId: sefer.dersId })
  return { ders: sefer.dersId as TpSlDersi, sabitler: sefer.sabitler }
}

/** POST /sefer/:id/tur — P01: oyuncu TP/SL seçer, sunucu ATR'yi ölçer, canlı fiyattan girer. P05 turu işaretle açılır (400). */
export async function tpSlTurAcUcu(b: TpSlUcBaglami, seferId: string, govde: unknown, idemKey: string): Promise<BellekTur> {
  const g = TurAcGovdesiSemasi.safeParse(govde)
  if (!g.success || g.data.kalip !== 'tp-sl-tur') gecersiz('Body: { kalip: "tp-sl-tur", karar: { … } }')
  const { ders, sabitler } = seferDersi(b.motor, seferId)
  if (ders !== 'P01' && ders !== 'P12') gecersiz('P05 rounds open from a live flag, not from a request')
  // p01-tek-tur: açık tur varken ikinci tur yok (ikiz = DB yolu `tpSlEki.istemciTurAc`; mum okunmadan).
  if ([...b.motor.turlar.values()].some((t) => t.seferId === seferId && !TERMINAL_TUR_DURUMLARI.has(t.durum))) gecersiz('A round is already open')
  const sembol = metinSabiti(sabitler, 'SEMBOL')
  const simdi = b.saat()
  // S-P12-2: P12 gövdesi `{}` (ikiz = DB yolu `tpSlEki.istemciTurAc` P12 dalı).
  if (ders === 'P12') {
    p12GovdeDogrula(g.data.karar) // kapı 5 mum okunmadan
    const k12 = p12KararKur(sabitler, g.data.karar, await b.mumlar15m(sembol), simdi)
    return b.motor.turAc({ seferId, kalip: 'tp-sl-tur', karar: k12, canli: await b.canli(sembol), idemKey, oyuncuKarari: true })
  }
  const karar = p01KararKur(sabitler, g.data.karar, await b.mumlar15m(sembol), simdi)
  return b.motor.turAc({ seferId, kalip: 'tp-sl-tur', karar, canli: await b.canli(sembol), idemKey, oyuncuKarari: true })
}

/** POST /tur/:id/karar — P05 karar penceresinde: { secim: "gir" | "birak" }. */
export async function tpSlKararUcu(b: TpSlUcBaglami, turId: string, govde: unknown): Promise<BellekTur> {
  const g = KararGovdesiSemasi.safeParse(govde)
  if (!g.success) gecersiz('Body: { karar: { … } }')
  const tur = b.motor.turlar.get(turId)
  if (!tur) throw new RangeError(`train: tur yok: ${turId}`)
  if (tur.kalip !== 'tp-sl-tur') gecersiz('Not a tp-sl-tur round')
  return b.motor.kararVer(turId, g.data.karar, await b.canli(tur.sembol))
}

/**
 * Sunucu işi (oyuncu yokken de): P05 seferinde işaret ara; varsa BEKLIYOR tur
 * aç (`oyuncuKarari: false`, idemKey = sefer + sembol + flagT). Kurulum durumunu
 * döndürür — çağıran saklar (pilot `armed`).
 */
export async function p05IsaretUcu(b: TpSlUcBaglami, seferId: string, kurulum: P05Kurulum): Promise<{ tur: BellekTur | null; kurulum: P05Kurulum }> {
  const { ders, sabitler } = seferDersi(b.motor, seferId)
  if (ders !== 'P05') gecersiz('Flags belong to P05')
  const turlar = [...b.motor.turlar.values()].filter((t) => t.seferId === seferId)
  const acikTurVar = turlar.some((t) => t.durum === 'BEKLIYOR' || t.durum === 'ACIK')
  const kapanislar = turlar.map((t) => (t.sonuc && typeof t.sonuc.exitT === 'number' ? t.sonuc.exitT : null)).filter((v): v is number => v !== null)
  const sonKapanis = kapanislar.length ? Math.max(...kapanislar) : null
  const SYMS = metinSabiti(sabitler, 'SYMS').split(',')
  const mumlar: Record<string, readonly Mum[]> = {}
  for (const sym of SYMS) mumlar[sym] = await b.mumlar15m(sym)
  const simdi = b.saat()
  const r = p05IsaretAra(sabitler, { mumlar, simdiMs: simdi, kurulum, acikTurVar, beklemeBitisMs: p05BeklemeBitisi(sabitler, sonKapanis) })
  if (!r.isaret) return { tur: null, kurulum: r.kurulum }
  const tur = b.motor.turAc({
    seferId, kalip: 'tp-sl-tur', karar: { ders: 'P05', isaret: r.isaret }, canli: await b.canli(r.isaret.sembol),
    idemKey: `p05:${seferId}:${r.isaret.sembol}:${r.isaret.flagT}`, oyuncuKarari: false,
  })
  return { tur, kurulum: r.kurulum }
}
