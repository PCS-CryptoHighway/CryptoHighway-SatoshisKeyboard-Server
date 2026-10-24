/**
 * Blok 466 (DERSLER KARAR 133 S1 · KARAR 134 S1) — yazanın EN baytları ve `KAYIP_BEYANI.tr` (KARAR 81 c: yazan onaylamaz).
 * TR ⓘ alanları `info-tr-onay.json › onaysiz.tr` + `soz-374.defter.ts` + `tools/nobet/ek391_onaysiz_tr.txt`te; EN ⓘ ve
 * `KAYIP_BEYANI.tr` (önizleme `failNote`, `.ts` olduğu için ek391 tarayıcısı görmez) burada onaysız. Onay okuması
 * (orkestra açar) satırı buradan çıkarır. `yer` = dosya › anahtar; `sha` = sha256[:12]. Baytlar: `tests/sk/soz-466.test.ts`.
 */
export const SOZ_466_ONAYSIZ: { yer: string; sha: string }[] = [
  { yer: 'info/lfa.icerik.json › lfa.focus.nedir', sha: '32752a4e4c45' },
  { yer: 'info/overlay.icerik.json › overlay.purchase.nedir', sha: '1dc8c9aea306' },
  { yer: 'info/overlay.icerik.json › overlay.purchase.nasil[0]', sha: '33a35e0f0a3b' },
  { yer: 'info/lfa.icerik.json › lfa.powers.prototip', sha: '7c84ea7844e9' },
  { yer: 'info/lfa.icerik.json › lfa.reflex.nasil[4]', sha: '52030afdb3ca' },
  { yer: 'sk-forge/engel.rules.ts › KAYIP_BEYANI.tr', sha: '9e60021b6d83' },
];
