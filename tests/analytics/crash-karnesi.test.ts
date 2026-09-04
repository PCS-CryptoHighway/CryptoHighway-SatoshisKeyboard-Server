import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  buildBilinmiyor,
  crashKarnesi,
  karneyiHesapla,
  ortamOf,
  temizOran,
  type HamSatir,
} from '../../src/features/analytics/crash-karnesi.service';

/**
 * ÇÖKÜŞ KARNESİ — beş kuralın çivisi (F20.4, 2026-09-04).
 *
 * Her kural prod'da ÖLÇÜLMÜŞ bir tuzağın karşılığıdır:
 *   K1 ham 910/1237 "%74 ölüm" = simülatör + geliştirme telefonu; gerçek %16.
 *   K2 payda yoksa oran YOKTUR — 1.0 "kimse çökmedi" diye okunur.
 *   K3 13 crash satırının build'i "1.2" (pazarlama sürümü zarfı eziyor).
 *   K4 sahne/cihaz yalnız gerçek; kimlik 8 karakter.
 *   K5 yükleyici yalnız karne olaylarını okur (reached_game gibi kalabalık
 *      olaylar tabloyu 20k satıra taşıyor).
 *
 * MUTASYON KANITI (mut-204.sh): M1 `ortamOf` dbg=1 → gerçek ⇒ K1 kırmızı ·
 * M2 `temizOran` payda 0 → 1 ⇒ K2 kırmızı · M3 `buildBilinmiyor` daima false
 * ⇒ K3 kırmızı.
 */

const since = new Date('2026-08-16T00:00:00Z');
const t = (gun: number) => new Date(since.getTime() + gun * 86_400_000);

function satir(event: string, meta: Record<string, unknown>, at: Date = t(1)): HamSatir {
  return { message: `funnel ${event}`, meta: { event, platform: 'ios', ...meta }, createdAt: at };
}
const gercek = { dbg: '0', sim: '0' };
const sim = { dbg: '1', sim: '1' };
const dev = { dbg: '1', sim: '0' };

describe('K1 — ortam kaynağın kendi bayrağından', () => {
  it('sim=1 simülatördür — dbg ne derse desin', () => {
    expect(ortamOf({ sim: '1', dbg: '0' })).toBe('simulator');
    expect(ortamOf({ sim: '1', dbg: '1' })).toBe('simulator');
  });
  it('dbg=1 geliştirme telefonudur; dbg=0 && sim=0 gerçektir', () => {
    expect(ortamOf({ sim: '0', dbg: '1' })).toBe('gelistirme');
    expect(ortamOf({ sim: '0', dbg: '0' })).toBe('gercek');
  });
  it('bayrak yoksa bilinmiyor — gerçeğe SAYILMAZ', () => {
    expect(ortamOf({})).toBe('bilinmiyor');
    expect(ortamOf({ sim: '0' })).toBe('bilinmiyor');
    expect(ortamOf(null)).toBe('bilinmiyor');
  });
  it('manşet yalnız gerçek cihazdan: simülatörün 5/5 ölümü gerçeğin oranına girmez', () => {
    const rows: HamSatir[] = [];
    for (let i = 0; i < 10; i++) rows.push(satir('app_launch', { ...gercek, build: '281', install_id: `G${i}` }));
    for (let i = 0; i < 2; i++) rows.push(satir('unclean_shutdown', { ...gercek, build: '281', prev_build: '281', stage: 'reached_game', install_id: `G${i}` }));
    for (let i = 0; i < 5; i++) {
      rows.push(satir('app_launch', { ...sim, build: '272', install_id: 'SIM' }));
      rows.push(satir('unclean_shutdown', { ...sim, build: '272', prev_build: '272', stage: 'perf_sample', install_id: 'SIM' }));
    }
    rows.push(satir('app_launch', { ...dev, build: '281', install_id: 'DEV' }));
    rows.push(satir('unclean_shutdown', { ...dev, build: '281', prev_build: '281', stage: 'app_launch', install_id: 'DEV' }));
    const k = karneyiHesapla(rows, since);
    expect(k.ortamlar.gercek).toMatchObject({ acilis: 10, kirli: 2, temizOran: 0.8 });
    expect(k.ortamlar.simulator).toMatchObject({ acilis: 5, kirli: 5, temizOran: 0 });
    expect(k.ortamlar.gelistirme).toMatchObject({ acilis: 1, kirli: 1 });
    expect(k.gercek.buildler).toEqual([{ build: '281', acilis: 10, kirli: 2, temizOran: 0.8, cokus: 0, donma: 0 }]);
  });
});

describe('K2 — payda yoksa oran yoktur', () => {
  it('temizOran(0, 0) null; temizOran(4, 1) 0.75', () => {
    expect(temizOran(0, 0)).toBeNull();
    expect(temizOran(4, 1)).toBe(0.75);
  });
  it('yalnız simülatör satırı varsa gerçek oran null ve rapor PAYDA YOK der', () => {
    const rows = [satir('app_launch', { ...sim, build: '272', install_id: 'SIM' }), satir('unclean_shutdown', { ...sim, build: '272', install_id: 'SIM' })];
    const k = karneyiHesapla(rows, since);
    expect(k.ortamlar.gercek.temizOran).toBeNull();
    expect(k.uyarilar.some((u) => u.includes('PAYDA YOK'))).toBe(true);
  });
});

describe('K3 — crash build\'i pazarlama sürümüyse build tablosuna girmez', () => {
  it('buildBilinmiyor: "1.2" · "" · "?" evet; "281" hayır', () => {
    expect(buildBilinmiyor('1.2')).toBe(true);
    expect(buildBilinmiyor('')).toBe(true);
    expect(buildBilinmiyor('?')).toBe(true);
    expect(buildBilinmiyor(undefined)).toBe(true);
    expect(buildBilinmiyor('281')).toBe(false);
  });
  it('"1.2" build\'li crash verKirliCokus\'a, "281" build\'li crash build satırına sayılır', () => {
    const rows = [
      satir('app_launch', { ...gercek, build: '281', install_id: 'G1' }),
      satir('crash_diagnostic', { ...gercek, kind: 'crash', sig: '5', exc: '6', build: '1.2', install_id: 'G1' }),
      satir('crash_diagnostic', { ...gercek, kind: 'crash', sig: '5', exc: '6', build: '281', install_id: 'G1' }),
      satir('crash_diagnostic', { ...gercek, kind: 'hang', ms: '1200', build: '281', install_id: 'G1' }),
    ];
    const k = karneyiHesapla(rows, since);
    expect(k.verKirliCokus).toBe(1);
    expect(k.ortamlar.gercek).toMatchObject({ cokus: 2, donma: 1 });
    expect(k.gercek.buildler.map((b) => b.build)).toEqual(['281']);
    expect(k.gercek.buildler[0]).toMatchObject({ cokus: 1, donma: 1 });
    expect(k.uyarilar.some((u) => u.includes('pazarlama sürümü'))).toBe(true);
  });
});

describe('K4 — sahne ve cihaz yalnız gerçek, kimlik 8 karakter', () => {
  it('simülatörün sahnesi listeye girmez; cihaz kimliği kırpılır; yoğunluk uyarısı tek cihazda', () => {
    const rows = [
      satir('app_launch', { ...gercek, build: '272', install_id: 'A53891BC-1234-5678' }),
      satir('app_launch', { ...gercek, build: '272', install_id: 'A53891BC-1234-5678' }),
      satir('unclean_shutdown', { ...gercek, build: '272', prev_build: '272', stage: 'perf_sample', install_id: 'A53891BC-1234-5678' }),
      satir('app_launch', { ...gercek, build: '281', install_id: 'F439BC0A-0000' }),
      satir('unclean_shutdown', { ...sim, build: '272', prev_build: '272', stage: 'lfa_session_end', install_id: 'SIM' }),
    ];
    const k = karneyiHesapla(rows, since);
    expect(k.gercek.sahneler).toEqual([{ stage: 'perf_sample', n: 1 }]);
    expect(k.gercek.cihazlar[0]).toEqual({ cihaz: 'A53891BC', acilis: 2, kirli: 1 });
    expect(k.gercek.cihazSayisi).toBe(2);
    expect(k.uyarilar.some((u) => u.includes('tek cihazda'))).toBe(true);
  });
  it('bellek uyarısı 0 ve kirli >0 ⇒ OOM hipotezi doğrulanamaz uyarısı; uyarı gelmişse susar', () => {
    const rows = [satir('app_launch', { ...gercek, build: '281', install_id: 'G1' }), satir('unclean_shutdown', { ...gercek, build: '281', prev_build: '281', install_id: 'G1' })];
    expect(karneyiHesapla(rows, since).uyarilar.some((u) => u.includes('OOM'))).toBe(true);
    rows.push(satir('memory_warning', { ...gercek, build: '281', install_id: 'G1' }));
    const k = karneyiHesapla(rows, since);
    expect(k.ortamlar.gercek.bellekUyarisi).toBe(1);
    expect(k.uyarilar.some((u) => u.includes('OOM'))).toBe(false);
  });
});

describe('K5 — yükleyici yalnız karne olaylarını, pencere içinde okur (DB)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  async function db(event: string, meta: Record<string, unknown>, at: Date) {
    await prisma.uiErrorLog.create({ data: { message: `funnel ${event}`, meta: { event, platform: 'ios', ...meta }, createdAt: at } });
  }

  it('app_launch/unclean/crash okunur; reached_game ve pencere dışı satır okunmaz', async () => {
    const simdi = Date.now();
    await db('app_launch', { ...gercek, build: '281', install_id: 'G1' }, new Date(simdi - 3600_000));
    await db('unclean_shutdown', { ...gercek, build: '281', prev_build: '281', stage: 'reached_game', install_id: 'G1' }, new Date(simdi - 3500_000));
    await db('crash_diagnostic', { ...gercek, kind: 'crash', build: '281', install_id: 'G1' }, new Date(simdi - 3400_000));
    await db('reached_game', { ...gercek, build: '281', install_id: 'G1' }, new Date(simdi - 3300_000));
    await db('app_launch', { ...gercek, build: '281', install_id: 'G1' }, new Date(simdi - 40 * 86_400_000)); // pencere dışı
    const k = await crashKarnesi(30);
    expect(k.toplamSatir).toBe(3);
    expect(k.ortamlar.gercek).toMatchObject({ acilis: 1, kirli: 1, cokus: 1, temizOran: 0 });
  });

  it('boş tablo ⇒ toplamSatir 0 (script bunu ARIZA sayar, "0 çöküş" değil)', async () => {
    const k = await crashKarnesi(30);
    expect(k.toplamSatir).toBe(0);
    expect(k.ortamlar.gercek.temizOran).toBeNull();
  });
});
