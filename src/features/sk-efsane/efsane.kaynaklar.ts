/**
 * Efsane modülünün DIŞ KAYNAKLARI — KEYS · klavye (PAL) · şampiyon kulvarı
 * (M3 · S3-B, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Efsane, konsey, oy ve hall üç şeye dayanır; üçünün de sahibi başka dilimdir:
 *
 *  · KEYS bakiyesi ve KEYS mutasyonu (`deltaKeyUnits`, `SkWallet.keyUnits`)
 *    → **M3 · S3-A** (`M3-MIMARI-NOTU.md` §10 #1, M2 §8.3a KARAR).
 *  · PAL klavyeleri, yakma, forge KEYS'i (`SkKeyboard.tier == 'pal'`)
 *    → **M2** klavye tablosu (§10 #4).
 *  · Sezon kulvarı skorları (tradeAvg · account) → **M3 · S3-A** kesim
 *    kulvarları (`SkLaneEntry`).
 *
 * Bu dal üçünü de TAŞIMAZ. Kaynak kurulu değilse değeri `null`dır ve servis
 * onu "yok" diye okur — uydurmaz: devir `NO_KEYS` ile kapalı doğar, konsey 21
 * boş koltuk + koşul gösterir, oy ağırlığı olmayan oyuncu oy veremez
 * (`NO_WEIGHT` — ⓘ `vote.weight`: KEYS'siz yeni oyuncunun oyu yoktur),
 * sezon şampiyonsuz kapanır ve nedeni yazılır. Kaynağın dilimi `sk`ye
 * birleştiğinde `URETIM_KAYNAKLARI`nda TEK satır değişir.
 *
 * Testler aynı arayüzü fikstür kaynaklarla verir (`tests/sk/sk-efsane.test.ts`);
 * üretim yolu enjeksiyonsuz `URETIM_KAYNAKLARI`nı kullanır.
 */
import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

export interface KeysHareketi {
  userId: string;
  keyUnits: bigint;
  kind: 'SK_LEGEND_CLAIM' | 'SK_VOTE_LOCK' | 'SK_VOTE_RETURN';
  idempotencyKey: string;
  refId: string;
  description: string;
}

/** KEYS (keyUnits, 1 KEYS = 1e8). Sahibi M3 · S3-A. */
export interface KeysKaynagi {
  bakiye(tx: Tx, userId: string): Promise<bigint>;
  /** Yetmezse `HttpError(409, …, 'NO_KEYS')` fırlatır; idempotent anahtar. */
  dus(tx: Tx, h: KeysHareketi): Promise<void>;
  ekle(tx: Tx, h: KeysHareketi): Promise<void>;
}

/** PAL ve klavye forge KEYS'i. Sahibi M2 (`SkKeyboard`). */
export interface KlavyeKaynagi {
  /** Kendi (deneme olmayan, efsaneye dönüşmemiş) PAL'i olan kullanıcılar. */
  palSahipleri(tx: Tx): Promise<string[]>;
  /** Oyuncunun devre uygun bir PAL'i (verilen kimlik ya da ilki); yoksa null. */
  pal(tx: Tx, userId: string, keyboardId?: string): Promise<{ keyboardId: string; serial: number } | null>;
  /** PAL Satoshi's Keyboard'a dönüşür (bir daha PAL olarak dönmez). */
  yak(tx: Tx, userId: string, keyboardId: string): Promise<{ serial: number }>;
  /** Önceki bekçi Satoshi's Keyboard'u tamamen kaybeder. */
  efsaneyiDusur(tx: Tx, oncekiUserId: string): Promise<void>;
  /**
   * Oy ağırlığının klavye payı: oyuncunun klavyelerine forge'da harcanan
   * KEYS (başarısız strike'lar ve yakılıp Satoshi's Keyboard'a dönen PAL'in
   * forge KEYS'i dâhil; Master sayılmaz — ⓘ `vote.weight`).
   */
  forgeKeyUnits(tx: Tx, userId: string): Promise<bigint>;
}

/** Sezonun bireysel kulvar sıralaması. Sahibi M3 · S3-A (kesim kulvarları). */
export interface SampiyonKaynagi {
  sezon(tx: Tx, from: Date, to: Date): Promise<Array<{ lane: 'tradeAvg' | 'account'; rank: number; userId: string; score: number }>>;
}

export interface EfsaneKaynaklari {
  keys: KeysKaynagi | null;
  klavye: KlavyeKaynagi | null;
  sampiyon: SampiyonKaynagi | null;
}

/**
 * ÜRETİM: bu dalda üç kaynak da kurulu DEĞİL (S3-A ve M2 `sk`ye birleşmedi).
 * Birleşimde yalnız ilgili satır dolar; servis kodu değişmez.
 */
export const URETIM_KAYNAKLARI: EfsaneKaynaklari = {
  keys: null, // M3-A: façade `deltaKeyUnits` + `SkWallet.keyUnits`
  klavye: null, // M2: `SkKeyboard` (tier 'pal', forge log)
  sampiyon: null, // M3-A: `SkLaneEntry` craft kulvarları
};
