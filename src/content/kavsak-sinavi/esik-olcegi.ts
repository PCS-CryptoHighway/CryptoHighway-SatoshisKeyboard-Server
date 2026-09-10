/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KAVŞAK SINAVI — EŞİK ÖLÇEĞİ · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok.
 *   Yalnız İÇERİK + KURAL bildirir; nöbeti
 *   `tests/icerik/kavsak-esik-olcegi-nobet.test.ts`.
 *
 * ═══ 🔴 NİYE AYRI BİR DOSYA — VE NİYE İKİZ DEĞİL ═══════════════════════════
 * Kavşak sisteminin KENDİSİ bu turda PARALEL BİR HAT tarafından üretildi ve
 * diskte duruyor:
 *     src/features/season/kavsak.katalog.ts   (9 kavşak · rota · sözleşme)
 *     tests/season/kavsak-haritasi.test.ts    (9 yasa)
 *     scripts/kavsak-esik-olcumu.ts           (p50/p75/p90 aleti)
 * O dosyalara DOKUNULMADI (çakışma kuralı). İkinci bir kavşak tablosu yazmak
 * bu deponun kendi hükmünü çiğnerdi: *"dört kopya kaçınılmaz olarak dört
 * farklı gerçeğe ayrışır"* (`season.config.ts`nin varoluş sebebi).
 *
 * Bu dosya o sistemin AÇIK BIRAKTIĞI YARIYI kapatır. Ölçüm:
 *   · Katalogdaki DOKUZ sınavın DOKUZUNDA da `esik: null` · `PARK-OLCUM`.
 *   · Kardeş nöbetin YASA-C4'ü, eşik NULL'ken çok şey sorar; eşik SAYI
 *     olduğunda yalnız iki şey sorar: `> 0` ve (yalnız APS ölçüsünde)
 *     `!== 140`. Yani bugün biri `esik: 4711` + `esikDurumu:'OLCULDU'`
 *     yazsa İKİ nöbet de YEŞİL kalır.
 *   · Eşiği ölçecek alet prod DB ister; prod DB bu oturumda YOK.
 *
 * ⇒ Eksik olan şey bir SAYI değil, sayının NEREDEN GELEBİLECEĞİDİR. Bu dosya
 *   bir eşik TABLOSU değil bir KÖKEN KAPISIDIR: hangi sütun ne ölçer, hangi
 *   merdiven canlıdır, hangi sayı yasadışıdır. Sayıların hiçbiri burada elle
 *   yazılmaz — hepsi CANLI kaynaktan okunur (`olcekleriCoz`).
 *
 * ═══ İLKE ═════════════════════════════════════════════════════════════════
 * "Hiçbir yerden gelen sayı hiçbir şeyi kanıtlamaz."
 * Bir sınav eşiği bir tercih değil bir ALINTIDIR: oyunun başka bir yerinde
 * ZATEN kalibre edilmiş, yazılı aritmetiği olan bir merdivenden alınır. Alıntı
 * gösterilemiyorsa eşik PARK EDİLİR — ve park, boş bir kutu değil YAZILI bir
 * cümledir.
 *
 * ═══ KANAL ════════════════════════════════════════════════════════════════
 * HIGHWAY_PASS (sezon kademe rayı) — CANLI: `src/app.ts` → `seasonRouter`,
 * kapı `season.service.ts` → `seasonEnabled` (`SEASON_ENABLED`, prod'da açık),
 * HXP'yi besleyen `tickSeasonXp` LFA soketinden çağrılıyor. Bu dosya o kanala
 * yeni bir uç EKLEMEZ; kanalın kademesine konacak SAYININ KÖKENİNİ bağlar.
 */

import { DAILY_CHALLENGE_MODIFIERS } from '../../features/daily-challenge/daily-challenge.config';

/* ═════════════════════════════════════════════════════════════════════════
 * 1. SÖZLÜK
 * ═════════════════════════════════════════════════════════════════════════ */

/** Sınavın okuyabileceği sütunlar. Kapalı liste. */
export type OlcuKodu =
  | 'dailyChainCount'
  | 'longestChainCount'
  | 'currentStreak'
  | 'bestPeakAps';

/** Sütunun sıfırlanma davranışı — ÖLÇÜLDÜ, tercih değil. */
export type Sifirlanma = 'GUNLUK' | 'GUN_ATLAYINCA' | 'ASLA';

/** Ölçeğin biçimi: ayrık merdiven · sürekli bant · henüz yok. */
export type OlcekTuru = 'MERDIVEN' | 'BANT' | 'PARK';

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan aynı dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/** Oyunun kazanım kanalları (kapalı liste; kanalsız içerik üretilmez). */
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

/**
 * KAZANIM tarafının tek aksan token'ı. `Color.swift` → `static let brandGold`.
 * SATIN_ALIM tarafı `tierPremium` (aynı dosya) — ikisi ASLA aynı rozette
 * buluşmaz. ⚠ Nöbet bu iki adın iOS'ta GERÇEKTEN TANIMLI olduğunu sınar:
 * var olmayan bir token yazmak, ayrımı yazıya döküp uygulamamaktır.
 */
export const KAZANIM_TOKENI = 'brandGold';
export const SATIN_ALIM_TOKENI = 'tierPremium';

/** Depo ayrımı — çapa hangi ağaçta aranacak. */
export type Depo = 'sunucu' | 'ios';

/** Canlı kaynak çapası. Satır DEĞİL sembol — satır kayar, sembol kalır. */
export interface Capa {
  depo: Depo;
  dosya: string;
  sembol: string;
  rol: 'tanim' | 'cagri';
}

/* ═════════════════════════════════════════════════════════════════════════
 * 2. YASAK ÖLÇÜLER — sınav SATIN ALINABİLİR bir sayıya sorulamaz
 *
 * "pay-to-win yapısal imkânsız" + "zorluk satılamaz": bir sınav, parayla
 * yükselen bir sütunu okuyorsa sınav DEĞİL bir vitrin olur.
 * ═════════════════════════════════════════════════════════════════════════ */

export interface YasakOlcu {
  sutun: string;
  sebep: string;
  capa: Capa;
}

export const YASAK_OLCULER: readonly YasakOlcu[] = [
  {
    sutun: 'signalLevel',
    sebep:
      'SATIN ALINABİLİR: computeLevel, paidTier === 4 ise currentStreak\'e ' +
      'HİÇ BAKMADAN 4 döner; paidTier 2/3 yalnız 14 günlük telafi ister. ' +
      'Yani bu sayı bir abonelikle yükselir — sınav eşiği olamaz.',
    capa: {
      depo: 'sunucu',
      dosya: 'src/features/mission/mission.progress.service.ts',
      sembol: 'computeLevel',
      rol: 'tanim',
    },
  },
  {
    sutun: 'paidTier',
    sebep:
      'DOĞRUDAN ÖDEME SÜTUNU: abonelik kademesini taşır. Sınavın ölçüsü ' +
      'olsaydı kavşağı para açardı.',
    capa: {
      depo: 'sunucu',
      dosya: 'prisma/schema.prisma',
      sembol: 'UserMissionProgress',
      rol: 'tanim',
    },
  },
] as const;

/* ═════════════════════════════════════════════════════════════════════════
 * 3. ÖLÇEK BİLDİRİMİ — dört sütun, dört hüküm
 *
 * ⚠ Buradaki hiçbir alan bir SAYI taşımaz. Sayılar `olcekleriCoz` ile CANLI
 *   kaynaktan okunur. Sebep: elle yazılan her sayı, kaynağı değiştiğinde
 *   sessizce bayatlar ve "ölçüldü" kılığında durur.
 * ═════════════════════════════════════════════════════════════════════════ */

export interface OlcuOlcegi {
  olcu: OlcuKodu;
  /** Oyuncuya görünen ad — EN kanonik. */
  adEN: string;
  adTR: string;
  /** Sütun ne ölçüyor — ÖLÇÜLDÜ, yorumdan değil koddan. */
  sifirlanma: Sifirlanma;
  olcekTuru: OlcekTuru;
  /**
   * Bugün SAYI kabul ediyor mu. `false` ⇒ yalnız `null` (park) yasaldır;
   * gerekçe `parkGerekcesi`nde.
   */
  sayiKabulEder: boolean;
  parkGerekcesi: string | null;
  /** Merdivenin/bandın canlı kaynağı. */
  kaynaklar: readonly Capa[];
  /** Ölçünün kendi cümlesi — oyuncu ne kanıtlıyor. */
  kanitEN: string;
  kanitTR: string;
}

/**
 * ÖLÇÜM — DÖRT SÜTUN, DÖRT AYRI GERÇEK (2026-09-10, bu oturumda okundu):
 *
 * (1) `dailyChainCount` — UTC gün değişince 1'e döner (`dailyChainDate` ile
 *     tazelik tutulur). CANLI KALİBRE MERDİVEN TAM OLARAK BURADA yaşıyor:
 *     `DAILY_CHALLENGE_MODIFIERS.targetScore` ve o merdivenin YAZILI
 *     aritmetiği var — tap → (≤1,9 sn) Ultimate → (≤4,0 sn) Omegatsu = 1
 *     chain; Omegatsu fazı 3,7 sn ⇒ 50 chain ≈ 3 dk, 100 chain ≈ 6 dk
 *     kesintisiz oyun. Servis eşiği `bugunkuZincir()` ile TAM BU SÜTUNA
 *     soruyor. ⇒ Merdiven bu sütunun MALIDIR.
 *
 * (2) `longestChainCount` — `Math.max(progress.longestChainCount, newChainCount)`.
 *     MONOTONİK: asla düşmez, sezonla sıfırlanmaz. İki sonucu var ve ikisi de
 *     yazılmalıdır:
 *       · Günlük merdiven buraya DEVREDİLEMEZ — 50 sayısı "3 dakikalık tek
 *         oturum" demek için kalibre edildi; birikimli bir sütunda aynı 50
 *         bambaşka bir zorluktur (aynı kusurun emsali şemada kayıtlı:
 *         Daily Challenge bir zamanlar `currentChainCount`u "bugün" sanıyordu).
 *       · Bu sütuna sorulan sınav "bugün yapabilir misin"i değil "hiç yaptın
 *         mı"yı sorar; eski oyuncunun kavşağı ilk gün açılır. Bu bir hile
 *         DEĞİLDİR (satın alınamaz) ama bir KIDEMDİR ve gizlenemez.
 *     ⇒ `sayiKabulEder: false` — dağılım ölçülene kadar yalnız PARK.
 *
 * (3) `currentStreak` — gün atlanınca kırılır. Oyunun KENDİ dönüş merdiveni
 *     canlı ve TEK kaynak: `StreakTier.milestones` (iOS). Sezon penceresi 30
 *     gün ⇒ bir sezon içinde ulaşılabilir basamaklar merdivenin ilk iki
 *     basamağıdır; gerisi sezondan uzundur ve vaat edilemez.
 *
 * (4) `bestPeakAps` — YALNIZ Omegatsu fazında güncelleniyor. Koddaki tek APS
 *     sayısı bir HİLE tavanıdır (tek parmağın biyolojik tavanı × desteklenen
 *     parmak). Başarı eşiği o tavandan KOPYALANAMAZ; üstelik [tavan, hile
 *     tavanı) aralığı, anti-hile kapısının etrafında oynamayı ÖDÜLLENDİRİR.
 *     ⇒ bant tek parmağın tavanının ALTINDA kalır; dağılım yokken PARK.
 */
export const OLCEKLER: readonly OlcuOlcegi[] = [
  {
    olcu: 'dailyChainCount',
    adEN: "TODAY'S CHAIN",
    adTR: 'BUGÜNÜN ZİNCİRİ',
    sifirlanma: 'GUNLUK',
    olcekTuru: 'MERDIVEN',
    sayiKabulEder: true,
    parkGerekcesi: null,
    kaynaklar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/daily-challenge/daily-challenge.config.ts',
        sembol: 'DAILY_CHALLENGE_MODIFIERS',
        rol: 'tanim',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/daily-challenge/daily-challenge.service.ts',
        sembol: 'bugunkuZincir',
        rol: 'tanim',
      },
    ],
    kanitEN: 'You did it today, in one sitting.',
    kanitTR: 'Bugün, tek oturuşta yaptın.',
  },
  {
    olcu: 'longestChainCount',
    adEN: 'THE LONGEST CHAIN',
    adTR: 'EN UZUN ZİNCİR',
    sifirlanma: 'ASLA',
    olcekTuru: 'PARK',
    sayiKabulEder: false,
    parkGerekcesi:
      'MONOTONİK SÜTUN + DEVREDİLEMEZ KALİBRASYON. Günlük merdiven (50…100) ' +
      'TEK GÜNLÜK bir sayaç için kalibre edildi (50 ≈ 3 dk kesintisiz oyun); ' +
      'bu sütun ise streak boyunca birikir ve asla düşmez. Aynı sayıyı buraya ' +
      'taşımak zorluğu SESSİZCE değiştirir. Ayrıca bu sütuna sorulan sınav ' +
      '"hiç yaptın mı" sorusudur: eski oyuncunun kavşağı ilk gün açılır ' +
      '(kıdem — hile değil, ama gizlenemez). Kendi dağılımı ölçülmeden sayı ' +
      'yazılmaz.',
    kaynaklar: [
      {
        depo: 'sunucu',
        dosya: 'prisma/schema.prisma',
        sembol: 'longestChainCount',
        rol: 'tanim',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/mission/mission.progress.service.ts',
        sembol: 'recordActivity',
        rol: 'tanim',
      },
    ],
    kanitEN: 'You have done it before, and it was never taken back.',
    kanitTR: 'Bunu daha önce yaptın ve senden geri alınmadı.',
  },
  {
    olcu: 'currentStreak',
    adEN: 'THE RETURN',
    adTR: 'GERİ DÖNÜŞ',
    sifirlanma: 'GUN_ATLAYINCA',
    olcekTuru: 'MERDIVEN',
    sayiKabulEder: true,
    parkGerekcesi: null,
    kaynaklar: [
      {
        depo: 'ios',
        dosya: 'CryptoHighway/NewComponents/Common/StreakBadge.swift',
        sembol: 'milestones',
        rol: 'tanim',
      },
      {
        depo: 'sunucu',
        dosya: 'prisma/schema.prisma',
        sembol: 'UserMissionProgress',
        rol: 'tanim',
      },
    ],
    kanitEN: 'You came back on a day you did not feel like coming back.',
    kanitTR: 'Dönmek istemediğin bir günde geri döndün.',
  },
  {
    olcu: 'bestPeakAps',
    adEN: 'THE PEAK HAND',
    adTR: 'ZİRVE EL',
    sifirlanma: 'ASLA',
    olcekTuru: 'BANT',
    sayiKabulEder: true,
    parkGerekcesi: null,
    kaynaklar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.redis.ts',
        sembol: 'BIYOLOJIK_TAVAN_TEK_PARMAK',
        rol: 'tanim',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.redis.ts',
        sembol: 'DESTEKLENEN_PARMAK',
        rol: 'tanim',
      },
    ],
    kanitEN: 'Your hand held a rate it does not hold by accident.',
    kanitTR: 'Elin, kazara tutmadığı bir hızı tuttu.',
  },
] as const;

/* ═════════════════════════════════════════════════════════════════════════
 * 4. CANLI OKUMA — sayı elle yazılmaz, kaynaktan çıkarılır
 * ═════════════════════════════════════════════════════════════════════════ */

/** Nöbet gerçek `fs`i, mutasyon fikstürü sahte metni verir. */
export type CanliOkuyucu = (depo: Depo, goreliYol: string) => string;

/**
 * Yorumları AYIKLA — blok + satır. Boşlukla değiştir ki jetonlar birleşmesin.
 * ⚠ Bu depoda yorumlar kusurun metnini ALINTILAR: `lfa.socket.ts` hâlâ
 * *"APS>35"* yazıyor, canlı kapı ise 35 × 4 = 140. Yorum ayıklanmadan yapılan
 * her sayı okuması bir YORUMU kanıt sanar.
 */
export function yorumsuz(kaynak: string): string {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

/** `const X = 35` / `let X: Int = 35` — TANIM rolüyle bir tamsayı sabiti. */
export function sayiSabitiOku(kaynak: string, sembol: string): number {
  const govde = yorumsuz(kaynak);
  const kalip = new RegExp(`\\b${sembol}\\b\\s*(?::[^=\\n]+)?=\\s*(-?\\d+)`);
  const es = kalip.exec(govde);
  if (!es) throw new Error(`SAYI SABİTİ BULUNAMADI: ${sembol}`);
  return Number(es[1]);
}

/** `milestones: [Int] = [7, 30, 90, …]` — TANIM rolüyle bir tamsayı dizisi. */
export function sayiDizisiOku(kaynak: string, sembol: string): number[] {
  const govde = yorumsuz(kaynak);
  const kalip = new RegExp(`\\b${sembol}\\b\\s*(?::[^=\\n]+)?=\\s*\\[([^\\]]*)\\]`);
  const es = kalip.exec(govde);
  if (!es) throw new Error(`SAYI DİZİSİ BULUNAMADI: ${sembol}`);
  const sayilar = (es[1].match(/-?\d+/g) ?? []).map(Number);
  if (sayilar.length === 0) throw new Error(`DİZİ BOŞ: ${sembol}`);
  return sayilar;
}

export interface CozulmusOlcek {
  /** Günlük zincir merdiveni — CANLI config'ten TÜRETİLİR, kopyalanmaz. */
  zincirMerdiveni: readonly number[];
  /** Dönüş merdiveni — iOS'un tek kaynağı. */
  streakMerdiveni: readonly number[];
  /** Sezon penceresi (gün) — seeder'ın canlı sabiti. */
  sezonGun: number;
  /** Merdivenin sezon içinde ULAŞILABİLİR basamakları. */
  streakSezonaSigan: readonly number[];
  /** Tek parmağın biyolojik tavanı — başarı bandının ÜST sınırı (dışlayan). */
  apsUst: number;
  /** Anti-hile tavanı (tek parmak × desteklenen parmak) — asla eşik olamaz. */
  apsHileTavani: number;
}

/**
 * Ölçekleri CANLI kaynaktan çöz. Hiçbir sayı bu fonksiyonda yazılı değildir.
 *
 * ⚠ `zincirMerdiveni` bir dosya okumasıyla değil DOĞRUDAN İMPORT'la gelir:
 * ikinci bir kaynak-parse'ı ikiz demektir ve ikiz bir gün ayrışır.
 */
export function olcekleriCoz(oku: CanliOkuyucu): CozulmusOlcek {
  const zincirMerdiveni = [
    ...new Set(DAILY_CHALLENGE_MODIFIERS.map((m) => m.targetScore)),
  ].sort((a, b) => a - b);

  const streakMerdiveni = sayiDizisiOku(
    oku('ios', 'CryptoHighway/NewComponents/Common/StreakBadge.swift'),
    'milestones',
  ).sort((a, b) => a - b);

  const sezonGun = sayiSabitiOku(oku('sunucu', 'scripts/seed-season-3.ts'), 'DURATION_DAYS');

  const lfaRedis = oku('sunucu', 'src/features/lfa/lfa.redis.ts');
  const apsUst = sayiSabitiOku(lfaRedis, 'BIYOLOJIK_TAVAN_TEK_PARMAK');
  const parmak = sayiSabitiOku(lfaRedis, 'DESTEKLENEN_PARMAK');

  return {
    zincirMerdiveni,
    streakMerdiveni,
    sezonGun,
    streakSezonaSigan: streakMerdiveni.filter((g) => g <= sezonGun),
    apsUst,
    apsHileTavani: apsUst * parmak,
  };
}

/* ═════════════════════════════════════════════════════════════════════════
 * 5. KAPI — bir eşik yasal mı
 * ═════════════════════════════════════════════════════════════════════════ */

export type HukumKodu =
  | 'PARK'
  | 'GECERLI'
  | 'OLCU_TANIMSIZ'
  | 'OLCU_YASAK'
  | 'SAYI_DEGIL'
  | 'MERDIVEN_DISI'
  | 'SEZONA_SIGMAZ'
  | 'SAYI_KABUL_ETMEZ'
  | 'BANT_DISI'
  | 'HILE_TAVANI';

export interface Hukum {
  gecerli: boolean;
  kod: HukumKodu;
  sebep: string;
}

const olcegiBul = (olcu: string): OlcuOlcegi | undefined =>
  OLCEKLER.find((o) => o.olcu === olcu);

/**
 * Tek kapı. `esik === null` PARK demektir ve YASALDIR — park bir kusur değil
 * bir dürüstlüktür. Sayı yazıldığı an KÖKEN sorulur.
 */
export function esikGecerliMi(olcu: string, esik: number | null, cozum: CozulmusOlcek): Hukum {
  const yasak = YASAK_OLCULER.find((y) => y.sutun === olcu);
  if (yasak) {
    return { gecerli: false, kod: 'OLCU_YASAK', sebep: yasak.sebep };
  }

  const olcek = olcegiBul(olcu);
  if (!olcek) {
    return {
      gecerli: false,
      kod: 'OLCU_TANIMSIZ',
      sebep: `Sözlükte olmayan ölçü: ${olcu}. Ölçü sözlüğü KAPALIDIR.`,
    };
  }

  if (esik === null) {
    return { gecerli: true, kod: 'PARK', sebep: 'Eşik park edildi — sayı yazılmadı.' };
  }

  if (!Number.isInteger(esik) || esik <= 0) {
    return {
      gecerli: false,
      kod: 'SAYI_DEGIL',
      sebep: `Eşik pozitif TAM SAYI olmalı; gelen: ${esik}.`,
    };
  }

  if (!olcek.sayiKabulEder) {
    return {
      gecerli: false,
      kod: 'SAYI_KABUL_ETMEZ',
      sebep: olcek.parkGerekcesi ?? `${olcu} bugün sayı kabul etmez.`,
    };
  }

  switch (olcek.olcu) {
    case 'dailyChainCount':
      return cozum.zincirMerdiveni.includes(esik)
        ? { gecerli: true, kod: 'GECERLI', sebep: 'Canlı günlük zincir merdiveninden alındı.' }
        : {
            gecerli: false,
            kod: 'MERDIVEN_DISI',
            sebep:
              `${esik} canlı merdivende YOK (${cozum.zincirMerdiveni.join(', ')}). ` +
              'Eşik uydurulmaz, kalibre merdivenden ALINTILANIR.',
          };

    case 'currentStreak':
      if (!cozum.streakMerdiveni.includes(esik)) {
        return {
          gecerli: false,
          kod: 'MERDIVEN_DISI',
          sebep:
            `${esik} dönüş merdiveninde YOK (${cozum.streakMerdiveni.join(', ')}). ` +
            'Oyunun kendi merdiveni dışında bir gün sayısı, oyuncunun hiçbir ' +
            'yerde görmediği bir hedeftir.',
        };
      }
      return cozum.streakSezonaSigan.includes(esik)
        ? { gecerli: true, kod: 'GECERLI', sebep: 'Merdivenden alındı ve sezon penceresine sığıyor.' }
        : {
            gecerli: false,
            kod: 'SEZONA_SIGMAZ',
            sebep:
              `${esik} gün, ${cozum.sezonGun} günlük sezondan UZUN. Sezon içinde ` +
              'ulaşılamayan bir eşik, gösterilen ama verilmeyen bir vaattir.',
          };

    case 'bestPeakAps':
      if (esik === cozum.apsHileTavani) {
        return {
          gecerli: false,
          kod: 'HILE_TAVANI',
          sebep:
            `${esik} bir HİLE tavanıdır (anti-cheat), bir başarı eşiği değil. ` +
            'Kopyalanamaz.',
        };
      }
      return esik < cozum.apsUst
        ? { gecerli: true, kod: 'GECERLI', sebep: 'Bant içinde: tek parmağın biyolojik tavanının altında.' }
        : {
            gecerli: false,
            kod: 'BANT_DISI',
            sebep:
              `${esik} ≥ ${cozum.apsUst} (tek parmağın biyolojik tavanı). Bu bant ` +
              'anti-hile kapısının etrafıdır; orada oynamayı ödüllendiren bir ' +
              'sınav, kapının kendisini hedef hâline getirir.',
          };

    default:
      return {
        gecerli: false,
        kod: 'OLCU_TANIMSIZ',
        sebep: `Kapısı yazılmamış ölçü: ${olcek.olcu}.`,
      };
  }
}

/** Katalogdan okunan tek sınav satırı (yalnız kapının ihtiyacı kadarı). */
export interface SinavSatiri {
  kod: string;
  olcu: string;
  esik: number | null;
}

/** Canlı katalogu ölçeğe karşı denetle. Dönen her satır bir İHLALDİR. */
export function kataloguDenetle(
  satirlar: readonly SinavSatiri[],
  cozum: CozulmusOlcek,
): string[] {
  const ihlaller: string[] = [];
  for (const s of satirlar) {
    const h = esikGecerliMi(s.olcu, s.esik, cozum);
    if (!h.gecerli) ihlaller.push(`${s.kod} · ${s.olcu} · ${s.esik} → ${h.kod}: ${h.sebep}`);
  }
  return ihlaller;
}

/* ═════════════════════════════════════════════════════════════════════════
 * 6. OYUNCU METİNLERİ — EN kanonik, TR paritesi
 * ═════════════════════════════════════════════════════════════════════════ */

export interface IcerikParcasi {
  kimlik: string;
  enMetin: string;
  /** `null` = bilerek çevrilmez (kazanılmış mantra, [K] istisnası). */
  trMetin: string | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
}

/**
 * ⚠ TON: zorluk bir bedel değil bir MÜLKİYET KANITIDIR. Sakinleştirme dili
 * ("merak etme", "acelesi yok", "kolay olacak") bu dosyada YASAKTIR ve nöbeti
 * vardır. Sahte aciliyet de öyle: geri sayım / "son şans" / "yalnız bugün".
 */
export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'olcek.mantra',
    enMetin: 'A NUMBER THAT CAME FROM NOWHERE PROVES NOTHING.',
    trMetin: null,
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: KAZANIM_TOKENI,
  },
  {
    kimlik: 'olcek.baslik',
    enMetin: 'THE MEASURE',
    trMetin: 'ÖLÇÜ',
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: KAZANIM_TOKENI,
  },
  {
    kimlik: 'olcek.aciklama',
    enMetin:
      'Every trial reads one column the game already keeps. The column is named ' +
      'here, and so is where its number comes from.',
    trMetin:
      'Her sınav, oyunun zaten tuttuğu tek bir sütunu okur. Sütun burada ' +
      'adlandırılır — sayısının nereden geldiği de.',
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: KAZANIM_TOKENI,
  },
  {
    kimlik: 'olcek.park.bos',
    enMetin: 'THE MEASURE IS NAMED. THE NUMBER IS NOT SET YET.',
    trMetin: 'ÖLÇÜ ADLANDIRILDI. SAYI HENÜZ KONMADI.',
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: KAZANIM_TOKENI,
  },
  {
    kimlik: 'olcek.park.sebep',
    enMetin: 'No player has run this column long enough to read it. Until then it stays blank.',
    trMetin: 'Bu sütunu okuyacak kadar uzun oynanmış bir kayıt yok. O güne kadar boş kalır.',
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: KAZANIM_TOKENI,
  },
  {
    kimlik: 'olcek.kidem',
    enMetin: 'ONE OF THESE ASKS WHAT YOU HAVE EVER DONE. IT OPENS ON YOUR FIRST DAY BACK.',
    trMetin: 'BUNLARDAN BİRİ NE YAPTIĞINI SORAR. DÖNDÜĞÜN İLK GÜN AÇILIR.',
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: KAZANIM_TOKENI,
  },
  {
    kimlik: 'olcek.premium.ayrim',
    enMetin: 'The premium lane pays more. It does not lower a measure, and it never buys a fork.',
    trMetin: 'Premium şerit daha çok öder. Bir ölçüyü düşürmez ve bir çatalı asla satın almaz.',
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'SATIN_ALIM',
    token: SATIN_ALIM_TOKENI,
  },
] as const;

/** Yasak sözlükler — nöbet oyuncu metinlerini bunlara karşı tarar. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'hurry', 'acele', 'expires', 'süre doluyor',
  'countdown', 'geri sayım', 'only today', 'yalnız bugün', 'limited time',
] as const;

export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'do not worry', 'merak etme', 'no pressure', 'baskı yok',
  'take it easy', 'acelesi yok', 'relax', 'rahat ol', 'it will be easy',
  'kolay olacak',
] as const;

export function tumOyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const o of OLCEKLER) {
    cikti.push(o.adEN, o.adTR, o.kanitEN, o.kanitTR);
  }
  return cikti;
}

/* ═════════════════════════════════════════════════════════════════════════
 * 7. HAREKET — YENİ MALİYET SINIFI EKLENMEZ
 *
 * (a) KARE BÜTÇESİ: ÖLÇÜLMEDİ ⇒ bir ms UYDURULMAZ (`kareButcesiMs: null`).
 *     Bu bildirimin ekrana getirdiği TEK değişiklik bir METİN takasıdır:
 *     `{esik}` yer tutucusu bir sayıyla değişir. Yeni görünüm · yeni çizim
 *     katmanı · blur/shadow/Canvas · layout geçersizleştirmesi YOK ⇒ sınıf
 *     TEXT_ONLY. Kardeş katalogun PROPERTY_ONLY sınıfının bir alt kümesidir;
 *     yeni bir maliyet SINIFI doğmaz.
 * (b) REDUCE MOTION: sayının belirişi YOL ALMAZ (opaklık/renk) ⇒
 *     `RDLMotion.honest(RDLMotion.state, travel: false)`. Kapalıyken sayı
 *     ANINDA ve TAM görünür — boşluk değil, dürüst hâl. HIG ayrımı budur.
 * (c) YAŞAM DÖNGÜSÜ: `repeatForever` YOK ⇒ durdurulacak döngü de yok;
 *     `onDisappear` gerekmez ve YAZILMAZ (olmayan döngüyü durdurma taklidi
 *     de bir yalandır).
 * (d) Doğrudan `withAnimation(.easeInOut(duration:…))` YASAK — Reduce Motion
 *     kapısını atlar; bu depoda o kaçağın 8 örneği bulundu.
 * ⚠ KUTLAMA EKLENMEZ: eşik çözülmesi bir kazanım ANI değildir, bir ekran
 *   dürüstlüğüdür. Kutlama tetikleri bu turda başka bir hattın elinde.
 * ═════════════════════════════════════════════════════════════════════════ */

export const ESIK_HAREKETI = {
  /** Sayının yer tutucunun yerine geçmesi. */
  tokenAdi: 'RDLMotion.state',
  /** Yol alan hareket YOK ⇒ honest(travel:false). */
  reduceMotionYolu: 'RDLMotion.honest(RDLMotion.state, travel: false)',
  reduceMotionHali:
    'Sayı animasyonsuz, ANINDA ve TAM görünür. Yer tutucu boş bırakılmaz; ' +
    'park hâlinde park cümlesi okunur.',
  maliyetSinifi: 'TEXT_ONLY' as const,
  animasyonluOzellikler: ['opacity'] as const,
  yeniKatman: 0,
  repeatForever: false,
  onDisappearGerekir: false,
  kareButcesiMs: null as number | null,
  kareButcesiGerekce:
    'ÖLÇÜLMEDİ: bu oturumda cihaz üzerinde kare ölçümü yapılmadı. Yayına giren ' +
    'değişiklik TEXT_ONLY sınıfındadır (var olan bir etiketin metni değişir; ' +
    'yeni görünüm/katman/layout yok), yani yeni bir maliyet SINIFI eklemez — ' +
    'ama bir ms de yazılmaz. Sayı gerekiyorsa iOS perf aletiyle ölçülür.',
  yasakCagri: 'withAnimation(.easeInOut(duration:',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * 8. UX — nereye düşer, kaç dokunuş, boş durum
 * ═════════════════════════════════════════════════════════════════════════ */

export const ESIK_UX = {
  /** Ana yüzey: kavşak sınav kartının ŞART satırı. */
  yuzey: 'HighwayPassView → kavşak sınav kartı → şart satırı',
  /** İkinci yüzey: LFA ekranındaki sınav kartının aynı satırı. */
  ikinciYuzey: 'LFAGame → sınav kartı (aynı cümle, aynı ölçü adı)',
  /** Oyuncu kaç dokunuşta görür — kart zaten ekranda; sayı satırın İÇİNDE. */
  dokunusSayisi: 0,
  /** Ölçünün adı bir DÜĞMEDİR (ne ölçtüğünü açan sayfa). */
  dokunmatikHedefPt: 44,
  voiceOverRolu: 'DÜĞME',
  voiceOverEN: 'Measure: {olcuAdi}. Requirement: {sart}. Opens the explanation.',
  voiceOverTR: 'Ölçü: {olcuAdi}. Şart: {sart}. Açıklamayı açar.',
  /** Eşik parkken kart ne der — boşluk DEĞİL, cümle. */
  bosDurumKimligi: 'olcek.park.bos',
  bosDurumSebepKimligi: 'olcek.park.sebep',
  /** Kazanım tarafı altın, satın alınan NÖTR — aynı rozette buluşmazlar. */
  kazanimTokeni: KAZANIM_TOKENI,
  satinAlimTokeni: SATIN_ALIM_TOKENI,
  /** Sahte aciliyet YOK: sayaç/geri sayım/"son şans" bu yüzeye girmez. */
  geriSayim: false,
  /** Eşiğe YAKLAŞMA bildirimi YOK — "3 gün kaldı" merdiveni şantaja çevirir. */
  yaklasmaBildirimi: false,
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * 9. KOPYALANMAYANLAR — referansın IP'si ASLA alınmaz
 * ═════════════════════════════════════════════════════════════════════════ */

export const KOPYALANMAYAN: Record<string, string> = {
  kademeyiParayaAcma:
    'Referansta kademe rayının kendisi satılıyor ("Packs Purchased 1→5"): ' +
    'ücretsiz oyuncu o rayda ilerleyemez, yalnız görür. ALINMADI — bizde ' +
    'kavşağı para açmaz, ölçü satılmaz, deneme hakkı satılmaz.',
  esikleriGizleme:
    'Referans, bölüm kademesini gem karşılığı açarken şartı da bulanıklaştırır. ' +
    'ALINMADI — ölçünün ADI ve KÖKENİ ekranda yazılıdır; gizlenen zorluk ' +
    'zorluk değil tuzaktır.',
  ozelAdVeIkonografi:
    'Referansın etkinlik/afiş özel adları, karakter ve şehir adları, ikonografisi ' +
    'ALINMADI. Alınan şey yalnız MEKANİZMA: "ilerleme ritmi + ölçülen tek kanıt".',
  sahteKitlik:
    'Referansın geri sayımlı "son şans" perdesi ALINMADI — kıtlık ancak ' +
    'kurallar şeffafsa statüdür.',
};
