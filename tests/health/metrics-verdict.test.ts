/**
 * METRİK KATMANI NÖBETİ — p95 · WS bağlantısı · cron süresi (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ══════════════════════════════════════════════════════
 * Sunucuda gecikme/metrik-alarm katmanı YOKTU: `p95|percentile|histogram`
 * src/ altında KAYNAK dosyada 0 isabet, `wsConnections|p95RequestMs|
 * slowestCronMs` depo genelinde 0 isabet, `src/jobs/scheduler.ts`te
 * `durationMs|elapsed|Date.now|performance.now` 0 isabet. Gözlem `pm2` +
 * `/health` ile sınırlıydı.
 *
 * ═══ BU SÜİT NEYİ ÇİVİLİYOR ═══════════════════════════════════════════════
 *  1. KAPSAM: `initializeJobs()`in zamanladığı HER cron ölçülüyor (N/N) —
 *     "çoğu ölçülüyor" yeterli değildir, atlanan tam da yavaş olan olabilir.
 *  2. GERÇEK ÖLÇÜM: sarmalayıcı süreyi GERÇEKTEN ölçüyor ve `durationMs`
 *     olarak logluyor.
 *  3. ÜÇ HÂL AYRIK: `unmeasured` (ölçüm katmanı yok) · `unknown` (kayıtlı
 *     ama koşmadı) · `ok`/`slow` (gerçek ölçüm). Bunlar TEK SAYIYA EZİLEMEZ.
 *  4. WS: "0 bağlantı" ile "WS sunucusu kurulmadı" AYNI ŞEKLE sahip DEĞİL.
 *  5. EŞİK AŞIMI: `status` düşer, HTTP KODU 200 KALIR (503 dönerse her
 *     deploy rollback'e girer — controller'ın kendi yazılı dersi).
 *  6. DEPLOY KAPISI: `metrik_hukmu` metrik bloğu YOKKEN yeşil DEMİYOR.
 *
 * ═══ 🔴 KAPI KENDİ KURULUMUNU ÖLÇMEZ ══════════════════════════════════════
 * Hiçbir iddia "bugün 17 iş var" gibi GÜNÜN DURUMUNA çapalı değil. Kapsam
 * iddiası `cron.getTasks().size` ile ölçüm defterini KARŞILAŞTIRIR: 18. iş
 * eklendiğinde test kendiliğinden 18/18 sorar, sarmalayıcısız eklenirse
 * KIRILIR. Vakum koruması ayrıca "en az bir iş yakalandı"yı önce kanıtlar —
 * boş liste asla yeşil değildir.
 */

import { execFileSync } from 'child_process';
import path from 'path';
import request from 'supertest';
import type { WebSocketServer } from 'ws';

// ── node-cron SAHTESİ: gerçek zamanlayıcı kurulmaz, çağrılar YAKALANIR.
// `getTasks()` gerçek node-cron gibi davranır (her `schedule` bir görev
// ekler) — böylece kapsam iddiası üretimdeki değişmezin AYNISINI ölçer.
jest.mock('node-cron', () => {
  const yakalanan: Array<{ ifade: string; geri: (...a: unknown[]) => unknown }> = [];
  const gorevler = new Map<string, { ifade: string }>();
  return {
    __esModule: true,
    __yakalanan: yakalanan,
    __gorevler: gorevler,
    default: {
      schedule: (ifade: string, geri: (...a: unknown[]) => unknown) => {
        yakalanan.push({ ifade, geri });
        gorevler.set(`gorev-${gorevler.size}`, { ifade });
        return { stop: () => undefined, start: () => undefined };
      },
      getTasks: () => gorevler,
    },
  };
});

// Sezon devri `initializeJobs()` içinde AÇILIŞ TELAFİSİ olarak bir kez
// doğrudan koşuyor (`void devriKostur('boot')`). Konumuz devir değil ölçüm;
// gerçek DB yazımını süite sokmamak için nötrlenir.
jest.mock('../../src/jobs/season-rollover.job', () => ({
  processSeasonRollover: jest.fn().mockResolvedValue(undefined),
}));

// Ölçümün GERÇEK olduğunu kanıtlamak için süresi BİZİM belirlediğimiz bir iş
// gerekiyor. `tme.roll` seçildi: gövdesi tek çağrıdan ibaret.
jest.mock('../../src/jobs/tme-roll.job', () => ({
  processTmeRoll: jest.fn(
    () => new Promise<void>(cozum => setTimeout(cozum, 25)),
  ),
}));

// `/health` probe'ları — bu süitin konusu değil. LİSTE ELLE TUTULMAZ:
// `health-mock-kapsami.test.ts` nöbeti, controller'ın `health.servise`ten
// ithal ettiği HER adın burada bulunmasını zorunlu kılar.
jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
  checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }), // M4 · S5-c
  checkMailTransport: jest
    .fn()
    .mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-08-22T00:00:00.000Z' }),
  checkSeasonChain: jest
    .fn()
    .mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-08-22T00:00:00.000Z' }),
  checkAppleReadiness: jest
    .fn()
    .mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-08-22T00:00:00.000Z' }),
}));

import app from '../../src/app';
import logger from '../../src/core/config/logger';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import {
  cronMetrikOzeti,
  cronOlcumleriniSifirla,
  initializeJobs,
} from '../../src/jobs/scheduler';
import {
  aktifBaglantiSayisi,
  initWebSocketServer,
  wsSunucusuKurulduMu,
} from '../../src/sockets/wssOnline';
import {
  dedektorSelftest,
  gecikmeOzeti,
  satirdanIstek,
  yuzdelik,
} from '../../scripts/metrics-rollup';

const KOK = process.cwd();

interface CronSahtesi {
  __yakalanan: Array<{ ifade: string; geri: (...a: unknown[]) => unknown }>;
  __gorevler: Map<string, { ifade: string }>;
}

/**
 * Sahte modülü tip DARALTMASIYLA alır. `as` denetlemez, SUSTURUR — bu yüzden
 * şekil ÇALIŞMA ZAMANINDA sorulur; sahte bozulursa test adıyla kırılır.
 */
function cronSahtesi(): CronSahtesi {
  const m = jest.requireMock('node-cron') as Partial<CronSahtesi>;
  if (!Array.isArray(m.__yakalanan) || !(m.__gorevler instanceof Map)) {
    throw new Error('node-cron sahtesi beklenen şekli taşımıyor — nöbet kör kalırdı.');
  }
  return { __yakalanan: m.__yakalanan, __gorevler: m.__gorevler };
}

function vitriniTemizKur() {
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-08-22T20:00:00Z'),
    blockedPackKeys: new Set(),
    blockedProductIds: new Set(),
    blockedCaravanItemIds: new Set(),
    blockedTopupIds: new Set(),
  });
}

/** `metrik_hukmu`yu gerçek bash'te koşar — kapı KODDAN okunur, taklit edilmez. */
function metrikHukmu(govde: string): { kod: number; cikti: string } {
  const betik = path.join(KOK, 'scripts/lib/health-verdict.sh');
  try {
    const cikti = execFileSync(
      'bash',
      ['-c', `. "$1"; metrik_hukmu "$2"`, 'bash', betik, govde],
      { encoding: 'utf-8' },
    );
    return { kod: 0, cikti };
  } catch (err) {
    const e = err as { status?: number; stdout?: string };
    return { kod: typeof e.status === 'number' ? e.status : -1, cikti: e.stdout ?? '' };
  }
}

beforeEach(() => {
  vitriniTemizKur();
  delete process.env.HEALTH_SLOW_CRON_MS;
});

afterEach(() => {
  __setStorefrontAuditForTest(null);
  delete process.env.HEALTH_SLOW_CRON_MS;
});

// ═══════════════════════════════════════════════════════════════════════════
describe('cron süre ölçümü — KAPSAM', () => {
  it('🔴 VAKUM + KAPSAM: zamanlanan HER iş ölçülüyor (N/N), ve N > 0', async () => {
    const sahte = cronSahtesi();
    sahte.__yakalanan.length = 0;
    sahte.__gorevler.clear();
    cronOlcumleriniSifirla();

    initializeJobs();

    const zamanlanan = sahte.__yakalanan.length;
    // 🔴 VAKUM İLK İŞ: hiç iş yakalanmadıysa "hepsi ölçülüyor" YALANDIR.
    // `all([])` bu depoda bir oturumda dört kez yalan söyledi.
    expect(zamanlanan).toBeGreaterThan(0);
    // Üretimdeki değişmezin AYNISI: node-cron'un kayıt defteri = ölçüm defteri.
    expect(sahte.__gorevler.size).toBe(zamanlanan);
    expect(cronMetrikOzeti().izlenenIs).toBe(zamanlanan);
  });

  it('kayıtlı ama KOŞMAMIŞ iş, "0 ms" DEĞİL "hiç koşmadı" olarak durur', () => {
    const ozet = cronMetrikOzeti();
    expect(ozet.izlenenIs).toBeGreaterThan(0);
    // Bir önceki testte hiçbir geri çağrı çağrılmadı.
    expect(ozet.kosanIs).toBe(0);
    expect(ozet.enYavasMs).toBeNull();
    expect(ozet.enYavasIs).toBeNull();
  });

  it('🔴 GERÇEK ÖLÇÜM: bir iş koşturulunca süresi ölçülür ve `durationMs` loglanır', async () => {
    const sahte = cronSahtesi();
    const casus = jest.spyOn(logger, 'info');

    // `*/15 * * * *` bu dosyada TEK: TME günlük pencere devri (`tme.roll`).
    const kayit = sahte.__yakalanan.find(k => k.ifade === '*/15 * * * *');
    // 🔴 VAKUM: iş bulunamadıysa test "geçti" DİYEMEZ — hiçbir şey ölçmemiş olur.
    expect(kayit).toBeDefined();

    await kayit!.geri();

    const ozet = cronMetrikOzeti();
    expect(ozet.kosanIs).toBe(1);
    expect(ozet.enYavasIs).toBe('tme.roll');
    // Sahte iş 25 ms uyuyor; zamanlayıcı toleransı için 20.
    expect(ozet.enYavasMs).toBeGreaterThanOrEqual(20);

    // winston aşırı yüklemesi çağrıyı tek elemanlı bir demet sanıyor; gerçek
    // çağrı `(mesaj, yük)`. Şekil ÇALIŞMA ZAMANINDA doğrulanıyor — `as` tek
    // başına bir iddiadır, kanıt değil.
    const cagrilar = casus.mock.calls as unknown as unknown[][];
    const sureSatiri = cagrilar.find(c => String(c[0]) === 'cron:tme.roll.duration');
    expect(sureSatiri).toBeDefined();
    const yuk = sureSatiri![1] as { durationMs?: number } | undefined;
    expect(typeof yuk?.durationMs).toBe('number');
    expect(yuk!.durationMs).toBeGreaterThanOrEqual(20);
    casus.mockRestore();
  });

  it('🔴 HATA FIRLATAN İŞ DE ÖLÇÜLÜR — ölçüm `finally` içindedir', async () => {
    cronOlcumleriniSifirla();
    const sahte = cronSahtesi();
    sahte.__yakalanan.length = 0;
    sahte.__gorevler.clear();

    const tme = jest.requireMock('../../src/jobs/tme-roll.job') as {
      processTmeRoll: jest.Mock;
    };
    tme.processTmeRoll.mockImplementationOnce(
      () => new Promise((_c, red) => setTimeout(() => red(new Error('patladı')), 25)),
    );

    initializeJobs();
    const kayit = sahte.__yakalanan.find(k => k.ifade === '*/15 * * * *');
    expect(kayit).toBeDefined();

    await expect(kayit!.geri()).rejects.toThrow('patladı');

    // Başarısız koşum ölçüm dışında kalsaydı "her şey hızlı" görünürdü —
    // `triggered`↔`completed` damgası eşleştirmenin kayıtlı kusuru.
    const ozet = cronMetrikOzeti();
    expect(ozet.kosanIs).toBe(1);
    expect(ozet.enYavasIs).toBe('tme.roll');
    expect(ozet.enYavasMs).toBeGreaterThanOrEqual(20);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('/health metrik bloğu — ÜÇ HÂL AYRIK', () => {
  it('ölçüm katmanı YOKSA `unmeasured` — ve "0 ms" DEĞİL `null`', async () => {
    cronOlcumleriniSifirla();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.metrics.cron.status).toBe('unmeasured');
    expect(res.body.metrics.cron.slowestCronMs).toBeNull();
    expect(String(res.body.metrics.cron.why).length).toBeGreaterThan(0);
  });

  it('kayıtlı ama koşmamışsa `unknown` — `unmeasured`tan AYRI', async () => {
    cronOlcumleriniSifirla();
    const sahte = cronSahtesi();
    sahte.__yakalanan.length = 0;
    sahte.__gorevler.clear();
    initializeJobs();

    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.metrics.cron.status).toBe('unknown');
    expect(res.body.metrics.cron.slowestCronMs).toBeNull();
    expect(res.body.metrics.cron.trackedJobs).toBeGreaterThan(0);
  });

  it('gerçek ölçüm varsa `ok` + sayı; eşik ADIYLA gövdede', async () => {
    const sahte = cronSahtesi();
    const kayit = sahte.__yakalanan.find(k => k.ifade === '*/15 * * * *');
    expect(kayit).toBeDefined();
    await kayit!.geri();

    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.metrics.cron.status).toBe('ok');
    expect(typeof res.body.metrics.cron.slowestCronMs).toBe('number');
    expect(res.body.metrics.cron.slowestJob).toBe('tme.roll');
    expect(res.body.metrics.cron.thresholdMs).toBeGreaterThan(0);
  });

  it('🔴 EŞİK AŞIMI: `status` DÜŞER ama HTTP KODU 200 KALIR', async () => {
    // Ölçüm zaten var (önceki test koşturdu); eşiği 0'a çekmek YETER.
    process.env.HEALTH_SLOW_CRON_MS = '0';
    const res = await request(app).get('/health');

    expect(res.body.metrics.cron.status).toBe('slow');
    expect(res.body.status).toBe('degraded');
    // 503 dönerse her deploy rollback'e girer — controller'ın yazılı dersi.
    expect(res.status).toBe(200);
  });

  it('TERS YÖN: eşik geniş olduğunda `slow` DEĞİL ve `status` geri `ok`', async () => {
    process.env.HEALTH_SLOW_CRON_MS = '600000';
    const res = await request(app).get('/health');
    expect(res.body.metrics.cron.status).toBe('ok');
    expect(res.body.status).toBe('ok');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('WS bağlantı metriği — "0 bağlantı" ≠ "sunucu kurulmadı"', () => {
  it('WS sunucusu KURULMADAN `unknown` döner — 0 DEĞİL', async () => {
    expect(wsSunucusuKurulduMu()).toBe(false);
    const res = await request(app).get('/health');
    expect(res.body.metrics.ws.status).toBe('unknown');
    expect(res.body.metrics.ws.wsConnections).toBeNull();
    expect(String(res.body.metrics.ws.why).length).toBeGreaterThan(0);
  });

  it('WS sunucusu KURULUNCA `ok` + gerçek sayı (0 geçerli bir ölçümdür)', async () => {
    const sahteWss = { on: jest.fn() } as unknown as WebSocketServer;
    initWebSocketServer(sahteWss);
    expect(wsSunucusuKurulduMu()).toBe(true);
    expect(aktifBaglantiSayisi()).toBe(0);

    const res = await request(app).get('/health');
    expect(res.body.metrics.ws.status).toBe('ok');
    expect(res.body.metrics.ws.wsConnections).toBe(0);
  });

  it('p95 UYDURULMUYOR: `unmeasured` + `null` + kaynağı ADIYLA', async () => {
    const res = await request(app).get('/health');
    expect(res.body.metrics.request.status).toBe('unmeasured');
    expect(res.body.metrics.request.p95RequestMs).toBeNull();
    expect(res.body.metrics.request.source).toBe('scripts/metrics-rollup.ts');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('metrics-rollup ayrıştırıcısı — SENTETİK girdi, günün durumu DEĞİL', () => {
  it('🔴 dedektör selftest sentetik girdide geçiyor', () => {
    const st = dedektorSelftest();
    expect(st.notlar.length).toBeGreaterThan(0);
    expect(st.notlar.filter(n => n.startsWith('✕'))).toEqual([]);
    expect(st.gecti).toBe(true);
  });

  it('gerçek winston biçimi ayrışıyor, TAKLİT satır ayrışmıyor', () => {
    const o = satirdanIstek(
      '[2026-08-22 22:16:44] info: POST /refinement/refine 200 - 8ms - ip: ::ffff:127.0.0.1',
    );
    expect(o).toEqual({ yontem: 'POST', yol: '/refinement/refine', kod: 200, ms: 8 });
    // Bir DÖKÜM satırı istek satırını taklit edebilir — dedektör yutmamalı.
    expect(satirdanIstek("  note: 'flush every 500ms - ip: yok',")).toBeNull();
  });

  it('🔴 BOŞ ÖRNEKLEM `0` DEĞİL `null` üretir', () => {
    expect(yuzdelik([], 95)).toBeNull();
    const bos = gecikmeOzeti([]);
    expect(bos.ornek).toBe(0);
    expect(bos.p95).toBeNull();
    expect(bos.enYavas).toBeNull();
  });

  it('yüzdelik matematiği doğru ve en yavaş istek ADIYLA çıkıyor', () => {
    const ozet = gecikmeOzeti([
      { yontem: 'GET', yol: '/a', kod: 200, ms: 1 },
      { yontem: 'GET', yol: '/b', kod: 200, ms: 2 },
      { yontem: 'POST', yol: '/agir', kod: 200, ms: 900 },
    ]);
    expect(ozet.ornek).toBe(3);
    expect(ozet.p95).toBe(900);
    expect(ozet.enYavas?.yol).toBe('/agir');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('deploy kapısı — metrik_hukmu (gerçek bash)', () => {
  const OLCULDU_TEMIZ =
    '{"status":"ok","metrics":{"ws":{"status":"ok","wsConnections":3},"cron":{"status":"ok","slowestCronMs":40},"request":{"status":"unmeasured","p95RequestMs":null}}}';

  it('🔴 VAKUM: `metrics` bloğu YOKSA kapı YEŞİL DEMEZ', () => {
    const eski = '{"status":"ok","db":"ok","firebase":"ok","redis":true}';
    const h = metrikHukmu(eski);
    expect(h.kod).toBe(3);
    expect(h.cikti).toContain('METRİK BLOĞU YOK');
  });

  it('ölçülmüş ve eşik içindeyse 0', () => {
    const h = metrikHukmu(OLCULDU_TEMIZ);
    expect(h.kod).toBe(0);
    expect(h.cikti).toContain('metrikler');
  });

  it('cron `slow` ise 2 — ölçülmüş AŞIM, bilinmeyenden AYRI', () => {
    const h = metrikHukmu(OLCULDU_TEMIZ.replace('"cron":{"status":"ok"', '"cron":{"status":"slow"'));
    expect(h.kod).toBe(2);
    expect(h.cikti).toContain('CRON YAVAŞ');
  });

  it('cron `unmeasured` ise 3 — kapı arızası, sağlıklı hâl DEĞİL', () => {
    const h = metrikHukmu(
      OLCULDU_TEMIZ.replace('"cron":{"status":"ok"', '"cron":{"status":"unmeasured"'),
    );
    expect(h.kod).toBe(3);
    expect(h.cikti).toContain('CRON HİÇ ÖLÇÜLMÜYOR');
  });

  it('🔴 BEYAZ-LİSTE: tanınmayan bir durum SESSİZCE geçemez', () => {
    const h = metrikHukmu(
      OLCULDU_TEMIZ.replace('"cron":{"status":"ok"', '"cron":{"status":"zzz_uydurma"'),
    );
    expect(h.kod).toBe(3);
    expect(h.cikti).toContain('TANINMIYOR');
  });

  it('WS okunamadıysa 3 — 0 bağlantı ile karıştırılmaz', () => {
    const h = metrikHukmu(OLCULDU_TEMIZ.replace('"ws":{"status":"ok"', '"ws":{"status":"unknown"'));
    expect(h.kod).toBe(3);
    expect(h.cikti).toContain('WS OKUNAMADI');
  });

  it('saglik_hukmu ALTYAPI hükmünü metrik uyarısı YÜZÜNDEN değiştirmez', () => {
    // Metrik bloğu olmayan TEMİZ bir altyapı gövdesi hâlâ exit 0 vermeli:
    // metrik sınıfı VERİ'dir, rollback tetiklemez.
    const betik = path.join(KOK, 'scripts/lib/health-verdict.sh');
    const temiz =
      '{"status":"ok","db":"ok","firebase":"ok","redis":true,"workers":{"activeMission":"alive","liquidationWatcher":"alive"},"storefront":{"status":"clean"},"mail":{"status":"ok"}}';
    let kod = 0;
    try {
      execFileSync('bash', ['-c', `. "$1"; saglik_hukmu "$2"`, 'bash', betik, temiz], {
        encoding: 'utf-8',
      });
    } catch (err) {
      kod = (err as { status?: number }).status ?? -1;
    }
    expect(kod).toBe(0);
  });
});
