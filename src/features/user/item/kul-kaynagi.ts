/**
 * KÜLÜN KAYNAĞI — SPLIT hangi parçada AÇIK (indeks:21.6, 2026-09-11, T25 "parkları da implement et")
 *
 * ═══ PARKIN SEBEBİ (ve neden hâlâ geçerli) ═══════════════════════════════
 * `UserItem` yığını kopya başına köken TAŞIMAZ (`@@unique([userId,itemId,level])`).
 * Kazanılmış bir yığına satın alınmış bir kopya eklendiğinde `kazanimIziniYukselt`
 * izi EN GÜÇLÜ değere çeker (EARNED kazanır) — yani karışım SONRASI "bu kopya
 * satın mı alındı" sorusu CEVAPSIZDIR. Kül satın alınmış bir kopyadan doğarsa,
 * para ile alınan şey bir KAZANIM İZİNE (ASH_MARK) dönüşür: pay-to-win değil ama
 * KANIT ENFLASYONU — ve bu deponun para etiği tam olarak bunu yasaklar.
 *
 * ═══ PARKI AÇAN ÖLÇÜM (şema değişikliği GEREKMEDEN) ══════════════════════
 * Provenance'ı kopya başına bilemiyoruz. Ama bir şeyi biliyoruz: **bazı parçalar
 * HİÇBİR ücretli raydan gelemez.** O parçalarda karışım İMKÂNSIZDIR, dolayısıyla
 * yığının tamamı yapısal olarak kazanılmıştır ve kül dürüsttür.
 *
 * Ücretli ray = `kanal-haritasi.ts`in ödeme kanalları (tek kaynak; harita
 * config'lerden TÜRETİR, elle liste değildir):
 *   · CASH_SKU          — gerçek para SKU'su
 *   · TERMINAL_CARAVAN  — kervan rafı (StoreKit ürünü)
 *   · SUB_DELIVERY      — abonelik teslimi (gerçek parayla gelen kademe)
 * Bunlardan BİRİ bile varsa SPLIT o parçada KAPALI kalır. Liste büyürse
 * (yeni bir ödeme kanalı) kapı kendiliğinden daralır — `KanalTanimi.kazanimYolu`
 * false olan her kanal ödeme sayılır, ad listesi ELLE tutulmaz.
 *
 * ⚠ FAILS CLOSED: kanal çözümlenemezse (veri yok, item bilinmiyor) cevap
 * KAPALI'dır. "Bilmiyorum" ile "güvenli" aynı şey değildir.
 */
import { KANAL_DEFTERI, ItemGercegi, HaritaBaglami, KanalSatiri, kanallariCoz } from './kanal-haritasi';

/** Ödeme kanallarının kimlikleri — DEFTERDEN türetilir, elle yazılmaz. */
export const ODEME_KANALLARI: ReadonlySet<string> = new Set(
  Object.values(KANAL_DEFTERI)
    .filter(t => !t.kazanimYolu)
    .map(t => t.id),
);

/** Bu satır dizisi bir ödeme kanalı taşıyor mu (kül dürüst OLAMAZ). */
export function odemeKanaliVarMi(kanallar: readonly KanalSatiri[]): boolean {
  return kanallar.some(k => ODEME_KANALLARI.has(k.id));
}

export interface KulKaynagiSonucu {
  /** SPLIT bu parçada açık mı. */
  acik: boolean;
  /** Kapalıysa TEK CÜMLE sebep (oyuncuya gösterilecek gerekçenin kaynağı). */
  sebep: 'ACIK' | 'ODEME_RAYI_VAR' | 'KANAL_YOK' | 'TEK_KOPYA' | 'KUSANILI' | 'YALDIZLI';
}

export interface YiginGercegi {
  /** Yığındaki kopya sayısı — son kopya ASLA yakılmaz (YAKMA_KURALI). */
  adet: number;
  kusanili: boolean;
  /** `gildedAt != null` — yaldızlı yığın yakma listesine hiç girmez. */
  yaldizli: boolean;
}

/**
 * SPLIT kapısı — TEK KARAR YERİ. Hem sunucu hem içerik bildirimi buradan okur;
 * iki yerde ayrı yazılan bir kural bir gün ayrışır ([[feedback_hatirlamak_mekanizma_degil]]).
 */
export function splitKapisi(
  item: ItemGercegi,
  yigin: YiginGercegi,
  ctx: HaritaBaglami,
): KulKaynagiSonucu {
  const kanallar = kanallariCoz(item, ctx);
  // Yolu hiç olmayan kalem: kanal çözülemedi ⇒ BİLMİYORUZ ⇒ kapalı.
  if (kanallar.length === 0) return { acik: false, sebep: 'KANAL_YOK' };
  if (odemeKanaliVarMi(kanallar)) return { acik: false, sebep: 'ODEME_RAYI_VAR' };
  if (yigin.yaldizli) return { acik: false, sebep: 'YALDIZLI' };
  if (yigin.kusanili) return { acik: false, sebep: 'KUSANILI' };
  if (yigin.adet < 2) return { acik: false, sebep: 'TEK_KOPYA' };
  return { acik: true, sebep: 'ACIK' };
}
