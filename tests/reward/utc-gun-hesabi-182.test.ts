/**
 * #182 · ödül günü ve «dün» UTC ile — sunucu TZ'si yaz saatli bölgede (Europe/Berlin)
 * DST gecesinde de UTC gün kaymaz.
 *
 * Kalibrasyon AYRI bir node sürecinde `TZ=Europe/Berlin` ile koşar (jest içinde
 * `process.env.TZ` değiştirmek güvenilir değil). Ölçülen kayma anı: 2026-03-29T23:30Z
 * (Berlin yaz saati başladığı gece) — eski `setDate(getDate() - 1)` UTC 29'u verir,
 * beklenen 28. Yeni yardımcılar yalnız UTC metotları kullanır → TZ'den bağımsız.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { odulHedefGunu } from '../../src/features/leaderboard/reward/leaderboard.reward.service';
import { dunUtc } from '../../src/jobs/scheduler';

const AN = '2026-03-29T23:30:00.000Z';

function berlindeKos(js: string): string {
  const r = spawnSync(process.execPath, ['-e', js], {
    env: { ...process.env, TZ: 'Europe/Berlin' },
    encoding: 'utf8',
    timeout: 30_000,
    killSignal: 'SIGKILL',
  });
  return r.stdout.trim();
}

describe('#182 UTC gün hesabı (TZ=Europe/Berlin, DST gecesi)', () => {
  it('kalibrasyon: Berlin sürecinde eski yerel hesap UTC günü KAYDIRIR, UTC hesap kaydırmaz', () => {
    const cikti = berlindeKos(`
      const a = new Date('${AN}');
      const eski = new Date(a.getTime()); eski.setDate(a.getDate() - 1);
      const yeni = new Date(a.getTime()); yeni.setUTCDate(a.getUTCDate() - 1);
      console.log(JSON.stringify({ yerelGun: a.getDate(), eski: eski.toISOString(), yeni: yeni.toISOString() }));
    `);
    expect(JSON.parse(cikti)).toEqual({ yerelGun: 30, eski: '2026-03-29T00:30:00.000Z', yeni: '2026-03-28T23:30:00.000Z' });
  });

  it('odulHedefGunu(now, 1) → UTC 28 Mart, saat korunur', () => {
    expect(odulHedefGunu(new Date(AN), 1).toISOString()).toBe('2026-03-28T23:30:00.000Z');
    expect(odulHedefGunu(new Date(AN), 0).toISOString()).toBe(AN);
  });

  it('dunUtc → UTC 28 Mart; getUTCDay doğru gün', () => {
    const d = dunUtc(new Date(AN));
    expect(d.toISOString()).toBe('2026-03-28T23:30:00.000Z');
    expect(d.getUTCDay()).toBe(6); // 28 Mart 2026 Cumartesi
  });

  it('kaynak: iki yardımcı yerel `setDate` kullanmaz', () => {
    for (const [dosya, ad] of [
      ['src/features/leaderboard/reward/leaderboard.reward.service.ts', 'odulHedefGunu'],
      ['src/jobs/scheduler.ts', 'dunUtc'],
    ] as const) {
      const k = fs.readFileSync(path.join(__dirname, '../..', dosya), 'utf8');
      const bas = k.indexOf(`export function ${ad}(`);
      expect(bas).toBeGreaterThan(-1);
      const govde = k.slice(bas, k.indexOf('\n}\n', bas));
      expect(govde).toMatch(/setUTCDate\(/);
      expect(govde).not.toMatch(/\.setDate\(/);
    }
  });
});

// Denetçi-2 RET 11afe586 · U3/U4: kusur çağrı satırlarındaydı, yardımcılar değil; ölçüt «Berlin
// sürecinde periodStart UTC günü doğru» der → ÜRETİM modülleri Berlin sürecinde yüklenip koşar.
describe('#182 UTC · çağrı yerleri + üretim kodu Berlin sürecinde (U3 · U4)', () => {
  const KOK = path.join(__dirname, '../..');
  const yorumsuz = (f: string) => fs.readFileSync(path.join(KOK, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  it('U3 · ödül dağıtımı hedef günü `odulHedefGunu(now, offsetDays)` ile alır; dosyada yerel `.setDate(` yok', () => {
    const k = yorumsuz('src/features/leaderboard/reward/leaderboard.reward.service.ts');
    expect(k).toMatch(/const targetDate = odulHedefGunu\(now, offsetDays\);/);
    expect(k).toMatch(/resolvePeriodDates\(periodType, targetDate\)\.periodStart/);
    expect(k).not.toMatch(/\.setDate\(/);
  });

  it('U4 · scheduler periyot seçimi «dün»ü `dunUtc(today)` ile alır; dosyada yerel `.setDate(` yok', () => {
    const k = yorumsuz('src/jobs/scheduler.ts');
    expect(k).toMatch(/const yest = dunUtc\(today\);/);
    expect(k).toMatch(/yest\.getUTCDay\(\) === 0/);
    expect(k).not.toMatch(/\.setDate\(/);
  });

  it('Berlin sürecinde üretim modülleri: DST gecesi periodStart UTC 28 Mart', () => {
    const r = spawnSync(
      process.execPath,
      [
        '-r',
        'ts-node/register/transpile-only',
        '-e',
        `const { odulHedefGunu } = require('./src/features/leaderboard/reward/leaderboard.reward.service');
         const { dunUtc } = require('./src/jobs/scheduler');
         const { resolvePeriodDates } = require('./src/utils/time');
         const a = new Date('${AN}');
         const h = odulHedefGunu(a, 1);
         console.log('SONUC ' + JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, periodStart: resolvePeriodDates('DAILY', h).periodStart.toISOString(), dun: dunUtc(a).toISOString(), gun: dunUtc(a).getUTCDay() }));
         process.exit(0);`,
      ],
      { cwd: KOK, env: { ...process.env, TZ: 'Europe/Berlin', FIREBASE_AUTH_MOCK: 'true', NODE_ENV: 'test' }, encoding: 'utf8', timeout: 90_000, killSignal: 'SIGKILL' },
    );
    const satir = (r.stdout ?? '').split('\n').find((x) => x.startsWith('SONUC '));
    expect(satir).toBeDefined();
    expect(JSON.parse(satir!.slice(6))).toEqual({ tz: 'Europe/Berlin', periodStart: '2026-03-28T00:00:00.000Z', dun: '2026-03-28T23:30:00.000Z', gun: 6 });
  }, 120_000);
});
