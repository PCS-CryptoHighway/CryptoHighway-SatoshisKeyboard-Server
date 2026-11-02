/**
 * TRAIN · TS-0 SÖZLEŞME NÖBETİ (2026-10-02, dal `sk-train`) — TRAIN-MIMARI-NOTU §3 · §7.
 *
 *  G — göç `20261011160000_sk_train` YALNIZ EKLEME: DROP/RENAME/ALTER COLUMN/
 *      UPDATE/DELETE 0; mevcut tabloya sütun 0; her CREATE idempotent; beş
 *      tablo + üç enum + kısmi tekil `SkTrainSefer_tek_acik`; `0_baseline`
 *      aynası; damga tekil. VAKUM: kural gerçekten ayırt ediyor.
 *  B — `SK_TRAIN_ENABLED` tohumda, KAPALI doğar; `MODULE_BUILT.train` +
 *      `MODULE_FLAG.train`; bayrak kapalıyken modül kapalı.
 *  E — `SK_TRAIN_REWARD` mutasyon türü (derleme zamanı + tek satır).
 *  A — Wilder ATR(14) = `AT5HM347` canlı ölçümü birebir (gerçek Binance
 *      mumları); pilotun SMA14'ü aynı pencerede 469,0179 (pencere kimliği).
 *  K — kalıp arayüzü + bellek içi tur motoru: idempotency, MARKET_OFFLINE,
 *      kapanmamış mum, terminal no-op, izinsiz geçiş, VOID, biten deneyim,
 *      ücret yuvarlaması, tek açık sefer.
 *  İ — içerik: gerçek depo yüklenir, sayaçlar türetilir; `sema.json` Zod'dan
 *      üretilenle birebir (bayat değil).
 *  N — nöbet + yükleyici mutasyonu: geçerli fikstür iki kapıdan da geçer, her
 *      kusur kendi yasasıyla KIRMIZI.
 *  D — DB tur-dönüşü (R içinde): beş tablo yazılır/okunur, varsayılanlar, kısmi
 *      tekil (tek açık sefer), idemKey + sinyal tekilliği, satır → DTO eşleyicileri.
 *  Ö — KARAR 4/35 ödül tablosu: depodaki dört Train satırı null → okuyucu hiçbir
 *      şey vermez, DTO'da `odul` yok; okuyucu + `sk_odul_tablosu_guard` aynı
 *      kusurlarda KIRMIZI (null→sayı, kaynak izi silindi, olay tekrarı …).
 *  R — rota (DB): kapalıyken 404; kapı bayrağa bağlı (sonda ucu yalnız bayrak
 *      açıkken 200); bugün yazılmış uç yok → bayrak açıkken de 404.
 */
import { Prisma } from '@prisma/client';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { PHASE_FLAG_SEED, seedPhaseFlags } from '../../src/features/configuration/feature-flag.service';
import type { Mum } from '../../src/features/market/klines.service';
import type { EconomyMutationKind } from '../../src/features/memoryCore/economy.service';
import { MODULE_BUILT, MODULE_FLAG, modulAcikMi } from '../../src/features/sk-cekirdek/sk.config';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { wilderAtr, trueRange } from '../../src/features/sk-train/atr';
import {
  TrainIcerikHatasi,
  trainIcerigiOku,
  trainIcerikKoku,
  trainSemaJson,
} from '../../src/features/sk-train/icerik.yukleyici';
import {
  BellekTurMotoru,
  SAAT_KAYMASI_MS,
  TrainHatasi,
  bitenDeneyimMi,
  canliTazeMi,
  dolumUcretiP1x,
  sayiSabiti,
  type CanliFiyat,
  type DersSabitleri,
  type TrainKalibi,
} from '../../src/features/sk-train/kalip.arayuz';
import {
  OdulTablosuHatasi,
  TRAIN_ODUL_OLAYLARI,
  TRAIN_SABIT_OLAYLARI,
  odulSatiri,
  odulTablosu,
  odulTablosuOku,
} from '../../src/features/sk-train/odul.okuyucu';
import trainRouter, { SK_TRAIN_BAYRAGI } from '../../src/features/sk-train/train.route';
import {
  SeferDtoSemasi,
  ilerlemeDersDto,
  seferDto,
  sinyalDto,
  turDto,
  zarf,
} from '../../src/features/sk-train/train.schema';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const GOC = path.join(KOK, 'prisma/migrations/20261011160000_sk_train/migration.sql');
const TABAN = path.join(KOK, 'prisma/migrations/0_baseline/migration.sql');
const YENI_TABLOLAR = ['SkTrainSefer', 'SkTrainTur', 'SkTrainDolum', 'SkTrainSinyal', 'SkTrainIlerleme'];
const YENI_ENUMLAR = ['SkTrainSeferDurum', 'SkTrainTurDurum', 'SkTrainKapatan'];
const NOBET = path.join(KOK, 'tools/nobet/sk_train_icerik_guard.py');

/** Göç metninde add-only ihlali (yorumlar çıkarılır). Yeni göçte mevcut tabloya HİÇ sütun eklenmez. */
function ihlaller(sql: string): string[] {
  const govde = sql.replace(/^\s*--.*$/gm, '');
  const out: string[] = [];
  if (/\bDROP\b/i.test(govde)) out.push('DROP');
  if (/\bRENAME\b/i.test(govde)) out.push('RENAME');
  if (/ALTER\s+COLUMN/i.test(govde)) out.push('ALTER COLUMN');
  if (/^\s*UPDATE\s/im.test(govde)) out.push('UPDATE');
  if (/DELETE\s+FROM/i.test(govde)) out.push('DELETE');
  if (/\bTRUNCATE\b/i.test(govde)) out.push('TRUNCATE');
  if (/ADD\s+COLUMN/i.test(govde)) out.push('ADD COLUMN');
  for (const m of govde.matchAll(/ALTER TABLE "(\w+)"\s+ADD CONSTRAINT/g)) {
    if (!YENI_TABLOLAR.includes(m[1]!)) out.push(`kısıt ${m[1]}`);
  }
  const alterSayisi = (govde.match(/ALTER TABLE/g) ?? []).length;
  const bilinen = (govde.match(/ALTER TABLE "\w+"\s+ADD CONSTRAINT/g) ?? []).length;
  if (alterSayisi !== bilinen) out.push('tanınmayan ALTER TABLE');
  if (/CREATE TABLE(?! IF NOT EXISTS)/.test(govde)) out.push('idempotent olmayan CREATE TABLE');
  if (/CREATE (UNIQUE )?INDEX(?! IF NOT EXISTS)/.test(govde)) out.push('idempotent olmayan CREATE INDEX');
  const tipler = (govde.match(/CREATE TYPE/g) ?? []).length;
  const korunan = (govde.match(/DO \$\$ BEGIN\s+CREATE TYPE[\s\S]*?EXCEPTION WHEN duplicate_object THEN NULL;\s+END \$\$;/g) ?? []).length;
  if (tipler !== korunan) out.push('duplicate_object bloğunda olmayan CREATE TYPE');
  const kisitlar = (govde.match(/ADD CONSTRAINT/g) ?? []).length;
  const korunanKisit = (govde.match(/DO \$\$ BEGIN\s+ALTER TABLE[^;]*ADD CONSTRAINT[^;]*;\s+EXCEPTION WHEN duplicate_object THEN NULL;\s+END \$\$;/g) ?? []).length;
  if (kisitlar !== korunanKisit) out.push('duplicate_object bloğunda olmayan ADD CONSTRAINT');
  return out;
}

describe('G · göç yalnız ekleme', () => {
  const sql = fs.readFileSync(GOC, 'utf-8');

  it('ihlal 0; beş CREATE TABLE, üç enum, kısmi tekil', () => {
    expect(ihlaller(sql)).toEqual([]);
    expect([...sql.matchAll(/CREATE TABLE IF NOT EXISTS "(\w+)"/g)].map((m) => m[1]).sort()).toEqual([...YENI_TABLOLAR].sort());
    expect([...sql.matchAll(/CREATE TYPE "(\w+)"/g)].map((m) => m[1]).sort()).toEqual([...YENI_ENUMLAR].sort());
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "SkTrainSefer_tek_acik" ON "SkTrainSefer"\("userId", "dersId"\) WHERE "durum" = 'ACIK';/);
  });

  it('VAKUM · kural ayırt ediyor', () => {
    expect(ihlaller('ALTER TABLE "User" DROP COLUMN "x";')).toContain('DROP');
    expect(ihlaller('ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "x" TEXT;')).toContain('ADD COLUMN');
    expect(ihlaller('DO $$ BEGIN\n ALTER TABLE "User" ADD CONSTRAINT "x" UNIQUE ("id");\nEXCEPTION WHEN duplicate_object THEN NULL;\nEND $$;')).toContain('kısıt User');
    expect(ihlaller('CREATE TABLE "SkTrainSefer" ("id" TEXT);')).toContain('idempotent olmayan CREATE TABLE');
    expect(ihlaller('CREATE TYPE "X" AS ENUM (\'A\');')).toContain('duplicate_object bloğunda olmayan CREATE TYPE');
    expect(ihlaller('UPDATE "SkTrainTur" SET "durum" = \'VOID\';')).toContain('UPDATE');
  });

  it('taban aynası: beş tablo + kısmi tekil `0_baseline`da', () => {
    const taban = fs.readFileSync(TABAN, 'utf-8');
    for (const t of YENI_TABLOLAR) expect(taban).toContain(`CREATE TABLE "${t}"`);
    for (const e of YENI_ENUMLAR) expect(taban).toContain(`CREATE TYPE "${e}"`);
    expect(taban).toContain('"SkTrainSefer_tek_acik"');
  });

  it('damga tekil (aynı 14 haneli önekli ikinci göç yok)', () => {
    const adlar = fs.readdirSync(path.join(KOK, 'prisma/migrations')).filter((d) => /^\d{14}_/.test(d));
    expect(adlar.filter((d) => d.startsWith('20261011160000'))).toEqual(['20261011160000_sk_train']);
  });
});

describe('B · bayrak + modül eşlemesi', () => {
  it('SK_TRAIN_ENABLED tohumda, tek, kapalı doğar', () => {
    const tohum = PHASE_FLAG_SEED.filter((f) => f.key === 'SK_TRAIN_ENABLED');
    expect(tohum).toHaveLength(1);
    expect(tohum[0]!.description.toLocaleLowerCase('tr')).toContain('kapalı doğar');
    expect(SK_TRAIN_BAYRAGI).toBe('SK_TRAIN_ENABLED');
  });

  it('MODULE_BUILT.train + MODULE_FLAG.train; bayrak kapalıyken modül kapalı', () => {
    expect(MODULE_BUILT.train).toBe(true);
    expect(MODULE_FLAG.train).toBe('SK_TRAIN_ENABLED');
    expect(modulAcikMi('train', {})).toBe(false);
    expect(modulAcikMi('train', { SK_TRAIN_ENABLED: false })).toBe(false);
    expect(modulAcikMi('train', { SK_TRAIN_ENABLED: true })).toBe(true);
    expect(modulAcikMi('arcade', {})).toBe(true); // öteki modül etkilenmez
  });
});

describe('E · ekonomi türü', () => {
  it('SK_TRAIN_REWARD türde (derleme zamanı) ve kaynakta tek satır', () => {
    const tur: EconomyMutationKind = 'SK_TRAIN_REWARD';
    expect(tur).toBe('SK_TRAIN_REWARD');
    const kaynak = fs.readFileSync(path.join(KOK, 'src/features/memoryCore/economy.service.ts'), 'utf-8');
    expect(kaynak.match(/\| 'SK_TRAIN_REWARD'/g)).toHaveLength(1);
  });
});

// ─── A · ATR vektörü ────────────────────────────────────────────────────────

interface AtrVektoru {
  kaynakIzi: string;
  n: number;
  mumlar: Array<[number, string, string, string, string, number]>;
  beklenen: { wilder14: number; pilotSma14: number; kayittaki: { wilder: string; sma14: string; yuvarlama: number } };
}
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/atr.json'), 'utf-8')) as AtrVektoru;
const MUMLAR: Mum[] = VEKTOR.mumlar.map(([openTime, o, h, l, c, closeTime]) => ({
  openTime, open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 0, closeTime,
}));

/** Pilotun kendi formülü (`icerik/pilotlar/_canli.js:75`): son n TR'nin BASİT ortalaması — yalnız pencere kimliği için. */
function pilotSma(k: Mum[], n = 14): number | null {
  if (k.length < n + 1) return null;
  let s = 0;
  for (let i = k.length - n; i < k.length; i++) s += trueRange(k[i - 1]!, k[i]!);
  return s / n;
}

describe('A · Wilder ATR(14) — AT5HM347 penceresi', () => {
  it('pencere = kayıttaki ölçüm: 79 kapanmış 15m mum, pilot SMA14 469,0179', () => {
    expect(VEKTOR.kaynakIzi).toBe('AT5HM347');
    expect(MUMLAR).toHaveLength(79);
    for (let i = 1; i < MUMLAR.length; i++) expect(MUMLAR[i]!.openTime - MUMLAR[i - 1]!.openTime).toBe(15 * 60_000);
    const sma = pilotSma(MUMLAR)!;
    expect(sma).toBeCloseTo(VEKTOR.beklenen.pilotSma14, 9);
    expect(sma.toFixed(4)).toBe(VEKTOR.beklenen.kayittaki.sma14);
  });

  it('wilderAtr = 368,0883 (kayıttaki canlı ölçüm birebir)', () => {
    const w = wilderAtr(MUMLAR)!;
    expect(w).toBeCloseTo(VEKTOR.beklenen.wilder14, 9);
    expect(w.toFixed(4)).toBe(VEKTOR.beklenen.kayittaki.wilder);
    expect(Math.abs(w - pilotSma(MUMLAR)!)).toBeGreaterThan(100); // tanım farkı denetim izinde ayrı alan
  });

  it('yetersiz mum → null (uydurma yok); bozuk dizi → hata', () => {
    expect(wilderAtr(MUMLAR.slice(0, 14))).toBeNull();
    expect(wilderAtr(MUMLAR.slice(0, 15))).not.toBeNull();
    const delikli = [...MUMLAR.slice(0, 10), ...MUMLAR.slice(11, 20)];
    expect(() => wilderAtr(delikli)).toThrow(/ardışık değil/);
    expect(() => wilderAtr([...MUMLAR.slice(0, 20)].reverse())).toThrow(/ardışık değil/);
    expect(() => wilderAtr(MUMLAR, 0)).toThrow(/periyot/);
  });
});

// ─── K · kalıp arayüzü + bellek içi tur motoru ──────────────────────────────

/**
 * TEST İKİZİ KALIBI (ürün kalıbı değil; ürün kalıpları TS-2x'in): canlı
 * fiyattan `ADET` alır, kapanmış mumda yüksek ≥ giriş × (1 + ESIK) ise kâr,
 * düşük ≤ giriş × (1 − ESIK) ise zarar kapanışı. Mumlar gerçek (ATR vektörü).
 */
type DenemeKarari = { esik: number };
type DenemeDurumu = { giris: number };
function denemeKalibi(ayar: { kapanistaGecis?: 'BEKLIYOR' } = {}): TrainKalibi<DenemeKarari, DenemeDurumu> {
  return {
    id: 'tp-sl-tur',
    canliFiyatGerekir: true,
    dogrula(_s, karar) {
      const k = karar as { esik?: unknown };
      if (typeof k?.esik !== 'number' || !(k.esik > 0)) throw new TrainHatasi('INVALID_DECISION', 'esik');
      return { esik: k.esik };
    },
    ac(s, _k, canli) {
      const adet = sayiSabiti(s, 'ADET');
      const ucret = dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE'));
      return {
        durum: 'ACIK', sembol: canli!.sembol, aralik: '15m', durumVerisi: { giris: canli!.fiyat },
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: 'BUY', ucretP1x: ucret, kaynak: 'canli-1s' }],
      };
    },
    ilerlet(s, tur, mumlar) {
      const adet = sayiSabiti(s, 'ADET');
      for (const m of mumlar) {
        const ust = tur.durumVerisi.giris * (1 + tur.karar.esik);
        const alt = tur.durumVerisi.giris * (1 - tur.karar.esik);
        const cikis = m.high >= ust ? ust : m.low <= alt ? alt : null;
        if (cikis === null) continue;
        if (ayar.kapanistaGecis) return { durum: ayar.kapanistaGecis, dolumlar: [], durumVerisi: tur.durumVerisi };
        const ucret = dolumUcretiP1x(cikis, adet, sayiSabiti(s, 'FEE'));
        const giris = tur.dolumlar[0]!;
        const brut = Math.round((cikis - giris.fiyat) * adet * 100);
        return {
          durum: 'KAPANDI', durumVerisi: tur.durumVerisi, netP1x: brut - giris.ucretP1x - ucret,
          dolumlar: [{ zamanMs: m.closeTime, fiyat: cikis, adet, yon: 'SELL', ucretP1x: ucret, kaynak: `mum-15m:${m.openTime}` }],
          sonuc: { cikis, mum: m.openTime },
        };
      }
      return { durum: 'ACIK', dolumlar: [], durumVerisi: tur.durumVerisi };
    },
  };
}

const SABITLER: DersSabitleri = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  ADET: { deger: 0.01, kaynakIzi: 'UCT88WB1' },
};

describe('K · kalıp arayüzü + bellek içi tur motoru', () => {
  const ilk = MUMLAR[20]!;
  let simdi = ilk.openTime; // 21. mumun açılışı: canlı fiyat = o mumun açılışı
  const canli = (yasMs = 1_000): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat: ilk.open, zamanMs: simdi - yasMs });
  const motor = () => new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [denemeKalibi()] });
  const sefer = (m: BellekTurMotoru, hedefTur = 2) =>
    m.seferAc({ userId: 'u1', dersId: 'P01', icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur, sabitler: SABITLER });

  beforeEach(() => {
    simdi = ilk.openTime;
  });

  it('ücret = fiyat × adet × oran → en yakın cent (terminal yuvarlaması)', () => {
    expect(dolumUcretiP1x(84_418, 0.01, 0.001)).toBe(84); // 0,84418 $ → 84 P1X
    expect(dolumUcretiP1x(84_450, 0.01, 0.001)).toBe(84); // 0,8445 $ → 84 (Math.round: 84,45)
    expect(dolumUcretiP1x(84_460, 0.01, 0.001)).toBe(84); // 84,46
    expect(dolumUcretiP1x(84_500, 0.01, 0.001)).toBe(85); // 84,5 → 85
    expect(() => dolumUcretiP1x(1, 1, Number.NaN)).toThrow();
  });

  it('tek açık sefer: aynı ders ikinci kez açılınca ilk sefer döner', () => {
    const m = motor();
    expect(sefer(m).id).toBe(sefer(m).id);
    expect(m.seferler.size).toBe(1);
  });

  it('idemKey: aynı tur iki kez açılmaz (ikinci çağrı yan etkisiz)', () => {
    const m = motor();
    const s = sefer(m);
    const a = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k1', oyuncuKarari: true });
    const b = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.009 }, canli: canli(), idemKey: 'k1', oyuncuKarari: true });
    expect(b).toBe(a);
    expect(m.turlar.size).toBe(1);
    expect(a.dolumlar).toHaveLength(1);
    expect(a.kararAniMs).toBe(simdi);
  });

  it('MARKET_OFFLINE: bayat ya da gelecekten gelen canlı fiyatla tur BAŞLAMAZ (409)', () => {
    const m = motor();
    const s = sefer(m);
    const ac = (c: CanliFiyat | null) => () => m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: c, idemKey: `k-${Math.random()}`, oyuncuKarari: true });
    for (const c of [canli(TAZE_MS + 1), canli(-SAAT_KAYMASI_MS - 1), canli(-2_000), null]) {
      let hata: unknown;
      try { ac(c)(); } catch (h) { hata = h; }
      expect(hata).toBeInstanceOf(TrainHatasi);
      expect((hata as TrainHatasi).kod).toBe('MARKET_OFFLINE');
      expect((hata as TrainHatasi).http).toBe(409);
    }
    expect(m.turlar.size).toBe(0);
    expect(ac(canli(TAZE_MS))).not.toThrow(); // sınır: yaş = TAZE_MS tazedir
    // S-P08 saat: borsa damgası 170 ms ileride (ölçülen kayma) ve tam SAAT_KAYMASI_MS ileride → taze (her biri yeni seferde; hedef tur 1)
    for (const yas of [-170, -SAAT_KAYMASI_MS]) {
      const m2 = motor();
      const s2 = sefer(m2);
      expect(m2.turAc({ seferId: s2.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(yas), idemKey: 'k', oyuncuKarari: true }).seferId).toBe(s2.id);
    }
  });

  it('S-P08 saat: canliTazeMi borsa saati kaymasını SAAT_KAYMASI_MS kadar tolere eder; ötesi bayat (dürüst OFFLINE)', () => {
    const c = (zamanMs: number): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat: 1, zamanMs });
    const t = 1_790_000_000_000;
    expect(SAAT_KAYMASI_MS).toBe(1_000);
    // (a) ölçülen kayma: mark 132–170 ms ileride → taze
    expect([canliTazeMi(c(t + 132), t, TAZE_MS), canliTazeMi(c(t + 170), t, TAZE_MS)]).toEqual([true, true]);
    // (b) 2 sn ileri → bayat
    expect(canliTazeMi(c(t + 2_000), t, TAZE_MS)).toBe(false);
    // (c) sınırlar: ileri SAAT_KAYMASI_MS taze, +1 bayat; geri TAZE_MS taze, +1 bayat
    expect([canliTazeMi(c(t + SAAT_KAYMASI_MS), t, TAZE_MS), canliTazeMi(c(t + SAAT_KAYMASI_MS + 1), t, TAZE_MS)]).toEqual([true, false]);
    expect([canliTazeMi(c(t - TAZE_MS), t, TAZE_MS), canliTazeMi(c(t - TAZE_MS - 1), t, TAZE_MS)]).toEqual([true, false]);
    // ileri damganın yaşı 0 sayılır: tazeMs = 0 iken bile kayma içindeki ileri örnek tazedir, geri 1 ms değildir
    expect([canliTazeMi(c(t + 500), t, 0), canliTazeMi(c(t), t, 0), canliTazeMi(c(t - 1), t, 0)]).toEqual([true, true, false]);
    // fiyat şartları değişmedi
    expect([canliTazeMi({ ...c(t), fiyat: 0 }, t, TAZE_MS), canliTazeMi({ ...c(t), fiyat: NaN }, t, TAZE_MS), canliTazeMi(null, t, TAZE_MS)]).toEqual([false, false, false]);
  });

  it('geçersiz karar 400, kapalı seferde tur 409', () => {
    const m = motor();
    const s = sefer(m);
    expect(() => m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: -1 }, canli: canli(), idemKey: 'x', oyuncuKarari: true })).toThrow(TrainHatasi);
    s.durum = 'BITTI';
    try {
      m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'y', oyuncuKarari: true });
      throw new Error('atmalıydı');
    } catch (h) {
      expect((h as TrainHatasi).kod).toBe('CAMPAIGN_CLOSED');
    }
  });

  it('kapanmamış mum karar vermez; kapanmış mumla KAPANDI; terminal tur no-op', () => {
    const m = motor();
    const s = sefer(m);
    const t = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k', oyuncuKarari: true });
    // saat 21. mumun içinde: o mum henüz kapanmadı → kalıba gitmez
    simdi = ilk.openTime + 10 * 60_000;
    m.mumlariIsle(t.id, MUMLAR.slice(20, 21));
    expect(t.durum).toBe('ACIK');
    expect(t.sonIslenenMumMs).toBeNull();
    // kapanışlar geçti: yalnız kapanmış olanlar sırayla işlenir
    simdi = MUMLAR[40]!.closeTime + 1;
    m.mumlariIsle(t.id, MUMLAR.slice(20, 50));
    expect(t.durum).toBe('KAPANDI');
    expect(t.kapatan).toBe('SUNUCU');
    expect(t.gecisler).toEqual([['ACIK', 'KAPANDI']]);
    expect(t.dolumlar).toHaveLength(2);
    expect(t.ucretP1x).toBe(t.dolumlar[0]!.ucretP1x + t.dolumlar[1]!.ucretP1x);
    expect(Number.isInteger(t.netP1x)).toBe(true);
    expect(t.kapanisMumMs).toBeLessThanOrEqual(MUMLAR[40]!.openTime);
    expect(s.bakiyeP1x).toBe(1_000_000 + t.netP1x!);
    expect(bitenDeneyimMi(t)).toBe(true);
    // aynı tur ikinci kez kapanmaz
    const once = JSON.stringify(t);
    simdi = MUMLAR[78]!.closeTime + 1;
    m.mumlariIsle(t.id, MUMLAR);
    m.voidEt(t.id, 'deneme');
    expect(JSON.stringify(t)).toBe(once);
    expect(s.bitenTur).toBe(1);
  });

  it('hedef tura ulaşınca sefer BITTI', () => {
    const m = motor();
    const s = sefer(m, 1);
    const t = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k', oyuncuKarari: true });
    simdi = MUMLAR[78]!.closeTime + 1;
    m.mumlariIsle(t.id, MUMLAR.slice(20));
    expect(t.durum).toBe('KAPANDI');
    expect(s.durum).toBe('BITTI');
  });

  it('VOID: kayıt kalır; bakiye, biten tur, seri yok', () => {
    const m = motor();
    const s = sefer(m);
    const t = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k', oyuncuKarari: true });
    m.voidEt(t.id, 'market data unavailable');
    expect(t.durum).toBe('VOID');
    expect(t.netP1x).toBeNull();
    expect(s.bakiyeP1x).toBe(1_000_000);
    expect(s.bitenTur).toBe(0);
    expect(bitenDeneyimMi(t)).toBe(false);
    expect(m.turlar.has(t.id)).toBe(true);
  });

  it('oyuncu kararı olmayan KAPANDI tur biten deneyim değil (KARAR 9b)', () => {
    expect(bitenDeneyimMi({ oyuncuKarari: false, durum: 'KAPANDI' })).toBe(false);
    expect(bitenDeneyimMi({ oyuncuKarari: true, durum: 'KACIRILDI_GECERLI' })).toBe(false);
    expect(bitenDeneyimMi({ oyuncuKarari: true, durum: 'KAPANDI' })).toBe(true);
    const m = motor();
    const s = sefer(m);
    const t = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k', oyuncuKarari: false });
    expect(t.kararAniMs).toBeNull();
  });

  it('izinsiz geçiş (ACIK → BEKLIYOR) reddedilir, tur değişmez', () => {
    const m = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [denemeKalibi({ kapanistaGecis: 'BEKLIYOR' })] });
    const s = sefer(m);
    const t = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k', oyuncuKarari: true });
    simdi = MUMLAR[78]!.closeTime + 1;
    expect(() => m.mumlariIsle(t.id, MUMLAR.slice(20))).toThrow(/izinsiz geçiş ACIK → BEKLIYOR/);
    expect(t.durum).toBe('ACIK');
    expect(t.dolumlar).toHaveLength(1);
  });

  it('kalıpta kararVer yoksa açık tur kararı 400', () => {
    const m = motor();
    const s = sefer(m);
    const t = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { esik: 0.002 }, canli: canli(), idemKey: 'k', oyuncuKarari: true });
    expect(() => m.kararVer(t.id, {}, canli())).toThrow(TrainHatasi);
  });
});

// ─── İ · içerik deposu ──────────────────────────────────────────────────────

describe('İ · içerik deposu', () => {
  it('gerçek depo yüklenir; sayaçlar TÜRETİLİR', () => {
    const ic = trainIcerigiOku();
    expect(ic.kok).toBe(trainIcerikKoku());
    expect(ic.sayaclar.toplamDers).toBe(ic.dersler.size);
    expect(ic.sayaclar.yayindakiDers).toBe([...ic.dersler.values()].filter((d) => d.durum === 'yayinda').length);
    expect(Object.keys(ic.sayaclar.yollar)).toEqual(ic.manifest.yollar.map((y) => y.id));
  });

  it('sema.json = Zod\'dan üretilen (bayat değil)', () => {
    const dosya = JSON.parse(fs.readFileSync(path.join(trainIcerikKoku(), 'sema.json'), 'utf-8'));
    expect(dosya).toEqual(trainSemaJson());
  });
});

// ─── N · nöbet + yükleyici mutasyonu ────────────────────────────────────────

type Ders = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Fikstür (TEST METNİ — ürün dersi değil; TS-3 gerçek dersleri yazar). */
function gecerliDers(): Ders {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? 'Test lesson for the gate' : 'Kapı için deneme dersi',
    vaat: dil === 'en' ? 'Ten rounds on BTC, 15m candles' : 'BTC üzerinde on tur, 15m mumlar',
    nasilCalisir: dil === 'en' ? ['Each fill pays a 0.1% fee.', 'The candle decides the result.'] : ['Her dolum %0,1 ücret öder.', 'Sonucu mum verir.'],
    sonucCumleleri: { kar: dil === 'en' ? 'The candle closed above your line.' : 'Mum çizginin üstünde kapandı.' },
  });
  return {
    id: 'X01', kavramlar: ['T024'], tur: 'KARAR', kalip: 'tp-sl-tur', yol: 'deneme-yolu', durum: 'taslak', durumTr: 'pending',
    icerikSurumu: 1,
    sabitler: { FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' }, IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' } },
    metin: { en: metin('en'), tr: metin('tr') },
    sorular: [{
      id: 'q1', bicim: 'tanima-turu', kurulum: { aralik: '15m', kosul: 'kirilim-20' },
      soru: { en: 'Is this candle a breakout?', tr: 'Bu mum bir kırılım mı?' },
      secenekler: [{ id: 'evet', metin: { en: 'BREAKOUT', tr: 'KIRILIM' } }, { id: 'hayir', metin: { en: 'INSIDE', tr: 'İÇERİDE' } }],
      puanlama: { kural: 'kirilim-20' },
      neden: { en: 'Close above the 20-candle high.', tr: 'Kapanış 20 mumun tepesinin üstünde.' },
    }],
    telif: { skor: null, bayrakli: null, adIsabeti: null, olcumTarihi: null },
    pilotKaynagi: null,
  };
}
function gecerliManifest(): Ders {
  return {
    surum: 1,
    yollar: [{ id: 'deneme-yolu', ad: { en: 'Test path', tr: 'Deneme yolu' }, sira: 1, dersler: ['X01'], kapanis: 'X01', rozetId: null }],
    ustalik: { onKosul: 'deneme-yolu', dersler: [] },
  };
}

function fikstur(ders: Ders | null, manifest: Ders, ekDosya?: [string, string]): string {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-nobet-'));
  const ev = path.join(kok, 'src/content/sk/train');
  fs.mkdirSync(path.join(ev, 'dersler'), { recursive: true });
  fs.mkdirSync(path.join(kok, 'src/content/sk/kaynak-izi'), { recursive: true });
  fs.copyFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), path.join(kok, 'src/content/sk/kaynak-izi/kayit.json'));
  fs.writeFileSync(path.join(ev, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.writeFileSync(path.join(ev, 'index.json'), JSON.stringify(manifest));
  if (ders) fs.writeFileSync(path.join(ev, 'dersler', `${String(ders.id).toLowerCase()}.json`), JSON.stringify(ders));
  if (ekDosya) fs.writeFileSync(path.join(ev, 'dersler', ekDosya[0]), ekDosya[1]);
  return kok;
}
const nobet = (kok: string) => spawnSync('python3', [NOBET, '--kok', kok], { encoding: 'utf8' });
const yukle = (kok: string) => () => trainIcerigiOku(path.join(kok, 'src/content/sk/train'));

describe('N · nöbet + yükleyici mutasyonu', () => {
  const kokler: string[] = [];
  afterAll(() => {
    for (const k of kokler) fs.rmSync(k, { recursive: true, force: true });
  });
  const kur = (...a: Parameters<typeof fikstur>) => {
    const k = fikstur(...a);
    kokler.push(k);
    return k;
  };

  it('kontrol: geçerli fikstür iki kapıdan da geçer; sayaçlar türer', () => {
    const k = kur(gecerliDers(), gecerliManifest());
    const r = nobet(k);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('ders 1 (taslak 1');
    const ic = yukle(k)();
    expect(ic.sayaclar).toEqual({
      toplamDers: 1, yayindakiDers: 0, durumlar: { taslak: 1, denetimli: 0, yayinda: 0 },
      yollar: { 'deneme-yolu': { ders: 1, yayindaki: 0 } }, ustalik: { ders: 0, yayindaki: 0 },
    });
  });

  it('ölçülemedi: sema.json yoksa 2 (temiz değil)', () => {
    const k = kur(gecerliDers(), gecerliManifest());
    fs.rmSync(path.join(k, 'src/content/sk/train/sema.json'));
    expect(nobet(k).status).toBe(2);
  });

  const yayinda = (d: Ders) => {
    d.durum = 'yayinda';
    d.durumTr = 'onayli';
    d.telif = { skor: 0.01, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' };
    return d;
  };

  // [ad, ders değişikliği, manifest değişikliği, nöbet yasası, yükleyici de reddeder mi]
  const MUTASYONLAR: Array<[string, (d: Ders) => void, (m: Ders) => void, string, boolean]> = [
    ['TR başlık yok', (d) => { delete d.metin.tr.baslik; }, () => {}, 'T1 ŞEMA', true],
    ['başlık bütçeyi aşar (35)', (d) => { d.metin.en.baslik = 'A'.repeat(35); d.metin.tr.baslik = 'B'.repeat(35); }, () => {}, '35 > 34 karakter', false],
    ['etiket bütçeyi aşar (33)', (d) => { d.sorular[0].secenekler[0].metin.tr = 'K'.repeat(33); }, () => {}, '33 > 32 karakter', false],
    ['TR/EN > 1,30', (d) => { d.metin.tr.nasilCalisir[1] = 'Sonucu hep kapanmış mum verir; tahmin değil.'; }, () => {}, 'TR/EN ×', false],
    ['kaynak izi kaydı yok', (d) => { d.sabitler.FEE.kaynakIzi = 'ZZ000000'; }, () => {}, 'T4 KAYNAK İZİ', true],
    ['sabitte kaynak izi alanı yok', (d) => { delete d.sabitler.FEE.kaynakIzi; }, () => {}, 'T1 ŞEMA', true],
    ['yayinda ama telif ölçülmedi', (d) => { yayinda(d).telif = { skor: null, bayrakli: null, adIsabeti: null, olcumTarihi: null }; }, () => {}, 'T6 YAYIN', true],
    ['yayinda ama telif bayraklı', (d) => { yayinda(d).telif.bayrakli = 1; }, () => {}, 'T6 YAYIN', true],
    ['yayinda ama ad isabeti', (d) => { yayinda(d).telif.adIsabeti = 2; }, () => {}, 'T6 YAYIN', true],
    ['yayinda ama TR pending', (d) => { yayinda(d).durumTr = 'pending'; }, () => {}, 'T6 YAYIN', true],
    ['telif alanı yok', (d) => { delete d.telif; }, () => {}, 'T1 ŞEMA', true],
    ['soruda cevap anahtarı', (d) => { d.sorular[0].dogru = 'evet'; }, () => {}, 'T1 ŞEMA', true],
    ['tanıma turunda neden yok', (d) => { delete d.sorular[0].neden; }, () => {}, 'T1 ŞEMA', true],
    ['manifestte elle sayaç', () => {}, (m) => { m.toplamDers = 1; }, 'T1 ŞEMA', true],
    ['kapanış yolun dışında', () => {}, (m) => { m.yollar[0].kapanis = 'X02'; }, 'T1 MANİFEST', true],
    ['ders yolda listeli değil', () => {}, (m) => { m.yollar[0].dersler = ['X01', 'X09']; }, 'T1 MANİFEST', true],
    ['TR çevrilmemiş', (d) => { d.metin.tr.vaat = d.metin.en.vaat; }, () => {}, 'T2 EN/TR', false],
    ['sayı farklı', (d) => { d.metin.tr.vaat = 'BTC üzerinde on iki tur, 5m mumlar'; }, () => {}, 'T2 EN/TR', false],
    ['iskelet farklı (nasilCalisir uzunluğu)', (d) => { d.metin.tr.nasilCalisir.pop(); }, () => {}, 'T2 EN/TR', false],
    ['korunmuş ad TR\'de yok', (d) => { d.metin.tr.vaat = 'Bitcoin üzerinde on tur, 15m mumlar'; }, () => {}, 'T2 ÖZEL AD', false],
  ];

  it.each(MUTASYONLAR)('mutasyon · %s → kırmızı', (_ad, dersDegis, manifestDegis, yasa, yukleyiciReddeder) => {
    const d = gecerliDers();
    const m = gecerliManifest();
    dersDegis(d);
    manifestDegis(m);
    const k = kur(d, m);
    const r = nobet(k);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(yasa);
    if (yukleyiciReddeder) expect(yukle(k)).toThrow(TrainIcerikHatasi);
  });

  it('enKalir: bilerek EN kalan alan T2 dışıdır', () => {
    const d = gecerliDers();
    d.metin.tr.vaat = d.metin.en.vaat;
    d.enKalir = ['metin.*.vaat'];
    expect(nobet(kur(d, gecerliManifest())).status).toBe(0);
  });

  it('yayın kapısı geçen ders iki kapıdan da geçer', () => {
    const k = kur(yayinda(gecerliDers()), gecerliManifest());
    expect(nobet(k).status).toBe(0);
    expect(yukle(k)().sayaclar.yayindakiDers).toBe(1);
  });

  it('dosya adı ≠ kimlik → kırmızı', () => {
    const d = gecerliDers();
    const k = kur(null, gecerliManifest(), ['x99.json', JSON.stringify(d)]);
    expect(nobet(k).stdout).toContain('dosya adı x01.json olmalı');
    expect(yukle(k)).toThrow(/dosya adı x01.json olmalı/);
  });
});

// ─── Ö · KARAR 4/35 ödül tablosu ────────────────────────────────────────────

const ODUL_NOBETI = path.join(KOK, 'tools/nobet/sk_odul_tablosu_guard.py');
const odulTablosuDosyasi = () => JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/odul/tablo.json'), 'utf-8')) as Ders;

describe('Ö · ödül tablosu (KARAR 35)', () => {
  const kokler: string[] = [];
  afterAll(() => {
    for (const k of kokler) fs.rmSync(k, { recursive: true, force: true });
  });
  /** Fikstür kökü: tablo + kayıt + train/sema.json + gerçek `sk-train/` kodu (O5 taraması için). */
  const kur = (tablo: Ders, ekKod?: string) => {
    const k = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-odul-nobet-'));
    kokler.push(k);
    for (const d of ['src/content/sk/odul', 'src/content/sk/kaynak-izi', 'src/content/sk/train']) fs.mkdirSync(path.join(k, d), { recursive: true });
    fs.writeFileSync(path.join(k, 'src/content/sk/odul/tablo.json'), JSON.stringify(tablo));
    fs.copyFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), path.join(k, 'src/content/sk/kaynak-izi/kayit.json'));
    fs.copyFileSync(path.join(KOK, 'src/content/sk/train/sema.json'), path.join(k, 'src/content/sk/train/sema.json'));
    fs.cpSync(path.join(KOK, 'src/features/sk-train'), path.join(k, 'src/features/sk-train'), { recursive: true });
    if (ekKod) fs.writeFileSync(path.join(k, 'src/features/sk-train/deneme.ts'), ekKod);
    return k;
  };
  const odulNobeti = (k: string) => spawnSync('python3', [ODUL_NOBETI, '--kok', k], { encoding: 'utf8' });

  it('depodaki tablo: dört sabit satır + T4/T5 içerikten (TS-K), hepsi null + EOH8K4VS → okuyucu hiçbir şey vermez', () => {
    const t = odulTablosu();
    // TS-K: dört sabit olay (T1·T2·T3·T6) + içerikten türeyen satırlar — yol kapanışı (T5) her manifest yolu için,
    // ders koşulu (T4) koşul taşıyan dersler için (KARAR 35 a; EK-1 §2). Sayı yok → hepsi null.
    const ic = trainIcerigiOku();
    const beklenen = [
      ...TRAIN_SABIT_OLAYLARI,
      ...ic.manifest.yollar.map((y) => TRAIN_ODUL_OLAYLARI.yolKapandi(y.id)),
      ...['P02', 'P04'].map((d) => TRAIN_ODUL_OLAYLARI.dersKosulu(d)),
    ];
    expect([...t.satirlar.keys()].sort()).toEqual([...beklenen].sort());
    for (const o of TRAIN_SABIT_OLAYLARI) expect(t.satirlar.has(o)).toBe(true);
    for (const s of t.satirlar.values()) expect(s).toMatchObject({ gold: null, rozetId: null, sezon: null, kaynakIzi: 'EOH8K4VS' });
    for (const o of [...TRAIN_SABIT_OLAYLARI, TRAIN_ODUL_OLAYLARI.yolKapandi('deneme-yolu'), TRAIN_ODUL_OLAYLARI.dersKosulu('P02')]) {
      expect(odulSatiri(t, o)).toBeUndefined();
    }
    expect(odulTablosuOku(odulTablosuDosyasi()).satirlar.size).toBe(beklenen.length);
    const r = odulNobeti(KOK);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('ödül yoksa DTO\'da `odul` alanı YOK; değer gelirse yalnız o değerler', () => {
    const tur = {
      id: 't', seferId: 's', userId: 'u', sira: 1, kalip: 'tp-sl-tur', durum: 'KAPANDI', sembol: 'BTCUSDT', aralik: '15m',
      acilisMumMs: 1n, kapanisMumMs: 2n, kararJson: {}, sonucJson: {}, netP1x: 0n, ucretP1x: 0n, oyuncuKarari: true,
      kararAni: new Date(0), kapatan: 'SUNUCU', sinyalId: null, idemKey: 'k', olusturuldu: new Date(0), kapandi: new Date(1), dolumlar: [],
    } as unknown as Parameters<typeof turDto>[0];
    expect(turDto(tur, odulSatiri(odulTablosu(), TRAIN_ODUL_OLAYLARI.turKapandi))).not.toHaveProperty('odul');
    const tablo = odulTablosuDosyasi();
    tablo.satirlar[1].rozetId = 'rozet-deneme'; // yapı sınaması: rozet var, sayı yok
    expect(odulSatiri(odulTablosuOku(tablo), TRAIN_ODUL_OLAYLARI.seferBitti)).toEqual({ gold: null, rozetId: 'rozet-deneme', sezon: null });
  });

  it('kontrol: kararlaşmış sayı KENDİ kaydıyla iki kapıdan da geçer (yapı sınaması)', () => {
    const tablo = odulTablosuDosyasi();
    tablo.satirlar[0] = { ...tablo.satirlar[0], gold: 0, kaynakIzi: 'UCT88WB1' }; // 0 = kararlaşmış sıfır ≠ null
    expect(odulSatiri(odulTablosuOku(tablo), TRAIN_ODUL_OLAYLARI.turKapandi)).toEqual({ gold: 0, rozetId: null, sezon: null });
    expect(odulNobeti(kur(tablo)).status).toBe(0);
  });

  // [ad, tablo değişikliği, ek kod, nöbet yasası, okuyucu da reddeder mi]
  const MUTASYONLAR: Array<[string, (t: Ders) => void, string | undefined, string, boolean]> = [
    ['null → sayı literali ("sayı yok" koduyla)', (t) => { t.satirlar[0].gold = 25; }, undefined, 'O4 SAYI ↔ KAYNAK', true],
    ['sezon null → sayı ("sayı yok" koduyla)', (t) => { t.satirlar[2].sezon = 3; }, undefined, 'O4 SAYI ↔ KAYNAK', true],
    ['kaynakIzi silindi', (t) => { delete t.satirlar[1].kaynakIzi; }, undefined, 'O2 KAYNAK İZİ', true],
    ['kaynakIzi 7 karakter', (t) => { t.satirlar[1].kaynakIzi = 'EOH8K4V'; }, undefined, 'O2 KAYNAK İZİ', true],
    ['kaynakIzi kayıtta yok', (t) => { t.satirlar[1].kaynakIzi = 'ZZ000000'; }, undefined, 'kayıtta yok', true],
    ['olay tekrarı', (t) => { t.satirlar.push({ ...t.satirlar[0] }); }, undefined, 'O3 OLAY: train.tur.kapandi tekrar', true],
    ['Train sözlüğü dışı olay', (t) => { t.satirlar.push({ ...t.satirlar[0], olay: 'train.tur.bitti' }); }, undefined, 'Train sözlüğünde yok', true],
    ['zorunlu satır eksik', (t) => { t.satirlar.splice(2, 1); }, undefined, 'O6 DOĞUM: train.sefer.iflas', true],
    ['gold negatif', (t) => { t.satirlar[0].gold = -1; }, undefined, 'O1 ŞEMA', true],
    ['fazla alan', (t) => { t.satirlar[0].miktar = null; }, undefined, 'O1 ŞEMA', true],
    ['sk-train kodunda gold literali', () => {}, 'export const odulMiktari = { gold: 25 }\n', 'O5 KODDA GOLD', false],
    ['sk-train kodunda "25 gold"', () => {}, 'export const metin = `+25 gold`\n', 'O5 KODDA GOLD', false],
  ];

  it.each(MUTASYONLAR)('mutasyon · %s → kırmızı', (_ad, degis, ekKod, yasa, okuyucuReddeder) => {
    const tablo = odulTablosuDosyasi();
    degis(tablo);
    const r = odulNobeti(kur(tablo, ekKod));
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(yasa);
    if (okuyucuReddeder) expect(() => odulTablosuOku(tablo)).toThrow(OdulTablosuHatasi);
  });

  it('ölçülemedi: tablo yoksa 2 (temiz değil)', () => {
    const k = kur(odulTablosuDosyasi());
    fs.rmSync(path.join(k, 'src/content/sk/odul/tablo.json'));
    expect(odulNobeti(k).status).toBe(2);
  });
});

// ─── R · rota (DB) ──────────────────────────────────────────────────────────

describe('R · /sk/train kapısı', () => {
  const UID = 'sk_train_sozlesme_oyuncu_01';
  const tok = `Bearer ${createMockAnonToken(UID)}`;
  const al = (yol: string) => request(app).get(yol).set('Authorization', tok);

  /** `allowUserIds` = testçi listesi: bayrak dünyaya kapalıyken listedekiler görür. Liste yoksa payload SİLİNİR. */
  async function bayrak(key: string, enabled: boolean, allowUserIds?: string[]) {
    const payload = allowUserIds ? { allowUserIds } : Prisma.DbNull;
    await prisma.featureFlag.upsert({
      where: { key },
      update: { enabled, rolloutPercent: 100, payload },
      create: { key, enabled, rolloutPercent: 100, description: 'test', payload },
    });
    try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
  }

  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await resetDatabase();
    await prisma.user.create({
      data: { id: UID, username: UID.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    });
    await bayrak(SK_KAPI_BAYRAGI, true);
  }, 60_000);

  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.close();
    await prisma.$disconnect();
  });

  it('tohum: boş tabloda SK_TRAIN_ENABLED kapalı doğar', async () => {
    await prisma.featureFlag.deleteMany({ where: { key: 'SK_TRAIN_ENABLED' } });
    await seedPhaseFlags();
    const satir = await prisma.featureFlag.findUniqueOrThrow({ where: { key: 'SK_TRAIN_ENABLED' } });
    expect(satir.enabled).toBe(false);
  });

  it('D · beş tablo + kısmi tekil + eşleyiciler (DTO şemaya uyar, ödül alanı yalnız verilince)', async () => {
    const sefer = { userId: UID, dersId: 'P01', icerikSurumu: 1, baslangicP1x: 1_000_000n, bakiyeP1x: 1_000_000n, hedefTur: 10 };
    const s1 = await prisma.skTrainSefer.create({ data: sefer });
    expect([s1.durum, s1.bitenTur, s1.bitti, s1.karneJson]).toEqual(['ACIK', 0, null, null]);
    await expect(prisma.skTrainSefer.create({ data: sefer })).rejects.toMatchObject({ code: 'P2002' }); // tek açık sefer
    const sinyalVeri = {
      dersId: 'P02', sembol: 'BTCUSDT', aralik: '15m', mumMs: BigInt(MUMLAR[40]!.openTime), yon: 'LONG',
      pencereBitis: new Date(MUMLAR[41]!.closeTime + 1), kuralJson: { kural: 'deneme' },
    };
    const sinyal = await prisma.skTrainSinyal.create({ data: sinyalVeri });
    await expect(prisma.skTrainSinyal.create({ data: sinyalVeri })).rejects.toMatchObject({ code: 'P2002' }); // global, mum başına bir
    const turVeri = {
      seferId: s1.id, userId: UID, sira: 1, kalip: 'tp-sl-tur', sembol: 'BTCUSDT', aralik: '15m', kararJson: { esik: 0.002 },
      oyuncuKarari: true, kararAni: new Date(MUMLAR[20]!.openTime), idemKey: 'ts0-k1', sinyalId: sinyal.id,
    };
    const tur = await prisma.skTrainTur.create({ data: turVeri });
    expect([tur.durum, tur.ucretP1x, tur.kapatan, tur.netP1x]).toEqual(['BEKLIYOR', 0n, null, null]);
    await expect(prisma.skTrainTur.create({ data: { ...turVeri, sira: 2 } })).rejects.toMatchObject({ code: 'P2002' }); // idemKey
    await prisma.skTrainDolum.create({
      data: { turId: tur.id, zaman: new Date(MUMLAR[20]!.openTime), fiyat: MUMLAR[20]!.open, adet: '0.01', yon: 'BUY', ucretP1x: 84n, kaynak: 'canli-1s' },
    });
    const il = await prisma.skTrainIlerleme.create({ data: { userId: UID, dersId: 'P01' } });
    expect([il.bitenSefer, il.enIyiKarneJson, il.sonOynama]).toEqual([0, null, null]);

    const dolu = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: s1.id }, include: { turlar: { include: { dolumlar: true } } } });
    const dto = seferDto(dolu, null);
    expect(zarf(SeferDtoSemasi).parse({ data: dto }).data).toEqual(dto);
    expect(dto).not.toHaveProperty('odul');
    expect(dto.turlar[0]).toMatchObject({ sira: 1, durum: 'BEKLIYOR', karar: { esik: 0.002 }, kararAni: new Date(MUMLAR[20]!.openTime).toISOString(), sinyalId: sinyal.id });
    expect(dto.turlar[0]!.dolumlar[0]).toEqual({ zaman: new Date(MUMLAR[20]!.openTime).toISOString(), fiyat: String(MUMLAR[20]!.open), adet: '0.01', yon: 'BUY', ucretP1x: 84, kaynak: 'canli-1s' });
    // Ödül alanı yalnız KARAR 4 tablosu satır verince (test değeri; ürün sayısı tablodan gelir).
    expect(turDto(dolu.turlar[0]!, { gold: 1, rozetId: null, sezon: null }).odul).toEqual({ gold: 1, rozetId: null, sezon: null });
    expect(sinyalDto(sinyal)).toMatchObject({ yon: 'LONG', mumMs: MUMLAR[40]!.openTime, kural: { kural: 'deneme' } });
    expect(ilerlemeDersDto(il)).toEqual({ dersId: 'P01', bitenSefer: 0, enIyiKarne: null, sonOynama: null });

    // Sefer biter → aynı derste yeni açık sefer serbest; sinyal silinirse tur kalır (SetNull).
    await prisma.skTrainSefer.update({ where: { id: s1.id }, data: { durum: 'BITTI', bitti: new Date() } });
    await expect(prisma.skTrainSefer.create({ data: sefer })).resolves.toMatchObject({ durum: 'ACIK' });
    await prisma.skTrainSinyal.delete({ where: { id: sinyal.id } });
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).sinyalId).toBeNull();
  });

  it('kapı bayrağa bağlı: sonda ucu kapalıyken 404, açıkken 200; yazılmamış uç → 404', async () => {
    const yigin = (trainRouter as unknown as { stack: Array<{ route?: { path: string } }> }).stack;
    const once = yigin.length;
    trainRouter.get('/__ts0-sonda', (_q, s) => {
      s.json({ data: 'sonda' });
    });
    try {
      await bayrak('SK_TRAIN_ENABLED', false);
      expect((await al('/sk/train/__ts0-sonda')).status).toBe(404);
      expect((await al('/sk/train/home')).status).toBe(404);
      await bayrak('SK_TRAIN_ENABLED', false, ['baska_bir_testci_000000001']);
      expect((await al('/sk/train/__ts0-sonda')).status).toBe(404); // listede değil
      await bayrak('SK_TRAIN_ENABLED', false, [UID]); // testçi: dünyaya kapalı, ona açık
      expect((await al('/sk/train/__ts0-sonda')).status).toBe(200);
      await bayrak('SK_TRAIN_ENABLED', true);
      const acik = await al('/sk/train/__ts0-sonda');
      expect(acik.status).toBe(200);
      expect(acik.body).toEqual({ data: 'sonda' });
      // Yapılmamış şey gösterilmez: router'da KAYITLI OLMAYAN her §3.4 yolu bayrak açıkken de 404.
      const kayitli = new Set(yigin.map((l) => l.route?.path).filter(Boolean));
      const yazilmamis = ['/home', '/dersler', '/yollar', '/ilerleme', '/sinyaller'].filter((y) => !kayitli.has(y));
      for (const y of yazilmamis) expect((await al(`/sk/train${y}`)).status).toBe(404);
    } finally {
      yigin.splice(once); // yalnız sonda katmanı sökülür
      await bayrak('SK_TRAIN_ENABLED', false);
    }
    expect(yigin).toHaveLength(once);
  });
});
