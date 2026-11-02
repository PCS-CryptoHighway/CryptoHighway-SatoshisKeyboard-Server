/**
 * TRAIN · S-P09-4 (2026-11-02) — yarım kalan P09 turu: son kilitten 7 gün tek dönüş zili, 14 gün SURESI_DOLDU.
 * Plan `P09-EXPIRE-TASLAK-2026-11-02.md` d1 §2 · §5 (karar P09-PLAN :422, KARAR 16; dayanak D1 + D2).
 *
 *  S — saf: süre sabitleri (ders JSON, kaynak izi) · `rejimSureDurumu` sınırları (−1 ms / tam an; çapa `lockT`, `resT`
 *      değil; açık okumada ve okumasız turda yok) · `sureTavani` kancası (zil kapanıştan önce, kapanışta yok) · karne
 *  B — bayrak `SK_TRAIN_SURE_TAVANI` tohumda, KAPALI doğar; kapalıyken tarama yazmaz, zil yok, yeni ham değer yok
 *  D — DB, gerçek P09 vektör mumları, gerçek `bildir` + gerçek `ilerleme.service` (ödül yolu sahte kanca DEĞİL):
 *      7. gün tek zil (yeniden başlatmada da tek satır) · 14. günde tur + sefer SURESI_DOLDU, kapatan SUNUCU,
 *      bitenTur 0, `turKapanisi` 0, `seferSonu` {sayildi:false}, ilerleme bitenSefer 0, karne rozet + sebep satırı,
 *      kapanışın TEK zili kalıbın cümlesi (genel tur zili yok) · yeni sefer açılır · yeniden kilit sayacı sıfırlar
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { PHASE_FLAG_SEED } from '../../src/features/configuration/feature-flag.service';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { bildir } from '../../src/features/sk-train/bildirim';
import { trainIcerigiOku } from '../../src/features/sk-train/icerik.yukleyici';
import { seferSonu, trainIlerleme, turKapanisi } from '../../src/features/sk-train/ilerleme.service';
import type { CanliFiyat, DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { REJIM_SURE_SABITLERI, beklenenKutuSonMumMs, rejimSabitleri, rejimSureDurumu, rejimSureSabitleri, type Okuma } from '../../src/features/sk-train/kalip/rejim';
import { MumHatti, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { IlerlemeDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema';
import { SK_TRAIN_SURE_TAVANI_BAYRAGI, TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const KOK = path.join(__dirname, '../..');
const oku = (f: string): Herhangi => JSON.parse(fs.readFileSync(path.join(KOK, f), 'utf8'));
const mum = (r: (number | string)[]): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });
const V9 = oku('tests/sk/train/vektorler/p09.json');
const S: DersSabitleri = oku('src/content/sk/train/dersler/p09.json').sabitler;
const SB = rejimSabitleri(S);
const T = rejimSureSabitleri(S);
const M15: Mum[] = V9.mumlar15m.map(mum);
const GUN = 86_400_000;
const rejimEki = trainKalipKaydi().find((k) => k.id === 'rejim')!;
const okuma = (ek: Partial<Okuma>): Okuma => ({ id: 'o', n: 1, st: 'range', lockT: 1_000_000, resT: 1_000_000 + 4 * 3_600_000, ...ek }) as unknown as Okuma;

// ═══ S · saf ══════════════════════════════════════════════════════════════════

describe('S · süre sabitleri · kural · kanca · karne (saf)', () => {
  it('sabitler ders JSON\'unda kaynak izli (SZDYJYT2): 7 gün · 14 gün; eksik/ters sabit hata (uydurulmaz)', () => {
    expect(T).toEqual(REJIM_SURE_SABITLERI);
    expect([T.IDLE_BELL_MS / GUN, T.IDLE_CLOSE_MS / GUN]).toEqual([7, 14]);
    expect([S.IDLE_BELL_MS!.kaynakIzi, S.IDLE_CLOSE_MS!.kaynakIzi]).toEqual(['SZDYJYT2', 'SZDYJYT2']);
    const { IDLE_BELL_MS: _b, ...eksik } = S;
    expect(() => rejimSureSabitleri(eksik)).toThrow();
    expect(() => rejimSureSabitleri({ ...S, IDLE_BELL_MS: { ...S.IDLE_CLOSE_MS! } })).toThrow('zil kapanıştan önce');
    // sabitlerden önce açılmış turun kopyası `rejimSabitleri`ni kırmaz (süre sabitleri ayrı okunur)
    expect(() => rejimSabitleri(eksik)).not.toThrow();
  });
  it('rejimSureDurumu: sınırlar −1 ms / tam an; çapa son KİLİT (resT değil); açık okumada ve okumasız turda null', () => {
    const z = okuma({});
    const d = (ms: number) => rejimSureDurumu(T, [z], z.lockT + ms);
    expect([d(T.IDLE_BELL_MS - 1)!.hatirlat, d(T.IDLE_BELL_MS)!.hatirlat]).toEqual([false, true]);
    expect([d(T.IDLE_CLOSE_MS - 1)!.kapat, d(T.IDLE_CLOSE_MS)!.kapat]).toEqual([false, true]);
    expect(d(T.IDLE_BELL_MS)).toEqual({ sonKilitMs: z.lockT, okunan: 1, hatirlat: true, kapat: false });
    const iki = [z, okuma({ id: 'p', n: 2, lockT: z.lockT + GUN, resT: z.lockT + GUN + 3_600_000 })];
    expect(rejimSureDurumu(T, iki, z.lockT + T.IDLE_CLOSE_MS)).toEqual({ sonKilitMs: z.lockT + GUN, okunan: 2, hatirlat: true, kapat: false }); // en son kilit
    expect(rejimSureDurumu(T, [z, okuma({ id: 'r', st: 'run' })], z.lockT + 30 * GUN)).toBeNull(); // açık okuma: süre işlemez
    expect(rejimSureDurumu(T, [], 30 * GUN)).toBeNull();
    for (const st of ['trend', 'mixed', 'void'] as const) expect(rejimSureDurumu(T, [okuma({ st })], z.lockT + T.IDLE_CLOSE_MS)!.kapat).toBe(true);
  });
  it('sureTavani: 7. günden önce null; 7–14 arası yalnız dönüş zili (uyku başına tekil anahtar); 14. günde yalnız kapanış', () => {
    const z = okuma({});
    const k = (ms: number, zs: Okuma[] = [z]) => rejimEki.sureTavani!(S, { okumalar: zs }, z.lockT + ms);
    expect(k(T.IDLE_BELL_MS - 1)).toBeNull();
    const zil = k(T.IDLE_BELL_MS)!;
    expect(zil.kapanis).toBeNull();
    expect(zil.zil).toEqual({
      olay: `rejim:hatirlat:${z.lockT}`, anMs: z.lockT + T.IDLE_BELL_MS, veri: { okunan: '1', sonKilitMs: String(z.lockT) },
      cumle: { anahtar: 'train:p09.sure.hatirlat', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 7, ondalik: 0 } } },
    });
    expect(k(T.IDLE_CLOSE_MS - 1)!.zil!.olay).toBe(zil.zil!.olay); // aynı uyku: aynı anahtar
    const son = k(T.IDLE_CLOSE_MS)!;
    expect(son.zil).toBeNull(); // kapanacak tura «7 gün sonra kapanır» denmez
    expect(son.kapanis).toMatchObject({ olay: 'rejim:sureDoldu', anMs: z.lockT + T.IDLE_CLOSE_MS, cumle: { anahtar: 'train:p09.sure.kapandi', degerler: { p1: { deger: 1 }, p2: { deger: 14 } } } });
    const yeni = okuma({ id: 'p', n: 2, lockT: z.lockT + 9 * GUN });
    expect(k(T.IDLE_CLOSE_MS, [z, yeni])).toBeNull(); // yeniden kilit: sayaç sıfırlandı (9 + 5 gün < 7 gün değil, 5 gün)
    expect(k(9 * GUN + T.IDLE_BELL_MS, [z, yeni])!.zil!.olay).toBe(`rejim:hatirlat:${yeni.lockT}`); // yeni uyku = yeni tek zil
  });
  it('karne: SURESI_DOLDU seferinde rozet SURESI_DOLDU + sunucunun sebep satırı; öteki seferlerde satır yok', () => {
    const tur = { durum: 'SURESI_DOLDU', oyuncuKarari: true, netP1x: 0, ucretP1x: 0, sonuc: null, kararAniMs: null, durumVerisi: { okumalar: [okuma({})] } } as Herhangi;
    const g = (durum: string) => rejimEki.karne!(S, { dersId: 'P09', durum, baslangicP1x: 0, turlar: [tur], dersTurlari: [tur] } as Herhangi) as Herhangi;
    expect(g('SURESI_DOLDU').tur).toMatchObject({
      rozet: 'SURESI_DOLDU', okunan: 1,
      sureSatiri: { anahtar: 'train:p09.sure.kapandi', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 14, ondalik: 0 } } },
    });
    expect(g('BITTI').tur.rozet).toBe('ACIK');
    expect(g('BITTI').tur).not.toHaveProperty('sureSatiri');
  });
  it('i18n: üç satır EN+TR Server kataloğunda, TR Onay 212 ile onaylı', () => {
    const en = oku('src/content/sk/i18n/en/train.json');
    const tr = oku('src/content/sk/i18n/tr/train.json');
    const anahtarlar = ['durum.suresiDoldu', 'p09.sure.hatirlat', 'p09.sure.kapandi'];
    expect(anahtarlar.map((k) => [en[k], tr[k]])).toEqual([
      ['EXPIRED', 'SÜRESİ DOLDU'],
      ['Locked reads: {{p1}}/3. Lock a new read, or this round closes in {{p2}} days with no streak.', 'Kilitli okuma: {{p1}}/3. Yeni okuma kilitle; yoksa bu tur {{p2}} gün sonra Daily Streak vermeden kapanır.'],
      ['Round closed with {{p1}}/3 reads: no new read for {{p2}} days. No streak.', 'Tur {{p1}}/3 okumayla kapandı: {{p2}} gündür yeni okuma yok. Daily Streak vermez.'],
    ]);
    // Onay 212 (DÜZELT «gündür»): onaylı, defterde değil (mühür `sk-train-etiket` ONAY_212)
    expect(oku('src/content/sk/index.json').i18n.onaysiz.tr.filter((x: string) => anahtarlar.some((k) => x === `train:${k}`))).toEqual([]);
  });
});

describe('B · bayrak', () => {
  it('SK_TRAIN_SURE_TAVANI tohumda, tek, KAPALI DOĞAR', () => {
    const t = PHASE_FLAG_SEED.filter((f) => f.key === SK_TRAIN_SURE_TAVANI_BAYRAGI);
    expect(t).toHaveLength(1);
    expect(SK_TRAIN_SURE_TAVANI_BAYRAGI).toBe('SK_TRAIN_SURE_TAVANI');
    expect(t[0]!.description).toContain('KAPALI DOĞAR');
  });
});

// ═══ D · DB ═══════════════════════════════════════════════════════════════════

const UID = 'sk_train_sure_oyuncu_01';
const ICERIK = trainIcerigiOku();
let simdi = 0;
let canli: CanliFiyat | null = null;
let bayrakAcik = false;
const kapanislar: string[] = [];
const seferSonlari: unknown[] = [];
const kaynak: MumKaynagi = {
  async getir(_s, aralik, bas, limit) {
    return aralik === '15m' ? M15.filter((m) => m.openTime >= bas && m.closeTime < simdi).slice(0, limit) : [];
  },
};
function kur(bayrakVar = true) {
  const ortam: TurOrtami = {
    db: prisma,
    saat: () => simdi,
    tazeMs: TAZE_MS,
    canli: { son: async () => canli },
    kaliplar: trainKalipKaydi,
    icerik: () => ICERIK,
    // gerçek zil yazımı (NotificationDelivery, tekil anahtar); push kapısı açık, cihaz var → push 0 yalnız «aksiyon değil»den
    bildir: (b, an) => bildir(b, an, { tercih: async () => true, cihazlar: async () => [{ id: 'cihaz-sure', locale: 'en-US', timezone: 'Etc/UTC' }] }),
    pushIptal: async () => undefined,
    yayinla: async () => undefined,
    // gerçek ödül yolu: tur kapanışı sayılır (çağrılmamalı), sefer sonu gerçek `ilerleme.service`
    kancalar: {
      kaynak: 'test',
      turKapanisi: async (id: string) => void kapanislar.push(id),
      seferSonu: async (id: string, sc: { kosulTuttu?: boolean }) => void seferSonlari.push(await seferSonu(id, sc, ICERIK)),
    },
    islemKaydi: { getir: async () => null },
    mumlar: kaynak,
    uyu: async (ms) => void (simdi += ms),
    rastgele: () => 0.5,
    ...(bayrakVar ? { bayrak: async (k: string) => k === SK_TRAIN_SURE_TAVANI_BAYRAGI && bayrakAcik } : {}),
  };
  const svc = new TurServisi(ortam);
  return { svc, hat: new MumHatti(svc, kaynak) };
}
const [v1, v2] = ['k2', 'k110'].map((id) => V9.okumalar.find((z: Herhangi) => z.id === id));
const an = (ms: number) => {
  simdi = ms + 200;
  canli = { sembol: 'BTCUSDT', fiyat: M15.filter((m) => m.closeTime < ms).slice(-1)[0]!.close, zamanMs: ms };
};
const kilitle = (svc: TurServisi, seferId: string, v: Herhangi, id: string) =>
  svc.turAc(UID, seferId, { kalip: 'rejim', karar: { rejim: 'YATAY', kutuSonMumMs: beklenenKutuSonMumMs(SB, v.kilitMs) } }, id);
async function tikler(hat: MumHatti, bas: number, son: number, adim: number) {
  for (let t = bas; t <= son; t += adim) {
    simdi = t;
    await hat.tikle(new Date(t));
  }
}
const pencereyiYuru = (hat: MumHatti, v: Herhangi) => tikler(hat, Math.ceil(simdi / SB.IVMS) * SB.IVMS + 6_000, v.winEnd + 6_000, SB.IVMS);
const tik = async (hat: MumHatti, ms: number) => {
  simdi = ms;
  await hat.tikle(new Date(ms));
};
const ziller = () => prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
const durumlar = async (turId: string) => {
  const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { sefer: true } });
  return { tur: t.durum, sefer: t.sefer.durum, kapatan: t.kapatan, bitenTur: t.sefer.bitenTur };
};
const xmin = async (id: string) => (await prisma.$queryRaw<{ x: string }[]>`SELECT xmin::text AS x FROM "SkTrainTur" WHERE id = ${id}`)[0]!.x;

/** k2 kilitle + sonuçlanana dek yürü → tur uyur (1 okuma). */
async function k2Uyusun(hat: MumHatti, svc: TurServisi) {
  an(v1.kilitMs);
  const { sefer } = await svc.seferAc(UID, 'P09', 'en');
  const { tur } = await kilitle(svc, sefer.id, v1, 'u-1');
  await pencereyiYuru(hat, v1);
  const ic = motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).sonucJson).durumVerisi as Herhangi;
  expect(ic.okumalar.map((z: Okuma) => z.st)).toEqual([v1.beklenen.st]);
  return { seferId: sefer.id, turId: tur.id, lockT: ic.okumalar[0].lockT as number };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
}, 60_000);
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: { id: UID, username: 'trsure_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  kapanislar.length = 0;
  seferSonlari.length = 0;
  bayrakAcik = false;
}, 60_000);

describe('D · DB uçtan uca (gerçek mumlar, gerçek bildir, gerçek ilerleme.service)', () => {
  it('bayrak kapalı (ya da okuyucu yok): 15. günde de tarama yazmaz — zil 0, tur/sefer ACIK, yeni ham değer yok', async () => {
    for (const bayrakVar of [true, false]) {
      await prisma.notificationDelivery.deleteMany({});
      await prisma.skTrainTur.deleteMany({});
      await prisma.skTrainSefer.deleteMany({});
      const { svc, hat } = kur(bayrakVar);
      const { turId, lockT } = await k2Uyusun(hat, svc);
      const once = (await ziller()).length;
      const x0 = await xmin(turId);
      await tik(hat, lockT + 8 * GUN);
      await tik(hat, lockT + 15 * GUN);
      expect([(await ziller()).length - once, await xmin(turId), await durumlar(turId)]).toEqual([0, x0, { tur: 'ACIK', sefer: 'ACIK', kapatan: null, bitenTur: 0 }]);
    }
  }, 180_000);

  it('7. gün tek dönüş zili (tik tekrarı ve yeniden başlatma: yine tek satır); 14. gün SURESI_DOLDU — ödülsüz, karne, tek kapanış zili', async () => {
    bayrakAcik = true;
    const { svc, hat } = kur();
    const { seferId, turId, lockT } = await k2Uyusun(hat, svc);
    const once = (await ziller()).map((z) => z.dedupeKey);
    const yeni = async () => (await ziller()).filter((z) => !once.includes(z.dedupeKey));
    await tik(hat, lockT + T.IDLE_BELL_MS - 60_000);
    expect(await yeni()).toHaveLength(0);
    await tik(hat, lockT + T.IDLE_BELL_MS + 1_000);
    await tik(hat, lockT + T.IDLE_BELL_MS + 61_000); // tik tekrarı (bayrak memo süresinden sonra da)
    await kur().hat.tikle(new Date(lockT + T.IDLE_BELL_MS + 120_000)); // yeniden başlatma: bellek boş → `bildir` tekilliği
    const z7 = await yeni();
    expect(z7.map((z) => [z.dedupeKey, z.body, z.deviceTokenId])).toEqual([
      [`train:${UID}:tur:${turId}:rejim:hatirlat:${lockT}`, 'Locked reads: 1/3. Lock a new read, or this round closes in 7 days with no streak.', null], // aksiyon değil → push yok
    ]);
    expect(await durumlar(turId)).toEqual({ tur: 'ACIK', sefer: 'ACIK', kapatan: null, bitenTur: 0 });
    // kilit altında koşul yeniden okunur: uyuyan turda erken çağrı no-op
    expect(await svc.sureDoldur(turId, new Date(lockT + T.IDLE_BELL_MS + 2_000))).toBe(false);
    await tik(hat, lockT + T.IDLE_CLOSE_MS - 1_000);
    expect((await durumlar(turId)).tur).toBe('ACIK');
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 1_000);
    expect(await durumlar(turId)).toEqual({ tur: 'SURESI_DOLDU', sefer: 'SURESI_DOLDU', kapatan: 'SUNUCU', bitenTur: 0 });
    // ödül yolu (gerçek): tur kapanışı yok, sefer sonu sayılmadı, ilerleme bitiş saymaz
    expect([kapanislar, seferSonlari]).toEqual([[], [{ sayildi: false }]]);
    void turKapanisi; // gerçek tur kapanışı bu yolda hiç çağrılmaz (kanca listesi boş)
    const il = IlerlemeDtoSemasi.parse(await trainIlerleme(UID));
    expect(JSON.stringify(il)).toContain('"durum":"SURESI_DOLDU"');
    expect(await prisma.skTrainIlerleme.findMany({ where: { userId: UID } })).toEqual([]);
    // karne yazıldı: rozet + sunucunun sebep satırı
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: seferId } });
    expect((s.karneJson as Herhangi).tur).toMatchObject({ rozet: 'SURESI_DOLDU', okunan: 1, sureSatiri: { anahtar: 'train:p09.sure.kapandi' } });
    // kapanışın TEK zili kalıbın cümlesi; genel «round closed» zili yok
    const zs = await yeni();
    expect(zs.map((z) => [z.dedupeKey, z.body])).toEqual([
      [`train:${UID}:tur:${turId}:rejim:hatirlat:${lockT}`, 'Locked reads: 1/3. Lock a new read, or this round closes in 7 days with no streak.'],
      [`train:${UID}:tur:${turId}:rejim:sureDoldu`, 'Round closed with 1/3 reads: no new read for 14 days. No streak.'],
    ]);
    // DTO sözleşmesi + yeni sefer
    const dto = SeferDtoSemasi.parse(await svc.sefer(UID, seferId));
    expect([dto.durum, dto.turlar.map((t) => t.durum)]).toEqual(['SURESI_DOLDU', ['SURESI_DOLDU']]);
    an(lockT + T.IDLE_CLOSE_MS + 60_000);
    expect((await svc.seferAc(UID, 'P09', 'en')).yeni).toBe(true);
    // tekrar tarama: kapalı tur yeniden işlenmez, zil eklenmez
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 120_000);
    expect(await yeni()).toHaveLength(2);
  }, 240_000);

  it('yeniden kilit sayacı sıfırlar: k2 → 7. gün zil → k110 (≈9. gün) → k2+14 gün kapanmaz → k110+7 gün yeni zil → k110+14 gün kapanır (2 okuma)', async () => {
    bayrakAcik = true;
    const { svc, hat } = kur();
    const { seferId, turId, lockT } = await k2Uyusun(hat, svc);
    await tik(hat, lockT + T.IDLE_BELL_MS + 1_000);
    an(v2.kilitMs);
    const b = await kilitle(svc, seferId, v2, 'u-2');
    expect(b.tur.id).toBe(turId);
    await pencereyiYuru(hat, v2);
    const ic = motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as Herhangi;
    const lock2 = ic.okumalar[1].lockT as number;
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 1_000);
    expect((await durumlar(turId)).tur).toBe('ACIK'); // sayaç son kilitten
    await tik(hat, lock2 + T.IDLE_BELL_MS + 1_000);
    await tik(hat, lock2 + T.IDLE_CLOSE_MS + 1_000);
    expect(await durumlar(turId)).toEqual({ tur: 'SURESI_DOLDU', sefer: 'SURESI_DOLDU', kapatan: 'SUNUCU', bitenTur: 0 });
    const keys = (await ziller()).map((z) => z.dedupeKey ?? '').filter((k) => k.includes(':rejim:hatirlat:') || k.includes(':rejim:sureDoldu'));
    expect(keys).toEqual([`train:${UID}:tur:${turId}:rejim:hatirlat:${lockT}`, `train:${UID}:tur:${turId}:rejim:hatirlat:${lock2}`, `train:${UID}:tur:${turId}:rejim:sureDoldu`]);
    expect(((await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: seferId } })).karneJson as Herhangi).tur.sureSatiri.degerler.p1.deger).toBe(2);
  }, 240_000);

  it('sabitlerden ÖNCE açılmış tur (kopyasında IDLE_* yok): dersin güncel sabitiyle 14. günde kapanır, kalıbın öteki yolları kırılmaz', async () => {
    bayrakAcik = true;
    const { svc, hat } = kur();
    const { turId, lockT } = await k2Uyusun(hat, svc);
    // eski turun açılış kopyası: süre sabitleri yok (S-P09-4'ten önce açılan tur)
    await prisma.$executeRaw`UPDATE "SkTrainTur" SET "sonucJson" = jsonb_set("sonucJson", '{_motor,sabitler}', ("sonucJson"->'_motor'->'sabitler') - 'IDLE_BELL_MS' - 'IDLE_CLOSE_MS') WHERE id = ${turId}`;
    expect(Object.keys(motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).sabitler)).not.toContain('IDLE_CLOSE_MS');
    expect((await svc.sefer(UID, (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).seferId)).turlar[0]!.gorunurDurum).not.toBeNull();
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 1_000);
    expect(await durumlar(turId)).toEqual({ tur: 'SURESI_DOLDU', sefer: 'SURESI_DOLDU', kapatan: 'SUNUCU', bitenTur: 0 });
  }, 180_000);

  it('açık okuma varken 30 gün sonra da kapanmaz; kilit altında koşul yeniden okunur (erken `sureDoldur` no-op)', async () => {
    bayrakAcik = true;
    const { svc } = kur();
    an(v1.kilitMs);
    const { sefer } = await svc.seferAc(UID, 'P09', 'en');
    const { tur } = await kilitle(svc, sefer.id, v1, 'u-1'); // pencere yürümedi: okuma `run`
    expect(await svc.sureTara(new Date(v1.kilitMs + 30 * GUN))).toBe(0);
    expect(await svc.sureDoldur(tur.id, new Date(v1.kilitMs + 30 * GUN))).toBe(false);
    expect(await durumlar(tur.id)).toEqual({ tur: 'ACIK', sefer: 'ACIK', kapatan: null, bitenTur: 0 });
  }, 120_000);
});
