/**
 * SK TRAIN · P10 `ikili` — DB uçtan uca · S-P10-2 (2026-11-05)
 * `P10-PLAN-2026-11-05.md` §3 · kabul (c) kilit · (d) kaçan seri · (e) önizleme · (f) görünür durum · (h) ödül/seri günü ·
 * (i) süre kapısı · (j) zil. Seriler C-P10 vektöründen (gerçek Binance 1d, `tests/sk/train/vektorler/p10.json`); zil
 * gerçek `bildir` (NotificationDelivery), tur kapanışı gerçek `ilerleme.service › turKapanisi`.
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { TICK_RETENTION } from '../../src/features/market/binance.service';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { bildir } from '../../src/features/sk-train/bildirim';
import { SON_ISLEM_OMRU_MS, redisCanliFiyat, type CanliFiyatKaynagi } from '../../src/features/sk-train/canli.fiyat';
import { trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { turKapanisi } from '../../src/features/sk-train/ilerleme.service';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { ikiliSabitleri, type IkiliTahmin } from '../../src/features/sk-train/kalip/ikili';
import { MumHatti, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { IkiliGorunurDurumSemasi, IkiliOnizlemeDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema';
import { BEKLEYEN_TIK_TAVANI, BEKLEYEN_ZAMAN_ASIMI_MS, SK_TRAIN_SURE_TAVANI_BAYRAGI, TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const KOK = path.resolve(__dirname, '../..');
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p10.json'), 'utf8'));
const ICERIK = trainIcerigiOku();
/** Sefer yalnız `yayinda` derste açılır (`hazirlik`); P10 bugün `denetimli` (S-P10-3 yayına alır) → testte yayında kopyası. */
const YAYIN: TrainIcerigi = { ...ICERIK, dersler: new Map([...ICERIK.dersler].map(([id, d]) => [id, id === 'P10' ? { ...d, durum: 'yayinda' } : d])) as TrainIcerigi['dersler'] };
const DERS = ICERIK.dersler.get('P10')!;
const SB = ikiliSabitleri(DERS.sabitler);
const GUN = SB.IVMS;
/** Vektörün en yeni penceresi (UTC gün sınırı); `simdi` o günün içinde. */
const P = Math.max(...V.olcumler.map((o: Herhangi) => o.pencereMs));
const beklenen = (a: string, b: string) => V.olcumler.find((o: Herhangi) => o.a === a && o.b === b && o.pencereMs === P).beklenen.olcum;

/** Coin başına bütün pencerelerin mumları birleşik (açılışa göre tekil). */
const MUMLAR: Record<string, Mum[]> = {};
for (const [k, satirlar] of Object.entries(V.seriler as Record<string, number[][]>)) {
  const coin = k.split('|')[0]!;
  const m = new Map((MUMLAR[coin] ?? []).map((x) => [x.openTime, x]));
  for (const r of satirlar) m.set(r[0]!, { openTime: r[0]!, open: r[1]!, high: r[1]!, low: r[1]!, close: r[1]!, volume: 0, closeTime: r[2]! });
  MUMLAR[coin] = [...m.values()].sort((x, y) => x.openTime - y.openTime);
}

const UID = 'sk_train_p10_oyuncu_01';
let simdi = 0;
let bayrakAcik = false;
/** Kaynağın vermediği coinler (gerçek kesinti: cevap yok → null). */
const kesik = new Set<string>();
/** Askıdaki coinler: söz hiç dönmez (Binance asılı kaldı). */
const askida = new Set<string>();
/** Yarış kancası: kaynak cevap vermeden önce (kilit dışı okuma ile kilitli yazım arasında) çalışır. */
let yaris: (() => Promise<void>) | null = null;
let getirSayisi = 0;
const kaynak: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    getirSayisi += 1;
    const coin = sembol.replace(/USDT$/, '');
    if (askida.has(coin)) return new Promise<Mum[] | null>(() => undefined);
    if (yaris) {
      const y = yaris;
      yaris = null;
      await y();
    }
    if (aralik !== '1d' || kesik.has(coin) || !MUMLAR[coin]) return null;
    return MUMLAR[coin]!.filter((m) => m.openTime >= bas && m.closeTime < simdi).slice(0, limit);
  },
};
const kapanislar: Herhangi[] = [];
function kur(icerik: TrainIcerigi = YAYIN, canli: CanliFiyatKaynagi = { son: async () => null }) {
  const ortam: TurOrtami = {
    db: prisma,
    saat: () => simdi,
    tazeMs: TAZE_MS,
    canli,
    kaliplar: trainKalipKaydi,
    icerik: () => icerik,
    bildir: (b, an) => bildir(b, an, { tercih: async () => true, cihazlar: async () => [{ id: 'cihaz-p10', locale: 'en-US', timezone: 'Etc/UTC' }] }),
    pushIptal: async () => undefined,
    yayinla: async () => undefined,
    kancalar: {
      kaynak: 'test',
      turKapanisi: async (id: string) => void kapanislar.push(await turKapanisi(id)),
      seferSonu: async () => undefined,
    },
    islemKaydi: { getir: async () => null },
    mumlar: kaynak,
    uyu: async (ms) => void (simdi += ms),
    rastgele: () => 0.5,
    bayrak: async (k: string) => k === SK_TRAIN_SURE_TAVANI_BAYRAGI && bayrakAcik,
  };
  return new TurServisi(ortam);
}
const kilit = (svc: TurServisi, seferId: string, a: string, b: string, tahminAdim: number, anahtar: string, pencereMs = P) =>
  svc.turAc(UID, seferId, { kalip: 'ikili', karar: { a, b, pencereMs, tahminAdim } }, anahtar);
const ic = async (turId: string) => motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as { tahminler: IkiliTahmin[] };
const ziller = () => prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
const xmin = async (id: string) => (await prisma.$queryRaw<{ x: string }[]>`SELECT xmin::text AS x FROM "SkTrainTur" WHERE id = ${id}`)[0]!.x;
/** Gerçek worker yolu: mum hattı tiki (kopuş taraması → mum işleme → kaçan seri taraması, d1 Z2 sırası). */
const tik = async (svc: TurServisi, ms: number) => {
  simdi = ms;
  await new MumHatti(svc, kaynak).tikle(new Date(ms));
};
/** Dört ölçülen tahmin (ayrık çiftler, gerçek seriler). */
const DORT: [string, string, number][] = [['BTC', 'ETH', 16], ['ETH', 'SOL', 16], ['BTC', 'SOL', 0], ['SOL', 'JUP', 16]];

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
    data: { id: UID, username: 'trp10_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  simdi = P + 3 * 3_600_000;
  bayrakAcik = false;
  kesik.clear();
  askida.clear();
  yaris = null;
  kapanislar.length = 0;
  getirSayisi = 0;
}, 60_000);

describe('P10 · DB uçtan uca', () => {
  it('(e) önizleme: iki çizgi (ilk = 100), r/ort/bölge YOK; liste dışı ve aynı coin 400; tek seri yok → kilit açık, ikisi yok → OFFLINE', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    const o = IkiliOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, { a: 'BTC', b: 'PAXG' }));
    expect(Object.keys(o).sort()).toEqual(['a', 'b', 'canli', 'eksik', 'kalip', 'kilitAcik', 'neden', 'okunduMs', 'pencereMs', 'seri']);
    expect(JSON.stringify(o)).not.toMatch(/"(r15|r30|r90|r120|ort|bolge)"/);
    expect([o.pencereMs, o.okunduMs, o.seri!.t.length, o.seri!.a[0], o.seri!.b[0], o.kilitAcik, o.neden, o.eksik]).toEqual([P, simdi, 120, 100, 100, true, null, null]);
    await expect(svc.onizleme(UID, sefer.id, { a: 'PAXG', b: 'BTC' })).rejects.toMatchObject({ kod: 'INVALID_DECISION', ayrinti: { neden: 'LISTE_DISI' } });
    await expect(svc.onizleme(UID, sefer.id, { a: 'ETH', b: 'ETH' })).rejects.toMatchObject({ ayrinti: { neden: 'AYNI_COIN' } });
    // Kapanmış mum başına memo: okunmuş seri (BTC, PAXG) aynı gün yeniden istenmez → kesinti henüz okunmamış coinlerle.
    const once = getirSayisi;
    await svc.onizleme(UID, sefer.id, { a: 'BTC', b: 'PAXG' });
    expect(getirSayisi).toBe(once);
    kesik.add('JUP');
    const tek = IkiliOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, { a: 'ETH', b: 'JUP' }));
    expect([tek.seri, tek.eksik, tek.kilitAcik]).toEqual([null, 'b', true]); // kilit seriyi bekletir (tahmin `bekliyor`), kapatmaz
    kesik.add('SOL');
    const yok = IkiliOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, { a: 'SOL', b: 'JUP' }));
    expect([yok.eksik, yok.kilitAcik, yok.neden]).toEqual(['ikisi', false, 'OFFLINE']);
  }, 60_000);

  it('(c)(f) kilit: aynı istekte ölçer (vektörle birebir), zil yok; aynı anahtar no-op; kararGorunur {a, b, tahmin}; görünür durum strict', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    const { tur } = await kilit(svc, sefer.id, 'BTC', 'PAXG', 0, 'g1');
    const g = IkiliGorunurDurumSemasi.parse(tur.gorunurDurum);
    expect([tur.durum, g.tahminler.length, g.tahminler[0]!.st, g.tahminler[0]!.olcum, g.tahminler[0]!.tahmin, g.tahminler[0]!.olay]).toEqual(['ACIK', 1, 'olculdu', beklenen('BTC', 'PAXG'), 0, null]);
    expect([g.tahminler[0]!.bolge, g.tahminler[0]!.tahminBolge, g.tahminler[0]!.isabet, g.sayac]).toEqual(['GEVSEK', 'GEVSEK', true, { olculen: 1, boyu: 5, isabet: 1, sonCift: { a: 'BTC', b: 'PAXG' }, sonOlcum: beklenen('BTC', 'PAXG').ort }]);
    expect(Object.keys(tur.karar as object).sort()).toEqual(['a', 'b', 'tahmin']);
    expect(await ziller()).toEqual([]);
    const tekrar = await kilit(svc, sefer.id, 'BTC', 'PAXG', 0, 'g1');
    expect([tekrar.tur.id, (await ic(tur.id)).tahminler.length]).toEqual([tur.id, 1]);
    // Kapılar sunucuda da: liste dışı · aynı coin · adım · eski pencere (409) — tur durumu değişmez, Binance'e gidilmez.
    const g0 = getirSayisi;
    await expect(kilit(svc, sefer.id, 'PAXG', 'BTC', 0, 'x1')).rejects.toMatchObject({ ayrinti: { neden: 'LISTE_DISI' } });
    await expect(kilit(svc, sefer.id, 'SOL', 'SOL', 0, 'x2')).rejects.toMatchObject({ ayrinti: { neden: 'AYNI_COIN' } });
    await expect(kilit(svc, sefer.id, 'BTC', 'ETH', 21, 'x3')).rejects.toMatchObject({ ayrinti: { neden: 'ADIM' } });
    await expect(kilit(svc, sefer.id, 'BTC', 'ETH', 1, 'x4', P - 8 * GUN)).rejects.toMatchObject({ kod: 'PENCERE_ESKI', http: 409 });
    expect([(await ic(tur.id)).tahminler.length, getirSayisi]).toEqual([1, g0]);
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id));
    expect(IkiliGorunurDurumSemasi.safeParse(s.turlar[0]!.gorunurDurum).success).toBe(true);
  }, 60_000);

  it('(d)(j) kaçan seri: bekliyor (deneme 1) → DENEME_MS\'ten önce dokunulmaz → BEKLEYEN_VAR → seri gelince ölçülür + TEK zil', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    kesik.add('PAXG');
    const { tur } = await kilit(svc, sefer.id, 'BTC', 'PAXG', 16, 'g1'); // BİRLİKTE dedi; ölçüm GEVŞEK → ıska
    const x = (await ic(tur.id)).tahminler[0]!;
    expect([x.st, x.deneme, x.eksikSeri]).toEqual(['bekliyor', 1, 'b']);
    const t0 = simdi;
    const x0 = await xmin(tur.id);
    const once = getirSayisi;
    await tik(svc, t0 + SB.DENEME_MS - 1);
    expect([await xmin(tur.id), getirSayisi]).toEqual([x0, once]); // zamanı gelmeden ağ yok, yazım yok
    await expect(kilit(svc, sefer.id, 'ETH', 'SOL', 16, 'g2')).rejects.toMatchObject({ ayrinti: { neden: 'BEKLEYEN_VAR' } });
    const on = IkiliOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, { a: 'ETH', b: 'SOL' }));
    expect([on.kilitAcik, on.neden]).toEqual([false, 'BEKLEYEN_VAR']); // ara hâl 3: önizleme açık turun kapısını söyler
    await tik(svc, t0 + SB.DENEME_MS); // hâlâ kesik: deneme 2, süre eklenir
    expect((await ic(tur.id)).tahminler[0]).toMatchObject({ st: 'bekliyor', deneme: 2, canliMs: SB.DENEME_MS });
    kesik.clear();
    await tik(svc, t0 + 2 * SB.DENEME_MS);
    const y = (await ic(tur.id)).tahminler[0]!;
    expect([y.st, y.olcum, y.gecikmeli, y.deneme]).toEqual(['olculdu', beklenen('BTC', 'PAXG'), true, 3]);
    await tik(svc, t0 + 3 * SB.DENEME_MS); // tekrar tik: zil tekil
    const z = await ziller();
    expect(z.map((r) => [(r.dataJson as Herhangi).trainOlay, r.body, r.deviceTokenId])).toEqual([
      [`tur:${tur.id}:ikili:g1:olculdu`, 'Guess #1 (BTC · PAXG): the record came in and was measured. MISS.', null],
    ]);
    expect((await kilit(svc, sefer.id, 'ETH', 'SOL', 16, 'g2')).tur.durum).toBe('ACIK'); // bekleyen kalktı: yeni kilit kabul
  }, 60_000);

  it('(d) «4 ölçülmüş + 1 eksik seri → tur ACIK, olculen 4, VOID 1»; tavan 10 deneme ∧ 5 dk; kopuş taraması turu VOID yapmaz; süreç kapalıyken süre sayılmaz', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    let turId = '';
    for (const [i, [a, b, adim]] of DORT.entries()) turId = (await kilit(svc, sefer.id, a, b, adim, `g${i + 1}`)).tur.id;
    kesik.add('PAXG');
    await kilit(svc, sefer.id, 'BTC', 'PAXG', 0, 'g5');
    const t0 = simdi;
    await tik(svc, t0 + 10 * 60_000); // 10 dk sonra (süreç kapalıydı): deneme 2, canlı süre 0
    expect((await ic(turId)).tahminler[4]).toMatchObject({ st: 'bekliyor', deneme: 2, canliMs: 0 });
    let t = t0 + 10 * 60_000;
    for (let i = 0; i < 9; i++) await tik(svc, (t += SB.DENEME_MS)); // deneme 11 · canlı 270 sn
    expect((await ic(turId)).tahminler[4]).toMatchObject({ st: 'bekliyor', deneme: 11, canliMs: 9 * SB.DENEME_MS });
    await tik(svc, (t += SB.DENEME_MS)); // canlı 300 sn → tavan
    const xs = (await ic(turId)).tahminler;
    const tr = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { sefer: true } });
    expect([tr.durum, tr.sefer.durum, xs.filter((x) => x.st === 'olculdu').length, xs[4]!.st, xs[4]!.eksikSeri]).toEqual(['ACIK', 'ACIK', 4, 'void', 'b']);
    expect((await ziller()).map((r) => r.body)).toEqual(['Guess #5 (BTC · PAXG): no series for PAXG. VOID, no score.']);
    await tik(svc, t + 3_600_000); // kopuş taraması: P10 turu kopuş yüklemi taşımaz, VOID olmaz
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).durum).toBe('ACIK');
  }, 120_000);

  it('(h) 5. ölçülen → KAPANDI · sefer BITTI · kaybedilen tur da seri yazar (KARAR 148) · seri günü = 5. ölçülenin KİLİT anı · karne cümlesi', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    // Hepsi BİRLİKTE dendi (adım 16): isabet = tembel → tur KAZANILMADI (pilot «hep-birlikte» vakası) — yine de seri yazar.
    const ilkKilit = simdi;
    for (const [i, [a, b]] of DORT.entries()) {
      await kilit(svc, sefer.id, a, b, 16, `g${i + 1}`);
      simdi += 10 * 60_000; // kilitler ayrı anlarda: seri günü ilk kilitten değil 5. ölçülenden
    }
    kesik.add('PAXG');
    const { tur } = await kilit(svc, sefer.id, 'BTC', 'PAXG', 16, 'g5');
    const kilitMs = simdi;
    expect(kilitMs).toBeGreaterThan(ilkKilit);
    kesik.clear();
    // Gün sınırı geçtikten sonra ölçülür: seri günü yine kilit günü (ölçüm günü değil).
    await tik(svc, P + GUN + 60_000);
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id }, include: { sefer: true } });
    expect([t.durum, t.netP1x, t.sefer.durum, t.kararAni?.getTime(), kapanislar.length]).toEqual(['KAPANDI', 0n, 'BITTI', kilitMs, 1]);
    expect(kapanislar[0]).toMatchObject({ seriGunu: new Date(kilitMs).toISOString().slice(0, 10) });
    // d1 Z6: gecikmeli 5. ölçüm TEK zil — olay zili sonucu söyler, genel «round closed» zili yazılmaz.
    expect((await ziller()).map((r) => (r.dataJson as Herhangi).trainOlay)).toEqual([`tur:${tur.id}:ikili:g5:olculdu`]);
    const s = SeferDtoSemasi.parse(await svc.sefer(UID, sefer.id));
    const k = s.karne as Herhangi;
    expect([k.tur.olculen, k.tur.kazandi, k.tur.isabet <= k.tur.tembel, k.ders.cumle.map((c: Herhangi) => c.anahtar)]).toEqual([5, false, true, ['isabet', 'tembel', 'fark', 'kisa', 'kazanilmadi']]);
    // K10: isabet SAYISI sunucudan; oran = sayı / ölçülen (istemci geri türetmez).
    expect([k.ders.isabet, k.ders.tahminSayisi, k.ders.isabetOrani]).toEqual([4, 5, 0.8]);
    const son = await kilit(svc, sefer.id, 'BTC', 'ETH', 1, 'g6').then(() => null, (e) => [e.kod, e.ayrinti]);
    expect(son).toEqual(['CAMPAIGN_CLOSED', { durum: 'BITTI' }]); // sefer = 1 tur: motor kalıba ulaşmadan reddeder (kalıbın TUR_DOLU dalı savunma)
  }, 60_000);

  it('(i) süre tavanı: bayrak açık + ders yayında DEĞİL → zil yok, tur açık (KARAR 149); yayında → 7. gün tek dönüş zili, 14. gün SURESI_DOLDU', async () => {
    bayrakAcik = true;
    const acik = kur(YAYIN);
    const kapali = kur(ICERIK); // aynı DB, ders `denetimli` (S-P10-3 öncesi)
    const s1 = (await acik.seferAc(UID, 'P10', 'en')).sefer;
    const { tur } = await kilit(acik, s1.id, 'BTC', 'ETH', 16, 'g1');
    const kilitMs = (await ic(tur.id)).tahminler[0]!.kilitMs;
    await tik(kapali, kilitMs + 15 * GUN);
    expect([await ziller(), (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).durum]).toEqual([[], 'ACIK']);
    await tik(acik, kilitMs + 7 * GUN + 1);
    expect((await ziller()).map((r) => r.body)).toEqual(['Measured guesses: 1/5. Lock a new guess, or this round closes in 7 days with no streak.']);
    await tik(acik, kilitMs + 14 * GUN + 1);
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id }, include: { sefer: true } });
    expect([t.durum, t.sefer.durum, kapanislar.length]).toEqual(['SURESI_DOLDU', 'SURESI_DOLDU', 0]);
  }, 60_000);
});

describe('P10 · KUYRUK K3 · önizleme canlı fiyatı (seyrek işlem gören JUP/PAXG)', () => {
  /**
   * Kök (ölçüldü 11-06, yerel Redis 10 dk): yazıcı sembolü yalnız işlem gördüğü 500 ms'de yazar; JUP en uzun boşluk
   * 49,7 sn (%67 süre 5 sn'den eski), PAXG %28. Gerçek okuyucu (`redisCanliFiyat`) testin kendi önekinde: canlı
   * `market:ticks:*` anahtarına yazılmaz.
   */
  const ONEK = `sk_test_p10k3_${process.pid}:ticks`;
  const yaz = async (coin: string, yasMs: number, fiyat: number) => {
    const at = simdi - yasMs;
    await redisClient.zAdd(`${ONEK}:${coin}:1s`, { score: at, value: `${at}:${fiyat}` });
  };
  afterEach(async () => {
    const k = await redisClient.keys(`${ONEK}:*`);
    if (k.length) await redisClient.del(k);
  });
  const onizle = async (svc: TurServisi, seferId: string, a: string, b: string) => IkiliOnizlemeDtoSemasi.parse(await svc.onizleme(UID, seferId, { a, b })).canli;

  it('ömür = yazıcının 1s saklama süresi (tek sayı)', () => {
    expect(SON_ISLEM_OMRU_MS).toBe(TICK_RETENTION['1s'] * 1000);
  });

  it('bağlantı canlı (BTC taze): PAXG 40 sn · JUP 9 dk önceki son işlem GERÇEK zamanıyla döner; işlemi hiç olmayan coin null', async () => {
    const svc = kur(YAYIN, redisCanliFiyat(redisClient, ONEK));
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    await yaz('BTC', 1_000, 101_000.5);
    await yaz('PAXG', 40_000, 3_990.1);
    await yaz('JUP', 9 * 60_000, 0.4321);
    expect(await onizle(svc, sefer.id, 'BTC', 'PAXG')).toEqual({ a: { fiyat: 101_000.5, zamanMs: simdi - 1_000 }, b: { fiyat: 3_990.1, zamanMs: simdi - 40_000 } });
    expect(await onizle(svc, sefer.id, 'SOL', 'JUP')).toEqual({ a: null, b: { fiyat: 0.4321, zamanMs: simdi - 9 * 60_000 } });
  }, 60_000);

  it('ömür dışı (10 dk + 1 ms) son işlem null — yazıcı silmemiş olsa da', async () => {
    const svc = kur(YAYIN, redisCanliFiyat(redisClient, ONEK));
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    await yaz('BTC', 0, 101_000);
    await yaz('JUP', SON_ISLEM_OMRU_MS, 0.43);
    await yaz('PAXG', SON_ISLEM_OMRU_MS + 1, 3_990);
    expect(await onizle(svc, sefer.id, 'SOL', 'JUP')).toEqual({ a: null, b: { fiyat: 0.43, zamanMs: simdi - SON_ISLEM_OMRU_MS } });
    expect((await onizle(svc, sefer.id, 'BTC', 'PAXG')).b).toBeNull();
  }, 60_000);

  it('bağlantı ölü (hiçbir sembol taze değil) → eski son işlem canlı diye yazılmaz: ikisi de null (KARAR 97)', async () => {
    const svc = kur(YAYIN, redisCanliFiyat(redisClient, ONEK));
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    for (const c of ['BTC', 'ETH', 'SOL', 'JUP']) await yaz(c, TAZE_MS + 1, 1);
    await yaz('PAXG', 40_000, 3_990);
    expect(await onizle(svc, sefer.id, 'BTC', 'PAXG')).toEqual({ a: null, b: null });
    // Tazelik sınırı dahil: tam TAZE_MS yaşındaki tik bağlantıyı canlı sayar.
    await yaz('ETH', TAZE_MS, 2);
    expect((await onizle(svc, sefer.id, 'BTC', 'PAXG')).b).toEqual({ fiyat: 3_990, zamanMs: simdi - 40_000 });
  }, 60_000);

  it('okuma hatası → null (sessiz sabit fiyat yok); gelecekten tik dönmez', async () => {
    const hatali: CanliFiyatKaynagi = { son: async () => { throw new Error('redis down'); } };
    const svc = kur(YAYIN, hatali);
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    expect(await onizle(svc, sefer.id, 'BTC', 'PAXG')).toEqual({ a: null, b: null });
    const svc2 = kur(YAYIN, redisCanliFiyat(redisClient, ONEK));
    await yaz('BTC', 0, 101_000);
    await yaz('PAXG', -1, 3_990); // simdi + 1 ms
    expect((await onizle(svc2, sefer.id, 'BTC', 'PAXG')).b).toBeNull();
  }, 60_000);
});

describe('P10 · DB d1 (denetim Z2 · Z3 · Z4 · Z5)', () => {
  /** `say` oyuncu: her biri bir P10 seferi + PAXG kesikken bir `bekliyor` tahmin. */
  async function bekleyenOyuncular(svc: TurServisi, say: number): Promise<string[]> {
    kesik.add('PAXG');
    const turlar: string[] = [];
    for (let i = 0; i < say; i++) {
      const uid = `${UID}_${i}`;
      await prisma.user.create({ data: { id: uid, username: `trp10_${i}`, email: null, isGuest: true, identities: { anonymous: [uid] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') } });
      const { sefer } = await svc.seferAc(uid, 'P10', 'en');
      turlar.push((await svc.turAc(uid, sefer.id, { kalip: 'ikili', karar: { a: 'BTC', b: 'PAXG', pencereMs: P, tahminAdim: 0 } }, `b${i}`)).tur.id);
    }
    return turlar;
  }
  const denemeler = async (ids: string[]) => Promise.all(ids.map(async (id) => (await ic(id)).tahminler[0]!.deneme));

  it('Z3: tarama yalnız bekleyen tahmini olan turu okur; Z2: tik başına en çok BEKLEYEN_TIK_TAVANI deneme, kalan sonraki tikte', async () => {
    const svc = kur();
    const olcululen = (await kilit(svc, (await svc.seferAc(UID, 'P10', 'en')).sefer.id, 'BTC', 'ETH', 16, 'g1')).tur.id;
    const ids = await bekleyenOyuncular(svc, BEKLEYEN_TIK_TAVANI + 2);
    const t0 = simdi;
    simdi = t0 + 30_000;
    const r = await svc.bekleyenTara(new Date(simdi));
    expect(r).toEqual({ okunan: BEKLEYEN_TIK_TAVANI + 2, denenen: BEKLEYEN_TIK_TAVANI, yazilan: BEKLEYEN_TIK_TAVANI }); // ölçülmüş tur okunmadı
    expect((await denemeler(ids)).sort()).toEqual([...Array(BEKLEYEN_TIK_TAVANI).fill(2), 1, 1].sort());
    simdi += 1_000;
    expect(await svc.bekleyenTara(new Date(simdi))).toEqual({ okunan: BEKLEYEN_TIK_TAVANI + 2, denenen: 2, yazilan: 2 }); // dinlenenler zamanını bekler
    expect(await denemeler(ids)).toEqual(Array(BEKLEYEN_TIK_TAVANI + 2).fill(2));
    expect((await ic(olcululen)).tahminler[0]!.st).toBe('olculdu');
  }, 120_000);

  it('Z2: Binance askıda — tik zaman aşımında biter (deneme sayılır), aynı istek tik içinde bir kez gider, mum işlemesi önce koşar', async () => {
    const svc = kur();
    const ids = await bekleyenOyuncular(svc, 3); // üçü de BTC·PAXG aynı pencere
    kesik.clear();
    askida.add('PAXG');
    const once = getirSayisi;
    const bas = Date.now();
    await tik(svc, simdi + 30_000);
    const sure = Date.now() - bas;
    expect(sure).toBeLessThan(BEKLEYEN_ZAMAN_ASIMI_MS + 2_000);
    expect(getirSayisi - once).toBe(2); // BTC + PAXG, üç tur için bir kez (memo)
    expect(await denemeler(ids)).toEqual([2, 2, 2]); // cevap yok = deneme; tur bekliyor
  }, 60_000);

  it('Z5: kilit dışı okuma ile yazım arasında tur değişirse (iç durum ya da durum) tarama yazmaz', async () => {
    const svc = kur();
    const [id] = await bekleyenOyuncular(svc, 1);
    kesik.clear();
    // (a) iç durum değişti: arada deneme sayacı başka bir yazımla 7 oldu
    yaris = async () => {
      const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id } });
      const j = t.sonucJson as Herhangi;
      j._motor.durumVerisi.tahminler[0].deneme = 7;
      await prisma.skTrainTur.update({ where: { id }, data: { sonucJson: j } });
    };
    simdi += 30_000;
    expect((await svc.bekleyenTara(new Date(simdi))).yazilan).toBe(0);
    expect((await ic(id!)).tahminler[0]).toMatchObject({ st: 'bekliyor', deneme: 7 });
    // (b) durum değişti: arada tur VOID oldu
    yaris = async () => void (await prisma.skTrainTur.update({ where: { id }, data: { durum: 'VOID' } }));
    simdi += 30_000;
    expect((await svc.bekleyenTara(new Date(simdi))).yazilan).toBe(0);
    expect([(await prisma.skTrainTur.findUniqueOrThrow({ where: { id } })).durum, (await ic(id!)).tahminler[0]!.st]).toEqual(['VOID', 'bekliyor']);
  }, 60_000);

  it('Z5 (c): arada tur başka yazımla KAPANDI oldu, adım da KAPANDI (aynı durum, iç durum aynı) → tarama kapanmış tura yazmaz, zil yok', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    let turId = '';
    for (const [i, [a, b, adim]] of DORT.entries()) turId = (await kilit(svc, sefer.id, a, b, adim, `g${i + 1}`)).tur.id;
    kesik.add('PAXG');
    await kilit(svc, sefer.id, 'BTC', 'PAXG', 0, 'g5');
    kesik.clear();
    const once = await ziller();
    yaris = async () => void (await prisma.skTrainTur.update({ where: { id: turId }, data: { durum: 'KAPANDI' } }));
    simdi += 30_000;
    expect((await svc.bekleyenTara(new Date(simdi))).yazilan).toBe(0);
    expect([(await ic(turId)).tahminler[4]!.st, (await ziller()).length]).toEqual(['bekliyor', once.length]);
  }, 60_000);

  it('Z4: aynı turda farklı anahtarlı iki eşzamanlı kilit → sıra n tekil (kilit altında)', async () => {
    const svc = kur();
    const { sefer } = await svc.seferAc(UID, 'P10', 'en');
    await kilit(svc, sefer.id, 'BTC', 'ETH', 16, 'g1');
    await Promise.all([kilit(svc, sefer.id, 'ETH', 'SOL', 16, 'g2'), kilit(svc, sefer.id, 'SOL', 'JUP', 16, 'g3')]);
    const tur = (await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } })).id;
    expect((await ic(tur)).tahminler.map((x) => x.n).sort()).toEqual([1, 2, 3]);
  }, 60_000);
});
