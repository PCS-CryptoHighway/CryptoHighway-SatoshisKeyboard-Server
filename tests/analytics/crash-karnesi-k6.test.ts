/**
 * K6 — ÇÖKÜŞÜN YERİ (2026-09-05, F20 · 20.17)
 *
 * iOS `CrashFrames` yalnız kendi binary'mizin tepe ofsetini (`f0`, hex) + dSYM
 * UUID'sini (`fuuid`, tiresiz ≤32) gönderir; karne (build, uuid, f0) üçlüsünü
 * sayar. Çerçevesiz çöküş (288 öncesi build) listeye girmez ama çöküşe sayılır;
 * hiç çerçeve yoksa uyarı düşer ("nerede çöktü bilinemez").
 *
 * MUTASYON: K6 sayım bloğu silinir ⇒ T1 kırmızı · f0 regex'i gevşetilir
 * (`^0x` şartı kalkar) ⇒ T2 kırmızı · uyarı bloğu silinir ⇒ T3 kırmızı.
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
const sim = { dbg: '1', sim: '1' };

describe('K6 — çöküşün yeri: (build, uuid, f0) sayımı', () => {
  it('🔴 T1 aynı yerde 2 çöküş tek satırda n=2; çerçevesiz çöküş listeye girmez ama çöküşe sayılır; donma sayılmaz', () => {
    const k = karneyiHesapla(
      [
        satir('app_launch', { ...gercek, install_id: 'F439BC0A-xxxx', build: '288' }),
        satir('crash_diagnostic', { ...gercek, kind: 'crash', build: '288', f0: '0x2c3d', fuuid: 'AAAABBBB', ftop: '0', fn: '3' }),
        satir('crash_diagnostic', { ...gercek, kind: 'crash', build: '288', f0: '0x2C3D', fuuid: 'AAAABBBB' }),
        satir('crash_diagnostic', { ...gercek, kind: 'crash', build: '281' }), // çerçevesiz (eski build)
        satir('crash_diagnostic', { ...gercek, kind: 'hang', build: '288', f0: '0x1' }), // donma
      ],
      since,
    );
    expect(k.ortamlar.gercek.cokus).toBe(3);
    expect(k.gercek.cerceveliCokus).toBe(2);
    expect(k.gercek.cerceveler).toEqual([{ build: '288', uuid: 'AAAABBBB', f0: '0x2c3d', n: 2 }]);
  });

  it('🔴 T2 geçersiz f0 (hex değil) sayılmaz; simülatör çerçevesi listeye girmez', () => {
    const k = karneyiHesapla(
      [
        satir('crash_diagnostic', { ...gercek, kind: 'crash', build: '288', f0: 'main.swift:42', fuuid: 'X' }),
        satir('crash_diagnostic', { ...sim, kind: 'crash', build: '288', f0: '0x10', fuuid: 'X' }),
      ],
      since,
    );
    expect(k.gercek.cerceveliCokus).toBe(0);
    expect(k.gercek.cerceveler).toEqual([]);
  });

  it('🔴 T3 gerçek çöküş var, çerçeve yok ⇒ K6 uyarısı; çerçeve varsa susar', () => {
    const yok = karneyiHesapla([satir('crash_diagnostic', { ...gercek, kind: 'crash', build: '281' })], since);
    expect(yok.uyarilar.some((u) => u.includes('çerçeve (f0/fuuid) taşımıyor'))).toBe(true);
    const var_ = karneyiHesapla(
      [satir('crash_diagnostic', { ...gercek, kind: 'crash', build: '288', f0: '0x9', fuuid: 'U' })],
      since,
    );
    expect(var_.uyarilar.some((u) => u.includes('çerçeve (f0/fuuid) taşımıyor'))).toBe(false);
  });
});
