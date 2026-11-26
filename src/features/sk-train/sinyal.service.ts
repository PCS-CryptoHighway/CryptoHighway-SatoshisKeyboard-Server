/**
 * TRAIN · P02 SİNYAL SERVİSİ (TS-2b, 2026-10-02) — TRAIN-MIMARI-NOTU §3.2 ·
 * §3.4 · §3.6 · §3.8 · DERSLER KARAR 5 · 12 · 14. Kalıbın (`kalip/sinyal-seferi.ts`)
 * DB tarafı; kural ve hesap orada, burada yalnız okuma/yazma.
 *
 *  (1) `p02KapanistaIsle` — worker her 15m sınırından +5 sn sonra, KAPANMIŞ
 *      mumlarla çağırır (TS-1 `sk-train.worker.ts`, tek satır). Kural →
 *      global `SkTrainSinyal` (mum başına bir; yeniden koşu no-op) → canlı
 *      fiyat tazeyse (`TAZE_MS`) uygun her ACIK P02 seferine bir BEKLIYOR
 *      teklif turu (`idemKey = sinyal-seferi:<seferId>:<sinyalId>`; aynı
 *      sinyal iki kez teklif edilmez) → bildirim portu (aksiyon olayı). İşlem
 *      AÇILMAZ (KARAR 12); giriş oyuncunun `POST /tur/:id/karar`ıdır (TS-1
 *      rotası → `sinyalSeferiKalibi.kararVer`).
 *      SIRA ŞARTI: aynı kapanışta ÖNCE turlar ilerletilir (çıkış, pencere sonu
 *      — TS-1 `tur.service`), SONRA bu çağrılır (pilot `onKline`: expire →
 *      onClose). Vektör testi bu sırayla oynar.
 *  (2) `acikSinyaller` — `GET /sinyaller`: oyuncunun penceresi açık teklifleri
 *      + karar kartının sayıları (§3.11 istemcide hesap yok). Pencere içinde
 *      okunan teklif "görüldü" olur: `kararJson.gorulduMs` bir kez yazılır
 *      (koşullu UPDATE). Pencere dolarsa kalıp bunu "kaçırıldı · hata" sayar
 *      (KARAR 14 a); hiç okunmadıysa "kaçırıldı · geçerli". İstemci bu ucu
 *      yalnız uygulama önde ve şerit/kart ekrandayken çağırır (TI-3b sözleşmesi;
 *      pilot `canSee`: sayfa görünür + canlı fiyat).
 *  (3) `oyuncuP02Durumu` — kişisel süre + kesme, seferler arası (pilot
 *      `S.lags` / `S.cut`): giriş anı − sinyal kapanışı; kesme = girişle
 *      bildirilen son değer (`sonucJson.kesme`).
 *
 * BİLDİRİM (§3.8 · KARAR 14 c): TS-0'da push imzası YOK; bu dosya portu
 * tanımlar (`TrainSinyalBildirici`), gerçek gönderim TS-1 `bildirim.ts`
 * (günde 1 push bütçesi, tercih, zil kaydı, "oyuncu girince bekleyen iptal").
 * Sinyal başına tek çağrı: yeniden koşuda teklif yeni değilse çağrılmaz.
 */
import type { Prisma, PrismaClient, SkTrainSinyal } from '@prisma/client';
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import logger from '../../core/config/logger';
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import type { Mum } from '../market/klines.service';
import { TAZE_MS, redisFiyatKaynagi } from '../sk-onboarding/strike.fiyat';
import { trainIcerigi } from './icerik.yukleyici';
import { canliTazeMi, type CanliFiyat, type DersSabitleri } from './kalip.arayuz';
import {
  P02TeklifSemasi,
  girisOnizlemesi,
  kesmeSecenekleri,
  kisiselSureOzeti,
  oyuncuDurumu,
  p02Ayari,
  sinyalBul,
  sinyalSeferiKalibi,
  teklifKarari,
  teklifUygunMu,
  utcGunAraligi,
  type P02OyuncuDurumu,
} from './kalip/sinyal-seferi';
import { KisiselSureDtoSemasi, SinyalDtoSemasi, TurDtoSemasi, guvenliSayi, sinyalDto } from './train.schema';
import { motorBaslangicSonucu, turDtoTemiz } from './tur.service';
import { sunucuZamaniMs } from '../sk-sunum/sunum.saat';

export const P02_KALIP = 'sinyal-seferi';

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * JSON sütununa double'ı KAYIPSIZ yaz. Ölçüldü (2026-10-02, bu dalın test DB'si):
 * Prisma'nın Json YAZIMI double'ı 16 anlamlı haneye kırpar (291.57555175935573
 * → 291.5755517593557; 0.1 + 0.2 → 0.3); Postgres jsonb metni ve Prisma OKUMASI
 * birebirdir. Teklifin ATR'si girişte stop/hedefi belirler → JS `JSON.stringify`
 * metni ham SQL ile yazılır (sütun adı sabit listeden; değer parametre).
 */
async function kesinJsonYaz(db: Db, tablo: 'SkTrainTur' | 'SkTrainSinyal', sutun: 'kararJson' | 'kuralJson' | 'sonucJson', id: string, deger: unknown): Promise<void> {
  const metin = JSON.stringify(deger);
  if (tablo === 'SkTrainTur' && sutun === 'kararJson') await db.$executeRaw`UPDATE "SkTrainTur" SET "kararJson" = ${metin}::jsonb WHERE "id" = ${id}`;
  else if (tablo === 'SkTrainTur' && sutun === 'sonucJson') await db.$executeRaw`UPDATE "SkTrainTur" SET "sonucJson" = ${metin}::jsonb WHERE "id" = ${id}`;
  else if (tablo === 'SkTrainSinyal' && sutun === 'kuralJson') await db.$executeRaw`UPDATE "SkTrainSinyal" SET "kuralJson" = ${metin}::jsonb WHERE "id" = ${id}`;
  else throw new RangeError(`train: kesin JSON yazımı tanımsız: ${tablo}.${sutun}`);
}

// ─── Bildirim portu (TS-1 `bildirim.ts` uygular) ────────────────────────────

export interface TrainSinyalBildirimi {
  userId: string;
  turId: string;
  sinyalId: string;
  dersId: string;
  yon: 'LONG' | 'SHORT';
  /** Sinyalin sembolü (push metni; TS-K). */
  sembol: string;
  /** Gerçek son süre (uydurma aciliyet yok, KARAR 14 c). */
  kisiselBitis: Date;
}

export interface TrainSinyalBildirici {
  /** Aksiyon gerektiren olay: P02 sinyal penceresi açıldı. */
  sinyalPenceresiAcildi(b: TrainSinyalBildirimi): Promise<void>;
  /**
   * Blok 533 · KARAR 138: sunucunun açtığı, oyuncunun kararını bekleyen tur (P03 kırılım çağrısı · P05 işaret) —
   * P02 sinyaliyle aynı kural (14c: olay başına tek satır, günde 1 push ortak bütçe, gerçek son süre).
   */
  turOlayiAcildi?(b: TrainTurOlayiBildirimi): Promise<void>;
}

/** Blok 533: P03/P05 olay bildirimi girdisi (sayılar turun kendi görünür durumundan). */
export interface TrainTurOlayiBildirimi {
  userId: string;
  turId: string;
  dersId: string;
  /** S-P15-2: `sikisma` = P15 perp kırılım çağrısı (P03 metni ve baytı değişmez, d1 K8). */
  /** S-P16-M: `itki` = P16 itki çağrısı (metni i18n `train:push.baslik.p16`). */
  tur: 'cagri' | 'isaret' | 'sikisma' | 'itki';
  yon: 'LONG' | 'SHORT';
  sembol: string;
  /** Kararın gerçek son anı (P03 `sonKararMs` · P05 `pencereBitisMs`). */
  bitis: Date;
}

// ─── (3) Oyuncunun kişisel süresi + kesmesi ─────────────────────────────────

export async function oyuncuP02Durumu(db: Db, userId: string, dersId: string, bakiyeP1x: number): Promise<P02OyuncuDurumu> {
  const girilen = await db.skTrainTur.findMany({
    where: { userId, kalip: P02_KALIP, kararAni: { not: null }, sefer: { dersId } },
    select: { kararAni: true, kararJson: true, sonucJson: true },
    orderBy: { kararAni: 'asc' },
  });
  return oyuncuDurumu(
    girilen.map((t) => {
      const kesme = (t.sonucJson as { kesme?: unknown } | null)?.kesme;
      return { kararAniMs: t.kararAni!.getTime(), sinyalKapanisMs: P02TeklifSemasi.parse(t.kararJson).sinyalKapanisMs, kesme: typeof kesme === 'string' ? kesme : null };
    }),
    bakiyeP1x,
  );
}

// ─── (1) Kapanışta: global sinyal + teklifler ───────────────────────────────

export interface P02KapanisSonucu {
  sinyal: SkTrainSinyal | null;
  /** Bu çağrıda YENİ açılan teklif turları. */
  teklifler: Array<{ turId: string; userId: string; seferId: string }>;
  atlanan: { canliYok: boolean; uygunDegil: number; zatenTeklif: number };
}

export async function p02KapanistaIsle(g: {
  dersId: string;
  sabitler: DersSabitleri;
  /** Eskiden yeniye 15m; kalıp yalnız `closeTime < simdiMs` olanları sayar. */
  mumlar15m: readonly Mum[];
  simdiMs: number;
  canli: CanliFiyat | null;
  bildirici: TrainSinyalBildirici;
  tazeMs?: number;
  db?: PrismaClient;
}): Promise<P02KapanisSonucu> {
  const db = g.db ?? prisma;
  const atlanan = { canliYok: false, uygunDegil: 0, zatenTeklif: 0 };
  const s = sinyalBul(g.sabitler, g.mumlar15m, g.simdiMs);
  if (!s) return { sinyal: null, teklifler: [], atlanan };
  const a = p02Ayari(g.sabitler);
  const kural = {
    kural: 'kirilim', n: a.n, atrN: a.atrN, atrTanimi: 'wilder', pencereMum: a.kmax, kanalTepe: s.kanalTepe, kanalDip: s.kanalDip,
    seviye: s.seviye, kapanis: s.kapanis, atr: s.atr, kaynakIzleri: { N: g.sabitler.N!.kaynakIzi, ATRN: g.sabitler.ATRN!.kaynakIzi, IV: g.sabitler.IV!.kaynakIzi },
  };
  const anahtar = { dersId_sembol_mumMs: { dersId: g.dersId, sembol: a.sym, mumMs: BigInt(s.mumMs) } };
  let sinyal = await db.skTrainSinyal.findUnique({ where: anahtar });
  if (!sinyal) {
    try {
      sinyal = await db.skTrainSinyal.create({
        data: { dersId: g.dersId, sembol: a.sym, aralik: a.iv, mumMs: BigInt(s.mumMs), yon: s.yon, pencereBitis: new Date(s.pencereBitisMs), kuralJson: kural },
      });
      await kesinJsonYaz(db, 'SkTrainSinyal', 'kuralJson', sinyal.id, kural);
      sinyal = { ...sinyal, kuralJson: kural };
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e;
      sinyal = await db.skTrainSinyal.findUniqueOrThrow({ where: anahtar }); // yarışan koşu yazdı
    }
  }
  const sinyalId = sinyal.id;
  // :311 canlı değilse teklif yok (sinyal yine gerçek bir mum olgusu olarak kayıtlı).
  if (!canliTazeMi(g.canli, g.simdiMs, g.tazeMs ?? TAZE_MS)) return { sinyal, teklifler: [], atlanan: { ...atlanan, canliYok: true } };

  const gun = utcGunAraligi(g.simdiMs);
  const seferler = await db.skTrainSefer.findMany({ where: { dersId: g.dersId, durum: 'ACIK' }, select: { id: true, userId: true, bakiyeP1x: true, durum: true } });
  const teklifler: P02KapanisSonucu['teklifler'] = [];
  for (const sefer of seferler) {
    const [acikVeyaBekleyen, bugunGirilen, turSayisi] = await Promise.all([
      db.skTrainTur.count({ where: { seferId: sefer.id, durum: { in: ['BEKLIYOR', 'ACIK'] } } }),
      db.skTrainTur.count({ where: { seferId: sefer.id, kararAni: { gte: new Date(gun.basMs), lt: new Date(gun.bitisMs) } } }),
      db.skTrainTur.count({ where: { seferId: sefer.id } }),
    ]);
    if (!teklifUygunMu(g.sabitler, { seferDurumu: sefer.durum, acikVeyaBekleyenTur: acikVeyaBekleyen > 0, bugunGirilen })) {
      atlanan.uygunDegil++;
      continue;
    }
    const oyuncu = await oyuncuP02Durumu(db, sefer.userId, g.dersId, guvenliSayi(sefer.bakiyeP1x));
    const teklif = sinyalSeferiKalibi.dogrula(g.sabitler, teklifKarari(g.sabitler, { ...s, sinyalId }, oyuncu));
    const acilis = sinyalSeferiKalibi.ac(g.sabitler, teklif, g.canli);
    try {
      const yaz = async (tx: Db) => {
        const t = await tx.skTrainTur.create({
          data: {
            seferId: sefer.id, userId: sefer.userId, sira: turSayisi + 1, kalip: P02_KALIP, durum: acilis.durum, sembol: acilis.sembol,
            aralik: acilis.aralik, kararJson: teklif, oyuncuKarari: false, sinyalId, idemKey: `${P02_KALIP}:${sefer.id}:${sinyalId}`,
          },
        });
        await kesinJsonYaz(tx, 'SkTrainTur', 'kararJson', t.id, teklif);
        // TS-K: DB tur makinesinin iç durumu (`_motor`) — worker pencereyi/çıkışı bu satırdan yürütür.
        await kesinJsonYaz(tx, 'SkTrainTur', 'sonucJson', t.id, motorBaslangicSonucu(acilis.durumVerisi, g.simdiMs, g.sabitler));
        return t;
      };
      // Tur + kayıpsız teklif tek işlemde (yarım teklif kalmaz).
      const tur = await db.$transaction((tx) => yaz(tx));
      teklifler.push({ turId: tur.id, userId: sefer.userId, seferId: sefer.id });
      try {
        await g.bildirici.sinyalPenceresiAcildi({
          userId: sefer.userId, turId: tur.id, sinyalId, dersId: g.dersId, yon: teklif.yon, sembol: a.sym, kisiselBitis: new Date(teklif.kisiselBitisMs),
        });
      } catch (e) {
        logger.warn(`[sk-train] P02 bildirim düştü (tur ${tur.id}): ${(e as Error).message}`);
      }
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e;
      atlanan.zatenTeklif++; // aynı sinyal bu sefere zaten teklif edildi (yeniden koşu)
    }
  }
  return { sinyal, teklifler, atlanan };
}

// ─── (2) GET /sinyaller ─────────────────────────────────────────────────────

const zaman = z.string().datetime();
export const P02OnizlemeDtoSemasi = z
  .object({
    riskYuzde: z.number(),
    riskP1x: z.number().int(),
    sl: z.number(),
    tp: z.number(),
    adet: z.number(),
    stopNetP1x: z.number().int(),
    hedefNetP1x: z.number().int(),
    stopUcretP1x: z.number().int(),
    kaldiracKati: z.number(),
  })
  .strict();

export const AcikSinyalDtoSemasi = z
  .object({
    tur: TurDtoSemasi,
    sinyal: SinyalDtoSemasi,
    /** Bu oyuncunun penceresi (kişisel sınır ya da bir sonraki 15m kapanışı). */
    kisiselBitis: zaman,
    kalanMs: z.number().int().min(0),
    kesme: z.string(),
    bakiyeP1x: z.number().int(),
    /** Canlı fiyat (taze değilse null → istemci OFFLINE tek satır; giriş 409 MARKET_OFFLINE). */
    canli: z.object({ fiyat: z.number(), zaman }).strict().nullable(),
    /** Çipler (+ son risk) için karar kartı sayıları; canlı fiyat yoksa null. */
    onizleme: z.array(P02OnizlemeDtoSemasi).nullable(),
    /** Ders sabitleri okunamazsa null (uydurma 0 yok; S-train-etiket). */
    risk: z.object({ min: z.number(), max: z.number(), adim: z.number(), cipler: z.array(z.number()), son: z.number() }).strict().nullable(),
    /** KARAR 14 b: ≥ MIN_N ölçümden sonra kişisel sınır seçenekleri; öncesi boş + sayaç. */
    kesmeSecenekleri: z.array(z.object({ kesme: z.string(), carpan: z.number(), dakika: z.number().int() }).strict()),
    /** `n` gerçek giriş sayısı; `gereken` ders sabiti MIN_N (okunamazsa null). */
    olcum: z.object({ n: z.number().int().min(0), gereken: z.number().int().nullable() }).strict(),
    /** Bu dersteki kişisel süre (tetikten girişe; `n ≥ gereken` olunca) — kesmeyle AYNI ölçüm. */
    kisiselSure: KisiselSureDtoSemasi.nullable(),
  })
  .strict();
export type AcikSinyalDto = z.infer<typeof AcikSinyalDtoSemasi>;

export type FiyatOkuyucu = (sembol: string, t: number) => Promise<CanliFiyat | null>;

/** Varsayılan: Strike'ın ölçülmüş BTC tikleri (`market:ticks:BTC:1s`); TS-1 `canli.fiyat.ts` genelleyince ona devredilir. */
export const varsayilanFiyatOkuyucu: FiyatOkuyucu = async (sembol, t) => {
  if (sembol !== 'BTCUSDT') return null;
  const f = await redisFiyatKaynagi().olc(t);
  return f ? { sembol, fiyat: f.price, zamanMs: f.at } : null;
};

const icerikSabitleri = (dersId: string): DersSabitleri | null => trainIcerigi().dersler.get(dersId)?.sabitler ?? null;

export async function acikSinyaller(
  userId: string,
  simdiMs: number,
  g: { db?: PrismaClient; fiyatOku?: FiyatOkuyucu; sabitlerGetir?: (dersId: string) => DersSabitleri | null } = {},
): Promise<AcikSinyalDto[]> {
  const db = g.db ?? prisma;
  const bekleyen = (await db.skTrainTur.findMany({ where: { userId, kalip: P02_KALIP, durum: 'BEKLIYOR' }, select: { id: true, kararJson: true } }))
    .map((t) => ({ id: t.id, teklif: P02TeklifSemasi.parse(t.kararJson) }))
    .filter((t) => t.teklif.kisiselBitisMs > simdiMs);
  const gorulmemis = bekleyen.filter((t) => t.teklif.gorulduMs === null).map((t) => t.id);
  if (gorulmemis.length) {
    // Bir kez, yalnız pencere içinde (KARAR 14 a). Koşullu: yarışan iki okuma ilk damgayı ezmez.
    await db.$executeRaw`UPDATE "SkTrainTur" SET "kararJson" = jsonb_set("kararJson", '{gorulduMs}', to_jsonb(${simdiMs}::bigint), true)
      WHERE "id" = ANY(${gorulmemis}::text[]) AND "durum" = 'BEKLIYOR' AND "kalip" = ${P02_KALIP}
        AND COALESCE("kararJson"->>'gorulduMs', '') = '' AND ("kararJson"->>'kisiselBitisMs')::bigint > ${simdiMs}::bigint`;
  }
  if (!bekleyen.length) return [];
  const turlar = await db.skTrainTur.findMany({
    where: { id: { in: bekleyen.map((t) => t.id) } },
    include: { dolumlar: true, sinyal: true, sefer: { select: { dersId: true, bakiyeP1x: true } } },
    orderBy: { olusturuldu: 'asc' },
  });
  const fiyatOku = g.fiyatOku ?? varsayilanFiyatOkuyucu;
  const sabitlerGetir = g.sabitlerGetir ?? icerikSabitleri;
  const out: AcikSinyalDto[] = [];
  for (const t of turlar) {
    if (!t.sinyal) continue; // sinyal satırı silinmişse (SetNull) teklif gösterilmez
    const teklif = P02TeklifSemasi.parse(t.kararJson);
    const sabitler = sabitlerGetir(t.sefer.dersId);
    const oyuncu = await oyuncuP02Durumu(db, userId, t.sefer.dersId, teklif.bakiyeP1x);
    const ham = await fiyatOku(t.sembol, simdiMs);
    const canli = ham && canliTazeMi(ham, simdiMs, TAZE_MS) ? ham : null;
    const a = sabitler ? p02Ayari(sabitler) : null;
    const son = await sonRisk(db, userId, t.sefer.dersId);
    const riskler = a ? [...new Set([...a.chips, son ?? a.risk0])] : [];
    out.push(
      AcikSinyalDtoSemasi.parse({
        tur: turDtoTemiz(t), // TS-K: iç durum (`_motor`) DTO'ya gitmez
        sinyal: sinyalDto(t.sinyal),
        kisiselBitis: new Date(teklif.kisiselBitisMs).toISOString(),
        kalanMs: Math.max(0, teklif.kisiselBitisMs - simdiMs),
        kesme: teklif.kesme,
        bakiyeP1x: teklif.bakiyeP1x,
        canli: canli ? { fiyat: canli.fiyat, zaman: new Date(canli.zamanMs).toISOString() } : null,
        onizleme: canli && sabitler ? riskler.map((r) => girisOnizlemesi(sabitler, teklif, r, canli.fiyat)) : null,
        risk: a ? { min: a.riskMin, max: a.riskMax, adim: a.riskAdim, cipler: a.chips, son: son ?? a.risk0 } : null,
        kesmeSecenekleri: sabitler ? kesmeSecenekleri(sabitler, oyuncu.lags) : [],
        olcum: { n: oyuncu.lags.length, gereken: a ? a.minN : null },
        kisiselSure: a ? kisiselSureOzeti(oyuncu.lags, a.minN) : null,
      }),
    );
  }
  return out;
}

/**
 * Oyuncunun son girişteki riski (pilot `S.risk` kalıcı); yoksa null. Bekleyen
 * teklif varken açık işlem yoktur (tek işlem kuralı) → son girilen tur
 * kapanmıştır; VOID'in sonucu riski taşımaz, bir öncekine bakılır.
 */
async function sonRisk(db: Db, userId: string, dersId: string): Promise<number | null> {
  const son = await db.skTrainTur.findMany({
    where: { userId, kalip: P02_KALIP, kararAni: { not: null }, sefer: { dersId } },
    orderBy: { kararAni: 'desc' },
    take: 10,
    select: { sonucJson: true },
  });
  for (const t of son) {
    const r = (t.sonucJson as { riskYuzde?: unknown } | null)?.riskYuzde;
    if (typeof r === 'number') return r;
  }
  return null;
}

/** `GET /sk/train/sinyaller` — `{ data: AcikSinyalDto[] }` (bayrak kapısı `train.route.ts`'nin üstünde). */
export async function sinyallerUcu(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const uid = req.user?.uid;
    if (!uid) throw new HttpError(401, 'Unauthorized');
    res.json({ data: await acikSinyaller(uid, sunucuZamaniMs()) });
  } catch (error) {
    next(error);
  }
}
