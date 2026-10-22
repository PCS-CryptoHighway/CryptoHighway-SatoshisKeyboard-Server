/**
 * KAZANIM KAFESİ — "oyuncu bu parçayı KAZANDI mı?" sorusunun TEK cevabı.
 * PK-doktrin-09 / 1. madde · SKILL kararı, 2026-09-07.
 *
 * ═══ NEDEN AYRI BİR ALAN — AD BENZERLİĞİ İKİ EKSENİ GİZLİYORDU ══════════════
 * `UserItem.origin` (GEREK-1353) ZATEN VAR ve şu soruya cevap veriyor:
 *     "bu kopya NAKİT rayında mı geldi — Gold rayında SATILABİLİR mi?"
 * Bu bir PARA GÜVENLİĞİ sorusudur ve kafesi EN KISITLAYICI olana kapanır:
 * karışımda `PURCHASE` yapışır, çünkü yanlış tarafa düşerse nakit→Gold aklama
 * rayı doğar (bu sabah tam o kapıdan bir ray kapatıldı).
 *
 * `acquisition` BAŞKA bir soruya cevap verir:
 *     "oyuncu bunu KAZANDI mı — ekranda kazanım rozetini hak ediyor mu?"
 * Bu bir MÜLKİYET KANITI sorusudur ve kafesi TERS YÖNE kapanır: karışımda
 * EN GÜÇLÜ KAZANIM yapışır; satın alınmış ikinci bir kopya kazanım izini
 * ASLA silmez.
 *
 * ⇒ İKİ KAFES ZIT YÖNLERDEDİR. Bu yüzden tek alanla taşınamazlar; "köken"
 *   ad benzerliği bir DUPLİKASYON değil, iki ayrı eksendir. Bir gün biri
 *   ötekini "sadeleştirme" diye siler ve iki farklı sessiz kayıp doğar:
 *   `origin` giderse aklama rayı, `acquisition` giderse kazanım kanıtı.
 *
 * ═══ ÇÖKME KURALI — kalemi 13 gün açık tutan doktrin sorusu ═════════════════
 * SORU: rütbeyle kazanılmış bir kostümün üstüne Gold'la alınmış ikinci kopya
 *       gelirse kazanım İZİ SİLİNİR Mİ?
 * CEVAP: HAYIR. Ve tersi de doğrudur — satın alınmış bir satır SONRADAN
 *        kazanılırsa iz YÜKSELİR.
 * GEREKÇE [[user_zorluk_gece_bekcisi]]: *"zorluk satılamaz · sahte olamaz ·
 * GİZLENEMEZ; acı bir bedel değil bir MÜLKİYET KANITIDIR."*
 *   · Satın alma kazanımı SİLSEYDİ  → zorluk GİZLENMİŞ olurdu (kanıt çalınır).
 *   · Satın alma kazanım SAYILSAYDI → zorluk SATILMIŞ olurdu (kanıt sahte).
 * Tek tutarlı kural: **iz YALNIZ YUKARI DOĞRU HAREKET EDER.**
 *
 * ═══ `UNKNOWN` BİR EKSİKLİK DEĞİL, BİR DÜRÜSTLÜKTÜR ════════════════════════
 * Göç anında var olan satırların NASIL geldiği hiçbir yerde kayıtlı değil.
 * Hepsine `EARNED_DROP` yazmak bir KANIT UYDURMAK olurdu ("sahte olamaz").
 * Bu yüzden bilinmeyen satır `UNKNOWN` doğar ve **`UNKNOWN` ROZET BASMAZ**.
 * Tek istisna ölçülebilir olandır: `origin='PURCHASE'` satırları gerçek
 * parayla geldiğini KAYITLI olarak biliyor → `PURCHASED_CASH`.
 *
 * ⚠ PARA BİRİMİ satırları (GOLD/P1X) da `UNKNOWN` taşır — rozet fikri orada
 *   anlamsızdır. Ama parametre ZORUNLUDUR: yazan kişi `UNKNOWN`u SEÇER,
 *   unutmaz. Örtük bir değer bir KARAR değil bir UNUTMADIR.
 */

/** Kazanım izinin alabileceği değerler. Sıra ANLAMLIDIR (aşağıya bak). */
export type ItemAcquisition =
  | 'UNKNOWN'
  | 'PURCHASED_CASH'
  | 'GRANT_SUB'
  | 'PURCHASED_GOLD'
  | 'EARNED_QUEST'
  | 'EARNED_EVENT'
  | 'EARNED_SEASON'
  | 'EARNED_DROP'
  | 'EARNED_RANK';

/**
 * ZAYIFTAN GÜÇLÜYE — kanıt merdiveni. Çökme kuralı bu dizinin İNDEKSİNİ
 * karşılaştırır; kafesin TEK kaynağı burasıdır (SQL tarafı da bunu okur,
 * elle ikinci bir liste yazılmaz — kural iki yerde durursa mutasyon yeşil
 * kalır, [[feedback_mutasyon_yesil_kalirsa]]).
 *
 * Grup içi sıra tartışmaya açıktır (rütbe > drop > etkinlik: rütbe en zor
 * kanıttır, drop şansa açıktır). Tartışmaya KAPALI olan tek şey GRUPLARIN
 * sırasıdır: her `EARNED_*`, her kazanılmamış değerden GÜÇLÜDÜR. Nöbet o
 * özelliği sınar — grup içi sıra değişirse yeşil kalır, gruplar karışırsa
 * KIRMIZI yanar.
 */
export const KAZANIM_SIRASI: readonly ItemAcquisition[] = [
  'UNKNOWN',
  'PURCHASED_CASH',
  'GRANT_SUB',
  'PURCHASED_GOLD',
  // ── KAZANILMIŞ GRUBU ────────────────────────────────────────────────────
  // 🔴 İKİ BASAMAK EKLENDİ (2026-09-12): `EARNED_QUEST` · `EARNED_SEASON`.
  //    Sebep: görev ve sezon ödülleri KAZANIMDIR ama teslimat `UNKNOWN`
  //    yazıyordu ve `UNKNOWN` ROZET BASMAZ — yani kazanılmış bir parça
  //    kanıtsız doğuyordu (`kanal-haritasi.ts` bunu `izKusuru` diye ADIYLA
  //    itiraf ediyordu, iki kanalda birden).
  //
  //    Yerleşim GRUP İÇİDİR ve grup içi sıra bu dosyanın kendi künyesine göre
  //    tartışmaya açıktır; TARTIŞMAYA KAPALI olan gruplar arası sıradır ve o
  //    korundu (her `EARNED_*` her kazanılmamış değerden güçlü).
  //    Gerekçe: görev GÜNLÜK ve tekrarlanabilir → en zayıf kazanım. Etkinlik
  //    pencereli. Sezon bir SEZON boyunca tırmanılır → ikisinden de uzun.
  //    Düşüş şansa, rütbe en zor kanıta bağlı; ikisi üstte KALDI.
  'EARNED_QUEST',
  'EARNED_EVENT',
  'EARNED_SEASON',
  'EARNED_DROP',
  'EARNED_RANK',
] as const;

/** Kazanılmış mı — rozet YALNIZ buna bakar. */
export function kazanilmisMi(a: string): boolean {
  return a.startsWith('EARNED_');
}

/**
 * Relic sayılır mı — çetelenin relic ailesi ve Keep FIRST_RELIC YALNIZ buna
 * bakar (DERSLER KARAR 126 c, Blok 413). Relic teçhizat ve kanıttır, para
 * birimi değil: `Item.consumable = true` kod (GOLD, H2O, scroll) kazanılmış
 * izle gelse de relic DEĞİLDİR. Ölçüm 411 T1: tek Basic GOLD düşüşü 10 vuruş
 * yazıyordu. İz yine kalır (rozet, köken etiketi); yalnız relic kapısı daralır.
 */
export function relicSayilirMi(a: string, consumable: boolean): boolean {
  return kazanilmisMi(a) && !consumable;
}

/**
 * Kanıt gücü. Sözlükte OLMAYAN değer −1 döner: bilinmeyen bir izin gücünü
 * BİLMİYORUZ, dolayısıyla onu "en zayıf" saymak da yanlış olurdu — çökme
 * kuralı bilinmeyeni EZMEZ (aşağıdaki `yukselirMi` FAIL-CLOSED).
 */
export function kazanimGucu(a: string): number {
  return KAZANIM_SIRASI.indexOf(a as ItemAcquisition);
}

/**
 * Yeni iz mevcut izi YÜKSELTİR Mİ? Yalnız kesin olarak daha güçlüyse EVET.
 * Taraflardan biri sözlük dışıysa CEVAP HAYIRDIR (fail-closed): tanımadığımız
 * bir izin üstüne yazmak, oyuncunun kanıtını sessizce silme riskidir.
 */
export function yukselirMi(mevcut: string, gelen: string): boolean {
  const m = kazanimGucu(mevcut);
  const g = kazanimGucu(gelen);
  if (m < 0 || g < 0) return false;
  return g > m;
}

/** Çökme: iki iz aynı satırda buluşursa hangisi kalır. */
export function kazanimCokmesi(mevcut: string, gelen: string): string {
  return yukselirMi(mevcut, gelen) ? gelen : mevcut;
}

/**
 * Oyuncuya gösterilecek köken etiketi ("Sezon 3 · Rütbe 12").
 * `UNKNOWN` izde etiket GÖSTERİLMEZ — bilinmeyen bir kökeni etiketlemek,
 * uydurmanın kibar hâlidir.
 */
export function kokenEtiketiGosterilir(a: string, etiket: string | null): boolean {
  return kazanilmisMi(a) && !!etiket && etiket.trim().length > 0;
}
