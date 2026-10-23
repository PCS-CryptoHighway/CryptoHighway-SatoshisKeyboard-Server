/**
 * Blok 436-S (DERSLER KARAR 131) — yazanın baytları ve onayları (KARAR 81 c: yazan onaylamaz).
 * Yazılış: TR ⓘ alanları `info-tr-onay.json › onaysiz.tr` + `soz-374.defter.ts`, EN ⓘ ve `KAYIP_BEYANI` (önizleme
 * `failNote`) burada onaysız. Onay 100 (`DENETIM-TR-ONAY-100-SERVER-2026-10-23.md`, başka göz) 7/7 ONAY → üç onaysız
 * defter boş; on satır (TR 3 + EN/TS 4 kayıt) onaylı deftere «onay 100 · sha» ile taşındı.
 * `yer` = dosya › anahtar; `sha` = sha256[:12]. Baytlar ve kural: `tests/sk/soz-436.test.ts`.
 */
export const SOZ_436_ONAYSIZ: { yer: string; sha: string }[] = [];

export const SOZ_436_ONAYLI: { yer: string; sha: string; onay: 'onay 100' }[] = [
  { yer: 'info-tr/forge.icerik.tr.json › forge.recipe.nasil[1]', sha: '3175fd5e3062', onay: 'onay 100' },
  { yer: 'info-tr/forge.icerik.tr.json › forge.chance.nasil[3]', sha: '3175fd5e3062', onay: 'onay 100' },
  { yer: 'info-tr/ch.icerik.tr.json › ch.pro.edge.nasil[3]', sha: 'f82e9df3bf02', onay: 'onay 100' },
  { yer: 'info/forge.icerik.json › forge.recipe.nasil[1] + forge.chance.nasil[3]', sha: 'f764512977f6', onay: 'onay 100' },
  { yer: 'info/ch.icerik.json › ch.pro.edge.nasil[3]', sha: '8ab15f1f1dae', onay: 'onay 100' },
  { yer: 'sk-forge/engel.rules.ts › KAYIP_BEYANI.en', sha: '0dba066155dd', onay: 'onay 100' },
  { yer: 'sk-forge/engel.rules.ts › KAYIP_BEYANI.tr', sha: '6b5fe845b145', onay: 'onay 100' },
];
