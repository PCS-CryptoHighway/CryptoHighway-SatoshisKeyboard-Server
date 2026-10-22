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
export const SOZ_374_INFO_ONAYSIZ: string[] = [
  'agent:agent.realtx.nedir',
  'arcade:arcade.stocks.nasil[0]',
  'arcade:arcade.stocks.nedir',
  'arcade:arcade.thin.prototip',
  'bar:bar.h2o.prototip',
  'btcfall:btcfall.page.nasil[0]',
  'btcfall:btcfall.page.nasil[1]',
  'btcfall:btcfall.powers.nasil[0]',
  'btcfall:btcfall.powers.nasil[1]',
  'btcfall:btcfall.powers.nasil[2]',
  'btcfall:btcfall.powers.nasil[3]',
  'btcfall:btcfall.score.nasil[1]',
  'btcfall:btcfall.score.prototip',
  'btcfall:btcfall.tiers.prototip',
  'launch:launch.bags.baslik',
  'launch:launch.bags.nasil[2]',
  'launch:launch.bags.nedir',
  'launch:launch.curve.dengeler[0]',
  'launch:launch.feed.nedir',
  'launch:launch.fees.nedir',
  'launch:launch.page.nasil[4]',
  'launch:launch.page.prototip',
  'launch:launch.rug.prototip',
  'lfa:lfa.focus.nedir',
  'lfa:lfa.page.nasil[1]',
  'lfa:lfa.page.nedir',
  'manip:manip.board.nasil[0]',
  'manip:manip.book.nasil[0]',
  'manip:manip.book.nasil[2]',
  'manip:manip.copies.dengeler[0]',
  'manip:manip.copies.nasil[1]',
  'manip:manip.copies.nasil[2]',
  'manip:manip.copies.nasil[3]',
  'manip:manip.copies.nedir',
  'manip:manip.market.nasil[0]',
  'manip:manip.page.nasil[0]',
  'manip:manip.page.nedir',
  'manip:manip.position.nedir',
  'manip:manip.position.prototip',
  'manip:manip.whale.nedir',
  'overlay:overlay.tokendetail.nedir',
  'terminal:terminal.markets.nasil[0]',
  'token:token.card.nasil[2]',
  'train:train.ders.p07.nasil[3]',
  'vote:vote.markets.nasil[1]',
];
export const SOZ_374_I18N_ONAYSIZ: string[] = [];
