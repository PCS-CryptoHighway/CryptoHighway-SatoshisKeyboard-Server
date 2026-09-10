/**
 * MİSAFİR ÖDEME DUVARI — VERİ VARDI, SORU YOKTU (PK-surec-09, 2026-09-07)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * iOS köprüyü ÖLÇÜYORDU: `guest_wall_shown` → `account_link_start` →
 * `account_link_done`, üçü de install_id ile ve `/logs/error` kanalından
 * (misafir `/analytics/events`te 401 alırdı — kanal seçimi bilinçli).
 * Olaylar diske DÜŞÜYORDU. Ama sunucuda hiçbir şey o sayıları OKUMUYORDU:
 * oran hiçbir yerde doğmuyordu, yani *"0/14 dönüşümü düzeltti"* iddiası
 * ölçülemez kalıyordu. Kusur telemetride değil, SORUNUN YOKLUĞUNDAYDI.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 İKİ AYRI SORU, TEK SAYIYA SIKIŞTIRILMAZ:
 *       `ikna` = start/shown · `donusum` = done/shown.
 *       Tek orana indirmek hangisinin kırık olduğunu SAKLAR.
 * 2. 🔴 PAY YALNIZ DUVAR YOLUNDAN: `LinkAccountSheet` Profil'den de açılıyor
 *       ve o yol `source` etiketi taşımıyor ("unknown"). Süzülmezse oran
 *       duvarı OLDUĞUNDAN İKNA EDİCİ gösterir — ve `start/shown` 1.0'ı bile
 *       aşabilir, sonra "veri bozuk" sanılıp YANLIŞ YER düzeltilir.
 *       Kural iOS `FunnelTelemetry`nin kendi okuma uyarısında yazılı.
 * 3. 🔴 SÜZGEÇ SESSİZ OLAMAZ: kaç satırın düştüğü ADIYLA söylenir.
 * 4. 🔴 PAYDA YOKSA "%0" DEĞİL "PAYDA YOK" denir — ölçülemeyen şey adıyla
 *       söylenir; "%0 dönüşüm" ile "duvar hiç görünmedi" AYRI eylemlerdir.
 * 5. 🔴 Olay DEĞİL KİŞİ; ve simülatör/debug kimlikleri İKİ kümeden de düşer
 *       (kaynaklı küme ayrışırsa oran sessizce kayar).
 */
import { computeFunnel } from '../../src/features/analytics/funnel.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

const gun = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000);

/** `/logs/error` kanalı — FunnelTelemetry props'u meta'ya DÜZ merge eder. */
async function huni(
  installId: string,
  event: string,
  ek: Record<string, string> = {},
  at = gun(1),
) {
  await prisma.uiErrorLog.create({
    data: {
      message: 'funnel',
      meta: { event, install_id: installId, platform: 'ios', sim: '0', ...ek },
      createdAt: at,
    },
  });
}

const kurulum = (id: string) => huni(id, 'app_launch', {}, gun(2));

describe('misafir ödeme duvarı — iki ayrı soru', () => {
  beforeEach(async () => {
    await resetDatabase();
  }, 120_000);

  it('§1 · İKNA ve DÖNÜŞÜM AYRI hesaplanır', async () => {
    for (const id of ['A', 'B', 'C', 'D']) {
      await kurulum(id);
      await huni(id, 'guest_wall_shown', { source: 'store' });
    }
    // İkisi başladı, biri bitirdi.
    await huni('A', 'account_link_start', { source: 'store' });
    await huni('B', 'account_link_start', { source: 'store' });
    await huni('A', 'account_link_done', { source: 'store' });

    const r = await computeFunnel();
    expect(r.numbers.guestWallIkna.numerator).toBe(2);
    expect(r.numbers.guestWallIkna.denominator).toBe(4);
    expect(r.numbers.guestWallIkna.value).toBe(50);
    expect(r.numbers.guestWallDonusum.numerator).toBe(1);
    expect(r.numbers.guestWallDonusum.value).toBe(25);
    // İki oran AYRI — birbirinin kopyası değil
    expect(r.numbers.guestWallIkna.value).not.toBe(r.numbers.guestWallDonusum.value);
  });

  it('§2 · PROFİL yolundan gelen giriş PAYA GİRMEZ (oran şişmez)', async () => {
    await kurulum('A');
    await huni('A', 'guest_wall_shown', { source: 'store' });
    // B duvarı HİÇ görmedi; Profil'den kendi isteğiyle bağ kurmaya başladı.
    await kurulum('B');
    await huni('B', 'account_link_start', { source: 'unknown' });
    // C de duvarsız ama `source` alanı HİÇ yok — o da paya girmemeli.
    await kurulum('C');
    await huni('C', 'account_link_start');

    const r = await computeFunnel();
    // Süzgeçsiz olsaydı 2/1 = %200 çıkardı ve "veri bozuk" sanılırdı.
    expect(r.numbers.guestWallIkna.numerator).toBe(0);
    expect(r.numbers.guestWallIkna.denominator).toBe(1);
    expect(r.numbers.guestWallIkna.value).toBe(0);
  });

  it('§3 · SÜZGEÇ SESSİZ DEĞİL — kaç satır düştüğü söylenir', async () => {
    await kurulum('A');
    await huni('A', 'guest_wall_shown', { source: 'store' });
    await kurulum('B');
    await huni('B', 'account_link_start', { source: 'unknown' });

    const r = await computeFunnel();
    expect(String(r.numbers.guestWallIkna.note)).toContain('DUVAR yolundan gelmedi');
  });

  it('§4 · PAYDA YOKSA "%0" değil "PAYDA YOK" denir', async () => {
    await kurulum('A'); // hiç duvar gösterimi yok

    const r = await computeFunnel();
    expect(r.numbers.guestWallIkna.denominator).toBe(0);
    expect(r.numbers.guestWallIkna.value).toBeNull();
    expect(r.numbers.guestWallIkna.readable).toBe(false);
    expect(String(r.numbers.guestWallIkna.note)).toContain('PAYDA YOK');
  });

  it('§5 · SİMÜLATÖR iki kümeden de düşer (oran sessizce kaymaz)', async () => {
    await kurulum('A');
    await huni('A', 'guest_wall_shown', { source: 'store' });
    await huni('A', 'account_link_start', { source: 'store' });
    // SIM kimliği: hem gösterim hem başlangıç yazıyor ama sim=1.
    await prisma.uiErrorLog.create({
      data: {
        message: 'funnel',
        meta: { event: 'app_launch', install_id: 'S', platform: 'ios', sim: '1' },
        createdAt: gun(2),
      },
    });
    await prisma.uiErrorLog.create({
      data: {
        message: 'funnel',
        meta: {
          event: 'guest_wall_shown',
          install_id: 'S',
          platform: 'ios',
          sim: '1',
          source: 'store',
        },
        createdAt: gun(1),
      },
    });
    await prisma.uiErrorLog.create({
      data: {
        message: 'funnel',
        meta: {
          event: 'account_link_start',
          install_id: 'S',
          platform: 'ios',
          sim: '1',
          source: 'store',
        },
        createdAt: gun(1),
      },
    });

    const r = await computeFunnel();
    // Simülatör HER İKİ kümeden de düşmeli: 1/1, 2/2 DEĞİL.
    expect(r.numbers.guestWallIkna.numerator).toBe(1);
    expect(r.numbers.guestWallIkna.denominator).toBe(1);
  });
});
