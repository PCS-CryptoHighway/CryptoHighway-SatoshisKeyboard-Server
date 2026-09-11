/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KÜL RAFI — THE ASH SHELF · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok.
 *   Yalnız İÇERİK + KURAL bildirir ve `tests/icerik/kul-rafi-nobet.test.ts`
 *   tarafından okunur. "①②③ kapanmadan tek satır kod yazılmamalı" hükmü
 *   yürürlüktedir: burada üretim kodu YOKTUR, üretimin ŞARTNAMESİ vardır.
 *
 * İLKE — "Hiçbir düşüş ölü değildir."
 *   Mükerrer kopya bir hayal kırıklığı değil bir KAYITTIR: o parçanın
 *   yanına DÖNDÜĞÜNÜN kaydı. Raf ender olanı ödemez, DÖNÜŞÜ öder.
 *
 * ═══ KANAL — LFA DROP (CANLI, BAYRAKSIZ) ═══════════════════════════════════
 * Mükerrer kopya TAM OLARAK burada doğuyor:
 *   src/features/lfa/lfa.drop.ts → `resolveTieredDrop` (tanım) · havuz `kademeliDropHavuzu`
 *   (TEK KAYNAK; 0j R2 ile doktrin reliklerini DIŞLAR — bkz. §8)
 *   → `prisma.userItem.upsert({ update: { quantity: { increment: 1 } } })`
 *   Aynı item + aynı seviye ikinci kez düşerse YENİ SATIR DEĞİL `quantity`
 *   artışı olur. "Fazla kopya" o increment'tir.
 *   Çağrı zinciri: lfa.socket.ts `resolveDrop(userId, dropTier)` —
 *   `isOmegatsuTriggered` bloğunun içinde, ETRAFINDA HİÇBİR FLAG YOK.
 *
 * ═══ BU BİLDİRİM BRIEF'TEN NEREDE AYRILIYOR (ve NİYE) ══════════════════════
 * Aday tasarım külü "yalnız zaten var olan sarflara (Copy/Boost Scroll)"
 * çevirmek istiyordu. ÖLÇÜM bunu ÇÜRÜTTÜ ve o yol TERK EDİLDİ:
 *   · src/seed/packdefinition.seed.json → REFINEMENT_BOOST_SCROLL +
 *     REFINEMENT_COPY_SCROLL nakit paketlerinde SATILIYOR.
 *   · src/features/subscription/grant/subscription-grant.service.ts:255-267 →
 *     ikisi de `origin: 'PURCHASE'` damgasıyla abonelikte TESLİM EDİLİYOR.
 *   ⇒ Ücretsiz bir musluk DOĞRUDAN bir SKU'ya akardı. "Yeni para birimi
 *     doğmaz" cümlesi sonuçta YANLIŞ olurdu.
 * Bu yüzden külün sarf hedefi YOKTUR (`sarfKodu: null`). Kül hiçbir
 * itemCode'a akmaz. Bkz. `KUL_SINKI`.
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Oyunun KAZANIM kanalları. Kapalı liste: bir içerik parçası bu adlardan
 * birini taşımıyorsa ÜRETİLMEZ ("kanalı olmayan içerik ölü içeriktir").
 */
export type KazanimKanali =
  | 'LFA_DROP'
  | 'LFA_COMBO'
  | 'ODUL'
  | 'ZINCIR'
  | 'STREAK'
  | 'SIRALAMA'
  | 'QUEST'
  | 'HIGHWAY_PASS'
  | 'VIP'
  | 'ETKINLIK';

export const KANALLAR: readonly KazanimKanali[] = [
  'LFA_DROP', 'LFA_COMBO', 'ODUL', 'ZINCIR', 'STREAK',
  'SIRALAMA', 'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/**
 * KAZANIM tarafının token'ları. `brandGold` = Color.swift `static let brandGold` (`FFD700`),
 * QuestStripView'da "kazanılmış → brandGold kanon" olarak zaten yaşıyor.
 */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/**
 * SATIN_ALIM tarafı NÖTR kalır — altın YOK.
 *
 * ⚠ ÖLÇÜLDÜ (2026-09-11, iOS deposu): `textSecondary` ve `surfaceNeutral` iOS'ta
 * HİÇBİR YERDE tanımlı DEĞİL (Color.swift `static let` 0 · Assets.xcassets
 * colorset 0). İki ad 2026-09-10'da BU dosyada doğdu ve üç kardeş bildirime
 * yayıldı (agirlik-kapisi · kullanim-yaldizi · asili-tabela — orada bugün
 * başka hatlar çalışıyor, DOKUNULMADI). Kümeden ÇIKARILMADILAR: kardeş nöbetler
 * `includes('textSecondary')` ile yeşil kalıyor, sökmek üç süiti bu hattın
 * dışında kırardı. iOS'ta YAŞAYAN nötr token'lar EKLENDİ ve bu bildirimin
 * KENDİ nakit-komşusu kapısı (SACRIFICE) onlardan boyanır:
 *   · `colorTextMutedDark2` — Assets.xcassets/Colors/color-text-muted-dark2.colorset
 *     (Xcode üretilmiş sembol · 336 kullanım · WornStateRail kanonu:
 *     "nötr → Color.colorTextMutedDark2")
 *   · `brandMuted` — Color.swift `static let brandMuted = Color(hex: "94A3B8")` (86 kullanım)
 * Mekanizma (yorum değil): iOS nöbeti tools/numbers/kul_rafi_yuzey_guard.py
 * Y-TOKEN, bu bildirimin KULLANDIĞI her token adının iOS'ta var olduğunu
 * sınar — ölü bir ada dönmek orada KIRMIZIDIR. Kardeşler temizlenince son
 * iki satır silinir.
 */
export const SATIN_ALIM_TOKENLARI: readonly string[] = [
  'colorTextMutedDark2',
  'brandMuted',
  'textSecondary', // ⚠ iOS'ta YOK — yalnız kardeş uyumluluğu (yukarı bak)
  'surfaceNeutral', // ⚠ iOS'ta YOK — yalnız kardeş uyumluluğu (yukarı bak)
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** Kanalın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Tanımın sembolü — nöbet bunun TANIM olarak var olduğunu sınar. */
  tanimSembolu: string;
  /** Çağrı yüzeyi — nöbet en az bir ÇAĞRI olduğunu sınar (varlık ≠ rol). */
  cagriDosyasi: string;
  cagriSembolu: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
}

export const KANAL_KANITI: KanalKaniti = {
  kanal: 'LFA_DROP',
  dosya: 'src/features/lfa/lfa.drop.ts',
  tanimSembolu: 'resolveTieredDrop',
  cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
  cagriSembolu: 'resolveDrop',
  bayrak: null,
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. KÜL TABLOSU — ilan edilmiş, SABİT, zarsız
// ═══════════════════════════════════════════════════════════════════════════

export type KulKademesi = 'Normal' | 'Paragon' | 'Ancient' | 'Primal';

export const KADEMELER: readonly KulKademesi[] = [
  'Normal', 'Paragon', 'Ancient', 'Primal',
] as const;

/**
 * Bozulan BİR kopyanın bıraktığı kül. Tam sayı · kesin artan · zar YOK.
 *
 * ⚠ ORANIN GEREKÇESİ (ölçüm DEĞİL, BEYAN — ve öyle damgalanıyor):
 * Düşüş tabanları 10'ar kat ayrışıyor (Normal .0999 → Primal .00009,
 * src/features/lfa/lfa.config.ts BASE_DROP_RATES). Kül tablosu o ayrımı
 * BİLEREK TAŞIMIYOR. Sebep tek cümle: **raf enderliği ödemez, DÖNÜŞÜ öder.**
 * 40× bir Primal katsayısı rafı "şanslıysan atla" düğmesine çevirirdi;
 * düz bir tablo ise mükerrer Primal'ın gerçekten daha pahalıya geldiğini
 * inkâr ederdi. Kademe başına +1 en küçük dürüst kabuldür.
 *
 * 🔴 KALİBRASYON PARK-OLCUM: eşiklerin (aşağıda) gerçek oyuncuya kaç seansta
 *    denk düştüğü BUGÜN ÖLÇÜLEMEZ — src/logs/ içindeki 668 `DROP ROLLED`
 *    satırının hepsi test koşumu, `🎁 ... granted to ...` satırı SIFIR.
 *    İlk prod drop telemetrisinde bu dört sayı YENİDEN BAKILIR.
 */
export const KUL_TABLOSU: Record<KulKademesi, number> = {
  Normal: 1,
  Paragon: 2,
  Ancient: 3,
  Primal: 4,
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. EŞİKLER — kazanılan iz (brandGold), satın ALINAMAZ
// ═══════════════════════════════════════════════════════════════════════════

export interface KulEsigi {
  kimlik: string;
  /** Oyuncuya görünen ad — EN kanonik. */
  ad: string;
  adTR: string;
  /** O parça üzerinde gereken kül. Tek parçaya bağlı; hesap geneli DEĞİL. */
  kul: number;
  /** Eşik cümlesi. */
  enMetin: string;
  trMetin: string;
  token: string;
}

/**
 * Eşikler PARÇA BAŞINADIR — hesap geneli bir bakiye DEĞİL. Bu, tasarımın
 * kilit taşıdır: hesap geneli bir sayaç FUNGIBLE olurdu, fungible olan şey
 * bir PARA BİRİMİDİR ve para birimi bir ray açar. Kül parçaya bağlı kaldığı
 * sürece takas edilecek, aklanacak, ters yöne çevrilecek bir şey YOKTUR.
 */
export const KUL_ESIKLERI: readonly KulEsigi[] = [
  {
    kimlik: 'marked',
    ad: 'MARKED',
    adTR: 'İŞARETLİ',
    kul: 3,
    enMetin: 'You have held this piece more than once.',
    trMetin: 'Bu parçayı birden fazla kez elinde tuttun.',
    token: 'brandGold',
  },
  {
    kimlik: 'tempered',
    ad: 'TEMPERED',
    adTR: 'SU VERİLMİŞ',
    kul: 9,
    enMetin: 'It stopped surprising you. You kept going anyway.',
    trMetin: 'Artık seni şaşırtmıyor. Yine de devam ettin.',
    token: 'brandGold',
  },
  {
    kimlik: 'kept',
    ad: 'KEPT',
    adTR: 'KALAN',
    kul: 27,
    enMetin: 'You never needed another one. You never let this one go.',
    trMetin: 'Bir yenisine hiç ihtiyacın olmadı. Bunu da hiç bırakmadın.',
    token: 'brandGold',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 5. ÜÇ KAPI — seans sonu kararı
// ═══════════════════════════════════════════════════════════════════════════

export type KapiDurumu = 'CANLI' | 'PARK';

export interface UcKapi {
  kimlik: 'KEEP' | 'SPLIT' | 'SACRIFICE';
  ad: string;
  adTR: string;
  enMetin: string;
  trMetin: string;
  durum: KapiDurumu;
  /** PARK ise SEBEP zorunlu — park bir sessizlik değil bir CÜMLEDİR. */
  parkSebebi: string | null;
  /**
   * Bu kapı SATIN ALINABİLİR bir kaynak harcıyor mu.
   * SACRIFICE Gold harcar (refinement.service.ts `burnItem(tx, userGold.id,
   * goldCost)`) ve Gold nakit paketlerinde SATILIYOR ⇒ o kapı NAKİT KOMŞUSUDUR.
   */
  ucretliKaynakHarcar: boolean;
  /**
   * Kapının rozet dili. Nakit komşusu kapı ALTIN GİYEMEZ — yoksa oyuncu
   * "kazandım" ile "ödedim"i aynı sarıda görür (anayasa: aynı görsel dili
   * ASLA paylaşmazlar).
   */
  token: string;
}

export const UC_KAPI: readonly UcKapi[] = [
  {
    kimlik: 'KEEP',
    ad: 'KEEP',
    adTR: 'SAKLA',
    enMetin: 'The row stays. Nothing is spent. This is the default and it always is.',
    trMetin: 'Satır yerinde kalır. Hiçbir şey harcanmaz. Varsayılan budur ve hep öyle kalır.',
    durum: 'CANLI',
    parkSebebi: null,
    ucretliKaynakHarcar: false,
    token: 'brandGold',
  },
  {
    kimlik: 'SPLIT',
    ad: 'SPLIT',
    adTR: 'BÖL',
    enMetin:
      'One duplicate becomes ash of this piece. Never the last copy. Open only ' +
      'on pieces no payment rail can reach.',
    trMetin:
      'Bir mükerrer kopya bu parçanın külüne dönüşür. Son kopya asla. Yalnız ' +
      'hiçbir ödeme rayının ulaşamadığı parçalarda açıktır.',
    // 🔴 PARK KALKTI — ÖLÇÜMLE, ŞEMA DEĞİŞMEDEN (T25, 2026-09-11).
    // Parkın sebebi gerçekti: yığın kopya başına köken taşımıyor ve karışmış bir
    // yığında "bu kopya satın alındı mı" CEVAPSIZ. Kapıyı açan ölçüm şu: BAZI
    // PARÇALAR HİÇBİR ÖDEME RAYINDAN GELEMEZ (Gold vitrini · abonelik kademesi ·
    // nakit SKU — üçü de `kanal-haritasi.ts` defterinden TÜRETİLİR). Orada karışım
    // İMKÂNSIZ olduğu için kül dürüsttür. Karar tek yerde: `kul-kaynagi.ts#splitKapisi`
    // (fails-closed: kanal çözülemezse KAPALI). Nöbet: tests/item/kul-kaynagi-nobeti.test.ts.
    durum: 'CANLI',
    parkSebebi: null,
    ucretliKaynakHarcar: false,
    token: 'brandGold',
  },
  {
    kimlik: 'SACRIFICE',
    ad: 'SACRIFICE',
    adTR: 'KUR',
    enMetin: 'Feed the duplicate to the same piece at the altar. Same type only.',
    trMetin: 'Mükerrer kopyayı sunakta aynı parçaya ver. Yalnız aynı tip.',
    durum: 'CANLI',
    parkSebebi: null,
    ucretliKaynakHarcar: true,
    token: 'colorTextMutedDark2',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 6. YAKMA KURALI — son kopya asla
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `burnItem` (refinement.service.ts) son kopyada satırı SİLER ve şema
 * `UserItemEquipment.userItem @relation(onDelete: Cascade)` taşır. Satır
 * silinince `gildedAt` ve `masteryCount` de gider — anayasa "asla geri
 * alınmaz" diyor. Bu yüzden RAF SON KOPYAYA ASLA DOKUNMAZ.
 */
export const YAKMA_KURALI = {
  /** Yakmadan sonra satırda kalması gereken en az kopya. */
  minKalanKopya: 1,
  /** Yakmaya girebilmek için yığının en az boyu. */
  minYiginBoyutu: 2,
  /** Kuşanılı parça yakılmaz (refinement.service.ts `Cannot sacrifice an equipped item` emsali). */
  kusaniliYakilmaz: true,
  /** Yaldızlı yığın (gildedAt != null) yakma listesine HİÇ girmez. */
  yaldizliYakilmaz: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. SINK — kül HİÇBİR itemCode'a akmaz
// ═══════════════════════════════════════════════════════════════════════════

export const KUL_SINKI = {
  /** Külün gittiği tek yer: o parçanın KENDİ kozmetik izi. */
  hedef: 'ASH_MARK',
  hedefTipi: 'KOZMETIK_KAZANIM_IZI' as const,
  /**
   * Külün çevrildiği sarf itemCode'u. `null` ZORUNLUDUR: bir itemCode
   * yazıldığı an o kod ücretli raylardan gelip gelmediğine bakılmaksızın bir
   * MUSLUK olur. Nöbet YASA-3 bunu sınar.
   */
  sarfKodu: null as string | null,
  /** Satılabilir mi — mimari cevap: SKU şekli yok. */
  satilir: false,
  /** Ters yön (kül ← satın alma) var mı — arbitraj rayı. */
  tersYon: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. MUAFİYET — TİPE yazılır, koda değil
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ③ KAPANDI — 0j R2 "çıkar" (T23 · 2026-09-11, bu hattın DIŞINDA, ana hat kapattı):
 * `kademeliDropHavuzu()` (lfa.drop.ts) `NOT: RELIK_DISLAMA` taşıyor; RELIK_DISLAMA,
 * `DOKTRIN_RELIK_ONEKLERI` (src/features/lfa/relik-onekleri.ts — saf modül)
 * üzerinden `itemCode startsWith` yüklemidir. Kimlik relikleri
 * (BUSHIDO_/TEMPEST_/TETSU_) ARTIK DÜŞMÜYOR ⇒ mükerrer OLAMIYOR ⇒ raf onlara
 * hiç dokunamaz. Adayın ④ maddesi ("kimlik hattı parçaları bozulamaz")
 * YAPISAL olarak sağlandı. Ölçüm (prod, 2026-09-10, lfa.drop.ts başlığı):
 * havuzdaki 39 eşyanın 15'i relikti — dışlamadan sonra havuz N=24.
 *
 * [[feedback_muhur_kapsami_tiptir]]: muafiyet TİPE yazılır. Bu depoda doktrin
 * reliğinin TİPİ itemCode ÖNEKİDİR (Order sözlüğüyle birebir: OrderSalute.order)
 * ve TEK kaynaktan okunur — item başına elle yazılmış bir KOD LİSTESİ değildir.
 * Önceki taslak `metadata.line = 'IDENTITY'` diyordu; o alanı HİÇBİR tohum
 * yazmıyordu (scripts/seed-bushido-line.ts `metadata` 0 isabet) — ölü
 * bildirimdi, 2026-09-11'de ölçüldü ve söküldü. Nöbet YASA-7 artık "havuzda
 * mı" değil "DIŞLANIYOR mu" diye sorar (varlık sorgusu kördür).
 */
export const MUAFIYET = {
  yontem: 'TIP' as 'TIP' | 'KOD_LISTESI',
  /** Tip ayırıcı: itemCode öneki — tek kaynak saf modül. */
  tipAlani: 'itemCode.onek',
  tipKaynagi: 'src/features/lfa/relik-onekleri.ts',
  tipSembolu: 'DOKTRIN_RELIK_ONEKLERI',
  /** Canlı uygulanma noktası: havuz seçicisi (harita da aynı imzayı taşır). */
  uygulamaDosyasi: 'src/features/lfa/lfa.drop.ts',
  uygulamaSembolu: 'kademeliDropHavuzu',
  /** Kod listesi YASAK — `null` kalmalı. */
  kodListesi: null as string[] | null,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. OYUNCU METİNLERİ
// ═══════════════════════════════════════════════════════════════════════════

export interface IcerikParcasi {
  kimlik: string;
  /** EN kanonik. */
  enMetin: string;
  /** TR paritesi. `null` = [K-BLOK] BİLEREK ÇEVRİLMEZ (kazanılmış mantra). */
  trMetin: string | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
  /** Bu parçanın düştüğü yüzey. */
  yuzey: string;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    enMetin: 'ASH SHELF',
    trMetin: 'KÜL RAFI',
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › Ash Shelf',
  },
  {
    kimlik: 'tanim',
    enMetin:
      'Every duplicate you own, counted. What the altar accepts can become ' +
      'ash; what it does not, waits — and the shelf says which is which.',
    trMetin:
      'Sahip olduğun her mükerrer kopya, sayılmış. Sunağın kabul ettiği küle ' +
      'dönebilir; etmediği bekler — raf hangisinin hangisi olduğunu söyler.',
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › Ash Shelf',
  },
  {
    kimlik: 'kul-tanimi',
    enMetin:
      'Ash is what a duplicate leaves when you let it go. It stays with the ' +
      'piece it came from. It is not currency: it cannot be bought, sold, ' +
      'traded, or moved to another piece.',
    trMetin:
      'Kül, bir mükerrer kopyanın bıraktığı şeydir. Geldiği parçanın yanında ' +
      'kalır. Para birimi değildir: alınamaz, satılamaz, takas edilemez, ' +
      'başka bir parçaya taşınamaz.',
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › Ash Shelf › info',
  },
  {
    kimlik: 'bos-durum',
    enMetin:
      'NOTHING DOUBLED YET. The shelf fills from LFA drops: when a piece you ' +
      'already own falls again, it lands here. There is nothing you can buy ' +
      'that makes this happen sooner.',
    trMetin:
      'HENÜZ İKİNCİSİ GELMEDİ. Raf LFA düşüşlerinden dolar: zaten sahip ' +
      'olduğun bir parça yeniden düşerse buraya iner. Bunu öne çekecek ' +
      'satın alınabilir hiçbir şey yok.',
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › Ash Shelf (empty)',
  },
  {
    kimlik: 'lore',
    enMetin:
      'The shelf was not built for treasures. It was built for the second ' +
      'one, and the third, and the ninth: the pieces that arrive after you ' +
      'already know their weight. A first drop teaches you what a thing is. ' +
      'Every one after teaches you what you are, which is someone who was ' +
      'still at the keyboard. The shelf keeps no secrets and offers no ' +
      'shortcuts. It only counts, and counting is enough.',
    trMetin:
      'Bu raf hazineler için kurulmadı. İkincisi için kuruldu, üçüncüsü, ' +
      'dokuzuncusu için: ağırlığını çoktan bildiğin parçalar için. İlk ' +
      'düşüş sana o şeyin ne olduğunu öğretir. Sonraki her düşüş senin ne ' +
      'olduğunu öğretir; hâlâ klavyenin başında olan biri. Raf sır tutmaz ' +
      've kestirme sunmaz. Yalnız sayar, ve saymak yeter.',
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › Ash Shelf › info',
  },
  {
    kimlik: 'mantra',
    // DİL [K-BLOK] — BİLEREK ÇEVRİLMEZ. "— The Reader" imzalı KAZANILMIŞ
    // mantra; MantraVault.earnable kanonu (ustanın sesi tek dilde konuşur).
    enMetin: 'You did not get it again. You came back again. — The Reader',
    trMetin: null,
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (achievement host)',
  },
  {
    kimlik: 'mantra-kazanim-tarifi',
    enMetin: '27 ash on a single piece',
    trMetin: null,
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (earnedBy)',
  },
  {
    kimlik: 'split-kapsam-cumlesi',
    enMetin:
      'SPLIT is open only where the piece cannot be bought at all. In a stack ' +
      'a purchased copy and an earned one look the same, and we will not burn ' +
      'a copy we cannot name — so ash comes only from pieces no rail sells.',
    trMetin:
      'BÖL yalnız parçanın hiçbir şekilde satın alınamadığı yerde açıktır. Bir ' +
      'yığında satın alınmış kopya ile kazanılmış kopya aynı görünür; adını ' +
      'koyamadığımız kopyayı yakmayız — kül bu yüzden yalnız hiçbir rayın ' +
      'satmadığı parçalardan doğar.',
    kanal: 'LFA_DROP',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › Ash Shelf › SPLIT (kapsam dışı parçada sönük)',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 10. YASAK SÖZLÜKLER — nöbetin taradığı dil
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet / kota dili. Anayasa: geri sayım · "son şans" YASAK. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'sold out', 'tükendi', 'tukendi',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele',
  'only 1 left', 'only 2 left', 'son 1', 'son 2',
  'countdown', 'geri sayım', 'geri sayim',
  'daily limit', 'günlük limit', 'gunluk limit',
];

/** Zar dili. Kül tablosu ilan edilmiş ve SABİT — olasılık cümlesi giremez. */
export const YASAK_ZAR: readonly string[] = [
  'chance', 'random', 'roll', 'odds', 'luck', 'lucky',
  'şans', 'sans', 'rastgele', 'zar', 'ihtimal', 'olasılık', 'olasilik',
];

/** "Sakinleştirme" dili. Zorluk bir bedel değil MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
];
