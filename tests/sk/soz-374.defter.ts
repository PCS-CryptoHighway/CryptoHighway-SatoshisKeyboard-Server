/**
 * Blok 374 (KARAR 118 a · d + onay 73 §D-1) ⓘ TR'de 20 alan + i18n `ajan:sozluk.leverage` yazdı; yazan onaylamadı
 * (KARAR 81 c). Onay 76 (`DENETIM-TR-ONAY-76-SERVER-2026-10-22.md` §A, başka göz) 21/21 ONAY → iki defter de boş.
 * Defteri çivileyen testler bu listeyi bekler; sonraki yazan blok buraya kendi satırlarını koyar.
 * Baytlar ve mühür: `tests/sk/soz-374.test.ts` (E1 · D1 · H1 · L1).
 */
// Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY + 1 DÜZELT → DÜZELT'li satır yeni baytıyla
// defterde (orkestra; onay 79 okur), öteki 5 çıktı.
// Blok 374 devamı 2 (KARAR 59 e, orkestra): 12 ⓘ alanı + i18n 2 anahtar yazıldı → onay 79 okur.
export const SOZ_374_INFO_ONAYSIZ: string[] = [
  'forge:forge.chance.nedir',
  'forge:forge.chance.prototip',
  'forge:forge.hot.nasil[1]',
  'forge:forge.recipe.nasil[0]',
  'forge:forge.recipe.prototip',
  'lfa:lfa.drops.nasil[1]',
  'mf:mf.next.nasil[0]',
  'packs:packs.currency.nasil[1]',
  'packs:packs.currency.prototip',
  'packs:packs.odds.baslik',
  'packs:packs.odds.nasil[0]',
  'packs:packs.odds.nedir',
  'packs:packs.odds.prototip',
];
export const SOZ_374_I18N_ONAYSIZ: string[] = ['ajan:sozluk.packs', 'ors:defter.bos'];
