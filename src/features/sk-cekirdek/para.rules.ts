/**
 * Sanal $ ↔ P1X (h.34 KARAR, Reader 2026-09-24; `HUKUMLER-KARAR-DOSYASI.md` §1)
 *
 *   · 100 P1X = 1 sanal $. Oyuncu yalnız "$" görür; defter P1X'te, tamsayı
 *     (`memoryCore.service.ts` › `p1xTamsayiOlmali`). Adı görünmez.
 *   · Hesap bağlanınca 10.000 $ başlangıç paketi (1.000.000 P1X).
 *   · Aktarım SERBEST: havuz kilidi yok ("serbest olsun"); paket MAIN'e iner.
 *   · Bağlama şartı durur: misafir paket almaz (para basmayı kapatan kesik).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat yok
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

export const P1X_PER_DOLAR = 100

/** h.34: hesap bağlanınca verilen başlangıç paketi, sanal $. */
export const BASLANGIC_PAKETI_DOLAR = 10_000

/**
 * Sanal $ → P1X. P1X TAMSAYIDIR: kuruşun altı yuvarlanır (en yakın); negatif
 * ya da sonlu olmayan tutar hata — para uydurulmaz, sessizce de düşmez.
 */
export function dolardanP1x(usd: number): number {
  if (!Number.isFinite(usd) || usd < 0) throw new RangeError(`invalid usd amount: ${usd}`)
  return Math.round(usd * P1X_PER_DOLAR)
}

export function p1xtenDolar(p1x: number): number {
  return p1x / P1X_PER_DOLAR
}

/**
 * H2O birimi (M2 · `M2-MIMARI-NOTU.md` §3.5 · §9 D10): `H2O` bir `Item`
 * yığınıdır ve `UserItem.quantity` **centi-H2O** tutar (1 H2O = 100 centi).
 * Tek sabit burada; ekran 2 hane gösterir. `EconomyMutation`a sütun
 * açılmadı — H2O `items` ile geçer.
 */
export const H2O_UNIT_SCALE = 100

/**
 * H2O → centi. Centi TAMSAYIDIR: 0,01'in altı yuvarlanır (en yakın);
 * negatif ya da sonlu olmayan tutar hata (para uydurulmaz).
 */
export function h2odanCenti(h2o: number): number {
  if (!Number.isFinite(h2o) || h2o < 0) throw new RangeError(`invalid h2o amount: ${h2o}`)
  return Math.round(h2o * H2O_UNIT_SCALE)
}

export function centidenH2o(centi: number): number {
  return centi / H2O_UNIT_SCALE
}

/**
 * Oyun içi PARA BİRİMİ olan `Item` kodları (M2 · S2-e). Para birimi eşya
 * değildir: Item Terminal'e ilan edilmez, hediye edilmez, takas edilmez,
 * düşüş havuzunda çift açılmaz. CH bu kuralı GOLD için kod kod yazıyordu
 * (`createStoreItem` · gift · barter · trade pair · lfa drop); H2O aynı
 * roldedir ve aynı kapılardan geçer — tek liste, tek soru: `paraBirimiMi`.
 */
export const PARA_BIRIMI_ITEM_KODLARI = ['GOLD', 'H2O'] as const

export function paraBirimiMi(itemCode: string | null | undefined): boolean {
  return itemCode != null && (PARA_BIRIMI_ITEM_KODLARI as readonly string[]).includes(itemCode)
}
