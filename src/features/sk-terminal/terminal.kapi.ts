/**
 * Ranked kapısı — TEK yüklem (sk-craft-kulvar, 2026-10-02; plan §2.3 B).
 *
 * M1-D K2 KARAR (2026-09-27, KARAR 16): Ranked açılışı 409 `RANKED_NOT_OPEN`,
 * "not yet", sayı yok. Bugün bu yüklem sabit `false`tur — K2'nin kendisi.
 * İki yer okur: terminal `modKapisi` (kotasyon + açılış) ve kesimin Craft
 * kulvarı kaynağı (`kesim.craft.kaynak` › `girisAcik`): kimsenin giremediği
 * kulvar listelenmez ve ödemez (M3 §9 D7; KARAR 55 b). Ranked açılış dilimi
 * YALNIZ bu gövdeyi değiştirir (bayrak / ön koşul); terminal ve kesim
 * kendiliğinden açılır. Bayrak YOK: yarım Ranked yolu (H2O ağ ücreti, klavye
 * kaldıracı) bayrakla açığa çıkmasın.
 *
 * Testler `rankedKapisiniKur` ile enjekte eder (K4 / `imzaAnahtariniKur` kalıbı).
 */
export type RankedKapisi = () => Promise<boolean>

const URETIM: RankedKapisi = async () => false
let kapi: RankedKapisi = URETIM

/** Ranked'e bugün girilebilir mi? Üretimde `false` (K2). */
export function rankedAcikMi(): Promise<boolean> {
  return kapi()
}
export function rankedKapisiniKur(k: RankedKapisi): void {
  kapi = k
}
export function rankedKapisiniSifirla(): void {
  kapi = URETIM
}
