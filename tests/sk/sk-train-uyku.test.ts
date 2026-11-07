/**
 * TRAIN · 4a S-TRAIN-UYKU (2026-11-02) — uykudaki tur (ACIK, mum bekleyen öğesi yok) hatta işlenmez; oyuncu yeni öğe
 * ekleyince imleç tek adımda hattın ulaşacağı yere atlar. Plan: `P09-EXPIRE-TASLAK-2026-11-02.md` d1 §2.8 (D2 + D4) ·
 * `P04-EXPIRE-OLCUM-2026-11-02.md` §3.3 4a. Davranış değişmez, yeni ham değer yok (SURESI_DOLDU · zil 4b/4c'de).
 *
 *  T — tarama: `uykuda` kancası yalnız `rejim` (P09) ve `bolge` (P04)'te; öteki kalıpların açık turu ya süreli
 *      (karar/tutma penceresi) ya da izlenen öğeli (açık pozisyon) — DURUM 4a
 *  S — saf: `uykuda` doğruluk tablosu · `uyananImlec` (14 gün = 1344 × 15m · 20 160 × 1m, tek adım)
 *  D — DB, gerçek vektör mumları, iki yol yan yana: atlamalı (kayıt) · atlamasız (`uykuda` kancası sökülmüş kayıt =
 *      bugünkü yol). (a) uykuda hat tikleri: satır yazımı 0 (`xmin` değişmez) · mum isteği 0 · `ilerlet` 0;
 *      (b) uyanış: `ilerlet` 0, imleç = son hazır mum, sonuç (iç durum + imleç + sefer DTO) atlamasız yolla birebir;
 *      (c) açık öğeli tur: iki yolda aynı yazım ve aynı DTO (öteki sk-train süitleri de değişmeden yeşil)
 *      d1 Z3 (bilerek fark, yalnız hata yolu): hat uykuyu yürümediyse aradaki kaydı eksik mum atlamalı yolda kilidi
 *      durdurmaz (mum istenmez); atlamasız yol 409 MARKET_OFFLINE (MUM_EKSIK) atardı — sonuç değeri değişmez
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { trainIcerigiOku } from '../../src/features/sk-train/icerik.yukleyici';
import { TrainHatasi, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { bolgeKalibi, type Bolge, type BolgeTurDurumu } from '../../src/features/sk-train/kalip/bolge';
import { beklenenKutuSonMumMs, rejimKalibi, rejimSabitleri, type Okuma, type RejimTurDurumu } from '../../src/features/sk-train/kalip/rejim';
import { MUM_GECIKME_MS, MumHatti, sonHazirMumMs, uyananImlec, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
type Kayitli = ReturnType<typeof trainKalipKaydi>[number];
const KOK = path.join(__dirname, '../..');
const oku = (f: string): Herhangi => JSON.parse(fs.readFileSync(path.join(KOK, f), 'utf8'));
const mum = (r: (number | string)[]): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });
const V9 = oku('tests/sk/train/vektorler/p09.json');
const V4 = oku('tests/sk/train/vektorler/p04.json');
const P09: DersSabitleri = oku('src/content/sk/train/dersler/p09.json').sabitler;
const P04: DersSabitleri = oku('src/content/sk/train/dersler/p04.json').sabitler;
const SB = rejimSabitleri(P09);
const M15: Mum[] = V9.mumlar15m.map(mum);
const M1: Mum[] = V4.mumlar1m.map(mum);
const M5: Mum[] = V4.mumlar5m.map(mum);
const GUN = 86_400_000;

// ═══ T · S ═════════════════════════════════════════════════════════════════════

describe('T · tarama: uyuyan şekil yalnız rejim (P09), bolge (P04) ve kabul-ret (P17)', () => {
  it('`uykuda` kancası tam bu iki kalıpta; öteki kalıplar uyumaz (bugünkü yol)', () => {
    expect(trainKalipKaydi().filter((k) => typeof k.uykuda === 'function').map((k) => k.id).sort()).toEqual(['bolge', 'kabul-ret', 'rejim']); // S-P17-2: P17 P04 şekliyle uyur (bölge var, açık yok)
  });
  it('Z2: `uykuda` taşıyan kalıp kopuş VOID kancası taşımaz (kopuş taraması ham imleçle `kismiVoid`e gider)', () => {
    expect(trainKalipKaydi().filter((k) => typeof k.uykuda === 'function' && typeof k.kopusVoidEdilirMi === 'function').map((k) => k.id)).toEqual([]);
  });
});

describe('S · saf: uykuda doğruluk tablosu · uyananImlec', () => {
  const okuma = (st: Okuma['st']) => ({ id: st, st }) as unknown as Okuma;
  const bolge = (st: Bolge['st']) => ({ id: st, st }) as unknown as Bolge;
  it('P09: okuması var ve hiçbiri `run` değil → uyur; okumasız ya da açık okumalı → uyumaz', () => {
    const u = (okumalar: Okuma[]) => rejimKalibi.uykuda!(P09, { okumalar } as RejimTurDurumu);
    expect([u([]), u([okuma('run')]), u([okuma('range'), okuma('run')])]).toEqual([false, false, false]);
    expect([u([okuma('range')]), u([okuma('trend'), okuma('mixed')]), u([okuma('void')])]).toEqual([true, true, true]);
  });
  it('P04: bölgesi var ve hiçbiri `wait`/`eval` değil → uyur', () => {
    const u = (bolgeler: Bolge[]) => bolgeKalibi.uykuda!(P04, { bolgeler } as BolgeTurDurumu);
    expect([u([]), u([bolge('wait')]), u([bolge('eval')]), u([bolge('held'), bolge('wait')])]).toEqual([false, false, false, false]);
    expect([u([bolge('held')]), u([bolge('broken'), bolge('flat')]), u([bolge('expired')]), u([bolge('void')])]).toEqual([true, true, true, true]);
  });
  it('uyananImlec: 14 günlük uyku tek adımda son hazır muma (1344 × 15m · 20 160 × 1m); ileri imleç geri gitmez; imleçsiz null', () => {
    const t0 = 1_793_000_000_000 - (1_793_000_000_000 % 900_000);
    // son hazır mum = imleç + 14 gün: o mum kapanıp gecikme geçince (sıradaki mumun içinde)
    const simdi = t0 + 14 * GUN + 900_000 + 30_000;
    const simdi1 = t0 + 14 * GUN + 60_000 + 30_000;
    expect((uyananImlec('15m', t0, simdi)! - t0) / 900_000).toBe(1344);
    expect((uyananImlec('1m', t0, simdi1)! - t0) / 60_000).toBe(20_160);
    expect(uyananImlec('15m', t0, simdi)).toBe(sonHazirMumMs('15m', simdi));
    expect(uyananImlec('15m', simdi, simdi)).toBe(simdi);
    expect(uyananImlec('15m', null, simdi)).toBeNull();
  });
});

// ═══ D · DB ════════════════════════════════════════════════════════════════════

const UID = 'sk_train_uyku_oyuncu_01';
const ICERIK = trainIcerigiOku(); // gerçek depo: P04 + P09 yayında
let simdi = 0;
let canli: CanliFiyat | null = null;
const istek: Record<string, number> = {};
/** Kaydı «olmayan» mumlar (Z3): kaynak bu açılış anlarını vermez — borsanın boşluğu gibi. */
const eksik = new Set<number>();
const ilerlet: Record<string, number> = {};
const kaynak: MumKaynagi = {
  async getir(_s, aralik, bas, limit) {
    istek[aralik] = (istek[aralik] ?? 0) + 1;
    const dizi = aralik === '15m' ? M15 : aralik === '1m' ? M1 : aralik === '5m' ? M5 : [];
    return dizi.filter((m) => m.openTime >= bas && m.closeTime < simdi && !eksik.has(m.openTime)).slice(0, limit); // yalnız kapanmış (borsa gibi)
  },
};
/** Kayıt; `ilerlet` sayılır. Atlamasız yol = `uykuda` kancası sökülmüş kayıt (bugünkü davranış). */
function kaliplar(atlamasiz: boolean): readonly Kayitli[] {
  return trainKalipKaydi().map((k) => {
    if (k.id !== 'rejim' && k.id !== 'bolge') return k;
    const sayan = { ...k, ilerlet: (...a: Parameters<Kayitli['ilerlet']>) => ((ilerlet[k.id] = (ilerlet[k.id] ?? 0) + 1), k.ilerlet(...a)) } as Kayitli;
    return atlamasiz ? ({ ...sayan, uykuda: undefined } as Kayitli) : sayan;
  });
}
function kur(atlamasiz: boolean) {
  const kayit = kaliplar(atlamasiz);
  const ortam: TurOrtami = {
    db: prisma,
    saat: () => simdi,
    tazeMs: TAZE_MS,
    canli: { son: async () => canli },
    kaliplar: () => kayit,
    icerik: () => ICERIK,
    bildir: async () => undefined,
    pushIptal: async () => undefined,
    yayinla: async () => undefined,
    kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
    islemKaydi: { getir: async () => null },
    mumlar: kaynak,
    uyu: async (ms) => void (simdi += ms),
    rastgele: () => 0.5,
  };
  const svc = new TurServisi(ortam);
  return { svc, hat: new MumHatti(svc, kaynak) };
}
const sifirla = () => {
  for (const k of Object.keys(istek)) delete istek[k];
  for (const k of Object.keys(ilerlet)) delete ilerlet[k];
};
const xmin = async (id: string) => (await prisma.$queryRaw<{ x: string }[]>`SELECT xmin::text AS x FROM "SkTrainTur" WHERE id = ${id}`)[0]!.x;
const ic = async (id: string) => {
  const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id } });
  const m = motorOku(t.sonucJson);
  return { durum: t.durum, imlec: m.sonIslenenMumMs, durumVerisi: m.durumVerisi as Herhangi };
};
/** Sefer DTO'su, sürümden bağımsız alanlar olmadan (satır kimliği · gerçek saatli `olusturuldu`/`acildi`). */
const dto = async (svc: TurServisi, seferId: string) =>
  JSON.parse(JSON.stringify(await svc.sefer(UID, seferId), (k, v) => (['id', 'seferId', 'olusturuldu', 'acildi'].includes(k) ? undefined : v)));
async function tikler(hat: MumHatti, bas: number, son: number, adim: number) {
  for (let t = bas; t <= son; t += adim) {
    simdi = t;
    await hat.tikle(new Date(t));
  }
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
}, 60_000);
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});
async function temiz() {
  await resetDatabase();
  await prisma.user.create({
    data: { id: UID, username: 'truyku_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  sifirla();
  eksik.clear();
}
beforeEach(temiz, 60_000);

describe('D · P09 rejim: k2 → ~9 gün uyku → k110 (gerçek 15m mumlar)', () => {
  const [v1, v2] = ['k2', 'k110'].map((id) => V9.okumalar.find((z: Herhangi) => z.id === id));
  const an = (ms: number) => {
    simdi = ms + 200;
    canli = { sembol: 'BTCUSDT', fiyat: M15.filter((m) => m.closeTime < ms).slice(-1)[0]!.close, zamanMs: ms };
  };
  const kilitle = (svc: TurServisi, seferId: string, v: Herhangi, id: string) =>
    svc.turAc(UID, seferId, { kalip: 'rejim', karar: { rejim: 'TREND', kutuSonMumMs: beklenenKutuSonMumMs(SB, v.kilitMs) } }, id);

  async function senaryo(atlamasiz: boolean) {
    const { svc, hat } = kur(atlamasiz);
    an(v1.kilitMs);
    const { sefer } = await svc.seferAc(UID, 'P09', 'en');
    const { tur } = await kilitle(svc, sefer.id, v1, 'u-1');
    await tikler(hat, Math.ceil(simdi / SB.IVMS) * SB.IVMS + 6_000, v1.winEnd + 6_000, SB.IVMS); // (c) açık okuma: her mum
    const uyurken = await ic(tur.id);
    expect(uyurken.durumVerisi.okumalar.map((z: Okuma) => z.st)).toEqual([v1.beklenen.st]); // k2 sonuçlandı → uyur
    // (a) uyku: 6 saatte bir tik, k110 kilidine dek
    sifirla();
    const x0 = await xmin(tur.id);
    await tikler(hat, v1.winEnd + 6 * 3_600_000, v2.kilitMs - 60_000, 6 * 3_600_000);
    const uyku = { yazildi: (await xmin(tur.id)) !== x0, istek: istek['15m'] ?? 0, ilerlet: ilerlet.rejim ?? 0, imlec: (await ic(tur.id)).imlec };
    const uykuDto = await dto(svc, sefer.id);
    // (b) uyanış: k110 kilidi aynı tura
    sifirla();
    an(v2.kilitMs);
    const b = await kilitle(svc, sefer.id, v2, 'u-2');
    expect(b.tur.id).toBe(tur.id);
    const uyanis = { ilerlet: ilerlet.rejim ?? 0, imlec: (await ic(tur.id)).imlec, istek15: istek['15m'] ?? 0 };
    await tikler(hat, Math.ceil(simdi / SB.IVMS) * SB.IVMS + 6_000, v2.winEnd + 6_000, SB.IVMS);
    const son = await ic(tur.id);
    return { uyurken, uyku, uykuDto, uyanis, son, sonDto: await dto(svc, sefer.id) };
  }

  it('(a) uykuda tik: yazım 0 · mum isteği 0 · ilerlet 0; (b) uyanış: ilerlet 0, imleç son hazır mum; sonuç atlamasız yolla birebir', async () => {
    const A = await senaryo(false);
    await resetDatabase();
    await prisma.user.create({ data: { id: UID, username: 'truyku_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') } });
    sifirla();
    const B = await senaryo(true);
    const uykuMumu = (v2.kilitMs - v1.winEnd) / SB.IVMS;
    expect(uykuMumu).toBeGreaterThan(800); // ~9 gün (vektörün izin verdiği en uzun uyku)
    expect(A.uyurken).toEqual(B.uyurken); // (c) açık okumalı yol iki yolda birebir (iç durum + imleç)
    // (a)
    expect(A.uyku).toEqual({ yazildi: false, istek: 0, ilerlet: 0, imlec: A.uyurken.imlec });
    expect(B.uyku.yazildi).toBe(true); // bugünkü yol: her tikte yazar
    expect(B.uyku.ilerlet).toBeGreaterThan(800);
    // (b) uyanış: atlamalı yolda mum işlenmez, imleç tek adımda hattın ulaşacağı yere
    expect(A.uyanis).toEqual({ ilerlet: 0, imlec: sonHazirMumMs('15m', v2.kilitMs + 200), istek15: 1 }); // tek istek = kilidin kutusu
    expect(A.uyanis.imlec).toBe(B.uyanis.imlec); // atlamasız yol aynı imlece karar öncesi mumları yürüyerek varır
    // uyku DTO'su (sıradaki değerlendirme dahil) ve son durum iki yolda birebir; k110 vektörle birebir
    expect(A.uykuDto).toEqual(B.uykuDto);
    expect(A.son).toEqual(B.son);
    expect(A.sonDto).toEqual(B.sonDto);
    expect(A.son.durum).toBe('ACIK'); // 2 okuma: tur boyu (3) dolmadı → yine uyur
    expect(A.son.durumVerisi.okumalar.map((z: Okuma) => [z.id, z.st, z.endClose, z.sahte])).toEqual([
      ['u-1', v1.beklenen.st, v1.beklenen.endClose, v1.beklenen.sahte],
      ['u-2', v2.beklenen.st, v2.beklenen.endClose, v2.beklenen.sahte],
    ]);
  }, 180_000);

  it('Z3 (bilerek fark): hat uykuyu yürümediyse aradaki eksik mum atlamalı yolda kilidi durdurmaz; atlamasız yol 409 MARKET_OFFLINE', async () => {
    const sonuc: Record<string, unknown> = {};
    for (const atlamasiz of [false, true]) {
      await temiz();
      const { svc, hat } = kur(atlamasiz);
      an(v1.kilitMs);
      const { sefer } = await svc.seferAc(UID, 'P09', 'en');
      const { tur } = await kilitle(svc, sefer.id, v1, 'u-1');
      await tikler(hat, Math.ceil(simdi / SB.IVMS) * SB.IVMS + 6_000, v1.winEnd + 6_000, SB.IVMS);
      // uyku boyunca hat tiklemedi (ör. worker kapalı); k2'den 2 gün sonraki bir mumun kaydı yok (k110 kutusundan çok önce)
      eksik.add(Math.floor((v1.winEnd + 2 * GUN) / SB.IVMS) * SB.IVMS);
      an(v2.kilitMs);
      try {
        const b = await kilitle(svc, sefer.id, v2, 'u-2');
        sonuc[atlamasiz ? 'atlamasiz' : 'atlamali'] = { tur: b.tur.id === tur.id, imlec: (await ic(tur.id)).imlec };
      } catch (h) {
        if (!(h instanceof TrainHatasi)) throw h;
        sonuc[atlamasiz ? 'atlamasiz' : 'atlamali'] = { kod: h.kod, http: h.http, neden: (h.ayrinti as Herhangi)?.neden };
      }
    }
    expect(sonuc).toEqual({
      atlamali: { tur: true, imlec: sonHazirMumMs('15m', v2.kilitMs + 200) }, // kilit kabul, imleç tek adım (boşluk istenmedi)
      atlamasiz: { kod: 'MARKET_OFFLINE', http: 409, neden: 'MUM_EKSIK' }, // bugünkü yol: karar öncesi yürüyüş boşluğa takılır
    });
  }, 180_000);

  it('(a) 14 gün uyku: tik başına yazım 0 · mum isteği 0; sefer DTO sıradaki değerlendirmeyi hattın ulaşacağı yerden verir', async () => {
    const { svc, hat } = kur(false);
    an(v1.kilitMs);
    const { sefer } = await svc.seferAc(UID, 'P09', 'en');
    const { tur } = await kilitle(svc, sefer.id, v1, 'u-1');
    await tikler(hat, Math.ceil(simdi / SB.IVMS) * SB.IVMS + 6_000, v1.winEnd + 6_000, SB.IVMS);
    sifirla();
    const x0 = await xmin(tur.id);
    const imlec = (await ic(tur.id)).imlec!;
    await tikler(hat, v1.winEnd + GUN, v1.winEnd + 14 * GUN, GUN); // vektörün ötesi: mum yok — atlamalı yol istemez de
    expect([(await xmin(tur.id)) === x0, istek['15m'] ?? 0, ilerlet.rejim ?? 0, (await ic(tur.id)).imlec]).toEqual([true, 0, 0, imlec]);
    const s = await svc.sefer(UID, sefer.id);
    expect(new Date(s.siradakiTur!).getTime()).toBe(sonHazirMumMs('15m', simdi) + 2 * SB.IVMS + MUM_GECIKME_MS);
  }, 120_000);
});

describe('D · P04 bolge: kirildi-destek → ~12,7 sa uyku → sinir-sure-dolarken-ilk-nokta-degdi (gerçek 1m/5m mumlar)', () => {
  const c = (id: string) => V4.cizimler.find((x: Herhangi) => x.id === id);
  const [c1, c2] = [c('kirildi-destek'), c('sinir-sure-dolarken-ilk-nokta-degdi')];
  async function ciz(svc: TurServisi, seferId: string | null, z: Herhangi, k: string) {
    simdi = Math.max(z.kilitMs, Math.floor(z.kilitMs / 300_000) * 300_000 + MUM_GECIKME_MS); // `sk-train-541` ile aynı kilit anı
    canli = { sembol: 'BTCUSDT', fiyat: z.kilitFiyat, zamanMs: simdi };
    const id = seferId ?? (await svc.seferAc(UID, 'P04', 'en')).sefer.id;
    return { seferId: id, tur: (await svc.turAc(UID, id, { kalip: 'bolge', karar: { cizim: z.cizim } }, k)).tur };
  }
  async function senaryo(atlamasiz: boolean) {
    const { svc, hat } = kur(atlamasiz);
    const { seferId, tur } = await ciz(svc, null, c1, 'z-1');
    const DK = 60_000;
    await tikler(hat, Math.ceil(simdi / DK) * DK + 6_000, c1.beklenen.son.resT + 11 * DK + 6_000, 10 * DK); // (c) aktif bölge
    const uyurken = await ic(tur.id);
    expect(uyurken.durumVerisi.bolgeler.map((z: Bolge) => z.st)).toEqual(['broken']); // → uyur
    sifirla();
    const x0 = await xmin(tur.id);
    await tikler(hat, uyurken.imlec! + 30 * DK, c2.kilitMs - 2 * DK, 30 * DK);
    const uyku = { yazildi: (await xmin(tur.id)) !== x0, istek: istek['1m'] ?? 0, ilerlet: ilerlet.bolge ?? 0, imlec: (await ic(tur.id)).imlec };
    const uykuDto = await dto(svc, seferId);
    sifirla();
    const b = await ciz(svc, seferId, c2, 'z-2');
    expect(b.tur.id).toBe(tur.id);
    const uyanis = { ilerlet: ilerlet.bolge ?? 0, imlec: (await ic(tur.id)).imlec };
    await tikler(hat, Math.ceil(simdi / DK) * DK + 6_000, c2.beklenen.son.resT + 11 * DK + 6_000, 10 * DK);
    const son = await ic(tur.id);
    return { uyurken, uyku, uykuDto, uyanis, son, sonDto: await dto(svc, seferId) };
  }

  it('(a) uykuda tik: yazım 0 · 1m mum isteği 0 · ilerlet 0; (b) uyanış: ilerlet 0, imleç son hazır 1m mum; sonuç atlamasız yolla birebir', async () => {
    const A = await senaryo(false);
    await resetDatabase();
    await prisma.user.create({ data: { id: UID, username: 'truyku_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') } });
    sifirla();
    const B = await senaryo(true);
    expect((c2.kilitMs - A.uyurken.imlec!) / 60_000).toBeGreaterThan(700); // ~12,7 sa uyku (~760 dakika mumu)
    expect(A.uyurken).toEqual(B.uyurken); // (c) aktif bölgeli yol iki yolda birebir (iç durum + imleç)
    expect(A.uyku).toEqual({ yazildi: false, istek: 0, ilerlet: 0, imlec: A.uyurken.imlec });
    expect(B.uyku.yazildi).toBe(true);
    expect(B.uyku.ilerlet).toBeGreaterThan(700);
    expect(A.uyanis).toEqual({ ilerlet: 0, imlec: sonHazirMumMs('1m', simdiAni(c2)) });
    // atlamasız yolda bölge eklemenin karar öncesi mumu yok: imleç hattın son tikinde kalır, sonraki tikte aynı yere yürür
    expect(B.uyanis.imlec!).toBeLessThanOrEqual(A.uyanis.imlec!);
    expect(A.uykuDto).toEqual(B.uykuDto);
    // z-2 sonuçlanınca tur yine uyur: atlamalı yolda imleç orada durur (yazım yok), atlamasız yol her tikte yürür —
    // iç durum ve DTO (sıradaki değerlendirme dahil, `uyananImlec`) birebir
    expect([A.son.durum, A.son.durumVerisi]).toEqual([B.son.durum, B.son.durumVerisi]);
    expect(A.son.imlec!).toBeLessThan(B.son.imlec!);
    expect(A.sonDto).toEqual(B.sonDto);
    expect(A.son.durumVerisi.bolgeler.map((z: Bolge) => [z.id, z.st, z.touchT ?? null, z.resT])).toEqual([
      ['z-1', c1.beklenen.son.st, c1.beklenen.son.touchT, c1.beklenen.son.resT],
      ['z-2', c2.beklenen.son.st, c2.beklenen.son.touchT ?? null, c2.beklenen.son.resT],
    ]);
  }, 240_000);
});

function simdiAni(z: Herhangi): number {
  return Math.max(z.kilitMs, Math.floor(z.kilitMs / 300_000) * 300_000 + MUM_GECIKME_MS);
}
