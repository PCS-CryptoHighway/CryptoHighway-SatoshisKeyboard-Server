/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KULLANIM YALDIZI — WORN INSCRIPTIONS · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok.
 *   Yalnız İÇERİK + KURAL bildirir ve `tests/icerik/kullanim-yaldizi-nobet.test.ts`
 *   tarafından okunur. Emsal: `src/content/kul-rafi/kul-rafi.icerik.ts`.
 *
 * İLKE — "Aynı nesne İKİ BAĞIMSIZ hatta ilerler."
 *   SAHİPLİK bir eksendir (kaçını topladım), KULLANIM USTALIĞI ayrı bir
 *   eksendir (kaçını gerçekten TAŞIDIM). Tek bir yeni nesne üretmeden
 *   koleksiyonun derinliği ikiye katlanır: 15 kimlik parçasının her biri
 *   İKİNCİ bir yazıt kazanır ve o yazıt yalnız KULLANIMLA açılır.
 *
 * ═══ NİYE BU AİLE ÜRETİLDİ — ÖLÇÜLMÜŞ BOŞLUK ═══════════════════════════════
 * Yaldız mekaniği bu depoda CANLI ve büyük kısmı ZATEN üretilmiş:
 *   · sunucu sayacı + eşik  → `identity-mastery.service.ts` (GILD_THRESHOLD)
 *   · ızgara hücresi        → iOS `InventoryPageItem.swift` (tier + mühür)
 *   · köşe yıldızı          → iOS `ItemIcon.swift` (`gilded`)
 *   · sahne merdiveni       → iOS `ItemStageView.swift` ("MASTERY  12/25")
 *   · CODEX çift sayacı     → iOS `Inventory.swift` codexRow (İÇ-A2, 09-04)
 *   · sicil satırı          → iOS `SicilDetaySheet.swift` ("GILDED · %d chains")
 * Yani MEKANİK var; eksik olan İÇERİK. Bugün yaldız açıldığında oyuncuya
 * YENİ TEK BİR KELİME söylenmiyor: bir yıldız beliriyor ve sayının paydası
 * kayboluyor. 25 zincirlik bir kazanımın ödülü bir ikon durumu.
 *
 * Bu bildirim o boşluğu doldurur: 15 YAZIT + 3 hat unvanı + kullanım
 * gramerinin metinleri. Yeni nesne YOK, yeni sayaç YOK, yeni kapı YOK.
 *
 * ═══ REFERANSTAN NEYİ ALMADIK (ve NİYE) ════════════════════════════════════
 * Referansın "Skin" sekmesinde koleksiyonun büyük kısmı paketle satılıyor
 * (11 ekranın 2'si doğrudan ödeme arkası, 6'sı kısmen kilitli) ve "Star
 * Levels" yıldızı PARAYLA yükseltiyor, yıldız STAT veriyor.
 *   · ALMADIK: yıldızın parayla yükseltilmesi. Bizde işaret bir SUNUCU
 *     GERÇEĞİDİR (`gildedAt` yalnız `masteryCount >= GILD_THRESHOLD` iken
 *     yazılır, idempotent + null guard) — kazanılmadan çizilmesi yapısal
 *     olarak imkânsız.
 *   · ALMADIK: yıldızın stat/çarpan vermesi. Ustalık hiçbir çarpan, hiçbir
 *     stat, hiçbir sıralama etkisi vermez; LFA sıralaması ÇİĞ APS kalır.
 *     Aksi hâlde "skor satın alınamaz" yasası kırılırdı (ölçüm: `gildedAt|
 *     masteryCount` src/features/lfa ve src/features/leaderboard içinde
 *     SIFIR kez geçiyor — YASA-4 bunu her koşuda yeniden ölçer).
 *   · ALMADIK: "ustalığı sıfırlayıp yeniden satma" döngüsü. `sifirlanir:
 *     false` ve nöbet bunu çiviler.
 *   · ALMADIK: görünümü savaş içinde değiştiren skin ekonomisi. Kimlik
 *     parçası kozmetiktir ve kozmetik KALIR.
 */

// ═══════════════════════════════════════════════════════════════════════════
// 0. SÖZLÜK — İKİNCİ BİR LİSTE YAZILMADI (bilerek)
// ═══════════════════════════════════════════════════════════════════════════
//
// Kazanım kanalları ve görsel-dil token'ları bu depoda ZATEN kapalı bir
// sözlükte duruyor. İkinci bir kopya yazmak, "kural İKİ YERDE durursa
// mutasyon yeşil kalır" kusurunun ta kendisi olurdu
// ([[feedback_mutasyon_yesil_kalirsa]]). Bu yüzden İTHAL EDİLİR.

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_ZAR,
  type GorselDil,
  type KazanimKanali,
} from '../kul-rafi/kul-rafi.icerik';

export {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_ZAR,
};
export type { GorselDil, KazanimKanali };

// ═══════════════════════════════════════════════════════════════════════════
// 1. AİLE KİMLİĞİ
// ═══════════════════════════════════════════════════════════════════════════

export const AILE = {
  kimlik: 'kullanim-yaldizi',
  /** EN kanonik aile adı — oyuncuya görünen etiket `WORN`. */
  adEN: 'WORN INSCRIPTION',
  adTR: 'KULLANIM YALDIZI',
  /** Mekaniğin kanonik adı DEĞİŞMEDİ: yaldız = GILDED (SicilMetin kanonu). */
  mekanikAdiEN: 'GILDED',
  tur: 'item-ailesi' as const,
  /** Yeni nesne üretilmedi — var olan 15 parça İKİNCİ bir katman kazandı. */
  yeniNesneSayisi: 0,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  dosya: string;
  /** Tanımın sembolü — nöbet bunun TANIM rolüyle var olduğunu sınar. */
  tanimSembolu: string;
  cagriDosyasi: string;
  cagriSembolu: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
  /** İkincil kapı: sayaç yalnız parça TAKILIYKEN işler. */
  ikincilKapi: string;
}

export const KANAL_KANITI: KanalKaniti = {
  kanal: 'ZINCIR',
  dosya: 'src/features/user/item/identity-mastery.service.ts',
  tanimSembolu: 'registerIdentityMasteryTick',
  cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
  cagriSembolu: 'registerIdentityMasteryTick',
  bayrak: null,
  ikincilKapi: 'userItemEquipment',
};

/**
 * 🔴 AYIRT EDİCİ KANIT — "BAYRAKSIZ" bir YOKLUK İDDİASIDIR ve yokluk iddiası
 * kapsam ister ([[feedback_yokluk_iddiasi]]). Aynı çağrı yerindeki DİĞER BEŞ
 * tick'in HEPSİ bayraklıdır. Nöbet önce bu beşinde bayrak sözlüğünü BULUR
 * (tarayıcının çalıştığının kanıtı — [[feedback_vakum_basari]]), sonra bizim
 * serviste BULAMADIĞINI söyler. Tarayıcı ölürse pozitif kontrol kırmızı yanar.
 */
export const KARDES_TICKLER: readonly string[] = [
  'src/features/quest/quest.service.ts',
  'src/features/season/season.service.ts',
  'src/features/orders/orders.service.ts',
  'src/features/events/events.service.ts',
];

/** Bayrak sözlüğü — tarama bu kelimelerle yapılır (yorumlar ayıklanır). */
export const BAYRAK_SOZLUGU: readonly string[] = [
  'evaluateFlags',
  'isFeatureEnabled',
  'FLAG',
  'flag',
];

// ═══════════════════════════════════════════════════════════════════════════
// 3. KAPSAM TİPTİR — 15 kod ELLE yazılmadı, seed'den TÜRETİLİR
// ═══════════════════════════════════════════════════════════════════════════
//
// [[feedback_muhur_kapsami_tiptir]]: elle yazılan bir kod listesi, listeye
// girmeyen canlı kardeş tipi SESSİZCE muaf bırakır. Yazıt sözlüğünün kapsamı
// bu yüzden seed dosyalarından okunur ve nöbet TAM ÖRTÜŞME arar: seed'e yeni
// bir kimlik parçası eklenirse, yazıtı yazılana kadar nöbet KIRMIZI yanar.

export const KAPSAM = {
  prefixler: ['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const,
  seedDosyalari: [
    'scripts/seed-bushido-line.ts',
    'scripts/seed-tempest-line.ts',
    'scripts/seed-tetsu-line.ts',
  ] as const,
  /** Kod listesi YASAK — türetme zorunlu. */
  elleYazilanKodListesi: null as string[] | null,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. EŞİK — TEK GERÇEK SUNUCUDA, METİN ONU TEKRAR EDER
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Eşik burada SAYIYLA YAZILMAZ. Sunucudaki `GILD_THRESHOLD` tek gerçektir;
 * bu bildirim yalnız oyuncuya görünen SAYI SÖZCÜĞÜNÜ taşır ve nöbet sözcüğü
 * sunucu sayısıyla karşılaştırır. Eşik 25'ten çıkarsa metin YALAN olur ve
 * YASA-3 kırmızı yanar — "Twenty-five chains, worn." cümlesi bugün üç
 * yüzeyde yazılı ve BUGÜNE KADAR hiçbir nöbeti yoktu.
 */
export const ESIK_METNI = {
  /** Oyuncu metinlerinde geçen sayı sözcüğü. */
  sozcukEN: 'Twenty-five',
  sozcukENKucuk: 'twenty-five',
  sozcukTR: 'Yirmi beş',
  /** Sözcüğün sayı karşılığı — nöbet bunu sunucu sabitiyle eşitler. */
  sayi: 25,
  /** Sunucudaki tek gerçeğin adresi (sembolle çapalı). */
  kaynakDosya: 'src/features/user/item/identity-mastery.service.ts',
  kaynakSembol: 'GILD_THRESHOLD',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. YAZITLAR — 15 parça, İKİNCİ satır, YALNIZ yaldızda görünür
// ═══════════════════════════════════════════════════════════════════════════
//
// ═══ DİL SINIFI: [K-BLOK] — BİLEREK ÇEVRİLMEZ ══════════════════════════════
// Bu satırlar `RelicLore.line(for:)` ile AYNI ÇAĞRI YERİNDE, aynı tipografide,
// birinci satırın hemen altında basılır. `RelicLore` F3.1'de [K] olarak
// MÜHÜRLÜ (kazınmış yazıt; hiçbir şeyi AÇIKLAMIYOR, İMZALIYOR). İkinci satır
// [Ç] yapılsaydı TEK BİR BLOKTA üstteki cümle İngilizce, alttaki Türkçe
// olurdu — K4'te dōjō koç havuzunda kapattığımız kırığın birebir aynısı.
// Muafiyet DOSYAYA değil bu TİPE yazılır: `dil: 'K-BLOK'` taşıyan her satır.
//
// İçerik testi de aynı sonucu veriyor: hiçbiri item'ın ne YAPTIĞINI
// söylemiyor. Hepsi TAŞIYANI anlatıyor. Ton TME: zorluk bir bedel değil bir
// MÜLKİYET KANITI; "sakinleştirme" dili YASAK.

export interface Yazit {
  itemCode: string;
  /** Sahiplik satırı (BUGÜN canlı, iOS `RelicLore.lines`) — kıyas için. */
  sahiplikSatiri: string;
  /** KULLANIM satırı — yalnız `gildedAt != null` iken çizilir. */
  kullanimSatiri: string;
  /** `null` = [K-BLOK] bilerek çevrilmez. */
  kullanimSatiriTR: string | null;
  dil: 'K-BLOK';
}

export const YAZITLAR: readonly Yazit[] = [
  // ── BUSHIDŌ — sükûnet ──────────────────────────────────────────────────
  {
    itemCode: 'BUSHIDO_ZANSHIN_BLADE',
    sahiplikSatiri: 'The cut ends. The awareness does not.',
    kullanimSatiri: 'Twenty-five endings, and you stayed awake through every one.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'BUSHIDO_ENSO_BRUSH',
    sahiplikSatiri: 'One stroke, unclosed — tomorrow enters there.',
    kullanimSatiri: 'The circle is still open. You are the one who kept drawing.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'BUSHIDO_MUSHIN_KEYS',
    sahiplikSatiri: 'Hands that move before the mind can flinch.',
    kullanimSatiri: 'The hands stopped asking. You did not stop arriving.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'BUSHIDO_FUDO_EMBER',
    sahiplikSatiri: 'The immovable flame does not flicker for news.',
    kullanimSatiri: 'The flame was never the one being tested.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'BUSHIDO_IKKEN_TAIKO',
    sahiplikSatiri: 'One strike. One drum. One heart.',
    kullanimSatiri: 'Struck until counting became a habit you could put down.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },

  // ── TEMPEST — fırtına ──────────────────────────────────────────────────
  {
    itemCode: 'TEMPEST_RAIKO_FANG',
    sahiplikSatiri: 'Thunder does not ask permission.',
    kullanimSatiri: 'The fang did not sharpen. The grip did.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TEMPEST_ARASHI_KEYS',
    sahiplikSatiri: 'Typed in the eye of the storm.',
    kullanimSatiri: 'The storm typed nothing. Every key was yours.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TEMPEST_KAMINARI_DRUM',
    sahiplikSatiri: 'The sky keeps the beat. You keep striking.',
    kullanimSatiri: 'The sky kept time until you stopped needing it to.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TEMPEST_DENKO_COIL',
    sahiplikSatiri: 'Charge held is charge wasted.',
    kullanimSatiri: 'Nothing was held back. Twenty-five times, nothing.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TEMPEST_SUSANOO_BANNER',
    sahiplikSatiri: 'Raised where the storm was loudest.',
    kullanimSatiri: 'Raised once. Carried twenty-five times. That is the difference.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },

  // ── TETSU — demir ──────────────────────────────────────────────────────
  {
    itemCode: 'TETSU_ANVIL',
    sahiplikSatiri: 'Everything that lands here leaves harder.',
    kullanimSatiri: 'It never softened. Neither did the hand that came back to it.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TETSU_HAMMER',
    sahiplikSatiri: 'It is going to hurt more. Swing anyway.',
    kullanimSatiri: 'It hurt more. You swung anyway, and then again.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TETSU_CHAIN',
    sahiplikSatiri: 'Every link, a session that did not break.',
    kullanimSatiri: 'Twenty-five links, and not one of them was handed to you.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TETSU_BRAND',
    sahiplikSatiri: 'Not decoration. Proof.',
    kullanimSatiri: 'The mark is not on the iron. It is on the one who carried it.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
  {
    itemCode: 'TETSU_CORE',
    sahiplikSatiri: 'Iron remembers the fire that made it.',
    kullanimSatiri: 'The fire is finished. What it made is still working.',
    kullanimSatiriTR: null,
    dil: 'K-BLOK',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 6. HAT UNVANLARI — İKİ EKSEN, İKİ AD
// ═══════════════════════════════════════════════════════════════════════════
//
// Sahiplik unvanı BUGÜN canlı (`IdentitySet.title`, 5/5 toplandığında).
// Kullanım unvanı YENİ ve BAŞKA bir eksendir: hattın bir parçası yaldızlanınca
// açılır (iOS `IdentityAppearanceSlot.Rutbe.usta` — bugün ADI YOK).
// İkisi AYNI olamaz: aynı ad iki ekseni tek eksene indirir ve "kaçını
// topladım" ile "kaçını taşıdım" ayrımı çöker. YASA-5 bunu çiviler.

export interface HatUnvani {
  set: 'bushido' | 'tempest' | 'tetsu';
  /** BUGÜNKÜ sahiplik unvanı (iOS `IdentitySet.title` aynası). */
  sahiplikUnvani: string;
  /** YENİ kullanım unvanı — yaldızla açılır. */
  kullanimUnvani: string;
  /** Kullanım unvanı KAZANIM dilinde sergilenir. */
  token: string;
}

export const HAT_UNVANLARI: readonly HatUnvani[] = [
  {
    set: 'bushido',
    sahiplikUnvani: 'STILL HAND',
    kullanimUnvani: 'TWENTY-FIVE STILL',
    token: 'brandGold',
  },
  {
    set: 'tempest',
    sahiplikUnvani: 'STORMBORN',
    kullanimUnvani: 'TWENTY-FIVE STORMS',
    token: 'brandGold',
  },
  {
    set: 'tetsu',
    sahiplikUnvani: 'UNBROKEN',
    kullanimUnvani: 'TWENTY-FIVE STRIKES',
    token: 'brandGold',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 7. SAYAÇ GRAMERİ — aynı hücrede iki işaret, iki dil
// ═══════════════════════════════════════════════════════════════════════════
//
// 🔴 KAZANILAN İLE SATIN ALINAN AYNI GÖRSEL DİLİ PAYLAŞMAZ ve bu ailede o
// ayrım BİR İRONİYİ örtmüyor: kimlik parçasının KENDİSİ Gold ile satın
// alınabilir (`system_caravan_trader`, 25.000–120.000 Gold). Yani sahiplik
// sayacı bir KANIT DEĞİLDİR ve altın giyemez. Yaldız sayacı kazanımdır ve
// brandGold giyer. Aynı hücrede iki işaret, iki dil.

export type Eksen = 'SAHIPLIK' | 'USTALIK';

export interface SayacGrameri {
  eksen: Eksen;
  /** Oyuncunun gördüğü biçim. */
  bicim: string;
  /** Örnek — nöbet biçimle tutarlılığı sınamaz, insan okur. */
  ornek: string;
  gorselDil: GorselDil;
  token: string;
  /** Sıfırda ne yazar (ZERO LAW: "0/5" basılmaz). */
  sifirDurumu: string;
  yuzey: string;
}

export const SAYAC_GRAMERI: readonly SayacGrameri[] = [
  {
    eksen: 'SAHIPLIK',
    bicim: '{owned}/{total}',
    ornek: '4/5',
    gorselDil: 'SATIN_ALIM',
    token: 'brandMuted',
    sifirDurumu: 'ZeroLaw.toTarget — hedef basılır, "0/5" basılmaz',
    yuzey: 'Profile › Inventory › CODEX satırı',
  },
  {
    eksen: 'USTALIK',
    bicim: '★{gilded}/{total}',
    ornek: '★2/5',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    sifirDurumu: 'sayaç SESSİZ — yaldız yoksa yıldız hiç çizilmez',
    yuzey: 'Profile › Inventory › CODEX satırı',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 8. OYUNCU METİNLERİ — chrome (EN kanonik + TR paritesi ZORUNLU)
// ═══════════════════════════════════════════════════════════════════════════

export interface IcerikParcasi {
  kimlik: string;
  enMetin: string;
  /** TR paritesi. `null` YALNIZ [K-BLOK] mantra/yazıt için. */
  trMetin: string | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
  yuzey: string;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'etiket',
    enMetin: 'WORN',
    trMetin: 'TAŞINMIŞ',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › relic sahnesi (yaldızlıyken yazıtın üstü)',
  },
  {
    kimlik: 'kural',
    enMetin:
      'Gilding is written by use: Twenty-five Omegatsu chains completed while ' +
      'this piece is equipped. It cannot be bought, gifted, traded or reset.',
    trMetin:
      'Yaldız kullanımla yazılır: bu parça kuşanılıyken tamamlanan yirmi beş ' +
      'Omegatsu zinciri. Satın alınamaz, hediye edilemez, takas edilemez, ' +
      'sıfırlanamaz.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › relic sahnesi › MASTERY hücresi (dokunuşla açılan bilgi)',
  },
  {
    kimlik: 'ilerleme',
    enMetin: 'Worn through %d of Twenty-five chains.',
    trMetin: 'Yirmi beş zincirin %d tanesinde taşındı.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › relic sahnesi › MASTERY hücresi',
  },
  {
    kimlik: 'bos-durum-hic-takilmamis',
    // 🔴 BU AİLENİN VAR OLUŞ SEBEBİ OLAN CÜMLE: dolu koleksiyon, boş sicil.
    enMetin:
      'COLLECTED, NEVER CARRIED. The shelf counts what you own. This line ' +
      'counts what you took into the chain. Equip a piece and the count starts.',
    trMetin:
      'TOPLANDI, HİÇ TAŞINMADI. Raf sahip olduğunu sayar. Bu satır zincire ' +
      'yanında götürdüğünü sayar. Bir parçayı kuşan, sayaç başlar.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › CODEX (sahip var · yaldız yok · sayaç 0)',
  },
  {
    kimlik: 'bos-durum-hic-parca-yok',
    enMetin:
      'NOTHING WORN YET. No identity piece is equipped, so nothing is being ' +
      'counted. The count belongs to the piece, not to the account.',
    trMetin:
      'HENÜZ TAŞINAN YOK. Kuşanılı bir kimlik parçası yok, dolayısıyla sayılan ' +
      'da yok. Sayaç hesabın değil, parçanın üstündedir.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › CODEX (hiç kimlik parçası yok)',
  },
  {
    kimlik: 'cikarma-durustlugu',
    // Doğru mekanik: sayaç userItem üstünde durur; çıkarmak yazılanı silmez,
    // yalnız saymayı durdurur. "Merak etme" demiyoruz — GERÇEĞİ söylüyoruz.
    enMetin:
      'Taking it off does not erase what is written. It only stops the count.',
    trMetin: 'Çıkarmak yazılanı silmez. Yalnız saymayı durdurur.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › relic sahnesi › MASTERY hücresi (bilgi)',
  },
  {
    kimlik: 'durustluk-itirafi',
    // 🔴 SATIN ALINABİLENİ İNKÂR ETMİYORUZ. Parça satılır; işaret satılmaz.
    enMetin:
      'The piece can be bought. The mark on it cannot. That is the whole ' +
      'difference between owning a thing and having used it.',
    trMetin:
      'Parça satın alınabilir. Üstündeki işaret alınamaz. Bir şeye sahip ' +
      'olmakla onu kullanmış olmak arasındaki bütün fark budur.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Inventory › CODEX › başlık altı (tek satır)',
  },
  {
    kimlik: 'a11y-yildiz',
    enMetin: 'Gilded. Worn through Twenty-five chains.',
    trMetin: 'Yaldızlı. Yirmi beş zincir boyunca taşındı.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'VoiceOver — ItemIcon yıldızı (bugün etiketi YOK; UYGULAMA_KAPILARI/1)',
  },
  {
    kimlik: 'a11y-sayac',
    enMetin: 'Owned %1$d of %2$d. Gilded %3$d of %2$d.',
    trMetin: '%2$d parçanın %1$d tanesi sende. %2$d parçanın %3$d tanesi yaldızlı.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'VoiceOver — CODEX satırı (iki sayaç TEK cümlede okunur)',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 9. MANTRA — [K-BLOK], "— The Reader" imzalı, MantraVault.earnable
// ═══════════════════════════════════════════════════════════════════════════
//
// ⚠ MEVCUT `enso` mantrası "25 Omegatsu chains" ile kazanılıyor ve o sayaç
// BAŞKADIR (iOS yerel `mantraOmegatsuCount` — parça takılı olsun ya da
// olmasın sayar). Bu mantranın şartı AYNI SAYI DEĞİL AYNI ŞART DEĞİL:
// TEK BİR PARÇA ÜSTÜNDE, o parça takılıyken. İkisi karışırsa oyuncu iki
// farklı kazanımı tek kazanım sanar; bu yüzden `earnedBy` metni parçayı
// açıkça söyler.

export const MANTRA = {
  id: 'worn',
  text: 'You did not collect it. You carried it. — The Reader',
  earnedBy: 'Twenty-five Omegatsu chains on one equipped piece',
  trMetin: null as string | null,
  dil: 'K-BLOK' as const,
  yuzey: 'MantraVault.earnable (achievement host)',
  token: 'brandGold',
};

// ═══════════════════════════════════════════════════════════════════════════
// 10. HAREKET — ÖLÇÜLMEDEN MALİYET EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════
//
// Performans bütçesi: 120 Hz ProMotion · iPhone Air taban · ana iş parçacığı
// 8.33 ms. Bu depo bugün ÜÇ ayrı kalemde aynı kararı verdi: taban ölçümü
// yokken görsel maliyet EKLENMEDİ. Bu aile de aynı kararı verir.

export type HareketDurumu = 'CANLI' | 'PARK';

export interface HareketSpec {
  kimlik: string;
  durum: HareketDurumu;
  /** Kullanılacak RDL yolu. Doğrudan `withAnimation(...)` YASAK. */
  rdlYolu: string | null;
  /** Kare bütçesi — ÖLÇÜLDÜYSE ms, ölçülmediyse `null` + park sebebi. */
  kareButcesiMs: number | null;
  /** Bütçenin DAYANAĞI — "muhtemelen ucuz" bir dayanak değildir. */
  butceDayanagi: string;
  /** Reduce Motion açıkken ne görünür — boşluk DEĞİL, dürüst hâl. */
  reduceMotion: string;
  /** Yaşam döngüsü: ne zaman başlar, ne zaman DURUR. */
  yasamDongusu: string;
  /**
   * 🔴 DÖNGÜSEL Mİ — ALAN, CÜMLE DEĞİL. İlk hâlinde nöbet bunu `yasamDongusu`
   * DÜZ METNİNDE 'repeatForever' arayarak ölçüyordu ve M0'da KIRILDI: cümlenin
   * kendisi *"repeatForever YOK"* yazıyordu, yani YOKLUĞU ANLATAN yorum
   * varlığın kanıtı sayılıyordu ([[feedback_yorum_kodu_taklit_eder]]).
   * Karar alana taşındı; prose asla kanıt değildir.
   */
  dongusel: boolean;
  /** Döngüselse onu DURDURAN kanca. Döngüsel değilse `null`. */
  durdurucu: string | null;
  /** PARK ise sebep ZORUNLU. */
  parkSebebi: string | null;
}

export const HAREKET: readonly HareketSpec[] = [
  {
    kimlik: 'yazit-belirisi',
    durum: 'CANLI',
    // travel:false — yalnız opaklık. HIG ayrımı: yol ALMAYAN hareket Reduce
    // Motion'da kısaltılmaz, çünkü vestibüler yük üretmez.
    rdlYolu: 'RDLMotion.honest(RDLMotion.reveal, travel: false)',
    kareButcesiMs: null,
    butceDayanagi:
      'YENİ KATMAN YOK: yazıt, sahiplik satırının (ItemStageView RelicLore ' +
      'Text) ZATEN var olan VStack\'ine ikinci bir Text olarak girer. Blur ' +
      'yok · gradient yok · Canvas yok · shadow yok. Yani maliyet sınıfı ' +
      'ÖLÇÜLMÜŞ bir emsalin aynısıdır (aynı stack, aynı tip). Ham ms iddiası ' +
      'EDİLMİYOR — ölçülmemiş sayı yazmak bu deponun yasak listesinde.',
    reduceMotion:
      'Yazıt anında ve TAM görünür (opaklık geçişi yok). Kapalıyken de içerik ' +
      'AYNI — kaybolan tek şey 0.22 sn\'lik belirme.',
    yasamDongusu:
      'Tek atış: `isGilded` false→true geçişinde ya da sahne açılışında bir ' +
      'kez koşar. Sürekli bir döngü kurulmaz ⇒ durdurulacak bir şey yoktur.',
    dongusel: false,
    durdurucu: null,
    parkSebebi: null,
  },
  {
    kimlik: 'yaldiz-kutlamasi',
    durum: 'PARK',
    rdlYolu: null,
    kareButcesiMs: null,
    butceDayanagi:
      'Ölçüm YOK. Bir kutlama katmanı (parıltı/iz/partikül) yeni bir render ' +
      'katmanı demektir ve bu cihaz sınıfında tabanı ölçülmemiştir.',
    reduceMotion: 'PARK — uygulanmadı.',
    yasamDongusu: 'PARK — uygulanmadı.',
    dongusel: false,
    durdurucu: null,
    parkSebebi:
      '🔴 ÖLÇÜM YOK: 25. zincirin bittiği an LFA sahnesinin İÇİNDEDİR ve o ' +
      'sahnenin kare bütçesi bu ailede ölçülmedi. Ayrıca kutlama tetikleri ' +
      'başka bir hattın elinde (LFA drop · Omegatsu kartı · Quantum Reforge ' +
      'teslimi). Kutlama eklenirse achievement host\'a bağlanır (izole ses = ' +
      'gürültü) ve tetiği o hatla birlikte açılır. Bugün: PARK-OLCUM.',
  },
];

/**
 * Doğrudan animasyon API'si — bildirimde geçmesi YASAK (Reduce Motion kaçağı).
 *
 * ⚠ MUAFİYET TİPTİR, DOSYA DEĞİL ([[feedback_muhur_kapsami_tiptir]]): nöbet
 * taramadan ÖNCE yalnız BU BİLDİRİMİN GÖVDESİNİ söker — yasak kelimelerin
 * listesi, tanımı gereği o kelimeleri içerir. Dosyanın tamamına verilen bir
 * af, sonraki satırda yazılacak gerçek kaçağı da affederdi.
 */
export const YASAK_ANIMASYON_API: readonly string[] = [
  'withAnimation(.easeInOut',
  'withAnimation(.easeOut',
  'withAnimation(.easeIn',
  'withAnimation(.linear',
  'withAnimation(.spring',
];

// ═══════════════════════════════════════════════════════════════════════════
// 11. UX KAPILARI — hangi yüzey, kaç dokunuş, ne eksik
// ═══════════════════════════════════════════════════════════════════════════

export interface UxKapisi {
  kimlik: string;
  yuzey: string;
  /** Profil sekmesinden itibaren dokunuş sayısı. */
  dokunus: number;
  /** Hedef alanı ≥44pt mi. */
  hedefAlaniTamamMi: boolean;
  /** VoiceOver bu yüzeyde ne der. */
  voiceOver: string;
  /** BUGÜN canlı mı, yoksa bu bildirimin açtığı iş mi. */
  durum: 'CANLI' | 'ACIK-IS';
  not: string;
}

export const UX_KAPILARI: readonly UxKapisi[] = [
  {
    kimlik: 'codex-cift-sayac',
    yuzey: 'Profile › Inventory › CODEX satırı',
    dokunus: 1,
    hedefAlaniTamamMi: true,
    voiceOver: 'a11y-sayac metni — iki sayaç TEK cümlede.',
    durum: 'CANLI',
    not:
      'ZATEN ÜRETİLMİŞ (İÇ-A2, 2026-09-04): sahiplik "4/5" + yaldız "★2/5" ' +
      'aynı satırda basılıyor. YENİDEN ÜRETİLMEDİ; bu bildirim yalnız ' +
      'gramerini ve VoiceOver cümlesini çiviliyor.',
  },
  {
    kimlik: 'sahne-yaziti',
    yuzey: 'Profile › Inventory › relic sahnesi',
    dokunus: 2,
    hedefAlaniTamamMi: true,
    voiceOver: 'Yazıt düz metindir; ayrı düğme DEĞİL, ekstra jest YOK.',
    durum: 'ACIK-IS',
    not:
      'Sahiplik satırı (RelicLore) bugün basılıyor; kullanım satırı için ' +
      'ItemStageView\'de `isGilded` dalı gerekir. TEK dosya dokunuşu.',
  },
  {
    kimlik: 'yildiz-a11y',
    yuzey: 'VoiceOver — ItemIcon yıldızı',
    dokunus: 0,
    hedefAlaniTamamMi: true,
    voiceOver: 'a11y-yildiz metni.',
    durum: 'ACIK-IS',
    not:
      '🔴 ÖLÇÜLDÜ: ItemIcon yıldızı `allowsHitTesting(false)` bir overlay ve ' +
      'accessibilityLabel TAŞIMIYOR ⇒ ekran okuyucuda yaldız BUGÜN SESSİZ. ' +
      'Kazanılmış bir işaretin duyurulmaması bir kayıptır. Dokunma jesti ' +
      'EKLENMEZ (yıldız düğme değildir) — yalnız etiket.',
  },
  {
    kimlik: 'bos-durum',
    yuzey: 'Profile › Inventory › CODEX (yaldız yok)',
    dokunus: 1,
    hedefAlaniTamamMi: true,
    voiceOver: 'bos-durum-* metni olduğu gibi okunur.',
    durum: 'ACIK-IS',
    not:
      'Bugün yaldız sayacı sıfırda SESSİZ (ZERO LAW doğru uygulanmış) ama ' +
      'sessizlik AÇIKLAMASIZ: oyuncu ikinci eksenin var olduğunu öğrenmiyor. ' +
      'İki boş durum metni bunu kapatır.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 12. SATIŞ VE YASAKLAR
// ═══════════════════════════════════════════════════════════════════════════

export const SATIS = {
  /** Yaldız satılmaz. */
  satilir: false,
  /** Sıfırlanıp yeniden satılmaz (referansın döngüsü ALINMADI). */
  sifirlanir: false,
  /** Hediye/takas edilemez — kazanım kopyaya değil, KULLANANA aittir. */
  devredilir: false,
  /** Hiçbir çarpan/stat/sıralama etkisi YOK. */
  statVerir: false,
  /** Yaldızın karşılığı olan bir itemCode YOK — bir kod, bir musluktur. */
  itemKodu: null as string | null,
  /**
   * ⚠ PARÇA satın alınabilir (caravan_trader, Gold). Bu inkâr edilmez;
   * `durustluk-itirafi` metni oyuncuya bunu AÇIKÇA söyler.
   */
  parcaSatinAlinabilir: true,
} as const;

/** Ücretli rayların tarandığı yerler — yaldız buralara SIZMAMALI. */
export const UCRETLI_RAYLAR: readonly string[] = [
  'src/seed/packdefinition.seed.json',
  'src/features/subscription/grant/subscription-grant.service.ts',
  'src/features/subscription/grant/tier-grant.config.ts',
];

/** Stat/çarpan sözlüğü — ustalık metinlerinde geçmesi YASAK. */
export const YASAK_STAT: readonly string[] = [
  'multiplier',
  'bonus',
  'boost',
  'stat',
  'power',
  'damage',
  'score',
  'rank up',
  'çarpan',
  'carpan',
  'güç',
  'guc',
  'hasar',
  'skor',
];

/** Ustalığın sızmaması gereken ağaçlar (skor satın alınamaz). */
export const STAT_SIZINTI_TARAMASI = {
  yasakDizinler: ['src/features/lfa', 'src/features/leaderboard'],
  /** POZİTİF KONTROL: tarayıcı çalışıyorsa BURADA bulmak ZORUNDA. */
  kontrolDizini: 'src/features/user/item',
  semboller: ['gildedAt', 'masteryCount'],
} as const;
