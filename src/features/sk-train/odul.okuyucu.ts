/**
 * KARAR 4 ÖDÜL TABLOSU · OKUYUCU (TS-0 eki, 2026-10-02) — DERSLER KARAR 35 ·
 * `ODUL-TABLOSU-NOTU.md` §4 · TRAIN-MIMARI-NOTU §3.9.
 *
 * Tek dosya `src/content/sk/odul/tablo.json`; satır `olay · gold · rozetId ·
 * sezon · kaynakIzi`. Miktar koda GÖMÜLMEZ (K1): `sk-train/**` içinde gold
 * literali yok (`tools/nobet/sk_odul_tablosu_guard.py` O5 ölçer). İstemci
 * sayı tutmaz, sunucunun gönderdiğini gösterir.
 *
 *   · `null` = sayı yok (ödeme yok) · `0` = kararlaşmış sıfır — ikisi ayrı.
 *   · Satır yoksa ya da üç değer de null ise HİÇBİR ŞEY yazılmaz ve uç ödül
 *     alanını göndermez (`odulSatiri` → undefined). Tamamlanma + Daily Streak
 *     yine yazılır (onlar olaydır, sayı değil) — o iş TS-5'in.
 *   · Geriye dönük ödeme yok: sayı sonradan gelirse yalnız sonraki olaylar.
 *   · Sayı yokken kaynak izi `EOH8K4VS` (READER_KARARI "pilot ödülü sayısız");
 *     bir sayı bu kodla YAZILAMAZ — kararlaşan sayı kendi kaydını açar (§4.1).
 *
 * Bu dosya yalnız OKUR. Yazım (`applyMutationTx` · `SK_TRAIN_REWARD` ·
 * rozet `SK_COSMETIC`) TS-5 `sk-train/odul.ts`te.
 *
 * ⚠ SAF: DB/Redis/saat yok; tablo statik içe aktarılır (derlenmiş `dist/`e kopyalanır).
 */
import { z } from 'zod';

import tabloDosyasi from '../../content/sk/odul/tablo.json';
import { kaynakIziVarMi } from './icerik.yukleyici';
import { DERS_ID_DESENI, KAYNAK_IZI_DESENI, YOL_ID_DESENI, type OdulDto } from './train.schema';

/** "Sayı yok" kaynak izi (KARAR 4 · `kayit.json` › EOH8K4VS, READER_KARARI). */
export const SAYI_YOK_KAYNAK_IZI = 'EOH8K4VS';

/** Olay kimliği: `<alan>.<kapsam>[.<kimlik>].<an>` (tablo sezon ekonomisinin; Train yalnız `train.*`). */
const OLAY_DESENI = /^[a-z][a-z0-9-]*(?:\.[A-Za-z0-9-]+)+$/;
const ic = (r: RegExp) => r.source.slice(1, -1);
/** Train olay sözlüğü (ODUL-TABLOSU-NOTU §2 T1–T6). VOID · kaçırma · kararsız tur satır ALMAZ. */
const TRAIN_OLAY_DESENI = new RegExp(
  `^train\\.(?:tur\\.kapandi|sefer\\.bitti|sefer\\.iflas|ustalik\\.bitti|yol\\.${ic(YOL_ID_DESENI)}\\.kapandi|ders\\.${ic(DERS_ID_DESENI)}\\.kosul)$`,
);

export const TRAIN_ODUL_OLAYLARI = {
  turKapandi: 'train.tur.kapandi',
  seferBitti: 'train.sefer.bitti',
  seferIflas: 'train.sefer.iflas',
  ustalikBitti: 'train.ustalik.bitti',
  yolKapandi: (yolId: string) => `train.yol.${yolId}.kapandi`,
  dersKosulu: (dersId: string) => `train.ders.${dersId}.kosul`,
} as const;

/** Doğum hâlinde tabloda bulunması ZORUNLU dört Train satırı (§4.2). */
export const TRAIN_SABIT_OLAYLARI = [
  TRAIN_ODUL_OLAYLARI.turKapandi,
  TRAIN_ODUL_OLAYLARI.seferBitti,
  TRAIN_ODUL_OLAYLARI.seferIflas,
  TRAIN_ODUL_OLAYLARI.ustalikBitti,
] as const;

export const OdulSatiriSemasi = z
  .object({
    olay: z.string().regex(OLAY_DESENI),
    gold: z.number().int().min(0).nullable(),
    rozetId: z.string().min(1).nullable(),
    sezon: z.number().int().min(0).nullable(),
    kaynakIzi: z.string().regex(KAYNAK_IZI_DESENI),
  })
  .strict();
export const OdulTablosuSemasi = z.object({ surum: z.number().int().min(1), satirlar: z.array(OdulSatiriSemasi) }).strict();
export type OdulSatiri = z.infer<typeof OdulSatiriSemasi>;

export interface OdulTablosu {
  surum: number;
  satirlar: ReadonlyMap<string, OdulSatiri>;
}

export class OdulTablosuHatasi extends Error {
  constructor(readonly sorunlar: readonly string[]) {
    super(`ödül tablosu bozuk (${sorunlar.length}): ${sorunlar.slice(0, 5).join(' · ')}`);
    this.name = 'OdulTablosuHatasi';
  }
}

/** Ham veriyi doğrula (şema · tekil olay · Train sözlüğü · kaynak izi kaydı · sayı ↔ kaynak izi · dört sabit satır). */
export function odulTablosuOku(veri: unknown): OdulTablosu {
  const r = OdulTablosuSemasi.safeParse(veri);
  if (!r.success) {
    throw new OdulTablosuHatasi(r.error.issues.map((i) => `tablo${i.path.length ? '.' + i.path.join('.') : ''}: ${i.message}`));
  }
  const sorunlar: string[] = [];
  const satirlar = new Map<string, OdulSatiri>();
  for (const s of r.data.satirlar) {
    if (satirlar.has(s.olay)) sorunlar.push(`${s.olay}: olay tekrar`);
    if (s.olay.startsWith('train.') && !TRAIN_OLAY_DESENI.test(s.olay)) sorunlar.push(`${s.olay}: Train olay sözlüğünde yok`);
    if (!kaynakIziVarMi(s.kaynakIzi)) sorunlar.push(`${s.olay}: kaynak izi kaydı yok (${s.kaynakIzi})`);
    if ((s.gold !== null || s.sezon !== null) && s.kaynakIzi === SAYI_YOK_KAYNAK_IZI) {
      sorunlar.push(`${s.olay}: sayı "sayı yok" koduyla (${SAYI_YOK_KAYNAK_IZI}) yazılamaz — kararlaşan sayı kendi kaydını açar`);
    }
    satirlar.set(s.olay, s);
  }
  for (const o of TRAIN_SABIT_OLAYLARI) if (!satirlar.has(o)) sorunlar.push(`${o}: zorunlu Train satırı yok`);
  if (sorunlar.length) throw new OdulTablosuHatasi(sorunlar);
  return { surum: r.data.surum, satirlar };
}

let onbellek: OdulTablosu | null = null;
/** Depodaki tablo (süreç başına bir kez). */
export function odulTablosu(): OdulTablosu {
  onbellek ??= odulTablosuOku(tabloDosyasi);
  return onbellek;
}

/**
 * Olayın ödülü. Satır yoksa ya da gold · rozetId · sezon üçü de null ise
 * `undefined` → hiçbir şey yazılmaz, DTO'da `odul` alanı YOK (§4.3).
 */
export function odulSatiri(tablo: OdulTablosu, olay: string): OdulDto | undefined {
  const s = tablo.satirlar.get(olay);
  if (!s || (s.gold === null && s.rozetId === null && s.sezon === null)) return undefined;
  return { gold: s.gold, rozetId: s.rozetId, sezon: s.sezon };
}
