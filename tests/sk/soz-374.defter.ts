/**
 * Blok 374 (KARAR 118 a · d + onay 73 §D-1) ⓘ TR'de 20 alan + i18n `ajan:sozluk.leverage` yazdı; yazan onaylamadı
 * (KARAR 81 c). Onay 76 (`DENETIM-TR-ONAY-76-SERVER-2026-10-22.md` §A, başka göz) 21/21 ONAY → iki defter de boş.
 * Defteri çivileyen testler bu listeyi bekler; sonraki yazan blok buraya kendi satırlarını koyar.
 * Baytlar ve mühür: `tests/sk/soz-374.test.ts` (E1 · D1 · H1 · L1).
 */
// Blok 374 devamı: KARAR 118 d kalanı (onay 77) + KARAR 59 e 12 ⓘ + 2 i18n (onay 79: 13 ONAY + 2 DÜZELT, bayt Python ==
// belge → orkestra kuralı 10-22, satır defterden çıkar) → iki defter de boş.
// Blok 387 (KARAR 120 b; not §2 A3) ⓘ `ch.activity.loadout` başlık «Kuşanım» → «Teçhizat» yazdı; onay 83
// (`DENETIM-TR-ONAY-83-SERVER-2026-10-22.md`, başka göz) 3/3 ONAY → defter yine boş (ters kural `soz-387` S5).
// Blok 391 (DERSLER KARAR 121 dalga 1): 45 ⓘ alanında token/coin eki kalktı; `info-tr-onay.mjs --yaz` hepsini listeye
// koydu (yazan onaylamaz — KARAR 81 c). Onay 87 (başka göz) satırı buradan VE `info-tr-onay.json › onaysiz.tr`den aynı commit'te çıkarır.
// Onay 87 (`DENETIM-TR-ONAY-87-EK-2026-10-22.md`, başka göz): 44 ONAY + §B-2 `btcfall.page.nasil[0]` DÜZELT baytı Python ==
// okuyanın baytı (sha256[:12] 04c22a846dd6; orkestra kuralı 10-22) → defter yine boş.
// Blok 426 (DERSLER KARAR 123 S2, dalga 2 A reforge + B strike / royale): 22 ⓘ alanı yeni bayt aldı (strike → vuruş ·
// reforge işlemi · Royale maçı); `info-tr-onay.mjs --yaz` hepsini listeye koydu (yazan onaylamaz — KARAR 81 c).
// Onay 94 (başka göz) satırı buradan VE `info-tr-onay.json › onaysiz.tr`den aynı commit'te çıkarır.
export const SOZ_374_INFO_ONAYSIZ: string[] = [
  'arena:arena.board.nedir',
  'arena:arena.elimination.nasil[2]',
  'arena:arena.page.prototip',
  'arena:arena.rewards.nasil[2]',
  'bar:bar.standard.prototip',
  'forge:forge.boost.prototip',
  'forge:forge.dice.prototip',
  'inventory:inventory.history.nedir',
  'inventory:inventory.history.prototip',
  'invite:invite.page.prototip',
  'landing:landing.keyboard.prototip',
  'packs:packs.odds.prototip',
  'quests:quests.page.nasil[0]',
  'strike:strike.leaderboard.nasil[0]',
  'strike:strike.leaderboard.prototip',
  'strike:strike.offer.nasil[3]',
  'strike:strike.result.nasil[0]',
  'strike:strike.result.prototip',
  'transparency:transparency.locked.nasil[0]',
  'transparency:transparency.stock.nasil[0]',
  'vote:vote.weight.nasil[0]',
  'wallet:wallet.handle.prototip',
];
export const SOZ_374_I18N_ONAYSIZ: string[] = [];
