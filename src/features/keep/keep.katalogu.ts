/**
 * THE KEEP — TOPLAMA HATTI KATALOĞU (içerik, koddan AYRI)
 *
 * ═══ BU DOSYA NE ══════════════════════════════════════════════════════════
 * Kalıcı, çok basamaklı, GERİ SAYIMSIZ bir koleksiyon hattı. Oyuncunun
 * sahiplik + kullanım + set tamamlığı eylemleri TEK bir kalıcı puan çizgisini
 * besler; çizgi basamaklara bölünür, her basamak bir KOZMETİK KARO öder.
 * Tavan görünür, hiçbir basamak süreye bağlı değildir: **bugün ulaşmayan
 * yarın ulaşır.**
 *
 * Katalog `quest.katalogu.ts` emsalini izler: içerik burada, yazan taraf
 * ayrı. İçeriği SINAYAN test veritabanı açmak zorunda kalmaz — bu yüzden
 * nöbet gerçekten yazılabilir (`tests/keep/keep-nobeti.test.ts`).
 *
 * ═══ ADI NİYE "THE KEEP" ══════════════════════════════════════════════════
 * Bir keep, kalenin EN İÇ odasıdır — gece bekçisinin (T10) beklediği yer —
 * ve aynı zamanda "tuttuğun şey" demektir. İki anlam da doktrinin kendisi:
 * *"zorluk … istediğim şeyi diğerlerinden koruyan tek şey."* Referansın
 * hiçbir özel adı taşınmadı; ad kendi evrenimizin dilinden (odak · sabır ·
 * zincir · eşik) türedi.
 *
 * ═══ 🔴 KAZANIM EĞRİSİ — ÖLÇÜLDÜ, TERSİ HATTI DOĞDUĞU AN ÖLDÜRÜR ══════════
 * `lfa.config.ts` BASE_DROP_RATES + `lfa.waterfall.ts` çarpanı
 * (`base × combo × 0.0001 + base`) ile ölçüldü:
 *
 *   tüketilebilir-OLMAYAN tier toplamı, combo 0'da  = %0,1108
 *     ⇒ İLK RELİK için beklenen ≈ 903 Omegatsu
 *   combo 100.000'de (×11)  = %1,22   ⇒ ≈ 82 Omegatsu
 *   combo 1.000.000'de (×101) = %11,19 ⇒ ≈ 9 Omegatsu
 *
 * Bu yüzden hattın ALT basamakları ZİNCİRLE beslenir (1 · 10 · 25), ÜST
 * basamakları relik/set tamamlığıyla. Ters kurulsaydı yeni oyuncu ilk
 * basamağı ~900 Omegatsu beklerdi — `quest.katalogu.ts`teki ulaşılabilirlik
 * yasasının birebir aynısı: doğduğu an ölü içerik üretilmez.
 *
 * ═══ 🚫 ANAYASA ÇİTİ — BU KATALOĞUN DEĞİŞTİREMEYECEĞİ ŞEYLER ══════════════
 * · Hat KOZMETİK öder. Elmas/P1X/Gold/USD ÖDEMEZ; yoksa koleksiyon bir gelir
 *   musluğuna döner ve "içerik kazanımla gelir" TERSİNE çevrilir.
 * · Basamak, puan ve karo hiçbir rayda SATILMAZ, P1X'le AÇILMAZ.
 * · ⚠ ÖDÜL BİR `Item` SATIRI OLAMAZ. `lfa.drop.ts → ensureTradePairForItem`
 *   düşen HER Item için otomatik GOLD çifti açıyor (`techNetwork.upsert`).
 *   Karo `Item` olarak verilseydi Terminal'de Gold'la ALINABİLİR olurdu ve
 *   "satılmaz" sınırı kendiliğinden, sessizce çökerdi. Karo AYRI bir kozmetik
 *   defterinde durur.
 * · Hat LFA'ya DOKUNMAZ: combo/drop/tier/sıralama/quantum/pasif okunmaz bile
 *   değiştirilmez. Sıralama çiğ APS kalır. Hat LFA'nın ETRAFINA kurulur.
 * · GERİ SAYIM YOK. "son şans" / "süre doluyor" dili yasak; tek meşru rozet
 *   BEKLEYEN ÖDÜL rozetidir (kazanılmış hak), süreli baskı değil.
 *
 * ═══ SAYMA YOK (kural 6) İLE ÇELİŞMEZ — KAPSAM SINIRI ═════════════════════
 * `tests/tme/sayma-yok-kurali.test.ts` yasağın kapsamını yazıyor: yasak olan
 * ÇABANIN ORTASINDAKİ geri sayım SORUSUdur ("4 kaldı"), kart DURUMU değil
 * ("18 TO GO" açıkça YASAK DEĞİL). Bu hattın "N / 36" satırı bir durumdur ve
 * performans sırasında değil, kasa ekranında okunur.
 */

// ─────────────────────────────────────────────────────────────────────────
// TİPLER
// ─────────────────────────────────────────────────────────────────────────

/**
 * ═══ 🔴 İKİNCİ ÖLÇÜM TURU (2026-09-10, toplama-hatti ajanı) — ÜÇ DÜZELTME ═══
 * İlk yazım nöbetiyle 23/23 yeşildi; yeşil, "orada bakmadım"ın da rengidir.
 * Üç iddia koda karşı ölçüldü ve üçü de düzeltildi:
 *
 * ① `SET_SEALED` SATIN ALINABİLİYORDU. Kaynak `v3-badge/badge.service.ts`
 *    `setComplete = equippedItems.length >= REQUIRED_ITEMS` (3) — kökene
 *    BAKMAZ. `tier-grant.config.ts` TIER_GRANTS[4].firstGrant.masters =
 *    APS + FIRE + OMEGATSU (+ULTIMATE), TIER_GRANTS[3] = APS + OMEGATSU; hepsi
 *    `subscription-grant.service.ts` → `addUserItemByCode(..., 'GRANT_SUB')`.
 *    Yani Ultimate abone üç master'ı takar, set "mühürlenir", kasa +1 yazardı:
 *    abonelik → basamak. Anayasa: kazanılan ile satın alınan aynı dili
 *    paylaşmaz; brandGold karo bir GRANT_SUB satırından doğamaz.
 *    ⇒ Her SAHİPLİK kaynağı `kazanimKapisi: 'EARNED_ONLY'` taşır ve kapı TEK
 *    kaynaktan okunur: `kazanim.ts → kazanilmisMi` (GRANT_SUB · PURCHASED_* ·
 *    UNKNOWN puan YAZMAZ). Nöbet K13 bunu mutasyonla sınar.
 *
 * ② "İLK ÜÇ BASAMAK SALT ZİNCİRLE ALINIR — RELİK GEREKMİYOR" YANLIŞTI.
 *    GILD yalnız `IDENTITY_PREFIXES` (BUSHIDO_/TEMPEST_/TETSU_) item'ı
 *    TAKILIYKEN sayar (`identity-mastery.service.ts`); o parçaya önce SAHİP
 *    olmak gerekir (drop · rütbe ödülü · Gold kostüm rayı). SET_SEALED üç
 *    master ister. Salt zincirle toplanabilen puan FIRST_CHAIN + TEN_CHAINS
 *    idi = 2 < 3 (2. basamak eşiği) ⇒ 2. basamak için ilk relik beklenirdi
 *    (combo 0'da ≈ 903 Omegatsu) — hat 2. basamakta ölürdü.
 *    ⇒ Ağırlık düzeltildi: TEN_CHAINS = 2 (1+2 = 3 → 2. basamak SALT
 *    ZİNCİRLE), GILD = 3 (3+3 = 6 → 3. basamak = İLK YALDIZ, brief'in kendi
 *    eğrisi: 1 · 10 · 25). Kullanımın şansın üç katı ödenmesi bir tercih
 *    değil TME'nin kendisidir: yaldız 25 TAŞINMIŞ zincirdir, relik bir zardır.
 *    Yaldızın ÖN ŞARTI (parça sahipliği) gizlenmez, `onSart` alanında yazılıdır;
 *    puan parçaya değil YALDIZA yazılır — Gold kostüm yaldızı KISALTMAZ.
 *
 * ③ BRIEF'İN "TAMAMLADIĞI HER HAT" KAYNAĞI YOKTU. Sunucu kimlik hattının
 *    5/5 tamamlığını ZATEN kökeniyle hesaplıyor: `leaderboard.service.ts →
 *    unvanHesapla(sahip, kazanilan).earned` — BEŞİN BEŞİ DE kazanılmışsa
 *    `true` ("dört parçayı satın alıp birini kazanan, hepsini kazanana eşit
 *    görünürdü"). `LINE_SEALED` o alanı okur; ikinci bir kural yazılmaz.
 *
 * 🅿 İLK 10.000 OYUNCU (ölçüldü, gizlenmez): `early-user-reward.service.ts`
 *    üç relik'i (FIRE_MASTER · KEYBOARD · REFINE_MASTER) `EARNED_EVENT` ile
 *    verir — mühürlü doktrin (PK-doktrin-09) bunu KAZANIM sayar ⇒ kohort
 *    kasaya 3 puanla doğar (2. basamak açık) ve ilk zincirle 4'e çıkar.
 *    Kohort dolunca yeni oyuncu yukarıdaki salt-zincir yolundan yürür.
 */

/** Bir puanın nereden geldiği — hat yalnız bu ALTI kapıdan beslenir. */
export type KeepKaynakKodu =
  | 'FIRST_CHAIN'
  | 'TEN_CHAINS'
  | 'GILD'
  | 'FIRST_RELIC'
  | 'SET_SEALED'
  | 'LINE_SEALED';

/**
 * Kazanım kapısı — kaynağın SATIN ALINAMAZLIĞI nereden gelir.
 *   EARNED_ONLY     sahiplik kaynağı; yalnız `kazanilmisMi(acquisition)` satır
 *                   puan yazar (GRANT_SUB · PURCHASED_* · UNKNOWN yazmaz)
 *   KULLANIM_KANITI kullanım kaynağı; satın alınacak bir şey yok — sayaç
 *                   yalnız tamamlanan Omegatsu ile artar (gild)
 *   ZINCIR_KANITI   zincir kaynağı; sayaç monotonik ve yalnız oyunla artar
 */
export type KazanimKapisi = 'EARNED_ONLY' | 'KULLANIM_KANITI' | 'ZINCIR_KANITI';

/**
 * Kaynağın hangi motorla beslendiği. Alt basamaklar ZİNCİR'le, üst basamaklar
 * SAHİPLİK'le beslenir — kazanım eğrisi ölçümünün kodlanmış hâli.
 */
export type KeepBesleyici = 'ZINCIR' | 'SAHIPLIK';

export interface KeepKaynak {
  kod: KeepKaynakKodu;
  /** Oyuncuya görünen ad (EN kanonik). */
  ad: string;
  /** Bir tetiklenişin yazdığı puan. */
  puan: number;
  /** Ömürde kaç kez yazabilir; `null` = tekrarlı (özne başına bir kez). */
  enFazla: number | null;
  besleyici: KeepBesleyici;
  /** 🔴 KANAL — kanalı olmayan içerik ÜRETİLMEZ. Boş bırakılamaz. */
  kanal: string;
  /**
   * Kanal kanıtı — SEMBOLLE çapalanır, satır numarasıyla DEĞİL
   * (satır sessizce kayar ve kalemi yanlışlıkla "açık" gösterir).
   */
  kanit: string;
  /**
   * 🔴 SATIN ALINAMAZLIK KAPISI (ikinci ölçüm turu ①). SAHİPLİK kaynağı
   * `EARNED_ONLY` dışında bir kapı taşıyamaz; nöbet K13 bunu çiviler.
   * Tip bilerek birleşim, literal DEĞİL — mutasyonla sınanabilsin diye.
   */
  kazanimKapisi: KazanimKapisi;
  /** Kapının CANLI koddaki sembolü (`kazanilmisMi` · `unvanHesapla` …). */
  kapiKaniti: string;
  /**
   * 🔴 CONSUMABLE SAYMAZ (DERSLER KARAR 126 c, Blok 413). `true` ise kapı
   * `kazanilmisMi` yerine `relicSayilirMi` okur: `Item.consumable = true` kod
   * (GOLD · H2O · scroll) kazanılmış izle gelse de puan YAZMAZ. Relic teçhizat
   * ve kanıttır, para birimi değil. Çetelenin relic ailesiyle AYNI kural.
   * Tip bilerek `boolean` — mutasyonla sınanabilsin diye (bkz. `lfayaYazar`).
   */
  tuketilirHaric: boolean;
  /**
   * Ön şart — puanın yazılması için oyuncunun ÖNCE sahip olması gereken şey.
   * `null` = ön şart yok. Gizlenmez: "zorluk gizlenemez" (T10) bunu ister.
   */
  onSart: string | null;
  /** Dedupe öznesi: aynı özne iki kez puan yazamaz. */
  ozneAciklamasi: string;
  /**
   * Hat LFA'ya yazar mı? DAİMA false — LFA DONUK, hat LFA'nın ETRAFINA kurulur.
   *
   * ⚠ Tip bilerek `boolean`, `false` DEĞİL. Literal tip kuralı derleyiciye
   * taşısaydı nöbet MUTASYONLA SINANAMAZDI (mutasyon derlenmez ⇒ kanıt yok)
   * ve kural yalnız burada, tek yerde dururdu. Kuralı çivileyen yer
   * `tests/keep/keep-nobeti.test.ts` → K10'dur.
   */
  lfayaYazar: boolean;
}

export type KeepKaroTuru = 'KOZMETIK';

export interface KeepBasamak {
  /** 1'den başlar, kalıcıdır. */
  sira: number;
  /** Bu basamağın açıldığı toplam puan. Kesin artan. */
  esik: number;
  /** Karo adı — EN [K], çevrilmez (ad bir KİMLİKTİR, RelicLore emsali). */
  karoAdi: string;
  /** Karo satırı — oyuncuya görünen normal metin, TR paritesi ZORUNLU. */
  satirEn: string;
  satirTr: string;
  tur: KeepKaroTuru;
  /**
   * ⚠ Karo bir `Item` satırı OLAMAZ (ensureTradePairForItem gerekçesi).
   * Tip bilerek `boolean` — bkz. `KeepKaynak.lfayaYazar` künyesi: literal tip
   * nöbeti mutasyonla sınanamaz hâle getirirdi. Çivileyen yer K7'dir.
   */
  itemSatiri: boolean;
  /** 🔴 KANAL — kanalı olmayan basamak ÜRETİLMEZ. Fiyat alanı YOKTUR. */
  kanal: string;
}

export type ButceSinifi = 'OLCULDU' | 'DEVRALINAN' | 'OLCULMEDI';
export type HareketDurumu = 'URETILDI' | 'PARK-OLCUM';

export interface KeepHareket {
  ad: string;
  /** Hangi RDL yolundan geçer. Doğrudan `withAnimation(.easeInOut(...))` YASAK. */
  rdlYolu: string;
  /** Yol alan mı (travel) — Reduce Motion kapısının ayrımı budur. */
  travel: boolean;
  butceSinifi: ButceSinifi;
  /** Kare bütçesi dayanağı — NEYE dayanarak. Boş bırakılamaz. */
  butceDayanagi: string;
  /** Reduce Motion açıkken ne GÖRÜNÜR — boşluk değil, DÜRÜST hâl. */
  reduceMotion: string;
  /** Ne zaman başlar, ne zaman DURUR. */
  yasamDongusu: string;
  repeatForever: boolean;
  /** repeatForever ise ZORUNLU. */
  onDisappear: boolean;
  disablesAnimations: boolean;
  durum: HareketDurumu;
}

// ─────────────────────────────────────────────────────────────────────────
// ① İÇERİK — HAT KİMLİĞİ
// ─────────────────────────────────────────────────────────────────────────

/** Oyuncuya görünen hat adı. EN kanonik, çevrilmez. */
export const KEEP_ADI = 'THE KEEP';

/**
 * Hat mantrası — doktrin damgası, EN [K], çevrilmez.
 * İki yasayı tek nefeste söyler: hiçbiri verilmedi (satılmaz), hiçbiri
 * süreli değil (geri sayım yok).
 */
export const KEEP_MANTRA = 'NOTHING HERE WAS GIVEN. NOTHING HERE EXPIRES.';

/**
 * Hat lore'u — EN [K]. Ton: TME. "Sakinleştirme" dili YOK; hedefin hep açık
 * olması bir merhamet değil bir ARİTMETİKTİR (kıtlık uydurulmadığı için).
 */
export const KEEP_LORE = [
  'A keep is not a prize room. It is the last room — the one that still',
  'stands after everything outside it has been taken.',
  '',
  'What stands here stood because you came back. It does not close at',
  'midnight and it does not open for money. It opens for the next chain.',
  '',
  'The top rung is open today and it will be open on the day you reach it.',
  'That is not mercy. Nothing here is scarce, so nothing here can run out.',
].join('\n');

/** Boş durum — ZeroLaw: rakam değil KELİME. "0/36" bir duvardır, basılmaz. */
export const KEEP_BOS_DURUM = {
  zeroLawKelimesi: 'NOT YET',
  en: 'NOT YET — the keep is empty. Close one chain and the first rung opens.',
  tr: 'NOT YET — kasa boş. Bir zincir kapat, ilk basamak açılır.',
} as const;

// ─────────────────────────────────────────────────────────────────────────
// ② İÇERİK — PUAN KAYNAKLARI (hepsi CANLI yolda, FLAG YOK)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Canlı yol: `wssOnline.ts` → `handleLFAAction` (`lfa.socket.ts`).
 * `lfa.socket.ts` içinde TEK BİR `*_ENABLED` / `flags.` okuması YOK
 * (ölçüldü, grep boş) — quest/season/events/daily'nin AKSİNE. Yani bu hat
 * karanlık bir bayrağın arkasında doğmaz.
 */
export const KEEP_KAYNAKLARI: KeepKaynak[] = [
  {
    kod: 'FIRST_CHAIN',
    ad: 'FIRST CHAIN',
    puan: 1,
    enFazla: 1,
    besleyici: 'ZINCIR',
    kanal: 'Omegatsu zinciri',
    kanit:
      'lfa.socket.ts → handleLFAAction (Omegatsu tamamlama dalı) ; ' +
      'mission.progress.service.ts → longestChainCount (monotonik: kazanılan geri alınmaz)',
    kazanimKapisi: 'ZINCIR_KANITI',
    kapiKaniti: 'longestChainCount',
    tuketilirHaric: false,
    onSart: null,
    ozneAciklamasi: 'sabit özne "1" — ömürde bir kez',
    lfayaYazar: false,
  },
  {
    kod: 'TEN_CHAINS',
    ad: 'TEN CHAINS',
    /** 2 puan: 1 + 2 = 3 ⇒ 2. basamak SALT ZİNCİRLE açılır (ikinci ölçüm turu ②). */
    puan: 2,
    enFazla: 1,
    besleyici: 'ZINCIR',
    kanal: 'Omegatsu zinciri',
    kanit:
      'mission.progress.service.ts → longestChainCount >= 10 ; ' +
      'iOS karşılığı zaten canlı: AchievementsViewModel id "combat-chains-10"',
    kazanimKapisi: 'ZINCIR_KANITI',
    kapiKaniti: 'longestChainCount',
    tuketilirHaric: false,
    onSart: null,
    ozneAciklamasi: 'sabit özne "10" — ömürde bir kez',
    lfayaYazar: false,
  },
  {
    kod: 'GILD',
    ad: 'GILD',
    /** 3 puan: 3 + 3 = 6 ⇒ 3. basamak = İLK YALDIZ (25 taşınmış zincir). Kullanım, şansın üç katı öder. */
    puan: 3,
    enFazla: null,
    besleyici: 'ZINCIR',
    kanal: 'Yaldız (gild) — item TAKILIYKEN 25 Omegatsu',
    kanit:
      'identity-mastery.service.ts → GILD_THRESHOLD = 25 + gildedAt yazımı (idempotent, gildedAt null guard) ; ' +
      'lfa.socket.ts → registerIdentityMasteryTick (drop yolu TAMAMLANDIKTAN sonra, fire-and-forget)',
    kazanimKapisi: 'KULLANIM_KANITI',
    kapiKaniti: 'registerIdentityMasteryTick',
    tuketilirHaric: false,
    onSart:
      'Bir kimlik parçasına (BUSHIDO_/TEMPEST_/TETSU_) SAHİP olmak — drop · rütbe ödülü · Gold kostüm rayı. ' +
      'Puan parçaya değil YALDIZA yazılır: satın alma yaldızı kısaltmaz, 25 zincir 25 zincirdir.',
    ozneAciklamasi: 'yaldızlanan UserItem.id — her item bir kez',
    lfayaYazar: false,
  },
  {
    kod: 'FIRST_RELIC',
    ad: 'FIRST RELIC',
    puan: 1,
    enFazla: null,
    besleyici: 'SAHIPLIK',
    kanal: 'LFA drop',
    kanit:
      'lfa.drop.ts → resolveDrop / resolveTieredDrop / resolveBasicDrop ; ' +
      'kazanim.ts → ItemAcquisition "EARNED_DROP" + relicSayilirMi (kazanılmış VE consumable değil; ' +
      'GOLD/H2O/scroll düşüşü relic değil — KARAR 126 c, çetele relic ailesiyle aynı kural)',
    kazanimKapisi: 'EARNED_ONLY',
    kapiKaniti: 'relicSayilirMi',
    tuketilirHaric: true,
    onSart: null,
    ozneAciklamasi: 'itemCode — ilk kez KAZANILMIŞ olarak sahip olunan her kod bir kez',
    lfayaYazar: false,
  },
  {
    kod: 'SET_SEALED',
    ad: 'SET SEALED',
    puan: 1,
    enFazla: null,
    besleyici: 'SAHIPLIK',
    kanal: 'Set tamamlığı',
    kanit:
      'v3-badge/badge.service.ts → REQUIRED_ITEMS = 3 + setComplete ; ' +
      'İLK KEZ true olduğu an tek atış yazılır — setComplete TAKILIYA bağlı ve GERİ ALINABİLİR, ' +
      'puan ise geri alınamaz (kazanılan geri alınmaz) ; ' +
      '🔴 KAPI: takılı üç master\'ın ÜÇÜ DE kazanilmisMi (kazanim.ts) — ' +
      'tier-grant.config.ts TIER_GRANTS[3|4].firstGrant.masters GRANT_SUB damgalıdır ve YAZMAZ',
    kazanimKapisi: 'EARNED_ONLY',
    kapiKaniti: 'kazanilmisMi',
    tuketilirHaric: false,
    onSart: 'Üç çekirdek master (FIRE · APS · OMEGATSU) KAZANILMIŞ ve takılı — abonelik grant\'ı saymaz.',
    ozneAciklamasi: 'gameSlug — her modül seti bir kez',
    lfayaYazar: false,
  },
  {
    kod: 'LINE_SEALED',
    ad: 'LINE SEALED',
    /** 2 puan: beş parçanın beşi de kazanılmış bir hat — tek relik'in iki katı, yaldızdan az. */
    puan: 2,
    enFazla: 3,
    besleyici: 'SAHIPLIK',
    kanal: 'Hat tamamlığı',
    kanit:
      'leaderboard.service.ts → IDENTITY_SETS (3 hat × 5 kod) + unvanHesapla(sahip, kazanilan).earned ; ' +
      'earned YALNIZ beşin beşi de kazanilmisMi ise true — kural TEK YERDE, burada kopyalanmaz',
    kazanimKapisi: 'EARNED_ONLY',
    kapiKaniti: 'unvanHesapla',
    tuketilirHaric: false,
    onSart: 'Hattın 5 parçasının 5\'i de KAZANILMIŞ (drop · rütbe · etkinlik); Gold kostüm satırı hattı mühürlemez.',
    ozneAciklamasi: 'IDENTITY_SETS.title (STILL HAND · STORMBORN · UNBROKEN) — her hat bir kez',
    lfayaYazar: false,
  },
];

// ─────────────────────────────────────────────────────────────────────────
// ③ İÇERİK — BASAMAKLAR + KAROLAR
// ─────────────────────────────────────────────────────────────────────────

/**
 * Eşikler ÜÇGEN sayılardır (1·3·6·10·15·21·28·36): şeffaf, ezberlenebilir,
 * uydurma değil. Tavan 36'da DURUR ve ekranda GÖRÜNÜR — "zorluk gizlenemez"
 * (T10) doğrudan bunu ister.
 *
 * ULAŞILABİLİRLİK (ikinci ölçüm turu ② ile DÜZELTİLDİ — eski satır "ilk üç
 * basamak salt zincirle, relik gerekmiyor" diyordu ve yanlıştı):
 *   1 puan  FIRST_CHAIN                     → basamak 1  (ilk seans, ilk gün)
 *   +2      TEN_CHAINS                      → basamak 2  (3 puan) — SALT ZİNCİR
 *   +3      GILD × 1 (25 TAŞINMIŞ zincir)   → basamak 3  (6 puan) — İLK YALDIZ
 * İlk iki basamak hiçbir sahiplik istemez. Üçüncüsü bir kimlik parçasına
 * SAHİP olmayı ister (drop · rütbe · Gold kostüm) ama puanı parça değil
 * YALDIZ yazar; satın alınan hiçbir şey 25 zinciri kısaltmaz. Dördüncüden
 * itibaren relik/set/hat tamamlığı devreye girer. Nöbet K5 bunu ÖLÇER,
 * varsaymaz (`saltZincirPuani` + `ucuncuBasamakIlkYaldizlaAcilirMi`).
 */
export const KEEP_BASAMAKLARI: KeepBasamak[] = [
  {
    sira: 1,
    esik: 1,
    karoAdi: 'FIRST LIGHT',
    satirEn: 'One chain closed. The shelf is no longer empty.',
    satirTr: 'Bir zincir kapandı. Raf artık boş değil.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'Omegatsu zinciri',
  },
  {
    sira: 2,
    esik: 3,
    karoAdi: 'THE PLAIN SHELF',
    satirEn: 'Nothing rare here yet. Everything here is real.',
    satirTr: 'Burada henüz nadir bir şey yok. Buradaki her şey gerçek.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'Omegatsu zinciri',
  },
  {
    sira: 3,
    esik: 6,
    karoAdi: 'WORN EDGE',
    satirEn: 'Use leaves a mark. The mark is the receipt.',
    satirTr: 'Kullanım iz bırakır. İz makbuzdur.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'Yaldız (gild)',
  },
  {
    sira: 4,
    esik: 10,
    karoAdi: 'THE NIGHT WATCH',
    satirEn: 'What is hard to reach is hard to take from you.',
    satirTr: 'Ulaşması zor olan, elinden alınması da zor olandır.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'Yaldız (gild) · LFA drop',
  },
  {
    sira: 5,
    esik: 15,
    karoAdi: 'THE LONG MIDDLE',
    satirEn: 'The middle is longer than the start. That is where it is decided.',
    satirTr: 'Orta, başlangıçtan uzundur. Karar orada verilir.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'LFA drop',
  },
  {
    sira: 6,
    esik: 21,
    karoAdi: 'THE QUIET ROW',
    satirEn: 'None of these shout. Every one of them was earned.',
    satirTr: 'Bunların hiçbiri bağırmıyor. Hepsi kazanıldı.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'LFA drop',
  },
  {
    sira: 7,
    esik: 28,
    karoAdi: 'THE WALL',
    satirEn: 'You did not climb over the wall. You built it by climbing.',
    satirTr: 'Duvarı aşmadın. Tırmanarak ördün.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'LFA drop · Set tamamlığı · Hat tamamlığı',
  },
  {
    sira: 8,
    esik: 36,
    karoAdi: 'THE INNER KEEP',
    satirEn: 'The last room. It was open the whole time.',
    satirTr: 'Son oda. En baştan beri açıktı.',
    tur: 'KOZMETIK',
    itemSatiri: false,
    kanal: 'LFA drop · Yaldız (gild)',
  },
];

// ─────────────────────────────────────────────────────────────────────────
// ④ HAREKET / EFEKT — "ölçülmeden maliyet EKLENMEZ"nin kodlanmış hâli
// ─────────────────────────────────────────────────────────────────────────

/**
 * Bu depo bugün üç ayrı kalemde AYNI kararı verdi: taban ölçümü yokken görsel
 * maliyet EKLENMEDİ. Aynı karar burada bir ALAN oldu:
 *   `butceSinifi === 'OLCULMEDI'` ⇒ `durum` ZORUNLU olarak `PARK-OLCUM`.
 * Yani ölçülmemiş bir efekt "muhtemelen ucuz" diye sevk edilemez; nöbet
 * (K9) buna izin vermez.
 *
 * Performans çiti: 120Hz ProMotion · iPhone Air taban · ana iş parçacığı
 * 8.33 ms.
 */
export const KEEP_HAREKETLERI: KeepHareket[] = [
  {
    ad: 'basamak-varisi',
    rdlYolu: 'RDLMotion.honest(.reveal, travel: false) + RDLMotion.staggerDelay(index)',
    travel: false,
    butceSinifi: 'DEVRALINAN',
    butceDayanagi:
      "YENİ KATMAN YOK. `.reveal` (easeOut 0.22) repoda sevk edilmiş RDL token'ı; " +
      'kademe tavanlı (stagger 0.035 × cap 6 = 210 ms) ve panelin kendi kaymasının İÇİNDE biter — ' +
      'iki animasyon değil TEK jest. Yeni süre İCAT EDİLMEDİ, mevcut token bağlandı.',
    reduceMotion:
      'DEĞİŞMEZ. travel:false ⇒ yalnız opaklık; HIG ayrımı gereği kısaltılmaz. ' +
      'Dürüst hâl: basamaklar YERİNDE ve TAM okunur, yalnız beliriş yumuşaklığı kalır — boşluk değil.',
    yasamDongusu: 'Tek atış, listenin ilk görünüşünde. Ekran kapanınca hiçbir şey sürmez.',
    repeatForever: false,
    onDisappear: false,
    disablesAnimations: false,
    durum: 'URETILDI',
  },
  {
    ad: 'basamak-toreni',
    rdlYolu:
      'AchievementCelebrationOverlay (achievement host) — headerLabel "◇  RUNG EARNED  ◇", ' +
      'isMilestone yalnız 8. basamakta true, cta: nil',
    travel: true,
    butceSinifi: 'DEVRALINAN',
    butceDayanagi:
      "PnLCelebrationOverlay DNA'sının SEVK EDİLMİŞ hâli yeniden kullanılır; yeni overlay YOK, izole ses YOK. " +
      "⚠ `AchievementCTA` enum'una case EKLENMEZ (iki exhaustive switch'i birden kırar) — " +
      "cta nil bırakılır, CONTINUE aynen kalır. Farklı kategorilerin aynı infra'yı headerLabel ile " +
      'yeniden kullanması dosyanın kendi künyesinde yazılı desendir.',
    reduceMotion:
      "RDLMotion.honest kapısı host'ta zaten var; travel kısalır. Dürüst hâl: karo, adı ve " +
      '"N / 36" satırı TAM görünür — tören kısalır, BİLGİ kısalmaz.',
    yasamDongusu: "Tek atış, basamak kazanıldığı an. CONTINUE ile kapanır; kuyruk host'ta sıralanır.",
    repeatForever: false,
    onDisappear: false,
    disablesAnimations: false,
    durum: 'URETILDI',
  },
  {
    ad: 'yaldiz-suzulmesi',
    rdlYolu: 'RDLMotion.honest(.arrive, travel: true) — gradyan süpürme, karo yüzeyinde',
    travel: true,
    butceSinifi: 'OLCULMEDI',
    butceDayanagi:
      "🅿 PARK-OLCUM. Bu depoda gradyan süpürmenin iPhone Air'de ana iş parçacığında kaç ms " +
      'istediğine dair TABAN ÖLÇÜM YOK. Ölçemediğim bir maliyeti "muhtemelen ucuz" diye eklemek ' +
      'bu deponun yasak listesindedir. Açılış koşulu: 8 karolu kasa duvarında kare süresi ölçülür; ' +
      "8.33 ms bütçesinin içinde kalırsa durum URETILDI'ye çevrilir, kalmazsa efekt DÜŞER.",
    reduceMotion:
      'Kapalıyken süpürme HİÇ çalışmaz; karo statik brandGold hairline ile durur — ' +
      'yaldız bilgisi kaybolmaz, yalnız hareket kaybolur.',
    yasamDongusu:
      'Park edildiği için bugün HİÇ başlamaz. Açılırsa: tek atış, karo görünüşünde; repeatForever YOK.',
    repeatForever: false,
    onDisappear: false,
    disablesAnimations: false,
    durum: 'PARK-OLCUM',
  },
];

// ─────────────────────────────────────────────────────────────────────────
// ⑤ UX — hangi yüzey, kaç dokunuş, boş durum, erişilebilirlik
// ─────────────────────────────────────────────────────────────────────────

/**
 * 🔴 22 SAYAÇ İLK KEZ BİR KASAYA BAĞLANIR.
 * Ölçüldü: `AchievementsViewModel.swift` 22 başarım üretiyor ve
 * `Achievement.swift` künyesi birebir *"Client-side achievement system. No
 * backend migration required"* diyor; iki dosyada `reward|grant|claim`
 * araması **0 isabet**. Yani çubuk doluyor, kimse eline bir şey vermiyor.
 * Kasa SUNUCUDA kurulur — puan İSTEMCİDEN alınamaz.
 */
export const KEEP_UX = {
  /** Birincil yüzey: başarım ekranının tepesinde bir kasa şeridi. */
  birincilYuzey: 'AchievementsView — üstte "THE KEEP" şeridi (N / 36 + sıradaki basamak)',
  /** Ölçüldü: Profile → AchievementsTeaserCard → pushAchievements(). */
  dokunusYolu: ['Profil sekmesi', 'AchievementsTeaserCard → pushAchievements()'],
  dokunusSayisi: 2,
  /** İkincil yüzey: kazanılan karoların durduğu duvar. */
  ikincilYuzey: 'Profil → keep duvarı (kazanılmış karolar, kronolojik)',
  bosDurum: KEEP_BOS_DURUM,
  /** Hedef alanı — RDL çiti. */
  minHedefAlaniPt: 44,
  /** Tap jesti VoiceOver’a DÜĞME der; okunuş sırası: ad → durum → mesafe. */
  voiceOverRolu: 'button',
  voiceOverKalibiEn: 'Rung %d, %@. %d of %d points. %@.',
  voiceOverKalibiTr: 'Basamak %d, %@. %d / %d puan. %@.',
  /**
   * 🔴 KAZANILAN ≠ SATIN ALINAN — SOMUT TOKEN.
   * Kazanım-kanıtı karo: `Color.brandGold` (earned-only; `HighwayPassViewModel`
   * künyesi birebir *"brandGold KULLANILMAZ (earned-only)"* diyerek bu ayrımı
   * zaten çiviliyor). Satın alınan kozmetikler (vitrin slotu 1.000 Gold ·
   * isim rengi 500 Gold) NÖTR kalır: `Color.brandMuted`.
   */
  kazanilanToken: 'Color.brandGold',
  satinAlinanToken: 'Color.brandMuted',
  /** Geri sayım YOK — tek meşru rozet BEKLEYEN ÖDÜL rozetidir. */
  geriSayim: false,
  bekleyenOdulRozeti: true,
  /**
   * Bekleyen rozetin YÜZEYİ (ölçüldü, iOS): `SideMenuView` "Achievements"
   * satırı `CollapsibleMenuSection(title: "Daily")` akordiyonundadır ⇒ rozet
   * `PulseKey` yeni bir yaprak olarak (kind `.claim`, kategori `.daily`)
   * o satırda + akordiyon toplamında yanar; `PulseCollectStrip` (Terminal
   * tepesi, tek çağrı) kazanılmış basamağı 1 dokunuşta kasaya götürür —
   * 26.42 dersi: kazanılmış ödül 3 adım uzakta olamaz. `.claim` YALNIZ claim'de
   * söner (kazanılmış ganimet görülmekle ölmez).
   */
  bekleyenRozetYuzeyi: 'PulseKey (yeni yaprak · kind .claim · kategori .daily) + PulseCollectStrip',
  /** Bekleyen ödül varken en kısa yol: şerit → kasa → basamak dokunuşu. */
  bekleyenkenDokunusSayisi: 2,
  /** Tavan ekranda görünür (T10: zorluk gizlenemez). */
  tavanGorunur: true,
} as const;

// ─────────────────────────────────────────────────────────────────────────
// ⑤b — 22 SAYAÇ ↔ KASA BAĞI (her sayaç ya BAĞLI ya YAZILI gerekçeyle DIŞARIDA)
// ─────────────────────────────────────────────────────────────────────────

/**
 * `AchievementsViewModel.swift` 22 başarım üretir (ölçüldü: `id: "` 22 isabet).
 * "Sayaç sayıyor ama kimse dinlemiyor" kusuru (quest-katalogu nöbeti G1) burada
 * TERSİNDEN kapatılır: kasa hangi sayaçları dinler, hangilerini NİYE dinlemez —
 * hepsi yazılı. Dinlenmeyen sayaç bir eksik değil bir KARARDIR; gerekçesi
 * olmayan karar kapıdan geçmez (nöbet K14).
 *
 * Kasa YALNIZ sahiplik + kullanım + set/hat tamamlığı + zincir tabanını dinler.
 * Para, skor-komşusu (APS), satın alınabilir yol taşıyan (Reforge/Gold) ve
 * ayrı defteri olan (streak) sayaçlar DIŞARIDA kalır.
 */
export type SayacBagi =
  | { id: string; bag: 'BAGLI'; kaynak: KeepKaynakKodu; not: string }
  | { id: string; bag: 'BAGLANMAZ'; gerekce: string };

export const KEEP_SAYAC_BAGI: SayacBagi[] = [
  { id: 'combat-first-omegatsu', bag: 'BAGLI', kaynak: 'FIRST_CHAIN', not: 'threshold 1 · progress chains>0 — sunucu longestChainCount' },
  { id: 'combat-chains-10', bag: 'BAGLI', kaynak: 'TEN_CHAINS', not: 'threshold 10 — sunucu longestChainCount >= 10' },
  {
    id: 'combat-chains-100',
    bag: 'BAGLANMAZ',
    gerekce:
      'Zincir sayacı 10\'dan sonra kasaya girmez: hat alt basamağını zincirle, üstünü sahiplik/kullanımla besler; ' +
      '100/500/1000 zinciri ayrıca puanlamak hattı GRIND merdivenine çevirir (referansın güç merdiveninin zaman ikizi). Kaydı başarım duvarı tutar.',
  },
  {
    id: 'combat-chains-500',
    bag: 'BAGLANMAZ',
    gerekce: 'combat-chains-100 ile aynı karar: zincir tabanı 1 ve 10\'da biter; uzun zincir kaydı başarım duvarında ve Kayıt Salonu\'nda durur, kasada değil.',
  },
  {
    id: 'combat-chains-1000',
    bag: 'BAGLANMAZ',
    gerekce: 'combat-chains-100 ile aynı karar: zincir tabanı 1 ve 10\'da biter; uzun zincir kaydı başarım duvarında ve Kayıt Salonu\'nda durur, kasada değil.',
  },
  {
    id: 'combat-aps-30',
    bag: 'BAGLANMAZ',
    gerekce: 'APS skor komşusudur (sıralama çiğ APS). Kasa skora bakmaz: "skor satın alınamaz" yasasının ikizi "skor puan da üretmez"dir; LFA donuk kalır.',
  },
  {
    id: 'combat-aps-50',
    bag: 'BAGLANMAZ',
    gerekce: 'combat-aps-30 ile aynı karar: APS bir skor ölçüsüdür, kasa yalnız sahiplik + kullanım + tamamlık dinler.',
  },
  {
    id: 'streak-3',
    bag: 'BAGLANMAZ',
    gerekce: 'Gün disiplininin kendi defteri var (THE ROAD / F04 basamak mühürleri); iki defter aynı günü iki kez ödemez. Ayrıca computeLevel paidTier=4 kapısı streak türevlerini para sızıntısına açık tutar.',
  },
  { id: 'streak-7', bag: 'BAGLANMAZ', gerekce: 'streak-3 ile aynı karar: seri THE ROAD defterinde ödenir, kasa aynı günü ikinci kez saymaz.' },
  { id: 'streak-30', bag: 'BAGLANMAZ', gerekce: 'streak-3 ile aynı karar: seri THE ROAD defterinde ödenir, kasa aynı günü ikinci kez saymaz.' },
  { id: 'streak-100', bag: 'BAGLANMAZ', gerekce: 'streak-3 ile aynı karar: seri THE ROAD defterinde ödenir, kasa aynı günü ikinci kez saymaz.' },
  { id: 'streak-365', bag: 'BAGLANMAZ', gerekce: 'streak-3 ile aynı karar: seri THE ROAD defterinde ödenir, kasa aynı günü ikinci kez saymaz.' },
  {
    id: 'forge-first',
    bag: 'BAGLANMAZ',
    gerekce: 'Quantum Reforge P1X + Boost Scroll ister; scroll nakit→Gold→scroll yoluyla SATILIYOR (HÜKÜM DEFTERİ YASAK-4 ölçüm notu, dört ayak). Satın alınabilir yol taşıyan sayaç kasaya giremez.',
  },
  { id: 'forge-paragon', bag: 'BAGLANMAZ', gerekce: 'forge-first ile aynı karar: reforge basamağı satın alınabilir yol taşır (scroll rayı), kasa o sayacı dinlemez.' },
  { id: 'forge-ancient', bag: 'BAGLANMAZ', gerekce: 'forge-first ile aynı karar: reforge basamağı satın alınabilir yol taşır (scroll rayı), kasa o sayacı dinlemez.' },
  { id: 'forge-primal', bag: 'BAGLANMAZ', gerekce: 'forge-first ile aynı karar: reforge basamağı satın alınabilir yol taşır (scroll rayı), kasa o sayacı dinlemez.' },
  { id: 'wealth-p1x-1m', bag: 'BAGLANMAZ', gerekce: 'P1X bakiyesi bir para sayacıdır; hat para saymaz ve para ödemez — koleksiyonun bir gelir/harcama musluğuna dönmesinin ilk adımı bu olurdu.' },
  { id: 'wealth-p1x-1b', bag: 'BAGLANMAZ', gerekce: 'wealth-p1x-1m ile aynı karar: bakiye sayacı kasaya girmez, hat para saymaz.' },
  { id: 'wealth-gold-1k', bag: 'BAGLANMAZ', gerekce: 'Gold gerçek parayla alınabilen bir IAP\'tır (1.000 / 7.500 / 25.000 Gold, CONSUMABLE); satın alınabilir sayaç kasaya giremez.' },
  {
    id: 'collector-master-1',
    bag: 'BAGLI',
    kaynak: 'FIRST_RELIC',
    not: 'iOS masterCount (sahip olunan *_MASTER) — kasada karşılığı İLK KAZANILMIŞ master relik; GRANT_SUB master yazmaz',
  },
  {
    id: 'collector-master-3',
    bag: 'BAGLI',
    kaynak: 'SET_SEALED',
    not: 'iOS "Hold all 3 core Masters" — kasada karşılığı üçü de kazanılmış + takılı set; abonelik grant\'ı yazmaz',
  },
  {
    id: 'collector-100',
    bag: 'BAGLANMAZ',
    gerekce: 'Envanter ADET toplamıdır (quantity); Gold rayı ve paketlerle şişer, kazanım kanıtı değildir. Kasa ADET değil İLK SAHİPLİK sayar (FIRST_RELIC, kod başına bir kez).',
  },
];

// ─────────────────────────────────────────────────────────────────────────
// ⑥ KOPYALANMAYACAKLAR — neyi ALMADIK ve NİYE
// ─────────────────────────────────────────────────────────────────────────

export const KEEP_ALINMAYANLAR: { ne: string; niye: string }[] = [
  {
    ne: 'Hattı GÜÇ merdiveniyle beslemek ("N dövüşçüyü bir üst rütbeye uyandır")',
    niye:
      "O hat doğrudan savaş gücüne çıkıyor ve pay-to-win'e komşu. Bizim hattımız YALNIZ " +
      'sahiplik + kullanım (gild) + set tamamlığından beslenir; hiçbir çarpana, skora ya da ' +
      'drop oranına dokunmaz — sıralama çiğ APS kalır.',
  },
  {
    ne: 'Kademe sekmelerinin yanındaki kırmızı "!"li SÜRELİ etkinlik ve komşu geri sayım',
    niye:
      'Geri sayım / "son şans" dili yasak. Bizde tek meşru rozet BEKLEYEN ÖDÜL rozetidir — ' +
      'kazanılmış bir hak, süreli bir baskı değil.',
  },
  {
    ne: 'Ödül olarak ELMAS (premium para) vermek',
    niye:
      'Hat KOZMETİK öder, para değil. Aksi hâlde koleksiyon bir gelir musluğuna döner ve ' +
      '"içerik kazanımla gelir" tersine çevrilir.',
  },
  {
    ne: 'Takas çadırı / Material Exchange dönüştürme rayı',
    niye: 'Ayrı hat, ayrı hasat. Bu hattın içine karıştırılırsa iki hattın da ölçüsü bozulur.',
  },
];
