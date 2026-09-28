/**
 * SK PERPS AKIŞI — saf kurallar (M3 · S4-D, 2026-09-28; M3-MIMARI-NOTU §5.6)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Akış = bu oyunun GERÇEK oyuncularının büyük pozisyonları (`ActiveMission`
 * `rulesVersion SK_1`, `skMode` dolu). Kurgusal piyasa yapıcı YOK (plan §0.3,
 * KARAR 09-21): prototipin `perps-flow` üreticisi (`seedBook/startFlow/
 * stepFlow`, `demoAddress`) taşınmadı, girmez.
 *
 * ═══ ANONİM ═══════════════════════════════════════════════════════════════
 * Satır KİMLİK TAŞIMAZ: kullanıcı kimliği, adı, pozisyon kimliği yok. Satır
 * kimliği pozisyon kimliğinin tek yönlü özetidir (`anonimKimlik`) — istemci
 * satırı listede tanır, pozisyona ya da oyuncuya geri gidemez. Boyut tam
 * sayı değil, BANT olarak gider (`boyutBandi`): az oyunculu bir odada tam
 * tutar + zaman bir kişiyi işaret edebilir.
 *
 * ═══ EŞİK — TEK DEĞİŞKEN, KAPASİTEDEN GERİ HESAP (DERSLER KARAR 16) ═══════
 * Kaynak izi `EPMAMFDP` (`perps-akisi-gosterim-esigi`). Karar ve dayanak:
 * Server DURUM › M3 · S4-D › D-akış. Öz:
 *   · Bugün bir oyuncunun açabileceği en büyük pozisyon = başlangıç paketi
 *     (h.34: 10.000 $) × Fun kaldıracı (K3: Standard +0 = 1,0×) = 10.000 $.
 *     "Büyük" = bu kapasitenin onda biri ve üstü → **1.000 $** (100.000 P1X).
 *     AI Automation L011 (`…/Finding Persons/Batch runs/02-ALTYAZI-ASR-SES.vtt`
 *     [00:01:35–00:02:53]): ayar kapasiteden geriye hesaplanır ve tek bir
 *     değişkende durur — kapasite değişince (kaldıraç açılınca) eşik kendisi
 *     değişir, başka hiçbir şey değişmez.
 *   · Karşılaştırma HER YERDE `≥` (kod, ⓘ, test): L033 (`…/Cap Results/
 *     02-ALTYAZI-ASR-SES.vtt` [00:01:54–00:02:15]) — anlatımda "eşit ya da
 *     büyük", kodda "büyük" ayrışması bir hata sınıfıdır.
 *   · Önceki değerler: M1-D kodu 1.000.000 $ (bugünkü 10.000 $ kapasiteyle
 *     ULAŞILAMAZ — panel sonsuza dek boş kalırdı) · ⓘ 100.000 $ (kodla
 *     uyuşmuyordu) · prototip `bigUsd` 1.000.000 $ (üretilmiş kalabalık için).
 *   · Ölçüldü 2026-09-28: gerçek SK_1 dağılımı 5 pozisyon, 10–30 $, 1,0× →
 *     bugün hepsi eşiğin altında → dürüst boş hâl. Gerçek dağılım birikince
 *     eşik veriyle yeniden ölçülür (AI S2-c "ölç, sonra ayarla").
 *
 * ⚠ SAF: veritabanı, HTTP ve saat yok; paket ithali yok (`sk_saf_kural_guard`).
 */
import { BASLANGIC_PAKETI_DOLAR } from '../sk-cekirdek/para.rules'
import { sha256Hex } from '../sk-cekirdek/sha256.rules'
import { FUN_KALDIRACI } from '../sk-terminal/terminal.rules'

/** Kaynak izi kodu — ⓘ ve DTO bu kodu taşır. */
export const AKIS_ESIK_KODU = 'EPMAMFDP'

/** Kapasitenin kaçta biri "büyük" sayılır (tek değişken). */
export const AKIS_KAPASITE_PAYI = 1 / 10

/** Bugünkü kapasite: yeni bir oyuncunun açabileceği en büyük pozisyon ($). */
export const AKIS_KAPASITE_USD = BASLANGIC_PAKETI_DOLAR * FUN_KALDIRACI

/** Büyük pozisyon eşiği ($, `≥`). Bugün 1.000 $. */
export const AKIS_ESIK_USD = Math.round(AKIS_KAPASITE_USD * AKIS_KAPASITE_PAYI)

/** Likidasyon toplamı penceresi (başlıktaki "son 10 dk"). */
export const AKIS_PENCERE_MS = 10 * 60_000

/** `/sk/flow` ve `/sk/flow/liquidations` en çok kaç satır döner. */
export const AKIS_SATIR = 20

/** Likidasyon listesi geriye ne kadar bakar. */
export const AKIS_LIKIDASYON_GERI_MS = 24 * 60 * 60_000

export function buyukMu(sizeUsd: number): boolean {
  return Number.isFinite(sizeUsd) && sizeUsd >= AKIS_ESIK_USD
}

export type BoyutBandi = { minUsd: number; maxUsd: number | null }

/**
 * Onluk bantlar, eşikten başlar: [1.000, 10.000) · [10.000, 100.000) ·
 * [100.000, 1.000.000) · [1.000.000, ∞). Eşiğin altı bant almaz (null).
 */
export function boyutBandi(sizeUsd: number): BoyutBandi | null {
  if (!buyukMu(sizeUsd)) return null
  let min = AKIS_ESIK_USD
  for (let i = 0; i < 3; i++) {
    if (sizeUsd < min * 10) return { minUsd: min, maxUsd: min * 10 }
    min *= 10
  }
  return { minUsd: min, maxUsd: null }
}

/** Pozisyon kimliğinin tek yönlü özeti — geri çözülmez, kararlıdır. */
export function anonimKimlik(positionId: string): string {
  return sha256Hex(`sk-akis/v1|${positionId}`).slice(0, 16)
}
