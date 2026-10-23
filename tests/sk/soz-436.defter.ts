/**
 * Blok 436-S (DERSLER KARAR 131) — yazanın onaysız EN + TS baytları (KARAR 81 c: yazan onaylamaz).
 * TR ⓘ alanları `info-tr-onay.json › onaysiz.tr` + `soz-374.defter.ts`te; buradakiler ⓘ EN ve
 * `KAYIP_BEYANI` (önizleme `failNote`). Onay 100 (başka göz) satırı ONAY'la buradan çıkarır.
 * `yer` = dosya › anahtar; `sha` = sha256[:12]. Baytlar ve kural: `tests/sk/soz-436.test.ts`.
 */
export const SOZ_436_ONAYSIZ: { yer: string; sha: string }[] = [
  { yer: 'info/forge.icerik.json › forge.recipe.nasil[1] + forge.chance.nasil[3]', sha: 'f764512977f6' },
  { yer: 'info/ch.icerik.json › ch.pro.edge.nasil[3]', sha: '8ab15f1f1dae' },
  { yer: 'sk-forge/engel.rules.ts › KAYIP_BEYANI.en', sha: '0dba066155dd' },
  { yer: 'sk-forge/engel.rules.ts › KAYIP_BEYANI.tr', sha: '6b5fe845b145' },
];
