/**
 * KÜNYE KATALOĞU — İÇERİĞİN TEK KAYNAĞI
 * ═══════════════════════════════════════════════════════════════════════════
 * Burada üç kayıt durur ve üçü de KOD'a çapalıdır:
 *   ① DAL KAYDI     — hangi item'ın etkisini HANGİ dosyadaki HANGİ sembol
 *                     işliyor + o dalın bu seviyede OKUDUĞU sayı.
 *   ② KANAL KAYDI   — eşyanın oyuncuya gelebileceği yollar (kanalsız içerik
 *                     üretilmez).
 *   ③ DİL           — EN kanonik + TR paritesi. Şablon; cümle ELLE yazılmaz,
 *                     sayı dal okumasından gelir.
 *
 * ═══ DİL SINIFI ═══════════════════════════════════════════════════════════
 * · `KUNYE_MANTRA` ve blok başlıkları: **[K] — çevrilmez.** Emsal
 *   `RelicLore.swift:57-84` ve `MantraVault.swift:42-48` — ustanın sesi tek
 *   dilde konuşur, ve bu satırlar bir şey ANLATMAZ, İMZALAR.
 * · Blok cümleleri: **[Ç] — çevrilir.** Bunlar oyuncuya bir şey ANLATIYOR
 *   (F3.1 yasası: anlatan her kelime oyuncunun dilinde). EN kanonik, TR
 *   paritesi aynı satırda durur ki ayrışamasın.
 *
 * ═══ TON — TME ════════════════════════════════════════════════════════════
 * Zorluk bir bedel değil bir MÜLKİYET KANITIDIR. "Sakinleştirme" dili YASAK:
 * hiçbir cümle "merak etme", "kolayca", "hemen" demez. Sahte aciliyet de
 * yasak: geri sayım yok, "son şans" yok, "sadece bugün" yok.
 *
 * ═══ KOPYALANMAYACAKLAR (referanstan ALMADIKLARIMIZ) ══════════════════════
 * ① Stat enflasyonu ALINMADI (ref. HP 346199 · ATK 33223 · güç 6183K). Bizim
 *    sayımız motorun okuduğu sayıdır; büyük görünsün diye ölçek şişirilmez.
 * ② Künyeye "satın al" kapısı KONMADI (ref. paket künyeleri). Künye bir
 *    vitrin değil bir SİCİLDİR: sahip olunanı okur, yeni hak üretmez.
 * ③ "Öncesi/sonrası" tablosu Reforge bedel ekranına TAŞINMADI — o yüzey
 *    başka bir hattın elinde (çakışma listesi). Bu dosya yalnız envanter
 *    künyesini kapsar.
 * ④ Kilitli satırın şartı "şansla açılır" diye YAZILMADI: her şart
 *    deterministiktir ve oynanarak karşılanır (garanti yolu sayıyla basılır).
 * ⑤ Özel isim/ikonografi/hamle adı ALINMADI. Dilimiz kendi evrenimizin:
 *    odak · sabır · zincir · eşik · döngünün ortası.
 */

import type { SessizlikSebebi } from './kunye.types';

// ═══════════════════════════════════════════════════════════════════════════
// [K] MANTRA + BAŞLIKLAR — çevrilmez
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Künyenin tepesindeki tek satır. Referansın "bu eşya efsanevidir" diline
 * karşı bu deponun cevabı: bir satırın arkasında koşan bir dal yoksa o satır
 * yazılmaz.
 */
export const KUNYE_MANTRA = 'No line here is a promise. Every line is a branch that runs.';

export const BLOK_BASLIKLARI = {
  blok1: 'WHAT IT DOES',
  blok2: 'THE RUNG',
  blok3: 'WORTH',
} as const;

/**
 * ZERO LAW kelimesi — künyede sayaç kımıldamadığında RAKAM değil KELİME.
 * Sözlük iOS'ta `ZeroLaw.notYet`; burada aynı kelime, ikinci bir sözlük
 * yazılmadı (kural iki yerde durursa mutasyon yeşil kalır).
 */
export const ZERO_LAW_NOT_YET = 'NOT YET';

// ═══════════════════════════════════════════════════════════════════════════
// ① DAL KAYDI — cümlenin arkasındaki İŞLEYEN kod
// ═══════════════════════════════════════════════════════════════════════════

export interface DalKaydi {
  /**
   * Motorun KENDİ alan adı (`cpsMasterLimit` gibi). Künye BUNU rapor eder.
   *
   * 🔴 VİTRİN ADI İLE AYNI DEĞİL ve bunu nöbet İLK KOŞUDA yakaladı
   * (2026-09-10): `ITEM_BLUEPRINTS` anahtarı ile motorun alan adı ÜÇ kalemde
   * ayrışıyor — `apsBonus`↔`cpsMasterLimit` · `omegatsuMultiplier`↔
   * `mugetsuMultiplier` · `refineCap`↔`refineFireRequired`. Aynı büyüklük iki
   * ad taşıyor; künye İKİSİNİ de tutar ki karşılaştırma YAPILABİLSİN. Tek ad
   * tutulsaydı "vitrin ile motor aynı sayıyı mı söylüyor" sorusu
   * SORULAMAZDI.
   */
  statAnahtari: string;
  /** `ITEM_BLUEPRINTS.baseStats` anahtarı — vitrinin bastığı ad. */
  blueprintAnahtari: string;
  /** Kanıt dosyası (repo köküne göre). */
  dosya: string;
  /** Kanıt sembolü — nöbet bu sembolü o dosyada ARAR. Satır numarası ÇÜRÜR. */
  sembol: string;
  /**
   * Motorun bu seviyede OKUDUĞU sayı. Blueprint'in bastığı sayı DEĞİL.
   * Her satır kaynaktaki ifadenin AYNADIR ve nöbet ikisini karşılaştırır.
   */
  oku: (level: number) => number;
  /** Bu seviyede motor bir DEĞİŞİKLİK üretiyor mu (yoksa UYUYAN). */
  etkiliMi: (level: number) => boolean;
  /** [Ç] EN kanonik şablon. `{n}` dal okumasıyla dolar. */
  sablonEN: string;
  /** [Ç] TR paritesi — aynı satırda durur ki ayrışamasın. */
  sablonTR: string;
  /** [Ç] UYUYAN hâlin cümlesi: ne yapmadığı DÜRÜSTÇE yazılır. */
  uyuyanEN: string;
  uyuyanTR: string;
}

/**
 * SEKİZİ VE YALNIZ SEKİZİ. `ITEM_BLUEPRINTS` 8 anahtar taşır ve bu kayıt
 * onunla BİREBİR olmak zorundadır — nöbet iki listeyi karşılaştırır. Yeni
 * blueprint eklenip buraya dal yazılmazsa künye o eşya için stat cümlesi
 * BASAMAZ ve nöbet bunu bir KARAR olarak görünür kılar.
 */
export const DAL_KAYDI: Record<string, DalKaydi> = {
  /**
   * `applyItemEffect`: `effects.comboDamageBonus += stats.comboDamageBonus`
   * ve tüketim `appliedCombo += effects.comboDamageBonus`.
   * `calculateItemStats` base 0 · scaling 1/1 ⇒ değer = level.
   */
  ATACK_MASTER: {
    statAnahtari: 'comboDamageBonus',
    blueprintAnahtari: 'comboDamageBonus',
    dosya: 'src/features/lfa/lfa.service.ts',
    sembol: 'comboDamageBonus',
    oku: level => level,
    etkiliMi: level => level > 0,
    sablonEN: 'Every strike carries +{n} combo.',
    sablonTR: 'Her vuruş +{n} kombo taşır.',
    uyuyanEN: 'At this rung it adds nothing to a strike. The next rung does.',
    uyuyanTR: 'Bu basamakta vuruşa hiçbir şey eklemiyor. Sonraki basamak ekliyor.',
  },

  /**
   * `effects.cpsMasterLimit = Math.max(effects.cpsMasterLimit, level)` ve tüketim
   * `appliedCombo += appliedCombo × min(APS, cpsMasterLimit)` (APS = son 1 sn'deki
   * eylem sayısı). Yani bir ÇARPAN: her APS vuruşun kombosuna +%100 ekler, tavan =
   * seviye. Cümle bu çarpanı söyler (onay 35 §D-3; nöbet `kunye-fire-yigini-310` A1
   * yüzdeyi koddaki katsayıdan okur).
   */
  APS_MASTER: {
    statAnahtari: 'cpsMasterLimit',
    blueprintAnahtari: 'apsBonus',
    dosya: 'src/features/lfa/lfa.service.ts',
    sembol: 'cpsMasterLimit',
    oku: level => level,
    etkiliMi: level => level > 0,
    sablonEN: "Each APS adds +100% to a strike's combo, ceiling {n} APS.",
    sablonTR: 'Her APS vuruşun kombosuna +%100 ekler — tavan {n} APS.',
    uyuyanEN: 'Its ceiling is closed at this rung. Speed earns nothing extra yet.',
    uyuyanTR: 'Tavanı bu basamakta kapalı. Hız henüz fazladan bir şey kazandırmıyor.',
  },

  /**
   * Motor `Math.max(1, level)` okur (lfa.redis.ts `omegatsuItemMulBN`). Künye
   * MOTORU basar. Blok 313'e kadar blueprint base 1.0 taşıyıp **level + 1**
   * gösteriyordu (AYRIK); artık taban 0 + `minStats` 1 ⇒ gösterim = motor.
   */
  OMEGATSU_MASTER: {
    statAnahtari: 'mugetsuMultiplier',
    blueprintAnahtari: 'omegatsuMultiplier',
    dosya: 'src/features/lfa/lfa.redis.ts',
    sembol: 'omegatsuItemMulBN',
    oku: level => Math.max(1, level),
    etkiliMi: level => level > 1,
    sablonEN: 'Inside Omegatsu the chain multiplies {n}x.',
    sablonTR: 'Omegatsu içinde zincir {n}x katlanır.',
    uyuyanEN: 'Inside Omegatsu it multiplies 1x — the chain is unchanged at this rung.',
    uyuyanTR: 'Omegatsu içinde 1x katlar — bu basamakta zincir değişmiyor.',
  },

  /**
   * `fireStackLimit = Math.max(effects.fireStackLimit, level)` ve tüketim
   * `while (fireApsAccumulator >= 10 && fireStacks < fireStackLimit)`.
   * ⇒ level 0'da döngü HİÇ dönmez: 0. gün hediyesi UYUYANDIR.
   * Söz: EN "fire stack(s)" · TR «fire yığını» (DERSLER KARAR 107 — ekranda görünen söz).
   */
  FIRE_MASTER: {
    statAnahtari: 'fireStackLimit',
    blueprintAnahtari: 'fireStackLimit',
    dosya: 'src/features/lfa/lfa.redis.ts',
    sembol: 'fireStackLimit',
    oku: level => level,
    etkiliMi: level => level > 0,
    sablonEN: 'Holds up to {n} fire stacks. Ten APS feeds one.',
    sablonTR: 'En çok {n} fire yığını taşır. On APS bir fire yığını besler.',
    uyuyanEN: 'It holds no fire stack at this rung — the fire is lit one rung up.',
    uyuyanTR: 'Bu basamakta fire yığını tutmuyor — ateş bir basamak yukarıda yanıyor.',
  },

  /** `const phaseBaseMul = 10n + BigInt(Math.max(0, phaseMultiplierBonus))`. */
  PRISM_REFRACTOR: {
    statAnahtari: 'phaseMultiplierBonus',
    blueprintAnahtari: 'phaseMultiplierBonus',
    dosya: 'src/features/lfa/lfa.redis.ts',
    sembol: 'phaseBaseMul',
    oku: level => 10 + level,
    etkiliMi: level => level > 0,
    sablonEN: 'Omegatsu phase base rises from 10x to {n}x.',
    sablonTR: "Omegatsu faz tabanı 10x'ten {n}x'e çıkar.",
    uyuyanEN: 'Phase base stays at 10x here. Every rung adds exactly one.',
    uyuyanTR: 'Faz tabanı burada 10x kalıyor. Her basamak tam olarak bir ekliyor.',
  },

  /**
   * KARAR 66 (2026-10-07): `effects.goldBonusPercent += stats.usdMultiplier`
   * ve ödeme — sanal $ HAM (`earnedAmount = hamOdul`), üstüne
   * `hamOdul.mul(goldBonusPercent).div(100).floor()` GOLD, aynı transaction.
   * ⚖ YÜZDE okunur, düz çarpan değil (Reader kararı 2026-08-22; gerekçe
   * `lfa.service.ts` içinde tam yazılı, VETO hakkı saklı). Kod adı
   * `usdMultiplier` KALIR; oyuncuya giden cümle Gold der.
   * Formül: 20 + min(l,10)×5 + max(0,l−10) ⇒ level 0'da bile %20 CANLI.
   */
  ULTIMATE_MASTER: {
    statAnahtari: 'usdMultiplier',
    blueprintAnahtari: 'usdMultiplier',
    dosya: 'src/features/lfa/lfa.service.ts',
    sembol: 'goldBonusPercent',
    oku: level => 20 + Math.min(level, 10) * 5 + Math.max(0, level - 10),
    etkiliMi: () => true,
    // KARAR 68: günlük tavan 1.000 Gold (`lfa.service.ts ULTIMATE_GOLD_GUNLUK_TAVAN`);
    // sayı metinde yazılıdır, nöbet sabitle karşılaştırır.
    sablonEN: 'Ultimate pays +{n}% Gold on top of your Virtual $ · up to 1,000 Gold a day.',
    sablonTR: "Ultimate, Sanal $'ının üstüne +%{n} Gold öder · günde en çok 1.000 Gold.",
    uyuyanEN: '',
    uyuyanTR: '',
  },

  /**
   * `resolveKeyboardMultiplier`: `leverage = Math.min(level, 11010) + 1`.
   * Level 0 = ×1 ve bu CANLI bir değerdir — klavye takılı değilse uç
   * 403 `KEYBOARD_REQUIRED` döner, yani ×1 bile bir kapıdır.
   */
  KEYBOARD: {
    statAnahtari: 'leverageMultiplier',
    blueprintAnahtari: 'leverageMultiplier',
    dosya: 'src/features/leverage/deployment/deployment.service.ts',
    sembol: 'resolveKeyboardMultiplier',
    oku: level => Math.min(level, 11010) + 1,
    etkiliMi: () => true,
    sablonEN: 'Opens positions at {n}x. Without it, no position opens at all.',
    sablonTR: 'Pozisyonları {n}x ile açar. O olmadan hiçbir pozisyon açılmaz.',
    uyuyanEN: '',
    uyuyanTR: '',
  },

  /**
   * `refinement.service.ts`: hedefin MEVCUT seviyesi kadar Reforge Fire
   * ister (`effectiveRefineMasterLevel < currentLevel` → 400
   * `REFINE_MASTER_INSUFFICIENT`). Kendi kendini dövmesi bu kapıdan MUAF.
   */
  REFINE_MASTER: {
    // Motorun bu büyüklüğe verdiği ad `effectiveRefineMasterLevel`; vitrinin
    // adı `refineCap`. Aynı sayı, iki ad — künye ikisini de tutar.
    statAnahtari: 'effectiveRefineMasterLevel',
    blueprintAnahtari: 'refineCap',
    dosya: 'src/features/refinement/refinement.service.ts',
    sembol: 'REFINE_MASTER_INSUFFICIENT',
    oku: level => level,
    etkiliMi: level => level > 0,
    sablonEN: 'Reforges anything standing at +{n} or below. It is exempt from its own gate.',
    sablonTR: '+{n} ve altındaki her parçayı reforge edebilir. Kendi kapısından muaftır.',
    uyuyanEN: 'It reforges only what stands at +0 — and itself, which is exempt.',
    uyuyanTR: "Yalnız +0'da duranı reforge eder — bir de kendini, o kapıdan muaf.",
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// ① SESSİZLİK — dalı olmayanın DÜRÜST hâli
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Sessizlik bir boşluk DEĞİL, bir cevaptır. İki sebep, iki ayrı cümle:
 * biri kimlik parçası (kozmetik olduğu ZATEN ilan edilmiş —
 * `IdentitySet.kozmetikParcaMi` + `merchant.buy.cosmeticOnly`), öteki
 * deponun kendi deyimiyle *"non-master, non-function equipment"*
 * (tier-grant.config.ts).
 *
 * ⚠ HİÇBİRİ ÖZÜR DİLEMEZ. "Şimdilik", "yakında", "henüz" gibi zımni vaat
 *   taşıyan kelime YOK — `SideMenuView`in kendi dersi: *"'SOON' zımni
 *   vaatti"*. Vaat edilmeyen şey künyede vaat gibi durmaz.
 */
export const SESSIZLIK_DILI: Record<SessizlikSebebi, { EN: string; TR: string }> = {
  KOZMETIK_SET: {
    EN: 'Identity, not power. It changes what the board sees, never what you hit for.',
    TR: 'Güç değil kimlik. Tablonun gördüğünü değiştirir, vurduğun sayıyı asla.',
  },
  ISLEVSIZ_DONANIM: {
    EN: 'No working stat stands behind this one. Metal and history — nothing is hidden.',
    TR: 'Bunun arkasında işleyen bir stat yok. Demir ve tarih — gizlenen bir şey yok.',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// ② MERDİVEN DİLİ
// ═══════════════════════════════════════════════════════════════════════════

export const MERDIVEN_DILI = {
  /** Merdivene girmeyen eşya. `buildPreview` 400 `NOT_REFINEABLE` döner. */
  disaridaEN: 'This one does not climb. The mark it fell with is the mark it keeps.',
  disaridaTR: 'Bu parça tırmanmaz. Düştüğü damgayla kalır.',
  /** Kilitli satır SİLİNMEZ — şartıyla durur. */
  sartEN: 'Next rung {tier} +{lvl} · {dolar} + {gold} GOLD · Reforge Fire +{fire} or higher',
  sartTR: 'Sonraki basamak {tier} +{lvl} · {dolar} + {gold} GOLD · Reforge Fire +{fire} ve üzeri',
  /** Deterministik yol — "şansla açılır" ASLA yazılmaz. */
  garantiEN: 'Guaranteed path: an equal-rung sacrifice + {boost} Boost Scroll → 100%.',
  garantiTR: 'Garantili yol: aynı basamakta bir feda + {boost} Boost Scroll → %100.',
  garantiYokEN: 'No 100% path exists at this rung with the legal maximum.',
  garantiYokTR: 'Yasal azamiyle bu basamakta %100 yolu yok.',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// ③ DEĞER DİLİ
// ═══════════════════════════════════════════════════════════════════════════

export const DEGER_DILI = {
  kurbanVarEN: 'A second copy is not clutter. It is the next rung of this same relic.',
  kurbanVarTR: 'İkinci kopya fazlalık değildir. Aynı parçanın bir sonraki basamağıdır.',
  kurbanYokEN: 'A second copy stacks. It feeds no rung, because this one has no ladder.',
  kurbanYokTR: 'İkinci kopya istiflenir. Hiçbir basamağı beslemez, çünkü bunun merdiveni yok.',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// ② KANAL KAYDI — kanalsız içerik ÜRETİLMEZ
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaydi {
  /** Künyede basılan ad. [Ç] */
  adEN: string;
  adTR: string;
  /** Kanıt: canlı kodda bu kanalı koşturan dosya + sembol. */
  dosya: string;
  sembol: string;
  /** Kazanım mı, satın alma mı. Rozet kararı BUNA bakmaz — `acquisition`a bakar. */
  kazanimMi: boolean;
  /** RNG var mı — varsa oranı SAYIYLA basılır, "şanslıysan" diye YAZILMAZ. */
  garantiliMi: boolean;
}

export const KANAL_KAYDI = {
  SIRALAMA_DILIMI: {
    adEN: 'Leaderboard slice',
    adTR: 'Liderlik tablosu dilimi',
    dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
    sembol: 'startLFALeaderboardRewardWorker',
    kazanimMi: true,
    garantiliMi: true,
  },
  LFA_DROP: {
    adEN: 'LFA drop',
    adTR: 'LFA düşüşü',
    dosya: 'src/features/lfa/lfa.drop.ts',
    sembol: 'resolveTieredDrop',
    kazanimMi: true,
    garantiliMi: false,
  },
  LFA_BASIC_DROP: {
    adEN: 'LFA basic drop',
    adTR: 'LFA temel düşüşü',
    dosya: 'src/features/lfa/lfa.drop.ts',
    sembol: 'resolveBasicDrop',
    kazanimMi: true,
    garantiliMi: false,
  },
  ERKEN_KULLANICI: {
    adEN: 'First 10,000',
    adTR: 'İlk 10.000',
    dosya: 'src/features/reward/early-user-reward.service.ts',
    sembol: 'EARLY_USER_REWARD_ITEMS',
    kazanimMi: true,
    garantiliMi: true,
  },
} as const satisfies Record<string, KanalKaydi>;

export type KanalKodu = keyof typeof KANAL_KAYDI;

/**
 * 0. GÜN KAPISI — `EARLY_USER_REWARD_ITEMS`in AYNASI, ikinci bir liste değil:
 * nöbet bu üçlüyü kaynak dosyadan okuyup karşılaştırır. Ayrışırsa kırılır.
 * ⚠ MİSAFİR İSTİSNASI ÖLÇÜLDÜ: `if (!user?.email) return` ⇒ misafir hesap bu
 *   kanalı HİÇ görmez; künyesi 0. günde boştur ve boş hâl kanal söyleyen
 *   silüete düşer (`LockedRelicTile` grameri), beyaz ekrana değil.
 */
export const ERKEN_KULLANICI_KODLARI = ['FIRE_MASTER', 'KEYBOARD', 'REFINE_MASTER'] as const;

/**
 * `BASIC_CONSUMABLE_CODES`in aynası. 🔴 Bu liste CANLI KODDA İKİ YERDE
 * yazılı (`lfa.drop.ts:18` ve `lfa-leaderboard-reward.worker.ts:38`) ve
 * ikisi de `const`, `export` DEĞİL — yani üçüncü bir kopya yazmaktan başka
 * yol yok. Nöbet bu yüzden ÜÇÜNÜ birden karşılaştırır: iki canlı kopya
 * ayrışırsa drop havuzu ile ödül havuzu sessizce farklılaşır (bir eşya
 * düşüşte tüketilir, ödülde kalıcı sayılır) ve kimse fark etmez.
 */
export const TEMEL_TUKETILIR_KODLAR = [
  'GOLD',
  'REFINEMENT_BOOST_SCROLL',
  'REFINEMENT_COPY_SCROLL',
] as const;
