/**
 * X104 (P18-PLAN §8 Y8 · K1 11-09): P18'in tik başına ayrı ağ payı. P10'un ortak `BEKLEYEN_TIK_TAVANI`ı değişmez, P18 ondan yemez ve
 * pay bitince ortağa taşmaz; kartlar sonraki tike kalır. Gerçek `bekleyenTara`, DB taklidi.
 */
import fs from 'fs';
import path from 'path';

import { AKIS_BEKLEYEN_PAYI, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { BEKLEYEN_TIK_TAVANI, TurServisi, varsayilanOrtam, type TurOrtami } from '../../src/features/sk-train/tur.service';

const satir = (id: string, kalip: string) => ({
  id, seferId: `s_${id}`, kalip, durum: 'ACIK', sembol: 'BTCUSDT', aralik: '-', kararJson: {}, acilisMumMs: null,
  oyuncuKarari: true, kapandi: null, dolumlar: [], sonucJson: { _motor: { sabitler: {}, acilisAniMs: 0, durumVerisi: {}, sonIslenenMumMs: null } },
});

function kur(adet: { p10: number; p18: number }, pay: number | null = AKIS_BEKLEYEN_PAYI, p18Once = false) {
  const alan = { p10: 0, p18: 0 };
  const sira: string[] = [];
  const kanca = (ad: 'p10' | 'p18') => async (b: { butce: { al(): boolean } }) => {
    if (b.butce.al()) { alan[ad] += 1; sira.push(ad); }
    return null;
  };
  const satirlar: Record<string, ReturnType<typeof satir>[]> = {
    ikili: Array.from({ length: adet.p10 }, (_, i) => satir(`p10_${i}`, 'ikili')),
    akis: Array.from({ length: adet.p18 }, (_, i) => satir(`p18_${i}`, 'akis')),
  };
  const db = { skTrainTur: { findMany: async ({ where }: { where: { kalip: string } }) => satirlar[where.kalip] ?? [] } };
  const ikili = { id: 'ikili', bekleyenleriDene: kanca('p10') };
  const akis = { id: 'akis', bekleyenleriDene: kanca('p18'), ...(pay === null ? {} : { bekleyenPayi: pay }) };
  const kaliplar = () => (p18Once ? [akis, ikili] : [ikili, akis]);
  return { alan, sira, servis: new TurServisi({ ...varsayilanOrtam(), db, kaliplar } as unknown as TurOrtami) };
}

describe('X104 · P18 ayrı bütçe payı', () => {
  it('P10 ortak tavanı doldursa da P18 aynı tikte payı kadar dener; P10 hakkı azalmaz', async () => {
    const { alan, servis } = kur({ p10: BEKLEYEN_TIK_TAVANI + 2, p18: 1 });
    const r = await servis.bekleyenTara(new Date(1_000));
    expect(alan).toEqual({ p10: BEKLEYEN_TIK_TAVANI, p18: 1 });
    expect(r.denenen).toBe(BEKLEYEN_TIK_TAVANI + 1);
  });

  it('P18 aynı tikte önce koşsa da P10 ortak tavanının tamamını alır', async () => {
    const { alan, sira, servis } = kur({ p10: BEKLEYEN_TIK_TAVANI + 2, p18: AKIS_BEKLEYEN_PAYI }, AKIS_BEKLEYEN_PAYI, true);
    await servis.bekleyenTara(new Date(1_000));
    expect(sira[0]).toBe('p18');
    expect(alan).toEqual({ p10: BEKLEYEN_TIK_TAVANI, p18: AKIS_BEKLEYEN_PAYI });
  });

  it('P18 payı doldurunca sonraki tike kalır, ortağa taşmaz: P10 azken bile', async () => {
    const { alan, servis } = kur({ p10: 1, p18: AKIS_BEKLEYEN_PAYI + 4 });
    const r = await servis.bekleyenTara(new Date(1_000));
    expect(alan).toEqual({ p10: 1, p18: AKIS_BEKLEYEN_PAYI });
    expect(r.denenen).toBe(1 + AKIS_BEKLEYEN_PAYI);
  });

  it('pay tik başına yenilenir', async () => {
    const { alan, servis } = kur({ p10: 0, p18: AKIS_BEKLEYEN_PAYI + 1 });
    await servis.bekleyenTara(new Date(1_000));
    await servis.bekleyenTara(new Date(2_000));
    expect(alan.p18).toBe(2 * AKIS_BEKLEYEN_PAYI);
  });

  it('payı olmayan kalıp bugünkü gibi ortak tavana tabidir', async () => {
    const { alan, servis } = kur({ p10: 0, p18: BEKLEYEN_TIK_TAVANI + 3 }, null);
    await servis.bekleyenTara(new Date(1_000));
    expect(alan.p18).toBe(BEKLEYEN_TIK_TAVANI);
  });

  it('kayıt: pay P18 sembol sayısına eşit, yalnız `akis`te', () => {
    const p18 = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../src/content/sk/train/dersler/p18.json'), 'utf-8'));
    expect(AKIS_BEKLEYEN_PAYI).toBe(String(p18.sabitler.SYMS.deger).split(',').length);
    const paylilar = trainKalipKaydi().filter((k) => k.bekleyenPayi !== undefined);
    expect(paylilar.map((k) => [k.id, k.bekleyenPayi])).toEqual([['akis', AKIS_BEKLEYEN_PAYI]]);
  });
});
