/**
 * KÜLÜN KAYNAĞI — SPLIT yalnız ÖDEME RAYI OLMAYAN parçada açılır
 * (indeks:21.6 · T25 "parkları da implement et" · 2026-09-11)
 *
 * ═══ ÇÜRÜTÜLEN ÜRETİMİN KUSURU ═══════════════════════════════════════════
 * Üç mercek KÜL RAFI'nı düşürdü ve birinci gerekçe şuydu: **külün tek kaynağı
 * SPLIT'ti ve SPLIT PARK'tı** ⇒ rafta hiç kül birikemez, eşikler (3/9/27) ve
 * tören ULAŞILAMAZ. Yani üretim, mekanizması OLMAYAN bir yüzey yazmıştı.
 *
 * Parkın sebebi gerçekti: `UserItem` kopya başına köken taşımaz ve karışmış
 * bir yığında "bu kopya satın alındı mı" sorusu CEVAPSIZDIR. Şema değiştirmeden
 * açan ölçüm şu: **bazı parçalar hiçbir ücretli raydan gelemez** — orada karışım
 * İMKÂNSIZ, kül dürüst.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 *  Y1  Ödeme kanalları ELLE yazılmaz — `KANAL_DEFTERI`nde `kazanimYolu:false`
 *      olan her kanaldan TÜRETİLİR (yeni ödeme kanalı kapıyı kendiliğinden daraltır).
 *  Y2  Ödeme rayı olan parçada SPLIT KAPALI (kanıt enflasyonu yasak).
 *  Y3  Ödeme rayı olmayan, çok kopyalı, kuşanılmamış, yaldızsız parçada AÇIK.
 *  Y4  FAILS CLOSED: kanal çözülemiyorsa (yolsuz kalem) KAPALI.
 *  Y5  Son kopya · kuşanılı · yaldızlı — üçü de ayrı sebeple KAPALI (YAKMA_KURALI aynası).
 *  Y6  VAKUM: ödeme kanalı kümesi BOŞ DEĞİL ve kazanım kanallarını İÇERMEZ.
 */
import {
  ODEME_KANALLARI,
  odemeKanaliVarMi,
  splitKapisi,
} from '../../src/features/user/item/kul-kaynagi';
import {
  KANAL_DEFTERI,
  ItemGercegi,
  HaritaBaglami,
  kanallariCoz,
} from '../../src/features/user/item/kanal-haritasi';

/**
 * KAZANIM-YALNIZ parça: kademeli havuzda (ACTIVE + non-consumable) ama hiçbir ödeme
 * rayında değil — Gold vitrini (`GOLD_PRICES`), abonelik kademesi (`TIER_GRANTS`) ve
 * nakit SKU verisinin ÜÇÜNDE de yok. Yığını yapısal olarak kazanılmıştır.
 */
const KAZANIM_ITEM: ItemGercegi = { itemCode: 'ITM_DROP_ONLY_TEST', consumable: false, status: 'ACTIVE' };
/**
 * ÖLÇÜLEN ÖDEME RAYI: `ITM_001` Gold vitrininde fiyatlı (`GOLD_PRICES`) — ve Gold gerçek
 * parayla yüklenebildiği için o kopya DOLAYLI olarak satın alınmış olabilir. Kural bu yüzden
 * "gerçek para SKU'su" değil, "kazanım yolu OLMAYAN her kanal"dır.
 */
const ODEMELI_ITEM: ItemGercegi = { itemCode: 'ITM_001', consumable: false, status: 'ACTIVE' };
/** Yolu hiç olmayan kalem (tüketilebilir ama temel havuzda değil) — kanal 0. */
const YOLSUZ_ITEM: ItemGercegi = { itemCode: 'YENI_SCROLL', consumable: true, status: 'ACTIVE' };

const YIGIN = { adet: 2, kusanili: false, yaldizli: false };
const baglam = (ek?: Partial<HaritaBaglami>): HaritaBaglami => ({ bayraklar: {}, ...ek });

/** Ödeme rayı olan bir gerçek: aynı item bir kervan/nakit kanalıyla geldiğinde. */
function odemeliBaglam(item: ItemGercegi): HaritaBaglami {
  return baglam({
    bayraklar: { OFFERS_ENABLED: true },
    veriUyelikleri: { CASH_SKU: new Set([item.itemCode]) },
  });
}

describe('KÜLÜN KAYNAĞI — SPLIT kapısı', () => {
  it('Y6 · VAKUM: ödeme kanalı kümesi dolu ve kazanım kanallarını içermez', () => {
    expect(ODEME_KANALLARI.size).toBeGreaterThan(0);
    // Defterdeki her ödeme kanalı `kazanimYolu:false`; hiçbir kazanım kanalı sızmaz.
    for (const id of ODEME_KANALLARI) {
      expect(KANAL_DEFTERI[id as keyof typeof KANAL_DEFTERI].kazanimYolu).toBe(false);
    }
    expect(ODEME_KANALLARI.has('LFA_DROP')).toBe(false);
    expect(ODEME_KANALLARI.has('RANK_SLICE')).toBe(false);
  });

  it('Y1 · küme DEFTERDEN türer — elle yazılmış bir liste değildir', () => {
    const beklenen = Object.values(KANAL_DEFTERI).filter(t => !t.kazanimYolu).map(t => t.id).sort();
    expect([...ODEME_KANALLARI].sort()).toEqual(beklenen);
    expect(beklenen.length).toBeGreaterThanOrEqual(2);
  });

  it('🔴 Y2 · ödeme rayı olan parçada SPLIT KAPALI (Gold vitrini de bir ödeme rayıdır)', () => {
    // (a) CONFIG'TEN gelen ray: ITM_001 Gold vitrininde fiyatlı — ek bağlam gerekmez.
    expect(odemeKanaliVarMi(kanallariCoz(ODEMELI_ITEM, baglam()))).toBe(true);
    expect(splitKapisi(ODEMELI_ITEM, YIGIN, baglam())).toEqual({ acik: false, sebep: 'ODEME_RAYI_VAR' });
    // (b) VERİDEN gelen ray: kazanım-yalnız parça bir nakit SKU'suna girdiği AN kapanır.
    const ctx = odemeliBaglam(KAZANIM_ITEM);
    expect(odemeKanaliVarMi(kanallariCoz(KAZANIM_ITEM, ctx))).toBe(true);
    expect(splitKapisi(KAZANIM_ITEM, YIGIN, ctx)).toEqual({ acik: false, sebep: 'ODEME_RAYI_VAR' });
  });

  it('🔴 Y3 · ödeme rayı olmayan, çok kopyalı, temiz yığında AÇIK', () => {
    const ctx = baglam();
    expect(odemeKanaliVarMi(kanallariCoz(KAZANIM_ITEM, ctx))).toBe(false);
    expect(splitKapisi(KAZANIM_ITEM, YIGIN, ctx)).toEqual({ acik: true, sebep: 'ACIK' });
  });

  it('🔴 Y4 · FAILS CLOSED: kanalı olmayan kalemde KAPALI', () => {
    expect(kanallariCoz(YOLSUZ_ITEM, baglam())).toHaveLength(0);
    expect(splitKapisi(YOLSUZ_ITEM, YIGIN, baglam())).toEqual({ acik: false, sebep: 'KANAL_YOK' });
  });

  it('Y5 · son kopya · kuşanılı · yaldızlı — üçü de AYRI sebeple kapalı', () => {
    const ctx = baglam();
    expect(splitKapisi(KAZANIM_ITEM, { ...YIGIN, adet: 1 }, ctx).sebep).toBe('TEK_KOPYA');
    expect(splitKapisi(KAZANIM_ITEM, { ...YIGIN, kusanili: true }, ctx).sebep).toBe('KUSANILI');
    expect(splitKapisi(KAZANIM_ITEM, { ...YIGIN, yaldizli: true }, ctx).sebep).toBe('YALDIZLI');
    // SIRA ÖNEMLİ: yaldız kuşanılıdan önce okunur — yaldızlı bir parça kuşanılı da olsa
    // sebep YALDIZLI'dır (daha güçlü kural); "kapalı" demek yetmez, NİYE kapalı yazılır.
    expect(splitKapisi(KAZANIM_ITEM, { adet: 1, kusanili: true, yaldizli: true }, ctx).sebep).toBe('YALDIZLI');
  });
});
