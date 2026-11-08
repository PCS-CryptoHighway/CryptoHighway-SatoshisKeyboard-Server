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
// Onay 94-S (`DENETIM-TR-ONAY-94S-SERVER-2026-10-23.md`, başka göz): 21 ONAY + 2 DÜZELT (§C transparency.locked.nasil[0] ·
// vote.weight.nasil[0]); DÜZELT baytları Python == okuyanın baytı (sha256[:12] e3f82932ee03 · 081501b9aa14; orkestra kuralı
// 10-22) → defter yine boş.
// Blok 436-S (DERSLER KARAR 131 — bedel harcanır, malzeme tüketilir): 3 ⓘ TR alanı `info-tr-onay.mjs --yaz` ile listeye girdi
// (yazan onaylamaz — KARAR 81 c); EN + `KAYIP_BEYANI` `soz-436.defter.ts`te. Onay 100 (başka göz) iki defterden de çıkarır.
// Onay 100 (`DENETIM-TR-ONAY-100-SERVER-2026-10-23.md`, başka göz): 7/7 ONAY → üç TR ⓘ alanı onaylı deftere
// (`soz-436.defter.ts` `SOZ_436_ONAYLI`, «onay 100 · sha») taşındı; defter yine boş.
// Blok 438-S (KARAR 123 S2 devamı, onay 94-S §D-2): 14 ⓘ alanında eksiz küçük «strike» → vuruş, «royale» → Royale /
// Royale maçı; `info-tr-onay.mjs --yaz` hepsini listeye koydu (yazan onaylamaz — KARAR 81 c). Onay okuması (orkestra
// açar) satırı buradan VE `info-tr-onay.json › onaysiz.tr`den aynı commit'te çıkarır.
// Onay 106 (`DENETIM-TR-ONAY-106-SERVER-438-2026-10-24.md`, başka göz): 19/19 ONAY, 0 DÜZELT («Battle Royale» başlığı dahil)
// → 14 ⓘ alanı listeden çıktı; ek391 satırları `ek391_onayli.txt`ye taşındı; defter yine boş.
// Blok 466 (KARAR 133 S1 bedel · KARAR 134 S1 LSA / kademe / yuva düğmeleri): 10 ⓘ TR alanı yeni bayt aldı;
// `info-tr-onay.mjs --yaz` hepsini listeye koydu (yazan onaylamaz — KARAR 81 c); EN + `KAYIP_BEYANI.tr` `soz-466.defter.ts`te.
// Onay okuması (orkestra açar) satırı buradan VE `info-tr-onay.json › onaysiz.tr`den aynı commit'te çıkarır.
// Onay 116 (`DENETIM-TR-ONAY-116-SERVER-466-SOZ-2026-10-24.md`, başka göz): 16/16 ONAY, 0 DÜZELT → 10 ⓘ alanı listeden
// çıktı; ek391 satırları `ek391_onayli.txt`ye taşındı; EN + `KAYIP_BEYANI.tr` `SOZ_466_ONAYLI`de; defter yine boş.
// Blok 536 d2 (orkestra, KARAR 140): ⓘ `train.ders.p04.nasil[5]` VOID koşulunu aldı → defterde, Onay 170.
// Onay 170 (`DENETIM-TR-ONAY-170-2026-10-30.md`, başka göz): ⓘ nasil[5] DÜZELT — ürün P04'te yalnız mum-gelmedi
// hâlinde VOID basar, «değme anının işlem kaydı» koşulu çıktı (okuyucunun baytı, `8650268e56e2`) → defterde, Onay 171.
// Onay 171 (`DENETIM-TR-ONAY-171-2026-10-30.md`, başka göz): 3/3 ONAY → ⓘ nasil[5] `8650268e56e2` listeden çıktı; defter yine boş.
// X32 (orkestra 2026-11-07): ⓘ `train.ders.p09…p15` yedi sayfası pilotların ⓘ sheet'inden (EN + TR pilot baytı) eklendi;
// `info-tr-onay.mjs --yaz` 81 TR alanını listeye koydu (yazan onaylamaz — KARAR 81 c) → **Onay 237** bekliyor. Onay okuması
// satırı buradan VE `info-tr-onay.json › onaysiz.tr`den aynı commit'te çıkarır.
// Onay 237 (`DENETIM-TR-ONAY-237.md`, başka göz): 80/81 aynen ONAY, `train.ders.p13.nasil[3]` DEĞİŞTİR (KARAR 150: taban tur
// bitene dek etkin; «stopsuz» → «stop olmadan») → okuyucunun EN + TR çifti yazıldı; 81 alan listeden çıktı; mühür
// `x32-train-ders-info` B4 (TR + EN sha256[:12]); defter yine boş.
// X32-y9 (orkestra 2026-11-07): ek nöbeti Y9 (cins isme yapışık ek) onaylı `train.ders.p02.nedir` «bir stopun» satırını
// buldu → «stop tetiklenirse» (anlam aynı); `info-tr-onay.mjs --yaz` listeye koydu (yazan onaylamaz — KARAR 81 c) → TR onayı
// bekliyor → **Onay 238**. Satır `ek391_onaysiz_tr.txt`te de (Y5).
// Onay 238 (`DENETIM-TR-ONAY-238.md`, başka göz): 1/1 ONAY, değişiklik yok → p02.nedir listeden çıktı; satır `ek391_onayli.txt`ye
// taşındı; mühür `ek-391` K6 (bayt + sha256[:12]); defter yine boş.
// X77 (orkestra 2026-11-09): ⓘ `train.ders.p16…p18` üç sayfası pilotların ⓘ sheet'inden eklendi; `--yaz` 30 TR alanını listeye koydu (yazan onaylamaz — KARAR 81 c) → TR Onay bekliyor.
export const SOZ_374_INFO_ONAYSIZ: string[] = [
  'train:train.ders.p16.baslik',
  'train:train.ders.p16.nasil[0]',
  'train:train.ders.p16.nasil[1]',
  'train:train.ders.p16.nasil[2]',
  'train:train.ders.p16.nasil[3]',
  'train:train.ders.p16.nasil[4]',
  'train:train.ders.p16.nasil[5]',
  'train:train.ders.p16.nasil[6]',
  'train:train.ders.p16.nedir',
  'train:train.ders.p16.prototip',
  'train:train.ders.p17.baslik',
  'train:train.ders.p17.dengeler[0]',
  'train:train.ders.p17.nasil[0]',
  'train:train.ders.p17.nasil[1]',
  'train:train.ders.p17.nasil[2]',
  'train:train.ders.p17.nasil[3]',
  'train:train.ders.p17.nasil[4]',
  'train:train.ders.p17.nasil[5]',
  'train:train.ders.p17.nedir',
  'train:train.ders.p17.prototip',
  'train:train.ders.p18.baslik',
  'train:train.ders.p18.nasil[0]',
  'train:train.ders.p18.nasil[1]',
  'train:train.ders.p18.nasil[2]',
  'train:train.ders.p18.nasil[3]',
  'train:train.ders.p18.nasil[4]',
  'train:train.ders.p18.nasil[5]',
  'train:train.ders.p18.nasil[6]',
  'train:train.ders.p18.nedir',
  'train:train.ders.p18.prototip',
];
// Blok 481 (KARAR 57 eki, onay 120 Y-1): `paket` roll = «atış» — üç TR satırı yazıldı (yazan onaylamaz, KARAR 81 c);
// onay okuması satırları buradan ve `index.json › i18n.onaysiz.tr`den aynı commit'te çıkarır (`paket-zar-481` D1).
// Onay 124 (`DENETIM-TR-ONAY-124-SERVER-WEB-481-ZAR-2026-10-26.md`, başka göz): 9/9 ONAY, 0 DÜZELT → üç satır listeden
// çıktı; mühür `paket-zar-481` D1'de (onaylı bayt sha); defter yine boş.
// Blok 506 (KUYRUK 4, KARAR 16 · tek söz): ORS adalet kartında «revealed» TR'si «açığa çıkan / açık atış / açılması» →
// «açıklanan / açıklanması» (ⓘ forge + web ile tek söz); yedi satır yazıldı (yazan onaylamaz, KARAR 81 c). Onay 152
// (başka göz) satırları buradan ve `index.json › i18n.onaysiz.tr`den aynı commit'te çıkarır (`ors-soz-506` D1).
// Onay 152 (`DENETIM-TR-ONAY-152-2026-10-27.md`, başka göz): 7/7 ONAY, 0 DÜZELT → yedi satır listeden çıktı; mühür
// `ors-soz-506` D1'de (onaylı bayt sha); defter yine boş.
// Blok 530 (iOS TI-3c P03 çağrı kartı): `train:p03.*` 17 TR satırı yazıldı (yazan onaylamaz, KARAR 81 c) ve
// `index.json › i18n.onaysiz.tr`de bekledi. Onay 155 (`DENETIM-TR-ONAY-155-2026-10-27.md`, başka göz): 15 ONAY + 2 DÜZELT
// (p03.puan · p03.almadigin; baytlar okuyanın önerisi) → 17 satır listeden çıktı; mühür `sk-train-etiket` (onaylı bayt
// sha); defter yine boş.
// Blok 531 (iOS TI-3d P04 bölge kartı): `train:p04.*` 16 TR satırı yazıldı ve `onaysiz.tr`de bekledi. Onay 156
// (`DENETIM-TR-ONAY-156-2026-10-28.md`, başka göz): 16/16 ONAY, 0 DÜZELT → 16 satır listeden çıktı; mühür `sk-train-etiket`; defter yine boş.
// Blok 533 (R1 Server, KARAR 138): P03/P05 push başlığı 2 TR satırı kod içinde doğdu (`sunucu.isleri.ts` › `turOlayiPushMetni`,
// P02 `sinyalPushMetni` emsali; i18n defterine hiç girmedi). Onay 157 (`DENETIM-TR-ONAY-157-2026-10-28.md`, başka göz): 2/2 ONAY,
// 0 DÜZELT → mühür `sk-train-etiket` ONAY_157 (onaylı bayt sha); defter yine boş.
// Blok 534 (iOS R2 ERTESI_GUN, KARAR 139): `train:durum.yeniSeferAcilis` 1 TR satırı yazıldı (sk-534-metin 4c8d2667; o commit
// `onaysiz.tr`ye eklemeyi atlamıştı). Onay 158 (`DENETIM-TR-ONAY-158-2026-10-29.md`, başka göz): 1/1 ONAY, 0 DÜZELT → mühür
// `sk-train-etiket` ONAY_158 (onaylı bayt sha); defter yine boş.
// Blok 534-c (iOS R2 canlı görünür durum): 12 `train:` TR satırı yazıldı (sk-534c-metin fa793d06, defterde). Onay 159
// (`DENETIM-TR-ONAY-159-2026-10-29.md`, başka göz): 12/12 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_159; defter yine boş.
// Blok 534-e (iOS R2 karne/defter): 28 `train:` TR satırı yazıldı (sk-534c-metin 3230228c, defterde). Onay 160
// (`DENETIM-TR-ONAY-160-2026-10-29.md`, başka göz): 28/28 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_160; defter yine boş.
// Blok 534-e (Onay 160 rol kararı): 4 `train:` TR satırı yazıldı (sk-534c-metin effce0dc, defterde). Onay 161
// (`DENETIM-TR-ONAY-161-2026-10-29.md`, başka göz): 4/4 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_161; defter yine boş.
// Blok 534-d1 (iniş denetimi D1/D2): 5 `train:` TR satırı yazıldı (sk-534c-metin 22763cd9, defterde). Onay 162
// (`DENETIM-TR-ONAY-162-2026-10-29.md`, başka göz): 5/5 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_162; defter yine boş.
// Blok 534-d2 (yeniden iniş denetimi D3′): 2 `train:` TR satırı yazıldı (sk-534c-metin 6e78967d, defterde). Onay 163
// (`DENETIM-TR-ONAY-163-2026-10-29.md`, başka göz): TR 2/2 ONAY (EN çoğul DÜZELT ayrı) → mühür `sk-train-etiket` ONAY_163; defter yine boş.
// Blok 534-d3 (Onay 163 EN çoğul DÜZELT, orkestra K1): `p05.mum` → `p05.mum_one/_other` (TR «{{p1}} mum» ×2, yeni satır,
// defterde) → Onay 164 bekliyor; ONAY_163'ten `p05.mum` mührü gerekçeli notla çıktı.
// Blok 534-d3 (orkestra K2): P01 SÜRE + P05 neden ×3 (pilot baytı) → defterde, Onay 164.
// Onay 164 (`DENETIM-TR-ONAY-164-2026-10-29.md`, başka göz): 6/6 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_164; defter yine boş.
// Blok 534-d4 (orkestra K2-1): P05 kaçırılan tur nedeni ×2 (`back` · `expired`, pilot baytı P05-T030:625) → defterde, Onay 165.
// Onay 165 (`DENETIM-TR-ONAY-165-2026-10-29.md`, başka göz): 2/2 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_165; defter yine boş.
// Blok 534-d5 (orkestra Z): defter tur rozeti pilot baytı — P05 RED/KIRMIZI · NO DECISION/KARAR YOK (P05-T030:635) + P01
// «{{p1}} HIT»/«{{p1}} GELDİ» (P01-T024:667) → defterde, Onay 166.
// Onay 166 (`DENETIM-TR-ONAY-166-2026-10-29.md`, başka göz): 3/3 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_166; defter yine boş.
// Blok 534-d6 Ek: P01 açık tur bileti rozeti LOCKED/KİLİTLİ (P01-T024:666) → defterde, Onay 167.
// Onay 167 (`DENETIM-TR-ONAY-167-2026-10-29.md`, başka göz): 1/1 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_167; defter yine boş.
// Blok 536 (KARAR 140): P04 bölge VOID durumu + «değdi» / «VOID» olay cümlesi (pilot baytı P04-T013:266 · :561 · :566)
// → defterde, onay okuması bekliyor (yazan onaylamaz — KARAR 81 c); onay satırı buradan ve `index.json`dan aynı commit'te çıkarır.
// Onay 168 (`DENETIM-TR-ONAY-168-2026-10-30.md`, başka göz): 2/3 ONAY, 1 DÜZELT → `p04.durum.void` + `p04.olay.degdi` mühür
// `sk-train-etiket` ONAY_168; `p04.olay.void` yeni bayt («bir dakikanın fiyat kaydı yok», orkestra d1 · KARAR 61) → defterde, Onay 169.
// Onay 169 (`DENETIM-TR-ONAY-169-2026-10-30.md`, başka göz): `p04.olay.void` ONAY → mühür `sk-train-etiket` ONAY_169; defter yine boş.
// S-P06 · P06-PLAN §4 S4: zamana-yayma parça dolumu zil cümlesi (pilotta yok; rozet «SLICE n / N»/«PARÇA n / N» sözüyle,
// orkestra Onay 189 numarası) → defterde, onay okuması bekliyor (yazan onaylamaz — KARAR 81 c).
// Onay 189 (`DENETIM-TR-ONAY-189-2026-11-01.md`, başka göz): 1/1 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_189; defter yine boş.
// P06 kapanış Z1: parçalı kalıbın kart süresi `train:kart.yayma.<aralik>` (pilot P06 kare 1 «7 GÜN · GÜNDE 1 PARÇA»; 1m/1h/4h
// yazanın) → defterde, Onay 196 bekledi. Onay 196 (`DENETIM-TR-ONAY-196-2026-11-01.md`, başka göz): 8/8 ONAY, 0 DÜZELT → mühür
// `sk-train-etiket` ONAY_196 (+ EN ONAY_196_EN); defter yine boş.
// S-P07 · P07-PLAN §4 S7: likidite dolum zili (`train:likidite.olay.dolum`; pilotta zil yok, söz pilotun kare 3 «ROUND
// SCORE / TUR PUANI» ve «fill from the book / defterden» sözleriyle) → defterde, Onay 197 bekledi. Onay 197
// (`DENETIM-INIS-SP07-2026-11-01.md`, başka göz): EN ONAY · TR DÜZELT («defter» yalın = ledger, KARAR 57 → «emir defteri») →
// düzeltilmiş bayt mühür `sk-train-etiket` ONAY_197 (+ EN ONAY_197_EN); defter yine boş.
// P07 kapanış K1: likidite ders kartı süresi `train:kart.birTur` (pilot P07:67 «ONE ROUND ~1 MIN» / «BİR TUR ~1 DK», sayı
// yer tutucuda) → defterde, Onay 205 bekledi. Onay 205 (orkestra, pilot P07 data-en/data-tr ile birebir): EN + TR ONAY →
// mühür `sk-train-etiket` ONAY_205 (+ EN ONAY_205_EN); defter yine boş.
// S-P08 (P08-PLAN §3 · §4 S2/S6): ders kartı bitiş satırı + pozisyon ara hâlleri/uyarı/kısıldı/RED (pilot P08 baytları
// :225 · :374-376) + funding zili → defterde, Onay 207 bekledi. Onay 207 (`DENETIM-INIS-SP08-2026-11-02.md`): 5 ONAY · 3 DÜZELT
// (KARAR 57: P08 TR onaylı içerik «likidasyon/likide» → tasfiyeEdiliyor · uyari · red) → mühür `sk-train-etiket` ONAY_207
// (+ EN ONAY_207_EN); defter yine boş.
// I-P09b denetim Z2 (2026-11-02): P09 karne seri satırı `train:p09.seriSatiri` (pilot P09-T012 :602 EN/TR baytı; iOS yalnız gerçek
// `odul.gold` varken çizer) → defterde, Onay 211 bekledi. Onay 211 (`DENETIM-TR-ONAY-211-2026-11-02.md`, başka göz): 1/1 ONAY, 0 DÜZELT
// → mühür `sk-train-etiket` ONAY_211 (+ EN ONAY_211_EN); defter yine boş.
// S-P09-4 (EXPIRE d1): tur/sefer durumu `train:durum.suresiDoldu` + 7. gün dönüş zili `train:p09.sure.hatirlat` + karne
// sebep satırı `train:p09.sure.kapandi` (pilotta yok; söz EXPIRE d1 E4 · KARAR 57 m3 «SÜRESİ DOLDU» eşlemesi) → defterde,
// onay okuması bekledi. Onay 212 (`DENETIM-TR-ONAY-212-2026-11-02.md`, başka göz): 2 ONAY · 1 DÜZELT («gündür») → mühür
// `sk-train-etiket` ONAY_212 (+ EN ONAY_212_EN; `p09.seriYok` · `p09.seriSatiri` yeniden onay aynı Onay'da); defter yine boş.
// 554 4xx-3 (iOS 9dd01596): m3 kök durum ailesinin dürüst 4xx satırı `durum.istekReddi` · `piyasa.hata.istekReddi` (iOS'ta doğar,
// Server aynası `i18n-tohum --ref 9dd01596`) → defterde, onay okuması bekledi. Onay 213 (`DENETIM-TR-ONAY-213-2026-11-02.md`,
// başka göz): 2/2 ONAY, bayt aynen → mühür `tr-onay-213-m3` ONAY_213_M3 (+ EN); defter yine boş.
// I-P08c (548, P08 KUYRUK #2): ⓘ ikinci katman başlıkları `train:p08.simdiAcarsan` · `train:p08.seninki` (pilot P08-T004 sheetHTML
// :296 · :305 EN/TR baytı) → defterde, Onay 213 bekledi. Onay 213 (`DENETIM-TR-ONAY-213-2026-11-02.md`, başka göz): 2/2 ONAY, 0 DÜZELT
// → mühür `sk-train-etiket` ONAY_213 (+ EN ONAY_213_EN); defter yine boş.
// I-P09c D1 (546): eski build'in tanımadığı derste START yerine `train:kart.guncelle` (EN/TR sunucuda doğdu; emsal iOS
// `errors.tpsl.clientOutdated` «… için uygulamayı güncelle») → defterde, Onay 217 bekledi. Onay 217 (`DENETIM-TR-ONAY-217-2026-11-02.md`,
// başka göz): 1/1 ONAY, 0 DÜZELT → mühür `sk-train-etiket` ONAY_217 (+ EN ONAY_217_EN); defter yine boş.
// 4c S-P04-SURE (P09-PLAN :424): P04 yarım tur 7. gün dönüş zili `train:p04.sure.hatirlat` + karne sebep satırı
// `train:p04.sure.kapandi` (Onay 212 P09 kalıbının bölge sözüyle) → defterde, Onay 216 bekledi (215 549 zaman birimlerinin).
// Onay 216 (`DENETIM-TR-ONAY-216-2026-11-02.md`, başka göz): 2/2 ONAY, bayt aynen → mühür `tr-onay-216-p04` ONAY_216 (+ EN);
// defter yine boş.
// S-P10-1 (P10-PLAN §3 Dalga 1, Onay listesi): P10 kart `tahmin` + `hata.PENCERE_ESKI` + iOS tuş/etiket/ara hâl/karne/olay/süre
// metinleri (65 anahtar) → defterde, Onay 220 bekledi. Onay 220 (`DENETIM-TR-ONAY-220-2026-11-05.md`, başka göz): 64 ONAY · 1 DÜZELT
// (`p10.ort` «ORT.») → mühür `sk-train-etiket` ONAY_220 (+ EN). İki satır onaydan SONRA değişti (KARAR 121 `ek_391`: «coinin» →
// «coin için»; yazan onaylamaz, KARAR 81 c) → yeniden okuma bekledi. Onay 220 ek (aynı denetim dosyasının sonu): 2/2 ONAY, bayt
// aynen → mühür `sk-train-etiket` onay 220 testinin `EK`i; defter yine boş.
// P10 KUYRUK K23 (orkestra 11-06): TR alt satır `train:p10.defter.bos` başlığın (`p10.tahminYok`) tekrarıydı → yeni söz
// «Henüz bir tahmin kilitlemedin.» (EN «No guesses yet.» anlamı; P10'da tahmin kilitlenince var olur) → defterde, Onay 222 bekledi.
// Onay 222 (`DENETIM-TR-ONAY-222.md`, başka göz): 1/1 ONAY, bayt aynen → mühür `sk-train-etiket` onay 220 testinin `ONAY_222`i;
// defter yine boş.
// S-P11-1 (P11-PLAN §3 Dalga 1, Onay listesi): P11 kart `mumSecimi` + iOS tuş/etiket/bilet/«aynı ücret»/defter/karne/ara hâl
// metinleri (38 anahtar; pilotun onaylı baytları temel, Onay 128 ara hâl 5 yalnız sayısız ilk cümle) → defterde, Onay (orkestra
// numara verir) bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 223 (`DENETIM-TR-ONAY-223.md`, başka göz): 38/38 ONAY, bayt aynen → mühür `sk-train-etiket` ONAY_223 (+ EN); defter yine boş.
// S-P14-1 (542, 11-06; iniş d2bf76dd · ab1fe463): 17 `train:p14.*` sözü 544'ün I-P14 iskeleti için. 15'i pilot P14 baytı, TR Onay 132 (+ 136) ile onaylı; `p14.nakit` TR Onay 224 baytı («SANAL $»)
// (ADIM · HIZLI PLAN BAŞLANGICI · YETİŞ · YUMUŞAK · ORTA · PAHALI · UCUZ · DEĞERLEME GÖSTERGESİ · GÜNLÜK KAPANIŞ · gösterge … gün ·
// «Gösterge yok: günlük kapanışlar gelmedi. BAŞLAT kilitli.» · NAKİT · VIRTUAL $ · DÜZ · HIZLI · şerit üçlüsü). Yeni tek söz
// `p14.iskelet` (pilotta yok) → defterde, Onay 224 bekledi (yazan onaylamaz, KARAR 81 c). Onay 224 (`DENETIM-TR-ONAY-224.md`, başka göz):
// `p14.iskelet` ONAY (EN orkestra KARARI «goes live» → «is released», LIVE rozetiyle karışmasın; TR aynı) · `p14.nakit` TR RED
// «NAKİT · VIRTUAL $» → «NAKİT · SANAL $» (KARAR 52 g / 57; Onay 132 NOT-1) → mühür `sk-train-p14-sozlesme` ONAY_224; defter yine boş.
// S-P12-1 (P12-PLAN §3 Onay TR listesi): P12 iOS tuş (ŞİMDİ KAPAT · TUT) / VoiceOver / bilet (TUTMA) / ara hâl / «Son tur, sonrası» /
// ayna / defter metinleri (53 anahtar; pilotun onaylı baytları temel, Onay 128 ara hâl 5 yalnız sayısız ilk cümle) → defterde,
// Onay 226'yı bekledi. Yazan onaylamaz (KARAR 81 c).
// Onay 226 (`DENETIM-TR-ONAY-226.md`, başka göz): 53/53 ONAY, değişiklik yok → mühür `sk-train-etiket` ONAY_226 (+ EN); defter yine boş.
// S-P14-2b (P14-PLAN d1 K8): P14 kendi zil sözü — adım başına iki plan aldı · yalnız düz aldı · VOID. Yazan onaylamaz
// (KARAR 81 c) → yeni TR Onay numarasını bekler.
// S-P14-2b orkestra KARARI (544 bulgusu): P14 kare 2'nin eksik sözleri — gösterge şeridi pay satırı (pay > 0 · pay 0), özet HIZLI
// satırı, özet ücret etiketi + değeri; pilot P14 :356 · :528 · :542-543 baytları. TR Onay 228 (orkestra ayırdı).
// Onay 228 (DENETIM-TR-ONAY-228.md, başka göz): S-P14-2b'nin 8 sözü ONAY (1 bayt: `p14.olay.adim.duz` «düz plan … hızlı plan») → defter boş.
// S-P15-1 (P15-PLAN §3 Dalga 2, Onay listesi): P15 iOS nöbet/çağrı/rozet/seçim/defter/karne/VOID/ara hâl metinleri (53 anahtar;
// pilot P15-T099 baytları; ortak rol sözleri P03/P10/etiket anahtarlarından okunur, kopya yok) → defterde, Onay (orkestra numara
// verir) bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 227 (`DENETIM-TR-ONAY-227.md`, başka göz): 53 satır ONAY, 1 bayt (`p15.cevrimdisi` «akışı» → «verisi»: «akış» bu
// derste ölçülen sınıfın adı) → mühür `sk-train-etiket` ONAY_227 (+ EN); defter yine boş.
// M3-sebep (544 bulgusu, rol kuralı, orkestra 11-07): M3 piyasa kilit/hata sebep sözleri (`SKPiyasaBirincilTus` sebep satırı ·
// `SKPiyasaHatasi`) BÜYÜK harfti, ders sebepleri cümle biçimi — aynı rol iki yazım. 17 `m3:` sözü (15 `piyasa.hata.*` + `piyasa.form.eksik`
// + `piyasa.emir.eksik`) cümle biçimine döndü, anlam ve sayılar aynı → defterde, Onay 230'u bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 230 (`DENETIM-TR-ONAY-230.md`, başka göz): 17/17 ONAY, değişiklik yok → mühür `m3-sebep-rol` R6 ONAY_230 (+ EN); defter yine boş.
// Onay 229 (DENETIM-TR-ONAY-229.md, başka göz): S-P14-2c'nin 6 kart sözü ONAY, değişiklik yok → defter boş.
// S-P16-M (orkestra KARARI 11-07, KARAR 138): P16 itki çağrısı push başlığı kod içinden i18n kataloğuna doğdu
// (`train:push.baslik.p16`; P15'inki S-P15-3a'da) → defterde, iki başlık tek Onay 231'de okunur. Yazan onaylamaz (KARAR 81 c).
// S-P15-3a (orkestra KARARI 11-07, KARAR 138 · DENETIM-INIS-SP15-2 N1): P15 push başlığı kod içinden i18n kataloğuna doğdu
// (`train:push.baslik.p15`, S12 «kendi metni»; çağrı açılışında akış ölçülmemiş → «squeeze/sıkışma», nöbet sözüyle aynı kök) +
// `train:p15.karne.bos` (pilot baytı, iOS I-P15b) → defterde, P16 push başlığıyla tek Onay 231. Yazan onaylamaz (KARAR 81 c).
// Onay 231 (`DENETIM-TR-ONAY-231.md`, başka göz): 3/3 ONAY, değişiklik yok («squeeze/sıkışma» sapması KABUL, KARAR 10) → mühür
// `sk-train-etiket` «onay 231» (+ EN); defter yine boş.
// S-P12-2 (orkestra 11-07): `p12.void` «VOID» (EN = TR aynı bayt, KARAR 57 terim ailesi; pilot :535 defter SONRA hücresi + :628 ayna
// «· 1 VOID») → defterde, S-P12-2'nin TR Onay'ını bekliyor. Yazan onaylamaz (KARAR 81 c).
// S-P12-2 (orkestra 11-07): EN `izleniyor` çoğul çifti `p12.cumle.izleniyor_one/_other` (TR one = other) → Onay 232.
// Onay 232 (`DENETIM-TR-ONAY-232.md`, başka göz): 3/3 ONAY, değişiklik yok (izleniyor pilot :515 bayt bayt) → mühür `sk-train-etiket`
// «onay 232» (+ EN); defter yine boş.
// S-P12-3 (orkestra 11-07, 543 önerisi): ders kartı «MIRROR IN» satırının iki GENEL sözü (P12'ye özel değil; ileride başka derslerin
// «sonuç şurada» satırı da kullanır) `kart.aynaYeri` «MIRROR IN»/«AYNA» · `kart.aynaYeri.deger` «TRAIN › PROGRESS»/«TRAIN › İLERLEME»
// (pilot P12-T067:63) → defterde, Onay 234 bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 234 (`DENETIM-TR-ONAY-234.md`, başka göz): ONAY, ayraç «·» → «›» (aynı kartın «FUN › TERMINAL» satırı) → mühür `sk-train-etiket`
// «onay 234» (+ EN); defter yine boş.
// S-P14-2d (orkestra 11-07, 544 I-P14b bulgusu): P14 kare 3 · kare 4 · giriş durumunun eksik 45 pilot sözü (pilot P14 baytı;
// var olan rol sözleri yeniden kullanıldı, liste testte) + 548'in 2 eki (dolum defteri sayacı :603, kaynak etiketi :610). TR Onay 233 bekler. Yazan onaylamaz (KARAR 81 c).
// Onay 233 (DENETIM-TR-ONAY-233.md, başka göz): S-P14-2d'nin 45 sözü ONAY + 2 bayt kararı (a) `p14.karne.nakitBitis` «nakit …» (b) ortak
// `ikiplan.berabere` TR «NEREDEYSE BERABERE {{p1}}» → mühür `sk-train-p14-sozlesme` ONAY_233.
// Onay 236 (DENETIM-TR-ONAY-236.md, başka göz): 548 eki 3 söz (dolum defteri sayacı :603 · kaynak etiketi :610) ONAY, değişiklik yok
// (EN tekil «STEP» doğru) → mühür ONAY_236; defter boş.
// S-P16-1 (P16-PLAN §3 Dalga 2, Onay listesi): P16 iOS nöbet/çağrı/dört yol/defter/karne/VOID/ara hâl metinleri (56 anahtar;
// pilot P16-T106 baytları; ortak rol sözleri P10 karne · P09 KARARSIZ · P15 · P03 anahtarlarından okunur, kopya yok) → defterde,
// Onay (orkestra numara verir) bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 235 (`DENETIM-TR-ONAY-235.md`, başka göz): 56/56 ONAY, değişiklik yok (pilot baytı) → mühür `sk-train-etiket` «onay 235»
// (+ EN); defter yine boş.
// X20b (orkestra 11-07): P15 ders kartı akış kapsam satırının etiketi `kart.akisKapsam` «MEASURED»/«ÖLÇÜM» (pilot P15-T099:88 dt,
// bayt aynen; değer satırı `p15.kapsam.tam|kismi`) → defterde, TR Onay okuması orkestranın. Yazan onaylamaz (KARAR 81 c).
// Onay 241 (DENETIM-TR-ONAY-241.md, başka göz): «ÖLÇÜM» 1/1 ONAY, pilot baytı aynen, değişiklik yok → mühür `sk-train-etiket`
// «onay 241»; defter boş.
// S-P16-1n (orkestra 11-07, 546 iOS bulgusu): P16 kart satırı `kart.itki_one/_other` (TR one = other) + 5 ara hâl sözü
// (kapanış notu · mum okunuyor · karar yok · karar mumu · çağrı satırı) — pilot P16-T106 baytı (:87 · :646–650 · :668). TR Onay bekler.
// `p16.kararMumu`: pilot EN «Decided at candle j of 12», TR «Karar j. mumda» (toplam yok). I5 (EN = TR yer tutucu) için EN «of {{p2}}»
// düştü → «Decided at candle {{p1}}» (12 sabit yazılmaz: M ders sabiti). Onay okuması TR baytını okudu (EN sapması TR'yi değiştirmez).
// Yazan onaylamaz (KARAR 81 c).
// Onay 242 (`DENETIM-TR-ONAY-242.md`, başka göz): 7/7 ONAY, düzeltme yok → mühür `sk-train-etiket` «onay 242» (+ EN); defter boş.
// S-P16-3 (orkestra 11-07, 546 notu · KARAR 61): P16 karne bekleme satırı `p16.karakter.bekliyor` — pilot P16-T106 :823 `k5-c1`
// baytı (ROUND = 6 yazılı, `p15.karakter.bekliyor` ile aynı rol ve biçim). TR Onay bekler. Yazan onaylamaz (KARAR 81 c).
// Onay 247 (`DENETIM-TR-ONAY-247.md`, başka göz): 1/1 ONAY, bayt aynen → mühür `sk-train-etiket` «onay 247» (+ EN); defter boş.
// X56-S (orkestra 11-07, 547 iOS bulgusu · KARAR 140 emsali): P01 · P11 tur olay cümleleri `train:p01.olay.*` · `train:p11.olay.*` —
// pilot kare 2 `#son2` baytı (P01-T024:655-656 · P11-T130:613-616); P11'in «TP geldi ama net eksi» dalı `tpVurduEksi` (brüt + net).
// `${r.res}` iki anahtara açıldı (TP · SL harfi literal). {{p1}} tur sırası · {{p2}} net · {{p3}} brüt (sunucu değeri, KARAR 61).
// TR Onay bekler. Yazan onaylamaz (KARAR 81 c).
// Onay 249 (`DENETIM-TR-ONAY-249.md`, başka göz): 7/7 ONAY, bayt aynen → mühür `sk-train-etiket` «onay 249» (+ EN); defter boş.
// S-P17-1 (P17-PLAN §3 Dalga 2, Onay TR listesi): P17 kart · taslak (KABUL/RET/YENİDEN) · ret (+ ZIYARET_YOK) · olay · okuma ve
// değme satırları · tur/ders karnesi · süre zili metinleri (64 anahtar; pilot P17-T110 baytları). Ürün sözleri (pilotta yok ya da
// değişti): `p17.ret.MAXZ` P04 rolü (d1 K5, pilot «yer açılır» üründe yanlış) · `p17.ret.TUR_DOLU` · `p17.sure.*` (P04 eşi, P17
// fiili «işaretle») · `p17.kilit.*` P09 `p09.kilit.*` deseni (önizleme sebebi; orkestra 11-07 Q1) · `p17.atrBaslik` (Q2) · `p17.yuva`/`p17.olay.flat|expired|FIYATA_YAKIN` yer tutuculu (sabitten). EN «no points» (Onay 169 §e). Ortak rol
// sözleri var olan anahtardan okunur, kopya yok (P04 taraf/durum/tablo/değdi/uzaklık · P09 tur/karne/doğru · `durum.*` · `kok.apple`).
// Onay (orkestra numara verir) bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 248 (`DENETIM-TR-ONAY-248.md`, başka göz): 62/64 aynen ONAY; iki ret satırı P04 sözüne hizalandı (EN+TR, S-P17-1m:
// `p17.ret.FIYATI_KAPSIYOR` «The zone covers the live price. Mark it above or below.» / «Bölge canlı fiyatı içine alıyor. Fiyatın üstüne
// ya da altına işaretle.» · `p17.ret.FIYATA_YAKIN` «Too close to the live price. Leave at least {{p1}} ATR.» / «Canlı fiyata çok yakın.
// En az {{p1}} ATR boşluk bırak.»; yer tutucu aynası aynı) → mühür `sk-train-etiket` «onay 248» (+ EN); defter boş.
// S-P18-1 (P18-PLAN §3 Dalga 2 · «Onay TR listesi»): P18 kart/nöbet/çağrı/dört okuma/ölçü/durum/defter/karne metinleri (54 anahtar;
// pilot P18-T095 baytları + plan S10 yeni çiftleri: `kart.buPencereEtiket` · `pencereSuruyor` · `olcu.farkPayi` · `deneme` · `red.*`;
// ortak rol sözleri P10 karne · P15 · P16 · P03 · ikiplan anahtarlarından okunur, kopya yok) → defterde, Onay (orkestra numara verir)
// bekliyor. Yazan onaylamaz (KARAR 81 c).
// Onay 243 (`DENETIM-TR-ONAY-243.md`, başka göz): 54 satır ONAY — 52 bayt aynen, iki TR düzeltmesi (`p18.red.pencereKullanildi`
// «Bu pencerenin kartı zaten var.» · `p18.red.kartAcik` «Bir kart zaten açık.»; EN aynı); `p18.bant` «yatay» adlı istisnası ONAY
// (Onay 212 C.2) → mühür `sk-train-etiket` «onay 243» (+ EN); defter yine boş.
// X63 (orkestra 11-08): P18 olay zilleri 3 + `p18.void.offline` + `p18.okumaKisa` → Onay 255 (`DENETIM-TR-ONAY-255.md`) 5/5 ONAY, bayt
// aynen → mühür `sk-train-etiket` «onay 255»; defter yine boş.
export const SOZ_374_I18N_ONAYSIZ: string[] = [];
