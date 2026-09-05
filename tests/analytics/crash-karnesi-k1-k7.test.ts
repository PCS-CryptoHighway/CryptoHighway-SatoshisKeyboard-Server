/**
 * K1' — ORTAM INSTALL DÜZEYİNDE · K7 — MetricKit ÇIKIŞ SAYAÇLARI (2026-09-05, 20.18)
 *
 * Ölçüldü (lens 2, prod 30 gün): "gerçek cihaz 264/43 = %84" manşetinin 43 kirlisinin
 * 43'ü iki GELİŞTİRME telefonundandı — `device-deploy.sh --release` Release kurunca
 * dbg=0 gidiyor, `devicectl process terminate` ön planda öldürüyor. Dış oyuncu: 85/1.
 *   K1' pencerede bir kez bile dbg=1 / sim=1 / dev=1 yazan install'ın TÜM satırları
 *       geliştirme/simülatör sayılır (sim > gelistirme); uyarı basılır.
 *   K7  `app_exit` (MXAppExitMetric) sayıları ortam başına toplanır; kirli var ama
 *       bellek çıkışı 0 ise "OOM değil" veriyle söylenir.
 *
 * MUTASYON: K1' ön geçişi silinir (installOrtam boş) ⇒ T1 kırmızı · `dev` kuralı
 * silinir ⇒ T2 kırmızı · K7 toplama bloğu silinir ⇒ T3 kırmızı.
 */
import { karneyiHesapla, type HamSatir } from '../../src/features/analytics/crash-karnesi.service';

const since = new Date('2026-09-01T00:00:00Z');
const t = (gun: number) => new Date(since.getTime() + gun * 86_400_000);
const satir = (event: string, meta: Record<string, unknown>, at: Date = t(1)): HamSatir => ({
  message: `funnel ${event}`,
  meta: { event, platform: 'ios', ...meta },
  createdAt: at,
});
const gercek = { dbg: '0', sim: '0' };

describe("K1' — ortam install düzeyinde", () => {
  it('🔴 T1 pencerede tek dbg=1 satırı olan install: Release (dbg=0) açılış/kirlileri de GELİŞTİRME sayılır', () => {
    const dev = 'A53891BC-xxxx';
    const dis = 'C240CEC6-yyyy';
    const k = karneyiHesapla(
      [
        satir('app_launch', { ...gercek, dbg: '1', install_id: dev, build: '272' }), // Debug koştu
        satir('app_launch', { ...gercek, install_id: dev, build: '272' }), // sonra --release
        satir('app_launch', { ...gercek, install_id: dev, build: '272' }),
        satir('unclean_shutdown', { ...gercek, install_id: dev, prev_build: '272', stage: 'perf_sample' }),
        satir('unclean_shutdown', { ...gercek, install_id: dev, prev_build: '272', stage: 'perf_sample' }),
        satir('app_launch', { ...gercek, install_id: dis, build: '281' }), // dış oyuncu
        satir('unclean_shutdown', { ...gercek, install_id: dis, prev_build: '281', stage: 'unknown' }),
      ],
      since,
    );
    expect(k.ortamlar.gercek.acilis).toBe(1);
    expect(k.ortamlar.gercek.kirli).toBe(1);
    expect(k.ortamlar.gelistirme.acilis).toBe(3);
    expect(k.ortamlar.gelistirme.kirli).toBe(2);
    expect(k.gercek.cihazlar.map((c) => c.cihaz)).toEqual(['C240CEC6']);
    expect(k.uyarilar.some((u) => u.startsWith("K1': 1 install (A53891BC)"))).toBe(true);
  });

  it('🔴 T2 dev=1 bayrağı (embedded.mobileprovision / Debug dokunmuş) install\'ı geliştirmeye alır; sim=1 simülatörü ezer', () => {
    const k = karneyiHesapla(
      [
        satir('app_launch', { ...gercek, dev: '1', install_id: 'F439BC0A-zzzz', build: '289' }),
        satir('app_launch', { ...gercek, install_id: 'F439BC0A-zzzz', build: '289' }),
        satir('app_launch', { ...gercek, sim: '1', install_id: 'SIM00001-q', build: '289' }),
        satir('app_launch', { ...gercek, dbg: '1', install_id: 'SIM00001-q', build: '289' }),
      ],
      since,
    );
    expect(k.ortamlar.gercek.acilis).toBe(0);
    expect(k.ortamlar.gelistirme.acilis).toBe(2);
    expect(k.ortamlar.simulator.acilis).toBe(2);
  });
});

describe("K1'' — Apple inceleme trafiği ayrı kova", () => {
  it('🔴 T2b src=apple satırı taşıyan install: tüm satırları "apple" ortamına; gerçeğe girmez', () => {
    const k = karneyiHesapla(
      [
        satir('app_launch', { ...gercek, src: 'apple', install_id: 'APPLE001-x', build: '289' }),
        satir('app_launch', { ...gercek, install_id: 'APPLE001-x', build: '289' }), // aynı install, damgasız satır
        satir('unclean_shutdown', { ...gercek, install_id: 'APPLE001-x', prev_build: '289', stage: 'auth_step' }),
        satir('app_launch', { ...gercek, install_id: 'INSAN001-y', build: '289' }),
      ],
      since,
    );
    expect(k.ortamlar.apple.acilis).toBe(2);
    expect(k.ortamlar.apple.kirli).toBe(1);
    expect(k.ortamlar.gercek.acilis).toBe(1);
    expect(k.ortamlar.gercek.kirli).toBe(0);
  });
});

describe('K7 — MetricKit çıkış sayaçları', () => {
  it('🔴 T3 app_exit sayıları gerçek ortamda toplanır; bellek 0 + kirli >0 ⇒ "OOM değil" uyarısı', () => {
    const k = karneyiHesapla(
      [
        satir('app_launch', { ...gercek, install_id: 'DIS00001-a', build: '289' }),
        satir('unclean_shutdown', { ...gercek, install_id: 'DIS00001-a', prev_build: '289', stage: 'lfa_session_end' }),
        satir('app_exit', { ...gercek, install_id: 'DIS00001-a', fg_mem: '0', fg_watchdog: '1', fg_badaccess: '2', bg_mem: '0', bg_pressure: '3' }),
        satir('app_exit', { ...gercek, install_id: 'DIS00002-b', fg_mem: '0', fg_watchdog: '0', fg_badaccess: '1', bg_mem: '0', bg_pressure: 'x' }),
        satir('app_exit', { ...gercek, sim: '1', install_id: 'SIM00002-c', fg_mem: '9' }), // simülatör: gerçeğe girmez
      ],
      since,
    );
    const c = k.ortamlar.gercek.cikis;
    expect(c.payload).toBe(2);
    expect(c.fgWatchdog).toBe(1);
    expect(c.fgBadAccess).toBe(3);
    expect(c.bgPressure).toBe(3); // 'x' → 0
    expect(c.fgMem + c.bgMem).toBe(0);
    expect(k.ortamlar.simulator.cikis.fgMem).toBe(9);
    expect(k.uyarilar.some((u) => u.startsWith('K7:') && u.includes('OOM olmadığı'))).toBe(true);
  });
});
