/**
 * SK eşya aktarım kilidi — saf kural (S2-k, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Satoshi's Keyboard klavyesi, Quantum Reforge Master'ı ve SK kozmetiği
 * başka oyuncuya GEÇEMEZ: hediye (CH `/gifts` + SK `/sk/gift`), takas
 * (`/barters`), oyuncu mağazası (user store) ve v3-exchange yollarının hepsi
 * reddeder.
 *
 *  · Kozmetik (DERSLER KARAR 46, 2026-10-02): kimliği `UserItem.cosmeticVariant`
 *    + hesap içi seri no (`level`); aktarım yolları bu alanı TAŞIMAZDI
 *    (alıcıda kimliksiz doğar ya da aynı seri no'lu başka kozmetiğe karışırdı).
 *    Bedava kaynaklar (hediye paketi, seri 7/30/100, Merge Fall, royale)
 *    ikinci hesaplardan ana hesaba akardı. Core NFT dönüşümü gerçekten
 *    çalıştığı gün dönüşmüş kozmetik için yeni KARAR yazılır.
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
 * emaneti kendi yazan SK hediyesinde (`sk-buyume/hediye.service`). İlan
 * noktaları (user store · v3-exchange · marketplace) aynı kapıyı ERKEN cevap
 * olarak sorar (köken kapısıyla aynı yer). Kod `SK_ITEM_NOT_TRANSFERABLE`,
 * durum 409.
 *
 * ⚠ SAF KURAL DOSYASI (`sk_saf_kural_guard`): ithal yok, yan etki yok.
 */

/** Başka oyuncuya geçemeyen SK eşya kodları (klavye — deneme dahil —, Master ve kozmetik). */
export const SK_AKTARILAMAZ_KODLAR: ReadonlySet<string> = new Set(['SK_KEYBOARD', 'SK_MASTER', 'SK_COSMETIC'])

export const SK_AKTARIM_HATA_KODU = 'SK_ITEM_NOT_TRANSFERABLE'

export const SK_AKTARIM_METNI =
  "Keyboards, Quantum Reforge Masters and cosmetics stay in your inventory: they can't be gifted, traded or sold."

export const SK_AKTARIM_METNI_TR =
  'Klavyeler, Quantum Reforge Master ve kozmetikler envanterinde kalır: hediye edilemez, takas edilemez, satılamaz.'

export function skAktarilamazMi(itemCode: string | null | undefined): boolean {
  return itemCode != null && SK_AKTARILAMAZ_KODLAR.has(itemCode)
}
