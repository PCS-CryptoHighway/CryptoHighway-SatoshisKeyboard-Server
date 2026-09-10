/**
 * DOKTRİN RELİK ÖNEKLERİ — SAF MODÜL (prisma/redis/logger İMPORT ETMEZ).
 *
 * R2 "çıkar" (T23 · 2026-09-11 · READER_RUNBOOK 0j): kimlik nesneleri (BUSHIDO · TEMPEST ·
 * TETSU relikleri) LFA drop havuzunda DEĞİLDİR — KAZANILIR (sıralama dilimi / etkinlik),
 * rastgele düşmez. Ölçüm (prod, 2026-09-10): havuzdaki 39 eşyanın 15'i relikti (%38) ve
 * düşen relik Gold'a satılabiliyordu; "yaldız oyunda kazanılır" cümlesi yalan kalıyordu.
 *
 * NİYE AYRI DOSYA: iki tüketici var — `lfa.drop.ts` (seçici, prisma ister) ve
 * `kanal-haritasi.ts` (envanter haritası, SAF olmak zorunda; DB import etmez). Tek değer
 * iki yerde de aynı kaynaktan okunur; harita ile seçici ayrışamaz (envanter-kanal nöbeti YASA-6).
 *
 * Önekler Order sözlüğüyle birebir (bkz. `OrderSalute.order`: BUSHIDO | TEMPEST | TETSU).
 */
export const DOKTRIN_RELIK_ONEKLERI = ['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const;

/** Eşya kodu bir doktrin reliği mi (önekle). */
export function doktrinReligiMi(itemCode: string): boolean {
  return DOKTRIN_RELIK_ONEKLERI.some(onek => itemCode.startsWith(onek));
}
