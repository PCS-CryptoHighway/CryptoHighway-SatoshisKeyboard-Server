/**
 * RIFT ÇEKİRDEĞİ — SAYILAR VE NEDEN BU SAYILAR (2026-08-27)
 *
 * ═══ NEDEN VAR ═════════════════════════════════════════════════════════
 * `Room.tier` üç kademe tanımlıyor (TIER_1/2/3) ve ödül tablosu üçünü de
 * fiyatlıyor — ama ölçüldü: **`tier`e YAZAN KOD YOK.** `createRoom` onu
 * almıyor, başka yazıcı da yok. Yani her oda TIER_1 ve iki kademe
 * **ULAŞILAMAZ**. Merdiven kodda var, oyunda yok.
 *
 * ⚠ Bu, bu turda dördüncü kez görülen aile: `ApiKey.rateLimitPerMin` ·
 * `Participant.lastMinedAt` · `Participant.comboCount` · ve şimdi
 * `Room.tier`. Alan doğuyor, kimse okumuyor/yazmıyor.
 *
 * ═══ ÇEKİRDEĞİN YASASI ═════════════════════════════════════════════════
 * **DERİNLİK ÖDÜLÜ ÇARPMAZ — ERİŞİM KAZANDIRIR.**
 *
 * Madencilik başına ödül `base[tier] × dimension`dır ve derinlik onu
 * ÇARPMAZ. Derinliğin karşılığı bir ANAHTARDIR: üst kademede oda açma
 * hakkı. Kademe ödülü çarpar, ama kademeye **kazanarak** girilir.
 *
 * Neden böyle: bir tur önce `mine`ın ödeme satırında `× N` çarpanı
 * saniyede `base × N³` üretiyordu (ölçüldü: N=3'te 27×). Kural oradan
 * çıktı — **gelir EYLEMİ izler**. Derinliği de bir çarpana bağlamak aynı
 * musluğu ikinci kez açardı, bu sefer "ilerleme" adıyla.
 *
 * ⚠ VE CO-OP'UN SEBEBİ BURADA: derinlik **havuzlanmış** madencilikten
 * ilerler (odadaki herkesin toplamı). Dört kişi derinliğe dört kat hızlı
 * iner — ama her oyuncunun geliri kendi eylemine eşit kalır. Birlikte
 * oynamanın karşılığı **para değil ERİŞİM**.
 */

/**
 * DİRENÇ — d. derinlikten (d+1)'e geçmek için gereken HAVUZLANMIŞ madencilik.
 *
 * ⚠ SAYI UYDURULMADI, TÜRETİLDİ — ve bir TASARIM KARARI değil bir TABAN
 * (`MINE_COOLDOWN_MS`in kardeşi):
 * · Bekleme süresi oyuncu başına **1 sn**. Yani solo bir oyuncu için
 *   "gereken madencilik" ≈ "gereken saniye".
 * · Doğrusal büyüme (`TABAN × d`) seçildi çünkü hem ÖLÇÜLEBİLİR hem
 *   toplamı kapalı formda: 1'den D'ye toplam = `TABAN × D(D-1)/2`.
 * · `TABAN = 10` ⇒ derinlik 10'a solo **450 sn ≈ 7,5 dk**, dört kişiyle
 *   ~2 dk. Derinlik 25'e solo **3.000 sn ≈ 50 dk**, dörtle ~12 dk.
 *   Grind GERÇEK kalır (LFA yasasının kardeşi) ve co-op'un faydası
 *   ölçülebilir.
 * · Üstel büyüme REDDEDİLDİ: birkaç kademe sonra duvar olur ve "derinlik"
 *   bir ilerleme değil bir tavan hâline gelir.
 */
export const DIRENC_TABANI = 10;

/** d → (d+1) için gereken havuzlanmış madencilik. */
export function direnc(derinlik: number): number {
  return DIRENC_TABANI * Math.max(1, Math.floor(derinlik));
}

/**
 * ANAHTAR DERİNLİKLERİ — hangi derinlikte hangi kademenin anahtarı düşer.
 *
 * ⚠ Anahtar SATIN ALINMAZ. Bu, oyunun kendi kanonu: sıralama çiğ dokunuştur,
 * deste iki oyuncuda da aynıdır, hızlandırıcı satılmaz. Kademe ödülü
 * çarpıyorsa, o kademeye giriş **kazanılmak zorundadır** — aksi hâlde
 * ödül çarpanı doğrudan satılabilir olurdu.
 */
export const ANAHTAR_DERINLIKLERI: Readonly<Record<number, 'TIER_2' | 'TIER_3'>> = Object.freeze({
  10: 'TIER_2',
  25: 'TIER_3',
});

/** Kademe → onu açmak için gereken anahtar (yoksa `null` = herkese açık). */
export const KADEME_ANAHTARI: Readonly<Record<string, 'TIER_2' | 'TIER_3' | null>> = Object.freeze({
  TIER_1: null,
  TIER_2: 'TIER_2',
  TIER_3: 'TIER_3',
});
