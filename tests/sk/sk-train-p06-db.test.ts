/**
 * S-P06 (P06-PLAN §3) — DB tur makinesi ile uçtan uca: gerçek P06 vektörü (`p06.json` S6 · BTC · $1.000 · 4 × 1m)
 * `TurServisi.mumlariIsle` ile (worker'ın yolu) işlenir; GET /sefer'in `gorunurDurum`u son taze canlı fiyatla
 * (`canliGorunur`) = `zamanaYaymaGorunurDurum`; kapanışta sefer karnesi (`karneJson`) cümle + not taşır;
 * bırakılan plan (VOID) canlı sayı göstermez. Yalnız `…_test` DB'ye yazar.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import prisma from '../../src/core/config/db';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi, zamanaYaymaGorunurDurum } from '../../src/features/sk-train/kalip.kayit';
import { fiyatOrnegi, type ZamanaYaymaDurumu, type ZamanaYaymaSonucu } from '../../src/features/sk-train/kalip/zamana-yayma';
import { zamanaYaymaCumleleri, zamanaYaymaKarneNotu } from '../../src/features/sk-train/sonuc.cumlesi';
import { SeferDtoSemasi, ZamanaYaymaGorunurDurumSemasi, ZamanaYaymaOnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema';
import type { TrainBildirimi } from '../../src/features/sk-train/bildirim';
import { TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const KOK = path.join(__dirname, '../..');
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler');
const V = (JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p06.json'), 'utf8')).vektorler as Herhangi[]).find((x) => x.ad.startsWith('S6'))!;

function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-p06-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'));
  for (const f of fs.readdirSync(DERS_DIZINI).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'));
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } };
    fs.writeFileSync(path.join(kok, 'dersler', f), JSON.stringify(y));
  }
  return trainIcerigiOku(kok);
}

const ICERIK = yayindaIcerik();
let simdi = 0;
let canli: CanliFiyat | null = null;
const ziller: TrainBildirimi[] = [];
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => (canli && canli.sembol === s ? canli : null) },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: async (b) => {
    ziller.push(b);
  },
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  derinlik: async () => ({ durum: 'OFFLINE', sebep: 'BAG' }),
});
const UID = 'sk_train_p06_oyuncu_01';

const mum = ([openTime, open, high, low, close]: [number, number, number, number, number]): Mum => ({ openTime, open, high, low, close, volume: 0, closeTime: openTime + 59_999 });
const kayitlar = (): Mum[] =>
  [...V.mumlar.map(mum), ...V.ornekler.map((o: Herhangi) => fiyatOrnegi(o.t, o.p, o.kaynak))].sort(
    (a, b) => a.openTime - b.openTime || (a.closeTime === a.openTime ? -1 : 0) - (b.closeTime === b.openTime ? -1 : 0),
  );

describe('S-P06 · DB: GET /sefer gorunurDurum + karne cümlesi (gerçek P06 vektörü S6)', () => {
  let svc: TurServisi;
  beforeAll(async () => {
    await resetDatabase();
    await prisma.user.create({
      data: { id: UID, username: UID.slice(-16), email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    });
  }, 60_000);
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await prisma.skTrainDolum.deleteMany({});
    await prisma.skTrainTur.deleteMany({});
    await prisma.skTrainSefer.deleteMany({});
    ziller.length = 0;
    simdi = V.baslangic.zamanMs + 500;
    canli = { sembol: V.karar.sembol, fiyat: V.baslangic.fiyat, zamanMs: V.baslangic.zamanMs };
    svc = new TurServisi(ortam());
  });

  async function planAc() {
    const s = (await svc.seferAc(UID, 'P06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'zamana-yayma', karar: V.karar });
    return { seferId: s.id, turId: tur.id };
  }
  /** Worker gibi: kayıtları zaman sırasıyla, sınır + 5 sn'de işler (`sinir`e kadar). */
  async function besle(turId: string, sinir = Infinity) {
    for (const m of kayitlar().filter((x) => x.openTime <= sinir)) {
      simdi = Math.max(simdi, m.closeTime + 5_001);
      const t = await svc.mumlariIsle(turId, [m], new Date(simdi));
      if (t.durum !== 'ACIK') return;
    }
  }
  const durumVerisi = async (turId: string) => motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as ZamanaYaymaDurumu;

  it('açık plan: gorunurDurum = son taze canlı fiyatla kalıp hesabı; bayat canlı → fiyat isteyen sayılar null (OFFLINE)', async () => {
    const { seferId, turId } = await planAc();
    const ilkParca = V.pilot.B.fills[1].t;
    await besle(turId, ilkParca); // 2. parça alındı
    const d = await durumVerisi(turId);
    expect(d.B.fills).toHaveLength(2);
    canli = { sembol: V.karar.sembol, fiyat: V.pilot.B.fills[1].p + 7.5, zamanMs: simdi - 1_000 };
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId));
    const g = ZamanaYaymaGorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum);
    expect(g).toEqual(zamanaYaymaGorunurDurum(d, canli, true));
    expect(g.canli).toEqual({ fiyat: canli.fiyat, zamanMs: canli.zamanMs });
    expect([g.parca, g.siradakiParcaMs]).toEqual([2, V.pilot.startAt + 2 * 60_000]);
    expect(g.fark).not.toBeNull();
    expect(g.turBitisMs).toBeNull(); // S-P06 d2: tur açık

    canli = { ...canli, zamanMs: simdi - TAZE_MS - 1 }; // bayat
    const b = ZamanaYaymaGorunurDurumSemasi.parse((await svc.sefer(UID, seferId)).turlar[0]!.gorunurDurum);
    expect(b).toEqual(zamanaYaymaGorunurDurum(d, null, true));
    expect([b.canli, b.fark, b.planlar.spread.net]).toEqual([null, null, null]);
    expect(s.araKarne).toBeNull(); // kapanan plan yok → ara karne yok
  });

  it('plan bitince: sefer BITTI, karne = plan + pilot dalı cümle + not; gorunurDurum canlı okumaz', async () => {
    const { seferId, turId } = await planAc();
    await besle(turId);
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId));
    expect([s.durum, s.turlar[0]!.durum]).toEqual(['BITTI', 'KAPANDI']);
    const k = s.karne as Herhangi;
    const sonuc = (s.turlar[0]!.sonuc ?? k.plan) as unknown as ZamanaYaymaSonucu;
    expect(k.plan.fark).toBe(V.pilot.karne.d); // aritmetik bit bit aynı (DB gidiş-dönüşü dahil)
    expect(k.defterFarki).toEqual({ farkP1x: V.p1x.spread.net - V.p1x.now.net, onde: null }); // S-P06 d1: başlık defterden
    expect(k.cumle).toEqual(zamanaYaymaCumleleri(sonuc));
    expect(k.cumle.map((x: Herhangi) => x.anahtar).slice(0, 2)).toEqual(['berabere', 'yumusatti']); // S6: pilot kaz null · yumusak
    expect(k.not).toEqual(zamanaYaymaKarneNotu());
    const g = ZamanaYaymaGorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum);
    expect([g.canli, g.fark, g.siradakiParcaMs, g.parca]).toEqual([null, null, null, V.karar.parca]);
    // S-P06 d2: turBitisMs = worker'ın turu kapattığı an (DB `kapandi`), plan saatinden sonra
    const satir = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
    expect(g.turBitisMs).toBe(satir.kapandi!.getTime());
    expect(g.turBitisMs).toBeGreaterThan(g.planBitisMs);
    // S4: worker'ın aldığı her parça zile tek kayıt (aksiyon değil → push yok), parça sırasıyla; tur zili ayrı
    const parcaZilleri = ziller.filter((z) => z.olay.startsWith(`tur:${turId}:parca:`));
    expect(parcaZilleri.map((z) => z.olay)).toEqual(V.pilot.B.fills.slice(1).map((_: unknown, i: number) => `tur:${turId}:parca:${i + 2}`));
    expect(parcaZilleri.every((z) => z.aksiyon === false)).toBe(true);
    expect(parcaZilleri[0]!.metin.en.govde).toMatch(new RegExp(`^Slice 2 / ${V.karar.parca} bought at \\$`));
    expect(parcaZilleri[0]!.metin.tr.govde).toMatch(new RegExp(`^Parça 2 / ${V.karar.parca} \\$`));
    expect(parcaZilleri[0]!.veri).toMatchObject({ parca: '2', toplamParca: String(V.karar.parca), turId, seferId });
  });

  it('kurulum önizlemesi (servis): açık seferde seçimin tutar/ücret/bitişi + canlı; kapalı seferde 409', async () => {
    const s = (await svc.seferAc(UID, 'P06', 'en')).sefer;
    const q = { sembol: V.karar.sembol, tutar: String(V.karar.tutar), parca: String(V.karar.parca), aralik: V.karar.aralik };
    const o = ZamanaYaymaOnizlemeDtoSemasi.parse(await svc.onizleme(UID, s.id, q));
    expect([o.ucret.now, o.ucret.spread, o.parcaUsd]).toEqual([V.p1x.now.ucret / 100, V.p1x.spread.ucret / 100, V.pilot.slice]);
    expect(o.bitisMs).toBe(simdi + V.karar.parca * 60_000);
    expect(o.canli[V.karar.sembol]).toEqual({ fiyat: canli!.fiyat, zamanMs: canli!.zamanMs });
    await expect(svc.onizleme(UID, s.id, { tutar: '7' })).rejects.toMatchObject({ kod: 'INVALID_DECISION' });
    expect(await prisma.skTrainTur.count()).toBe(0); // önizleme tur açmaz
  });

  it('plan bırakıldı (VOID): kayıt kalır, gorunurDurum canlı sayı göstermez; karne yok', async () => {
    const { seferId, turId } = await planAc();
    await besle(turId, V.pilot.B.fills[1].t);
    simdi += 1_000;
    await svc.kararVer(UID, turId, { karar: { eylem: 'birak' } });
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, seferId));
    expect([s.durum, s.turlar[0]!.durum]).toEqual(['ACIK', 'VOID']);
    const g = ZamanaYaymaGorunurDurumSemasi.parse(s.turlar[0]!.gorunurDurum);
    expect([g.canli, g.fark, g.parca]).toEqual([null, null, 2]);
    expect(s.araKarne).toBeNull();
  });
});
