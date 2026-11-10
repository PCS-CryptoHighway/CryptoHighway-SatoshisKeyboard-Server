/**
 * S-P18-M · fark okuyucu (P18-PLAN d1 E3 · §3 ders 10 · kabul S-P18-M a–f) — DB'siz.
 * (a) kline alan 9 (taker alış) ondalık dizgi olarak, Binance alan sırasıyla · (c) oluşan mum `sonHazirMumMs` ile
 * süzülür (yarım pencere ölçülmez) · (d) bağlam: `IstemciTurBaglami.farkMumlari` + `bekleyenleriDene` bağlamı +
 * `TurOrtami.farkMumlari` seçeneği (gerçek Binance'e gidilmez) · (f) önbellek: aynı anahtarda ikinci okumada ağ yok.
 */
import fs from 'fs';
import path from 'path';

import {
  FARK_DELIK_KESIN_MS,
  FARK_ONBELLEK_OMRU_MS,
  FarkOkumasiSuruyor,
  MUM_GECIKME_MS,
  farkOkuyucu,
  farkSatiri,
  sonHazirMumMs,
  type FarkKaynagi,
  type FarkMumu,
  type FarkOkuyucu,
} from '../../src/features/sk-train/mum.service';
import { TurServisi, varsayilanOrtam, type TurOrtami } from '../../src/features/sk-train/tur.service';

const DK = 60_000;
const CEYREK = 15 * DK;
const W = 1_790_000_100_000 - (1_790_000_100_000 % CEYREK); // 15m hizalı pencere açılışı

/** Binance `/api/v3/klines` satırı, gerçek biçim (12 alan; fiyat/hacim dizgi, zamanlar sayı). */
const satir = (acilis: number, ms: number, tb = '12.34500000', v = '20.00000000'): unknown[] => [
  acilis, '101.10000000', '102.20000000', '100.00000000', '101.50000000', v, acilis + ms - 1,
  '2030.00000000', 321, tb, '1250.12000000', '0',
];
const mumu = (acilis: number, tb = '12.34500000', v = '20.00000000'): FarkMumu => ({
  acilisMs: acilis, o: '101.10000000', h: '102.20000000', l: '100.00000000', c: '101.50000000', hacim: v, takerAlis: tb,
});

/** Sayaçlı sahte kaynak: istenen `startTime`dan `limit` satır; `olusan` true ise bir fazlası (oluşan mum) da döner. */
function sahte(aralikMs: number, ayar: { olusan?: boolean; delik?: number[]; yanit?: () => Promise<FarkMumu[] | null> } = {}) {
  const cagri: Array<[string, string, number, number]> = [];
  const k: FarkKaynagi = {
    async getir(s, a, bas, limit) {
      cagri.push([s, a, bas, limit]);
      if (ayar.yanit) return ayar.yanit();
      const n = limit + (ayar.olusan ? 1 : 0);
      return Array.from({ length: n }, (_, i) => bas + i * aralikMs)
        .filter((t) => !(ayar.delik ?? []).includes(t))
        .map((t) => mumu(t));
    },
  };
  return { k, cagri };
}

describe('S-P18-M (a) · farkSatiri: Binance alan sırası, alan 9, ondalık dizgi', () => {
  it('alan 9 taker alış (alan 10 quote değil), dizgiler bayt bayt korunur', () => {
    expect(farkSatiri(satir(W, CEYREK, '0.00012300'), '15m')).toEqual({
      acilisMs: W, o: '101.10000000', h: '102.20000000', l: '100.00000000', c: '101.50000000', hacim: '20.00000000', takerAlis: '0.00012300',
    });
  });

  it.each([
    ['10 alandan kısa', satir(W, CEYREK).slice(0, 9)],
    ['fiyat sayı (dizgi değil)', Object.assign(satir(W, CEYREK), { 1: 101.1 })],
    ['taker alış sayı', Object.assign(satir(W, CEYREK), { 9: 12.345 })],
    ['üslü dizgi', Object.assign(satir(W, CEYREK), { 9: '1e-8' })],
    ['eksi dizgi', Object.assign(satir(W, CEYREK), { 5: '-1.0' })],
    ['boş dizgi', Object.assign(satir(W, CEYREK), { 4: '' })],
    ['kapanış ≠ açılış + aralık − 1', Object.assign(satir(W, CEYREK), { 6: W + CEYREK })],
    ['açılış dizgi', Object.assign(satir(W, CEYREK), { 0: String(W) })],
    ['dizi değil', { 0: W }],
  ])('%s → null', (_ad, s) => {
    expect(farkSatiri(s, '15m')).toBeNull();
  });

  it('aralık 1m kapanışı ile sınanır', () => {
    expect(farkSatiri(satir(W, DK), '1m')).not.toBeNull();
    expect(farkSatiri(satir(W, DK), '15m')).toBeNull();
  });
});

describe('S-P18-M (c) · kapanmışlık süzgeci: oluşan mum dönmez', () => {
  it('startTime = W, pencere sürerken: hiç hazır mum yok → [] ve ağa gidilmez', async () => {
    const { k, cagri } = sahte(CEYREK, { olusan: true });
    const o = farkOkuyucu(k, { saat: () => 0 });
    expect(await o.oku('BTCUSDT', '15m', W, 1, W + 7 * DK)).toEqual([]);
    expect(await o.oku('BTCUSDT', '15m', W, 1, W + CEYREK + MUM_GECIKME_MS - 1)).toEqual([]); // sınırdan 4,999 sn sonra hâlâ değil
    expect(cagri).toHaveLength(0);
    expect(await o.oku('BTCUSDT', '15m', W, 1, W + CEYREK + MUM_GECIKME_MS)).toEqual([mumu(W)]);
    expect(cagri).toEqual([['BTCUSDT', '15m', W, 1]]);
  });

  it('kaynak oluşan mumu da verse süzülür: 1m × 15, pencerenin 10. dakikasında yalnız 9 kapanmış dakika döner (yarım pencere tutulmaz)', async () => {
    const { k, cagri } = sahte(DK, { olusan: true });
    const o = farkOkuyucu(k, { saat: () => 0 });
    const simdi = W + 9 * DK + 30_000;
    const r = await o.oku('BTCUSDT', '1m', W, 15, simdi);
    expect(r!.map((m) => m.acilisMs)).toEqual(Array.from({ length: 9 }, (_, i) => W + i * DK));
    expect(r!.every((m) => m.acilisMs <= sonHazirMumMs('1m', simdi))).toBe(true);
    expect(o.boyut()).toEqual({ girdi: 0, mum: 0 }); // eksik sonuç önbelleğe girmez
    const tam = await o.oku('BTCUSDT', '1m', W, 15, W + CEYREK + MUM_GECIKME_MS);
    expect(tam).toHaveLength(15);
    expect(cagri.map((c) => c[3])).toEqual([9, 15]);
  });

  it('ATR dilimi (100 + W = 101 mum) W kapanmadan istenirse son mum W − 15 dk', async () => {
    const { k } = sahte(CEYREK, { olusan: true });
    const o = farkOkuyucu(k, { saat: () => 0 });
    const bas = W - 100 * CEYREK;
    const r = await o.oku('ETHUSDT', '15m', bas, 101, W + 3 * DK);
    expect(r).toHaveLength(100);
    expect(r![r!.length - 1]!.acilisMs).toBe(W - CEYREK);
  });

  it('borsa deliği uydurulmaz: dizide eksik kalır, önbelleğe girmez', async () => {
    const { k, cagri } = sahte(DK, { delik: [W + 4 * DK] });
    const o = farkOkuyucu(k, { saat: () => 0 });
    const simdi = W + CEYREK + MUM_GECIKME_MS;
    const r = await o.oku('BTCUSDT', '1m', W, 15, simdi);
    expect(r).toHaveLength(14);
    expect(r!.some((m) => m.acilisMs === W + 4 * DK)).toBe(false);
    await o.oku('BTCUSDT', '1m', W, 15, simdi);
    expect(cagri).toHaveLength(2);
  });

  describe('X51 N3 · kesin delik (kapanışından FARK_DELIK_KESIN_MS sonra hâlâ eksik) tutulur, genç delik tutulmaz', () => {
    const delikKapanis = W + 4 * DK + DK; // W + 4 dk mumunun kapanışı (+ 1 ms sonrası)
    const oku2 = async (delik: number[], simdi: number, bas = W, n = 15) => {
      const { k, cagri } = sahte(DK, { delik });
      const o = farkOkuyucu(k, { saat: () => 0 });
      const r = await o.oku('BTCUSDT', '1m', bas, n, simdi);
      await o.oku('BTCUSDT', '1m', bas, n, simdi);
      return { r, cagri: cagri.length, boyut: o.boyut() };
    };

    it('tam sınırda kesin: ikinci okumada ağ yok, delik dizide eksik kalır; 1 ms önce yeniden istenir', async () => {
      const kesin = await oku2([W + 4 * DK], delikKapanis + FARK_DELIK_KESIN_MS);
      expect([kesin.r!.length, kesin.r!.some((m) => m.acilisMs === W + 4 * DK), kesin.cagri, kesin.boyut]).toEqual([14, false, 1, { girdi: 1, mum: 14 }]);
      const genc = await oku2([W + 4 * DK], delikKapanis + FARK_DELIK_KESIN_MS - 1);
      expect([genc.cagri, genc.boyut]).toEqual([2, { girdi: 0, mum: 0 }]);
    });

    it('iki delikten EN YENİSİ belirler: eski delik kesin, yeni delik genç → tutulmaz', async () => {
      const r = await oku2([W, W + 10 * DK], W + DK + FARK_DELIK_KESIN_MS + 9 * DK);
      expect(r.cagri).toBe(2);
    });

    it('aralığın hepsi kapanmamışsa (oluşan pencereye uzanan istek) eski delik de tutulmaz', async () => {
      const bas = W - 60 * DK;
      const r = await oku2([bas], W + 5 * DK + MUM_GECIKME_MS, bas, 75);
      expect([r.r!.length, r.cagri]).toEqual([64, 2]);
    });

    it('sınır P18 kartının son okumasından büyük (kart sonucu değişmez): WIN − 1 dk + DUE + gecikme + TRY_MS + RETRY < sınır', () => {
      const p18 = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/train/dersler/p18.json'), 'utf8')).sabitler as Record<string, { deger: number }>;
      const kartSonu = p18.WIN_MS!.deger - DK + p18.DUE_MS!.deger + MUM_GECIKME_MS + p18.TRY_MS!.deger + p18.RETRY_MS!.deger;
      expect([kartSonu, FARK_DELIK_KESIN_MS > kartSonu]).toEqual([19 * DK + 45_000, true]);
    });
  });

  it('ağ hatası → null (tutulmaz); hizasız pencere ve tavan dışı n RangeError', async () => {
    const { k, cagri } = sahte(DK, { yanit: async () => null });
    const o = farkOkuyucu(k, { saat: () => 0 });
    expect(await o.oku('BTCUSDT', '1m', W, 15, W + CEYREK + MUM_GECIKME_MS)).toBeNull();
    expect(await o.oku('BTCUSDT', '1m', W, 15, W + CEYREK + MUM_GECIKME_MS)).toBeNull();
    expect(cagri).toHaveLength(2);
    await expect(o.oku('BTCUSDT', '1m', W + 1, 15, W + CEYREK)).rejects.toThrow(RangeError);
    await expect(o.oku('BTCUSDT', '1m', W, 0, W + CEYREK)).rejects.toThrow(RangeError);
    await expect(o.oku('BTCUSDT', '1m', W, 1001, W + CEYREK)).rejects.toThrow(RangeError);
  });

  it('kaynak tekrarlı/sırasız/aralık dışı satır verse tekil, sıralı, aralık içi döner', async () => {
    const k: FarkKaynagi = { getir: async () => [mumu(W + DK), mumu(W), mumu(W + DK), mumu(W - DK), mumu(W + 2 * DK), mumu(W + 30_000)] };
    const o = farkOkuyucu(k, { saat: () => 0 });
    const r = await o.oku('BTCUSDT', '1m', W, 2, W + 2 * DK + MUM_GECIKME_MS);
    expect(r!.map((m) => m.acilisMs)).toEqual([W, W + DK]);
  });
});

describe('S-P18-M (f) · önbellek sembol|aralık|basMs|n', () => {
  const HAZIR = W + CEYREK + MUM_GECIKME_MS;

  it('aynı anahtar ikinci okumada ağ yok; dönen dizi ve nesneler kopya', async () => {
    const { k, cagri } = sahte(DK);
    const o = farkOkuyucu(k, { saat: () => 0 });
    const a = await o.oku('BTCUSDT', '1m', W, 15, HAZIR);
    a!.reverse();
    a![0]!.takerAlis = '999';
    const b = await o.oku('BTCUSDT', '1m', W, 15, HAZIR + 60 * DK);
    expect(cagri).toHaveLength(1);
    expect(b![0]).toEqual(mumu(W));
    expect(b!.map((m) => m.acilisMs)).toEqual(Array.from({ length: 15 }, (_, i) => W + i * DK));
    expect(o.boyut()).toEqual({ girdi: 1, mum: 15 });
    b!.length = 0; // önbellekten dönen dizi de kopya
    const c = await o.oku('BTCUSDT', '1m', W, 15, HAZIR);
    c![3]!.hacim = '0';
    expect((await o.oku('BTCUSDT', '1m', W, 15, HAZIR))![3]).toEqual(mumu(W + 3 * DK));
    expect(cagri).toHaveLength(1);
  });

  it('sembol, aralık, başlangıç ya da n farklıysa ayrı istek', async () => {
    const { k, cagri } = sahte(DK);
    const o = farkOkuyucu(k, { saat: () => 0 });
    await o.oku('BTCUSDT', '1m', W, 15, HAZIR);
    await o.oku('ETHUSDT', '1m', W, 15, HAZIR);
    await o.oku('BTCUSDT', '1m', W + DK, 14, HAZIR);
    await o.oku('BTCUSDT', '1m', W, 14, HAZIR);
    await o.oku('BTCUSDT', '15m', W, 1, HAZIR);
    expect(cagri.map((c) => c.join('|'))).toEqual([
      `BTCUSDT|1m|${W}|15`, `ETHUSDT|1m|${W}|15`, `BTCUSDT|1m|${W + DK}|14`, `BTCUSDT|1m|${W}|14`, `BTCUSDT|15m|${W}|1`,
    ]);
  });

  it('aynı anda süren istek paylaşılır: 50 eşzamanlı okuma → kaynakta tek istek', async () => {
    let coz!: (v: FarkMumu[]) => void;
    const cagri: number[] = [];
    const k: FarkKaynagi = { getir: () => (cagri.push(1), new Promise((r) => (coz = r))) };
    const o = farkOkuyucu(k, { saat: () => 0 });
    const hepsi = Promise.all(Array.from({ length: 50 }, () => o.oku('BTCUSDT', '15m', W, 1, HAZIR)));
    await Promise.resolve();
    coz([mumu(W)]);
    const r = await hepsi;
    expect(cagri).toHaveLength(1);
    expect(r.every((x) => x!.length === 1)).toBe(true);
  });

  it('ömür dolunca girdi düşer, kaynağa yeniden gidilir', async () => {
    let t = 0;
    const { k, cagri } = sahte(DK);
    const o = farkOkuyucu(k, { saat: () => t });
    await o.oku('BTCUSDT', '1m', W, 15, HAZIR);
    t = FARK_ONBELLEK_OMRU_MS;
    await o.oku('BTCUSDT', '1m', W, 15, HAZIR);
    expect(cagri).toHaveLength(1);
    t = FARK_ONBELLEK_OMRU_MS + 1;
    await o.oku('BTCUSDT', '1m', W, 15, HAZIR);
    expect(cagri).toHaveLength(2);
  });

  it('mum tavanı aşılınca en eski girdi düşer; tavandan büyük tek sonuç hiç tutulmaz', async () => {
    const { k, cagri } = sahte(DK);
    const o = farkOkuyucu(k, { mumTavani: 20, saat: () => 0 });
    await o.oku('A', '1m', W, 15, HAZIR);
    await o.oku('B', '1m', W, 15, HAZIR);
    expect(o.boyut()).toEqual({ girdi: 1, mum: 15 }); // A düştü
    await o.oku('B', '1m', W, 15, HAZIR);
    expect(cagri).toHaveLength(2);
    const o2 = farkOkuyucu(sahte(DK).k, { mumTavani: 14, saat: () => 0 });
    await o2.oku('A', '1m', W, 15, HAZIR);
    expect(o2.boyut()).toEqual({ girdi: 0, mum: 0 });
  });

  it('üretim ortamı tek fark okuyucusu taşır', () => {
    expect(typeof (varsayilanOrtam().farkMumlari as FarkOkuyucu | undefined)?.oku).toBe('function');
  });
});

describe('S-P18-M (d) · bağlamdan verilir: TurOrtami seçeneği → IstemciTurBaglami + bekleyenleriDene', () => {
  const SIMDI = W + CEYREK + MUM_GECIKME_MS + 2_000;
  function taklit(yanit?: () => Promise<FarkMumu[] | null>) {
    const okunan: Array<[string, string, number, number, number]> = [];
    const f: FarkOkuyucu = {
      async oku(s, a, b, n, simdi) {
        okunan.push([s, a, b, n, simdi]);
        return yanit ? yanit() : [mumu(b)];
      },
      boyut: () => ({ girdi: 0, mum: 0 }),
    };
    return { f, okunan };
  }

  it('IstemciTurBaglami.farkMumlari ortamın okuyucusunu bağlamın saatiyle çağırır', async () => {
    const { f, okunan } = taklit();
    const servis = new TurServisi({ ...varsayilanOrtam(), saat: () => SIMDI, farkMumlari: f } as TurOrtami);
    const b = (servis as unknown as { istemciBaglami: (...x: unknown[]) => { farkMumlari: (s: string, a: string, b: number, n: number) => Promise<FarkMumu[] | null> } })
      .istemciBaglami({ ders: { id: 'P18', sabitler: {} }, kalip: {} }, { id: 's1', bakiyeP1x: 0n, hedefTur: 1, bitenTur: 0 }, {}, null);
    expect(await b.farkMumlari('SOLUSDT', '15m', W, 1)).toEqual([mumu(W)]);
    expect(okunan).toEqual([['SOLUSDT', '15m', W, 1, SIMDI]]);
  });

  /** `bekleyenTara`nın okuduğu tek açık tur (DB taklidi; kalıp null döner → yazım yok). */
  function bekleyenServisi(f: FarkOkuyucu, kanca: (b: { farkMumlari: (s: string, a: string, b: number, n: number) => Promise<FarkMumu[] | null>; simdiMs: number }) => Promise<null>) {
    const satir = {
      id: 't1', seferId: 's1', kalip: 'fark-taklit', durum: 'ACIK', sembol: 'BTCUSDT', aralik: '-', kararJson: {}, acilisMumMs: null,
      oyuncuKarari: true, kapandi: null, dolumlar: [], sonucJson: { _motor: { sabitler: {}, acilisAniMs: 0, durumVerisi: {}, sonIslenenMumMs: null } },
    };
    const db = { skTrainTur: { findMany: async () => [satir] } };
    return new TurServisi({ ...varsayilanOrtam(), db, farkMumlari: f, kaliplar: () => [{ id: 'fark-taklit', bekleyenleriDene: kanca }] } as unknown as TurOrtami);
  }

  it('bekleyenleriDene bağlamı aynı okuyucuyu taramanın saatiyle verir', async () => {
    const { f, okunan } = taklit();
    let gelen: FarkMumu[] | null = null;
    const servis = bekleyenServisi(f, async (b) => {
      gelen = await b.farkMumlari('BTCUSDT', '1m', W, 15);
      return null;
    });
    expect(await servis.bekleyenTara(new Date(SIMDI))).toEqual({ okunan: 1, denenen: 0, yazilan: 0 });
    expect(gelen).toEqual([mumu(W)]);
    expect(okunan).toEqual([['BTCUSDT', '1m', W, 15, SIMDI]]);
  });

  it('X103 · bekleyenleriDene içinde askıda kalan okuma tiki tutmaz: FarkOkumasiSuruyor, tik 1 sn altında', async () => {
    const { f } = taklit(() => new Promise<FarkMumu[] | null>(() => undefined));
    let gelen: unknown = 'yok';
    const servis = bekleyenServisi(f, async (b) => {
      gelen = await b.farkMumlari('BTCUSDT', '1m', W, 15).catch((e: unknown) => e);
      return null;
    });
    const t0 = Date.now();
    await servis.bekleyenTara(new Date(SIMDI));
    expect(gelen).toBeInstanceOf(FarkOkumasiSuruyor);
    expect(Date.now() - t0).toBeLessThan(1_000);
  }, 10_000);

  it('seçenek verilmeyen ortamda servis kendi okuyucusunu kurar (tek örnek, çağrılar arası aynı)', () => {
    const { farkMumlari: _yok, ...ortam } = varsayilanOrtam();
    const servis = new TurServisi(ortam as TurOrtami) as unknown as { fark(): FarkOkuyucu };
    expect(servis.fark()).toBe(servis.fark());
  });
});
