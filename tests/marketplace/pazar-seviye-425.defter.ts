/**
 * Blok 425a (DERSLER KARAR 130 a) — ilan kapısı metninin onayı (KARAR 81 c: yazan onaylamaz).
 * Onay 101 (`DENETIM-TR-ONAY-101-PAZAR-2026-10-23.md`, başka göz) 0 ONAY · 2 DÜZELT: «+0» → «Standard +0»,
 * «satılır / can be sold» → «listelenir / can be listed» (KARAR 113 a), «Yükseltilmiş» → kademe ya da seviye.
 * Düzeltilmiş baytlar onaylı deftere «onay 101 · sha» ile girdi. `sha` = sha256[:12]. Çapa: `pazar-seviye-425.test.ts` P1.
 */
export const PAZAR_425_ONAYSIZ: { yer: string; sha: string }[] = [];

export const PAZAR_425_ONAYLI: { yer: string; sha: string; onay: 'onay 101' }[] = [
  { yer: 'store/item/seviye.rules.ts › SEVIYELI_ILAN_METNI', sha: '236aa60059b0', onay: 'onay 101' },
  { yer: 'store/item/seviye.rules.ts › SEVIYELI_ILAN_METNI_TR', sha: 'fa2941175b5a', onay: 'onay 101' },
];
