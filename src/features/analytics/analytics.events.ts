/**
 * OLAY ADI DEFTERİ — `/analytics/events` beyaz listesi (2026-08-22 · PK-teknik-17)
 *
 * ═══ KUSUR NEYDİ ═════════════════════════════════════════════════════════
 * `analytics.route.ts`in `name` alanındaki TEK koruma `/^[a-z][a-z0-9_]*$/`
 * idi: yani "snake_case olsun" — başka hiçbir şey. Depo genelinde
 * `ALLOWED_EVENTS|allowedEvents|EVENT_WHITELIST` grep'i SIFIR isabetti.
 * Taksonomi diye bir şey YOKTU; her yeni çağrı yeri kendi adını icat
 * edebiliyordu ve sunucu hepsini 202 ile kabul ediyordu.
 *
 * Bunun ne demek olduğu istemcide ölçüldü: aynı AN (gerçek parayla satın
 * alma BAŞARILI) üç ayrı adla yazılmıştı —
 *   `purchase_success` · `founder_offer_purchase_success` · `event_pack_purchase`
 * — ve `funnel.service.ts` `payerRate`i yalnız birincisini okuyordu. Oyunun
 * EN PAHALI ürünü huninin payına hiç girmiyordu. Kimse yalan söylemedi;
 * defter olmadığı için kimse fark edemedi.
 *
 * ═══ NEDEN BEYAZ LİSTE (kara liste ya da uyarı DEĞİL) ════════════════════
 * Uyarı logu, kimse bakmazsa hiçbir şeydir; bu depoda ölçülmüş bir kusur
 * ("sessiz sıfır") tam olarak böyle doğar. 400 ise İSTEMCİ GELİŞTİRİCİSİNİN
 * ilk denemesinde patlar: yeni bir ad icat eden çağrı yeri, sürüme girmeden
 * önce buraya uğramak ZORUNDA kalır. Defter böylece kod incelemesinin
 * hatırlamasına değil, derlemeye/teste bağlanır.
 *
 * ═══ 🔴 LİSTE NASIL ÜRETİLDİ — UYDURULMADI, ÖLÇÜLDÜ ══════════════════════
 * Kaynak: iOS ağacındaki `track(` / `trackPurchase(` / `trackPurchaseStart(`
 * çağrılarının düz literal ilk argümanları (yorumlar ayıklanarak, 2026-08-22
 * taraması: 75 çağrı yeri → 46 ad) + ölçülemeyen üç kalem elle eklendi:
 *   • `purchase_fail_post` — üçlü ifadeden gelir (`paymentTaken ? … : …`),
 *     literal taramasına düşmez ama CANLI yazılır.
 *   • `founder_offer_purchase_success`, `event_pack_purchase` — bugün
 *     kaynakta YOK (PK-teknik-17 ikisini `purchase_success`e birleştirdi)
 *     ama SAHADAKİ ESKİ BUILD'LER hâlâ yazıyor.
 *   • `founder_first_win_nudge` — git geçmişinde silinmiş, yayınlanmış bir
 *     build'de yaşıyor.
 * Ve `site_view`: bugün rotayı HİÇ kullanmıyor (`site-telemetry.ts` doğrudan
 * `prisma.analyticsEvent.create` yazıyor), yine de deftere konuyor —
 * yarın o hat rotaya taşınırsa 400 duvarına toslamasın.
 *
 * ⚠ LEGACY KALEMLER SİLİNEMEZ. Bu defterin BİRİNCİ riski kendisidir: eksik
 * bir liste, kapatmak için doğduğu kusurun İKİZİNİ üretir (ölçüm sessizce
 * düşer). Sahadaki bir build'in yazdığı ad, o build ölene kadar burada
 * kalır. Kalemi silmek "artık göndermiyoruz" demek değildir — "artık
 * KAYDETMİYORUZ" demektir.
 *
 * ⚠ YENİ OLAY EKLEYEN: adı BURAYA da yaz. iOS tarafındaki
 * `tools/numbers/olay_taksonomi_guard.py` R5 kuralı iki tarafı karşılaştırır
 * ve defterde olmayan her istemci adını KIRMIZI basar.
 */

/** Açılış · gezinme · oturum. */
const CEKIRDEK = [
  'app_open',
  'screen_view',
  // AYAR SATIRI (PK-surec-19, 2026-09-10) — Ayarlar'daki 14 satırın hangisinin
  // ölü olduğu ölçülemiyordu; olay defterde OLMADAN iOS yazamaz (beyaz liste
  // 50'lik toplu gövdeyi 400'e düşürür ve istemci kuyruğu zehirlenir —
  // `ayar_satiri_olay_guard` SIRAYI çiviler: ÖNCE defter + deploy, SONRA iOS).
  // props: { row: <snake_case satır adı> }.
  'settings_row_tap',
  'login',
  'signup',
  'guest_link_self_repaired',
] as const;

/**
 * PARA — huninin alt yarısı. `purchase_success` artık BEŞ rayın da tek adı
 * (`kind`: sub · gold · pack · founder · event); ayrım props'ta yaşar.
 */
const PARA = [
  'paywall_view',
  'purchase_start',
  'purchase_success',
  'purchase_fail',
  'purchase_fail_post',
  'purchase_cancel',
  'purchase_unknown_result',
  'store_view',
  'store_tab_view',
  'offers_rail_view',
  'offers_rail_tap',
  'low_gold_chip_view',
  'low_gold_chip_tap',
  'founder_offer_view',
  'founder_offer_purchase_tap',
  'founder_peak_view',
  'founder_peak_dismiss',
  'rewarded_ad_tap',
  'rewarded_ad_completed',
  'rewarded_ad_dismissed',
] as const;

/** Oyun — Trade · LFA · Quest · Streak · kimlik · dojo. */
const OYUN = [
  'trade_submit',
  'trade_filled',
  'quest_claimed',
  'daily_return_scene_open',
  'daily_return_claim',
  'doctrine_invested',
  'mantra_unlocked',
  'reforge_trial_start',
  'identity_rail_tap',
  'identity_reveal_view',
  'identity_reveal_tap',
  'identity_reveal_dismiss',
  'identity_set_complete',
  'identity_showcase_reveal',
  // GÖRÜNÜM SLOTU (indeks:21.6, 2026-09-10) — Dōjō'daki "HÂLİNİ KUŞAN"
  // şeridinde bir hâl seçildiğinde. Kozmetik: skora/çarpana/drop'a sıfır
  // temas. Defterde OLMASAYDI beyaz liste onu 400'e düşürürdü ve olay hiç
  // kaydedilmezdi — `olay_taksonomi_guard` (iOS) tam da bunu ölçüyor.
  'worn_state_pick',
  'fightarena_bout_start',
  'fightarena_bout_finish',
  'fightarena_stance_equipped',
  // 2026-09-10 — istemci bu olayı YAZIYORDU, defter onu TANIMIYORDU: beyaz
  // liste 400'e düşürüyor ve olay hiç kaydedilmiyordu. Sessiz kayıp; iOS'un
  // `olay_taksonomi_guard`ı yakaladı. Kayıt, kaydın kendisinden sonra geldi.
  'fightarena_ladder_advance',
] as const;

/** İlk oturum · izin istemi (auth SONRASI kanal). */
const ONBOARDING = [
  'onboarding_carousel_view',
  'onboarding_carousel_complete',
  'push_preprompt_shown',
  'push_preprompt_accept',
  'push_preprompt_decline',
] as const;

/** Rotayı bugün kullanmayan ama tabloda yaşayan ad (web tarafı). */
const WEB = ['site_view'] as const;

/**
 * 🔴 SAHADAKİ ESKİ BUILD'LERİN ADLARI — kaynakta YOK, canlıda VAR.
 * Silinmesi, güncellemeyi almamış oyuncunun olayını 400'e düşürür.
 * Ayrı dizi tutulur ki bir sonraki okuyucu bunları "kullanılmıyor" sanıp
 * temizlik yapmasın: burası çöp değil, GEÇİŞ DÖNEMİDİR.
 */
export const LEGACY_EVENTS = [
  // PK-teknik-17 öncesi: satın alma başarısının üç adından ikisi.
  'founder_offer_purchase_success',
  'event_pack_purchase',
  // Kaynaktan kaldırılmış eski dürtme olayı (git geçmişinde ölçüldü).
  'founder_first_win_nudge',
] as const;

/**
 * Kabul edilen olay adlarının TAMAMI. `Set` — arama O(1) ve `.size` testin
 * VAKUM iddiası için tek satırda okunabilir olsun diye.
 */
export const ALLOWED_EVENTS: ReadonlySet<string> = new Set<string>([
  ...CEKIRDEK,
  ...PARA,
  ...OYUN,
  ...ONBOARDING,
  ...WEB,
  ...LEGACY_EVENTS,
]);

export function isAllowedEvent(name: string): boolean {
  return ALLOWED_EVENTS.has(name);
}
