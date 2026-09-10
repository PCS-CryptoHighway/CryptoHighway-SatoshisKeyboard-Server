/**
 * ═══ SEYİRCİ KAPISI — görünürlük KAZANILIR, satılmaz ════════════════════════
 *
 * Bu dosyada SAF fonksiyonlar durur: kapı kuralı, ton kuralı ve DTO süzgeci.
 * Saf olmaları kasıtlıdır — kural DB'ye gömülürse mutasyonla sınanamaz ve
 * "nöbet var" demek "kural çivilendi" demek olmaz.
 *
 * ═══ KAPI TEK CÜMLE ═════════════════════════════════════════════════════════
 * Bir oyuncunun vitrini, o oyuncu CANLI bir dönem tahtasında sıralı yüzün
 * içinde DURUYORSA izleyiciye açılır. Başka hiçbir yol yoktur: para yok,
 * abonelik yok, slot yok, arkadaşlık yok.
 *
 * ⚠ SIRA POSTGRES'TEN OKUNUR (`leaderboard.service.ts:lfaSira`), ödül
 *   worker'ının Redis ZSET'inden DEĞİL. Worker lexicografik okur; iki farklı
 *   sıra kaynağı iki farklı gerçek anlatır ve bu depoda o kusurun adı vardır
 *   (ikiz ekran). Kapı listeyle AYNI anahtarı kullanır.
 *
 * ═══ 100 SAYISI UYDURMA DEĞİL ═══════════════════════════════════════════════
 * `src/workers/lfa-leaderboard-reward.worker.ts` → `REWARD_TABLE` son kademesi
 * `rankEnd: 100`, dağıtım döngüsü `Math.min(rankedUserIds.length, 100)`.
 * Oyunun BUGÜN "sıralı" saydığı dilim budur; yeni bir eşik İCAT EDİLMEDİ.
 * ⚠ Küçük nüfusta kapı GENİŞTİR, nüfus büyüdükçe kendiliğinden daralır. Bu
 *   sahte kıtlık değildir: kural ilan edilmiştir, geri sayımı yoktur ve
 *   satın alınamaz. (Canlı nüfus dağılımı bu depodan ÖLÇÜLEMEDİ — "gün 1'de
 *   %X oyuncu geçer" cümlesi bilerek KURULMADI.)
 */

import { kazanilmisMi } from '../../user/item/kazanim';
import { MUHURLER, YALDIZ_MUHRU } from './seyirci.icerik';

/** Ödüllü/sıralı dilim. Kaynak: lfa-leaderboard-reward.worker REWARD_TABLE. */
export const SEYIRCI_DILIMI = 100;

export type DonemTipi = 'DAILY' | 'WEEKLY' | 'MONTHLY';

/**
 * Dönem gücü — EŞİT sırada hangi duruş daha ağır basar. Aylık tahtada 7.
 * olmak, günlük tahtada 7. olmaktan zordur; eşitlikte UZUN dönem kazanır.
 * (Sıra farkı varsa dönem hiç konuşmaz: küçük sıra her zaman kazanır.)
 */
const DONEM_AGIRLIGI: Record<DonemTipi, number> = {
  MONTHLY: 3,
  WEEKLY: 2,
  DAILY: 1,
};

export interface SiraGirdisi {
  periodType: DonemTipi;
  /** `lfaSira` sonucu; oyuncu o tahtada YOKSA null (uydurma sıra yok). */
  rank: number | null;
}

export interface Durus {
  periodType: DonemTipi;
  rank: number;
}

export interface SeyirciDurumu {
  witnessed: boolean;
  /** Vitrin NİYE açık — şeffaflık: kapı gizli değil, ilan edilmiş. */
  standing: Durus | null;
}

/**
 * KAPI. Girdisi YALNIZ sıralardır — bilerek. Fonksiyona Gold, VIP kademesi,
 * slot bonusu ya da abonelik verilecek bir yer YOKTUR; görünürlüğü satın
 * alınabilir yapmak için önce bu imzayı değiştirmek gerekir ve nöbet tam
 * orada durur.
 */
export function seyirciKapisi(siralar: readonly SiraGirdisi[]): SeyirciDurumu {
  let enIyi: Durus | null = null;
  for (const s of siralar) {
    if (s.rank === null || !Number.isFinite(s.rank)) continue;
    if (s.rank < 1 || s.rank > SEYIRCI_DILIMI) continue;
    if (
      enIyi === null ||
      s.rank < enIyi.rank ||
      (s.rank === enIyi.rank &&
        DONEM_AGIRLIGI[s.periodType] > DONEM_AGIRLIGI[enIyi.periodType])
    ) {
      enIyi = { periodType: s.periodType, rank: s.rank };
    }
  }
  return { witnessed: enIyi !== null, standing: enIyi };
}

// ═══ GÖRSEL DİL — KAZANILAN ile SATIN ALINAN aynı dili KONUŞAMAZ ════════════

/**
 * Ton token'ı. `brandGold` (iOS `Color.brandGold`) YALNIZ kanıt taşır;
 * satın alınmış / bilinmeyen kökenli her şey `brandMuted` (iOS
 * `Color.brandMuted`) ile NÖTR durur.
 *
 * ⚠ TONU SUNUCU SÖYLER, istemci SEÇMEZ. Bu kasıtlıdır: kural iki yerde
 *   dururken (biri sunucuda biri SwiftUI'da) yanlış tarafın altına kayması
 *   bu deponun kayıtlı kusur sınıfıdır — ve o hâlde mutasyon yeşil kalır.
 */
export type Ton = 'brandGold' | 'brandMuted';

/** Çerçeve tonu — kaynağı `kazanim.ts` sözlüğüdür, ikinci bir liste YOK. */
export function vitrinTonu(acquisition: string): Ton {
  return kazanilmisMi(acquisition) ? 'brandGold' : 'brandMuted';
}

export interface Muhur {
  code: string;
  en: string;
  tr: string;
}

/** Köken mührü — yalnız KAZANILMIŞ izler mühür basar (UNKNOWN rozet basmaz). */
export function kokenMuhru(acquisition: string): Muhur | null {
  if (!kazanilmisMi(acquisition)) return null;
  const t = MUHURLER.find(m => m.acquisition === acquisition);
  return t ? { code: t.acquisition, en: t.en, tr: t.tr } : null;
}

export interface Yaldiz {
  en: string;
  tr: string;
  tone: Ton;
}

/**
 * YALDIZ item'ın kökeninden BAĞIMSIZDIR ve bu bir kusur değil bir hükümdür:
 * `identity-mastery.service.ts` yaldızı SATIN ALINAMAZ ilan eder — yaldız
 * KULLANIMLA gelir. Gold'la alınmış bir kostüm 25 zincir boyunca TAKILIYKEN
 * yaldızlanabilir; o hâlde ÇERÇEVE nötr kalır (parça satın alınmıştır) ama
 * YALDIZ altındır (aşınma kazanılmıştır). İki kanal ayrı boyanır.
 */
export function yaldizMuhru(gildedAt: Date | string | null | undefined): Yaldiz | null {
  if (!gildedAt) return null;
  return { en: YALDIZ_MUHRU.en, tr: YALDIZ_MUHRU.tr, tone: 'brandGold' };
}

// ═══ DTO SÜZGECİ — beyaz liste, kara liste DEĞİL ════════════════════════════

/**
 * Süzgecin girdisi BİLEREK geniş yazılır (`unknown` ekstra alanlar): gerçek
 * Prisma satırı `quantity` · `itemId` · `userId` · `id` taşır ve kusur tam
 * olarak "DTO'yu aynen dökmek"tir. Çıktı ise SAYILI alandır; yeni bir alan
 * eklemek için bu tipi ve nöbeti AYNI ANDA değiştirmek gerekir.
 *
 * ⚠ ENVANTER MİKTARI (`quantity`) ASLA çıkmaz: kaç tane tuttuğu, kimliği
 *   doğrulanmış bir izleyiciye bile SAYILABİLİR olmamalıdır. Ham iç anahtar
 *   (`id`/`itemId`/`userId`), bakiye ve e-posta da ASLA.
 */
export interface HamRelic {
  name: string;
  imageUrl: string | null;
  level: number;
  acquisition: string;
  gildedAt: Date | string | null;
  [ekstra: string]: unknown;
}

export interface PublicRelic {
  name: string;
  imageUrl: string;
  level: number;
  tone: Ton;
  seal: Muhur | null;
  gild: Yaldiz | null;
}

/** TEK süzgeç. Servis satırı elle çizmez — çizerse beyaz liste anlamsızlaşır. */
export function vitrinKalemi(ham: HamRelic): PublicRelic {
  return {
    name: ham.name,
    imageUrl: ham.imageUrl ?? '',
    level: ham.level,
    tone: vitrinTonu(ham.acquisition),
    seal: kokenMuhru(ham.acquisition),
    gild: yaldizMuhru(ham.gildedAt),
  };
}

/** Çıktıdaki İZİNLİ anahtarlar — nöbet bu listeyi süzgeçten TÜRETİR. */
export const RELIC_IZINLI_ALANLAR: readonly string[] = ['gild', 'imageUrl', 'level', 'name', 'seal', 'tone'];
