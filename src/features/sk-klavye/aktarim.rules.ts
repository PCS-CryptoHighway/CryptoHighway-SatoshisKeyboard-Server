/**
 * SK eşya aktarım kilidi — saf kural (S2-k, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Satoshi's Keyboard klavyesi ve Quantum Reforge Master'ı başka oyuncuya
 * GEÇEMEZ: hediye (CH `/gifts` + SK `/sk/gift`), takas (`/barters`), oyuncu
 * mağazası (user store) ve v3-exchange yollarının hepsi reddeder.
 *
 *  · Prototip kuralı: "Standard and unconverted items stay in the game: they
 *    don't show in your wallet and can't be sold." (`Inventory.tsx` üst satırı)
 *    + "Trial keyboards can't be forged or traded." 2.0'da Core NFT dönüşümü
 *    yok (M2 §9 D8) → HİÇBİR klavye/Master "dönüşmüş" değildir; deneme de
 *    `SK_KEYBOARD` satırıdır, aynı koddan kilitlenir.
 *  · Defter bütünlüğü: klavye = `UserItem` + `SkKeyboard` 1:1 (M2 §9 D2).
 *    CH aktarımı yalnız `UserItem`ı taşır; `SkKeyboard` göndericide kalırdı
 *    (forge listesi `userId` ile okur) — iki defter birbirinden koparıldı.
 *
 * Kapı aktarımın GEÇTİĞİ yerde (`transferUserItem`; GEREK-1353 deseni) ve
 * emaneti kendi yazan SK hediyesinde (`sk-buyume/hediye.service`). Kod
 * `SK_ITEM_NOT_TRANSFERABLE`, durum 409.
 *
 * ⚠ SAF KURAL DOSYASI (`sk_saf_kural_guard`): ithal yok, yan etki yok.
 */

/** Başka oyuncuya geçemeyen SK eşya kodları (klavye — deneme dahil — ve Master). */
export const SK_AKTARILAMAZ_KODLAR: ReadonlySet<string> = new Set(['SK_KEYBOARD', 'SK_MASTER'])

export const SK_AKTARIM_HATA_KODU = 'SK_ITEM_NOT_TRANSFERABLE'

export const SK_AKTARIM_METNI =
  "Keyboards and Quantum Reforge Masters stay in your inventory: they can't be gifted, traded or sold."

export function skAktarilamazMi(itemCode: string | null | undefined): boolean {
  return itemCode != null && SK_AKTARILAMAZ_KODLAR.has(itemCode)
}
