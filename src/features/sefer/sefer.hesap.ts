/**
 * SEFER HATTI — kural katmanı. SAF: veritabanı yok, ağ yok, saat okuması yok
 * (zaman DIŞARIDAN geçilir). Böylece her kural mutasyonla sınanabilir.
 *
 * ═══ NİYE SAF ═══════════════════════════════════════════════════════════════
 * Bu dosyadaki dört kural para üretiyor. Prisma'ya bağlı bir modülde bunları
 * sınamak bir DB kurulumu ister; kurulum pahalıysa nöbet yazılmaz, nöbet
 * yazılmazsa sayı sessizce kayar (`refinement.service.ts`in kendi notu: `10` ve
 * `1010` hiçbir testte adıyla çivili değildi ve kayabilirdi). Burada sayı
 * fonksiyonun İÇİNDEN çıkar, testin dışından değil.
 *
 * ═══ TEK YUVARLAMA YASASI ════════════════════════════════════════════════════
 * Getiri TAM SAYI aritmetiğiyle hesaplanır ve `Math.floor` YALNIZ BİR KEZ, en
 * sonda çağrılır. Sebep kayıtlı bir kusur sınıfıdır ([[feedback_olcek_sessiz_
 * yuvarlar]]): farklı ölçekli iki kolon arasında adım adım yuvarlamak sessiz
 * para hareketi üretir. Çarpanlar bu yüzden ONDALIK DEĞİL, YÜZ TABANLI tam
 * sayıdır (`100` = ×1,00 · `250` = ×2,50).
 *
 * ⚠ LFA PASİFİNE DOKUNULMAZ: bu dosya `tycoon.service.ts`den ne okur ne oraya
 *   yazar. `hesaplaBirikim` satır satır aynı kalır. Sefer, LFA pasifinin
 *   ETRAFINDA duran AYRI bir katmandır; pasif oranı yükseltmek Reader'ın veto
 *   kapısıdır ve o kilit sessizce delinmez.
 */
import { kazanilmisMi } from '../user/item/kazanim';
import { paraBirimiMi } from '../sk-cekirdek/para.rules';
import { KALIBRASYON_BASAMAKLARI, SEFER_PENCERELERI } from './sefer.icerik';

// ─── Tavanlar ────────────────────────────────────────────────────────────────

/**
 * Seferin en uzun penceresi. Pasifin bugünkü tavanıyla (`MAX_OFFLINE_HOURS`,
 * `tycoon.service.ts`) BİLEREK aynı sayıdır: hat tavanı BÜYÜTMEZ.
 * Nöbet (yasa S4) iki sayının eşitliğini o dosyanın metninden ölçer.
 */
export const SEFER_TAVAN_SAAT = 12;

/** Çarpan tavanları — hepsi yüz tabanlı (100 = ×1,00). */
export const KADEME_YUZ_TAVAN = 500;
export const SERI_YUZ_TAVAN = 300;
export const SIRALAMA_YUZ_TAVAN = 300;

/** Yüz tabanının bölücüsü: üç çarpan çarpıldığı için 100³. */
export const YUZ_BOLEN = 1_000_000;

// ─── Kademe (relic tier) ─────────────────────────────────────────────────────

/**
 * Kademe sınırları `refinement.service.ts` ile AYNI olmak ZORUNDADIR
 * (STANDARD_MAX = 10 · PARAGON_MAX = 1010 · ANCIENT_MAX = 11010). Oradan
 * import EDİLMEZ, çünkü o modül `prisma`yı ve dört servisi birden çeker; saf
 * kalmanın bedeli sayının İKİ YERDE durmasıdır ve bu, mutasyonun yeşil kalma
 * sebeplerinden biridir ([[feedback_mutasyon_yesil_kalirsa]]).
 * ⇒ Nöbet (yasa S4b) iki kaynağı DEĞERLE bağlar: refinement kaynağından üç
 *   sayıyı okur ve buradakilerle karşılaştırır. Biri kayarsa süit kırmızı yanar.
 */
export const KADEME_ESIKLERI = {
  STANDARD_MAX: 10,
  PARAGON_MAX: 1010,
  ANCIENT_MAX: 11010,
} as const;

export type SeferKademesi = 'STANDARD' | 'PARAGON' | 'ANCIENT' | 'PRIMAL_ANCIENT';

export function kademeAdi(level: number): SeferKademesi {
  if (!Number.isInteger(level) || level < 0) {
    throw new Error('sefer.kademe: level tam sayı ve ≥ 0 olmalı');
  }
  if (level < KADEME_ESIKLERI.STANDARD_MAX) return 'STANDARD';
  if (level < KADEME_ESIKLERI.PARAGON_MAX) return 'PARAGON';
  if (level < KADEME_ESIKLERI.ANCIENT_MAX) return 'ANCIENT';
  return 'PRIMAL_ANCIENT';
}

/**
 * Kademe çarpanı. Kademe YALNIZ kazanımla yükselir: ya LFA drop'u ya sıralama
 * ödülü ya Quantum Reforge (%100 garantili yol). Satın alınan seviye yoktur.
 */
export function kademeYuzu(level: number): number {
  switch (kademeAdi(level)) {
    case 'STANDARD':
      return 100;
    case 'PARAGON':
      return 200;
    case 'ANCIENT':
      return 300;
    case 'PRIMAL_ANCIENT':
      return KADEME_YUZ_TAVAN; // 500
  }
}

// ─── Sıralama ────────────────────────────────────────────────────────────────

/**
 * Sıralama çarpanı. Dilimler `lfa-leaderboard-reward.worker.ts#REWARD_TABLE`
 * ile AYNI kesiklere sahiptir (1 · 2-3 · 4-10 · 11-25 · 26-100): oyuncunun
 * ödül aldığı yerle çarpan aldığı yer aynı olmalı, yoksa ekran iki farklı
 * "sıralama" öğretir.
 *
 * Sırasız oyuncu ×1,00 alır — CEZA DEĞİL, taban. Sıralama bir kazanımdır,
 * yokluğu bir borç değildir.
 */
export function siralamaYuzu(rank: number | null): number {
  if (rank === null) return 100;
  if (!Number.isInteger(rank) || rank < 1) {
    throw new Error('sefer.siralama: rank null ya da ≥ 1 tam sayı olmalı');
  }
  if (rank === 1) return SIRALAMA_YUZ_TAVAN; // 300
  if (rank <= 3) return 250;
  if (rank <= 10) return 200;
  if (rank <= 25) return 150;
  if (rank <= 100) return 110;
  return 100;
}

// ─── Seri ────────────────────────────────────────────────────────────────────

/**
 * Seri çarpanı: gün başına +0,10, tavan ×3,00 (20. günde dolar).
 * `currentStreak` GÜN sayar (`mission.progress.service.ts#recordActivity`,
 * gün geçişinde +1). Telafi jetonu / dondurma YOKTUR: pencere bir kez açılır.
 */
export function seriYuzu(gun: number): number {
  if (!Number.isInteger(gun) || gun < 0) {
    throw new Error('sefer.seri: gün tam sayı ve ≥ 0 olmalı');
  }
  return Math.min(100 + gun * 10, SERI_YUZ_TAVAN);
}

// ─── Kapı: yalnız kazanılmış parça sefere girer ──────────────────────────────

/**
 * 🔴 HATTIN ANA KAPISI. Yeni bir kafes İCAT EDİLMEZ — mühürlü tek kaynak
 * `kazanim.ts#kazanilmisMi` çağrılır (`EARNED_*`). Satın alınmış parça sefere
 * girseydi pasif gelir bir pay-to-win kapısına dönerdi.
 *
 * FAIL-CLOSED: sözlük dışı / boş iz `false` döner — tanımadığımız bir izi
 * "kazanılmış" saymak, kanıt uydurmaktır.
 */
export function seferEUygunMu(acquisition: string): boolean {
  if (typeof acquisition !== 'string' || acquisition.length === 0) return false;
  return kazanilmisMi(acquisition);
}

/** Yol yalnız teçhizat alır — reddin sebebi (KARAR 125; Blok 410). */
export type SeferNesneRedi = 'SEFER_TUKETILIR' | 'SEFER_TECHIZAT_DEGIL';

/**
 * Sefere aday nesnenin türü — kazanım izinden AYRI sorulur. `null` = teçhizat, yola çıkabilir.
 *
 * FAIL-CLOSED İZİN LİSTESİ (Blok 410c; ölçüm 416 D-1/D-2): teçhizat = bir OYUNA bağlı eşya — kuşanma yolunun
 * kendi koşulu (`equipUserItem` `item: { game: { slug } }`). Statik kod listesi değil: `ALL_BASE_EQUIPMENT_CODES`
 * abonelik paketidir; relic'leri ve kademeli drop havuzunun tamamını (bütün aktif oyun eşyası) taşımaz.
 *   · para birimi (`paraBirimiMi`: GOLD · H2O) BAYRAKTAN BAĞIMSIZ tüketilir — iki tohum GOLD'un `consumable`ını
 *     çelişik yazar ve `migrate-items` GOLD'a oyun da verir
 *   · `consumable` → tüketilir (KARAR 125)
 *   · oyunu olmayan her şey (SK kozmetiği · SK klavye/Master · coin · yarın eklenecek bir tür) teçhizat değildir;
 *     kozmetiğin `level`i seri sayacıdır, sefer kademesini şişirirdi
 */
export function seferNesneRedi(item: {
  itemCode: string;
  consumable: boolean;
  gameId: string | null;
}): SeferNesneRedi | null {
  if (paraBirimiMi(item.itemCode) || item.consumable) return 'SEFER_TUKETILIR';
  if (!item.gameId) return 'SEFER_TECHIZAT_DEGIL';
  return null;
}

/**
 * Kazanılan ile satın alınan AYNI görsel dili PAYLAŞMAZ. `brandGold` bu depoda
 * yalnız KAZANILANA ayrılmış aksandır (`HeaderView.swift`in kendi notu:
 * *"brandGold YALNIZ KAZANILANA ayrılmış aksandır"*); satın alınan nötr kalır.
 */
export type RozetToken = 'brandGold' | 'brandMuted';

export function rozetTokeni(acquisition: string): RozetToken {
  return seferEUygunMu(acquisition) ? 'brandGold' : 'brandMuted';
}

// ─── Pencere ve slot açılışı ─────────────────────────────────────────────────

/** Seri gününe açık pencereler (saat). Para ile açılan pencere YOKTUR. */
export function acikPencereler(seriGun: number): number[] {
  if (!Number.isInteger(seriGun) || seriGun < 0) {
    throw new Error('sefer.pencere: gün tam sayı ve ≥ 0 olmalı');
  }
  return SEFER_PENCERELERI.filter(p => seriGun >= p.acilisSeriGunu).map(p => p.saat);
}

export function pencereAcikMi(saat: number, seriGun: number): boolean {
  return acikPencereler(seriGun).includes(saat);
}

export interface SlotGirdisi {
  readonly seriGun: number;
  /** Oyuncunun bugüne kadarki EN İYİ günlük sıralaması (null = hiç girmedi). */
  readonly enIyiSiralama: number | null;
  readonly kalibrasyonBasamagi: number;
}

/** Açık slot sayısı (0-3). Satın alınabilen slot YOKTUR. */
export function slotSayisi(g: SlotGirdisi): number {
  let n = 0;
  if (g.seriGun >= 1) n += 1;
  if (g.enIyiSiralama !== null && g.enIyiSiralama <= 25) n += 1;
  if (g.kalibrasyonBasamagi >= 2) n += 1;
  return n;
}

// ─── Kalibrasyon: sayaç, zamanlayıcı değil ───────────────────────────────────

/**
 * Sayacı NE ilerletir. Bu fonksiyon hattın satılamazlık kanıtıdır: tek `true`
 * dalı `ZINCIR`dir. GOLD · nakit · beklemek sayacı KISALTMAZ.
 */
export type KalibrasyonKaynagi = 'ZINCIR' | 'GOLD' | 'CASH' | 'BEKLEME';

export function sayaciIlerletirMi(kaynak: KalibrasyonKaynagi): boolean {
  return kaynak === 'ZINCIR';
}

export function kalibrasyonBasamagiBilgisi(basamak: number) {
  const b = KALIBRASYON_BASAMAKLARI.find(k => k.basamak === basamak);
  if (!b) throw new Error(`sefer.kalibrasyon: bilinmeyen basamak ${basamak}`);
  return b;
}

/** Basamaktaki saatlik temel oran (P1X/saat). */
export function temelSaatlik(kalibrasyonBasamagi: number): number {
  return kalibrasyonBasamagiBilgisi(kalibrasyonBasamagi).saatlikP1x;
}

/** Sayaç doldu mu — hedef zincir sayısına ULAŞILDIĞINDA, bir dakika önce değil. */
export function kalibrasyonTamamMi(atilanZincir: number, basamak: number): boolean {
  const hedef = kalibrasyonBasamagiBilgisi(basamak).zincirHedefi;
  if (!Number.isInteger(atilanZincir) || atilanZincir < 0) return false;
  return atilanZincir >= hedef;
}

// ─── Getiri ──────────────────────────────────────────────────────────────────

export interface SeferGirdisi {
  readonly saat: number;
  /** Yollanan parçanın seviyesi (`UserItem.level`). */
  readonly itemLevel: number;
  /** Günlük tablodaki sırası (null = sırasız). */
  readonly siralama: number | null;
  readonly seriGun: number;
  readonly kalibrasyonBasamagi: number;
}

/**
 * KIRILIM EKRANA AYNEN BASILIR. Üç kazanılmış girdinin üçü de burada AYRI
 * alanlardır; ekran toplamı değil, toplamın NEREDEN geldiğini gösterir. Bir
 * sayının kaynağını göstermemek Authenticity yasa-1'in sınırında durmaktır
 * (`tycoon.service.ts#RATE_META`nın kendi gerekçesi).
 */
export interface SeferKirilimi {
  readonly temelSaatlikP1x: number;
  readonly saat: number;
  readonly kademe: SeferKademesi;
  readonly kademeYuz: number;
  readonly seriYuz: number;
  readonly siralamaYuz: number;
  /** Tek `Math.floor` burada uygulanır. */
  readonly toplamP1x: number;
}

export function seferGetirisi(g: SeferGirdisi): SeferKirilimi {
  if (!Number.isInteger(g.saat) || g.saat <= 0 || g.saat > SEFER_TAVAN_SAAT) {
    throw new Error(`sefer.getiri: saat 1..${SEFER_TAVAN_SAAT} aralığında olmalı`);
  }
  if (!pencereAcikMi(g.saat, g.seriGun)) {
    throw new Error('sefer.getiri: bu pencere bu seri gününde açık değil');
  }

  const taban = temelSaatlik(g.kalibrasyonBasamagi);
  const kYuz = kademeYuzu(g.itemLevel);
  const sYuz = seriYuzu(g.seriGun);
  const rYuz = siralamaYuzu(g.siralama);

  // TEK YUVARLAMA: bütün çarpımlar tam sayı, bölme ve floor en sonda.
  const toplamP1x = Math.floor((taban * g.saat * kYuz * sYuz * rYuz) / YUZ_BOLEN);

  return {
    temelSaatlikP1x: taban,
    saat: g.saat,
    kademe: kademeAdi(g.itemLevel),
    kademeYuz: kYuz,
    seriYuz: sYuz,
    siralamaYuz: rYuz,
    toplamP1x,
  };
}

/**
 * Aritmetiğin en büyük ARA çarpımı. Nöbet (yasa S6b) bunun
 * `Number.MAX_SAFE_INTEGER` altında kaldığını sınar: bir tavan büyütülürse
 * çarpım sessizce hassasiyet kaybeder ve para YARATIR/YOK EDER.
 */
export function enBuyukAraCarpim(): number {
  const enBuyukTaban = Math.max(...KALIBRASYON_BASAMAKLARI.map(k => k.saatlikP1x));
  return (
    enBuyukTaban * SEFER_TAVAN_SAAT * KADEME_YUZ_TAVAN * SERI_YUZ_TAVAN * SIRALAMA_YUZ_TAVAN
  );
}

/**
 * Mutlak dönüş anı. GERİ SAYIM ÜRETİLMEZ: ekran "kalan 03:12" değil "DÖNÜŞ
 * 21:40" yazar. Sebep iki katlıdır — (1) geri sayan sayaç üretilmiş aciliyettir
 * ve bu depoda yasaktır, (2) saniyede yeniden çizen bir sayaç ölçülmemiş bir
 * kare maliyetidir.
 */
export function donusZamani(baslangic: Date, saat: number): Date {
  if (!Number.isInteger(saat) || saat <= 0 || saat > SEFER_TAVAN_SAAT) {
    throw new Error(`sefer.donus: saat 1..${SEFER_TAVAN_SAAT} aralığında olmalı`);
  }
  return new Date(baslangic.getTime() + saat * 60 * 60 * 1000);
}

/** Sefer döndü mü — saat okuması DIŞARIDAN gelir, test edilebilirlik için. */
export function donduMu(baslangic: Date, saat: number, simdi: Date): boolean {
  return simdi.getTime() >= donusZamani(baslangic, saat).getTime();
}
