/**
 * ═══ SEYİRCİ ZARFI — istemciye giden TEK şekil (saf) ════════════════════════
 *
 * Zarf burada, SAF olarak kurulur; servis yalnız satırları getirir. Sebep:
 * "hangi alan dışarı çıkıyor" sorusu bir DB'ye bağlı olmadan sınanabilmeli —
 * aksi hâlde nöbet ancak canlı bir veritabanıyla konuşabilir ve pratikte
 * koşmaz.
 *
 * ⚠ ZARFTA OLMAYANLAR (ve niye): envanter miktarı · ham iç anahtar (id/itemId/
 *   userId) · bakiye · e-posta · cihaz/oturum bilgisi. Bunlar bir vitrinin
 *   ANLATTIĞI şey değildir; bir izleyicinin sayabileceği şey olmamalıdır.
 */

import { IDENTITY_SETS, unvanHesapla } from '../../leaderboard/leaderboard.service';
import { metinCifti } from './seyirci.icerik';
import { PublicRelic, SeyirciDurumu, Ton, vitrinTonu } from './seyirci.kapi';

/**
 * UNVAN/HAT TONU — altın YALNIZ kanıt taşır. Kural `vitrinTonu` ile AYNI
 * kaynaktan konuşur: kazanılmamış her iz nötrdür (`kazanim.ts` sözlüğü).
 */
export const unvanTonu = (earned: boolean): Ton =>
  earned ? 'brandGold' : vitrinTonu('UNKNOWN');

export interface HatDurumu {
  title: string;
  /** Beşin BEŞİ DE kazanılmışsa true (kural: `unvanHesapla`). */
  earned: boolean;
  tone: Ton;
}

/**
 * TAMAMLANAN HATLAR — kural KOPYALANMAZ, `unvanHesapla` ÇAĞRILIR.
 *
 * Hile değil disiplin: her set için sahiplik kümesi O SETİN kodlarına
 * daraltılır, böylece kanonik fonksiyon yalnız o seti tamamlayabilir. Tamamlık
 * ve "beşin beşi de kazanılmış mı" kuralları TEK YERDE (`leaderboard.service`)
 * kalır; oraya bir mutasyon düşerse BURASI da kırmızı yanar.
 */
export function tamamlananHatlar(
  sahip: ReadonlySet<string>,
  kazanilan: ReadonlySet<string>,
): HatDurumu[] {
  const hatlar: HatDurumu[] = [];
  for (const set of IDENTITY_SETS) {
    const dar = new Set([...sahip].filter(c => set.codes.includes(c)));
    const h = unvanHesapla(dar, kazanilan);
    if (h && h.title === set.title) {
      hatlar.push({
        title: h.title,
        earned: h.earned,
        // Unvan SATIN ALINABİLİR bir kostüm setinden de doğabilir; altın
        // YALNIZ beşi de kazanılmışsa yanar (PK-doktrin-19'un görsel karşılığı).
        tone: unvanTonu(h.earned),
      });
    }
  }
  return hatlar;
}

export interface SeyirciOyuncu {
  username: string;
  name: string | null;
  avatarUrl: string;
}

export interface MetinCifti {
  en: string;
  tr: string | null;
}

export interface SeyirciZarfi {
  state: 'WITNESSED' | 'UNWITNESSED';
  witnessed: boolean;
  /** İzleyen kişi vitrinin SAHİBİ mi — sahibe gerçeği söyleyen zarf farklıdır. */
  viewerIsOwner: boolean;
  /** Vitrin NİYE açık: hangi tahtada kaçıncı. Kapalıysa null. */
  standing: SeyirciDurumu['standing'];
  player: SeyirciOyuncu;
  title: HatDurumu | null;
  lines: HatDurumu[];
  relics: PublicRelic[];
  copy: {
    heading: MetinCifti;
    body: MetinCifti;
    mantra: MetinCifti;
    legend: MetinCifti;
  };
}

export interface ZarfGirdisi {
  durum: SeyirciDurumu;
  viewerIsOwner: boolean;
  player: SeyirciOyuncu;
  relics: PublicRelic[];
  lines: HatDurumu[];
}

/**
 * ZARFI KUR.
 *
 * ① Vitrin GÖRÜLMEMİŞSE (`witnessed=false`) relic ve hat listesi BOŞ döner —
 *    "gizlenmiş" değil, HENÜZ AÇILMAMIŞ. Kural zarfın içinde yazılıdır
 *    (`copy.body`), geri sayımı yoktur ve satın alınamaz.
 * ② SAHİP kendi vitrinini HER ZAMAN görür, ama durumu DÜRÜST okur: kapalıysa
 *    "bugün bir ayna" der. Sahibe yalan söyleyen bir zarf, bu deponun 1.
 *    basamağıdır (sessiz kayıp) — bugün oyuncu görünmeyen bir rafa raf ekliyor.
 */
export function seyirciZarfi(g: ZarfGirdisi): SeyirciZarfi {
  const acik = g.durum.witnessed;
  const gorunur = acik || g.viewerIsOwner;

  const heading = acik
    ? metinCifti('witness.title')
    : g.viewerIsOwner
      ? metinCifti('witness.title')
      : metinCifti('unwitnessed.title');

  const body = acik
    ? metinCifti('witness.subtitle')
    : g.viewerIsOwner
      ? metinCifti('owner.mirror')
      : metinCifti('unwitnessed.body');

  const relics = gorunur ? g.relics : [];
  return {
    state: acik ? 'WITNESSED' : 'UNWITNESSED',
    witnessed: acik,
    viewerIsOwner: g.viewerIsOwner,
    standing: g.durum.standing,
    player: g.player,
    title: gorunur ? (g.lines[0] ?? null) : null,
    lines: gorunur ? g.lines : [],
    relics,
    copy: {
      heading,
      body,
      // Mantra bir DAMGADIR — EN kalır, çevrilmez.
      mantra: acik ? metinCifti('mantra.eyes') : metinCifti('mantra.mirror'),
      legend: relics.length ? metinCifti('seals.legend') : metinCifti('relics.empty'),
    },
  };
}

/** Zarfın İZİNLİ üst-düzey anahtarları — nöbet bunu zarftan TÜRETİR. */
export const ZARF_IZINLI_ALANLAR: readonly string[] = [
  'copy',
  'lines',
  'player',
  'relics',
  'standing',
  'state',
  'title',
  'viewerIsOwner',
  'witnessed',
];

/** Oyuncu bloğunun İZİNLİ alanları — e-posta/bakiye/iç anahtar ASLA. */
export const OYUNCU_IZINLI_ALANLAR: readonly string[] = ['avatarUrl', 'name', 'username'];
