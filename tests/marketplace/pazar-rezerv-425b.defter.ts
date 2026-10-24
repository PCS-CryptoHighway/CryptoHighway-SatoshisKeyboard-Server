/**
 * Blok 425b (DERSLER KARAR 130 b) — rezerv kapısı metninin onayı (KARAR 81 c: yazan onaylamaz).
 * Onay 110 (`DENETIM-TR-ONAY-110-SERVER-425B-2026-10-24.md`, başka göz) 2 ONAY · 0 DÜZELT → iki bayt
 * onaylı deftere «onay 110 · sha» ile girdi; bayt değişmedi. `sha` = sha256[:12]. Çapa: `pazar-rezerv-425b.test.ts` B9.
 */
export const PAZAR_425B_ONAYSIZ: { yer: string; sha: string }[] = [];

export const PAZAR_425B_ONAYLI: { yer: string; sha: string; onay: 'onay 110' }[] = [
  { yer: 'user/item/rezerv.kapisi.ts › PAZAR_REZERV_METNI', sha: 'e0f5b53fde59', onay: 'onay 110' },
  { yer: 'user/item/rezerv.kapisi.ts › PAZAR_REZERV_METNI_TR', sha: '9af983b85774', onay: 'onay 110' },
];
