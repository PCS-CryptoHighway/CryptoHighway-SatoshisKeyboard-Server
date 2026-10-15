/**
 * FIRE YIĞINI ÖMRÜ — ÖLÇÜM (Blok 310 · onay 35 §D-2 · 2026-10-15) — GERÇEK Redis, davranışsal.
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * Bu dosya bir ÖLÇÜMDÜR, bir kural çivisi değil: motorun BUGÜN ne yaptığını gerçek
 * `processBiologicalInput` + gerçek Redis + iki worker'ın kendi koduyla kanıtlar.
 * Kod DEĞİŞMEDİ (Blok 310'da davranış kararı orkestrada: "ilk yığından ömür" mü,
 * "hareketsizlik" mi). Karar kodu değiştirirse bu dosya bilerek kırmızıya döner ve
 * kararın yeni sözleşmesiyle yeniden yazılır; künye/seed metni de yeniden ölçülür.
 *
 * Ölçülen mekanizma (`lfa.redis.ts` FIRE ITEM bloğu):
 *   · `fire_last_stack_ts` yalnız `=== 0` iken yazılır → döngünün İLK yığınının anı.
 *   · 100 sn dolunca `fire_stacks` + `fire_aps_accumulator` sıfırlanır, damga SIFIRLANMAZ.
 *   · Damgayı yalnız Ultimate sıfırlar.
 *   ⇒ Pencere sonrası doğan yığın eski damgayla doğar; sonraki eylemde (ya da 100 ms
 *     fire tick'inde, 500 ms decay süpürmesinde) yine söner ve hiç kombo eklemez.
 *
 * Saat: `jest.spyOn(Date, 'now')` (tests/setup/saat.ts bunu destekler). T0 gerçek
 * saatten alınır, mutlak an yazılmaz.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import redisClient from '../../src/core/config/redis';
import { initLFAState, processBiologicalInput, purgeLfaState } from '../../src/features/lfa/lfa.redis';
import { startLFAFireWorker } from '../../src/workers/lfa-fire.worker';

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
/** Tek eylem: Normal tuş, +1 kombo, `aps` kadar APS birimi; FIRE_MASTER kuşanılı. */
const vur = (aps: string, eylem = 'Normal') =>
  processBiologicalInput(UID, '1', aps, false, true, eylem, 0, 0, LIMIT, 0);
const durum = () => redisClient.hGetAll(KEY);
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('D-2 ölçüm — fire yığını ömrü bugün İLK yığından sayılır, pencere sonrası yığın anında söner', () => {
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

  it('Ö1 — ilk yığın damgayı o anla yazar (10 APS birimi = 1 yığın)', async () => {
    await vur('10');
    const d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0));
  });

  it('Ö2 — pencere içinde doğan yeni yığın damgayı YENİLEMEZ (hareketsizlik sayacı değil)', async () => {
    await vur('10');
    sure(60_000);
    await vur('10');
    const d = await durum();
    expect(d.fire_stacks).toBe('2');
    expect(d.fire_last_stack_ts).toBe(String(T0));
  });

  it('Ö3 — 100 sn ilk yığından sayılır: son yığın 40 sn önce doğmuşken hepsi söner', async () => {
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
    expect(d.fire_last_stack_ts).toBe(String(T0)); // damga sıfırlanmadı
  });

  it('Ö4 — pencere sonrası yeni yığın ESKİ damgayla doğar', async () => {
    await vur('10');
    sure(OMUR_MS);
    await vur('10'); // önce söner, sonra aynı eylemde yeni yığın doğar
    const d = await durum();
    expect(d.fire_stacks).toBe('1');
    expect(d.fire_last_stack_ts).toBe(String(T0));
  });

  it('Ö5 — o yığın bir sonraki eylemde (50 ms sonra) söner', async () => {
    await vur('10');
    sure(OMUR_MS);
    await vur('10');
    sure(OMUR_MS + 50);
    await vur('1');
    expect((await durum()).fire_stacks).toBe('0');
  });

  it('Ö6 — pencere sonrası yığın BİRİKEMEZ: aynı 10 eylem pencere içinde 5e, sonra en çok 1e çıkar', async () => {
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
    expect(Math.max(...disarda)).toBe(1);
  });

  it('Ö7 — decay worker süpürmesi (kaynaktaki Lua, gerçek Redis) eski damgalı yığını söndürür', async () => {
    const kaynak = readFileSync(join(__dirname, '../../src/workers/lfa-decay.worker.ts'), 'utf-8');
    const lua = kaynak.match(/const FIRE_EXPIRY_SWEEP_LUA = `([\s\S]*?)`;/);
    expect(lua).not.toBeNull();
    await vur('10');
    sure(OMUR_MS);
    await vur('10');
    expect((await durum()).fire_stacks).toBe('1');
    await redisClient.eval(lua![1], { keys: [KEY], arguments: [String(OMUR_MS + T0 + 500)] });
    expect((await durum()).fire_stacks).toBe('0');
  });

  it('Ö8 — fire worker tick (100 ms) eski damgalı yığını söndürür ve HİÇ kombo eklemez', async () => {
    await vur('10');
    sure(OMUR_MS);
    await vur('10');
    const once = await durum();
    expect(once.fire_stacks).toBe('1');
    expect(await redisClient.sIsMember(FIRE_SET, UID)).toBeTruthy();

    const gercekSetInterval = global.setInterval;
    const saatler: ReturnType<typeof setInterval>[] = [];
    const casus = jest.spyOn(global, 'setInterval').mockImplementation(((fn: () => void, ms?: number) => {
      const h = gercekSetInterval(fn, ms);
      saatler.push(h);
      return h;
    }) as typeof setInterval);
    try {
      startLFAFireWorker();
      for (let i = 0; i < 20 && (await durum()).fire_stacks !== '0'; i++) await bekle(50);
    } finally {
      saatler.forEach((h) => clearInterval(h));
      casus.mockRestore();
    }
    const sonra = await durum();
    expect(saatler).toHaveLength(1);
    expect(sonra.fire_stacks).toBe('0');
    expect(sonra.combo).toBe(once.combo);
    expect(await redisClient.sIsMember(FIRE_SET, UID)).toBeFalsy();
  });

  it('Ö9 — yalnız Ultimate damgayı sıfırlar: sonraki yığın taze damgayla doğar ve yanar', async () => {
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
});
