/**
 * TRAIN · TS-5 ÖDÜL KÖPRÜSÜ NÖBETİ (2026-10-02, dal `sk-train-ilerleme`) —
 * DERSLER kural 3 · KARAR 4 · KARAR 35 · TRAIN-MIMARI-NOTU §3.9 · §7.
 *
 *  Y — DEPO TABLOSU (dört Train satırı null): altı olayın hiçbiri bir şey
 *      YAZMAZ (EconomyMutation 0, eşya 0), dönüş `undefined` → uç `odul`
 *      alanını göndermez; tamamlanma + Daily Streak yine yazılır.
 *  S — SATIR VARKEN (test tablosu; ürün sayısı değildir): gold tek mutasyon
 *      (`SK_TRAIN_REWARD` · `GAMEPLAY` · anahtar `sk-train:<id>:odul`),
 *      tekrar çağrı ikinci kez yazmaz; rozet `SK_COSMETIC` + varyant, aynı
 *      rozet ikinci olayda basılmaz; `0` = kararlaşmış sıfır → mutasyon yok;
 *      sezon sayısı → `SEZON_DEPOSU_YOK` (depo yok, sessiz düşürme yok);
 *      bağlanmamış hesap → hiçbir şey; yol rozeti `GET /yollar`da kazanıldı.
 *  K — TABLO ↔ İÇERİK (KARAR 35 a · EK-1 §2): T4/T5 parametrik olaylardır —
 *      her yol bir `train.yol.<id>.kapandi`, koşulu ölçülmüş her ders bir
 *      `train.ders.<id>.kosul` null satırı ister; içerikte olmayan yola/derse
 *      satır yetimdir. Bugünkü taban (yol 0 · ders 0) → fark 0, satır 4 doğru.
 *      VAKUM: TS-3 manifesti (3 yol, P01–P08) bugünkü tabloyla 5 eksik verir.
 *  P — SATIN ALINAMAZ: `sk-train/**` ödeme/IAP/abonelik/mağaza/H2O modülü
 *      içe aktarmaz; tek mutasyon türü `SK_TRAIN_REWARD`, tek kaynak
 *      `GAMEPLAY`; router'da yazan yöntem (POST/PUT/PATCH/DELETE) yok —
 *      claim / satın alma / kilit açtırma ucu YOK. VAKUM: tarayıcı ısırır.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { trainIcerigi, trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { seferSonu, trainYollar, turKapanisi } from '../../src/features/sk-train/ilerleme.service';
import {
  KOSUL_ANAHTARI,
  ODUL_ANAHTARI,
  ROZET_ANAHTARI,
  TrainOdulHatasi,
  USTALIK_ANAHTARI,
  YOL_ANAHTARI,
  odulYaz,
} from '../../src/features/sk-train/odul';
import { TRAIN_ODUL_OLAYLARI, TRAIN_SABIT_OLAYLARI, odulSatiri, odulTablosu, odulTablosuOku, type OdulTablosu } from '../../src/features/sk-train/odul.okuyucu';
import trainRouter from '../../src/features/sk-train/train.route';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.resolve(__dirname, '../..');
const SK_TRAIN = path.join(KOK, 'src/features/sk-train');
/** Kayıtta var olan, "sayı yok" olmayan bir kod (test satırı için; ürün sayısı değildir). */
const IZ = 'UCT88WB1';

const BAGLI = 'sk_train_odul_bagli_00000001';
const BAGLI2 = 'sk_train_odul_bagli_00000002';
const MISAFIR = 'sk_train_odul_misafir_000001';
/** KARAR 36: e-posta yolu `connectedAt` yazmış ama Apple/Google kanıtı (`provider`) yok → bağlı DEĞİL. */
const EPOSTA = 'sk_train_odul_eposta_0000001';

async function kullanici(uid: string, bagli: boolean) {
  await prisma.user.create({
    data: { id: uid, username: uid.slice(-20), email: null, isGuest: !bagli, identities: { anonymous: [uid] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  // "Bağlı" tek tanımı (KARAR 36, `sk-ilerleme/hesap.ts`): `connectedAt` + `provider` (APPLE|GOOGLE).
  if (bagli) await prisma.skWallet.create({ data: { userId: uid, connectedAt: new Date(), provider: 'APPLE' } });
}

/** Depo tablosunun satırları (dört sabit + TS-K içerik satırları, hepsi null) + verilen satırlar (aynı olay ezilir). */
function tablo(...ek: Array<{ olay: string; gold: number | null; rozetId: string | null; sezon: number | null; kaynakIzi?: string }>): OdulTablosu {
  const satirlar = new Map([...odulTablosu().satirlar.values()].map((s) => [s.olay, s as Record<string, unknown>]));
  for (const e of ek) satirlar.set(e.olay, { kaynakIzi: IZ, ...e });
  return odulTablosuOku({ surum: 1, satirlar: [...satirlar.values()] });
}

/** Train dışı CH serisinin kendi günlük P1X'i (`recordActivity`) sayılmaz; geri kalan HER mutasyon sayılır. */
const mutasyonlar = (uid: string) =>
  prisma.economyMutation.findMany({ where: { userId: uid, kind: { not: 'STREAK_DAILY_REWARD' } }, orderBy: { createdAt: 'asc' } });
const kozmetikler = (uid: string) => prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'SK_COSMETIC' } } });

let sefer = 0;
/** Kapanmış biten tur + sefer (tur makinesinin bıraktığı satırlar; karar bugün). */
async function bitenTur(uid: string, dersId = 'P01') {
  const s = await prisma.skTrainSefer.create({
    data: { userId: uid, dersId, icerikSurumu: 1, baslangicP1x: 1_000_000n, bakiyeP1x: 1_000_000n, hedefTur: 10, durum: 'BITTI', bitti: new Date() },
  });
  sefer += 1;
  const t = await prisma.skTrainTur.create({
    data: {
      seferId: s.id, userId: uid, sira: 1, kalip: 'tp-sl-tur', sembol: 'BTCUSDT', aralik: '15m', kararJson: {}, oyuncuKarari: true,
      kararAni: new Date(), durum: 'KAPANDI', kapatan: 'SUNUCU', kapandi: new Date(), idemKey: `odul-${uid}-${sefer}`,
    },
  });
  return { seferId: s.id, turId: t.id };
}

/** Yol fikstürü: yol-a (kapanış P01) · ustalık P09 (onKosul yol-a). Ders taslak; ödül olayları için yeter. */
function fikstur(): TrainIcerigi {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'ts5-odul-'));
  fs.mkdirSync(path.join(k, 'dersler'));
  const ders = (id: string, yol: string | null) => ({
    id, kavramlar: ['T024'], tur: 'KARAR', kalip: 'tp-sl-tur', yol, durum: 'taslak', durumTr: 'pending', icerikSurumu: 1,
    sabitler: { FEE: { deger: 0.001, kaynakIzi: IZ } },
    metin: Object.fromEntries(['en', 'tr'].map((l) => [l, { baslik: `${id} ${l}`, vaat: 'v', nasilCalisir: ['n'], sonucCumleleri: {} }])),
    sorular: [], telif: { skor: null, bayrakli: null, adIsabeti: null, olcumTarihi: null }, pilotKaynagi: null,
  });
  fs.writeFileSync(path.join(k, 'dersler/p01.json'), JSON.stringify(ders('P01', 'yol-a')));
  fs.writeFileSync(path.join(k, 'dersler/p09.json'), JSON.stringify(ders('P09', null)));
  fs.writeFileSync(path.join(k, 'index.json'), JSON.stringify({
    surum: 1,
    yollar: [{ id: 'yol-a', ad: { en: 'Path A', tr: 'Yol A' }, sira: 1, dersler: ['P01'], kapanis: 'P01', rozetId: null }],
    ustalik: { onKosul: 'yol-a', dersler: ['P09'] },
  }));
  try {
    return trainIcerigiOku(k);
  } finally {
    fs.rmSync(k, { recursive: true, force: true });
  }
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await kullanici(BAGLI, true);
  await kullanici(BAGLI2, true);
  await kullanici(MISAFIR, false);
  await kullanici(EPOSTA, false);
  await prisma.skWallet.create({ data: { userId: EPOSTA, connectedAt: new Date() } });
}, 180_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('Y · depo tablosu: sayı yok → hiçbir şey yazılmaz', () => {
  it('altı olayın hiçbiri mutasyon/eşya yazmaz, dönüş undefined', async () => {
    const t = odulTablosu();
    const olaylar: Array<[string, string]> = [
      [TRAIN_ODUL_OLAYLARI.turKapandi, ODUL_ANAHTARI('t1')],
      [TRAIN_ODUL_OLAYLARI.seferBitti, ODUL_ANAHTARI('s1')],
      [TRAIN_ODUL_OLAYLARI.seferIflas, ODUL_ANAHTARI('s2')],
      [TRAIN_ODUL_OLAYLARI.dersKosulu('P02'), KOSUL_ANAHTARI('s1')],
      [TRAIN_ODUL_OLAYLARI.yolKapandi('temel'), YOL_ANAHTARI(BAGLI, 'temel')],
      [TRAIN_ODUL_OLAYLARI.ustalikBitti, USTALIK_ANAHTARI(BAGLI)],
    ];
    for (const [olay, anahtar] of olaylar) await expect(odulYaz(BAGLI, { olay, anahtar, refId: 'x' }, t)).resolves.toBeUndefined();
    expect(await mutasyonlar(BAGLI)).toHaveLength(0);
    expect(await kozmetikler(BAGLI)).toHaveLength(0);
  });

  it('kanca: biten tur + sefer sonu — seri ve tamamlanma yazılır, ödül alanı YOK', async () => {
    const { seferId, turId } = await bitenTur(BAGLI);
    const tk = await turKapanisi(turId);
    expect(tk.sayildi).toBe(true);
    expect(tk).not.toHaveProperty('odul');
    expect(tk.dailyStreak).toBe(1);
    const ss = await seferSonu(seferId, { kosulTuttu: true }, fikstur());
    expect(ss).toEqual({ sayildi: true, bitenSefer: 1 });
    expect(await mutasyonlar(BAGLI)).toHaveLength(0);
    expect(await kozmetikler(BAGLI)).toHaveLength(0);
  });
});

describe('S · satır varken (test tablosu)', () => {
  it('gold: tek mutasyon SK_TRAIN_REWARD · GAMEPLAY · anahtar; tekrar çağrı ikinci kez yazmaz', async () => {
    const t = tablo({ olay: TRAIN_ODUL_OLAYLARI.turKapandi, gold: 7, rozetId: null, sezon: null });
    const y = { olay: TRAIN_ODUL_OLAYLARI.turKapandi, anahtar: ODUL_ANAHTARI('tur-g1'), refId: 'tur-g1' };
    await expect(odulYaz(BAGLI2, y, t)).resolves.toEqual({ gold: 7, rozetId: null, sezon: null });
    await expect(odulYaz(BAGLI2, y, t)).resolves.toEqual({ gold: 7, rozetId: null, sezon: null });
    const m = await mutasyonlar(BAGLI2);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ kind: 'SK_TRAIN_REWARD', source: 'GAMEPLAY', deltaGold: 7, idempotencyKey: 'sk-train:tur-g1:odul', refId: 'tur-g1' });
  });

  it('kanca turKapanisi satır varken ödülü DTO alanıyla döner (tek mutasyon)', async () => {
    const t = tablo({ olay: TRAIN_ODUL_OLAYLARI.turKapandi, gold: 3, rozetId: null, sezon: null });
    const { turId } = await bitenTur(BAGLI2);
    const once = (await mutasyonlar(BAGLI2)).length;
    await expect(turKapanisi(turId, t)).resolves.toMatchObject({ sayildi: true, odul: { gold: 3, rozetId: null, sezon: null } });
    const m = await mutasyonlar(BAGLI2);
    expect(m).toHaveLength(once + 1);
    expect(m[m.length - 1]).toMatchObject({ idempotencyKey: ODUL_ANAHTARI(turId), deltaGold: 3 });
  });

  it('0 = kararlaşmış sıfır: mutasyon yok, alan var (0)', async () => {
    const t = tablo({ olay: TRAIN_ODUL_OLAYLARI.seferIflas, gold: 0, rozetId: null, sezon: null });
    const once = (await mutasyonlar(BAGLI2)).length;
    await expect(odulYaz(BAGLI2, { olay: TRAIN_ODUL_OLAYLARI.seferIflas, anahtar: ODUL_ANAHTARI('s-sifir'), refId: 's-sifir' }, t)).resolves.toEqual({ gold: 0, rozetId: null, sezon: null });
    expect(await mutasyonlar(BAGLI2)).toHaveLength(once);
  });

  it('sezon sayısı: SEZON_DEPOSU_YOK, hiçbir şey yazılmaz (gold dahil)', async () => {
    const t = tablo({ olay: TRAIN_ODUL_OLAYLARI.seferBitti, gold: 5, rozetId: null, sezon: 2 });
    const once = (await mutasyonlar(BAGLI2)).length;
    const p = odulYaz(BAGLI2, { olay: TRAIN_ODUL_OLAYLARI.seferBitti, anahtar: ODUL_ANAHTARI('s-sezon'), refId: 's-sezon' }, t);
    await expect(p).rejects.toBeInstanceOf(TrainOdulHatasi);
    await expect(p).rejects.toMatchObject({ kod: 'SEZON_DEPOSU_YOK' });
    expect(await mutasyonlar(BAGLI2)).toHaveLength(once);
  });

  it('bağlanmamış hesap: satır olsa da hiçbir şey (h.34)', async () => {
    const t = tablo({ olay: TRAIN_ODUL_OLAYLARI.turKapandi, gold: 9, rozetId: 'train-test-misafir', sezon: null });
    await expect(odulYaz(MISAFIR, { olay: TRAIN_ODUL_OLAYLARI.turKapandi, anahtar: ODUL_ANAHTARI('m1'), refId: 'm1' }, t)).resolves.toBeUndefined();
    expect(await mutasyonlar(MISAFIR)).toHaveLength(0);
    expect(await kozmetikler(MISAFIR)).toHaveLength(0);
  });

  it('KARAR 36: yalnız e-posta bağlı (connectedAt var, provider yok) → hiçbir şey', async () => {
    const t = tablo({ olay: TRAIN_ODUL_OLAYLARI.turKapandi, gold: 9, rozetId: 'train-test-eposta', sezon: null });
    await expect(odulYaz(EPOSTA, { olay: TRAIN_ODUL_OLAYLARI.turKapandi, anahtar: ODUL_ANAHTARI('e1'), refId: 'e1' }, t)).resolves.toBeUndefined();
    expect(await mutasyonlar(EPOSTA)).toHaveLength(0);
    expect(await kozmetikler(EPOSTA)).toHaveLength(0);
  });

  it('rozet: SK_COSMETIC + varyant; aynı rozet ikinci olayda basılmaz', async () => {
    const t = tablo(
      { olay: TRAIN_ODUL_OLAYLARI.seferBitti, gold: null, rozetId: 'train-test-rozet', sezon: null },
      { olay: TRAIN_ODUL_OLAYLARI.seferIflas, gold: null, rozetId: 'train-test-rozet', sezon: null },
    );
    await expect(odulYaz(BAGLI2, { olay: TRAIN_ODUL_OLAYLARI.seferBitti, anahtar: ODUL_ANAHTARI('r1'), refId: 'r1' }, t)).resolves.toEqual({ gold: null, rozetId: 'train-test-rozet', sezon: null });
    await odulYaz(BAGLI2, { olay: TRAIN_ODUL_OLAYLARI.seferIflas, anahtar: ODUL_ANAHTARI('r2'), refId: 'r2' }, t);
    const k = await kozmetikler(BAGLI2);
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ cosmeticVariant: 'train-test-rozet', quantity: 1 });
    const rm = await prisma.economyMutation.findMany({ where: { idempotencyKey: ROZET_ANAHTARI(BAGLI2, 'train-test-rozet') } });
    expect(rm).toHaveLength(1);
    expect(rm[0]).toMatchObject({ kind: 'SK_TRAIN_REWARD', source: 'GAMEPLAY', deltaGold: 0 });
  });

  it('yol rozeti: kapanış seferi biter → rozet basılır, GET /yollar kazanıldı der; ustalık ömürde bir', async () => {
    const ic = fikstur();
    const t = tablo(
      { olay: TRAIN_ODUL_OLAYLARI.yolKapandi('yol-a'), gold: null, rozetId: 'train-test-yol-a', sezon: null },
      { olay: TRAIN_ODUL_OLAYLARI.ustalikBitti, gold: 4, rozetId: null, sezon: null },
    );
    // Yol yayında dersi olmadığı için listelenmez (D10) — rozet durumu yalnız yazım kaydından ölçülür.
    expect((await trainYollar(BAGLI, 'en', ic, t)).yollar).toEqual([]);
    const { seferId } = await bitenTur(BAGLI, 'P01');
    await seferSonu(seferId, {}, ic, t);
    await seferSonu(seferId, {}, ic, t); // tekrar: ikinci rozet yok
    expect((await kozmetikler(BAGLI)).map((k) => k.cosmeticVariant)).toEqual(['train-test-yol-a']);
    const u1 = await bitenTur(BAGLI, 'P09');
    const u2 = await bitenTur(BAGLI, 'P09');
    await seferSonu(u1.seferId, {}, ic, t);
    await seferSonu(u2.seferId, {}, ic, t);
    const ust = await prisma.economyMutation.findMany({ where: { idempotencyKey: USTALIK_ANAHTARI(BAGLI) } });
    expect(ust).toHaveLength(1);
    expect(ust[0]).toMatchObject({ deltaGold: 4, kind: 'SK_TRAIN_REWARD' });
  });
});

describe('K · tablo ↔ içerik (KARAR 35 a · EK-1 §2 T4/T5)', () => {
  /** EK-1 T4: koşulu ölçülmüş dersler — P02 (30 işlemde en derin düşüş ≤ %20, `EP3G0FAK`) · P04 (`EP02R34Y`). */
  const KOSULLU_DERSLER = ['P02', 'P04'];

  function fark(t: OdulTablosu, ic: { yollar: string[]; dersler: string[] }): string[] {
    const out: string[] = [];
    for (const y of ic.yollar) if (!t.satirlar.has(TRAIN_ODUL_OLAYLARI.yolKapandi(y))) out.push(`T5 eksik: ${y}`);
    for (const d of KOSULLU_DERSLER) if (ic.dersler.includes(d) && !t.satirlar.has(TRAIN_ODUL_OLAYLARI.dersKosulu(d))) out.push(`T4 eksik: ${d}`);
    for (const o of t.satirlar.keys()) {
      const y = /^train\.yol\.(.+)\.kapandi$/.exec(o)?.[1];
      if (y !== undefined && !ic.yollar.includes(y)) out.push(`T5 yetim: ${y}`);
      const d = /^train\.ders\.(.+)\.kosul$/.exec(o)?.[1];
      if (d !== undefined && !ic.dersler.includes(d)) out.push(`T4 yetim: ${d}`);
    }
    return out;
  }

  it('depo: fark 0 — TS-K: TS-3 manifesti (3 yol) + koşullu dersler (P02 · P04) tabloda null satır', () => {
    const ic = trainIcerigi();
    const icerik = { yollar: ic.manifest.yollar.map((y) => y.id), dersler: [...ic.dersler.keys()] };
    expect(fark(odulTablosu(), icerik)).toEqual([]);
  });

  it('VAKUM: TS-3 manifesti (3 yol · P01–P08) yalnız dört sabit satırlı tabloyla 5 eksik; 5 null satır (EOH8K4VS) eklenince 0; yetim satır yakalanır', () => {
    const ts3 = { yollar: ['risk-yolu', 'giris-yolu', 'spot-yolu'], dersler: ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08'] };
    const depo = odulTablosu();
    const sabit = odulTablosuOku({ surum: 1, satirlar: [...depo.satirlar.values()].filter((r) => (TRAIN_SABIT_OLAYLARI as readonly string[]).includes(r.olay)) });
    expect(sabit.satirlar.size).toBe(4);
    expect(fark(sabit, ts3)).toEqual(['T5 eksik: risk-yolu', 'T5 eksik: giris-yolu', 'T5 eksik: spot-yolu', 'T4 eksik: P02', 'T4 eksik: P04']);
    const bos = (olay: string) => ({ olay, gold: null, rozetId: null, sezon: null, kaynakIzi: 'EOH8K4VS' });
    // #129: `tam` depodan değil SABİT dört satır + TS-3 satırlarından kurulur — depo artık TS-3'ten
    // fazla yol taşıyor (KARAR 174, 6 yol); depodan kurulsa fazlası bu 3 yollu vakumda «yetim» sayılırdı.
    const tam = odulTablosuOku({
      surum: 1,
      satirlar: [...sabit.satirlar.values(), ...ts3.yollar.map((y) => bos(TRAIN_ODUL_OLAYLARI.yolKapandi(y))), ...KOSULLU_DERSLER.map((d) => bos(TRAIN_ODUL_OLAYLARI.dersKosulu(d)))],
    });
    expect(fark(tam, ts3)).toEqual([]);
    // Null satır davranışı satırsızla aynı: hiçbir şey yazılmaz (KARAR 35 b).
    for (const o of tam.satirlar.keys()) expect(odulSatiri(tam, o)).toBeUndefined();
    expect(fark(tam, { yollar: ['risk-yolu'], dersler: ['P02'] })).toEqual(['T5 yetim: giris-yolu', 'T5 yetim: spot-yolu', 'T4 yetim: P04']);
  });
});

describe('P · satın alınamaz (nöbet)', () => {
  // TRAIN-MIMARI-NOTU §3.4 — oyun uçlarının tam kümesi. Satın alma / claim / kilit açtırma ucu YOK (bilerek).
  const SOZLESME_UCLARI = [
    'get /dersler', 'get /dersler/:id', 'get /home', 'get /ilerleme', 'get /sefer/:id', 'get /sefer/:id/onizleme', 'get /sinyaller', 'get /yollar', // onizleme: Blok 528 salt okur uç
    'post /dersler/:id/sefer', 'post /sefer/:id/tur', 'post /tur/:id/karar',
  ];
  const YASAK_ITHAL = /(?:^|\/)(?:iap|payment|purchase|subscription|store|storekit|topup|top-up|caravan|sk-h2o|h2o|reklam|ad-ssv|marketplace|sk-paket|paket|cuzdan\.service)(?:[./]|$)/i;

  function tara(dosyalar: Record<string, string>): string[] {
    const ihlal: string[] = [];
    for (const [ad, kod] of Object.entries(dosyalar)) {
      for (const m of kod.matchAll(/from\s+'([^']+)'/g)) if (YASAK_ITHAL.test(m[1]!)) ihlal.push(`${ad}: ödeme ithali ${m[1]}`);
      for (const m of kod.matchAll(/kind:\s*'([A-Z_]+)'/g)) if (m[1] !== 'SK_TRAIN_REWARD') ihlal.push(`${ad}: tür ${m[1]}`);
      for (const m of kod.matchAll(/source:\s*'([A-Z_]+)'/g)) if (m[1] !== 'GAMEPLAY') ihlal.push(`${ad}: kaynak ${m[1]}`);
      if (/delta(?:Gold|P1x|KeyUnits)\s*:\s*-/.test(kod)) ihlal.push(`${ad}: negatif delta`);
      // Yazan uç = router üstünde post/put/patch/delete; yalnız §3.4 sözleşmesindeki oyun uçları serbest (TS-K: TS-1 uçları).
      for (const m of kod.matchAll(/router\s*\.\s*(post|put|patch|delete)\s*\(\s*'([^']+)'/g)) {
        if (!SOZLESME_UCLARI.includes(`${m[1]} ${m[2]}`)) ihlal.push(`${ad}: yazan uç ${m[1]} ${m[2]}`);
      }
    }
    return ihlal;
  }
  const kaynak = () => Object.fromEntries(
    fs.readdirSync(SK_TRAIN).filter((f) => f.endsWith('.ts')).map((f) => [f, fs.readFileSync(path.join(SK_TRAIN, f), 'utf8')]),
  );

  it('sk-train/** temiz: ödeme ithali yok, tek tür/kaynak, negatif delta yok, yazan uç yok', () => {
    const k = kaynak();
    expect(Object.keys(k)).toEqual(expect.arrayContaining(['odul.ts', 'ilerleme.service.ts', 'train.route.ts']));
    expect(tara(k)).toEqual([]);
  });

  it('router yalnız §3.4 sözleşme uçlarını taşır (claim / satın alma / kilit açtırma ucu yok)', () => {
    const yigin = (trainRouter as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack;
    const yollar = yigin.flatMap((l) => (l.route ? Object.keys(l.route.methods).map((m) => `${m} ${l.route!.path}`) : []));
    expect(yollar.sort()).toEqual([...SOZLESME_UCLARI].sort());
    for (const y of yollar) expect(y).not.toMatch(/claim|odul|reward|satin|purchase|buy|unlock|kilit/i);
  });

  it('VAKUM: tarayıcı her kusuru yakalar', () => {
    const temiz = "import x from '../memoryCore/economy.service';";
    expect(tara({ a: temiz })).toEqual([]);
    expect(tara({ a: "import { iap } from '../iap/iap.service';" })).toHaveLength(1);
    expect(tara({ a: "import s from '../subscription/subscription.predicate';" })).toHaveLength(1);
    expect(tara({ a: "import h from '../sk-h2o/h2o.service';" })).toHaveLength(1);
    expect(tara({ a: "kind: 'SK_STREAK_REWARD'," })).toHaveLength(1);
    expect(tara({ a: "source: 'IAP'," })).toHaveLength(1);
    expect(tara({ a: 'deltaGold: -odul.gold,' })).toHaveLength(1);
    expect(tara({ a: "router.post('/claim', h);" })).toHaveLength(1);
    expect(tara({ a: "router.post('/sefer/:id/kilit-ac', h);" })).toHaveLength(1);
    expect(tara({ a: "router.post('/sefer/:id/tur', h);" })).toEqual([]);
    expect(tara({ a: 'this.gruplar.delete(anahtar);' })).toEqual([]);
  });
});
