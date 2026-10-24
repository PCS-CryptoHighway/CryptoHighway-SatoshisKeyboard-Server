/**
 * Blok 425b (DERSLER KARAR 130 b) — rezerv kapısı metninin onayı (KARAR 81 c: yazan onaylamaz).
 * Yeni bayt onaysız doğar; onay okumasını orkestra açar. `sha` = sha256[:12]. Çapa: `pazar-rezerv-425b.test.ts` B9.
 */
export const PAZAR_425B_ONAYSIZ: { yer: string; sha: string }[] = [
  { yer: 'user/item/rezerv.kapisi.ts › PAZAR_REZERV_METNI', sha: 'e0f5b53fde59' },
  { yer: 'user/item/rezerv.kapisi.ts › PAZAR_REZERV_METNI_TR', sha: '9af983b85774' },
];

export const PAZAR_425B_ONAYLI: { yer: string; sha: string; onay: string }[] = [];
