/**
 * FIRE YIĞINI ÖMRÜ — SÖZLEŞME (DERSLER KARAR 108 · Blok 311 · 2026-10-15) — GERÇEK Redis, davranışsal.
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * Tarihçe: Blok 310'da bu dosya bir ÖLÇÜMDÜ (onay 35 §D-2) ve motorun o günkü hâlini
 * kanıtladı: damga süre dolunca sıfırlanmıyordu → pencere sonrası doğan yığın eski
 * damgayla doğup sonraki eylemde / 100 ms fire tick'inde / 500 ms decay süpürmesinde
 * sönüyor, HİÇ kombo eklemiyordu (Ö4–Ö8). KARAR 108 bunu kusur saydı; dosya kararın
 * sözleşmesine çevrildi (ad aynı kaldı: ölçümün izi ve 310 mutasyon sınavı buraya bakar).
 *
 * KARAR 108: fire yığınlarının ömrü her Ultimate döngüsünün İLK yığınından 100 sn.
 * Süre dolunca `fire_last_stack_ts` SIFIRLANIR; sonraki ilk yığın yeni pencere açar.
 * Pencere içindeki yeni yığın damgayı YENİLEMEZ (hareketsizlik sayacı değil).
 * Dört yer tek kural — hepsi burada gerçek kodla koşar:
 *   · `lfa.redis.ts` (eylem yolu)            → S1–S6, S10, S11
 *   · decay Lua (kaynaktaki dize, gerçek Redis) → S7
 *   · `lfa-fire.worker.ts` (gerçek tick)      → S8, S9
 *   · `wssOnline.ts` bağlanma denetimi        → S12
 *
 * Saat: `jest.spyOn(Date, 'now')` (tests/setup/saat.ts bunu destekler). T0 gerçek
 * saatten alınır, mutlak an yazılmaz.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import redisClient from '../../src/core/config/redis';
import { initLFAState, processBiologicalInput, purgeLfaState } from '../../src/features/lfa/lfa.redis';
import { startLFAFireWorker } from '../../src/workers/lfa-fire.worker';
import { baglantidaFireOmru } from '../../src/sockets/wssOnline';

const UID = 'test-fire-omur-310';
const KEY = `lfa:state:${UID}`;
const FIRE_SET = 'lfa:fire_active_users';
const LIMIT = 5; // FIRE_MASTER seviyesi 5 → en çok 5 yığın
const OMUR_MS = 100_000;

let saat = 0;
let T0 = 0;
const sure = (ms: number) => {
  saat = T0 + ms;
};
/** Tek eylem: Normal tuş, +1 kombo, `aps` kadar APS birimi; FIRE_MASTER kuşanılı (`kusanili`). */
const vur = (aps: string, eylem = 'Normal', kusanili = true) =>
  processBiologicalInput(UID, '1', aps, false, kusanili, eylem, 0, 0, LIMIT, 0);
const durum = () => redisClient.hGetAll(KEY);
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gerçek fire worker'ı kurar, `kosul` sağlanana dek (en çok ~1 sn) tick'letir, saatleri söker. */
async function fireWorkerKos(kosul: (d: Record<string, string>) => boolean): Promise<number> {
  const gercekSetInterval = global.setInterval;
  const saatler: ReturnType<typeof setInterval>[] = [];
  const casus = jest.spyOn(global, 'setInterval').mockImplementation(((fn: () => void, ms?: number) => {
    const h = gercekSetInterval(fn, ms);
    saatler.push(h);
    return h;
  }) as typeof setInterval);
  try {
    startLFAFireWorker();
    for (let i = 0; i < 20 && !kosul(await durum()); i++) await bekle(50);
  } finally {
    saatler.forEach((h) => clearInterval(h));
    casus.mockRestore();
  }
  await bekle(150); // uçuştaki son tick bitsin
  return saatler.length;
}

describe('KARAR 108 — fire yığını ömrü İLK yığından 100 sn; süre dolunca damga sıfırlanır, yeni yığın yeni pencere açar', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
  });

  beforeEach(async () => {
    T0 = Math.floor(Date.now() / 1000) * 1000;
    saat = T0;
    jest.spyOn(Date, 'now').mockImplementation(() => saat);
    await purgeLfaState(UID);
    await redisClient.sRem(FIRE_SET, UID);
    await initLFAState(UID);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await purgeLfaState(UID);
    await redisClient.sRem(FIRE_SET, UID);
  });

  it('S1 — ilk yığın damgayı o anla yazar (10 APS birimi = 1 yığın)', async () => {
    await vur('10');
    const d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0));
  });

  it('S2 — pencere içinde doğan yeni yığın damgayı YENİLEMEZ (hareketsizlik sayacı değil)', async () => {
    await vur('10');
    sure(60_000);
    await vur('10');
    const d = await durum();
    expect(d.fire_stacks).toBe('2');
    expect(d.fire_last_stack_ts).toBe(String(T0));
  });

  it('S3 — 100 sn ilk yığından sayılır: son yığın 40 sn önce doğmuşken hepsi söner VE damga sıfırlanır', async () => {
    await vur('10');
    sure(60_000);
    await vur('10');
    sure(OMUR_MS - 1);
    await vur('1');
    expect((await durum()).fire_stacks).toBe('2'); // 99,999 sn: hâlâ yanıyor
    sure(OMUR_MS);
    await vur('1');
    const d = await durum();
    expect(d.fire_stacks).toBe('0');
    expect(d.fire_last_stack_ts).toBe('0'); // KARAR 108: damga sıfırlandı
  });

  it('S4 — pencere sonrası yeni yığın TAZE damgayla doğar (yeni pencere açar)', async () => {
    await vur('10');
    sure(OMUR_MS);
    await vur('10'); // önce söner + damga sıfırlanır, sonra aynı eylemde yeni yığın doğar
    const d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0 + OMUR_MS));
  });

  it('S5 — o yığın sonraki eylemde (50 ms sonra) YANMAYA devam eder; yeni pencerenin 100. sn\'sinde söner', async () => {
    await vur('10');
    sure(OMUR_MS);
    await vur('10');
    sure(OMUR_MS + 50);
    await vur('1');
    expect((await durum()).fire_stacks).toBe('1');
    sure(2 * OMUR_MS - 1);
    await vur('1');
    expect((await durum()).fire_stacks).toBe('1');
    sure(2 * OMUR_MS);
    await vur('1');
    const d = await durum();
    expect(d.fire_stacks).toBe('0');
    expect(d.fire_last_stack_ts).toBe('0');
  });

  it('S6 — pencere sonrası yığın yine BİRİKİR: aynı 10 eylem pencere içinde de sonra da 5e çıkar', async () => {
    const icerde: number[] = [];
    for (let i = 0; i < 10; i++) {
      sure(i * 1000);
      await vur('10');
      icerde.push(Number((await durum()).fire_stacks));
    }
    const disarda: number[] = [];
    for (let i = 0; i < 10; i++) {
      sure(OMUR_MS + i * 1000);
      await vur('10');
      disarda.push(Number((await durum()).fire_stacks));
    }
    expect(Math.max(...icerde)).toBe(LIMIT);
    expect(Math.max(...disarda)).toBe(LIMIT);
    expect((await durum()).fire_last_stack_ts).toBe(String(T0 + OMUR_MS));
  });

  it('S7 — decay Lua süpürmesi (kaynaktaki dize, gerçek Redis): süresi dolanı söndürür + damgayı sıfırlar; taze pencereye dokunmaz', async () => {
    const kaynak = readFileSync(join(__dirname, '../../src/workers/lfa-decay.worker.ts'), 'utf-8');
    const lua = kaynak.match(/const FIRE_EXPIRY_SWEEP_LUA = `([\s\S]*?)`;/);
    expect(lua).not.toBeNull();
    const supur = (an: number) => redisClient.eval(lua![1], { keys: [KEY], arguments: [String(an)] });

    await vur('10');
    await supur(T0 + OMUR_MS - 1);
    expect((await durum()).fire_stacks).toBe('1'); // 99,999 sn: dokunmaz
    await supur(T0 + OMUR_MS);
    let d = await durum();
    expect(d.fire_stacks).toBe('0');
    expect(d.fire_aps_accumulator).toBe('0');
    expect(d.fire_last_stack_ts).toBe('0');

    // Süpürmeden sonra ilk yığın yeni pencere açar; o pencere içinde süpürme dokunmaz.
    sure(OMUR_MS + 200);
    await vur('10');
    await supur(T0 + OMUR_MS + 700);
    d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0 + OMUR_MS + 200));
  });

  it('S8 — fire worker tick (gerçek, 100 ms): pencere sonrası yeni yığın yeni pencere açar ve KOMBO EKLER', async () => {
    await vur('10');
    sure(OMUR_MS);
    await vur('10');
    const once = await durum();
    expect(once.fire_stacks).toBe('1');
    expect(await redisClient.sIsMember(FIRE_SET, UID)).toBeTruthy();

    const kurulan = await fireWorkerKos((d) => BigInt(d.combo ?? '0') >= BigInt(once.combo) + 3n);
    const sonra = await durum();
    expect(kurulan).toBe(1);
    expect(BigInt(sonra.combo)).toBeGreaterThan(BigInt(once.combo)); // yığın başına tick başına +1
    expect(sonra.fire_stacks).toBe('1');
    expect(sonra.fire_last_stack_ts).toBe(String(T0 + OMUR_MS));
    expect(await redisClient.sIsMember(FIRE_SET, UID)).toBeTruthy();
  });

  it('S9 — fire worker tick: süresi dolan yığını söndürür, damgayı sıfırlar, kombo EKLEMEZ, kümeden çıkarır', async () => {
    await vur('10');
    sure(OMUR_MS); // eylem yok: yalnız worker görür
    const once = await durum();
    expect(once.fire_stacks).toBe('1');

    const kurulan = await fireWorkerKos((d) => d.fire_stacks === '0');
    const sonra = await durum();
    expect(kurulan).toBe(1);
    expect(sonra.fire_stacks).toBe('0');
    expect(sonra.fire_aps_accumulator).toBe('0');
    expect(sonra.fire_last_stack_ts).toBe('0');
    expect(sonra.combo).toBe(once.combo);
    expect(await redisClient.sIsMember(FIRE_SET, UID)).toBeFalsy();

    // Sonraki ilk yığın taze damgayla doğar.
    sure(OMUR_MS + 1000);
    await vur('10');
    expect((await durum()).fire_last_stack_ts).toBe(String(T0 + OMUR_MS + 1000));
  });

  it('S10 — Ultimate de damgayı sıfırlar: sonraki yığın taze damgayla doğar ve yanar', async () => {
    await vur('10');
    sure(OMUR_MS + 1000);
    await vur('0', 'Ultimate');
    expect((await durum()).fire_last_stack_ts).toBe('0');
    sure(OMUR_MS + 2000);
    await vur('10');
    sure(OMUR_MS + 3000);
    await vur('1');
    const d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0 + OMUR_MS + 2000));
  });

  it('S11 — pencere içinde çıkarılıp pencere SONRASI geri takılınca kalan eski damga ilk yığını söndürmez', async () => {
    await vur('10');
    sure(30_000);
    await vur('1', 'Normal', false); // kuşanma çıktı: yığınlar söner, damga kalır
    expect((await durum()).fire_stacks).toBe('0');
    sure(OMUR_MS + 5000);
    await vur('10'); // geri takıldı
    sure(OMUR_MS + 5050);
    await vur('1');
    const d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0 + OMUR_MS + 5000));
  });

  it('S12 — wssOnline bağlanma denetimi: süre dolduysa 0 döner ve Redis\'te üç alanı (damga dahil) sıfırlar; pencere içinde dokunmaz', async () => {
    const yazimlar: Promise<unknown>[] = [];
    const istemci = {
      hSet: (k: string, v: Record<string, string>) => {
        const p = redisClient.hSet(k, v);
        yazimlar.push(p);
        return p;
      },
    };
    await vur('10');
    await vur('10');
    expect(baglantidaFireOmru(UID, await durum(), T0 + OMUR_MS - 1, istemci)).toBe(2);
    expect(yazimlar).toHaveLength(0);

    expect(baglantidaFireOmru(UID, await durum(), T0 + OMUR_MS, istemci)).toBe(0);
    await Promise.all(yazimlar);
    const d = await durum();
    expect(d.fire_stacks).toBe('0');
    expect(d.fire_aps_accumulator).toBe('0');
    expect(d.fire_last_stack_ts).toBe('0');

    sure(OMUR_MS + 10);
    await vur('10');
    expect((await durum()).fire_last_stack_ts).toBe(String(T0 + OMUR_MS + 10));
  });
});
