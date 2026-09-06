/**
 * K1‴ DÖNEN-OYUNCU KOHORTU + K8 DONMANIN SAHNESİ (2026-09-06, F20 · 20.27)
 *
 * Ölçüldü (prod, 45 gün): "gerçek" kovasındaki 133 install'ın 120'si TEK AÇILIŞ
 * ve 21 donmanın 21'i orada; uygulamayı İKİNCİ kez açan 13 install'da 129 açılış
 * / 0 donma. Tek-açılış kovası ⑮'in ölçtüğü Apple beta-inceleme otomasyonudur
 * (tek oturum, <5 dk, aynı oturumda apple.1000 + gid.-1 + firebase.17004).
 * `src=apple` damgası geçmişe uygulanamadığı için ayrım DAVRANIŞTAN türetilir:
 * dönmek insanın işaretidir; manşet yalnız dönen oyuncudan okunur.
 *
 * K8: donmanın sahnesi = donmadan önceki SON huni olayı (ayrı sorgudan gelir;
 * karne olayları sahneyi taşımaz). Sahne donmanın ZAMANIDIR, yeri değil.
 *
 * MUTASYON: kohort eşiği >=2 yerine >=1 ⇒ T1 kırmızı (her şey dönen sayılır) ·
 * kohort ayrımı silinir ⇒ T1/T2 kırmızı · K8 sahne bloğu silinir ⇒ T3 kırmızı ·
 * sahnede crash_diagnostic'in kendisi son olay sayılırsa ⇒ T3 kırmızı.
 */
import { karneyiHesapla, type HamSatir, K9_TABAN } from '../../src/features/analytics/crash-karnesi.service';

const since = new Date('2026-09-01T00:00:00Z');
const t = (sn: number) => new Date(since.getTime() + sn * 1000);
const satir = (event: string, meta: Record<string, unknown>, at: Date): HamSatir => ({
  message: `funnel ${event}`,
  meta: { event, platform: 'ios', ...meta },
  createdAt: at,
});
const gercek = { dbg: '0', sim: '0' };

describe('K1‴ — dönen oyuncu vs tek-açılış kohortu', () => {
  it('🔴 T1 ikinci kez açan install DÖNEN, bir kez açan TEK-AÇILIŞ; donma kendi kohortuna yazılır', () => {
    const k = karneyiHesapla(
      [
        // dönen: iki açılış, donma yok
        satir('app_launch', { ...gercek, install_id: 'DONEN-1', build: '290' }, t(0)),
        satir('app_launch', { ...gercek, install_id: 'DONEN-1', build: '290' }, t(600)),
        // tek-açılış: bir açılış + 2 donma (Apple inceleme sınıfı)
        satir('app_launch', { ...gercek, install_id: 'TEK-1', build: '281' }, t(10)),
        satir('crash_diagnostic', { ...gercek, install_id: 'TEK-1', kind: 'hang', ms: '1200', build: '281' }, t(80)),
        satir('crash_diagnostic', { ...gercek, install_id: 'TEK-1', kind: 'hang', ms: '3000', build: '281' }, t(120)),
        // ikinci tek-açılış: kirli kapanış
        satir('app_launch', { ...gercek, install_id: 'TEK-2', build: '282' }, t(20)),
        satir('unclean_shutdown', { ...gercek, install_id: 'TEK-2', prev_build: '282', stage: 'auth_step' }, t(300)),
      ],
      since,
    );
    const { donen, tekAcilis } = k.gercek.kohort;
    expect(donen.install).toBe(1);
    expect(donen.acilis).toBe(2);
    expect(donen.donma).toBe(0);
    expect(donen.temizOran).toBe(1);
    expect(tekAcilis.install).toBe(2);
    expect(tekAcilis.acilis).toBe(2);
    expect(tekAcilis.donma).toBe(2);
    // eski manşet iki kohortu birleştiriyordu — toplam korunur
    expect(k.ortamlar.gercek.donma).toBe(2);
  });

  it('🔴 T2 donmaların tamamı tek-açılıştaysa uyarı düşer; simülatör kohorta girmez', () => {
    const k = karneyiHesapla(
      [
        satir('app_launch', { ...gercek, install_id: 'DONEN-1' }, t(0)),
        satir('app_launch', { ...gercek, install_id: 'DONEN-1' }, t(600)),
        satir('app_launch', { ...gercek, install_id: 'TEK-1' }, t(10)),
        satir('crash_diagnostic', { ...gercek, install_id: 'TEK-1', kind: 'hang', ms: '1500' }, t(90)),
        // simülatör: kohorta hiç girmez
        satir('app_launch', { dbg: '1', sim: '1', install_id: 'SIM-1' }, t(5)),
        satir('crash_diagnostic', { dbg: '1', sim: '1', install_id: 'SIM-1', kind: 'hang', ms: '9000' }, t(50)),
      ],
      since,
    );
    expect(k.gercek.kohort.donen.donma).toBe(0);
    expect(k.gercek.kohort.tekAcilis.donma).toBe(1);
    expect(k.gercek.kohort.donen.install + k.gercek.kohort.tekAcilis.install).toBe(2); // SIM yok
    expect(k.uyarilar.some((u) => u.startsWith('K1‴:') && u.includes('TAMAMI tek-açılış'))).toBe(true);
  });
});

describe('K8 — donmanın sahnesi (donmadan önceki son huni olayı)', () => {
  it('🔴 T3 sahne, donmadan önceki son olaydır; crash_diagnostic sahne olmaz; sahne satırı yoksa liste boş', () => {
    const karneSatirlari = [
      satir('app_launch', { ...gercek, install_id: 'TEK-1' }, t(0)),
      satir('crash_diagnostic', { ...gercek, install_id: 'TEK-1', kind: 'hang', ms: '1100' }, t(100)),
      satir('crash_diagnostic', { ...gercek, install_id: 'TEK-1', kind: 'hang', ms: '2400' }, t(160)),
      satir('crash_diagnostic', { ...gercek, install_id: 'TEK-2', kind: 'hang', ms: '1000' }, t(200)),
    ];
    // sahne girdisi olmadan: liste BOŞ (uydurma sahne yok)
    expect(karneyiHesapla(karneSatirlari, since).gercek.donmaSahneleri).toEqual([]);

    const sahne = [
      ...karneSatirlari,
      satir('auth_step', { ...gercek, install_id: 'TEK-1' }, t(90)),
      satir('coachmark_step', { ...gercek, install_id: 'TEK-1' }, t(150)),
      satir('lfa_session_end', { ...gercek, install_id: 'TEK-1' }, t(170)), // donmadan SONRA: sayılmaz
      // TEK-2'nin donmasından önce hiç olay yok → bilinmiyor
    ];
    const k = karneyiHesapla(karneSatirlari, since, sahne);
    // hepsi n=1 → sıra, donmanın zaman sırasıdır (kararlı sıralama)
    expect(k.gercek.donmaSahneleri).toEqual([
      { stage: 'auth_step', n: 1 },
      { stage: 'coachmark_step', n: 1 },
      { stage: 'bilinmiyor', n: 1 },
    ]);
  });
});

describe('K9 — DÜŞEN KUYRUK VURUŞU (20.40): "0" tek başına TEMİZ değildir', () => {
  const oturum = (v: string | undefined, qd: string, qf = '10') => ({
    message: 'funnel lfa_session_end',
    createdAt: new Date(),
    meta: { install_id: `i${Math.random()}`, sim: '0', dbg: '0', ...(v ? { v } : {}), qd, qf },
  });

  it('🔴 TABAN YETERSİZ: az sayıda v3 oturumunda qd=0 "temiz" DEMEK DEĞİLDİR', () => {
    const k = karneyiHesapla([oturum('3', '0'), oturum('3', '0')], new Date(0));
    expect(k.dusenVurus.v3Oturum).toBe(2);
    expect(k.dusenVurus.qdToplam).toBe(0);
    // VAKUM + asıl iddia: hüküm TEMİZ OLMAMALI.
    expect(k.dusenVurus.hukum).toBe('TABAN YETERSİZ');
    expect(k.uyarilar.join(' ')).toContain('TABAN YETERSİZ');
  });

  it('🔴 SESSİZ KAYIP: tek bir düşen vuruş bile hükmü çevirir ve UYARI basar', () => {
    const k = karneyiHesapla([oturum('3', '0'), oturum('3', '4')], new Date(0));
    expect(k.dusenVurus.qdToplam).toBe(4);
    expect(k.dusenVurus.qdVarOturum).toBe(1);
    expect(k.dusenVurus.hukum).toBe('SESSİZ KAYIP');
    expect(k.uyarilar.join(' ')).toContain('SESSİZ KAYIP');
  });

  it('🔴 TEMİZ ancak taban dolduğunda: v3 >= K9_TABAN ve qd=0', () => {
    const satirlar = Array.from({ length: K9_TABAN }, () => oturum('3', '0'));
    const k = karneyiHesapla(satirlar, new Date(0));
    expect(k.dusenVurus.v3Oturum).toBe(K9_TABAN);
    expect(k.dusenVurus.hukum).toBe('TEMİZ');
  });

  it('🔴 v3 OLMAYAN satır tabana SAYILMAZ (eski zarf sayaç taşımaz)', () => {
    const satirlar = [
      ...Array.from({ length: K9_TABAN }, () => oturum(undefined, '0')), // eski zarf
      oturum('3', '0'),
    ];
    const k = karneyiHesapla(satirlar, new Date(0));
    // Eski satırlar sayılsaydı taban dolar ve "TEMİZ" YALANI basılırdı.
    expect(k.dusenVurus.v3Oturum).toBe(1);
    expect(k.dusenVurus.hukum).toBe('TABAN YETERSİZ');
  });
});
