/**
 * ENVANTER HARİTASI — SAF KURULUM.
 *
 * Ölçülmüş gerçekleri alır, kartları kurar. **prisma / redis / bayrak servisi
 * İMPORT ETMEZ** ve bu bir üslup tercihi değil bir KANIT şartıdır: bir kararı
 * DB'nin arkasına koymak, mutasyonu "seed eksik" gürültüsünün altında saklar
 * ([[feedback_vakum_basari]]). Karar saf tarafta durursa mutasyon KENDİ testini
 * kırar. Sorguları atan ince kabuk: `envanter-haritasi.service.ts`.
 *
 * ⚠ SAHİP OLUNMAYAN GİZLENMEZ. Katalog 0. günden görünür ve öyle KALIR:
 * katalogu gizlemek "zorluk gizlenemez" hükmünü çiğner
 * ([[user_zorluk_gece_bekcisi]]). Kazanılan şey EKRAN değil HÜCREdir.
 */

import { kazanilmisMi } from './kazanim';
import {
  HARITA_METINLERI,
  HaritaBaglami,
  ItemGercegi,
  KanalSatiri,
  kanallariCoz,
  yalnizOdemeMi,
  yolsuzMu,
} from './kanal-haritasi';

/** Katalogdan okunan item gerçeği + kartın gösterdiği künye. */
export interface KatalogItem extends ItemGercegi {
  id: string;
  name: string;
  imageUrl: string;
}

/** Oyuncunun elindeki satırın haritaya giren KISMI. */
export interface SahipSatiri {
  itemId: string;
  quantity: number;
  acquisition: string;
  sourceLabel: string | null;
  /** 22.1 — oyuncunun kozmetik varyant seçimi; `null`/yok = base görünüm. */
  cosmeticVariant?: string | null;
  /** Coin satırında adet (taban birim, 1 coin = 10⁸); genel satırda `null`/yok. */
  quantityE8?: bigint | null;
}

/** Kartın boş/eksik hâli — hangi dürüst cümle basılacak. */
export type BosDurum = 'YOK' | 'YOLSUZ' | 'YALNIZ_ODEME' | 'KOKENSIZ';

export interface HaritaKarti {
  itemId: string;
  itemCode: string;
  name: string;
  imageUrl: string;
  sahip: boolean;
  adet: number;
  /**
   * COİN KARTI (Server COIN dilimi, 2026-10-02): elde tutulan coin adedi, E8
   * tamsayı METNİ ("50000000" = 0,5). Yalnız sahip olunan coin kartında var;
   * coin kartında `adet` 0'dır (DB kilidi) — adet buradan okunur.
   */
  adetE8?: string;
  /** Sahip olunan kopyanın izi — sahip değilse `null`. */
  acquisition: string | null;
  /** Rozetin altındaki satır — sunucunun ürettiği köken etiketi. */
  sourceLabel: string | null;
  /** Sahip olunan kopyanın kozmetik varyantı — sahip değilse ya da base görünümse `null`. */
  cosmeticVariant: string | null;
  /** brandGold kanıt rozeti basılır mı (YALNIZ `EARNED_*`). */
  kanitRozeti: boolean;
  /** Bugün açık kanallar — kazanım önce (brandGold), ödeme sonda (nötr). */
  kanallar: KanalSatiri[];
  bosDurum: BosDurum;
}

/**
 * Kartları kurar.
 *
 * Rozet kararı `kazanilmisMi` ile TEK kaynaktan gelir; burada ikinci bir
 * `startsWith('EARNED')` YAZILMAZ — kural iki yerde durursa mutasyon yeşil
 * kalır ([[feedback_mutasyon_yesil_kalirsa]]).
 */
export function haritaKur(
  katalog: readonly KatalogItem[],
  sahipSatirlari: readonly SahipSatiri[],
  ctx: HaritaBaglami,
): HaritaKarti[] {
  /** itemId → tek satıra indirgenmiş sahiplik (aynı item farklı level'larda olabilir). */
  const sahiplik = new Map<string, SahipSatiri>();
  for (const satir of sahipSatirlari) {
    const mevcut = sahiplik.get(satir.itemId);
    if (!mevcut) {
      sahiplik.set(satir.itemId, { ...satir });
      continue;
    }
    mevcut.quantity += satir.quantity;
    if (satir.quantityE8 != null) mevcut.quantityE8 = (mevcut.quantityE8 ?? 0n) + satir.quantityE8;
    // KANIT MERDİVENİ: birden çok kopya varsa kartta EN GÜÇLÜ iz durur.
    // Satın alınmış ikinci bir kopya, kazanılmış birincinin izini SİLMEZ
    // (`kazanim.ts` çökme kuralının kart tarafındaki aynası).
    if (!kazanilmisMi(mevcut.acquisition) && kazanilmisMi(satir.acquisition)) {
      mevcut.acquisition = satir.acquisition;
      mevcut.sourceLabel = satir.sourceLabel;
    }
  }

  return katalog.map(item => {
    const kanallar = kanallariCoz(item, ctx);
    const sahiplikSatiri = sahiplik.get(item.id);
    // Coin satırında adet E8'dedir (`quantity` 0); E8 > 0 coin de sahip olunandır.
    const sahip =
      sahiplikSatiri !== undefined && (sahiplikSatiri.quantity > 0 || (sahiplikSatiri.quantityE8 ?? 0n) > 0n);
    const acquisition = sahip && sahiplikSatiri ? sahiplikSatiri.acquisition : null;
    const sourceLabel = sahip && sahiplikSatiri ? sahiplikSatiri.sourceLabel : null;
    const kanitRozeti = acquisition !== null && kazanilmisMi(acquisition);

    let bosDurum: BosDurum = 'YOK';
    if (sahip) {
      // Sahip olunan kopyada kartın söyleyeceği şey KÖKENDİR. İz `UNKNOWN`sa
      // uydurulmaz: kart kayıtsızlığı AÇIKÇA söyler.
      if (!kanitRozeti && !sourceLabel) bosDurum = 'KOKENSIZ';
    } else if (yolsuzMu(kanallar)) {
      bosDurum = 'YOLSUZ';
    } else if (yalnizOdemeMi(kanallar)) {
      bosDurum = 'YALNIZ_ODEME';
    }

    return {
      itemId: item.id,
      itemCode: item.itemCode,
      name: item.name,
      imageUrl: item.imageUrl,
      sahip,
      adet: sahip && sahiplikSatiri ? sahiplikSatiri.quantity : 0,
      ...(sahip && sahiplikSatiri?.quantityE8 != null ? { adetE8: sahiplikSatiri.quantityE8.toString() } : {}),
      acquisition,
      sourceLabel,
      cosmeticVariant: sahip && sahiplikSatiri ? (sahiplikSatiri.cosmeticVariant ?? null) : null,
      kanitRozeti,
      kanallar,
      bosDurum,
    };
  });
}

/** Boş durumun oyuncuya gidecek metni — `HARITA_METINLERI`nin tek kapısı. */
export function bosDurumMetni(
  durum: BosDurum,
  dil: 'en' | 'tr',
): { ad: string; satir: string } | null {
  switch (durum) {
    case 'YOLSUZ':
      return HARITA_METINLERI.yolsuz[dil];
    case 'YALNIZ_ODEME':
      return HARITA_METINLERI.yalnizOdeme[dil];
    case 'KOKENSIZ':
      return HARITA_METINLERI.kokensiz[dil];
    case 'YOK':
      return null;
  }
}

/**
 * `[{ itemCode, quantity, level }]` biçimli ödül JSON'larından KOD kümesi.
 *
 * ⚠ `as` ile TİP DARALTILMAZ — cast denetlemez, SUSTURUR
 * ([[feedback_cast_iddiadir]]). JSON kolonu bir DIŞ GİRDİdir: şekli bozuk satır
 * sessizce atlanır, kümeye `undefined` sızmaz. Bozuk bir satır yüzünden harita
 * patlamamalı; ama bozuk bir satır bir KANAL da doğurmamalı.
 */
export function odulKodlari(jsonlar: readonly unknown[]): ReadonlySet<string> {
  const kume = new Set<string>();
  for (const ham of jsonlar) {
    if (!Array.isArray(ham)) continue;
    for (const satir of ham) {
      if (typeof satir !== 'object' || satir === null) continue;
      if (!('itemCode' in satir)) continue;
      const kod: unknown = satir.itemCode;
      if (typeof kod === 'string' && kod.length > 0) kume.add(kod);
    }
  }
  return kume;
}
