/**
 * X207 · worker süreci SIGTERM'de çıkar — tek ortak kapanış (`src/core/process/surec-kapanisi.ts`)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1 — SIGTERM → işçiler durur → uçuştaki iş biter → kaynaklar kapanır →
 *       exit(0); sıra bağlayıcı (kaynak, iş bitmeden kapanmaz).
 *  K2 — uçuştaki iş bitmezse son tarihte exit(1); bitmeyen loglanır; süre sınırlı.
 *  K3 — durdurucu hatası kapanışı durdurmaz (loglanır, exit 0).
 *  K4 — kapanış sırasında ikinci sinyal → hemen exit(1); kapanış bir kez koşar.
 *  K5 — beklerken başlayan iş de beklenir; `ucustakiIs` sözü aynen döner (hata korunur).
 *  K6 — SIGINT de aynı yol; işçi kendi sinyalini dinlemez (4 sınıf işçide
 *       `process.once('SIG…')` yok).
 *  K7 — aralıklı işçi (arcade) durdurucusu yeni turu keser, koşan tur
 *       `ucustakiIs` ile kayıtlı: kapanış onu bitmeden kaynakları kapatmaz.
 */
import { EventEmitter } from 'events';
import { readFileSync } from 'fs';
import path from 'path';

import {
  KAPANIS_SURESI_MS,
  surecKapanisiKur,
  ucustakiIs,
  ucustakiIsSayisi,
  ucustakilerBitsin,
} from '../../src/core/process/surec-kapanisi';

const bekle = (ms: number) => new Promise<void>((c) => setTimeout(c, ms));

function kur(o: { isciler?: { ad: string; dur: () => unknown }[]; kaynaklar?: { ad: string; dur: () => unknown }[]; sureMs?: number } = {}) {
  const olaylar: string[] = [];
  const cikis: number[] = [];
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const surec = new EventEmitter();
  const k = surecKapanisiKur({
    isciler: o.isciler ?? [],
    kaynaklar: o.kaynaklar ?? [],
    logger,
    sureMs: o.sureMs ?? 2_000,
    cik: (kod) => {
      cikis.push(kod);
      olaylar.push(`exit:${kod}`);
    },
    surec,
  });
  return { k, olaylar, cikis, logger, surec };
}

afterEach(async () => {
  await ucustakilerBitsin();
});

describe('X207 · ortak kapanış', () => {
  it('K1 SIGTERM → işçi durur → uçuştaki iş biter → kaynak kapanır → exit(0)', async () => {
    const olaylar: string[] = [];
    let isBitti = false;
    void ucustakiIs(bekle(120).then(() => { isBitti = true; olaylar.push('is:bitti'); }));
    const { surec, cikis, olaylar: o2 } = kur({
      isciler: [
        { ad: 'a', dur: async () => { await bekle(20); olaylar.push('isci:a'); } },
        { ad: 'b', dur: () => olaylar.push('isci:b') },
      ],
      kaynaklar: [{ ad: 'redis', dur: async () => { expect(isBitti).toBe(true); olaylar.push('kaynak:redis'); } }],
    });
    const bas = Date.now();
    surec.emit('SIGTERM');
    while (cikis.length === 0) await bekle(5);
    expect(cikis).toEqual([0]);
    expect(olaylar).toEqual(['isci:b', 'isci:a', 'is:bitti', 'kaynak:redis']);
    expect(o2).toEqual(['exit:0']);
    expect(Date.now() - bas).toBeLessThan(1_000);
  });

  it('K2 bitmeyen iş → son tarihte exit(1), bitmeyen loglanır', async () => {
    let birak!: () => void;
    void ucustakiIs(new Promise<void>((c) => (birak = c)));
    const kaynak = jest.fn();
    const { k, cikis, logger } = kur({ isciler: [{ ad: 'a', dur: () => undefined }], kaynaklar: [{ ad: 'redis', dur: kaynak }], sureMs: 150 });
    const bas = Date.now();
    const kod = await k.kapat('SIGTERM');
    const gecen = Date.now() - bas;
    expect(kod).toBe(1);
    expect(cikis).toEqual([1]);
    expect(gecen).toBeGreaterThanOrEqual(140);
    expect(gecen).toBeLessThan(1_000);
    const [, meta] = logger.error.mock.calls.find((c) => String(c[0]).includes('süre doldu'))!;
    expect(meta.bitmeyen).toEqual(expect.arrayContaining([expect.stringContaining('uçuştaki iş')]));
    expect(KAPANIS_SURESI_MS).toBe(10_000);
    birak();
  });

  it('K2b durdurucusu asılı kalan işçi de süreyi aşamaz', async () => {
    const { k, logger } = kur({ isciler: [{ ad: 'asili', dur: () => new Promise(() => undefined) }], sureMs: 100 });
    expect(await k.kapat('SIGTERM')).toBe(1);
    const [, meta] = logger.error.mock.calls.find((c) => String(c[0]).includes('süre doldu'))!;
    expect(meta.bitmeyen).toContain('asili');
  });

  it('K3 durdurucu hatası kapanışı durdurmaz', async () => {
    const kaynak = jest.fn();
    const { k, logger } = kur({
      isciler: [{ ad: 'bozuk', dur: () => { throw new Error('patladı'); } }],
      kaynaklar: [{ ad: 'prisma', dur: kaynak }],
    });
    expect(await k.kapat('SIGTERM')).toBe(0);
    expect(kaynak).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith('[Kapanis] durdurma hatası', expect.objectContaining({ ad: 'bozuk' }));
  });

  it('K4 ikinci sinyal → hemen exit(1); kapanış bir kez koşar', async () => {
    const dur = jest.fn(() => bekle(200));
    const { surec, cikis } = kur({ isciler: [{ ad: 'a', dur }] });
    surec.emit('SIGTERM');
    surec.emit('SIGTERM');
    expect(cikis).toEqual([1]);
    while (cikis.length < 2) await bekle(5);
    expect(dur).toHaveBeenCalledTimes(1);
  });

  it('K5 beklerken başlayan iş de beklenir; ucustakiIs sözü aynen döner', async () => {
    const sira: string[] = [];
    void ucustakiIs(bekle(40).then(() => {
      sira.push('ilk');
      void ucustakiIs(bekle(60).then(() => sira.push('ikinci')));
    }));
    const { k } = kur({ kaynaklar: [{ ad: 'r', dur: () => sira.push('kaynak') }] });
    expect(await k.kapat('SIGTERM')).toBe(0);
    expect(sira).toEqual(['ilk', 'ikinci', 'kaynak']);

    const hata = new Error('x');
    await expect(ucustakiIs(Promise.reject(hata))).rejects.toBe(hata);
    await expect(ucustakiIs(Promise.resolve(7))).resolves.toBe(7);
    await bekle(0);
    expect(ucustakiIsSayisi()).toBe(0);
  });

  it('K6 SIGINT de aynı yol; sınıf işçileri sinyali kendileri dinlemez', async () => {
    const dur = jest.fn();
    const { surec, cikis } = kur({ isciler: [{ ad: 'a', dur }] });
    surec.emit('SIGINT');
    while (cikis.length === 0) await bekle(5);
    expect(dur).toHaveBeenCalledTimes(1);
    expect(cikis).toEqual([0]);
    for (const f of ['activeMission', 'deployment', 'campaign', 'push']) {
      const kaynak = readFileSync(path.join(__dirname, `../../src/workers/${f}.worker.ts`), 'utf8');
      expect(kaynak).not.toMatch(/process\.(once|on)\('SIG/);
    }
    const kosucu = readFileSync(path.join(__dirname, '../../src/workers/run-worker.ts'), 'utf8');
    expect(kosucu).toMatch(/surecKapanisiKur\(/);
  });
});

describe('X207 · run-worker: her işçinin durdurucusu kayıtlı', () => {
  it('K8 başlatılan her işçi `isci(…)` ile kayda geçer; çıplak başlatma yok', () => {
    const kosucu = readFileSync(path.join(__dirname, '../../src/workers/run-worker.ts'), 'utf8');
    const govde = kosucu.slice(kosucu.indexOf('(async () => {'));
    // Tek istisna: LFA ödül işçisinin çağrısı içerik defterleri için çıplak; durdurucusu hemen altında kayıtlı.
    const ciplak = [...govde.matchAll(/^ {2}(start\w+Worker)\(\);/gm)].map((m) => m[1]);
    expect(ciplak).toEqual(['startLFALeaderboardRewardWorker']);
    expect(govde).toMatch(/^ {2}startLFALeaderboardRewardWorker\(\);\n {2}isci\('lfaLeaderboardReward', stopLFALeaderboardRewardWorker\);/m);
    const baslatilan = [...govde.matchAll(/^ {2}await (\w+)\.start\(\);/gm)].map((m) => m[1]);
    expect(baslatilan).toHaveLength(9);
    for (const w of baslatilan) expect(govde).toMatch(new RegExp(`isci\\('\\w+', \\(\\) => ${w}\\.(stop|close)\\(\\)\\)`));
    expect([...govde.matchAll(/isci\('/g)]).toHaveLength(20);
  });
});

describe('X207 · aralıklı işçi koşan turu kesmez', () => {
  it('K7 train: durdurucu yeni turu keser; koşan tur bitmeden kaynak kapanmaz', async () => {
    // Gerçek işçi döngüsü, enjekte mum hattı: tik 150 ms sürer.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { startSkTrainWorker } = require('../../src/workers/sk-train.worker');
    let tur = 0;
    let bitenTur = 0;
    const hat = {
      tikle: async () => {
        tur += 1;
        await bekle(150);
        bitenTur += 1;
        return { sorgu: 0, kopusVoid: 0 };
      },
    };
    const isler = { tikle: async () => ({ p02: 0, p03: 0, p05: 0, p15: 0, p15Akis: 0, p16: 0 }) };
    const dur = startSkTrainWorker(hat, 20, isler);
    while (tur === 0) await bekle(5);
    const sira: string[] = [];
    const { k } = kur({ isciler: [{ ad: 'skTrain', dur }], kaynaklar: [{ ad: 'redis', dur: () => sira.push(`kaynak:${bitenTur}`) }] });
    expect(bitenTur).toBe(0);
    expect(await k.kapat('SIGTERM')).toBe(0);
    expect(sira).toEqual(['kaynak:1']);
    await bekle(100);
    expect(tur).toBe(1); // durdurucudan sonra yeni tur yok
  });
});
