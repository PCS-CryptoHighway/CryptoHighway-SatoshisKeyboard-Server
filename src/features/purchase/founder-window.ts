/**
 * FOUNDER PENCERESİ — SAF KARAR (2026-09-17 · hüküm 21.278).
 *
 * ═══ NEDEN AYRI BİR DOSYA ════════════════════════════════════════════════
 * 2026-09-17'de ölçüldü: 72 saatlik Genesis Founder penceresi YALNIZ teklif
 * rayında uygulanıyordu (`store-offer.service.ts`: `now >= windowEndsAt →
 * unavailable`). Satın alma yolunda (`purchase.service.ts` PACK dalı) pencere
 * HİÇ SORULMUYORDU; satışı durduran tek koşul `pack.active` idi. Katalog ucu
 * da pencereyi süzmüyor, yalnız alan olarak döndürüyordu.
 *
 * Sonuç (bugün GİZLİ, çünkü `genesis_founder active=false`): paket açıldığı
 * an, penceresi DOLMUŞ bir oyuncu satın almayı tamamlayabilirdi. Teklif rayı
 * ona kartı göstermez ama ödeme kapısı kabul ederdi — yani "ilk 72 saat"
 * cümlesi bir KITLIK İDDİASI olarak yalan olurdu. Para etiği çiti bunu
 * açıkça yasaklar: **sahte kıtlık yok.**
 *
 * Karar burada SAF tutuluyor çünkü satın alma akışının tamamını koşturmak
 * ~200 satırlık fixture ister (emsal: `tests/purchase/satin-alma-sahibi.test.ts`
 * kendi sınırını böyle yazmış). Saf çekirdek gerçekten koşturulur; çağrıldığı
 * YER ise yapısal olarak çivilenir.
 *
 * ⚠ SINIR ANI: `>=` — yani pencerenin bittiği an KAPALIDIR. Bu, teklif
 *   rayındaki kuralın BİREBİR aynısıdır (`if (now >= windowEndsAt)`); iki
 *   yüzeyin sınırı farklı olsaydı oyuncu kartı görmeden satın alabilirdi
 *   (ya da tersi) ve hangisinin doğru olduğu tartışılırdı.
 */

/** Bir saatin milisaniyesi — çarpan satır içinde tekrarlanmaz. */
export const SAAT_MS = 60 * 60 * 1000;

/**
 * Pencere KAPANDI mı?
 *
 * @param founderWindowHours `null` ⇒ süresiz paket (pencere YOK).
 * @param kullaniciDogumu    `user.createdAt` — sunucu saati, istemci saati değil.
 * @param simdi              Şimdi (sunucu).
 *
 * `true` dönerse YENİ satış reddedilir. Mevcut bir alımın restore'u bu
 * kararın ÜSTÜNDE değil ALTINDA kalır: çağıran, kararı idempotency
 * kontrolünden SONRA sorar (bkz. `purchase.service.ts` — `packInactive`
 * ile aynı disiplin; 2026-08-10'da ödemiş oyuncunun hakkı tam bu sıralama
 * yüzünden buharlaşmıştı).
 */
export function founderPenceresiKapandiMi(
  founderWindowHours: number | null | undefined,
  kullaniciDogumu: Date,
  simdi: Date,
): boolean {
  // Süresiz paket: pencere yok, karar YOK.
  if (founderWindowHours === null || founderWindowHours === undefined) return false;
  // 0/negatif SAÇMA bir yapılandırmadır ve "herkese kapalı" anlamına GELMEZ.
  // Sessizce satış kapatmak, veri hatasını para kaybına çevirir; bu yüzden
  // pencere YOK sayılır (ve çağıran isterse ayrıca ölçer).
  if (!(founderWindowHours > 0)) return false;
  const biter = kullaniciDogumu.getTime() + founderWindowHours * SAAT_MS;
  return simdi.getTime() >= biter;
}

/** Pencerenin bittiği an — teklif rayının `windowEndsAt`i ile aynı hesap. */
export function founderPenceresiBiter(
  founderWindowHours: number,
  kullaniciDogumu: Date,
): Date {
  return new Date(kullaniciDogumu.getTime() + founderWindowHours * SAAT_MS);
}
