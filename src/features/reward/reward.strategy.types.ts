/**
 * GÖREV PARAMETRE SÖZLEŞMESİ — seed ile handler'ın TEK kaynağı (2026-08-25)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `taskParams` bir `any` idi ve iki taraf FARKLI ADLAR kullanıyordu:
 *
 *     seed yazıyordu          handler okuyordu
 *     ─────────────           ────────────────
 *     minOrders               minOrderCount     ⇒ HİÇ OKUNMADI
 *     minSignals              requiredPair      ⇒ HİÇ OKUNMADI
 *     minLogins               (hiçbiri)         ⇒ ÖLÜ ALAN
 *
 * Sonuç: `handleCreateOrderStrategy` `params?.minOrderCount || 1` diyordu ve
 * o alan **daima `undefined`** olduğu için eşik **hep 1**di. Seed'e
 * `minOrders: 5` yazılsa bile görev tek emirle tamamlanırdı.
 *
 * ⚠ Ve kusur SESSİZDİ: `|| 1` fallback'i yanlış adı doğru bir varsayılana
 * çeviriyordu. "Parametre okunmadı" ile "parametre 1'di" AYNI ŞEKLE sahipti
 * ([[feedback_vakum_basari]]). `any` tipi bu ayrışmayı derleyiciden sakladı.
 *
 * ⇒ Alanlar artık BURADA tanımlı; seed de handler da bu tipi kullanır ve
 * uyuşmazlık DERLEME zamanında yakalanır.
 */

/** Bir görev tanımının `taskParams` alanı — seed ile handler'ın ortak dili. */
export interface RewardTaskParams {
  /**
   * `CREATE_ORDER_AT_LEAST_N` — o UTC günü içinde açılması gereken en az
   * emir sayısı. Verilmezse 1.
   */
  minOrderCount?: number;

  /**
   * `APPLY_SIGNAL_ONCE` — belirli bir pariteyi şart koşar (ör. `BTCUSDT`).
   * Verilmezse HERHANGİ bir sinyal uygulaması sayılır.
   */
  requiredPair?: string;
}

export type RewardTaskHandler = (
  userId: string,
  eventPayload: any,
  taskParams: RewardTaskParams | null | undefined,
) => Promise<boolean>;
