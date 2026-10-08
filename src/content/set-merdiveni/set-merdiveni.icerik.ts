/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SET MERDİVENİ — "WHAT OPENS" · İÇERİK BİLDİRİMİ (21.6 · 2026-09-11 · 3. tur)
 * (iç ad: set-merdiveni · tür: item-ailesi · kanal: RANK_SLICE)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yok · socket yok · iOS
 *   dosyasına dokunulmadı. Yalnız İÇERİK + KURAL + ÖLÇÜM bildirir ve
 *   `tests/icerik/set-merdiveni-nobet.test.ts` tarafından okunur. Buradaki
 *   sayılar TASARLANMADI, ÖLÇÜLDÜ; her biri sembolle çapalı
 *   ([[feedback_satir_referansi_curur]]: satır kayar, sembol kalır).
 *
 * ═══ İLKE ═════════════════════════════════════════════════════════════════
 * Set tamamlama bir ANAHTAR değil bir MERDİVENDİR. Koleksiyonun her kademesi
 * kendi kilidini açar ve bir sonraki kilit ŞARTIYLA BİRLİKTE görünür durur.
 * Tek bir 5/5 ödülü ilk dört parçayı anlamsız kılar; üç basamak (2/5 · 3/5 ·
 * 5/5) o görünmez emeği odaya çevirir. Merdiven yalnız GÖRÜNÜRLÜK ve
 * KUŞANILABİLİRLİK açar — güç açmaz, açamaz.
 *
 * ═══ 🔴 BU TUR NİYE VAR — SEVK EDİLEN İÇERİK BUGÜN YALAN SÖYLÜYOR ══════════
 * iOS'ta canlı olan üç şey ÖLÜ bir kanala bağlı:
 *   · `IdentityLadderRail.swift` başlığı: "TEK kazanım kanalı LFA düşüşüdür"
 *   · `identity.ladder.channel` = "Pieces fall in LFA. The deeper the combo,
 *     the denser the fall." (EN/TR Localizable.strings)
 *   · `ContentPacks/set-merdiveni-content-pack.md` §Kanal (aynı çapa)
 * Oysa 2026-09-11 itibarıyla relikler LFA drop havuzundan ÇIKTI (0j R2 "çıkar",
 * canlı e5e02f5; canlı sayım: havuz 23 · relik 0). Ve iOS nöbeti
 * (`tools/numbers/set_merdiveni_guard.py` Y1) yalnız `lfa.drop.ts` /
 * `resolveTieredDrop` VARLIĞINI sınıyor — kanal ölmüşken YEŞİL kalıyor
 * ([[feedback_varlik_sorgusu_kordur]] — vakum).
 *
 * ⇒ Bu bildirim kanal cümlesini BUGÜN CANLI olan tek kazanım kanalına taşır:
 *   RANK_SLICE (sıralama dilimi). Kanal defteri satırı zaten hazır
 *   (`kanal-haritasi.ts` → `KANAL_DEFTERI.RANK_SLICE`: talep ACIK ·
 *   kazanimYolu true · bayrak null · izYazar EARNED_RANK).
 *
 * ═══ KANAL — RANK_SLICE (CANLI, BAYRAKSIZ, PROD'DA KULLANILDI) ═════════════
 *   · `src/workers/run-worker.ts` → `startLFALeaderboardRewardWorker();`
 *     koşulsuz, bayrak yok; pm2 `cryptohighway-worker` → dist/workers/run-worker.js
 *   · `src/workers/lfa-leaderboard-reward.worker.ts` → `REWARD_TABLE`
 *     (rank 1 Primal · 2-3 Ancient · 4-10 Paragon · 11-25 Normal → EŞYA;
 *     26-100 Basic → yalnız Gold/scroll, relik YOK) · `grantRewardItem`
 *     havuzu `status:'ACTIVE', consumable:false, itemCode notIn BASIC` —
 *     relik DIŞLAMAZ ("relik KAZANILIR (rank) ama düşmez") · iz
 *     `acquisition:'EARNED_RANK'` → `kazanim.ts:kazanilmisMi` ⇒ rozet SAHİCİ
 *   · cron '0 0 * * *' · '0 0 * * 1' · '0 0 1 * *' (UTC) · `withoutBots`
 *   · Tahtaya giriş: `lfa.socket.ts` → `LFALeaderboardService.updateRank(userId, …)`
 *     her flagsiz LFA oturumu sonunda.
 *   · PROD KULLANIM KANITI (kod canlı ≠ çalıştı, [[feedback_canlida_kurulu_calisti_degil]]):
 *     DURUM.md 2026-08-31 prod logu — 🏆 Primal "Tetsu Anvil" · Ancient
 *     "Tanren Core" · Ancient "APSMaster" — Weekly: 3 verildi, 0 başarısız.
 *     TETSU parçaları gerçekten bu kanaldan dağıtıldı.
 *
 * ═══ ÖLÜ KANAL — LFA_DROP (VAAT EDİLMEZ, ÖLÜMÜ DE ÖLÇÜLÜR) ═════════════════
 *   `lfa.drop.ts:kademeliDropHavuzu` → `NOT: RELIK_DISLAMA`; önekler saf
 *   modül `relik-onekleri.ts:DOKTRIN_RELIK_ONEKLERI` = BUSHIDO_ · TEMPEST_ ·
 *   TETSU_. Nöbet İKİ yönü de ölçer: bu bildirim LFA_DROP vaat edemez VE
 *   dışlama sessizce kalkarsa (kanal dirilirse) bildirim bayatlar → KIRMIZI.
 *
 * ═══ ÖDEME KANALI — TERMİNAL KERVANI (KAZANIM DEĞİL, ESKİ VE MÜHÜRLÜ) ══════
 *   Parçalar bu adaydan ÖNCE verilmiş bir kararla ZATEN satılıyor:
 *   `scripts/seed-{bushido,tempest,tetsu}-line.ts` → `system_caravan_trader`
 *   ITEM/GOLD SELL 25.000/40.000/60.000/90.000/120.000 Gold (hat başına
 *   335.000), stok 3, yeniden stok `vendor-restock.job.ts` (relik dalı) ←
 *   `scheduler.ts:processVendorRestock`. Gold nakitle alınabildiğinden
 *   (`purchase.service.ts` `PurchaseType.TOPUP`) bu USD→Gold→parça yoludur.
 *   Reader'ın 2026-08-11 direktifi: mevcut doktrinler KOSTÜM (satılabilir).
 *   Anayasaya niye sığıyor: Gold SINK · fiyat deterministik ve önden görünür ·
 *   kıtlık/geri sayım yok · parça STAT VERMEZ (`IdentitySet.kozmetikParcaMi`
 *   `codes`tan türetilir) · satın alınan satır `PURCHASED_GOLD` doğar ve
 *   rozet BASMAZ · sunucu unvanı `identityTitleEarned` yalnız BEŞİ DE
 *   `EARNED_*` ise (`leaderboard.service.ts:unvanHesapla`, PK-doktrin-19).
 *   ⇒ BASAMAKLAR satılmaz (hiçbir kademe SKU/paket/jeton/hızlandırıcıya bağlı
 *     değil); PARÇALAR eski kararla satılır ve o satır ALTIN GİYMEZ.
 *
 * ═══ RENK EKSENİ — SEVK ŞARTI ══════════════════════════════════════════════
 *   iOS `IdentityLadder.rozetRengi` `.ad` basamağını SAHİPLİKTEN altına
 *   boyuyor (`isComplete` = sahiplik). Gold'la alınan 5/5 iOS'ta brandGold
 *   çıkar, sunucu "kazanılmadı" der ⇒ "kazanılan ≠ satın alınan görsel dili"
 *   iOS'ta delik. Kural: `.ad` altını YALNIZ kanıttan alır
 *   (`identityTitleEarned` / Dōjō'da `UserItem.acquisition` → KazanimIzi
 *   aynası, hattın BEŞ kodu da rozet basıyorsa); kanıt yoksa hat aksanında
 *   kalır, glif YOK. Tören TETİĞİ mühürlü (REJECTED-BY-DESIGN 2026-08-12) —
 *   dokunulmadı; bu ayrı bir RENK kararıdır.
 *
 * ═══ HAT AKSANI ⚠ BUSHIDŌ = D9A441 (altına YAKIN) ══════════════════════════
 *   Renk tek başına kanıt taşıyamaz: BUSHIDŌ aksanı altın tonuna yakındır.
 *   Bu yüzden kanıt İKİ kanal taşır — brandGold + `checkmark.seal.fill` glifi
 *   (`UnvanMuhruDili` paritesi). Glifsiz altın kanıt DEĞİLDİR.
 */

import { DOKTRIN_RELIK_ONEKLERI } from '../../features/lfa/relik-onekleri';
import { MUHUR_DAMGASI } from '../../features/user/item/kazanim-muhru';

// ═══════════════════════════════════════════════════════════════════════════
// 0. SİSTEM KİMLİĞİ
// ═══════════════════════════════════════════════════════════════════════════

export const SISTEM = {
  /** Oyuncunun okuduğu başlık — EN kanonik. "LADDER" BİLEREK DEĞİL:
   *  `tier.tut.ladder.header` = "THE LADDER" zaten tier hattının adı; ikinci
   *  bir merdiven sözlüğü iki gerçek üretirdi. */
  adEN: 'WHAT OPENS',
  adTR: 'NE AÇILIR',
  /** İç ad — dosya/klasör kimliği. Oyuncu GÖRMEZ. */
  icAd: 'set-merdiveni',
  tur: 'item-ailesi',
  indeks: '21.6',
  tur3: '2026-09-11',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/** Oyunun KAZANIM kanalları. Kapalı liste: kanalı olmayan içerik ÜRETİLMEZ. */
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

/** Bu merdivenin FİİLEN kullandığı TEK kanal. Ötekilere yaslanılmadı. */
export const KULLANILAN_KANAL: KazanimKanali = 'SIRALAMA';

/**
 * Bu hatta KULLANILMAYAN bayraklı kanallar — hepsi "kapalı doğar"
 * (`feature-flag.service.ts`). Yazılı duruyorlar ki "neden quest'e/sezona
 * bağlamadın" sorusu ölçümle cevaplansın: bağlansaydı içerik KAPALI BİR
 * KAPININ ardında doğardı (kanal-haritasi: QUEST_REWARD / SEASON_TIER /
 * EVENT_TRACK talep:'BAYRAK').
 */
export const KARANLIK_BAYRAKLAR: readonly string[] = [
  'QUESTS_ENABLED', 'SEASON_ENABLED', 'EVENTS_ENABLED',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM' | 'NOTR';

/** KAZANIM tarafının token'ı. `brandGold` = Color.swift `FFD700`. */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/**
 * SATIN_ALIM / kilitli tarafı NÖTR kalır — altın YOK. İkisi de iOS'ta YAŞIYOR
 * (ölçüldü 2026-09-11): `colorTextMutedDark2` (Assets.xcassets colorset,
 * IdentityLadderRail kilitli basamak kanonu) · `brandMuted` (Color.swift
 * `94A3B8`, `UnvanMuhruDili.notrMurekkep`). Hayalet token EKLENMEDİ.
 */
export const SATIN_ALIM_TOKENLARI: readonly string[] = [
  'colorTextMutedDark2',
  'brandMuted',
] as const;

/**
 * Hattın kendi aksanı — `IdentitySet.accent` (hex). Bir kanıt rengi DEĞİL:
 * 2/5 ve 3/5 hat aksanında, kanıtsız 5/5 de hat aksanında kalır.
 */
export const HAT_AKSANI_ETIKETI = 'HAT_AKSANI';

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — RANK_SLICE, sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** `kanal-haritasi.ts` → `KANAL_DEFTERI` anahtarı. Nöbet defterle eşler. */
  defterId: string;
  /** Kanalın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Tanımın sembolü — nöbet bunun TANIM olarak var olduğunu sınar. */
  tanimSembolu: string;
  /** Çağrı yüzeyi — nöbet en az bir ÇAĞRI olduğunu sınar (varlık ≠ rol). */
  cagriDosyasi: string;
  cagriSembolu: string;
  /** Teslim ederken yazılan iz — `kazanilmisMi` ile rozet hakkı doğar. */
  izYazar: string;
  /** İşçinin BAŞLATILDIĞI yer — koşulsuz olmalı. */
  baslatma: { dosya: string; sembol: string };
  /** Oyuncunun tahtaya GİRDİĞİ yer — kanalın giriş kapısı. */
  tahtayaGiris: { dosya: string; sembol: string };
  /** Ödül tablosu — eşya veren SON sıra (26+ yalnız Gold/scroll). */
  odulTablosu: { sembol: string; esyaVerenSonSira: number };
  /** Cron ifadeleri — dönem başına BİR çekiliş. */
  cronlar: readonly string[];
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
  /** Prod KULLANIM kanıtı (kod canlı ≠ çalıştı). */
  prodKullanimKaniti: string;
}

export const KANAL_KANITI: KanalKaniti = {
  kanal: 'SIRALAMA',
  defterId: 'RANK_SLICE',
  dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
  tanimSembolu: 'grantRewardItem',
  cagriDosyasi: 'src/workers/lfa-leaderboard-reward.worker.ts',
  cagriSembolu: 'grantRewardItem',
  izYazar: 'EARNED_RANK',
  baslatma: { dosya: 'src/workers/run-worker.ts', sembol: 'startLFALeaderboardRewardWorker' },
  tahtayaGiris: { dosya: 'src/features/lfa/lfa.socket.ts', sembol: 'LFALeaderboardService.updateRank' },
  odulTablosu: { sembol: 'REWARD_TABLE', esyaVerenSonSira: 25 },
  cronlar: ['0 0 * * *', '0 0 * * 1', '0 0 1 * *'],
  bayrak: null,
  prodKullanimKaniti:
    'DURUM.md 2026-08-31 prod logu: 🏆 Primal "Tetsu Anvil" · Ancient "Tanren Core" · ' +
    'Ancient "APSMaster" — Weekly: 3 verildi, 0 başarısız · 4 bot elendi',
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. ÖLÜ KANAL — vaat edilmez; ölümü de ölçülür
// ═══════════════════════════════════════════════════════════════════════════

export const OLU_KANAL = {
  kanal: 'LFA_DROP' as KazanimKanali,
  neden:
    '0j R2 "çıkar" — doktrin relikleri LFA drop havuzundan çıkarıldı ' +
    '(commit d551fa8 + e5e02f5, canlı e5e02f5; canlı sayım 2026-09-11: havuz 23 · relik 0)',
  kanit: {
    dosya: 'src/features/lfa/lfa.drop.ts',
    havuzSembolu: 'kademeliDropHavuzu',
    dislamaSembolu: 'RELIK_DISLAMA',
    onekModulu: 'src/features/lfa/relik-onekleri.ts',
    onekSembolu: 'DOKTRIN_RELIK_ONEKLERI',
  },
  /**
   * Ölü kanalın DİLİ — oyuncu metninde geçemez. "düşer/fall" cümlesi bir
   * merdiveni gösterip yanlış yolu tarif etmektir; "combo/Omegatsu" ise eski
   * (atılan) eğrinin birimidir.
   */
  yasakSozluk: [
    'fall', 'falls', 'fell', 'drop', 'drops',
    'düşer', 'düşüş', 'düşüşü', 'düşmez',
    'combo', 'omegatsu',
  ] as readonly string[],
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. ÖDEME KANALI — kervan: kazanım DEĞİL; basamak DEĞİL parça satar
// ═══════════════════════════════════════════════════════════════════════════

export const ODEME_KANALI = {
  defterId: 'TERMINAL_CARAVAN',
  kazanimYolu: false as boolean,
  izYazar: 'PURCHASED_GOLD',
  /** Neyi satar: PARÇA (eski, mühürlü karar). BASAMAK asla. */
  kapsam: 'PARCA' as 'PARCA' | 'BASAMAK',
  kanit: {
    tohumlar: [
      'scripts/seed-bushido-line.ts',
      'scripts/seed-tempest-line.ts',
      'scripts/seed-tetsu-line.ts',
    ] as readonly string[],
    // h.50 (2026-09-28): satıcı CARAVAN · OFFICIAL — sabit fiyat, stok yok,
    // emir defteri yok. `caravan_trader` + saatlik stok işi söküldü.
    vendor: 'CARAVAN · OFFICIAL',
    fiyatlarGold: [25000, 40000, 60000, 90000, 120000] as readonly number[],
    hatToplamiGold: 335000,
    satis: 'src/features/caravan/official/caravan-official.service.ts',
    katalog: 'src/features/caravan/official/caravan-official.katalog.ts · DOKTRIN_FIYATLARI',
    usdYolu: 'src/features/purchase/purchase.service.ts · PurchaseType.TOPUP (GOLD)',
  },
  muhur:
    'Reader 2026-08-11: mevcut doktrinler (BUSHIDO/TEMPEST/TETSU) → KOSTÜM, satılabilir; ' +
    'PK-doktrin-19: unvan kökenini taşır (identityTitleEarned yalnız beşi de EARNED_* ise)',
  /** Satın alınan satırın rengi: NÖTR. Rozet basmaz (`kazanilmisMi` false). */
  gorselDil: 'SATIN_ALIM' as GorselDil,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. VERİ TABLOSU — üç hat · 15 parça (adlar sunucu tohumundan, elle değil)
// ═══════════════════════════════════════════════════════════════════════════

export interface KimlikParcasi {
  kod: string;
  /** `Item.name` — sunucu tohumu (`scripts/seed-*-line.ts`). */
  adEN: string;
  /** Kervan ilanı (Gold) — ÖDEME kanalı, kazanım değil. */
  kervanGold: number;
}

export interface KimlikHatti {
  id: 'bushido' | 'tempest' | 'tetsu';
  /** `DOKTRIN_RELIK_ONEKLERI` üyesi olmak zorunda (nöbet ölçer). */
  onek: string;
  adEN: string;
  /** 5/5 unvanı — `IdentitySet.title` / `IDENTITY_SETS`. */
  unvanEN: string;
  /** [K] — "— The Reader" imzalı doktrin satırı, ÇEVRİLMEZ. */
  doktrinSatiri: string;
  /** `IdentitySet.accentHex`. */
  aksanHex: string;
  parcalar: readonly KimlikParcasi[];
}

export const HATLAR: readonly KimlikHatti[] = [
  {
    id: 'bushido',
    onek: 'BUSHIDO_',
    adEN: 'BUSHIDŌ',
    unvanEN: 'STILL HAND',
    doktrinSatiri: 'Stillness is speed. — The Reader',
    aksanHex: 'D9A441',
    parcalar: [
      { kod: 'BUSHIDO_ENSO_BRUSH', adEN: 'Ensō Brush', kervanGold: 25000 },
      { kod: 'BUSHIDO_FUDO_EMBER', adEN: 'Fudō Ember', kervanGold: 40000 },
      { kod: 'BUSHIDO_IKKEN_TAIKO', adEN: 'Ikken Taiko', kervanGold: 60000 },
      { kod: 'BUSHIDO_ZANSHIN_BLADE', adEN: 'Zanshin Blade', kervanGold: 90000 },
      { kod: 'BUSHIDO_MUSHIN_KEYS', adEN: 'Mushin Keys', kervanGold: 120000 },
    ],
  },
  {
    id: 'tempest',
    onek: 'TEMPEST_',
    adEN: 'TEMPEST',
    unvanEN: 'STORMBORN',
    doktrinSatiri: "Don't measure the storm. Be the storm. — The Reader",
    aksanHex: '35E0FF',
    parcalar: [
      { kod: 'TEMPEST_DENKO_COIL', adEN: 'Denkō Coil', kervanGold: 25000 },
      { kod: 'TEMPEST_SUSANOO_BANNER', adEN: 'Susanoo Banner', kervanGold: 40000 },
      { kod: 'TEMPEST_KAMINARI_DRUM', adEN: 'Kaminari Drum', kervanGold: 60000 },
      { kod: 'TEMPEST_RAIKO_FANG', adEN: 'Raikō Fang', kervanGold: 90000 },
      { kod: 'TEMPEST_ARASHI_KEYS', adEN: 'Arashi Keys', kervanGold: 120000 },
    ],
  },
  {
    id: 'tetsu',
    onek: 'TETSU_',
    adEN: 'TETSU',
    unvanEN: 'UNBROKEN',
    doktrinSatiri: 'It is going to hurt more. — The Reader',
    aksanHex: 'E0562B',
    parcalar: [
      { kod: 'TETSU_ANVIL', adEN: 'Tetsu Anvil', kervanGold: 25000 },
      { kod: 'TETSU_HAMMER', adEN: 'Kaji Hammer', kervanGold: 40000 },
      { kod: 'TETSU_CHAIN', adEN: 'Kusari Weight', kervanGold: 60000 },
      { kod: 'TETSU_BRAND', adEN: 'Yakiin Brand', kervanGold: 90000 },
      { kod: 'TETSU_CORE', adEN: 'Tanren Core', kervanGold: 120000 },
    ],
  },
] as const;

/** Hat başına parça sayısı — TÜM hatlar eşit (nöbet ölçer). */
export const HAT_PARCA_SAYISI = 5;

/** Önek modülüyle aynı kaynak — ikinci liste YAZILMADI, buradan okunur. */
export const RELIK_ONEKLERI: readonly string[] = DOKTRIN_RELIK_ONEKLERI;

// ═══════════════════════════════════════════════════════════════════════════
// 6. BASAMAKLAR — üç kilit, üçü de GÖRÜNÜR, hiçbiri SATILMAZ
// ═══════════════════════════════════════════════════════════════════════════

export type BasamakKimligi = 'cevap' | 'durus' | 'ad';
export type SatisDurumu = 'YOK' | 'SKU' | 'PAKET' | 'JETON' | 'HIZLANDIRICI';

export interface Basamak {
  kimlik: BasamakKimligi;
  /** iOS `KimlikBasamagi` case'i. */
  swiftCase: string;
  /**
   * Eşik. `SABIT` yalnız ilk basamakta; ötekiler TÜREV — ikinci bir literal
   * yazılmaz (`IdentityAppearanceSlot.acikEsik` · `IdentitySet.codes.count`).
   */
  esik: { tur: 'SABIT' | 'TUREV'; deger: number; kaynak: string | null };
  adAnahtari: string;
  etkiAnahtari: string;
  /** Ne açar — EN özet (oyuncu metni değil, sözleşme). */
  acar: string;
  /** Mekanizma — vaat metinle değil KOŞULLA ölçülür. */
  mekanizma: string;
  /** Açıkken rengi: hat aksanı ya da KANIT KURALI (yalnız `.ad`). */
  acikRenk: 'HAT_AKSANI' | 'KANIT_KURALI';
  /** Kilitliyken: nötr, %35 opaklık, ŞARTI YAZILI. */
  kilitliToken: string;
  /** Kilitli basamak ÇİZİLİR — `EmptyView()` dönmez. */
  gorunur: boolean;
  satis: SatisDurumu;
}

export const BASAMAKLAR: readonly Basamak[] = [
  {
    kimlik: 'cevap',
    swiftCase: '.cevap',
    esik: { tur: 'SABIT', deger: 2, kaynak: null },
    adAnahtari: 'identity.ladder.rung.answers',
    etkiAnahtari: 'identity.ladder.effect.answers',
    acar: 'The line name takes its own colour in the Dojo — worn or not.',
    mekanizma: 'DojoHomeView.hatlarSeridi → cevap (IdentityLadder.acik(.cevap))',
    acikRenk: 'HAT_AKSANI',
    kilitliToken: 'colorTextMutedDark2',
    gorunur: true,
    satis: 'YOK',
  },
  {
    kimlik: 'durus',
    swiftCase: '.durus',
    esik: { tur: 'TUREV', deger: 3, kaynak: 'IdentityAppearanceSlot.acikEsik' },
    adAnahtari: 'identity.ladder.rung.stands',
    etkiAnahtari: 'identity.ladder.effect.stands',
    acar: 'The state can be worn from here on; the room keeps the line sentence while you are away.',
    mekanizma: 'DojoHomeView.hatlarSeridi → durus (Text(verbatim: doctrineLine)) · IdentityAppearanceSlot',
    acikRenk: 'HAT_AKSANI',
    kilitliToken: 'colorTextMutedDark2',
    gorunur: true,
    satis: 'YOK',
  },
  {
    kimlik: 'ad',
    swiftCase: '.ad',
    esik: { tur: 'TUREV', deger: HAT_PARCA_SAYISI, kaynak: 'IdentitySet.codes.count' },
    adAnahtari: 'identity.ladder.rung.named',
    etkiAnahtari: 'identity.ladder.effect.named',
    acar: 'Title on the profile + ceremony (SetCompletionHost, sealed trigger). Gold ONLY with proof.',
    mekanizma: 'SetCompletionHost.isComplete (mühürlü) · unvan: leaderboard.service.ts unvanHesapla',
    acikRenk: 'KANIT_KURALI',
    kilitliToken: 'colorTextMutedDark2',
    gorunur: true,
    satis: 'YOK',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. RENK KURALI — kazanılan ≠ satın alınan; kanıt İKİ kanal taşır
// ═══════════════════════════════════════════════════════════════════════════

export const RENK_KURALI = {
  /** 5/5 ve BEŞİ DE kazanılmış: altın + mühür glifi + damga. */
  kanitli: {
    token: 'brandGold' as string,
    glif: 'checkmark.seal.fill' as string | null,
    /** `kazanim-muhru.ts:MUHUR_DAMGASI` aynası — VoiceOver bu kelimeyi okur. */
    damga: MUHUR_DAMGASI as string,
  },
  /** 5/5 ama kanıt tam değil (en az biri satın alınmış / UNKNOWN): hat aksanı, glif YOK. */
  kanitsiz: {
    token: 'HAT_AKSANI' as string,
    glif: null as string | null,
  },
  /** Kilitli basamak: nötr, %35. */
  kilitli: { token: 'colorTextMutedDark2' as string, opaklik: 0.35 },
  /** 2/5 · 3/5 açık: hat aksanı. */
  altBasamak: { token: 'HAT_AKSANI' as string },
  /**
   * Kanıtın KAYNAĞI — istemci kararı ÜRETMEZ, taşır.
   *   · Tahta satırında: sunucu `identityTitleEarned` (`unvanHesapla`).
   *   · Dōjō'da tahta satırı YOK: `UserItem.acquisition` (sunucu cevabı) →
   *     `KazanimIzi.rozetBasar` aynası (`kazanilmisMi` ile aynı tek satır);
   *     hattın BEŞ kodu da rozet basıyorsa kanıtlı — `unvanHesapla`nın
   *     "every" kuralının birebir aynası, YENİ eşik yok.
   */
  kanitKaynagi: {
    sunucuDosya: 'src/features/leaderboard/leaderboard.service.ts',
    sunucuAlan: 'identityTitleEarned',
    sunucuKural: 'unvanHesapla',
    iosOkuyucular: ['RankUserScore.swift', 'UnvanMuhru.swift', 'LeaderBoardData.swift'],
    iosTurev: 'UserItem.acquisition → KazanimIzi.rozetBasar (hattın 5 kodu da)',
  },
  /** BUSHIDŌ aksanı altına yakın — şekil kanalı (glif) zorunlu. */
  sekilKanaliZorunlu: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. KAZANIM EĞRİSİ — takvim cinsinden (kanal takvimle atar), ÖLÇÜMDEN
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kupon toplayıcı — belirli bir hattın `hedef` FARKLI parçasını toplamak için
 * beklenen çekiliş: N · Σ_{i<k} 1/(n−i). Nöbet bunu KENDİ formülüyle de
 * yeniden hesaplar; bildirilen sayı türetilmemişse KIRMIZI.
 */
export function kuponBeklentisi(havuz: number, hatParca: number, hedef: number): number {
  let toplam = 0;
  for (let i = 0; i < hedef; i++) toplam += havuz / (hatParca - i);
  return toplam;
}

export interface EgriBasamagi {
  basamak: BasamakKimligi;
  parca: number;
  /** Beklenen çekiliş (dönem kapanışı). */
  cekilis: number;
  /** Her gün tahtada: gün ≈ çekiliş / (1 + 1/7 + 1/30). */
  gun: number;
  /** Yalnız günlük tahtayla. */
  yalnizGunluk: number;
}

export const KAZANIM_EGRISI = {
  olcum: {
    tarih: '2026-09-11',
    /** Sıralama ödül havuzu — prod canlı sayım "eski koşul 38" (relik-havuz-oku.js). */
    havuz: 38,
    kaynak: 'DURUM.md ①ac "KALEM 4 KAPANDI" — canlı sayım: yeni havuz 23 · relik 0 · eski koşul 38',
    hatSayisi: 3,
    hatParca: HAT_PARCA_SAYISI,
    relikToplam: 15,
    /** Bugün gerçek rakip 25'in çok altında: prod haftalık 3 gerçek + 4 bot elendi. */
    rakipDurumu: 'tabloya giren HER gerçek oyuncu her dönem 1 çekiliş alır (2026-08-31 prod)',
  },
  cekilis: {
    gunluk: 1,
    haftalik: 1 / 7,
    aylik: 1 / 30,
    toplamGunde: 1 + 1 / 7 + 1 / 30,
    sart: 'her dönem eşya veren sıralarda (REWARD_TABLE rank 1-25) olmak; tabloya giriş = 1 flagsiz LFA oturumu',
  },
  /** BELİRLİ bir hat (ör. TETSU) — analitik. */
  belirliHat: [
    { basamak: 'cevap', parca: 2, cekilis: 17.1, gun: 15, yalnizGunluk: 17 },
    { basamak: 'durus', parca: 3, cekilis: 29.8, gun: 25, yalnizGunluk: 30 },
    { basamak: 'ad', parca: 5, cekilis: 86.8, gun: 74, yalnizGunluk: 87 },
  ] as readonly EgriBasamagi[],
  /** HERHANGİ bir hatta ilk basamak — Monte Carlo (nöbet 20.000 koşumla doğrular). */
  herhangiHat: [
    { basamak: 'cevap', parca: 2, cekilis: 8.2, gun: 7, yalnizGunluk: 8 },
    { basamak: 'durus', parca: 3, cekilis: 16.5, gun: 14, yalnizGunluk: 17 },
    { basamak: 'ad', parca: 5, cekilis: 52.5, gun: 45, yalnizGunluk: 53 },
  ] as readonly EgriBasamagi[],
  yontem:
    'kupon toplayıcı — belirli: N·Σ_{i<k} 1/(n−i) (200.000 koşumlu Monte Carlo birebir tuttu); ' +
    'herhangi: Monte Carlo',
  /** Eski paketin combo/Omegatsu eğrisi ÖLÜ kanalın eğrisidir — ATILDI. */
  eskiEgri: {
    birim: 'Omegatsu',
    durum: 'ATILDI' as 'ATILDI' | 'CANLI',
    neden: 'lfa.waterfall BASE_DROP_RATES eğrisi — relikler o havuzda değil',
  },
  birim: 'GUN' as 'GUN' | 'OMEGATSU',
  /**
   * TME: kaçırılan gün eğriyi bire bir uzatır (streak mantığı). Rakip 25'i
   * aşarsa top-25 dışı = 0 çekiliş; eğri dilime bağlanır — dürüst zorluk
   * (gece bekçisi): satılamaz, gizlenemez, sahte olamaz.
   */
  tmeNotu: 'kaçırılan gün eğriyi uzatır; dilim dışı = 0 çekiliş; hiçbir hızlandırıcı yok',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. METİNLER — oyuncunun gördüğü her cümle (EN kanonik · TR pariteli)
// ═══════════════════════════════════════════════════════════════════════════

export type IosDurum = 'CANLI' | 'DEGISTI' | 'YENI';

export interface IcerikParcasi {
  kimlik: string;
  /** iOS Localizable anahtarı. */
  anahtar: string;
  enMetin: string;
  /** TR paritesi — [K] hariç her oyuncu metni TR taşır. */
  trMetin: string;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  /** Bu metin AÇIK/KANITLI hâlde hangi token'la boyanır. */
  token: string;
  yuzey: string;
  /**
   * CANLI   — iOS tablosunda bu metin AYNEN var (nöbet birebir eşler).
   * DEGISTI — anahtar canlı ama metin değişmeli (sevk borcu).
   * YENI    — anahtar iOS'ta henüz yok (bekleyen blok).
   */
  iosDurum: IosDurum;
}

const YUZEY = 'Dōjō › WHAT OPENS (IdentityLadderRail)';

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    anahtar: 'identity.ladder.header',
    enMetin: 'WHAT OPENS',
    trMetin: 'NE AÇILIR',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextMutedDark2',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'basamak-cevap-ad',
    anahtar: 'identity.ladder.rung.answers',
    enMetin: 'THE LINE ANSWERS',
    trMetin: 'HAT CEVAP VERİR',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'HAT_AKSANI',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'basamak-durus-ad',
    anahtar: 'identity.ladder.rung.stands',
    enMetin: 'THE LINE STANDS',
    trMetin: 'HAT AYAKTA DURUR',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'HAT_AKSANI',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'basamak-ad-ad',
    anahtar: 'identity.ladder.rung.named',
    enMetin: 'THE LINE IS NAMED',
    trMetin: 'HAT ADINI ALIR',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'HAT_AKSANI',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'etki-cevap',
    anahtar: 'identity.ladder.effect.answers',
    enMetin: 'Its colour is yours in this room — carried into the game or not.',
    trMetin: 'Rengi bu odada senin — oyuna taşısan da taşımasan da.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'HAT_AKSANI',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'etki-durus',
    anahtar: 'identity.ladder.effect.stands',
    enMetin:
      "Its state can be worn from here on — and the room keeps the line's own sentence while you are away.",
    trMetin: 'Hâli artık kuşanılabilir — ve oda hattın kendi cümlesini sen yokken de tutar.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'HAT_AKSANI',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    // 5/5 KANITLI — altın yalnız burada. "all five were earned" cümlesi altının
    // NEDEN yalnız burada olduğunu ödülün kendi satırında söyler.
    kimlik: 'etki-ad-kanitli',
    anahtar: 'identity.ladder.effect.named',
    enMetin: 'The title is yours, in gold. Gold here is never bought — all five were earned, none paid for.',
    trMetin: 'Unvan senin, altın renginde. Buradaki altın satın alınmaz — beşi de kazanıldı, hiçbiri ödenmedi.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    // 5/5 KANITSIZ — sessizlik paritesi: satın alanı SUÇLAMAZ, yalnız altının
    // kime saklandığını söyler. Hat aksanı, glif YOK.
    kimlik: 'etki-ad-kanitsiz',
    anahtar: 'identity.ladder.effect.named.unproven',
    enMetin: "The line is named. The title stands on your profile in the line's own colour. Gold is kept for five pieces earned.",
    trMetin: 'Hat adını aldı. Unvan profilinde hattın kendi renginde durur. Altın, kazanılmış beş parçaya saklıdır.',
    kanal: 'SIRALAMA',
    gorselDil: 'SATIN_ALIM',
    token: 'HAT_AKSANI',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'sart-bir',
    anahtar: 'identity.ladder.remain.one',
    enMetin: '%1$d/%2$d · ONE MORE PIECE',
    trMetin: '%1$d/%2$d · BİR PARÇA KALDI',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextMutedDark2',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    kimlik: 'sart-cok',
    anahtar: 'identity.ladder.remain.many',
    enMetin: '%1$d/%2$d · %3$d MORE PIECES',
    trMetin: '%1$d/%2$d · %3$d PARÇA KALDI',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextMutedDark2',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    // KANAL CÜMLESİ — merdiveni gösterip yolunu söylememek bir tuzaktır.
    // Sıra sayısı (25) BİLEREK yazılmadı: tahtanın kendi ödül şeridi sıraları
    // basıyor; burada ikinci bir kopya REWARD_TABLE değişince yalan söylerdi.
    kimlik: 'kanal',
    anahtar: 'identity.ladder.channel',
    enMetin:
      "Pieces come from the board. Close the day inside the LFA board's item ranks and one piece of the pool is handed to you. The weekly and monthly closes hand out more.",
    trMetin:
      'Parçalar tablodan gelir. Günü LFA tablosunun eşya veren sıralarında kapat; havuzdan bir parça sana verilir. Haftalık ve aylık kapanışlar da verir.',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextMutedDark2',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    // TEMPO — eğri gün cinsinden, zar dili yok, teselli yok: tutmadığın gün
    // hiçbir şey vermez (TME: zorluk mülkiyet kanıtıdır).
    kimlik: 'kanal-tempo',
    anahtar: 'identity.ladder.channel.pace',
    enMetin:
      'Each close you hold is one piece from the whole pool; this line is five of it. A day you do not hold hands you nothing.',
    trMetin:
      'Tuttuğun her kapanış tüm havuzdan bir parçadır; bu hat onun beşi. Tutmadığın gün sana hiçbir şey vermez.',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextMutedDark2',
    yuzey: YUZEY,
    iosDurum: 'CANLI',
  },
  {
    // BOŞ DURUM — kervan gerçeğiyle çelişmemek için "hiçbir şey satılmaz"
    // DEĞİL "hiçbir basamak satılmaz" (copy — SKILL yetkisi, Reader vetosu açık).
    kimlik: 'bos-durum',
    anahtar: 'identity.ladder.empty',
    enMetin:
      'No piece of this line yet. The first step opens at two. No step here is sold — pieces come from the board.',
    trMetin:
      'Bu hattan henüz parça yok. İlk basamak ikide açılır. Burada hiçbir basamak satılmaz — parçalar tablodan gelir.',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextDark',
    yuzey: `${YUZEY} (0 parça)`,
    iosDurum: 'CANLI',
  },
  {
    // LORE — yalnız 0 parçada, boş durumun ikinci satırı: oda fakirleşmez,
    // parça varken maliyet eklemez.
    kimlik: 'lore',
    anahtar: 'identity.ladder.lore',
    enMetin:
      'The board does not remember who was loud. It remembers who was there when it closed. ' +
      'A piece is not a prize for a good run; it is the receipt for a day you held a place. ' +
      'Five receipts, and the line stops being a collection and starts being a name.',
    trMetin:
      'Tablo kimin gürültülü olduğunu hatırlamaz. Kapanırken kimin orada olduğunu hatırlar. ' +
      'Parça iyi bir koşunun ödülü değildir; bir yer tuttuğun günün makbuzudur. ' +
      'Beş makbuz — ve hat bir koleksiyon olmaktan çıkıp bir ad olmaya başlar.',
    kanal: 'SIRALAMA',
    gorselDil: 'NOTR',
    token: 'colorTextDark',
    yuzey: `${YUZEY} (0 parça · boş durumun altı)`,
    iosDurum: 'CANLI',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. MANTRA — [K], ÇEVRİLMEZ (iOS `IdentityLadder.mantra`, `Text(verbatim:)`)
// ═══════════════════════════════════════════════════════════════════════════

export const MANTRA = {
  metin: 'A ladder is not a door. Every rung is a room you already earned. — The Reader',
  sinif: 'K' as 'K' | 'C',
  swiftSembol: 'IdentityLadder.mantra',
  /** İmzalı doktrin satırı — `IdentitySet.doctrineLine` / MantraVault sınıfı (F3.1). */
  cevrilir: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 11. HAREKET — 🅿 PARK-OLCUM: ölçülmeden maliyet eklenmez
// ═══════════════════════════════════════════════════════════════════════════

export type HareketDurumu = 'PARK-OLCUM' | 'CANLI' | 'PARK-KALICI';

export const HAREKET = {
  ad: 'basamak dolumu',
  durum: 'PARK-OLCUM' as HareketDurumu,
  /**
   * Tasarım: basamak kilitliden açığa geçtiğinde 7pt işaretin dolgusu ve
   * başlığın rengi bir kez oturur. `.reveal` token'ı (0.22 s easeOut — repoda
   * zaten yaşayan, PulseMark varışıyla hizalı). `travel:false` — yol almayan
   * (yalnız renk/opaklık) sınıf; ham `withAnimation(.easeInOut…)` YOK.
   */
  yol: 'RDLMotion.honest(RDLMotion.reveal, travel: false)',
  token: 'reveal',
  sureMs: 220,
  tetik:
    'IdentityLadderRail: .animation(RDLMotion.honest(RDLMotion.reveal, travel: false), value: acik) — ' +
    'yalnız kilitli→açık geçişinde (sahiplenilen artışı); ilk çizimde animasyon YOK',
  yasamDongusu: {
    baslar: 'basamak eşiği geçildiği kare (userItems tazelendiğinde)',
    durur: '220 ms sonra kendiliğinden — tek atış, sürücü yok',
    repeatForever: false as boolean,
    onDisappear: 'gerekmez — durdurulacak ömür yok',
    disablesAnimations: 'gerekmez — travel:false sınıfı; Reduce Motion çapraz-geçişi korur (HIG)',
  },
  reduceMotion:
    'travel:false ⇒ HIG çapraz-geçiş sınıfı, süre değişmez; SEVK EDİLEN HÂL zaten snap ' +
    '(bugünkü şeritte tek bir animasyon yok) — boşluk değil, dürüst hâlin ta kendisi',
  /** Ana iş parçacığı ms — ÖLÇÜLMEDİ ⇒ null. Uydurma sayı YAZILMAZ. */
  kareButcesiMs: null as number | null,
  kareButcesiDayanak: 'ÖLÇÜLMEDİ — cihaz Reader\'da; simülatör örneği hükümden düşer',
  /** Maliyet SINIFI (sayı değil): gölge/blur/gradyan/GeometryReader/Canvas YOK — üç Circle + düz metin. */
  maliyetSinifi: 'offscreen pass yok · 3×Circle(7pt) + Text · yerleşim oynamaz',
  tabanKaniti: {
    dosya: 'CryptoHighwayIOS/karne/perf-taban-2026-08-22/OLCUM.md',
    build: 360,
    cihaz: 'iPhone Air · Release',
    minFps: 107,
    kapiFps: 110,
    hitchMsSn: 14.5,
    kapiHitchMsSn: 5,
    hukum: 'KIRMIZI' as 'KIRMIZI' | 'YESIL' | 'YOK',
  },
  parkSebebi:
    'taban KIRMIZI (107 fps < 110 · hitch 14,5 > 5 ms/s) ve cihaz örneği alınamadı; ' +
    '"muhtemelen ucuz" bu deponun yasak listesindedir — üç kalem aynı gün aynı kararı verdi',
  olcumRecetesi:
    'BLOK A (piksel değiştirmeyen perf işi) sonrası: Dōjō açık, 3 hat çizili, Instruments → ' +
    'Animation Hitches; bir basamağın kilitli→açık geçişinde commit süresi efektli/efektsiz ' +
    '20 örnek; fark ana iş parçacığında ≤0,2 ms ⇒ CANLI (kareButcesiMs yazılır), değilse PARK-KALICI',
  /** Ölçüm CANLI dediğinde doldurulur — bugün boş. */
  olcumKaniti: null as string | null,
  /** Yeni kutlama YOK: 5/5 töreni `SetCompletionHost` (mühürlü tetik, achievement host). */
  yeniKutlama: false as boolean,
  kutlamaNotu: 'PnLCelebrationOverlay grameri kanon; izole ses konmadı; tören dosyasına dokunulmadı',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 12. UX — yüzey · dokunuş · boş durum · erişilebilirlik · 44pt
// ═══════════════════════════════════════════════════════════════════════════

export const UX = {
  yuzey: 'DojoHomeView.hatlarSeridi › her hat kartının altı › IdentityLadderRail',
  varisYolu: [
    'Profile sekmesi › IdentityShowcaseCard (dokunma) › pushDojoHome',
    'Dōjō içinde merdiven zaten açık — 0 dokunuş',
  ] as readonly string[],
  dokunus: { profildenDojoya: 2, dojoIcinde: 0 },
  /**
   * Şerit bir OKUMADIR, kapı değil — dokunma hedefi YOK (bilerek). Kaydırılan
   * satırın içine ikinci hedef koymak `olu_tap_guard`ın kayıtlı kusur sınıfı.
   * Tap eklenirse: ≥44pt + VoiceOver rolü DÜĞME zorunlu (nöbet ölçer).
   */
  dokunmaHedefi: {
    var: false as boolean,
    pt: null as number | null,
    rol: null as string | null,
    asgariPt: 44,
  },
  /** LFA tap zone'a gesture: ASLA. */
  jest: 'YOK' as 'YOK' | string,
  bosDurum: {
    anahtar: 'identity.ladder.empty',
    ikinciSatir: 'identity.ladder.lore',
    kural: 'şart + kanal + "hiçbir basamak satılmaz" aynı cümlede; üç kilitli basamak şartıyla çizili',
  },
  erisilebilirlik: {
    voiceOver:
      'şerit TEK öğe, tek cümle: n/toplam · unvan · üç basamak (ad + etki ya da şart) · kanal cümlesi',
    dugme: false as boolean,
    damga: `kanıtlı 5/5'te "${MUHUR_DAMGASI}" okunur; kanıtsızda YALNIZ unvan (UnvanMuhru sessizlik paritesi)`,
    dinamikPunto: 'Text · fixedSize(horizontal:false, vertical:true) — sarar, kesmez',
  },
  gorselAyrim: 'RENK_KURALI — kanıtlı: brandGold + glif · kanıtsız: hat aksanı · kilitli: colorTextMutedDark2 %35',
  sahteAciliyet: 'YOK — kapanışa geri sayım YAZILMAZ; "son şans" yok; süre yok',
  kusanmamisOyuncu: 'üç hat da çizilir (B0 fakirleşmez); sıfır parçada boş durum + lore',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 13. YASAK SÖZLÜKLER — oyuncu metni bunlardan hiçbirini taşıyamaz
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet — kapanışa geri sayım DAHİL. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'sold out', 'tükendi', 'tukendi',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele',
  'only 1 left', 'only 2 left', 'son 1', 'son 2',
  'countdown', 'geri sayım', 'geri sayim',
  'closes in', 'kapanmasına', 'kapanmasina',
  'daily limit', 'günlük limit', 'gunluk limit',
];

/** Zar dili — havuz şeffaftır ama şans cümlesi kurulmaz. */
export const YASAK_ZAR: readonly string[] = [
  'chance', 'random', 'roll', 'odds', 'luck', 'lucky',
  'şans', 'sans', 'rastgele', 'zar', 'ihtimal', 'olasılık', 'olasilik',
];

/** "Sakinleştirme" dili. Zorluk bir bedel değil MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
  'simply waits', 'az kaldı', 'yakında',
];

/** Güç vaadi — TAM SÖZCÜK (`state` ⊃ `stat` gürültüsü kapalı). */
export const YASAK_GUC_DESENLERI: readonly RegExp[] = [
  /\bmultipliers?\b/i, /\bdamage\b/i, /\bbonus(?:es)?\b/i, /\bbuffs?\b/i,
  /\baps\b/i, /\bboost(?:s|ed|er)?\b/i, /\bstats?\b/i, /\byields?\b/i, /\bdps\b/i,
  /\b(?:çarpan|carpan|hasar)\w*/i, /\bgüç bonusu/i,
];

/** Referansın IP'si — hiçbiri taşınmaz. */
export const YASAK_REFERANS_IP: readonly string[] = [
  'engraving', 'crit', 'unrivaled hunter', 'scarlet nightmare', 'demon buster',
  'balrog', 'elena', 'ibuki', 'shadaloo', 'gift pack', 'vehicle kit', 'fighter',
];

// ═══════════════════════════════════════════════════════════════════════════
// 14. ALMADIKLARIMIZ — referanstan neyi ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export const ALMADIKLARIMIZ: readonly { madde: string; neden: string }[] = [
  {
    madde: 'Yıldız kademesinin STAT vermesi (ref. Crit Rate 5.5% → 5 yıldızda %25)',
    neden:
      'Kimlik parçaları stat VERMEZ ve veremez: `IdentitySet.kozmetikParcaMi` `codes`tan türetilir; ' +
      'merdiven yalnız görünürlük ve kuşanılabilirlik açar — pay-to-win yapısal imkânsızlığı buna bağlı',
  },
  {
    madde: 'Set parçasını paketle satmak (ref. 64/65 "T1 Engraving Gift Pack")',
    neden: 'Parça yalnız kazanım kanalından (RANK_SLICE) ve eski mühürlü kervan kararından gelir; paket YOK',
  },
  {
    madde: '"I → II → III" kademe ekiyle aynı kozmetiği yeniden satmak (ref. 155 "Unrivaled Hunter I")',
    neden: 'Kazanılmış olanı yeniden fiyatlamaktır; basamaklar numaralanmadı bile — adları fiildir',
  },
  {
    madde: 'Kapanışa geri sayım ("board closes in 3h")',
    neden: 'Sahte aciliyet; kıtlık ancak kurallar şeffafsa statüdür — kapanış saati sabittir, sayaç yazılmaz',
  },
  {
    madde: 'Günlük yenilenen vitrin / "auto refresh" dili (ref. 154/155)',
    neden: 'Tablonun kapanışı bir vitrin yenilemesi değil bir HESAP KAPANIŞIDIR; vitrin dili sahte kıtlıktır',
  },
  {
    madde: 'Yeni bir "ladder" sözcüğü oyuncu diline sokmak',
    neden: '`tier.tut.ladder.header` = "THE LADDER" tier hattının adı; ikinci merdiven sözlüğü iki gerçek üretir',
  },
  {
    madde: 'Eski combo/Omegatsu eğrisini korumak',
    neden: 'ölü kanalın (lfa.waterfall) eğrisi; kanal takvimle atar, eğri gün cinsinden yazılır',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 15. SEVK BORCU + DOKUNULAN DOSYALAR + LFA TEMASI
// ═══════════════════════════════════════════════════════════════════════════

/**
 * iOS'ta CANLI olan ölü-kanal cümlesi. Nöbet MANDALI iki yönlü:
 *   · canlı EN tablo bu cümleyi hâlâ taşıyorsa `durum` 'ACIK' olmak ZORUNDA
 *     (borç sessizce unutulamaz);
 *   · tablo temizlenmişse `durum` 'KAPANDI' olmak ZORUNDA (bildirim bayatlamaz).
 */
export const SEVK_BORCU = {
  // KAPANDI 2026-10-08: iOS 674cdc36 (tur 13) canlı EN+TR'yi bu tablodan
  // betikle yazdı; canlı tablo ölü cümleyi taşımıyor (YASA-14 iOS ucuyla ölçer).
  durum: 'KAPANDI' as 'ACIK' | 'KAPANDI',
  oluCumleEN: 'Pieces fall in LFA',
  oluCumleTR: "Parçalar LFA'da düşer",
  dosyalar: [
    'CryptoHighwayIOS/CryptoHighway/Components/Identity/IdentityLadderRail.swift',
    'CryptoHighwayIOS/CryptoHighway/Localization/en.lproj/Localizable.strings',
    'CryptoHighwayIOS/CryptoHighway/Localization/tr.lproj/Localizable.strings',
    'CryptoHighwayIOS/ContentPacks/set-merdiveni-strings.en.strings',
    'CryptoHighwayIOS/ContentPacks/set-merdiveni-strings.tr.strings',
    'CryptoHighwayIOS/ContentPacks/set-merdiveni-content-pack.md',
    'CryptoHighwayIOS/tools/numbers/set_merdiveni_guard.py',
  ] as readonly string[],
  bekleyenBlok: 'CryptoHighwayIOS/ContentPacks/set-merdiveni/rank-slice/SetLadder.{en,tr}.strings.pending',
  /**
   * Borç kapanınca bekleyen blok EMEKLİDİR: iOS bir sonraki turda siler.
   * Silinene dek 'SILINECEK' ve içindeki her satır canlıyla BAYT BAYT aynı
   * olmak zorunda (ikinci gerçek doğmaz); silinince 'SILINDI' (YASA-13 iki
   * yönlü ölçer — bu istisna kendiliğinden kapanır).
   */
  bekleyenBlokDurum: 'SILINDI' as 'SILINECEK' | 'SILINDI', // iOS c6f6edd2 (tur 14b) sildi
  sevkNotu: 'CryptoHighwayIOS/ContentPacks/set-merdiveni/rank-slice/SEVK-NOTU.md',
  neden: 'yedi dosya başka ajan tarafından STAGED-değişik (git status "M "); dokunulmadı, raporlandı',
} as const;

/**
 * Dōjō › WEAR YOUR STATE şeridinin KANAL SATIRI (iOS `WornStateRail.kanalSatiri`).
 * Canlı iOS metni "EARNED IN LFA · OR BY STANDING IN THE TOP 25" ölü kanalı
 * (LFA düşüşü — `OLU_KANAL`, havuz relikleri dışlar) söylüyordu; Server'da
 * karşılığı yoktu. Gerçek iki kanal, Server'ın kendi ⓘ'siyle aynı
 * (`sk/info/ch.icerik.json` › `ch.activity.loadout`): tablo (rank-slice,
 * `EARNED_RANK`) ve CARAVAN · OFFICIAL (Gold, ödeme kanalı). Hâl 3/5'te köken
 * sormadan açılır (iOS `IdentityAppearanceSlot`), kervanı saklamak eksik kanal
 * olurdu. Sıra sayısı (25) `identity.ladder.channel` ile aynı sebeple yazılmaz.
 * TR "tablo" KARAR 59 n; canlı dil KARAR 52.
 */
export const KUSANMA_KANALI: IcerikParcasi = {
  kimlik: 'kusanma-kanal',
  anahtar: 'dojo.worn.channel',
  enMetin: "FROM THE LFA BOARD'S ITEM RANKS · OR CARAVAN · OFFICIAL FOR GOLD",
  trMetin: "LFA TABLOSUNUN EŞYA VEREN SIRALARINDAN · YA DA GOLD İLE CARAVAN · OFFICIAL'DAN",
  kanal: 'SIRALAMA',
  gorselDil: 'NOTR',
  token: 'rdlSolukIkincil',
  yuzey: 'Dōjō › WEAR YOUR STATE (WornStateRail)',
  iosDurum: 'CANLI', // iOS c6f6edd2 (tur 14b) EN+TR bayt bayt aldı
};

/** Kuşanma kanalı borcu: canlı iOS satırı bu ölü iddiayı taşıdıkça DEGISTI. */
export const KUSANMA_OLU_IDDIA = {
  en: 'EARNED IN LFA',
  tr: "LFA'DA KAZANILIR",
} as const;

/** Bu turda YAZILAN dosyalar — hepsi YENİ; LFA altında hiçbiri yok. */
export const DOKUNULAN_DOSYALAR: readonly string[] = [
  'src/content/set-merdiveni/set-merdiveni.icerik.ts',
  'tests/icerik/set-merdiveni-nobet.test.ts',
  'tools/nobet/set-merdiveni-mutasyon.sh',
];

/** LFA mekaniğine temas: YOK. Tap zone'a gesture: YOK. */
export const LFA_TEMASI = 'YOK' as 'YOK' | string;

// ═══════════════════════════════════════════════════════════════════════════
// 16. SAF YARDIMCILAR — nöbet ve içerik paketi bunları okur
// ═══════════════════════════════════════════════════════════════════════════

/** Oyuncunun GÖRDÜĞÜ tüm metinler (EN + TR). Yasak sözlük taraması bunları görür. */
export function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) cikti.push(m.enMetin, m.trMetin);
  cikti.push(KUSANMA_KANALI.enMetin, KUSANMA_KANALI.trMetin);
  cikti.push(MANTRA.metin);
  return cikti;
}

/** Anahtar → metin. */
export function metin(anahtar: string): IcerikParcasi | undefined {
  return METINLER.find((m) => m.anahtar === anahtar);
}

/** Belirli basamağın eşiği (toplam parçadan türev). */
export function esik(basamak: BasamakKimligi): number {
  const b = BASAMAKLAR.find((x) => x.kimlik === basamak);
  if (!b) throw new Error(`basamak yok: ${basamak}`);
  return b.esik.deger;
}
