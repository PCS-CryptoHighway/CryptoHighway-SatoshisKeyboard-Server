/**
 * TRAIN · yarım tur süre tavanı — ortak saf çekirdek (S-P09-4 · 4c S-P04-SURE, 2026-11-02).
 * Plan `P09-EXPIRE-TASLAK-2026-11-02.md` d1 §2 · `P04-SURE-TASLAK-2026-11-02.md` §2; karar P09-PLAN :422 · :424
 * (KARAR 16; D1 AI Graph Engineering süre sınırı · D2 Outreach Cadence Map 7. gün yol değişir / 14. gün kapat).
 *
 * Tur ACIK, öğesi (P09 okuma · P04 bölge) var ama hiçbiri aktif değil → sayaç son KİLİT anından (`lockT`; sonuç anı
 * ya da ilk kilit değil): ≥ IDLE_BELL_MS tek dönüş zili, ≥ IDLE_CLOSE_MS kapanış. Aktif öğe varken ya da öğe yokken
 * süre işlemez (puanlama kesilmez). Saat yok, DB yok; kalıp öğelerini bu biçime çevirir.
 */
import { sayiSabiti, type DersSabitleri } from '../kalip.arayuz'

export interface SureSabitDegerleri {
  IDLE_BELL_MS: number
  IDLE_CLOSE_MS: number
}

/**
 * Ders JSON'undaki süre sabitleri (kaynak izli; yoksa hata — sabit uydurulmaz). Kalıbın ana sabit okuyucusu bunları
 * İSTEMEZ: tur, açılış anının sabit kopyasını taşır; bu sabitlerden önce açılan tur da çalışmalı (tur.service kopyayı
 * dersin güncel değerleriyle tamamlar).
 */
export function sureSabitleri(sabitler: DersSabitleri, onek: string): SureSabitDegerleri {
  const d = { IDLE_BELL_MS: sayiSabiti(sabitler, 'IDLE_BELL_MS'), IDLE_CLOSE_MS: sayiSabiti(sabitler, 'IDLE_CLOSE_MS') }
  for (const ad of ['IDLE_BELL_MS', 'IDLE_CLOSE_MS'] as const) {
    if (!Number.isInteger(d[ad]) || d[ad] < 1) throw new RangeError(`${onek}: ${ad} pozitif tamsayı olmalı`)
  }
  if (d.IDLE_BELL_MS >= d.IDLE_CLOSE_MS) throw new RangeError(`${onek}: zil kapanıştan önce gelmeli`)
  return d
}

/** Kalıbın öğesi, süre için gereken iki alan. */
export interface SureOgesi {
  lockT: number
  aktif: boolean
}

export interface YarimTurSuresi {
  sonKilitMs: number
  adet: number
  /** son kilit + IDLE_BELL_MS geçti (tek dönüş zili) */
  hatirlat: boolean
  /** son kilit + IDLE_CLOSE_MS geçti (SURESI_DOLDU) */
  kapat: boolean
}

/** Aktif öğe varken ya da öğe yokken null. */
export function yarimTurSuresi(t: SureSabitDegerleri, ogeler: readonly SureOgesi[], simdiMs: number): YarimTurSuresi | null {
  if (!ogeler.length || ogeler.some((o) => o.aktif)) return null
  const sonKilitMs = Math.max(...ogeler.map((o) => o.lockT))
  const gecen = simdiMs - sonKilitMs
  return { sonKilitMs, adet: ogeler.length, hatirlat: gecen >= t.IDLE_BELL_MS, kapat: gecen >= t.IDLE_CLOSE_MS }
}
