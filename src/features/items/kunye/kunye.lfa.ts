/**
 * LFA KÜNYESİ — `GET /users/:id/items/kunye/lfa` (KARAR 106 S3 · Blok 313)
 * ═══════════════════════════════════════════════════════════════════════════
 * Mimari 298 §5 S3 + §7 K4: Classic LFA kartının stat cümlesi istemcide
 * kurulmaz; Server künyesinin cümlesi (`DAL_KAYDI` şablonu) motorun okuduğu
 * sayıyla doldurulup tek uçtan verilir. İstemcide formül 0, OMEGATSU gibi
 * ayrıklık istemciye hiç gelmez; iOS/RN/web aynı cümleyi okur (D2 tek kaynak).
 *
 * KÜME (istemcide yazılmaz): `ITEM_BLUEPRINTS` anahtarı ∩ dalı LFA motorunda
 * (`src/features/lfa/`) olan kod. REFINE_MASTER (Reforge kapısı) ve KEYBOARD
 * (Terminal kaldıracı) blueprint taşır ama LFA motorunda dalı yoktur.
 *
 * SEVİYE = motorun okuyacağı seviye:
 *   · kuşanılı (`userItemEquipment` gameSlug 'lfa' — motorun kendi sorgusu,
 *     `lfa.service.ts` `getEquippedItemEffects`) → kuşanılı satırın seviyesi
 *   · sahip ama kuşanılmamış → sahip olunan (adet > 0) en yüksek kopya
 *     (KARAR 67 sahiplik kuralı, `pasif.sahiplik.ts` ile aynı soru)
 *   · sahip değil → `null`; `deger` de `null` (ZERO LAW: sayı uydurulmaz),
 *     cümle +0 kopyanın cümlesi (uyuyanı olanlarda uyuyan hâl)
 *
 * Ad / açıklama / resim DB `Item` satırından (KARAR 105: ad kaynağı Server
 * kataloğu); satır yoksa `null` — koddan ad üretilmez.
 */

import prisma from '../../../core/config/db';
import { cinsAd, hydrateRows } from '../../../core/i18n/content-hydrate';
import { ITEM_BLUEPRINTS } from '../item.blueprint';
import { blok1Derle } from './kunye.derle';
import { DAL_KAYDI } from './kunye.katalog';

/** Motorun kuşanım sorgusunun oyun anahtarı (`lfa.service.ts` `gameSlug: 'lfa'`). */
export const LFA_OYUN = 'lfa';

/** LFA motor dallarının yaşadığı klasör — `DAL_KAYDI.dosya` buna göre süzülür. */
const LFA_MOTOR_KLASORU = 'src/features/lfa/';

/** Blueprint sırasıyla: blueprint anahtarı ∩ LFA motor dalı. */
export const LFA_KUNYE_KODLARI: readonly string[] = Object.keys(ITEM_BLUEPRINTS).filter(kod =>
  DAL_KAYDI[kod]?.dosya.startsWith(LFA_MOTOR_KLASORU),
);

export interface LfaKunyeSatiri {
  itemCode: string;
  /** DB `Item.name` (cins ad kuralıyla); katalogda satır yoksa `null`. */
  name: string | null;
  description: string | null;
  imageUrl: string | null;
  /** Adedi > 0 bir kopya ya da LFA'da kuşanılı bir satır var. */
  sahip: boolean;
  /** Motorun okuyacağı seviye; sahip değilse `null`. */
  level: number | null;
  /** LFA yuvasında kuşanılı. */
  kusanili: boolean;
  /** `DOLU` bu seviyede etkili · `UYUYAN` dal var ama bu basamakta çıktısı yok. */
  hal: 'DOLU' | 'UYUYAN';
  /** Künye şablonu + motor değeri; iki dil her zaman birlikte. */
  cumle: { en: string; tr: string };
  /** Motorun bu seviyede OKUDUĞU sayı (`DAL_KAYDI.oku`); sahip değilse `null`. */
  deger: number | null;
}

export interface LfaKunyeGirdi {
  itemCode: string;
  katalog: { name: string; description: string; imageUrl: string } | null;
  sahip: boolean;
  level: number | null;
  kusanili: boolean;
}

/** SAF — tek satır. Cümle `blok1Derle`den (ikinci doldurucu yok). */
export function lfaKunyeSatiriDerle(g: LfaKunyeGirdi): LfaKunyeSatiri {
  const level = g.sahip ? (g.level ?? 0) : null;
  const b = blok1Derle({ itemCode: g.itemCode, level: level ?? 0, setKodu: null });
  return {
    itemCode: g.itemCode,
    name: g.katalog?.name ?? null,
    description: g.katalog?.description ?? null,
    imageUrl: g.katalog?.imageUrl ?? null,
    sahip: g.sahip,
    level,
    kusanili: g.kusanili,
    // LFA kodlarının hepsinin dalı var ⇒ SESSIZ doğmaz.
    hal: b.hal === 'DOLU' ? 'DOLU' : 'UYUYAN',
    cumle: { en: b.cumleEN ?? '', tr: b.cumleTR ?? '' },
    deger: level === null ? null : b.deger,
  };
}

/** DB — oyuncunun LFA künyesi, `LFA_KUNYE_KODLARI` sırasıyla, kod başına tek satır. */
export async function lfaKunyeSatirlari(userId: string, locale?: string): Promise<LfaKunyeSatiri[]> {
  const kodlar = [...LFA_KUNYE_KODLARI];
  const [katalog, kopyalar, kusanimlar] = await Promise.all([
    prisma.item.findMany({
      where: { itemCode: { in: kodlar } },
      select: { id: true, itemCode: true, name: true, description: true, imageUrl: true },
    }),
    prisma.userItem.findMany({
      where: { userId, quantity: { gt: 0 }, item: { itemCode: { in: kodlar } } },
      select: { level: true, item: { select: { itemCode: true } } },
    }),
    prisma.userItemEquipment.findMany({
      where: { userId, gameSlug: LFA_OYUN, userItem: { item: { itemCode: { in: kodlar } } } },
      select: { userItem: { select: { level: true, item: { select: { itemCode: true } } } } },
    }),
  ]);

  await hydrateRows(
    'ITEM',
    locale,
    katalog,
    k => k.id,
    (k, tr) => {
      if (tr.description) k.description = tr.description;
    },
  );
  const katalogHaritasi = new Map(
    katalog.map(k => [
      k.itemCode,
      { name: cinsAd(k.itemCode, k.name, locale), description: k.description, imageUrl: k.imageUrl },
    ]),
  );

  const enYuksek = (satirlar: Array<{ level: number | null; item: { itemCode: string } }>) => {
    const m = new Map<string, number>();
    for (const s of satirlar) {
      const lvl = s.level ?? 0;
      m.set(s.item.itemCode, Math.max(m.get(s.item.itemCode) ?? lvl, lvl));
    }
    return m;
  };
  const sahipSeviye = enYuksek(kopyalar);
  const kusanili = enYuksek(kusanimlar.map(k => k.userItem));

  return kodlar.map(kod => {
    const kusaniliSeviye = kusanili.get(kod);
    const sahipOlunan = sahipSeviye.get(kod);
    const sahip = kusaniliSeviye !== undefined || sahipOlunan !== undefined;
    return lfaKunyeSatiriDerle({
      itemCode: kod,
      katalog: katalogHaritasi.get(kod) ?? null,
      sahip,
      level: kusaniliSeviye ?? sahipOlunan ?? null,
      kusanili: kusaniliSeviye !== undefined,
    });
  });
}
