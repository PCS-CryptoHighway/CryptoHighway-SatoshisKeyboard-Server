/**
 * TRAIN · X20 · S-P15-K — P15 ders kartının CANLI «akış kapsam satırı» (P15-PLAN §2 kare 1, pilot :697).
 *
 *  A — `kapsamOku`: gerçek Redis (`redis://127.0.0.1:6380`, test öneki; 6379'a ve canlı `sk:liq`e dokunulmaz) üstünde
 *      sayaçlı sarmalayıcıyla — çağrı başına TAM 2 okuma (`zRange` kapsam + `hGetAll` açık aralık), ham olay okunmaz;
 *      tam / kısmi / açık aralık bayat kuralı `akisOku`nunkiyle aynı.
 *  B — `p15KartKapsam`: pencere açık mum → şimdi · 1 sn bellek (aynı mumda ikinci liste isteği 0 okuma) · hata → null.
 *  C — `kartAkisKapsami`: kancasız kalıp → null (satır yok) · kanca atar / şekil bozuk → `{olcum: null}` («—»).
 *  D — `GET /dersler` (TurServisi.dersler, DB yerine sahte `groupBy`): gerçek katalog (hepsi yayında zorlanır), P15 eki
 *      sayaçlı gerçek-Redis okuyucusuyla → liste isteği başına Redis okuma sayısı ÖLÇÜLÜR; yalnız P15 kartı `akisKapsam` taşır.
 *  E — şema: `akisKapsam` opsiyonel (eski build toleransı), `{olcum}` katı.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import { createClient } from 'redis';

import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { dersKarti } from '../../src/features/sk-train/ilerleme.service';
import { kartAkisKapsami, sikismaEkiKur, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { p15KartBelleginiSil, p15KartKapsam, type P15Okuyuculari } from '../../src/features/sk-train/p15.okuma';
import { DersKartiDtoSemasi, KartAkisKapsamSemasi } from '../../src/features/sk-train/train.schema';
import { TurServisi, type KayitliKalip, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { SESSIZ_MS, liqAnahtar } from '../../src/features/sk-train/zorunlu-akis.kayit';
import { akisOku, kapsamOku } from '../../src/features/sk-train/zorunlu-akis.okuyucu';

const REDIS_URL = 'redis://127.0.0.1:6380';
const r = createClient({ url: REDIS_URL });
const ONEK = `sk:test:x20:${process.pid}`;
const K = liqAnahtar(ONEK);
const IV = 15 * 60_000;
// Sabit geçmiş an (S6: ileri takvim günü yok); kartın her yolu saati açıkça alır (`simdi` / `saat()`), gerçek saate bağlı değil.
const MUM = Date.parse('2026-10-01T10:00:00Z');
const SIMDI = MUM + 7 * 60_000;

/** Sayaçlı gerçek Redis: her komut `okumalar`a düşer (ölçüm). */
const okumalar: string[] = [];
const sayacli = {
  zRange: ((...a: Parameters<typeof r.zRange>) => (okumalar.push(`zRange ${String(a[0])}`), r.zRange(...a))) as typeof r.zRange,
  hGetAll: ((...a: Parameters<typeof r.hGetAll>) => (okumalar.push(`hGetAll ${String(a[0])}`), r.hGetAll(...a))) as typeof r.hGetAll,
};

async function temizle(): Promise<void> {
  const anahtarlar = await r.keys(`${ONEK}:*`);
  if (anahtarlar.length) await r.del(anahtarlar);
}

beforeAll(async () => {
  await r.connect();
  await temizle();
});
afterAll(async () => {
  await temizle();
  await r.quit();
});
beforeEach(async () => {
  okumalar.length = 0;
  p15KartBelleginiSil();
  await temizle();
});

describe('A · kapsamOku (gerçek Redis, sayaçlı)', () => {
  it('kapsam yok → kısmi, kapsamBas null; çağrı başına TAM 2 okuma, ham olay okunmaz', async () => {
    expect(await kapsamOku(MUM, SIMDI, SIMDI, sayacli, ONEK)).toEqual({ kismi: true, kapsamBas: null });
    expect(okumalar).toEqual([`zRange ${K.kapsam}`, `hGetAll ${K.kapsamAcik}`]);
  });

  it('açık aralık mum açılışından önce başlamış ve taze → tam; mum içinde başlamış → kısmi (kapsamBas = aralık başı)', async () => {
    await r.hSet(K.kapsamAcik, { from: String(MUM - 60_000), son: String(SIMDI - 1_000) });
    expect(await kapsamOku(MUM, SIMDI, SIMDI, sayacli, ONEK)).toEqual({ kismi: false, kapsamBas: MUM - 60_000 });
    await r.hSet(K.kapsamAcik, { from: String(MUM + 120_000), son: String(SIMDI - 1_000) });
    expect(await kapsamOku(MUM, SIMDI, SIMDI, sayacli, ONEK)).toEqual({ kismi: true, kapsamBas: MUM + 120_000 });
    expect(okumalar).toHaveLength(4);
  });

  it('açık aralık bayat (son nabız SESSIZ_MS\'ten eski) → kısmi; kapanmış tek aralık pencereyi örterse tam', async () => {
    await r.hSet(K.kapsamAcik, { from: String(MUM - 60_000), son: String(SIMDI - SESSIZ_MS - 1) });
    expect((await kapsamOku(MUM, SIMDI, SIMDI, sayacli, ONEK)).kismi).toBe(true);
    await r.del(K.kapsamAcik);
    await r.zAdd(K.kapsam, { score: MUM - 60_000, value: `${MUM - 60_000}:${SIMDI}:dur` });
    expect(await kapsamOku(MUM, SIMDI, SIMDI, sayacli, ONEK)).toEqual({ kismi: false, kapsamBas: MUM - 60_000 });
  });

  it('akisOku kapsamı kapsamOku ile aynı (tek kural); gelecek pencere RangeError', async () => {
    await r.hSet(K.kapsamAcik, { from: String(MUM + 120_000), son: String(SIMDI - 1_000) });
    const a = await akisOku('BTCUSDT', 1, MUM, SIMDI, SIMDI, r, ONEK);
    const k = await kapsamOku(MUM, SIMDI, SIMDI, r, ONEK);
    expect({ kismi: a!.kismi, kapsamBas: a!.kapsamBas }).toEqual(k);
    await expect(kapsamOku(MUM, SIMDI + 1, SIMDI, r, ONEK)).rejects.toThrow(RangeError);
  });
});

/** Sayaçlı gerçek-Redis P15 okuyucusu: kart yolu yalnız `kapsamOku`yu çağırmalı. */
const cagrilar: string[] = [];
const okuyucu: P15Okuyuculari = {
  akisOku: async (s, yon, from, to, simdi) => (cagrilar.push('akisOku'), akisOku(s as 'BTCUSDT', yon, from, to, simdi, sayacli, ONEK)),
  takerPayi: async () => (cagrilar.push('takerPayi'), null),
  sonEmirler: async () => (cagrilar.push('sonEmirler'), []),
  kapsamOku: (from, to, simdi) => (cagrilar.push('kapsamOku'), kapsamOku(from, to, simdi, sayacli, ONEK)),
};

describe('B · p15KartKapsam (pencere · 1 sn bellek · hata)', () => {
  beforeEach(() => void (cagrilar.length = 0));

  it('pencere [açık mum, şimdi]; aynı mumda < 1 sn ikinci çağrı Redis\'e gitmez; 1 sn sonra yeniden okur', async () => {
    await r.hSet(K.kapsamAcik, { from: String(MUM - 60_000), son: String(SIMDI - 1_000) });
    expect(await p15KartKapsam(okuyucu, IV, SIMDI)).toEqual({ tam: true, kapsamBas: MUM - 60_000 });
    expect(await p15KartKapsam(okuyucu, IV, SIMDI + 999)).toEqual({ tam: true, kapsamBas: MUM - 60_000 });
    expect(okumalar).toHaveLength(2);
    await p15KartKapsam(okuyucu, IV, SIMDI + 1_000);
    expect(okumalar).toHaveLength(4);
    expect(cagrilar).toEqual(['kapsamOku', 'kapsamOku']); // akış toplamı / taker / son emir OKUNMAZ
  });

  it('okuyucu atarsa (async ya da senkron) null — kart «—», istisna dışarı sızmaz', async () => {
    const asenkron: P15Okuyuculari = { ...okuyucu, kapsamOku: async () => Promise.reject(new Error('redis kopuk')) };
    const senkron: P15Okuyuculari = { ...okuyucu, kapsamOku: () => { throw new Error('senkron'); } };
    expect(await p15KartKapsam(asenkron, IV, SIMDI)).toBeNull();
    expect(await p15KartKapsam(senkron, IV, SIMDI)).toBeNull();
  });
});

describe('C · kartAkisKapsami (tek kaynak, ATMAZ)', () => {
  const s = {} as never;
  it('kancasız kalıp → null; kanca değeri → {olcum}; null → {olcum: null}; atar / bozuk şekil → {olcum: null}', async () => {
    expect(await kartAkisKapsami(undefined, s, SIMDI)).toBeNull();
    expect(await kartAkisKapsami({}, s, SIMDI)).toBeNull();
    expect(await kartAkisKapsami({ kartAkisKapsam: async () => ({ tam: false, kapsamBas: 5 }) }, s, SIMDI)).toEqual({ olcum: { tam: false, kapsamBas: 5 } });
    expect(await kartAkisKapsami({ kartAkisKapsam: async () => null }, s, SIMDI)).toEqual({ olcum: null });
    expect(await kartAkisKapsami({ kartAkisKapsam: async () => { throw new Error('x'); } }, s, SIMDI)).toEqual({ olcum: null });
    expect(await kartAkisKapsami({ kartAkisKapsam: async () => ({ tam: 1, kapsamBas: 5 }) as never }, s, SIMDI)).toEqual({ olcum: null });
  });

  it('ürün kaydında kanca yalnız sikisma\'da (öteki kalıpların kartı satır taşımaz)', () => {
    expect(trainKalipKaydi().filter((k) => k.kartAkisKapsam).map((k) => k.id)).toEqual(['sikisma']);
  });
});

/** Gerçek ders JSON'ları, yayın kapısı geçilmiş hâlde (sk-train-k emsali; yalnız test). */
function yayindaIcerik(): TrainIcerigi {
  const kaynak = path.join(__dirname, '../../src/content/sk/train');
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-x20-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.copyFileSync(path.join(kaynak, 'index.json'), path.join(kok, 'index.json'));
  for (const f of fs.readdirSync(path.join(kaynak, 'dersler')).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(kaynak, 'dersler', f), 'utf-8')) as Record<string, unknown>;
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } };
    fs.writeFileSync(path.join(kok, 'dersler', f), JSON.stringify(y));
  }
  return trainIcerigiOku(kok);
}

describe('D · GET /dersler — liste isteği başına Redis okuması (ölçüm)', () => {
  const ICERIK = yayindaIcerik();
  let simdi = SIMDI;
  const kaliplar = (): readonly KayitliKalip[] =>
    trainKalipKaydi().map((k) => (k.id === 'sikisma' ? ({ ...k, ...sikismaEkiKur(okuyucu) } as KayitliKalip) : k));
  const ortam = { db: { skTrainSefer: { groupBy: async () => [] } }, saat: () => simdi, kaliplar, icerik: () => ICERIK } as unknown as TurOrtami;
  const svc = new TurServisi(ortam);
  beforeEach(() => void (cagrilar.length = 0));

  it('yalnız P15 kartı akisKapsam taşır; liste başına 2 okuma, aynı saniyede ikinci liste 0, ders detayı belleği paylaşır', async () => {
    await r.hSet(K.kapsamAcik, { from: String(MUM + 120_000), son: String(SIMDI - 1_000) });
    const t0 = process.hrtime.bigint();
    const kartlar = await svc.dersler('x20', 'en');
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const satirli = kartlar.filter((d) => d.akisKapsam != null).map((d) => [d.id, d.akisKapsam]);
    expect(satirli).toEqual([['P15', { olcum: { tam: false, kapsamBas: MUM + 120_000 } }]]);
    expect(kartlar.filter((d) => d.id !== 'P15').every((d) => d.akisKapsam === null)).toBe(true);
    expect(okumalar).toEqual([`zRange ${K.kapsam}`, `hGetAll ${K.kapsamAcik}`]);
    // eslint-disable-next-line no-console
    console.log(`[X20 ölçüm] GET /dersler: ${kartlar.length} kart · Redis okuması ${okumalar.length} · ${ms.toFixed(1)} ms`);

    await svc.dersler('x20', 'tr');
    expect((await svc.ders('x20', 'P15', 'en')).akisKapsam).toEqual({ olcum: { tam: false, kapsamBas: MUM + 120_000 } });
    expect(okumalar).toHaveLength(2);
    expect(cagrilar).toEqual(['kapsamOku']);

    simdi += 1_000;
    await svc.dersler('x20', 'en');
    expect(okumalar).toHaveLength(4);
    expect((await svc.ders('x20', 'P03', 'en')).akisKapsam).toBeNull();
  });

  it('Redis okunamazsa liste düşmez: P15 satırı {olcum: null} («—»)', async () => {
    const kopuk: P15Okuyuculari = { ...okuyucu, kapsamOku: async () => Promise.reject(new Error('redis kopuk')) };
    const svc2 = new TurServisi({ ...ortam, kaliplar: () => trainKalipKaydi().map((k) => (k.id === 'sikisma' ? ({ ...k, ...sikismaEkiKur(kopuk) } as KayitliKalip) : k)) });
    const kart = (await svc2.dersler('x20', 'en')).find((d) => d.id === 'P15')!;
    expect(kart.akisKapsam).toEqual({ olcum: null });
  });
});

describe('D2 · Home kartı (ilerleme.service › dersKarti) aynı alanı yazar', () => {
  it('verilen akisKapsam karta geçer; kancasız derste null (DTO şemasından geçerek)', () => {
    const icerik = yayindaIcerik();
    const p15 = icerik.dersler.get('P15')!;
    const p03 = icerik.dersler.get('P03')!;
    expect(dersKarti(p15, 'en', 'acik', null, null, { olcum: { tam: true, kapsamBas: MUM } })!.akisKapsam).toEqual({ olcum: { tam: true, kapsamBas: MUM } });
    expect(dersKarti(p15, 'tr', 'acik', null, null, { olcum: null })!.akisKapsam).toEqual({ olcum: null });
    expect(dersKarti(p03, 'en', 'acik', null, null)!.akisKapsam).toBeNull();
  });
});

describe('E · şema', () => {
  it('akisKapsam opsiyonel (eski build toleransı) · null · {olcum: null} · {olcum: {tam, kapsamBas}}; fazla anahtar red', () => {
    const alan = DersKartiDtoSemasi.shape.akisKapsam;
    for (const x of [undefined, null, { olcum: null }, { olcum: { tam: true, kapsamBas: null } }, { olcum: { tam: false, kapsamBas: MUM } }]) expect(alan.safeParse(x).success).toBe(true);
    for (const x of [{}, { olcum: { tam: true } }, { olcum: null, fazla: 1 }, { olcum: { tam: true, kapsamBas: -1 } }]) expect(alan.safeParse(x).success).toBe(false);
    expect(KartAkisKapsamSemasi.safeParse({ olcum: null }).success).toBe(true);
  });
});
