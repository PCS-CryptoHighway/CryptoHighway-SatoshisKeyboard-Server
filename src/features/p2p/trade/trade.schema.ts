import z from 'zod';
import { P2PFlowKind } from '@prisma/client';
import { P2PBaseAsset } from '@prisma/client';
import { P2PQuoteAsset } from '@prisma/client';

/**
 * 🔴 §9a-1 · TİCARET MİKTARI TAM SAYI VE POZİTİF OLMAK ZORUNDA (2026-08-29).
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `qty` kesirli gelebiliyordu ve tek bir ticaret ÜÇ FARKLI miktar üretiyordu:
 *   ① ödeme       `unitPrice × qty`  — TAM (taahhüt bacağı, yuvarlamaz)
 *   ② teslimat    `round(qty)`       — UZLAŞMA bacağı HALF_UP yuvarlar
 *   ③ emir defteri `qty`             — kesirli olarak düşülür
 *
 * ⇒ `unitPrice=10, qty=0.5`: alıcı **5 öder**, teslimat `0.5 → 1` yuvarlanır ve
 *   **1 birim (değeri 10) alır**. Satıcı sessizce **%50 kaybeder** ve saldırı
 *   tekrarlanabilir — teklifin rezervi bitene kadar.
 * ⇒ `qty=0.4`: alıcı **4 öder**, teslimat `0.4 → 0` ⇒ **hiçbir şey almaz**.
 * ⇒ Ve defter ile rezerv AYRIŞIR (defter −0.5, rezerv −1): teklif "açık"
 *   görünürken rezervi tükenir; sahibi iptal edemez (`releaseFunds` →
 *   `INVALID_RELEASE`) ⇒ **fonlar kalıcı kilitli, ÇIKMAZ**.
 *
 * ═══ NEDEN BURADA, NEDEN YUVARLAMA DEĞİL ═════════════════════════════════
 * `memoryCore.service.ts` para sözleşmesi zaten yazılı: **TAAHHÜT** bacakları
 * (reserve · withdraw(BALANCE) · poolTransfer) kesirliyi **REDDEDER**;
 * **UZLAŞMA** bacakları (release · withdraw(RESERVED) · deposit) *yalnız kapı
 * öncesi doğmuş* kayıtlar için yuvarlar. P2P ticareti **YENİ bir taahhüttür**
 * ama teslimatı uzlaşma bacağından geçtiği için kapıyı atlıyordu.
 * ⇒ Doğru yer giriştir: yeni kesirli miktar **DOĞMAZ**.
 *
 * ⚠ ÇIKMAZ ÜRETMEZ: teklif tarafı zaten tam sayı (`createP2POffer` →
 * `reserveFunds` → `p1xTamsayiOlmali` reddeder). Uzlaşma bacaklarına
 * DOKUNULMADI, yani kapı öncesi kesirli kayıtlar hâlâ kapanabilir.
 *
 * ⚠ SIFIR DA REDDEDİLİR: `qty=0` bugün aşağıda `amount must be greater than 0`
 * ile düşüyordu — yani mesaj miktarı değil PARAYI anlatıyordu. Kenarda
 * reddetmek oyuncuya doğru cümleyi söyler.
 */
const pozitifTamsayiMiktar = z
  .union([z.string(), z.number()])
  .transform(v => v.toString())
  .refine(v => /^\d+$/.test(v), 'Quantity must be a whole number')
  .refine(v => Number(v) > 0, 'Quantity must be greater than 0');

export const createP2PTradeRequestSchema = z.object({
  body: z.object({
    qty: pozitifTamsayiMiktar,
    offerId: z.string().min(1, 'Offer ID is required'),
  }),
});

export const createP2PTradeCommandSchema = z.object({
  offerId: z.string().min(1, 'Offer ID is required'),
  buyerId: z.string(),
  qty: pozitifTamsayiMiktar,
});

export type CreateP2PTradeCommand = z.infer<typeof createP2PTradeCommandSchema>;
